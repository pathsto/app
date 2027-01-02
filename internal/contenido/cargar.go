// Package contenido carga los originales y sus traducciones desde los repos de contenido.
package contenido

import (
	"encoding/json"
	"fmt"

	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"unicode/utf16"
)

type Sitio struct{ Caminos, Bases, Cursos []*Plan }
type Plan struct {
	Archivos  []string
	Lecciones map[string]map[string]Partes

	ID, Titulo, Version, Descripcion, Objetivo, Repo string
	Idiomas                                          []string
	Tramos, Materias                                 []Referencia
	Unidades, Etapas                                 []Unidad
	Dir, Estado                                      string
	Documentos                                       map[string]*Documento `json:"-"`
	Recursos                                         []Recurso
}

type Referencia struct {
	JuntoCon           string   `json:"junto_con"`
	RequiereConNiveles []string `json:"requiere_con_niveles"`

	ID, Titulo, Desde string
	Paso              int
	Requiere          []string
	Tramo             *Tramo
}

type Tramo struct {
	ID, Titulo, Objetivo, Ambito, Dir string
	Clases                            []Clase
	Desafios                          []Desafio
	Evaluacion                        *Evaluacion
	Recursos                          []Recurso
}

type Evaluacion struct {
	Clases, Esenciales         []int
	Revisiones                 map[int]int `json:"lista_revisiones"`
	Carpeta, Examinador, Lista string
	Casos                      *struct {
		Archivo string
		Pares   []struct {
			Caso, Variante string
			Inciertas      []string `json:"consigna_incierta"`
		}
	}
	Prueba *Banco `json:"verdadero_falso"`
}

type Banco struct {
	Archivo     string
	Preguntas   []Pregunta
	PorCriterio int `json:"por_criterio"`
	Minimo      int `json:"minimo_por_criterio"`
	Aprueba     int
	Criterios   []struct {
		Prefijo, Nombre string
		Clases          []int
	}
}

type Clase struct {
	Requiere []string
	Decision *Decision

	Numero, Minutos                                int
	Carpeta, ID, Titulo, Version, Estado, Practica string
	Objetivos                                      []string
	Pasos                                          []Paso
	Bibliografia                                   []Obra
}

type Obra struct {
	Ref, Grupo string
	ParaQue    string `json:"para_que"`
}

type Paso struct {
	ID, Titulo, Tipo, Archivo, Ref, Texto, Plantilla, Solucion, Lab, Verifica string
	Entrega                                                                   bool
	Preguntas                                                                 []Pregunta
}

type Pregunta struct {
	ID, Tipo, Enunciado, Explicacion string
	Opciones                         []string
	Correcta                         any
}

type Recurso struct {
	Embebible                               bool
	ID, Titulo, Tipo, URL, Idioma, Licencia string
}

// ConAsistente distingue los desafíos que no se corrigen con pruebas.
func ConAsistente(validacion string) bool { return validacion == "agente" }

type Desafio struct {
	Pruebas []struct {
		ID        string
		Objetivos []int
	}
	Estado                          string
	Archivos                        []string
	Escrita                         *struct{ Rubrica string }
	ID, Titulo, Carpeta, Validacion string
	Numero                          int
	Objetivos                       []string
	Clases                          []int
	Referencias                     []string
	Preguntas                       []Pregunta
}

type Unidad struct {
	ID, Titulo          string
	Numero              int
	Capsulas, Lecciones []Capsula
}

type Partes struct{ Lectura, Practica, Solucion string }
type Capsula struct {
	Partes
	Preparacion *struct{ Texto string }
	Comparacion *struct{ Titulo, Pide, Responde string }

	ID, Titulo, Carpeta, Estado string
	Numero, Minutos             int
	Preguntas, Repaso           []Pregunta
	Fuentes                     []Obra
}

type Documento struct {
	Tipo, Huella, Estado string
	Original, Ingles     []byte
}

type lector struct {
	*Plan
	root   *os.Root
	idioma string
}

// Acceder sólo a los archivos declarados: los laboratorios y ejemplos pueden
// incluir sus propios JSON, Markdown y enlaces ajenos al catálogo.
func (l lector) existe(p string) bool { _, e := l.root.Stat(p); return !os.IsNotExist(e) }
func (l lector) cargar(p string) (*Documento, error) {
	if d := l.Documentos[p]; d != nil {
		return d, nil
	}
	b, e := l.root.ReadFile(p)
	if e != nil {
		return nil, e
	}
	ext := filepath.Ext(p)
	en, e := l.root.ReadFile(strings.TrimSuffix(p, ext) + ".en" + ext)
	if e != nil && !os.IsNotExist(e) {
		return nil, e
	}
	d := &Documento{Original: b, Ingles: en}
	l.Documentos[p] = d
	if ext == ".md" {
		d.markdown()
	}
	return d, nil
}

