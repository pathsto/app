package validarhtml

import (
	"fmt"
	"io/fs"
	"slices"
	"strings"

	"golang.org/x/net/html"
	"golang.org/x/text/language"
)

type pagina struct {
	ruta                        string
	ids                         map[string]bool
	enlaces, soluciones, fallas []string
	clase, solucion             bool
}

func atributo(n *html.Node, clave string) string {
	for _, a := range n.Attr {
		if a.Key == clave {
			return a.Val
		}
	}
	return ""
}

func tiene(n *html.Node, clave string) bool {
	return slices.ContainsFunc(n.Attr, func(a html.Attribute) bool { return a.Key == clave })
}

func clase(n *html.Node, nombre string) bool {
	return slices.Contains(strings.Fields(atributo(n, "class")), nombre)
}

func dentro(n *html.Node, etiqueta, nombre string) bool {
	for a := range n.Ancestors() {
		if (etiqueta == "" || a.Data == etiqueta) && (nombre == "" || clase(a, nombre)) {
			return true
		}
	}
	return false
}

func (p *pagina) leer(dist fs.FS) {
	f, err := dist.Open(p.ruta[1:])
	if err != nil {
		p.fallas = append(p.fallas, err.Error())
		return
	}
	defer f.Close()
	doc, err := html.ParseWithOptions(f, html.ParseOptionEnableScripting(false))
	if err != nil {
		p.fallas = append(p.fallas, err.Error())
		return
	}
	p.ids = map[string]bool{}
	sinJS := map[string]bool{}
	var idioma, titulo, principal, pie, redireccion, marcada bool
	h1 := 0
	for n := range doc.Descendants() {
		if n.Type != html.ElementNode || dentro(n, "template", "") {
			continue
		}
		if id := atributo(n, "id"); id != "" {
			p.ids[id] = true
		}
		if n.Namespace != "" {
			continue
		}
		switch n.Data {
		case "html":
			lang := atributo(n, "lang")
			_, err := language.Parse(lang)
			idioma = err == nil && !strings.Contains(lang, "_")
		case "title":
			titulo = n.FirstChild != nil && strings.TrimSpace(n.FirstChild.Data) != ""
		case "meta":
			if strings.EqualFold(atributo(n, "http-equiv"), "refresh") {
				if destino, ok := strings.CutPrefix(atributo(n, "content"), "0;url=/"); ok {
					redireccion = true
					p.enlaces = append(p.enlaces, "/"+destino)
				}
			}
		case "h1":
			// Los documentos Markdown incrustados traen sus propios títulos.
			if !dentro(n, "", "gufa-md") {
				h1++
			}
		case "main":
			principal = true
		case "footer":
			pie = true
		case "img", "script":
			if n.Data == "img" && !tiene(n, "alt") {
				p.fallas = append(p.fallas, "img sin alt: "+atributo(n, "src"))
			}
			if n.Data == "img" || tiene(n, "src") {
				p.enlaces = append(p.enlaces, atributo(n, "src"))
			}
		case "a", "link":
			if tiene(n, "href") {
				href := atributo(n, "href")
				p.enlaces = append(p.enlaces, href)
				if n.Data == "a" && dentro(n, "noscript", "") {
					sinJS[href] = true
				}
			}
		case "input":
			if tiene(n, "checked") && dentro(n, "", "gufa-pregunta") {
				marcada = true
			}
		}
		if clase(n, "correcta") || clase(n, "elegida") {
			marcada = true
		}
		if clase(n, "gufa-solucion") || tiene(n, "data-solucion") {
			p.revisarSolucion(n)
		}
	}
	for _, href := range p.soluciones {
		if !sinJS[href] {
			p.fallas = append(p.fallas, "falta enlace sin JS a "+href)
		}
	}
	p.clase = p.ids["clase"]
	if p.clase && marcada {
		p.fallas = append(p.fallas, "respuesta marcada en clase")
	}
	if !titulo {
		p.fallas = append(p.fallas, "falta title no vacío")
	}
	if redireccion && !principal && h1 == 0 && !pie {
		return
	}
	if !idioma {
		p.fallas = append(p.fallas, "lang ausente o inválido")
	}
	if h1 != 1 {
		p.fallas = append(p.fallas, fmt.Sprintf("se esperaba un h1 de página, hay %d", h1))
	}
	if !principal {
		p.fallas = append(p.fallas, "falta main")
	}
	if !pie {
		p.fallas = append(p.fallas, "falta footer")
	}
}

func (p *pagina) revisarSolucion(n *html.Node) {
	if strings.Contains(p.ruta, "/solucion/") {
		for c := range n.ChildNodes() {
			if c.Type == html.ElementNode {
				p.solucion = true
			}
		}
		return
	}
	href := atributo(n, "data-solucion")
	if !clase(n, "gufa-solucion") || href == "" || !tiene(n, "hidden") || tiene(n, "data-cargada") {
		p.fallas = append(p.fallas, "solución en línea o visible")
	}
	// Solo se sirven los estados de espera y error, nunca la respuesta.
	for c := range n.ChildNodes() {
		if c.Type == html.TextNode && strings.TrimSpace(c.Data) == "" {
			continue
		}
		if !clase(c, "gufa-solucion-cargando") && !clase(c, "gufa-solucion-falla") {
			p.fallas = append(p.fallas, "contenido de solución en la clase")
			break
		}
	}
	p.soluciones = append(p.soluciones, href)
}
