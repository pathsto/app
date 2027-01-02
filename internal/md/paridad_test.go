package md

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"reflect"
	"regexp"
	"slices"
	"strings"
	"testing"
	"time"

	"golang.org/x/net/html"
	"golang.org/x/net/html/atom"

	"github.com/pathsto/app/internal/contenido"
	"github.com/pathsto/app/internal/textos"
)

type mediosMapa struct {
	formulas  map[string]string
	diagramas map[string]struct {
		HTML  string `json:"html"`
		Error string `json:"error"`
	}
}

func (m mediosMapa) Formula(tex string, aparte bool) (string, error) {
	pref := "0:"
	if aparte {
		pref = "1:"
	}
	if h, ok := m.formulas[pref+tex]; ok {
		return h, nil
	}
	return "", fmt.Errorf("fórmula no presente en oráculo: %q (aparte=%v)", tex, aparte)
}

func (m mediosMapa) Diagrama(fuente string) (string, error) {
	if d, ok := m.diagramas[fuente]; ok {
		if d.Error != "" {
			return "", errors.New(d.Error)
		}
		return d.HTML, nil
	}
	return "", fmt.Errorf("diagrama no presente en oráculo")
}

// domCanonico normaliza un fragmento HTML en una representación estructural comparable
// (etiquetas, atributos ordenados y texto), ignorando saltos/espacios meramente de indentación entre bloques.
type nodoDOM struct {
	Tipo  html.NodeType
	Data  string
	Attrs []html.Attribute
	Hijos []nodoDOM
}

var tagsEnLinea = map[string]bool{
	"a": true, "em": true, "strong": true, "code": true, "span": true, "del": true,
	"mark": true, "sub": true, "sup": true, "button": true, "img": true, "br": true,
	"input": true, "label": true, "kbd": true, "small": true, "b": true, "i": true,
	"math": true, "mi": true, "mo": true, "mn": true, "mtext": true, "mrow": true,
	"msup": true, "msub": true, "mfrac": true, "msqrt": true, "msubsup": true,
}

func parsearDOM(frag string) ([]nodoDOM, error) {
	ctx := &html.Node{Type: html.ElementNode, DataAtom: atom.Div, Data: "div"}
	nodos, err := html.ParseFragment(strings.NewReader(frag), ctx)
	if err != nil {
		return nil, err
	}
	return convertirHijos(nodos, false), nil
}

func convertirHijos(nodos []*html.Node, enPre bool) []nodoDOM {
	var out []nodoDOM
	for _, n := range nodos {
		switch n.Type {
		case html.TextNode:
			txt := n.Data
			if !enPre {
				if strings.TrimSpace(txt) == "" {
					// Preservar un espacio simple entre nodos en línea; descartar saltos puros entre bloques.
					if n.PrevSibling != nil && n.NextSibling != nil &&
						(n.PrevSibling.Type == html.TextNode || tagsEnLinea[n.PrevSibling.Data]) &&
						(n.NextSibling.Type == html.TextNode || tagsEnLinea[n.NextSibling.Data]) {
						txt = " "
					} else {
						continue
					}
				} else {
					// Normalizar \r\n y colapsar saltos de línea de ajuste suave entre palabras.
					txt = strings.ReplaceAll(txt, "\r\n", "\n")
				}
			}
			// Unir nodos de texto adyacentes.
			if len(out) > 0 && out[len(out)-1].Tipo == html.TextNode {
				out[len(out)-1].Data += txt
			} else {
				out = append(out, nodoDOM{Tipo: html.TextNode, Data: txt})
			}
		case html.ElementNode:
			attrs := make([]html.Attribute, len(n.Attr))
			copy(attrs, n.Attr)
			slices.SortFunc(attrs, func(a, b html.Attribute) int {
				if a.Key != b.Key {
					return strings.Compare(a.Key, b.Key)
				}
				return strings.Compare(a.Val, b.Val)
			})
			var rawHijos []*html.Node
			for c := n.FirstChild; c != nil; c = c.NextSibling {
				rawHijos = append(rawHijos, c)
			}
			hijos := convertirHijos(rawHijos, enPre || n.Data == "pre" || n.Data == "code" || n.Data == "style")
			// En <li>, <p>, <td>, <th>, <h1>-<h6>, recortar espacios de borde producidos por saltos internos de Markdown.
			if !enPre && !tagsEnLinea[n.Data] && n.Data != "pre" && n.Data != "style" && len(hijos) > 0 {
				if hijos[0].Tipo == html.TextNode {
					hijos[0].Data = strings.TrimLeft(hijos[0].Data, " \t\n")
					if hijos[0].Data == "" {
						hijos = hijos[1:]
					}
				}
				if len(hijos) > 0 && hijos[len(hijos)-1].Tipo == html.TextNode {
					hijos[len(hijos)-1].Data = strings.TrimRight(hijos[len(hijos)-1].Data, " \t\n")
					if hijos[len(hijos)-1].Data == "" {
						hijos = hijos[:len(hijos)-1]
					}
				}
				// Recortar saltos de línea puros inmediatamente antes o después de un bloque hijo (p. ej. <li>texto\n<ul>).
				for i := range hijos {
					if hijos[i].Tipo != html.TextNode {
						continue
					}
					if i+1 < len(hijos) && hijos[i+1].Tipo == html.ElementNode && !tagsEnLinea[hijos[i+1].Data] {
						hijos[i].Data = strings.TrimRight(hijos[i].Data, " \t\n")
					}
					if i > 0 && hijos[i-1].Tipo == html.ElementNode && !tagsEnLinea[hijos[i-1].Data] {
						hijos[i].Data = strings.TrimLeft(hijos[i].Data, " \t\n")
					}
				}
				var limpios []nodoDOM
				for _, h := range hijos {
					if h.Tipo == html.TextNode && h.Data == "" {
						continue
					}
					limpios = append(limpios, h)
				}
				hijos = limpios
			}
			out = append(out, nodoDOM{
				Tipo:  html.ElementNode,
				Data:  n.Data,
				Attrs: attrs,
				Hijos: hijos,
			})
		}
	}
	return out
}