func (l lector) textos(base string, archivos ...string) error {
	for _, a := range archivos {
		if a == "" || !strings.HasSuffix(a, ".md") {
			continue
		}
		if !filepath.IsLocal(a) || strings.HasSuffix(a, ".en.md") {
			return fmt.Errorf("ruta de original inválida: %s", a)
		}
		if _, e := l.cargar(filepath.Join(base, a)); e != nil {
			return e
		}
	}
	return nil
}

func (l lector) leer(tipo, ruta string, v any) error {
	d, e := l.cargar(ruta)
	if e != nil {
		return fmt.Errorf("%s: %w", l.Dir, e)
	}
	d.Tipo = tipo
	b, e := d.traducir(l.idioma)
	if e == nil {
		e = json.Unmarshal(b, v)
	}
	if e != nil {
		return fmt.Errorf("%s/%s: %w", l.Dir, ruta, e)
	}
	return nil
}

func (l lector) recursos(dir string, out *[]Recurso) error {
	p := filepath.Join(dir, "recursos.json")
	if !l.existe(p) {
		return nil
	}
	var r struct{ Recursos []Recurso }
	if e := l.leer("recursos", p, &r); e != nil {
		return e
	}
	*out = r.Recursos
	return nil
}

func (l lector) preguntas(p string, out *[]Pregunta, tipo string) error {
	var x struct{ Preguntas []Pregunta }
	if e := l.leer(tipo, p, &x); e != nil {
		return e
	}
	*out = x.Preguntas
	return nil
}

func (l lector) tramo(ref *Referencia) error {
	dir := "tramos"
	if _, e := l.root.Stat(dir); os.IsNotExist(e) {
		dir = "materias"
	}
	dir = filepath.Join(dir, ref.ID)
	p := filepath.Join(dir, "tramo.json")
	if !l.existe(p) {
		p = filepath.Join(dir, "materia.json")
		if !l.existe(p) {
			return nil
		}
	}
	m := &Tramo{}
	if e := l.leer("tramo", p, m); e != nil {
		return e
	}
	m.Dir = dir
	m.Ambito = l.ID
	ref.Tramo = m
	if e := l.recursos(dir, &m.Recursos); e != nil {
		return e
	}
	for i := range m.Clases {
		c := &m.Clases[i]
		if c.Carpeta == "" {
			continue
		}
		base := filepath.Join(dir, "clases", c.Carpeta)
		if e := l.leer("clase", filepath.Join(base, "clase.json"), c); e != nil {
			return e
		}
		for j := range c.Pasos {
			paso := &c.Pasos[j]
			if e := l.textos(base, paso.Archivo, paso.Solucion, paso.Plantilla); e != nil {
				return e
			}
			if paso.Tipo == "autoevaluacion" {
				if e := l.preguntas(filepath.Join(base, paso.Archivo), &paso.Preguntas, "autoevaluacion"); e != nil {
					return e
				}
			}
		}
	}
	for i := range m.Desafios {
		d := &m.Desafios[i]
		if d.Carpeta == "" {
			continue
		}
		base := filepath.Join(dir, "desafios", d.Carpeta)
		var detalle struct {
			*Desafio
			Clases []string
		}
		detalle.Desafio = d
		if e := l.leer("desafio", filepath.Join(base, "desafio.json"), &detalle); e != nil {
			return e
		}
		d.Referencias = detalle.Clases
		archivos := []string{"consigna.md"}
		if ConAsistente(d.Validacion) {
			archivos = append(archivos, "comparar.md", "validador.md")
		} else if d.Escrita != nil {
			archivos = append(archivos, d.Escrita.Rubrica)
		}
		if e := l.textos(base, archivos...); e != nil {
			return e
		}
		if p := filepath.Join(base, "autoevaluacion.json"); ConAsistente(d.Validacion) && l.existe(p) {
			if e := l.preguntas(p, &d.Preguntas, "preguntasDeDesafio"); e != nil {
				return e
			}
		}
	}
	if ev := m.Evaluacion; ev != nil {
		var casos string
		if ev.Casos != nil {
			casos = ev.Casos.Archivo
		}
		if e := l.textos(filepath.Join(dir, ev.Carpeta), ev.Examinador, ev.Lista, casos); e != nil {
			return e
		}
		if ev.Prueba == nil {
			return nil
		}
		return l.preguntas(filepath.Join(dir, ev.Carpeta, ev.Prueba.Archivo), &ev.Prueba.Preguntas, "autoevaluacion")
	}
	return nil
}

