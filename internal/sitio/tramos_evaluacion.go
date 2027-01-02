package sitio

import (
	"bytes"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"sync"

	"github.com/pathsto/app/internal/md"
	"github.com/pathsto/app/internal/modelo"
	"github.com/pathsto/app/internal/textos"
	"github.com/yuin/goldmark"
	"github.com/yuin/goldmark/ast"
	"github.com/yuin/goldmark/extension"
	extast "github.com/yuin/goldmark/extension/ast"
	"github.com/yuin/goldmark/renderer/html"
	"github.com/yuin/goldmark/text"
)

var tramoHistoricas = sync.OnceValue(func() M { return tramoLeer("evaluaciones-historicas.json") })

func (c *contexto) tramoAlcance(m M) string {
	var numeros []int
	for _, x := range cadenas(obj(m["evaluacion"])["clases"]) {
		numeros = append(numeros, n(x))
	}
	if len(numeros) == 0 {
		return ""
	}
	slices.Sort(numeros)
	numeros = slices.Compact(numeros)
	if !si(tramoHistoricas()[s(m["ambito"])+"/"+s(m["id"])]) && !slices.ContainsFunc(lista(m["clases"]), func(x M) bool { return !slices.Contains(numeros, n(x["numero"])) }) {
		return ""
	}
	var partes []string
	for j := 0; j < len(numeros); j++ {
		a := numeros[j]
		for j+1 < len(numeros) && numeros[j+1] == numeros[j]+1 {
			j++
		}
		b := numeros[j]
		if b-a < 2 {
			partes = append(partes, s(a))
			if a != b {
				partes = append(partes, s(b))
			}
		} else {
			partes = append(partes, c.t("evaluarte.tramo.rango", M{"desde": a, "hasta": b}))
		}
	}
	return c.t("materia.aprobar.tramo", M{"n": len(numeros), "clases": textos.EnLista(c.i.Codigo, partes)})
}

func (c *contexto) tramoEvaluacion(v, m M, conClases bool) {
	ev := obj(m["evaluacion"])
	intro := c.t("materia.masAdelanteIntro")
	if ev != nil {
		intro = c.t("materia.porTuCuenta")
	}
	if si(m["proyecto"]) {
		proyecto := M{"materiaProyecto": c.t("materia.proyecto"), "introPropia": intro, "enLinea": c.i.Motor.EnLinea(s(m["proyecto"]))}
		if ev != nil {
			c.tramoValidar(proyecto, m)
		}
		v["materiaProyecto"] = vista("Tramo-20", proyecto)
	}
	if si(m["evaluacion_sin_ia"]) {
		v["materiaEvaluacion_sin_ia"] = vista("Tramo-24", M{"materiaEvaluacion": c.t("materia.evaluacion"), "introPropia": intro, "enLinea": c.i.Motor.EnLinea(s(m["evaluacion_sin_ia"]))})
	}
	if ev == nil {
		return
	}
	href := c.url(s(m["carrera"]), "tramos", s(m["id"]), "evaluarte")
	v["hrefEvaluarte"] = vista("Tramo-4", M{"dataEvaluarte": href})
	bloque := M{"href": href, "materiaAprobarIr": c.t("materia.aprobar.ir")}
	resumen, item := "Tramo-26", "Tramo-27"
	if conClases {
		resumen, item = "Tramo-29", "Tramo-30"
	}
	var partes []any
	if si(ev["verdadero_falso"]) {
		partes = append(partes, vista(item, M{"x": c.t("materia.aprobar.vf")}))
	}
	if len(lista(obj(ev["casos"])["pares"])) > 0 {
		partes = append(partes, vista(item, M{"x": c.t("materia.aprobar.casos")}))
	}
	if len(partes) > 0 {
		bloque["resumenRegla"] = vista(resumen, M{"resumenRegla": c.t("materia.aprobar.resumen"), "partesReglaMap": partes})
	}
	if conClases {
		bloque["materiaAprobarTitulo"] = c.t("materia.aprobar.titulo")
		if alcance := c.tramoAlcance(m); alcance != "" {
			bloque["regla"] = vista("Tramo-31", M{"textoTramo": alcance})
		}
		v["hrefEvaluarte13"] = vista("Tramo-28", bloque)
	} else {
		bloque["materiaProbarteTitulo"] = c.t("materia.probarte.titulo")
		bloque["materiaProbarteTexto"] = c.t("materia.probarte.texto")
		v["hrefEvaluarte12"] = vista("Tramo-25", bloque)
	}
}

