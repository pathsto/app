package modelo

import (
	"regexp"
	"strings"
)

var (
	cursoComentarios = regexp.MustCompile(`(?s)<!--.*?-->`)
	cursoCorte       = regexp.MustCompile(`(?m)^## +`)
	cursoMarca       = regexp.MustCompile(`\s*\{([a-z]+)\}\s*$`)
	cursoDiagrama    = regexp.MustCompile(`(?s)<pre><code class="language-(argumento|condicional)">(.*?)</code></pre>`)
	cursoSeparador   = regexp.MustCompile(`^-{3,}$`)
	cursoVineta      = regexp.MustCompile(`^[-*]\s+`)
	cursoTexto       = regexp.MustCompile(`(^|>)([^<]+)`)
	cursoClave       = regexp.MustCompile("==")
	cursoCita        = regexp.MustCompile(`</?blockquote>\s*`)
	cursoGlobo       = regexp.MustCompile(`(?s)<p><strong>([^<]{1,40}):</strong>\s*(.*?)</p>`)
)

func cursoPartes(texto string) []M {
	trozos := cursoCorte.Split(cursoComentarios.ReplaceAllString(texto, ""), -1)
	partes := []M{}
	if inicio := strings.TrimSpace(trozos[0]); inicio != "" {
		partes = append(partes, M{"titulo": nil, "tipo": "portada", "cuerpo": inicio})
	}
	for _, t := range trozos[1:] {
		linea, cuerpo, _ := strings.Cut(t, "\n")
		tipo := "idea"
		if marca := cursoMarca.FindStringSubmatch(linea); marca != nil {
			switch marca[1] {
			case "ejemplo", "dialogo", "llevarte":
				tipo = marca[1]
			}
		}
		partes = append(partes, M{"titulo": strings.TrimSpace(cursoMarca.ReplaceAllString(linea, "")), "tipo": tipo, "cuerpo": strings.TrimSpace(cuerpo)})
	}
	return partes
}

func cursoDibujo(i *Idioma, todo string) string {
	m := cursoDiagrama.FindStringSubmatch(todo)
	cuerpo := strings.NewReplacer("&lt;", "<", "&gt;", ">", "&quot;", "\"", "&#39;", "'", "&amp;", "&").Replace(m[2])
	var antes, despues []string
	corte := false
	for _, linea := range strings.Split(cuerpo, "\n") {
		linea = strings.TrimSpace(linea)
		if linea == "" {
			continue
		}
		if !corte && cursoSeparador.MatchString(linea) {
			corte = true
			continue
		}
		linea = i.Motor.MDLinea(cursoVineta.ReplaceAllString(linea, ""))
		if corte {
			despues = append(despues, linea)
		} else {
			antes = append(antes, linea)
		}
	}
	if len(antes) < 1 || len(antes) > 4 || len(despues) != 1 {
		return todo
	}
	t := i.T.T
	if m[1] == "argumento" {
		return `<figure class="cap-diagrama cap-argumento"><ol class="cap-premisas" aria-label="` + t("capsulas.premisas") + `"><li>` + strings.Join(antes, "</li><li>") + `</li></ol><p class="cap-conclusion"><span class="cap-rotulo">` + t("capsulas.porLoTanto") + `</span> ` + despues[0] + `</p></figure>`
	}
	if len(antes) != 1 {
		return todo
	}
	return `<figure class="cap-diagrama cap-condicional"><p class="cap-si"><span class="cap-rotulo">` + t("capsulas.si") + `</span> ` + antes[0] + `</p><p class="cap-entonces"><span class="cap-rotulo">` + t("capsulas.entonces") + `</span> ` + despues[0] + `</p></figure>`
}

func cursoTarjeta(i *Idioma, html, tipo string) string {
	html = cursoDiagrama.ReplaceAllStringFunc(html, func(d string) string { return cursoDibujo(i, d) })
	// El resaltado puede cruzar etiquetas, pero nunca cambiar sus atributos.
	abierta := false
	html = cursoTexto.ReplaceAllStringFunc(html, func(texto string) string {
		return cursoClave.ReplaceAllStringFunc(texto, func(string) string {
			abierta = !abierta
			if abierta {
				return `<mark class="cap-clave">`
			}
			return "</mark>"
		})
	})
	if tipo != "dialogo" {
		return html
	}
	lados := map[string]string{}
	return cursoGlobo.ReplaceAllStringFunc(cursoCita.ReplaceAllString(html, ""), func(g string) string {
		m := cursoGlobo.FindStringSubmatch(g)
		quien := m[1]
		if lados[quien] == "" {
			lados[quien] = string("ab"[len(lados)%2])
		}
		return `<div class="cap-globo cap-globo-` + lados[quien] + `"><p><strong class="cap-quien">` + quien + `:</strong> ` + m[2] + `</p></div>`
	})
}
