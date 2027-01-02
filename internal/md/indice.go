package md

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"

	"golang.org/x/text/unicode/norm"
)

// Seccion representa una entrada del índice de encabezados (h2 y h3) de una lectura o clase.
type Seccion struct {
	ID    string `json:"id"`
	Texto string `json:"texto"`
	Nivel int    `json:"nivel"`
}

var (
	reTagsHTML  = regexp.MustCompile(`<[^>]+>`)
	reEntidades = regexp.MustCompile(`&(amp|lt|gt|quot|#39|nbsp);`)
	reNoAlnum   = regexp.MustCompile(`[^a-z0-9]+`)
	reH1Minutos = regexp.MustCompile(`(?i)(<h1[^>]*>[\s\S]*?)\s*\(\d+\s*min(?:utos)?\)\s*(</h1>)`)
	reAbrirH23  = regexp.MustCompile(`<h([23])(\s[^>]*)?>`)
	reTieneID   = regexp.MustCompile(`\sid=`)
	reTabla     = regexp.MustCompile(`<table>[\s\S]*?</table>`)
	reTH        = regexp.MustCompile(`<th[^>]*>([\s\S]*?)</th>`)
)

var mapaEntidades = map[string]string{
	"amp":  "&",
	"lt":   "<",
	"gt":   ">",
	"quot": `"`,
	"#39":  "'",
	"nbsp": " ",
}

func textoPlanoHTML(htmlStr string) string {
	sinTags := reTagsHTML.ReplaceAllString(htmlStr, "")
	sinEnt := reEntidades.ReplaceAllStringFunc(sinTags, func(m string) string {
		k := m[1 : len(m)-1]
		if v, ok := mapaEntidades[k]; ok {
			return v
		}
		return m
	})
	return strings.TrimSpace(sinEnt)
}

func slugSeccion(t string) string {
	nfd := norm.NFD.String(t)
	var b strings.Builder
	b.Grow(len(nfd))
	for _, r := range nfd {
		// Quitar marcas diacríticas combinantes U+0300..U+036F, como en lectura.ts.
		if r >= 0x0300 && r <= 0x036f {
			continue
		}
		b.WriteRune(r)
	}
	s := strings.ToLower(b.String())
	s = reNoAlnum.ReplaceAllString(s, "-")
	s = strings.Trim(s, "-")
	if s == "" {
		return "seccion"
	}
	return s
}

// Indexar agrega un id determinista con prefijo a cada h2 y h3 sin id previo,
// quita "(N min)" del primer h1 y devuelve el HTML y la lista de secciones (paridad con lectura.ts:indexar).
func Indexar(htmlStr, prefijo string) (string, []Seccion) {
	sinMinutos := htmlStr
	if loc := reH1Minutos.FindStringSubmatchIndex(htmlStr); loc != nil {
		sinMinutos = htmlStr[:loc[0]] + htmlStr[loc[2]:loc[3]] + htmlStr[loc[4]:loc[5]] + htmlStr[loc[1]:]
	}

	usados := make(map[string]bool)
	secciones := []Seccion{}

	var out strings.Builder
	out.Grow(len(sinMinutos) + 128)
	pos := 0
	for pos < len(sinMinutos) {
		loc := reAbrirH23.FindStringSubmatchIndex(sinMinutos[pos:])
		if loc == nil {
			out.WriteString(sinMinutos[pos:])
			break
		}
		inicio := pos + loc[0]
		finAbrir := pos + loc[1]
		nivelStr := sinMinutos[pos+loc[2] : pos+loc[3]]
		attrs := ""
		if loc[4] >= 0 {
			attrs = sinMinutos[pos+loc[4] : pos+loc[5]]
		}
		cierreTag := "</h" + nivelStr + ">"
		idxCierre := strings.Index(sinMinutos[finAbrir:], cierreTag)
		if idxCierre < 0 {
			out.WriteString(sinMinutos[pos:])
			break
		}
		finCierre := finAbrir + idxCierre + len(cierreTag)
		dentro := sinMinutos[finAbrir : finAbrir+idxCierre]

		out.WriteString(sinMinutos[pos:inicio])
		if attrs != "" && reTieneID.MatchString(attrs) {
			out.WriteString(sinMinutos[inicio:finCierre])
		} else {
			texto := textoPlanoHTML(dentro)
			base := prefijo + "-" + slugSeccion(texto)
			id := base
			for k := 2; usados[id]; k++ {
				id = fmt.Sprintf("%s-%d", base, k)
			}
			usados[id] = true
			nivel, _ := strconv.Atoi(nivelStr)
			secciones = append(secciones, Seccion{ID: id, Texto: texto, Nivel: nivel})
			fmt.Fprintf(&out, `<h%s id="%s"%s>%s</h%s>`, nivelStr, id, attrs, dentro, nivelStr)
		}
		pos = finCierre
	}

	return out.String(), secciones
}