var reIDWiki = regexp.MustCompile(`^wiki-[a-z0-9]+(-\d+(?:-t)?)$`)

func normalizarAttrWiki(a html.Attribute) html.Attribute {
	if a.Key == "id" || a.Key == "popovertarget" || a.Key == "aria-labelledby" {
		if m := reIDWiki.FindStringSubmatch(a.Val); m != nil {
			a.Val = "wiki-HASH" + m[1]
		}
	}
	return a
}

func attrsEquivalentes(got, want []html.Attribute) bool {
	if len(got) != len(want) {
		return false
	}
	for i := range got {
		g := normalizarAttrWiki(got[i])
		w := normalizarAttrWiki(want[i])
		if g != w {
			return false
		}
	}
	return true
}

func compararDOM(ruta string, got, want []nodoDOM) string {
	if len(got) != len(want) {
		return fmt.Sprintf("%s: cantidad de nodos Go=%d vs JS=%d (Go=%v | JS=%v)", ruta, len(got), len(want), resumenNodos(got), resumenNodos(want))
	}
	for i := range got {
		g, w := got[i], want[i]
		p := fmt.Sprintf("%s[%d]", ruta, i)
		if g.Tipo != w.Tipo {
			return fmt.Sprintf("%s: tipo Go=%v (%q) vs JS=%v (%q)", p, g.Tipo, g.Data, w.Tipo, w.Data)
		}
		if g.Tipo == html.TextNode {
			if g.Data != w.Data {
				return fmt.Sprintf("%s texto: Go=%q vs JS=%q", p, g.Data, w.Data)
			}
			continue
		}
		if g.Data != w.Data {
			return fmt.Sprintf("%s etiqueta: Go=<%s> vs JS=<%s>", p, g.Data, w.Data)
		}
		if !attrsEquivalentes(g.Attrs, w.Attrs) {
			return fmt.Sprintf("%s <%s> attrs: Go=%+v vs JS=%+v", p, g.Data, g.Attrs, w.Attrs)
		}
		if diff := compararDOM(p+"/<"+g.Data+">", g.Hijos, w.Hijos); diff != "" {
			return diff
		}
	}
	return ""
}

func resumenNodos(ns []nodoDOM) []string {
	out := make([]string, len(ns))
	for i, n := range ns {
		if n.Tipo == html.TextNode {
			s := n.Data
			if len(s) > 25 {
				s = s[:25] + "…"
			}
			out[i] = fmt.Sprintf("#text(%q)", s)
		} else {
			out[i] = "<" + n.Data + ">"
		}
	}
	return out
}

func leerMdSinFrontmatter(dir, archivo, idioma string) (string, string, error) {
	en := "es"
	ruta := filepath.Join(dir, archivo)
	if idioma != "es" {
		trad := filepath.Join(dir, RutaTraduccion(archivo, idioma))
		if _, err := os.Stat(trad); err == nil {
			en = idioma
			ruta = trad
		}
	}
	b, err := os.ReadFile(ruta)
	if err != nil {
		return "", "", err
	}
	s := normalizarSaltos(string(b))
	if strings.HasPrefix(s, "---\n") {
		if _, resto, ok := strings.Cut(s[4:], "\n---"); ok {
			s = strings.TrimPrefix(resto, "\n")
		}
	}
	return s, en, nil
}

