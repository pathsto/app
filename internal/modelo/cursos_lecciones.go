package modelo

import (
	"bytes"
	"fmt"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"slices"
	"strings"

	"github.com/yuin/goldmark"
	"github.com/yuin/goldmark/ast"
	"github.com/yuin/goldmark/extension"
	"github.com/yuin/goldmark/text"
)

var cursoMarkdown = goldmark.New(goldmark.WithExtensions(extension.Linkify, extension.Strikethrough, extension.TaskList, extension.NewTable(extension.WithTableCellAlignMethod(extension.TableCellAlignAttribute))))

func cursoRender(src string, transformar func(ast.Node, []byte)) string {
	data := []byte(strings.ReplaceAll(strings.ReplaceAll(src, "\r\n", "\n"), "\r", "\n"))
	doc := cursoMarkdown.Parser().Parse(text.NewReader(data))
	transformar(doc, data)
	var buf bytes.Buffer
	if err := cursoMarkdown.Renderer().Render(&buf, data, doc); err != nil {
		panic(err)
	}
	return cursoHTML(buf.String())
}

var cursoNombreLocal = regexp.MustCompile(`^[\w-][\w.-]*$`)

// Las descargas y los documentos no pueden atravesar enlaces simbólicos.
func cursoArchivoLocal(c M, ruta string) {
	p := S(c["dir"])
	for _, parte := range strings.Split(ruta, "/") {
		if !cursoNombreLocal.MatchString(parte) {
			panic(fmt.Errorf("ruta fuera del atajo o inválida: %s", ruta))
		}
		p = filepath.Join(p, parte)
		info, err := os.Lstat(p)
		if err != nil {
			panic(err)
		}
		if info.Mode()&os.ModeSymlink != 0 {
			panic(fmt.Errorf("enlace simbólico en %s", ruta))
		}
	}
	if !caminosArchivo(p) {
		panic(fmt.Errorf("se esperaba un archivo: %s", ruta))
	}
}

func DescargasCurso(c M) []string {
	rutas := []string{}
	vistos := map[string]bool{}
	agregar := func(ruta string) {
		if !vistos[ruta] {
			cursoArchivoLocal(c, ruta)
			rutas = append(rutas, ruta)
			vistos[ruta] = true
		}
	}
	for _, a := range Cadenas(c["archivos"]) {
		agregar(a)
		if strings.HasSuffix(a, ".md") && !strings.HasSuffix(a, ".en.md") {
			agregar(caminosTraduccion(a, "en"))
		}
	}
	return rutas
}

func cursoEnlaceArchivo(c M, ruta, idioma string) string {
	archivos := Cadenas(c["archivos"])
	declarado := slices.Contains(archivos, ruta)
	if !declarado && !(strings.HasSuffix(ruta, ".en.md") && slices.Contains(archivos, strings.TrimSuffix(ruta, ".en.md")+".md")) {
		panic(fmt.Errorf("%s no está en archivos", ruta))
	}
	ext := path.Ext(ruta)
	base := strings.TrimSuffix(ruta, ext)
	if idioma == "en" && ext != "" && !strings.HasSuffix(base, ".en") {
		par := base + ".en" + ext
		if slices.Contains(archivos, par) || ext == ".md" && declarado {
			ruta = par
		}
	}
	return "/atajos/" + S(c["id"]) + "/archivos/" + ruta
}

type cursoParte struct {
	id, nn, tipo string
	aparte       bool
	html         M
}

func (desde cursoParte) enlace(hacia cursoParte) string {
	unidad := ""
	if desde.aparte {
		unidad = "../"
	}
	if desde.id != hacia.id {
		unidad += "../" + hacia.id + "/"
	}
	ancla := "#c-" + hacia.nn
	if hacia.tipo == "practica" {
		ancla += "-practica"
	}
	if !hacia.aparte {
		return unidad + ancla
	}
	if desde.id == hacia.id && desde.nn == hacia.nn {
		return ancla
	}
	if hacia.tipo != "practica" {
		ancla = ""
	}
	return unidad + hacia.nn + "/" + ancla
}

var cursoAncla = regexp.MustCompile(`^#c-(\d{2})(-practica)?$`)
var cursoRuta = regexp.MustCompile(`^(?:[\w.-]+/)*[\w.-]+$`)

