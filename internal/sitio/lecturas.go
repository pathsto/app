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
	motor      *md.Motor
}

func cargar(f *armar.Fuentes) (*lecturas, error) {
	s := f.Sitio
	l := &lecturas{documentos: map[string]*contenido.Documento{}, textos: f.Textos, motor: f.Datos.PorIdioma[f.Datos.Idiomas[0]].Motor}
	var e error
	for _, p := range append(s.Caminos, s.Bases...) {
		for ruta, d := range p.Documentos {
			nombre, e := filepath.Abs(filepath.Join(p.Dir, ruta))
			if e != nil {
				return nil, e
			}
			l.documentos[nombre] = d
		}
	}
	l.wiki, e = md.LeerCacheWikipedia(os.Getenv("WIKIPEDIA_CACHE"))
	return l, e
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
	src := fuenteMD(b)
	html := l.motor.HTML(src, op)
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

func fuenteMD(b []byte) string {
	return cabecera.ReplaceAllString(strings.ReplaceAll(string(b), "\r\n", "\n"), "")
}
