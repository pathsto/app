package modelo

import (
	"path/filepath"
	"regexp"
	"strings"

	"github.com/pathsto/app/internal/textos"
	"github.com/yuin/goldmark/ast"
)

var (
	cursoTitulo  = regexp.MustCompile(`^\s*# .*\n`)
	cursoParrafo = regexp.MustCompile(`\n{2,}`)
	cursoFuentes = regexp.MustCompile(`(\]\(recursos\.json\)) · \[[^\]]+\]\(recursos\.[a-z]{2,3}\.json\)$`)
	cursoIdioma  = regexp.MustCompile(`\.[a-z]{2,3}\.(md|json)$`)
	cursoExterno = regexp.MustCompile(`^(?:#|\w+:)`)
	cursoGuia    = regexp.MustCompile(`^(?:[\w-]+/)*(?:[\w-]+(?:\.[a-z]{2,3})?\.md|[\w-]+/)$`)
	cursoMinutos = regexp.MustCompile(`^[\s·]*\d+ min[\s·]*$`)
	cursoLink    = regexp.MustCompile(`(?s)<a href="([^"]+)"[^>]*>.*?</a>`)
)

func cursoEsIndice(n ast.Node, data []byte, etapas bool, destino func(string) string) bool {
	if n.Kind() != ast.KindList {
		return false
	}
	for item := n.FirstChild(); item != nil; item = item.NextSibling() {
		hay := false
		for bloque := item.FirstChild(); bloque != nil; bloque = bloque.NextSibling() {
			for parte := bloque.FirstChild(); parte != nil; parte = parte.NextSibling() {
				switch x := parte.(type) {
				case *ast.Link:
					href := destino(string(x.Destination))
					if href == "" || href == "#fuentes" {
						return false
					}
					hay = true
				case *ast.Emphasis:
					if !etapas || x.Level != 2 {
						return false
					}
				case *ast.Text:
					// Goldmark puede separar los minutos y su unidad en nodos contiguos.
					start, stop := x.Segment.Start, x.Segment.Stop
					for {
						siguiente, ok := parte.NextSibling().(*ast.Text)
						if !ok {
							break
						}
						parte = siguiente
						stop = siguiente.Segment.Stop
					}
					raw := string(data[start:stop])

					if strings.TrimSpace(strings.ReplaceAll(raw, "·", " ")) != "" && !(etapas && cursoMinutos.MatchString(raw)) {
						return false
					}
				default:
					return false
				}
			}
		}
		if !hay {
			return false
		}
	}
	return true
}

func InicioCurso(i *Idioma, c M) M {
	dir := S(c["dir"])
	if !caminosArchivo(filepath.Join(dir, "INICIO.md")) {
		return nil
	}
	texto, en := LeerMd(dir, "INICIO.md", i.Codigo)
	cuerpo := strings.TrimSpace(cursoTitulo.ReplaceAllString(texto, ""))
	atajo := c["coleccion"] == "atajos"
	etapas := Si(c["etapas"])
	resumen := ""
	enlaces, preguntas := map[string]string{}, map[string]string{}
	if atajo {
		parrafos := cursoParrafo.Split(cuerpo, -1)
		estado := "**" + textos.Traductor(en).T("atajos.borrador") + "** · "
		if strings.HasPrefix(parrafos[0], estado) {
			resumen = strings.TrimPrefix(parrafos[0], estado)
			parrafos = parrafos[1:]
		}
		if len(parrafos) > 0 && c["descripcion"] != nil && strings.TrimSpace(parrafos[0]) == strings.TrimSpace(S(c["descripcion"])) {
			parrafos = parrafos[1:]
		}
		if j := len(parrafos) - 1; j >= 0 {
			parrafos[j] = cursoFuentes.ReplaceAllString(parrafos[j], "$1")
		}
		cuerpo = strings.Join(parrafos, "\n\n")
		for _, u := range Lista(c["unidades"]) {
			for _, k := range Lista(u["capsulas"]) {
				if !Si(k["carpeta"]) {
					continue
				}
				url := URLParte(i, c, u, k)
				if l := Obj(k["leccion"]); l != nil {
					enlaces[S(l["lectura"])] = url
					if Si(l["practica"]) {
						enlaces[S(l["practica"])] = URLParte(i, c, u, k, "practica")
					}
					continue
				}
				ruta := cursoCarpeta(u, k) + "/"
				enlaces[ruta+"texto.md"] = url
				enlaces[ruta+"capsula.json"] = url + "-pregunta-1"
				preguntas[url+"-pregunta-1"] = S(k["titulo"])
			}
		}
		enlaces["recursos.json"] = "#fuentes"
	}
	destino := func(href string) string {
		return enlaces[cursoIdioma.ReplaceAllString(strings.TrimPrefix(href, "./"), ".$1")]
	}
	tieneIndice := false
	html := cursoRender(cuerpo, func(doc ast.Node, data []byte) {
		// El plan ya contiene el índice. Quitar también el título que lo presenta.
		if atajo {
			for n := doc.FirstChild(); n != nil; {
				siguiente := n.NextSibling()
				if cursoEsIndice(n, data, etapas, destino) {
					tieneIndice = true
					if previo := n.PreviousSibling(); previo != nil && previo.Kind() == ast.KindHeading {
						doc.RemoveChild(doc, previo)
					}
					doc.RemoveChild(doc, n)
				}
				n = siguiente
			}
		}
		var quitar []ast.Node
		_ = ast.Walk(doc, func(n ast.Node, entrada bool) (ast.WalkStatus, error) {
			if !entrada {
				return ast.WalkContinue, nil
			}
			switch x := n.(type) {
			case *ast.RawHTML, *ast.HTMLBlock:
				quitar = append(quitar, n)
			case *ast.Link:
				if !atajo {
					break
				}
				ruta := strings.TrimPrefix(string(x.Destination), "./")
				if url := destino(string(x.Destination)); url != "" {
					x.Destination = []byte(url)
				} else if etapas && !cursoExterno.MatchString(ruta) {
					x.Destination = []byte(cursoEnlaceArchivo(c, ruta, i.Codigo))
				} else if !etapas && Si(c["individual"]) && cursoGuia.MatchString(ruta) {
					vista := "blob"
					if strings.HasSuffix(ruta, "/") {
						vista = "tree"
					}
					x.Destination = []byte("https://github.com/" + S(c["repo"]) + "/" + vista + "/main/" + ruta)
				}
			}
			return ast.WalkContinue, nil
		})
		for _, n := range quitar {
			n.Parent().RemoveChild(n.Parent(), n)
		}
	})
	if atajo {
		html = cursoLink.ReplaceAllStringFunc(html, func(link string) string {
			href := cursoLink.FindStringSubmatch(link)[1]
			if href == "#fuentes" {
				return `<a href="#fuentes">` + i.T.T("capsulas.fuentes") + "</a>"
			}
			if titulo := preguntas[href]; titulo != "" {
				etiqueta := i.T.T("atajos.preguntaDe", M{"titulo": titulo})
				etiqueta = strings.NewReplacer("&", "&#38;", "<", "&#60;", ">", "&#62;", "\"", "&#34;", "'", "&#39;").Replace(etiqueta)
				return `<a href="` + href + `" aria-label="` + etiqueta + `">` + i.T.T("atajos.pregunta") + "</a>"
			}
			return link
		})
		html = strings.ReplaceAll(html, ` · <a href="#fuentes">`, ` <a href="#fuentes"><span aria-hidden="true">· </span>`)
	}
	return M{"html": html, "idioma": en, "resumen": resumen, "tieneIndice": tieneIndice}
}