func cursoDestino(c M, archivos map[string]cursoParte, origen, href, idioma string) string {
	desde := archivos[origen]
	if href == "#cap-fin" {
		return href
	}
	if m := cursoAncla.FindStringSubmatch(href); m != nil {
		for _, u := range Lista(c["unidades"]) {
			if u["id"] != desde.id {
				continue
			}
			for _, k := range Lista(u["capsulas"]) {
				if Si(k["carpeta"]) && Dos(k["numero"]) == m[1] {
					return desde.enlace(cursoParte{id: desde.id, nn: m[1], tipo: strings.TrimPrefix(m[2], "-"), aparte: Si(k["grupo"])})
				}
			}
		}
	}
	if !cursoRuta.MatchString(href) {
		panic(fmt.Errorf("enlace inválido: %s", href))
	}
	ruta := path.Join(path.Dir(origen), href)
	clave := ruta
	if strings.HasSuffix(ruta, ".en.md") {
		clave = strings.TrimSuffix(ruta, ".en.md") + ".md"
	}
	if hacia, ok := archivos[clave]; ok {
		if hacia.tipo == "solucion" || hacia.tipo == "preparacion" {
			panic(fmt.Errorf("enlace a %s: %s", hacia.tipo, ruta))
		}
		return desde.enlace(hacia)
	}
	if Si(c["etapas"]) {
		if ruta == "recursos.json" || ruta == "recursos.en.json" {
			if desde.aparte {
				return "../../#fuentes"
			}
			return "../#fuentes"
		}
		return cursoEnlaceArchivo(c, ruta, idioma)
	}
	cursoArchivoLocal(c, ruta)
	if !Si(c["individual"]) {
		ruta = "atajos/" + S(c["id"]) + "/" + ruta
	}
	return "https://github.com/" + S(c["repo"]) + "/blob/main/" + ruta
}

func cursoLecciones(i *Idioma, c M) {
	dir := S(c["dir"])
	idioma := "es"
	if i.Codigo == "en" {
		idioma = "en"
	}
	var manifiesto M
	if !Si(c["etapas"]) {
		cursoArchivoLocal(c, "lecciones.json")
		manifiesto = caminosObjeto(filepath.Join(dir, "lecciones.json"))
	}
	// Primero reunir todos los destinos: una lectura puede enlazar una etapa posterior.
	archivos := map[string]cursoParte{}
	for _, u := range Lista(c["unidades"]) {
		id := S(u["id"])
		rutas := Obj(manifiesto[id])
		if rutas == nil && !Si(c["etapas"]) {
			continue
		}
		lecciones := M{}
		u["lecciones"] = lecciones
		for _, k := range Lista(u["capsulas"]) {
			if !Si(k["carpeta"]) {
				continue
			}
			nn := Dos(k["numero"])
			html := M{}
			lecciones[nn] = html
			Obj(k["detalle"])["lecciones"] = html
			partes := Obj(rutas[nn])
			if l := Obj(k["leccion"]); l != nil {
				partes = M{"preparacion": Obj(l["preparacion"])["texto"], "lectura": l["lectura"], "practica": l["practica"], "solucion": l["solucion"]}
			}
			for tipo, a := range partes {
				if Si(a) {
					archivos[S(a)] = cursoParte{id, nn, tipo, Si(k["grupo"]), html}
				}
			}
		}
	}
	for ruta, parte := range archivos {
		nombre := ruta
		if idioma == "en" {
			nombre = caminosTraduccion(ruta, "en")
		}
		cursoArchivoLocal(c, nombre)
		cuerpo, _ := LeerMd(dir, nombre, caminosOriginal)
		parte.html[parte.tipo] = cursoRender(cuerpo, func(doc ast.Node, _ []byte) {
			_ = ast.Walk(doc, func(n ast.Node, entrada bool) (ast.WalkStatus, error) {
				if !entrada {
					return ast.WalkContinue, nil
				}
				switch x := n.(type) {
				case *ast.Heading:
					extra := 3
					if parte.tipo == "lectura" {
						extra = 2
					}
					x.Level = min(6, x.Level+extra)
				case *ast.Link:
					x.Destination = []byte(cursoDestino(c, archivos, ruta, string(x.Destination), idioma))
				case *ast.Image, *ast.RawHTML, *ast.HTMLBlock:
					panic(fmt.Errorf("%s: HTML e imágenes no admitidos", nombre))
				}
				return ast.WalkContinue, nil
			})
		})
	}
}

var cursoSublista = regexp.MustCompile(`(<li>[^\n]*)\n(<[uo]l[ >])`)

// Igualar el escape y los saltos de tabla del Markdown de los cursos.
func cursoHTML(html string) string {
	html = cursoSublista.ReplaceAllString(html, "$1$2")
	html = strings.ReplaceAll(html, "<li>\n", "<li>")
	html = strings.ReplaceAll(html, "</tbody>\n</table>", "</tbody></table>")
	html = strings.ReplaceAll(html, "<tbody>\n<tr>", "<tbody><tr>")
	return strings.ReplaceAll(html, "'", "&#39;")
}
