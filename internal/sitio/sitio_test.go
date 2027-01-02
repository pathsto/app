package sitio

import (
	"bytes"
	"encoding/json"
	"encoding/xml"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"reflect"
	"regexp"
	"strings"
	"testing"

	"github.com/pathsto/app/internal/pruebaastro"

	"golang.org/x/net/html"
)

func TestRutas(t *testing.T) {
	p := parametros{"[...idioma]/[carrera]/index", map[string]string{"carrera": "uno"}}
	if _, e := rutas([]parametros{p, p}, nil); e == nil {
		t.Fatal("aceptó colisión")
	}
	if _, e := rutas([]parametros{p}, map[string]string{"/uno": "/dos/"}); e == nil {
		t.Fatal("pisó redirección")
	}
	for _, k := range []string{"..", "a/b", "", "a\\b"} {
		p.Params["carrera"] = k
		if _, e := rutas([]parametros{p}, nil); e == nil {
			t.Errorf("aceptó %q", k)
		}
	}
}

func TestEjemplo(t *testing.T) {
	t.Chdir("../..")
	t.Setenv("CAMINOS", "tools/ejemplo")
	t.Setenv("BASES", "tools/ejemplo-base")
	t.Setenv("CAPSULAS", "tools/ejemplo-capsulas")
	t.Setenv("ATAJOS", "tools/fixtures/atajo,tools/fixtures/atajo-lecciones")
	t.Setenv("SITE_URL", "https://example.org")
	dir := t.TempDir()
	goDist := filepath.Join(dir, "go")
	if _, e := Armar(t.Context(), goDist); e != nil {
		t.Fatal(e)
	}
	leer := func(p string) []byte {
		b, e := os.ReadFile(filepath.Join(goDist, p))
		if e != nil {
			t.Fatal(e)
		}
		return b
	}
	for _, p := range []string{"version.json", "sitemap.xml", "_headers", "_redirects", "en/index.html", "404.html"} {
		leer(p)
	}
	clase := leer("ejemplo/tramos/leer/01/index.html")
	for _, s := range []string{`class="gufa-md gufa-solucion" hidden data-solucion="`, `<noscript>`, `rel="preload"`, `type="module"`, `gufa-tema`} {
		if !bytes.Contains(clase, []byte(s)) {
			t.Errorf("falta %s", s)
		}
	}
	if bytes.Contains(leer("index.html"), []byte("/medios/katex/")) || !bytes.Contains(leer("ejemplo/tramos/contar/01/index.html"), []byte("/medios/katex/")) {
		t.Fatal("KaTeX fuera de contexto")
	}
	referencia := filepath.Join(dir, "astro")
	pruebaastro.Armar(t, "site", referencia)
	compararPagefind(t, referencia, goDist)
	for _, dist := range []string{referencia, goDist} {
		verificarTranscripcion(t, dist, "", "Transcripción ficticia del video: un párrafo corto en español que nadie debe escuchar en voz alta.")
		verificarTranscripcion(t, dist, "en/", "Fictional video transcript: a short paragraph in English that must not be read aloud.")
	}
	for _, p := range []string{"_headers", "_redirects", "sitemap.xml"} {
		ref, e := os.ReadFile(filepath.Join(referencia, p))
		if e != nil {
			t.Fatal(e)
		}
		if p == "sitemap.xml" {
			if !reflect.DeepEqual(urls(t, ref), urls(t, leer(p))) {
				t.Error("URLs de sitemap.xml distintas")
			}
		} else if !bytes.Equal(ref, leer(p)) {
			t.Errorf("%s distinto", p)
		}
	}
	inventario := func(dir string) map[string]bool {
		m := map[string]bool{}
		e := fs.WalkDir(os.DirFS(dir), ".", func(p string, d fs.DirEntry, e error) error {
			if e != nil {
				return e
			}
			// version.json se agrega al preparar el despliegue en el flujo anterior.
			if !d.IsDir() && p != "version.json" && (strings.HasSuffix(p, ".html") || strings.HasSuffix(p, ".json")) {
				m[p] = true
			}
			return nil
		})
		if e != nil {
			t.Fatal(e)
		}
		return m
	}
	a, b := inventario(referencia), inventario(goDist)
	modulo := regexp.MustCompile(`<script type="module" src="/_astro/([^"]+?)(?:[.]astro_|-[A-Z0-9]{8}[.]js)`)
	scripts := func(b []byte) []string {
		var nombres []string
		for _, m := range modulo.FindAllSubmatch(b, -1) {
			nombres = append(nombres, string(m[1]))
		}
		return nombres
	}
	for p := range a {
		if !b[p] {
			t.Errorf("falta %s", p)
			continue
		}
		if strings.HasSuffix(p, ".html") {
			esperado, e := os.ReadFile(filepath.Join(referencia, p))
			if e != nil {
				t.Fatal(e)
			}
			obtenido := leer(p)
			compararElementos(t, p, esperado, obtenido)
			if x, y := scripts(esperado), scripts(obtenido); !reflect.DeepEqual(x, y) {
				t.Errorf("%s: módulos %v, se esperaba %v", p, y, x)
			}
		}
		if strings.HasSuffix(p, ".json") && !strings.HasPrefix(p, "medios/pagefind/") {
			esperado, e := os.ReadFile(filepath.Join(referencia, p))
			if e != nil {
				t.Fatal(e)
			}
			var x, y any
			if json.Unmarshal(esperado, &x) != nil || json.Unmarshal(leer(p), &y) != nil || !reflect.DeepEqual(x, y) {
				t.Errorf("datos distintos: %s", p)
			}
		}
	}
	for p := range b {
		if !a[p] {
			t.Errorf("sobra %s", p)
		}
	}
}

