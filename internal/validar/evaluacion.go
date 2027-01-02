package validar

import (
	"path/filepath"
	"regexp"
	"strings"

	"github.com/pathsto/app/internal/contenido"
)

var casilla = regexp.MustCompile(`^\s{0,3}[-*+] \[[ xX]\] `)
var pregunta = regexp.MustCompile(`^\s*\d+[.)]\s+`)

var separador = regexp.MustCompile(`^\s{0,3}(?:-{3,}|\*{3,}|_{3,})\s*$`)

type linea struct {
	texto  string
	codigo bool
}

func lineas(md string) []linea {
	var out []linea
	md = strings.ReplaceAll(strings.ReplaceAll(md, "\r\n", "\n"), "\r", "\n")
	codigo := false
	for _, l := range strings.Split(md, "\n") {
		s := strings.TrimSpace(l)
		valla := strings.HasPrefix(s, "~~~") || strings.HasPrefix(s, "```")
		if s != "" {
			out = append(out, linea{l, codigo || valla})
		}
		if valla {
			codigo = !codigo
		}
	}
	return out
}

func (r *revision) evaluacion(p *contenido.Plan, m *contenido.Tramo, clases map[int]bool) {
	ev := m.Evaluacion
	leer := func(f string) string {
		if f == "" {
			return ""
		}
		ruta := filepath.Join(m.Dir, ev.Carpeta, f)
		d := p.Documentos[ruta]
		if d == nil || len(strings.TrimSpace(string(d.Original))) == 0 {
			r.errorf("%s: archivo vacío o inexistente", ruta)
			return ""
		}
		return string(d.Original)
	}
	leer(ev.Examinador)
	n := 0
	seccion := false
	for _, linea := range lineas(leer(ev.Lista)) {
		if linea.codigo {
			continue
		}
		l := linea.texto
		if strings.HasPrefix(l, "## ") {
			seccion = true
		}
		if seccion && casilla.MatchString(l) {
			n++
			seccion = false
		}
	}
	if ev.Lista != "" && n == 0 {
		r.errorf("%s: lista sin criterios con casillas", m.ID)
	}
	for _, k := range ev.Esenciales {
		if k > n {
			r.errorf("%s: criterio esencial inexistente %d", m.ID, k)
		}
	}
	for k := range ev.Revisiones {
		if k > n {
			r.errorf("%s: revisión inexistente %d", m.ID, k)
		}
	}
	if ev.Casos != nil {
		if ev.Lista == "" {
			r.errorf("%s: casos sin lista", m.ID)
		}
		type caso struct {
			secciones                     int
			pregunta, comparar, respuesta bool
		}
		ids := map[string]*caso{}
		for _, par := range ev.Casos.Pares {
			for _, id := range []string{par.Caso, par.Variante} {
				if ids[id] != nil {
					r.errorf("%s: caso repetido %s", m.ID, id)
				}
				ids[id] = &caso{}
			}
			for _, id := range par.Inciertas {
				if id != par.Caso && id != par.Variante {
					r.errorf("%s: caso ajeno al par %s", m.ID, id)
				}
			}
		}
		var actual *caso
		for _, linea := range lineas(leer(ev.Casos.Archivo)) {
			if linea.codigo {
				if actual != nil && actual.comparar {
					actual.respuesta = true
				}
				continue
			}
			l := linea.texto
			if strings.HasPrefix(l, "## ") {
				titulo, _, _ := strings.Cut(l, " · ")
				palabras := strings.Fields(titulo)
				actual = ids[strings.Trim(palabras[len(palabras)-1], "*_`")]
				if actual != nil {
					actual.secciones++
				}
				continue
			}
			if separador.MatchString(l) {
				actual = nil
			}
			if actual == nil {
				continue
			}
			switch {
			case actual.comparar:
				actual.respuesta = true
			case strings.HasPrefix(l, "### "):
				actual.comparar = true
			case pregunta.MatchString(l):
				actual.pregunta = true
			}
		}
		for id, x := range ids {
			if x.secciones != 1 || !x.pregunta || !x.respuesta {
				r.errorf("%s: caso incompleto o duplicado %s", m.ID, id)
			}
		}
	}
	if b := ev.Prueba; b != nil {
		r.banco(m.ID, b, clases)
	}
}

func (r *revision) banco(id string, b *contenido.Banco, clases map[int]bool) {
	por := b.PorCriterio
	if por == 0 {
		por = 4
	}
	vistos := map[string]bool{}
	cantidad := map[string]int{}
	for _, q := range b.Preguntas {
		i := strings.LastIndexByte(q.ID, '-')
		if i < 0 || i == len(q.ID)-1 || vistos[q.ID] || q.Tipo != "opcion" || len(q.Opciones) != 3 || (q.Correcta != float64(0) && q.Correcta != float64(1)) {
			r.errorf("%s: afirmación inválida o repetida %s", id, q.ID)
			continue
		}
		vistos[q.ID] = true
		cantidad[q.ID[:i]]++
	}
	declarados := map[string]bool{}
	for _, c := range b.Criterios {
		if declarados[c.Prefijo] || cantidad[c.Prefijo] == 0 {
			r.errorf("%s: criterio duplicado o vacío %s", id, c.Prefijo)
		}
		declarados[c.Prefijo] = true
		for _, n := range c.Clases {
			if !clases[n] {
				r.errorf("%s: clase inexistente %d", id, n)
			}
		}
	}
	for k, n := range cantidad {
		if n < por || len(declarados) > 0 && !declarados[k] {
			r.errorf("%s: criterio insuficiente o no declarado %s", id, k)
		}
	}
	if b.Aprueba > por*len(cantidad) || b.Minimo > por || b.Minimo < -por {
		r.errorf("%s: puntaje inalcanzable", id)
	}
}
