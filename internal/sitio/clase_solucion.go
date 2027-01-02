package sitio

import (
	"fmt"
	"math"
	"regexp"
	"strings"
	"unicode/utf16"

	"github.com/pathsto/app/internal/modelo"
)

func (c *contexto) claseDocumento(m, cl M, archivo, indice string) M {
	return M{"html": M{"dirClase": cl["dir"], "archivo": archivo, "repo": m["repo"], "rutaMateria": m["ruta"], "indice": indice}, "idioma": modelo.IdiomaArchivo(s(cl["dir"]), archivo, c.i.Codigo), "pagina": c.i.Codigo}
}

func (c *contexto) vpaso(p M, slots ...M) M {
	m, cl, paso := obj(p["materia"]), obj(p["clase"]), obj(p["paso"])
	volver := c.url(s(m["carrera"]), "tramos", s(m["id"]), claseNumero(cl)) + "#paso-" + s(paso["id"])
	rotulo := `<a href="` + claseEscape.Replace(volver) + `">` + claseEscape.Replace(s(cl["titulo"])) + "</a>"
	doc := c.claseDocumento(m, cl, s(paso["solucion"]), "")
	doc["class"] = "gufa-solucion"
	titulo := c.t("clase.solucion")
	return vista("paso", M{"Pagina": c.vPagina(M{
		"titulo": titulo, "tituloPestana": titulo + " · " + s(cl["titulo"]), "idioma": c.i.Codigo, "rotulo": rotulo, "ancho": "lectura", "avisos": false, "sinVecinas": true, "sinIndexar": true,
	}, M{"default": vista("paso-1", M{"Md": c.vMd(doc), "href": volver, "claseSolucionVolver": c.t("clase.solucionVolver")})})})
}

var (
	clasePre     = regexp.MustCompile(`(?s)<pre.*?</pre>`)
	claseFormula = regexp.MustCompile(`(?s)<span class="katex-display".*?</span>\s*</span>\s*</span>`)
	claseFila    = regexp.MustCompile(`(?s)<tr[\s>].*?</tr>`)
	claseCelda   = regexp.MustCompile(`(?s)<t[dh][^>]*>(.*?)</t[dh]>`)
	claseParrafo = regexp.MustCompile(`<(p|li|h[1-6]|dt|dd)[\s>]`)
	claseTag     = regexp.MustCompile(`<[^>]+>`)
	claseEntidad = regexp.MustCompile(`(?i)&[a-z#0-9]+;`)
)

// La estimación reserva el alto de la solución mientras se descarga, en líneas de texto.
func claseAlto(html string, ancho float64) float64 {
	letras := func(x string) float64 {
		plano := claseEntidad.ReplaceAllString(claseTag.ReplaceAllString(x, ""), "x")
		return float64(len(utf16.Encode([]rune(strings.Join(strings.Fields(plano), " ")))))
	}
	alto := 0.0
	html = clasePre.ReplaceAllStringFunc(html, func(pre string) string {
		lineas := strings.Count(strings.TrimSuffix(claseTag.ReplaceAllString(pre, ""), "\n"), "\n") + 1
		alto += float64(lineas)*(0.9*(1.5/1.65)) + 1.8
		return ""
	})
	html = claseFormula.ReplaceAllStringFunc(html, func(string) string { alto += 2.6; return "" })
	html = claseFila.ReplaceAllStringFunc(html, func(fila string) string {
		celdas := claseCelda.FindAllStringSubmatch(fila, -1)
		mayor := 1.0
		for _, celda := range celdas {
			mayor = max(mayor, letras(celda[1]))
		}
		alto += 0.95*max(1, math.Ceil(mayor/(ancho*1.1/float64(max(1, len(celdas)))))) + 0.5
		return ""
	})
	for {
		m := claseParrafo.FindStringSubmatchIndex(html)
		if m == nil {
			break
		}
		tag := html[m[2]:m[3]]
		html = html[m[1]:]
		texto, resto, ok := strings.Cut(html, "</"+tag+">")
		if !ok {
			continue
		}
		html = resto
		largo := letras(texto)
		if largo == 0 {
			continue
		}
		escala, margen := 1.0, 1/1.65
		if tag[0] == 'h' {
			largo *= 1.2
			escala = 1.2 * (1.3 / 1.65)
			margen = 2.1 * 1.2
		} else if tag == "li" {
			margen = 0.35 / 1.65
		}
		alto += max(1, math.Ceil(largo/ancho))*escala + margen
	}
	return math.Round((alto+0.3)*10) / 10
}

func (c *contexto) claseLugar(m, cl, p M) M {
	href := c.url(s(m["carrera"]), "tramos", s(m["id"]), claseNumero(cl), "solucion", s(p["id"]))
	doc := c.claseDocumento(m, cl, s(p["solucion"]), "")
	idioma := s(doc["idioma"])
	cuerpo, err := c.lecturas.documento(obj(doc["html"]), idioma)
	if err != nil {
		panic(err)
	}
	nota := 0.0
	if idioma != c.i.Codigo {
		nota = 1.6
	}
	t := c.t
	return vista("solucionOculta", M{"dataSolucion": href, "style": fmt.Sprintf("--alto:%glh;--alto-celu:%glh", claseAlto(cuerpo, 74)+nota, claseAlto(cuerpo, 40)+nota),
		"intentoNota": t("intento.nota"), "intentoBoton": t("intento.boton"), "claseSolucionCargando": t("clase.solucionCargando"), "claseSolucionReintentar": t("clase.solucionReintentar"), "claseSolucionVer": t("clase.solucionVer")})
}