func (l lector) curso() error {
	if e := l.recursos("", &l.Recursos); e != nil {
		return e
	}
	if l.existe("lecciones.json") {
		b, e := l.root.ReadFile("lecciones.json")
		if e != nil {
			return e
		}
		if e = json.Unmarshal(b, &l.Lecciones); e != nil {
			return e
		}
		for _, unidad := range l.Lecciones {
			for _, x := range unidad {
				if e = l.textos("", x.Lectura, x.Practica, x.Solucion); e != nil {
					return e
				}
			}
		}
	}
	for _, etapa := range l.Etapas {
		for _, x := range etapa.Lecciones {
			var prep string
			if x.Preparacion != nil {
				prep = x.Preparacion.Texto
			}
			if e := l.textos("", prep, x.Lectura, x.Practica, x.Solucion); e != nil {
				return e
			}
		}
	}
	if e := l.textos("", l.Archivos...); e != nil {
		return e
	}
	for _, u := range l.Unidades {
		for j := range u.Capsulas {
			c := &u.Capsulas[j]
			if c.Carpeta == "" {
				continue
			}
			base := filepath.Join("unidades", fmt.Sprintf("%02d-%s", u.Numero, u.ID), c.Carpeta)
			if e := l.leer("capsula", filepath.Join(base, "capsula.json"), c); e != nil {
				return e
			}
			if e := l.textos(base, "texto.md"); e != nil {
				return e
			}
			if p := filepath.Join(base, "comparacion.json"); l.existe(p) {
				if e := l.leer("comparacion", p, &c.Comparacion); e != nil {
					return e
				}
			}
		}
	}
	return nil
}

func (c Config) cargar(r Repo, tipo, idioma string) (*Plan, error) {
	root, e := os.OpenRoot(r.Dir)
	if e != nil {
		return nil, e
	}
	defer root.Close()
	plan := &Plan{}
	l := lector{plan, root, idioma}
	docs := map[string]*Documento{}
	plan.Dir = r.Dir
	plan.Documentos = docs
	nombre := tipo + ".json"
	if tipo == "camino" && !l.existe(nombre) {
		nombre = "carrera.json"
	}
	if tipo == "capsulas" && l.existe("atajo.json") {
		tipo = "atajo"
		nombre = "atajo.json"
	}
	if e = l.leer(tipo, nombre, plan); e != nil {
		return nil, e
	}
	plan.Dir = r.Dir
	plan.Documentos = docs
	if l.existe("INICIO.md") {
		if e = l.textos("", "INICIO.md"); e != nil {
			return nil, e
		}
	}
	plan.Estado = r.Estado
	plan.Repo = c.Vigente(plan.Repo)
	if r.Repo != "" && r.Repo != plan.Repo {
		return nil, fmt.Errorf("%s: se esperaba %s, no %s", r.Dir, r.Repo, plan.Repo)
	}
	if plan.Tramos == nil {
		plan.Tramos = plan.Materias
	}
	for i := range plan.Tramos {
		ref := &plan.Tramos[i]
		ref.Desde = c.Vigente(ref.Desde)
		if ref.Desde == "" {
			if e = l.tramo(ref); e != nil {
				return nil, e
			}
		}
	}
	if tipo == "capsulas" || tipo == "atajo" {
		e = l.curso()
	}
	return plan, e
}