func TestParidadConTypeScript(t *testing.T) {
	t.Chdir("../..")
	if _, err := os.Stat("node_modules/marked"); os.IsNotExist(err) {
		t.Skip("paridad con Node requiere npm ci")
	}

	tEs := textos.Traductor("es")
	tEn := textos.Traductor("en")
	ampliarPor := map[string]TextosAmpliar{
		"es": {Nombre: tEs.T("diagrama.nombre"), Ampliar: tEs.T("diagrama.ampliar"), Cerrar: tEs.T("diagrama.cerrar")},
		"en": {Nombre: tEn.T("diagrama.nombre"), Ampliar: tEn.T("diagrama.ampliar"), Cerrar: tEn.T("diagrama.cerrar")},
	}
	wikiPor := map[string]TextosWikipedia{
		"es": {Cerrar: tEs.T("wikipedia.cerrar"), Fuente: tEs.T("wikipedia.fuente"), Leer: tEs.T("wikipedia.leer")},
		"en": {Cerrar: tEn.T("wikipedia.cerrar"), Fuente: tEn.T("wikipedia.fuente"), Leer: tEn.T("wikipedia.leer")},
	}
	tablaPor := map[string]string{"es": tEs.T("tabla"), "en": tEn.T("tabla")}

	type casoClase struct {
		Nombre        string          `json:"nombre"`
		DirClase      string          `json:"dirClase"`
		Archivo       string          `json:"archivo"`
		Idioma        string          `json:"idioma"`
		Pagina        string          `json:"pagina"`
		Repo          string          `json:"repo"`
		RutaMateria   string          `json:"rutaMateria"`
		Prefijo       string          `json:"prefijo"`
		EtiquetaTabla string          `json:"etiquetaTabla"`
		Ampliar       TextosAmpliar   `json:"ampliar"`
		TextosWiki    TextosWikipedia `json:"textosWiki"`
	}
	type casoDesafio struct {
		Nombre        string          `json:"nombre"`
		DirDesafio    string          `json:"dirDesafio"`
		Archivo       string          `json:"archivo"`
		Idioma        string          `json:"idioma"`
		Pagina        string          `json:"pagina"`
		Rubrica       string          `json:"rubrica"`
		EtiquetaTabla string          `json:"etiquetaTabla"`
		Ampliar       TextosAmpliar   `json:"ampliar"`
		TextosWiki    TextosWikipedia `json:"textosWiki"`
	}

	// 1. Casos sintéticos + HOSTILES
	casosEnLinea := append([]string{
		"`eax` 6 y `edi` 2",
		"un nivel *high*, **dos** sellos",
		"son $n - 1$",
		"Un título con <b> y «Teo <el del martes>»",
		"/proc/<PID>/fd, a < b && c > d, &amp;",
		"`<b>` &lt;",
		"<code>`a`</code><script>x<y</script>",
		"<!-- nota -->",
		"<img src=x onerror=alert(1)> <b>n</b> &amp;",
		"de [la `lista`](https://ejemplo.invalid/)",
		"[x](javascript:alert(1)) ![una <b>](x.png)",
		"https://ejemplo.invalid/a_b_c",
		"<https://ejemplo.invalid/>",
		"www.ejemplo.invalid",
		"ana@ejemplo.invalid",
		"`role/afiches` --maquina--> `role/funciones`",
		"maxmem=256*1024*1024; sin eso",
		"2**3**2",
		"la carpeta __pycache__ y mi_archivo_dos",
		"de $5 a $10",
		"E \\ (S ∩ C)",
		"una ` suelta",
		"~/a y ~/b",
		"C:\\*.txt y *.md",
		"\\*no\\*",
		"a \\< b",
		"&#39; &#60;b&#62; &#x27; &quot;",
		"**a \\* &#39;**",
		"[a \\* &#39;](x)",
		"de ~5 a ~8",
		"~a~ y ~b~",
		"uno\\\ndos",
		"uno  \ndos",
		"`&#39; \\*`",
		"![el `a\\*` y C:\\* &#39;](x.png)",
		"~~a~~ \\$5",
		"l'agua `l'agua`",
		"***hola*** y **a *b* c**",
		"*uno *dos* tres*",
		"**uno **dos** tres**",
		"*uno **dos** tres*",
		"**uno *dos* tres**",
		"*a *b *c* d* e*",
		"***a** b*",
		"***a* b**",
		"*a *b c*",
		"*a b* c*",
	}, hostiles...)

	casosMD := append([]string{
		"«Manguera <reforzada>» sale como «Manguera».",
		"&lt;b&gt; &amp; &#39;",
		"<div>\n<b>x</b>\n</div>\n\n<!-- nota -->",
		`<a href="https://ejemplo.invalid/x">`,
		"Uno\ndos\n\n- a <i>\n- **b**",
		"```html\n<b>&amp;</b>\n```",
		"| <b> | n |\n| --- | --- |\n| a | 2 |",
		"Son $n - 1$ y aparte:\n\n$$\nx^2 + 1\n$$",
	}, hostiles...)

	casosMDLinea := append([]string{
		"a < b && c, `<b>` y <img src=x onerror=alert(1)>",
		"&lt;b&gt; &amp; &#39;",
		`Va <a href="https://ejemplo.invalid/x">`,
		"Va <img src=https://ejemplo.invalid/a.png>",
		`Va <a href="mailto:ana@ejemplo.invalid">`,
		"Va <!-- https://ejemplo.invalid/ -->",
		"![<b> &lt; `c` \\* &#39;](a.png)",
		`![una "foto"](a.png "título")`,
		"Ver [la página](https://ejemplo.invalid/a?b=1) y <https://ejemplo.invalid/>",
		"A \\ B, \\*x\\*, l'agua",
		"_a_ __b__ ~c~ ~~d~~ x**y** \\* `e`",
	}, hostiles...)

	casosMDOpcion := append([]string{
		"_a_ __b__ ~c~ ~~d~~ x**y** \\* `e`",
		"[_a_ <b>](https://ejemplo.invalid/)",
		"https://ejemplo.invalid/ <https://ejemplo.invalid/> ana@ejemplo.invalid",
		"`a` ~b~ $n - 1$",
		"<b> &lt; l'agua",
		"![<b>](a.png)",
	}, hostiles...)

	// 2. Recolectar clases, desafíos, preguntas y cápsulas de tools/ejemplo + repos reales (si están).
	var casosClases []casoClase
	var casosDesafios []casoDesafio

	agregarSitio := func(cfg contenido.Config, etiqueta string, limiteClases, limiteDesafios, limiteCapsulas int) {
		sitio, err := cfg.Cargar("es")
		if err != nil {
			t.Fatalf("cargar %s: %v", etiqueta, err)
		}
		nClases, nDes := 0, 0
		for _, p := range slices.Concat(sitio.Caminos, sitio.Bases) {
			for _, ref := range p.Tramos {
				m := ref.Tramo
				if m == nil {
					continue
				}
				// Si es común en un camino, ya viene en sitio.Bases; evitar duplicados.
				if ref.Desde != "" {
					continue
				}
				for _, c := range m.Clases {
					if c.Carpeta == "" {
						continue
					}
					if limiteClases > 0 && nClases >= limiteClases {
						break
					}
					dirClase := filepath.Join(p.Dir, m.Dir, "clases", c.Carpeta)
					for _, paso := range c.Pasos {
						if paso.Titulo != "" {
							casosEnLinea = append(casosEnLinea, paso.Titulo)
						}
						if paso.Texto != "" {
							casosEnLinea = append(casosEnLinea, paso.Texto)
						}
						for _, q := range paso.Preguntas {
							casosMD = append(casosMD, q.Enunciado, q.Explicacion)
							casosMDLinea = append(casosMDLinea, q.Enunciado)
							for _, op := range q.Opciones {
								casosEnLinea = append(casosEnLinea, op)
								casosMDOpcion = append(casosMDOpcion, op)
							}
						}
						for _, arch := range []string{paso.Archivo, paso.Solucion, paso.Plantilla} {
							if !strings.HasSuffix(arch, ".md") {
								continue
							}
							for _, idioma := range []string{"es", "en"} {
								casosClases = append(casosClases, casoClase{
									Nombre:        fmt.Sprintf("%s/%s/%s/%s(%s)", etiqueta, m.ID, c.Carpeta, arch, idioma),
									DirClase:      dirClase,
									Archivo:       arch,
									Idioma:        idioma,
									Pagina:        idioma,
									Repo:          p.Repo,
									RutaMateria:   filepath.ToSlash(m.Dir),
									Prefijo:       paso.ID,
									EtiquetaTabla: tablaPor[idioma],
									Ampliar:       ampliarPor[idioma],
									TextosWiki:    wikiPor[idioma],
								})
							}
						}
					}
					nClases++
				}
				for _, d := range m.Desafios {
					if d.Carpeta == "" {
						continue
					}
					if limiteDesafios > 0 && nDes >= limiteDesafios {
						break
					}
					dirDes := filepath.Join(p.Dir, m.Dir, "desafios", d.Carpeta)
					rubrica := ""
					archivos := []string{"consigna.md"}
					if d.Validacion == "agente" {
						archivos = append(archivos, "comparar.md")
					} else if d.Escrita != nil {
						rubrica = d.Escrita.Rubrica
						archivos = append(archivos, rubrica)
					}
					for _, arch := range archivos {
						for _, idioma := range []string{"es", "en"} {
							casosDesafios = append(casosDesafios, casoDesafio{
								Nombre:        fmt.Sprintf("%s/%s/%s/%s(%s)", etiqueta, m.ID, d.Carpeta, arch, idioma),
								DirDesafio:    dirDes,
								Archivo:       arch,
								Idioma:        idioma,
								Pagina:        idioma,
								Rubrica:       rubrica,
								EtiquetaTabla: tablaPor[idioma],
								Ampliar:       ampliarPor[idioma],
								TextosWiki:    wikiPor[idioma],
							})
						}
					}
					nDes++
				}
			}
		}

		// Cápsulas (texto.md y preguntas)
		nCap := 0
		for _, cur := range sitio.Cursos {
			for _, u := range cur.Unidades {
				for _, k := range u.Capsulas {
					if k.Carpeta == "" {
						continue
					}
					if limiteCapsulas > 0 && nCap >= limiteCapsulas {
						break
					}
					dirCap := filepath.Join(cur.Dir, "unidades", fmt.Sprintf("%02d-%s", u.Numero, u.ID), k.Carpeta)
					for _, idioma := range []string{"es", "en"} {
						casosClases = append(casosClases, casoClase{
							Nombre:        fmt.Sprintf("%s/%s/%s/texto.md(%s)", etiqueta, cur.ID, k.Carpeta, idioma),
							DirClase:      dirCap,
							Archivo:       "texto.md",
							Idioma:        idioma,
							Pagina:        idioma,
							Repo:          "",
							RutaMateria:   "",
							Prefijo:       k.ID,
							EtiquetaTabla: tablaPor[idioma],
							Ampliar:       ampliarPor[idioma],
							TextosWiki:    wikiPor[idioma],
						})
					}
					for _, q := range k.Preguntas {
						casosMD = append(casosMD, q.Enunciado, q.Explicacion)
						casosMDLinea = append(casosMDLinea, q.Enunciado)
						for _, op := range q.Opciones {
							casosMDOpcion = append(casosMDOpcion, op)
						}
					}
					nCap++
				}
			}
		}
	}

	// Siempre incluir TODO tools/ejemplo + tools/ejemplo-base + tools/ejemplo-capsulas.
	cfgEjemplo := contenido.Config{
		Caminos:  []contenido.Repo{{Dir: "tools/ejemplo"}},
		Bases:    []contenido.Repo{{Dir: "tools/ejemplo-base"}},
		Capsulas: []contenido.Repo{{Dir: "tools/ejemplo-capsulas"}},
	}
	agregarSitio(cfgEjemplo, "ejemplo", 0, 0, 0)

	// Si los repos reales están presentes al lado, incluir muestras reales de clases, desafíos y cápsulas.
	conReales := false
	if cfgReal, err := contenido.Configuracion(); err == nil {
		var cam, bas, cap []contenido.Repo
		for _, r := range cfgReal.Caminos {
			if _, err := os.Stat(r.Dir); err == nil {
				cam = append(cam, r)
			}
		}
		for _, r := range cfgReal.Bases {
			if _, err := os.Stat(r.Dir); err == nil {
				bas = append(bas, r)
			}
		}
		for _, r := range cfgReal.Capsulas {
			if _, err := os.Stat(r.Dir); err == nil {
				cap = append(cap, r)
			}
		}
		if len(cam) > 0 || len(bas) > 0 || len(cap) > 0 {
			conReales = true
			agregarSitio(contenido.Config{Caminos: cam, Bases: bas, Capsulas: cap}, "real", 8, 4, 6)
		}
	}

	// Extraer todas las fórmulas y diagramas presentes en el corpus para pedirlos al oráculo Node.
	type fReq struct {
		Tex    string `json:"tex"`
		Aparte bool   `json:"aparte"`
	}
	var reqFormulas []fReq
	var reqDiagramas []string
	extraerDe := func(s string) {
		m := ExtraerMedios(s)
		for _, f := range m.Formulas {
			reqFormulas = append(reqFormulas, fReq{Tex: f.Tex, Aparte: f.Aparte})
		}
		for _, d := range m.Diagramas {
			reqDiagramas = append(reqDiagramas, d.Fuente)
		}
	}
	for _, s := range slices.Concat(casosEnLinea, casosMD, casosMDLinea, casosMDOpcion) {
		extraerDe(s)
	}
	// Pre-leer fuentes Markdown de clases y desafíos para Go.
	type fuenteLeida struct {
		texto  string
		idioma string
	}
	fuentesClases := make([]fuenteLeida, len(casosClases))
	for i, c := range casosClases {
		txt, en, err := leerMdSinFrontmatter(c.DirClase, c.Archivo, c.Idioma)
		if err != nil {
			t.Fatalf("leer %s: %v", c.Nombre, err)
		}
		fuentesClases[i] = fuenteLeida{texto: txt, idioma: en}
		extraerDe(txt)
	}
	fuentesDesafios := make([]fuenteLeida, len(casosDesafios))
	for i, d := range casosDesafios {
		txt, en, err := leerMdSinFrontmatter(d.DirDesafio, d.Archivo, d.Idioma)
		if err != nil {
			t.Fatalf("leer %s: %v", d.Nombre, err)
		}
		fuentesDesafios[i] = fuenteLeida{texto: txt, idioma: en}
		extraerDe(txt)
	}

	casosIndexar := []map[string]string{
		{"html": `<h1>Decidir (7 min)</h1><h2>1. Del objeto a lo que vale</h2><p>x</p><h3>Qué <em>pasa</em> acá</h3><h2>1. Del objeto a lo que vale</h2>`, "prefijo": "lectura"},
		{"html": `<h2 id="propio">Hola</h2><h2>Árbol &amp; niño</h2><h3>---</h3>`, "prefijo": "p1"},
	}
	casosTablas := []map[string]string{
		{"html": `<p>a</p><table><thead><tr><th>Propiedad</th><th align="left">Caso &quot;ficticio&quot;</th></tr></thead><tbody><tr><td>x</td><td>y</td></tr></tbody></table><table><tr><td>z</td></tr></table>`, "etiqueta": "Tabla"},
		{"html": `<table><tr><th>A</th></tr></table>`, "etiqueta": "Table"},
	}
	casosAmpliar := []map[string]any{
		{
			"html":   `<p><img src="/medios/img/a.svg" alt="Dos cajas" width="1200" height="700" data-ampliar="800" loading="lazy"></p><ul><li>Así: <img src="/medios/img/a.svg" alt="Dos cajas" width="1200" height="700" data-ampliar="800" loading="lazy"></li></ul><p><a href="/z"><img src="/medios/img/a.svg" alt="Dos cajas" data-ampliar="800"></a></p>`,
			"textos": ampliarPor["es"],
			"idioma": "",
		},
		{
			"html":   `<figure class="gufa-diagrama" tabindex="0" style="overflow-x:auto"><svg id="d1" role="img" aria-label="A lleva a B" style="--bg:x;width:640px;max-width:none;height:auto"><text>A</text></svg></figure>` + "\n",
			"textos": ampliarPor["en"],
			"idioma": "en",
		},
	}
	casosWiki := []map[string]any{
		{
			"html":   `<p>Cuenta los <a href="https://es.wikipedia.org/wiki/Nueva_l%C3%ADnea">saltos de <em>línea</em></a> y <a href="https://es.wikipedia.org/wiki/Nueva_l%C3%ADnea">https://es.wikipedia.org/wiki/Nueva_l%C3%ADnea</a> y <a href="https://ejemplo.invalid">otro</a>.</p>`,
			"textos": wikiPor["es"],
			"pagina": "es",
		},
		{
			"html":   `<p>A <a href="https://en.wikipedia.org/wiki/Newline">newline</a> and another <a href="https://en.wikipedia.org/wiki/Newline">line break</a>.</p>`,
			"textos": wikiPor["en"],
			"pagina": "en",
		},
	}

	payload := map[string]any{
		"enLinea":   casosEnLinea,
		"md":        casosMD,
		"mdLinea":   casosMDLinea,
		"mdOpcion":  casosMDOpcion,
		"clases":    casosClases,
		"desafios":  casosDesafios,
		"indexar":   casosIndexar,
		"tablas":    casosTablas,
		"ampliar":   casosAmpliar,
		"wiki":      casosWiki,
		"formulas":  reqFormulas,
		"diagramas": reqDiagramas,
	}
	inBytes, err := json.Marshal(payload)
	if err != nil {
		t.Fatal(err)
	}

	cmd := exec.Command("node", "--experimental-strip-types", "internal/md/paridad.mjs")
	cmd.Stdin = bytes.NewReader(inBytes)
	cmd.Stderr = os.Stderr
	outBytes, err := cmd.Output()
	if err != nil {
		t.Fatalf("node paridad.mjs falló: %v", err)
	}

	var want struct {
		EnLinea []struct {
			HTML  string `json:"html"`
			Plano string `json:"plano"`
		} `json:"enLinea"`
		MD       []string `json:"md"`
		MDLinea  []string `json:"mdLinea"`
		MDOpcion []string `json:"mdOpcion"`
		Clases   []struct {
			Idioma    string    `json:"idioma"`
			RawHTML   string    `json:"rawHtml"`
			Secciones []Seccion `json:"secciones"`
			Indexado  string    `json:"indexado"`
			FinalHTML string    `json:"finalHtml"`
		} `json:"clases"`
		Desafios []struct {
			Idioma    string `json:"idioma"`
			RawHTML   string `json:"rawHtml"`
			FinalHTML string `json:"finalHtml"`
		} `json:"desafios"`
		Indexar []struct {
			HTML      string    `json:"html"`
			Secciones []Seccion `json:"secciones"`
		} `json:"indexar"`
		Tablas    []string          `json:"tablas"`
		Ampliar   []string          `json:"ampliar"`
		Wiki      []string          `json:"wiki"`
		Formulas  map[string]string `json:"formulas"`
		Diagramas map[string]struct {
			HTML  string `json:"html"`
			Error string `json:"error"`
		} `json:"diagramas"`
		MS float64 `json:"ms"`
	}
	if err := json.Unmarshal(outBytes, &want); err != nil {
		t.Fatal(err)
	}

	cacheWiki, err := LeerCacheWikipedia("site/wikipedia.json")
	if err != nil {
		t.Fatal(err)
	}
	motor := Nuevo(mediosMapa{formulas: want.Formulas, diagramas: want.Diagramas})

	// Medir el tiempo puro de render Go (equivalente exacto a lo cronometrado en paridad.mjs).
	inicioGo := time.Now()
	gotEnLineaHTML := make([]string, len(casosEnLinea))
	gotEnLineaPlano := make([]string, len(casosEnLinea))
	for i, s := range casosEnLinea {
		gotEnLineaHTML[i] = motor.EnLinea(s)
		gotEnLineaPlano[i] = SinFormato(s)
	}
	gotMD := make([]string, len(casosMD))
	for i, s := range casosMD {
		gotMD[i] = motor.MD(s)
	}
	gotMDLinea := make([]string, len(casosMDLinea))
	for i, s := range casosMDLinea {
		gotMDLinea[i] = motor.MDLinea(s)
	}
	gotMDOpcion := make([]string, len(casosMDOpcion))
	for i, s := range casosMDOpcion {
		gotMDOpcion[i] = motor.MDOpcion(s)
	}
	type resClaseGo struct {
		secciones []Seccion
		finalHTML string
	}
	gotClases := make([]resClaseGo, len(casosClases))
	for i, c := range casosClases {
		f := fuentesClases[i]
		rawGo := motor.HTML(f.texto, OpcionesClase{
			DirClase:    c.DirClase,
			Archivo:     c.Archivo,
			Repo:        c.Repo,
			RutaMateria: c.RutaMateria,
		})
		idxGo, secGo := Indexar(rawGo, c.Prefijo)
		finalGo := ProcesarMd(idxGo, OpcionesMd{
			EtiquetaTabla:   c.EtiquetaTabla,
			Ampliar:         c.Ampliar,
			IdiomaPagina:    c.Pagina,
			IdiomaTexto:     f.idioma,
			CacheWikipedia:  cacheWiki,
			TextosWikipedia: c.TextosWiki,
		})
		gotClases[i] = resClaseGo{secciones: secGo, finalHTML: finalGo}
	}
	gotDesafios := make([]string, len(casosDesafios))
	for i, d := range casosDesafios {
		f := fuentesDesafios[i]
		rawGo := motor.HTMLDesafio(f.texto, OpcionesDesafio{
			DirDesafio: d.DirDesafio,
			Archivo:    d.Archivo,
			Idioma:     f.idioma,
			Rubrica:    d.Rubrica,
		})
		gotDesafios[i] = ProcesarMd(rawGo, OpcionesMd{
			EtiquetaTabla:   d.EtiquetaTabla,
			Ampliar:         d.Ampliar,
			IdiomaPagina:    d.Pagina,
			IdiomaTexto:     f.idioma,
			CacheWikipedia:  cacheWiki,
			TextosWikipedia: d.TextosWiki,
		})
	}
	gotIndexarHTML := make([]string, len(casosIndexar))
	gotIndexarSec := make([][]Seccion, len(casosIndexar))
	for i, c := range casosIndexar {
		gotIndexarHTML[i], gotIndexarSec[i] = Indexar(c["html"], c["prefijo"])
	}
	gotTablas := make([]string, len(casosTablas))
	for i, c := range casosTablas {
		gotTablas[i] = EnvolverTablas(c["html"], c["etiqueta"])
	}
	gotAmpliar := make([]string, len(casosAmpliar))
	for i, c := range casosAmpliar {
		gotAmpliar[i] = ConAmpliar(c["html"].(string), c["textos"].(TextosAmpliar), c["idioma"].(string))
	}
	gotWiki := make([]string, len(casosWiki))
	for i, c := range casosWiki {
		gotWiki[i] = PalabrasClave(c["html"].(string), cacheWiki, c["textos"].(TextosWikipedia), c["pagina"].(string))
	}
	msGo := float64(time.Since(inicioGo).Microseconds()) / 1000.0

	divergencias := 0
	const maxReport = 15
	reportar := func(formato string, args ...any) {
		divergencias++
		if divergencias <= maxReport {
			t.Errorf(formato, args...)
		}
	}

	// 1. Paridad exacta de enLinea y sinFormato
	for i, s := range casosEnLinea {
		if gotEnLineaHTML[i] != want.EnLinea[i].HTML {
			reportar("enLinea[%d](%q):\n  Go: %q\n  JS: %q", i, s, gotEnLineaHTML[i], want.EnLinea[i].HTML)
		}
		if gotEnLineaPlano[i] != want.EnLinea[i].Plano {
			reportar("sinFormato[%d](%q):\n  Go: %q\n  JS: %q", i, s, gotEnLineaPlano[i], want.EnLinea[i].Plano)
		}
	}

	// 2. Paridad estructural de md, mdLinea y mdOpcion
	compararHTML := func(nombre, got, w string) {
		if got == w {
			return
		}
		dg, err1 := parsearDOM(got)
		dw, err2 := parsearDOM(w)
		if err1 != nil || err2 != nil {
			reportar("%s parse error: %v / %v", nombre, err1, err2)
			return
		}
		if diff := compararDOM(nombre, dg, dw); diff != "" {
			reportar("%s:\n  diff: %s\n  Go: %q\n  JS: %q", nombre, diff, got, w)
		}
	}
	for i, s := range casosMD {
		compararHTML(fmt.Sprintf("md[%d](%q)", i, s), gotMD[i], want.MD[i])
	}
	for i, s := range casosMDLinea {
		compararHTML(fmt.Sprintf("mdLinea[%d](%q)", i, s), gotMDLinea[i], want.MDLinea[i])
	}
	for i, s := range casosMDOpcion {
		compararHTML(fmt.Sprintf("mdOpcion[%d](%q)", i, s), gotMDOpcion[i], want.MDOpcion[i])
	}

	// 3. Paridad completa de clases y cápsulas (estructural extremo a extremo + byte a byte en ProcesarMd)
	for i, c := range casosClases {
		f := fuentesClases[i]
		w := want.Clases[i]
		if f.idioma != w.Idioma {
			reportar("clase[%s] idioma: Go=%q vs JS=%q", c.Nombre, f.idioma, w.Idioma)
		}
		if !reflect.DeepEqual(gotClases[i].secciones, w.Secciones) {
			reportar("clase[%s] secciones:\n  Go: %+v\n  JS: %+v", c.Nombre, gotClases[i].secciones, w.Secciones)
		}
		// Exactitud byte a byte de EnvolverTablas + ConAmpliar + PalabrasClave (incluyendo hash FNV-1a) sobre el HTML de JS.
		exactoProcesar := ProcesarMd(w.Indexado, OpcionesMd{
			EtiquetaTabla:   c.EtiquetaTabla,
			Ampliar:         c.Ampliar,
			IdiomaPagina:    c.Pagina,
			IdiomaTexto:     w.Idioma,
			CacheWikipedia:  cacheWiki,
			TextosWikipedia: c.TextosWiki,
		})
		if exactoProcesar != w.FinalHTML {
			reportar("clase[%s] ProcesarMd byte-a-byte diverge", c.Nombre)
		}
		compararHTML("clase["+c.Nombre+"]", gotClases[i].finalHTML, w.FinalHTML)
	}

	// 4. Paridad completa de desafíos (estructural extremo a extremo + byte a byte en ProcesarMd)
	for i, d := range casosDesafios {
		f := fuentesDesafios[i]
		w := want.Desafios[i]
		if f.idioma != w.Idioma {
			reportar("desafio[%s] idioma: Go=%q vs JS=%q", d.Nombre, f.idioma, w.Idioma)
		}
		exactoProcesar := ProcesarMd(w.RawHTML, OpcionesMd{
			EtiquetaTabla:   d.EtiquetaTabla,
			Ampliar:         d.Ampliar,
			IdiomaPagina:    d.Pagina,
			IdiomaTexto:     w.Idioma,
			CacheWikipedia:  cacheWiki,
			TextosWikipedia: d.TextosWiki,
		})
		if exactoProcesar != w.FinalHTML {
			reportar("desafio[%s] ProcesarMd byte-a-byte diverge", d.Nombre)
		}
		compararHTML("desafio["+d.Nombre+"]", gotDesafios[i], w.FinalHTML)
	}

	// 5. Paridad exacta byte a byte de indexar, envolverTablas, conAmpliar, palabrasClave
	for i := range casosIndexar {
		if gotIndexarHTML[i] != want.Indexar[i].HTML || !reflect.DeepEqual(gotIndexarSec[i], want.Indexar[i].Secciones) {
			reportar("indexar[%d]: Go=(%q, %+v) vs JS=(%q, %+v)", i, gotIndexarHTML[i], gotIndexarSec[i], want.Indexar[i].HTML, want.Indexar[i].Secciones)
		}
	}
	for i := range casosTablas {
		if gotTablas[i] != want.Tablas[i] {
			reportar("envolverTablas[%d]:\n  Go: %q\n  JS: %q", i, gotTablas[i], want.Tablas[i])
		}
	}
	for i := range casosAmpliar {
		if gotAmpliar[i] != want.Ampliar[i] {
			reportar("conAmpliar[%d]:\n  Go: %q\n  JS: %q", i, gotAmpliar[i], want.Ampliar[i])
		}
	}
	for i := range casosWiki {
		if gotWiki[i] != want.Wiki[i] {
			reportar("palabrasClave[%d]:\n  Go: %q\n  JS: %q", i, gotWiki[i], want.Wiki[i])
		}
	}

	t.Logf("Paridad md (conReales=%v): %d enLinea, %d md, %d mdLinea, %d mdOpcion, %d docs clase/capsula, %d docs desafio | divergencias=%d | Go=%.2f ms vs Node=%.2f ms",
		conReales, len(casosEnLinea), len(casosMD), len(casosMDLinea), len(casosMDOpcion), len(casosClases), len(casosDesafios), divergencias, msGo, want.MS)
}