func urls(t *testing.T, b []byte) map[string]bool {
	t.Helper()
	var mapa struct {
		Loc []string `xml:"url>loc"`
	}
	if e := xml.Unmarshal(b, &mapa); e != nil {
		t.Fatal(e)
	}
	m := map[string]bool{}
	for _, u := range mapa.Loc {
		m[u] = true
	}
	if len(m) == 0 {
		t.Fatal("sitemap vacío")
	}
	return m
}

type elemento struct {
	tag   string
	attrs map[string]string
	datos any
}

// Las hojas con huella pueden agruparse de otro modo. Comparar los enlaces
// estables aparte, pues su posición entre las hojas y módulos puede cambiar.
func elementos(t *testing.T, ruta string, b []byte) ([]elemento, []elemento) {
	t.Helper()
	var nodos, enlaces []elemento
	z := html.NewTokenizer(bytes.NewReader(b))
	for {
		tipo := z.Next()
		if tipo == html.ErrorToken {
			if z.Err() != io.EOF {
				t.Fatal(z.Err())
			}
			return nodos, enlaces
		}
		tok := z.Token()
		switch tipo {
		case html.TextToken:
			texto := strings.Join(strings.Fields(tok.Data), " ")
			// La página inglesa de Astro usa apóstrofos tipográficos (smartypants).
			if ruta == "en/acerca/index.html" {
				texto = strings.ReplaceAll(texto, "’", "'")
			}
			if texto != "" {
				nodos = append(nodos, elemento{tag: "#texto", datos: texto})
			}
		case html.EndTagToken:
			nodos = append(nodos, elemento{tag: "/" + tok.Data})
		case html.StartTagToken, html.SelfClosingTagToken:
			if tok.Data == "noscript" {
				z.NextIsNotRawText()
			}
			x := elemento{tag: tok.Data, attrs: map[string]string{}}
			for _, a := range tok.Attr {
				if !strings.HasPrefix(a.Key, "data-astro-cid-") && !strings.HasPrefix(a.Key, "data-v-") {
					x.attrs[a.Key] = a.Val
				}
			}
			switch tok.Data {
			case "style", "script":
				if tipo == html.SelfClosingTagToken {
					t.Fatalf("%s: %s sin cierre", ruta, tok.Data)
				}
				tipo = z.Next()
				var contenido []byte
				if tipo == html.TextToken {
					contenido = bytes.Clone(z.Text())
					tipo = z.Next()
				}
				if tipo != html.EndTagToken || z.Token().Data != tok.Data {
					t.Fatalf("%s: cierre de %s inválido", ruta, tok.Data)
				}
				if x.attrs["type"] == "application/json" {
					if e := json.Unmarshal(contenido, &x.datos); e != nil {
						t.Fatalf("%s: %v", ruta, e)
					}
					nodos = append(nodos, x)
				}
			case "link":
				switch x.attrs["rel"] {
				case "canonical", "alternate", "icon", "apple-touch-icon":
					enlaces = append(enlaces, x)
				case "stylesheet":
					if strings.Contains(x.attrs["href"], "/medios/katex/") {
						enlaces = append(enlaces, x)
					}
				}
			default:
				nodos = append(nodos, x)
				if tipo == html.SelfClosingTagToken {
					switch tok.Data {
					case "br", "hr", "img", "input", "meta", "source", "wbr", "col", "track", "area", "embed":
					default:
						nodos = append(nodos, elemento{tag: "/" + tok.Data})
					}
				}
			}
		}
	}
}

func compararElementos(t *testing.T, ruta string, a, b []byte) {
	t.Helper()
	ref, links := elementos(t, ruta, a)
	actual, otros := elementos(t, ruta, b)
	if !reflect.DeepEqual(links, otros) {
		t.Errorf("%s: enlaces distintos: %v vs %v", ruta, links, otros)
	}
	for i := 0; i < min(len(ref), len(actual)); i++ {
		if !reflect.DeepEqual(ref[i], actual[i]) {
			t.Errorf("%s nodo %d: se esperaba %.180v, se obtuvo %.180v", ruta, i, ref[i], actual[i])
			return
		}
	}
	if len(ref) != len(actual) {
		t.Errorf("%s: %d nodos, se esperaban %d", ruta, len(actual), len(ref))
	}
}

// voz.ts excluye los bloques con un ancestro details. La transcripción
// debe aparecer una sola vez, dentro de la alternativa cerrada.
func verificarTranscripcion(t *testing.T, dist, prefijo, texto string) {
	t.Helper()
	ruta := filepath.Join(dist, prefijo, "ejemplo/tramos/contar/01/index.html")
	b, err := os.ReadFile(ruta)
	if err != nil {
		t.Fatal(err)
	}
	doc, err := html.Parse(bytes.NewReader(b))
	if err != nil {
		t.Fatal(err)
	}
	encontrados := 0
	for n := range doc.Descendants() {
		if n.Type != html.TextNode || !strings.Contains(n.Data, texto) {
			continue
		}
		encontrados += strings.Count(n.Data, texto)
		var alternativa bool
		for a := range n.Ancestors() {
			if a.Data != "details" {
				continue
			}
			for _, attr := range a.Attr {
				if attr.Key == "open" {
					t.Errorf("%s: transcripción abierta", ruta)
				}
				if attr.Key == "class" && attr.Val == "gufa-video-alternativa" {
					alternativa = true
				}
			}
			break
		}
		if !alternativa {
			t.Errorf("%s: transcripción fuera de details, no excluida de voz", ruta)
		}
	}
	if encontrados != 1 {
		t.Errorf("%s: se esperaba una transcripción, hay %d", ruta, encontrados)
	}
}
