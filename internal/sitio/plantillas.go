package sitio

import (
	"bytes"
	"crypto/sha256"
	"embed"
	"encoding/json"
	"fmt"
	"html"
	"html/template"
	"io/fs"
	"regexp"
	"slices"
	"strings"
	"sync"

	"github.com/evanw/esbuild/pkg/api"
	"github.com/pathsto/app/internal/armar"
)

//go:embed plantillas
var archivos embed.FS

type recurso struct {
	Entrada string
	CSS     []string
	Hoja    string
}
type generador struct {
	barras     sync.Map
	terminados sync.Map
	plantillas *template.Template
	activos    armar.Activos
	recursos   map[string]recurso
	*lecturas
}
type fragmento struct {
	*pagina
	V map[string]any
}
type pagina struct {
	*generador
	usados, modulos []string
}

func (g *generador) preparar(dir string) error {
	b, e := archivos.ReadFile("plantillas/recursos.json")
	if e != nil {
		return e
	}
	if e = json.Unmarshal(b, &g.recursos); e != nil {
		return e
	}
	for nombre, r := range g.recursos {
		if r.Entrada != "" && g.activos.Cliente[r.Entrada].URL == "" {
			return fmt.Errorf("%s: falta la entrada de cliente %s", nombre, r.Entrada)
		}
		css, e := archivos.ReadFile("plantillas/" + nombre + ".css")
		if e != nil {
			continue
		}
		resultado := api.Transform(string(css), api.TransformOptions{Loader: api.LoaderCSS, MinifyWhitespace: true, MinifySyntax: true})
		if len(resultado.Errors) > 0 {
			return fmt.Errorf("%s: %s", nombre, resultado.Errors[0].Text)
		}
		suma := sha256.Sum256(resultado.Code)
		r.Hoja = fmt.Sprintf("/_astro/%s-%x.css", nombre, suma[:8])
		if e := armar.Escribir(dir, r.Hoja[1:], resultado.Code); e != nil {
			return e
		}
		g.recursos[nombre] = r
	}
	g.plantillas = template.New("sitio").Funcs(template.FuncMap{
		"attr":     atributo,
		"jsonJS":   jsonJS,
		"recursos": func(f fragmento) template.HTML { return "<!--RECURSOS-->" },
	})
	// Sólo compactar la sangría de las plantillas, nunca el contenido ni los scripts.
	rutas, e := fs.Glob(archivos, "plantillas/*.html")
	if e != nil {
		return e
	}
	sangria := regexp.MustCompile(`(?s)<script\b.*?</script>|<textarea\b.*?</textarea>|\n[ \t]+`)
	for _, ruta := range rutas {
		b, e := archivos.ReadFile(ruta)
		if e != nil {
			return e
		}
		fuente := sangria.ReplaceAllStringFunc(string(b), func(s string) string {
			if s[0] == '<' {
				return s
			}
			return " "
		})
		if _, e = g.plantillas.New(ruta).Parse(fuente); e != nil {
			return e
		}
	}
	return nil
}

// Crudo corresponde únicamente a los fragmentos de marcado de confianza
// (Markdown procesado y campos de vista con escape propio).
func (f fragmento) Crudo(valor any) (template.HTML, error) {
	if x, ok := valor.(map[string]any); ok {
		return f.markdown(x)
	}
	if valor == nil {
		return "", nil
	}
	return template.HTML(fmt.Sprint(valor)), nil
}

func (p *pagina) Ver(valor any) (template.HTML, error) {
	var b strings.Builder
	switch v := valor.(type) {
	case nil, bool:
	case []any:
		for _, x := range v {
			s, e := p.Ver(x)
			if e != nil {
				return "", e
			}
			b.WriteString(string(s))
		}
	case map[string]any:
		n, _ := v["n"].(string)
		_, componente := p.recursos[n]
		nuevo := componente && !slices.Contains(p.usados, n)
		if nuevo {
			p.usados = append(p.usados, n)
		}
		valores, _ := v["v"].(map[string]any)
		if e := p.plantillas.ExecuteTemplate(&b, n, fragmento{p, valores}); e != nil {
			return "", e
		}
		// En postorden: cada módulo va después de los parciales que utiliza.
		if nuevo {
			p.modulos = append(p.modulos, n)
		}
	default:
		b.WriteString(html.EscapeString(fmt.Sprint(v)))
	}
	return template.HTML(b.String()), nil
}

func clases(v any) string {
	var lista []string
	switch x := v.(type) {
	case []any:
		for _, a := range x {
			if s := clases(a); s != "" {
				lista = append(lista, s)
			}
		}
	case map[string]any:
		for k, v := range x {
			if v != nil && v != false && v != "" && v != float64(0) {
				lista = append(lista, k)
			}
		}
		slices.Sort(lista)
	case string:
		return x
	}
	return strings.Join(lista, " ")
}

var escapesJS = strings.NewReplacer("<", "\\u003c", "\u2028", "\\u2028", "\u2029", "\\u2029")

func jsonJS(valor any) (template.JS, error) {
	s := fmt.Sprint(valor)
	if !json.Valid([]byte(s)) {
		return "", fmt.Errorf("JSON inválido")
	}
	return template.JS(escapesJS.Replace(s)), nil
}

func atributo(k string, v any) template.HTMLAttr {
	if k == "class:list" {
		k = "class"
		v = clases(v)
		if v == "" {
			return ""
		}
	}
	if v == nil {
		return ""
	}
	if b, ok := v.(bool); ok && !strings.HasPrefix(k, "aria-") && !strings.HasPrefix(k, "data-") {
		if b {
			return template.HTMLAttr(k)
		}
		return ""
	}
	s := fmt.Sprint(v)
	switch strings.ToLower(k) {
	case "href", "src", "action":
		// Sólo hay esquema si los dos puntos preceden a la ruta, consulta o ancla.
		if i := strings.IndexAny(s, ":/?#"); i >= 0 && s[i] == ':' {
			switch strings.ToLower(strings.TrimSpace(s[:i])) {
			case "http", "https", "mailto":
			default:
				return ""
			}
		}
	}
	return template.HTMLAttr(k + `="` + html.EscapeString(s) + `"`)
}

var katex = regexp.MustCompile(`class=\\?["']katex[\s"'\\]`)

func (g *generador) pagina(v any) ([]byte, error) {
	p := pagina{generador: g}
	salida, e := p.Ver(v)
	if e != nil {
		return nil, e
	}
	var b bytes.Buffer
	vistos := map[string]bool{}
	incluir := func(url string) {
		if url == "" || vistos[url] {
			return
		}
		vistos[url] = true
		if strings.HasSuffix(url, ".css") {
			fmt.Fprintf(&b, `<link rel="stylesheet" href="%s">`, url)
		} else {
			fmt.Fprintf(&b, `<script type="module" src="%s"></script>`, url)
		}
	}
	for _, n := range append([]string{"Pagina", "Encabezado", "Navegacion", "Pie"}, p.usados...) {
		r := g.recursos[n]
		for _, k := range r.CSS {
			incluir(g.activos.Cliente[k].URL)
		}
		incluir(r.Hoja)
	}
	for _, n := range p.modulos {
		entrada := g.activos.Cliente[g.recursos[n].Entrada]
		incluir(entrada.CSS)
		incluir(entrada.URL)
	}
	if katex.MatchString(string(salida)) {
		incluir(g.activos.HojaKatex)
	}
	return []byte(strings.Replace(string(salida), "<!--RECURSOS-->", b.String(), 1)), nil
}