// EnvolverTablas envuelve cada <table> en un contenedor desplazable y accesible
// nombrado por sus encabezados <th> (paridad con lectura.ts:envolverTablas y Md.astro).
func EnvolverTablas(htmlStr, etiqueta string) string {
	if etiqueta == "" {
		etiqueta = "Tabla"
	}
	if !strings.Contains(htmlStr, "<table>") {
		return htmlStr
	}
	return reTabla.ReplaceAllStringFunc(htmlStr, func(tabla string) string {
		matches := reTH.FindAllStringSubmatch(tabla, -1)
		var encs []string
		for _, m := range matches {
			if txt := textoPlanoHTML(m[1]); txt != "" {
				encs = append(encs, txt)
			}
		}
		nombre := etiqueta
		if len(encs) > 0 {
			nombre = etiqueta + ": " + strings.Join(encs, ", ")
		}
		return `<div class="gufa-tabla" role="region" tabindex="0" aria-label="` + escaparAtributo(nombre) + `">` + tabla + `</div>`
	})
}

// TextosAmpliar agrupa las etiquetas de accesibilidad para conAmpliar (lectura.ts).
type TextosAmpliar struct {
	Nombre  string `json:"nombre"`
	Ampliar string `json:"ampliar"`
	Cerrar  string `json:"cerrar"`
}

var (
	reDataAmpliarAttr = regexp.MustCompile(`\sdata-ampliar="(\d+)"`)
	reSrcAttr         = regexp.MustCompile(`\ssrc="([^"]+)"`)
	reAbrirA          = regexp.MustCompile(`(?i)<a\b[^>]*>`)
	rePImgAmpliar     = regexp.MustCompile(`^<p>\s*(<img\b[^>]*\sdata-ampliar="[^>]*>)\s*</p>`)
	reImgAmpliar      = regexp.MustCompile(`^<img\b[^>]*\sdata-ampliar="[^>]*>`)
	reFiguraDiagrama  = regexp.MustCompile(`<figure class="gufa-diagrama"([^>]*)>(<svg id="([^"]+)"[^>]*>)([\s\S]*?)</figure>`)
	reAnchoDiagrama   = regexp.MustCompile(`(?:style="|;)width:(\d+)px;max-width:none`)
)

func textoHTMLMin(t string) string {
	return strings.ReplaceAll(strings.ReplaceAll(t, "&", "&amp;"), "<", "&lt;")
}

func enlaceAmpliar(etiqueta, href, ancho, volver string, textos TextosAmpliar, idioma string) string {
	lang := ""
	if idioma != "" {
		lang = ` lang="` + escaparAtributo(idioma) + `"`
	}
	idAttr := ""
	cerrarLink := ""
	if volver != "" {
		idAttr = ` id="` + volver + `"`
		cerrarLink = `<a class="gufa-ampliar-cerrar" href="#` + volver + `">` + textoHTMLMin(textos.Cerrar) + `</a>`
	}
	return `<` + etiqueta + ` class="gufa-ampliar" data-desde="` + ancho + `"` + lang + idAttr + `>` +
		`<style>@container (min-width:` + ancho + `px){[data-desde="` + ancho + `"]>a{display:none}}</style>` +
		`<a href="` + href + `" data-nombre="` + escaparAtributo(textos.Nombre) + `" data-cerrar="` + escaparAtributo(textos.Cerrar) + `">` + textoHTMLMin(textos.Ampliar) + `</a>` +
		cerrarLink + `</` + etiqueta + `>`
}

func ampliarDeImagen(etiqueta, img string, textos TextosAmpliar, idioma string) string {
	mAncho := reDataAmpliarAttr.FindStringSubmatch(img)
	mSrc := reSrcAttr.FindStringSubmatch(img)
	if mAncho == nil || mSrc == nil {
		return ""
	}
	return enlaceAmpliar(etiqueta, mSrc[1], mAncho[1], "", textos, idioma)
}

