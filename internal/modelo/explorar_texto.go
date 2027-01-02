package modelo

import (
	"regexp"
	"strings"
)

var (
	explorarEtiquetas  = regexp.MustCompile(`<[^>]*>|[<>]`)
	explorarRotulo     = regexp.MustCompile(`(?i)^(fuentes?|sources?|solo consulta|(for )?(reference|consultation) only|look only|para leer en la fuente|read it at the source)(,[^:.]{0,40})?[:.]|^(fuentes|sources)$`)
	explorarCita       = regexp.MustCompile(`(?i)\bCC BY(-[A-Z]{2})* \d|, (solo enlace|link only)\.`)
	explorarLicencia   = regexp.MustCompile(`(?i)\bCC BY\b|\bCC0\b|\bGPL\b|solo enlace|link only|©`)
	explorarObra       = regexp.MustCompile(`(?i)adaptaci[oó]n|adaptad[oa]|adapted|adaptation|palabras propias|our own words|traducci[oó]n de|translated from|^(referencia|reference|solo enlace|link only)\b`)
	explorarFuentes    = regexp.MustCompile(`(?i)^(para seguir leyendo|further reading|fuentes de este bloque|sources for this block)$`)
	explorarEncabezado = regexp.MustCompile(`<h[1-6]\b`)
	explorarParrafo    = regexp.MustCompile(`(?s)<p\b[^>]*>.*?</p>`)
	explorarBloque     = explorarBloques()
)

// La etiqueta de cierre debe coincidir con la apertura; RE2 no admite referencias hacia atrás.
func explorarBloques() *regexp.Regexp {
	patrones := []string{explorarParrafo.String()}
	for _, nivel := range []string{"h1", "h2", "h3", "h4", "h5", "h6"} {
		patrones = append(patrones, `<`+nivel+`\b[^>]*>.*?</`+nivel+`>`)
	}
	return regexp.MustCompile(strings.Join(patrones, "|"))
}

func explorarTexto(html string) string {
	return strings.Join(strings.Fields(explorarEtiquetas.ReplaceAllString(html, "")), " ")
}

// Se descarta toda la sección de fuentes, incluidos los subtítulos de nivel inferior.
func explorarSinFuentes(html string) string {
	var b strings.Builder
	var nivel byte
	desde := 0
	for _, h := range explorarEncabezado.FindAllStringIndex(html, -1) {
		pos := h[0]
		n := html[pos+2]
		if nivel != 0 {
			if n > nivel {
				continue
			}
			desde = pos
			nivel = 0
		}
		cierre := strings.Index(html[pos:], "</h"+string(n)+">")
		if cierre >= 0 && explorarFuentes.MatchString(explorarTexto(html[pos:pos+cierre+5])) {
			b.WriteString(html[desde:pos])
			nivel = n
		}
	}
	if nivel == 0 {
		b.WriteString(html[desde:])
	}
	return explorarParrafo.ReplaceAllStringFunc(b.String(), func(p string) string {
		t := explorarTexto(p)
		if explorarRotulo.MatchString(t) || explorarCita.MatchString(t) || (explorarLicencia.MatchString(t) && explorarObra.MatchString(t)) {
			return ""
		}
		return p
	})
}

// La plantilla se reconoce por aparecer en cinco páginas distintas, no por el total de repeticiones.
func explorarLimpiar(registros []M) {
	const repetido = 5
	veces := map[string]int{}
	for _, r := range registros {
		cuerpo := explorarSinFuentes(S(r["cuerpo"]))
		r["cuerpo"] = cuerpo
		vistos := map[string]bool{}
		for _, b := range explorarBloque.FindAllString(cuerpo, -1) {
			t := explorarTexto(b)
			if !vistos[t] {
				vistos[t] = true
				veces[t]++
			}
		}
	}
	for _, r := range registros {
		r["cuerpo"] = explorarBloque.ReplaceAllStringFunc(S(r["cuerpo"]), func(b string) string {
			if veces[explorarTexto(b)] >= repetido {
				return ""
			}
			return b
		})
	}
}
