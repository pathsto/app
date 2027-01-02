package sitio

import (
	"fmt"
	"html/template"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/pathsto/app/internal/armar"
	"github.com/pathsto/app/internal/contenido"
	"github.com/pathsto/app/internal/md"
	"github.com/pathsto/app/internal/textos"
	"golang.org/x/net/html"
)

type lecturas struct {
	textos     *textos.Catalogo
	wiki       map[string]md.EntradaWikipedia
	documentos map[string]*contenido.Documento
	medios     *armar.Medios
}

func cargar() (*lecturas, error) {
	c, e := contenido.Configuracion()
	if e != nil {
		return nil, e
	}
	s, e := c.Entorno().Cargar("es")
	if e != nil {
		return nil, e
	}
	l := &lecturas{documentos: map[string]*contenido.Documento{}}
	for _, p := range append(s.Caminos, s.Bases...) {
		for ruta, d := range p.Documentos {
			if strings.HasSuffix(ruta, ".md") {
				nombre, e := filepath.Abs(filepath.Join(p.Dir, ruta))
				if e != nil {
					return nil, e
				}
				l.documentos[nombre] = d
			}
		}
	}
	l.textos, e = textos.Cargar("site/src/textos")
	if e != nil {
		return nil, e
	}
	l.wiki, e = md.LeerCacheWikipedia(os.Getenv("WIKIPEDIA_CACHE"))
	return l, e
}

type lote map[armar.Medio]string

func formula(t string, b bool) armar.Medio {
	modo := "linea"
	if b {
		modo = "bloque"
	}
	return armar.Medio{Fuente: t, Modo: modo}
}
func (l lote) Formula(t string, b bool) (string, error) { return l[formula(t, b)], nil }
func (l lote) Diagrama(t string) (string, error) {
	return l[armar.Medio{Fuente: t, Modo: "diagrama"}], nil
}

var cabecera = regexp.MustCompile("(?s)^---\n.*?\n---\n?")

func (l *lecturas) documento(x map[string]any, idioma string) (string, error) {
	texto := func(k string) string { s, _ := x[k].(string); return s }
	op := md.OpcionesClase{DirClase: texto("dirClase"), Archivo: texto("archivo"), Repo: texto("repo"), RutaMateria: texto("rutaMateria")}
	ruta := filepath.Join(op.DirClase, op.Archivo)
	d := l.documentos[ruta]
	if d == nil {
		return "", fmt.Errorf("documento no declarado: %s", ruta)
	}
	b := d.Original
	if idioma == "en" {
		b = d.Ingles
	}
	src := cabecera.ReplaceAllString(strings.ReplaceAll(string(b), "\r\n", "\n"), "")
	var pedidos []armar.Medio
	if strings.Contains(src, "$") || strings.Contains(src, "mermaid") {
		medios := md.ExtraerMedios(src)
		for _, f := range medios.Formulas {
			pedidos = append(pedidos, formula(f.Tex, f.Aparte))
		}
		for _, d := range medios.Diagramas {
			pedidos = append(pedidos, armar.Medio{Fuente: d.Fuente, Modo: "diagrama"})
		}
	}
	html := ""
	if len(pedidos) > 0 {
		resultados, e := l.medios.Render(pedidos)
		if e != nil {
			return "", e
		}
		cache := lote{}
		for i, x := range pedidos {
			cache[x] = resultados[i]
		}
		html = md.Nuevo(cache).HTML(src, op)
	} else {
		html = md.HTML(src, op)
	}
	if strings.Contains(html, "wikipedia.org/wiki/") {
		html = normalizarFicha(html)
	}
	if id := texto("indice"); id != "" {
		html, _ = md.Indexar(html, id)
	}
	return html, nil
}

func (l *lecturas) markdown(x map[string]any) (template.HTML, error) {
	idioma, _ := x["idioma"].(string)
	pagina, _ := x["pagina"].(string)
	cuerpo, _ := x["html"].(string)
	if doc, ok := x["html"].(map[string]any); ok {
		var e error
		cuerpo, e = l.documento(doc, idioma)
		if e != nil {
			return "", e
		}
	}
	t := l.textos.Traductor(pagina).T
	resultado := md.ProcesarMd(cuerpo, md.OpcionesMd{IdiomaPagina: pagina, IdiomaTexto: idioma, EtiquetaTabla: t("tabla"), CacheWikipedia: l.wiki, Ampliar: md.TextosAmpliar{Nombre: t("diagrama.nombre"), Ampliar: t("diagrama.ampliar"), Cerrar: t("diagrama.cerrar")}, TextosWikipedia: md.TextosWikipedia{Cerrar: t("wikipedia.cerrar"), Fuente: t("wikipedia.fuente"), Leer: t("wikipedia.leer")}})
	if nota, _ := x["nota"].(string); nota != "" {
		resultado = fmt.Sprintf(`<p class="gufa-nota gufa-sin-traducir not-content" lang="%s">%s</p>`, template.HTMLEscapeString(pagina), template.HTMLEscapeString(nota)) + resultado
	}
	return template.HTML(resultado), nil
}

// El identificador de cada ficha se deriva del HTML completo. Conservar los
// separadores de tabla y las entidades de texto del formato publicado, sin
// reescribir los atributos ni volver a serializar los elementos.
func normalizarFicha(s string) string {
	s = strings.ReplaceAll(s, "<tbody>\n<tr>", "<tbody><tr>")
	s = strings.ReplaceAll(s, "</tbody>\n</table>", "</tbody></table>")
	if !strings.Contains(s, "'") {
		return s
	}
	z := html.NewTokenizer(strings.NewReader(s))
	var b strings.Builder
	for {
		tipo := z.Next()
		if tipo == html.ErrorToken {
			break
		}
		if tipo == html.TextToken {
			b.WriteString(strings.ReplaceAll(string(z.Raw()), "'", "&#39;"))
		} else {
			b.Write(z.Raw())
		}
	}
	return b.String()
}
