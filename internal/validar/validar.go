package validar

import (
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"

	"github.com/pathsto/app/internal/contenido"
	"github.com/santhosh-tekuri/jsonschema/v6"
)

type esquemas map[string]*jsonschema.Schema

func compilar() (esquemas, error) {
	c := jsonschema.NewCompiler()
	c.AssertFormat()
	urls := map[string]string{}
	archivos, e := filepath.Glob("schemas/*.schema.json")
	if e != nil {
		return nil, e
	}
	for _, p := range archivos {
		b, e := os.ReadFile(p)
		if e != nil {
			return nil, e
		}
		nombre := strings.TrimSuffix(filepath.Base(p), ".schema.json")
		tipos := []string{nombre}
		if nombre == "autoevaluacion" {
			tipos = append(tipos, "preguntasDeDesafio")
		}
		for _, tipo := range tipos {
			var x map[string]any
			if e = json.Unmarshal(b, &x); e != nil {
				return nil, e
			}
			if tipo == "preguntasDeDesafio" {
				x["$id"] = "https://pathsto.org/schemas/preguntas-de-desafio.schema.json"
				q := x["properties"].(map[string]any)["preguntas"].(map[string]any)
				q["minItems"] = 1.0
				q["maxItems"] = 5.0
			}
			url := x["$id"].(string)
			urls[tipo] = url
			if e = c.AddResource(url, x); e != nil {
				return nil, e
			}
		}
	}
	out := esquemas{}
	for k, url := range urls {
		out[k], e = c.Compile(url)
		if e != nil {
			return nil, e
		}
	}
	return out, nil
}

type revision struct {
	errores []error
	avisos  []string
}

func (r *revision) errorf(f string, a ...any) { r.errores = append(r.errores, fmt.Errorf(f, a...)) }
func (r *revision) documentos(p *contenido.Plan, schemas esquemas) {
	for _, ruta := range slices.Sorted(maps.Keys(p.Documentos)) {
		d := p.Documentos[ruta]
		if d.Tipo == "" && !strings.HasSuffix(ruta, ".md") {
			continue
		}
		nombre := filepath.Join(p.Dir, ruta)
		if d.Estado == "falta" && len(p.Etapas) > 0 {
			r.errorf("%s: falta la traducción al inglés", nombre)
		}
		if d.Estado == "sin-huella" {
			r.errorf("%s: traducción sin huella", nombre)
		}
		if d.Estado == "desactualizada" {
			r.avisos = append(r.avisos, fmt.Sprintf("%s: traducción %s (%s)", nombre, d.Estado, d.Huella))
		}
		if d.Tipo == "" {
			continue
		}
		s := schemas[d.Tipo]
		if s == nil {
			r.errorf("falta esquema %s", d.Tipo)
			continue
		}
		var x any
		if e := json.Unmarshal(d.Original, &x); e != nil {
			r.errorf("%s: %w", nombre, e)
		} else if e = s.Validate(x); e != nil {
			r.errorf("%s: %w", nombre, e)
		}
	}
}

func (r *revision) clase(p *contenido.Plan, m *contenido.Tramo, c contenido.Clase, recursos map[string]bool) {
	if c.Carpeta == "" {
		return
	}
	dir := filepath.Join(m.Dir, "clases", c.Carpeta)
	r.decision(c)
	if c.ID != fmt.Sprintf("%s/%02d", m.ID, c.Numero) || !strings.HasPrefix(c.Carpeta, fmt.Sprintf("%02d", c.Numero)) {
		r.errorf("%s: id o carpeta incoherente: %s", dir, c.ID)
	}
	obras := map[string]bool{}
	for _, o := range c.Bibliografia {
		if obras[o.Ref] || !recursos[o.Ref] {
			r.errorf("%s: referencia repetida o desconocida: %s", dir, o.Ref)
		}
		obras[o.Ref] = true
	}
	pasos, preguntas := map[string]bool{}, map[string]bool{}
	var tipos []string
	for _, x := range c.Pasos {
		tipos = append(tipos, x.Tipo)
		if pasos[x.ID] {
			r.errorf("%s: paso repetido %s", dir, x.ID)
		}
		pasos[x.ID] = true
		if x.Tipo == "recurso" && !recursos[x.Ref] {
			r.errorf("%s: recurso desconocido %s", dir, x.Ref)
		}
		if x.Tipo == "practica" && x.Solucion != "" && !x.Entrega {
			r.errorf("%s: solución sin entrega", dir)
		}
		for _, f := range []string{x.Archivo, x.Solucion, x.Plantilla} {
			if f != "" && (!filepath.IsLocal(f) || p.Documentos[filepath.Join(dir, f)] == nil) {
				r.errorf("%s: archivo inválido o inexistente %s", dir, f)
			}
		}
		for _, q := range x.Preguntas {
			if preguntas[q.ID] {
				r.errorf("%s: pregunta repetida %s", dir, q.ID)
			}
			preguntas[q.ID] = true
			if n, ok := q.Correcta.(float64); ok && q.Tipo == "opcion" && int(n) >= len(q.Opciones) {
				r.errorf("%s: opción inexistente %s", dir, q.ID)
			}
		}
	}
	for _, tipo := range []string{"pregunta_previa", "lectura", "practica", "error_plantado", "autoevaluacion", "entrega"} {
		if !slices.Contains(tipos, tipo) {
			r.errorf("%s: falta un paso de tipo %s", dir, tipo)
		}
	}
	if slices.Index(tipos, "pregunta_previa") != 0 || slices.Index(tipos, "entrega") != len(tipos)-1 || slices.Index(tipos, "lectura") > slices.Index(tipos, "practica") {
		r.errorf("%s: orden de pasos inválido", dir)
	}
}