// ConAmpliar agrega debajo de cada SVG con data-ampliar o diagrama Mermaid el enlace
// para verlo a tamaño natural (paridad con lectura.ts:conAmpliar).
func ConAmpliar(htmlStr string, textos TextosAmpliar, idioma string) string {
	salida := htmlStr
	if strings.Contains(salida, "data-ampliar=") {
		var b strings.Builder
		b.Grow(len(salida) + 256)
		i := 0
		for i < len(salida) {
			if salida[i] != '<' {
				next := strings.IndexByte(salida[i:], '<')
				if next < 0 {
					b.WriteString(salida[i:])
					break
				}
				b.WriteString(salida[i : i+next])
				i += next
				continue
			}
			// 1. Enlace <a>...</a>: quitar data-ampliar interno sin agregar otro enlace.
			if loc := reAbrirA.FindStringIndex(salida[i:]); loc != nil && loc[0] == 0 {
				if idxCierre := strings.Index(strings.ToLower(salida[i+loc[1]:]), "</a>"); idxCierre >= 0 {
					fin := i + loc[1] + idxCierre + 4
					bloque := salida[i:fin]
					b.WriteString(reDataAmpliarAttr.ReplaceAllString(bloque, ""))
					i = fin
					continue
				}
			}
			// 2. Imagen sola en párrafo <p><img ... data-ampliar="..."></p>.
			if m := rePImgAmpliar.FindStringSubmatchIndex(salida[i:]); m != nil {
				todo := salida[i : i+m[1]]
				sola := salida[i+m[2] : i+m[3]]
				b.WriteString(reDataAmpliarAttr.ReplaceAllString(todo, ""))
				b.WriteString(ampliarDeImagen("div", sola, textos, idioma))
				i += m[1]
				continue
			}
			// 3. Imagen en línea <img ... data-ampliar="...">.
			if m := reImgAmpliar.FindStringIndex(salida[i:]); m != nil {
				todo := salida[i : i+m[1]]
				b.WriteString(reDataAmpliarAttr.ReplaceAllString(todo, ""))
				b.WriteString(ampliarDeImagen("span", todo, textos, idioma))
				i += m[1]
				continue
			}
			b.WriteByte('<')
			i++
		}
		salida = b.String()
	}

	if strings.Contains(salida, `class="gufa-diagrama"`) {
		salida = reFiguraDiagrama.ReplaceAllStringFunc(salida, func(todo string) string {
			m := reFiguraDiagrama.FindStringSubmatch(todo)
			if m == nil {
				return todo
			}
			attrs, svg, id, resto := m[1], m[2], m[3], m[4]
			figura := `<figure class="gufa-diagrama" aria-label="` + escaparAtributo(textos.Nombre) + `"` + attrs + `>` + svg + resto + `</figure>`
			if ma := reAnchoDiagrama.FindStringSubmatch(svg); ma != nil {
				return figura + enlaceAmpliar("div", "#"+id, ma[1], id+"-ampliar", textos, idioma)
			}
			return figura
		})
	}
	return salida
}

// OpcionesMd configura la tubería completa de Md.astro: tablas, diagramas ampliables y fichas de Wikipedia.
type OpcionesMd struct {
	EtiquetaTabla   string
	Ampliar         TextosAmpliar
	IdiomaPagina    string
	IdiomaTexto     string
	CacheWikipedia  map[string]EntradaWikipedia
	TextosWikipedia TextosWikipedia
}

// ProcesarMd aplica en orden EnvolverTablas, ConAmpliar y PalabrasClave (paridad con Md.astro).
func ProcesarMd(htmlStr string, opts OpcionesMd) string {
	conTablas := EnvolverTablas(htmlStr, opts.EtiquetaTabla)
	idiomaAmpliar := ""
	if opts.IdiomaTexto != "" && opts.IdiomaPagina != "" && opts.IdiomaTexto != opts.IdiomaPagina {
		idiomaAmpliar = opts.IdiomaPagina
	}
	conDiagramas := ConAmpliar(conTablas, opts.Ampliar, idiomaAmpliar)
	if len(opts.CacheWikipedia) == 0 {
		return conDiagramas
	}
	return PalabrasClave(conDiagramas, opts.CacheWikipedia, opts.TextosWikipedia, opts.IdiomaPagina)
}