func (c Config) Cargar(idioma string) (Sitio, error) {
	var s Sitio
	bases := map[string]map[string]*Tramo{}
	for _, r := range c.Bases {
		if !existe(filepath.Join(r.Dir, "base.json")) {
			if len(c.Caminos) == 0 {
				return s, fmt.Errorf("%s: falta base.json", r.Dir)
			}
			continue
		}
		p, e := c.cargar(r, "base", idioma)
		if e != nil {
			return s, e
		}
		s.Bases = append(s.Bases, p)
		bases[p.Repo] = map[string]*Tramo{}
		for _, x := range p.Tramos {
			bases[p.Repo][x.ID] = x.Tramo
		}
	}
	for _, r := range c.Caminos {
		p, e := c.cargar(r, "camino", idioma)
		if e != nil {
			return s, e
		}
		s.Caminos = append(s.Caminos, p)
		for i := range p.Tramos {
			x := &p.Tramos[i]
			if x.Desde != "" {
				var ok bool
				x.Tramo, ok = bases[x.Desde][x.ID]
				if !ok {
					return s, fmt.Errorf("%s: no existe %s en %s", p.ID, x.ID, x.Desde)
				}
			}
		}
	}
	for _, r := range c.Capsulas {
		if existe(filepath.Join(r.Dir, "atajo.json")) {
			return s, fmt.Errorf("%s: atajo.json va en atajos", r.Dir)
		}
	}
	cursos := slices.Clone(c.Capsulas)
	for _, r := range c.Atajos {
		lista, e := r.Cursos()
		if e != nil {
			return s, e
		}
		cursos = append(cursos, lista...)
	}
	for _, r := range cursos {
		p, e := c.cargar(r, "capsulas", idioma)
		if e != nil {
			return s, e
		}
		if filepath.Base(filepath.Dir(r.Dir)) == "atajos" && filepath.Base(r.Dir) != p.ID && existe(filepath.Join(filepath.Dir(r.Dir), "..", "atajos.json")) {
			return s, fmt.Errorf("%s: id de atajo incorrecto: %s", r.Dir, p.ID)
		}
		if p.Estado == "" {
			p.Estado = "publicado"
			if len(p.Etapas) > 0 {
				p.Estado = "borrador"
			}
			for _, u := range p.Unidades {
				for _, x := range u.Capsulas {
					if x.Estado != "publicada" {
						p.Estado = "borrador"
					}
				}
			}
		}
		s.Cursos = append(s.Cursos, p)
	}
	return s, nil
}

type Entrada struct {
	Ambito  string `json:"ambito"`
	Clase   string `json:"clase,omitempty"`
	Antes   string `json:"antes,omitempty"`
	Materia string `json:"materia,omitempty"`
}

type Catalogo struct {
	Planes               map[string]string
	Avance, Evaluaciones []Entrada
}

func (s Sitio) Catalogo() Catalogo {
	out := Catalogo{map[string]string{}, []Entrada{}, []Entrada{}}
	vistos := map[string]bool{}
	for _, p := range s.Caminos {
		for _, r := range p.Tramos {
			m := r.Tramo
			if m == nil {
				continue
			}
			k := m.Ambito + "/" + m.ID
			if vistos[k] {
				continue
			}
			vistos[k] = true
			for _, c := range m.Clases {
				if c.Carpeta == "" {
					continue
				}
				x := Entrada{Ambito: m.Ambito, Clase: fmt.Sprintf("%s/%02d", m.ID, c.Numero)}
				if m.Ambito != p.ID {
					x.Antes = p.ID
				}
				out.Avance = append(out.Avance, x)
				out.Planes[m.Ambito+"/"+c.ID] = resumen(c.Pasos)
			}
			if m.Evaluacion != nil || slices.ContainsFunc(m.Desafios, func(d Desafio) bool { return d.Carpeta != "" && !ConAsistente(d.Validacion) }) {
				out.Evaluaciones = append(out.Evaluaciones, Entrada{Ambito: m.Ambito, Materia: m.ID})
			}
		}
	}
	return out
}

// cyrb53 sobre unidades UTF-16, como site/src/lib/resumen.ts.
func resumen(pasos []Paso) string {
	var ids []string
	for _, p := range pasos {
		ids = append(ids, p.ID)
	}
	slices.Sort(ids)
	t := utf16.Encode([]rune(strings.Join(slices.Compact(ids), " ")))
	a, b := uint32(0xdeadbeef), uint32(0x41c6ce57)
	for _, c := range t {
		a = (a ^ uint32(c)) * 2654435761
		b = (b ^ uint32(c)) * 1597334677
	}
	a = (a^(a>>16))*2246822507 ^ (b^(b>>13))*3266489909
	b = (b^(b>>16))*2246822507 ^ (a^(a>>13))*3266489909
	return strconv.FormatInt(int64(len(t)), 36) + "-" + strconv.FormatUint(uint64(b&2097151)<<32|uint64(a), 36)
}

// Decision admite false cuando se descartó explícitamente la pregunta previa.
type Decision struct {
	Paso, Pregunta string
	Descartada     bool `json:"-"`
}

func (d *Decision) UnmarshalJSON(b []byte) error {
	if string(b) == "false" {
		d.Descartada = true
		return nil
	}
	type valor Decision
	return json.Unmarshal(b, (*valor)(d))
}