var tramoMotor = goldmark.New(goldmark.WithExtensions(extension.GFM), goldmark.WithRendererOptions(html.WithUnsafe()))
var tramoCheck = regexp.MustCompile(`(?s)<li>\s*<input (?:checked="" )?disabled="" type="checkbox">\s?(.*?)</li>`)
var tramoHref = regexp.MustCompile(`(?s)<a href="([^"]*)"([^>]*)>(.*?)</a>`)
var tramoAbsoluto = regexp.MustCompile(`(?i)^(?:[a-z][a-z0-9+.-]*:|#|/)`)
var tramoEncabezado = regexp.MustCompile(`</?h[1-6]\b`)

func tramoLista(html string, m M) string {
	html = tramoEncabezado.ReplaceAllStringFunc(html, func(x string) string { return x[:len(x)-1] + s(min(6, n(x[len(x)-1:])+2)) })
	j := 0
	html = tramoCheck.ReplaceAllStringFunc(html, func(x string) string {
		contenido := strings.TrimSpace(tramoCheck.FindStringSubmatch(x)[1])
		j++
		return `<li class="gufa-casilla"><label><input type="checkbox" data-casilla="` + s(j-1) + `"> <span>` + contenido + `</span></label></li>`
	})
	return tramoHref.ReplaceAllStringFunc(html, func(x string) string {
		a := tramoHref.FindStringSubmatch(x)
		if tramoAbsoluto.MatchString(a[1]) {
			return x
		}
		if !si(m["repo"]) {
			return a[3]
		}
		ruta := md.UnirRuta(s(m["ruta"])+"/"+s(obj(m["evaluacion"])["carpeta"]), a[1])
		return `<a href="https://github.com/` + s(m["repo"]) + "/blob/HEAD/" + ruta + `"` + a[2] + ">" + a[3] + "</a>"
	})
}

// Se buscan bloques de primer nivel: el ejemplo dentro del prompt no es una lista para marcar.
func (c *contexto) tramoValidar(v, m M) {
	dir := filepath.Join(s(m["dir"]), s(obj(m["evaluacion"])["carpeta"]))
	const archivo = "validar-proyecto.md"
	if !tramoExiste(filepath.Join(dir, archivo)) || modelo.IdiomaArchivo(dir, archivo, c.i.Codigo) != c.i.Codigo {
		return
	}
	contenido, _ := modelo.LeerMd(dir, archivo, c.i.Codigo)
	src := []byte(strings.ReplaceAll(contenido, "\r\n", "\n"))
	doc := tramoMotor.Parser().Parse(text.NewReader(src))
	var prompt string
	seccion, listaEn := 0, -1
	for nodo := doc.FirstChild(); nodo != nil; nodo = nodo.NextSibling() {
		switch bloque := nodo.(type) {
		case *ast.FencedCodeBlock, *ast.CodeBlock:
			if prompt == "" {
				prompt = strings.TrimSuffix(string(nodo.Lines().Value(src)), "\n")
			}
		case *ast.Heading:
			if bloque.Level <= 2 {
				seccion++
			}
		case *ast.List:
			if listaEn < 0 {
				for item := bloque.FirstChild(); item != nil; item = item.NextSibling() {
					if hijo := item.FirstChild(); hijo != nil {
						if _, ok := hijo.FirstChild().(*extast.TaskCheckBox); ok {
							listaEn = seccion
							break
						}
					}
				}
			}
		}
	}
	if prompt != "" {
		v["validar4"] = vista("Tramo-23", M{"materiaValidarPrompt": c.t("materia.validar.prompt"), "materiaValidarInstrucciones": c.t("materia.validar.instrucciones"), "ariaLabel": c.t("evaluarte.examinador.rotulo"), "validarPrompt": prompt, "dataSi": c.t("evaluarte.examinador.copiado"), "dataNo": c.t("evaluarte.examinador.noCopiado"), "evaluarteExaminadorCopiar": c.t("evaluarte.examinador.copiar")})
	}
	if listaEn < 0 {
		return
	}
	seccion = 0
	for nodo := doc.FirstChild(); nodo != nil; {
		siguiente := nodo.NextSibling()
		h, encabezado := nodo.(*ast.Heading)
		limite := encabezado && h.Level <= 2
		if limite {
			seccion++
		}
		if limite || seccion != listaEn || nodo.Kind() == ast.KindBlockquote {
			doc.RemoveChild(doc, nodo)
		}
		nodo = siguiente
	}
	var buf bytes.Buffer
	if err := tramoMotor.Renderer().Render(&buf, src, doc); err != nil {
		panic(err)
	}
	html := normalizarFicha(buf.String())
	bloque := M{"materiaValidarLista": c.t("materia.validar.lista"), "materiaValidarListaNota": c.t("materia.validar.listaNota"), "validarLista": tramoLista(html, m)}
	if _, ok := doc.LastChild().(*ast.List); ok {
		bloque["validarSinFinal"] = vista("Tramo-22", M{"materiaValidarListaFinal": c.t("materia.validar.listaFinal")})
	}
	v["validar"] = vista("Tramo-21", bloque)
}