var youtube = regexp.MustCompile(`^https://(www\.)?(youtube\.com|youtu\.be)/`)

func (r *revision) plan(p *contenido.Plan) {
	ids := map[string][]string{}
	for _, x := range p.Tramos {
		if _, ok := ids[x.ID]; ok {
			r.errorf("%s: tramo repetido %s", p.ID, x.ID)
		}
		ids[x.ID] = x.Requiere
		for _, id := range append(slices.Clone(x.RequiereConNiveles), x.JuntoCon) {
			if id != "" && !slices.ContainsFunc(p.Tramos, func(y contenido.Referencia) bool { return y.ID == id }) {
				r.errorf("%s: referencia desconocida %s", x.ID, id)
			}
		}
		m := x.Tramo
		if m == nil || x.Desde != "" {
			continue
		}
		if m.ID != x.ID {
			r.errorf("%s: id incorrecto %s", x.ID, m.ID)
		}
		recursos := map[string]bool{}
		for _, v := range m.Recursos {
			if recursos[v.ID] {
				r.errorf("%s: recurso repetido %s", x.ID, v.ID)
			}
			if v.Embebible && (v.Tipo != "video" || !youtube.MatchString(v.URL)) {
				r.errorf("%s: no es un video de YouTube", v.ID)
			}
			recursos[v.ID] = true
		}
		numeros := map[int]bool{}
		for _, c := range m.Clases {
			if numeros[c.Numero] {
				r.errorf("%s: clase repetida %d", x.ID, c.Numero)
			}
			numeros[c.Numero] = true
			r.clase(p, m, c, recursos)
		}
		if ev := m.Evaluacion; ev != nil {
			r.evaluacion(p, m, numeros)
			for _, n := range ev.Clases {
				if !numeros[n] {
					r.errorf("%s: la evaluación nombra una clase inexistente %d", m.ID, n)
				}
			}
		}
		cubiertas := map[int]bool{}
		desafios := map[int]bool{}
		for _, d := range m.Desafios {
			if desafios[d.Numero] {
				r.errorf("%s: desafío repetido %d", m.ID, d.Numero)
			}
			desafios[d.Numero] = true
			pruebas := map[string]bool{}
			for _, pr := range d.Pruebas {
				if pruebas[pr.ID] {
					r.errorf("%s: prueba repetida %s", d.ID, pr.ID)
				}
				pruebas[pr.ID] = true
				for _, o := range pr.Objetivos {
					if o > len(d.Objetivos) {
						r.errorf("%s: objetivo inexistente %d", pr.ID, o)
					}
				}
			}
			var refs []string
			for _, n := range d.Clases {
				if !numeros[n] || cubiertas[n] {
					r.errorf("%s: clase repetida o inexistente %d en desafío", m.ID, n)
				}
				if d.Carpeta != "" && d.Estado != "" && d.Estado != "borrador" && slices.ContainsFunc(m.Clases, func(c contenido.Clase) bool { return c.Numero == n && c.Carpeta == "" }) {
					r.errorf("%s: clase sin escribir %d", d.ID, n)
				}
				cubiertas[n] = true
				refs = append(refs, fmt.Sprintf("%s/%02d", m.ID, n))
			}
			if d.Carpeta == "" {
				continue
			}
			if !strings.HasPrefix(d.Carpeta, fmt.Sprintf("%02d", d.Numero)) {
				r.errorf("%s: la carpeta %s no corresponde al desafío %d", m.ID, d.Carpeta, d.Numero)
			}
			// refs ya es una copia construida a partir del plan. No modificar el orden del contenido.
			declaradas := slices.Clone(d.Referencias)
			slices.Sort(refs)
			slices.Sort(declaradas)
			if d.ID != fmt.Sprintf("%s/desafio-%02d", m.ID, d.Numero) || !slices.Equal(refs, declaradas) {
				r.errorf("%s: desafío incoherente %s", m.ID, d.ID)
			}
		}
	}
	estado := map[string]int{}
	var visitar func(string)
	visitar = func(id string) {
		if estado[id] == 1 {
			r.errorf("%s: ciclo de correlativas en %s", p.ID, id)
		}
		if estado[id] != 0 {
			return
		}
		estado[id] = 1
		for _, prev := range ids[id] {
			if _, ok := ids[prev]; !ok {
				r.errorf("%s: %s requiere %s inexistente", p.ID, id, prev)
			} else {
				visitar(prev)
			}
		}
		estado[id] = 2
	}
	for _, x := range p.Tramos {
		visitar(x.ID)
	}
}

var reservada = regexp.MustCompile("^(api|entrar|cuenta|acerca|materias|tramos|correlatividades|_astro|medios|capsulas|atajos|explorar|[a-z]{2,3})$")

func Revisar(s contenido.Sitio) error {
	schemas, e := compilar()
	if e != nil {
		return e
	}
	var r revision
	vistos := map[string]bool{}
	for _, p := range s.Caminos {
		r.comunes(p, s.Bases)
		if reservada.MatchString(p.ID) {
			r.errorf("ruta reservada: %s", p.ID)
		}
	}
	for _, p := range slices.Concat(s.Bases, s.Caminos, s.Cursos) {
		if vistos[p.ID] {
			r.errorf("id repetido %s", p.ID)
		}
		vistos[p.ID] = true
		r.documentos(p, schemas)
		r.plan(p)
		r.carpetas(p)
		r.archivos(p)
		r.curso(p)
	}
	for _, a := range r.avisos {
		fmt.Fprintln(os.Stderr, "aviso:", a)
	}
	return errors.Join(r.errores...)
}
