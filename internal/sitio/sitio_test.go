package sitio

import (
	"bytes"
	"encoding/json"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"reflect"
	"regexp"
	"strings"
	"testing"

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
	cmd := exec.CommandContext(t.Context(), "node", "../node_modules/astro/bin/astro.mjs", "build", "--outDir", referencia)
	cmd.Dir = "site"
	if b, e := cmd.CombinedOutput(); e != nil {
		t.Fatalf("%v: %s", e, b)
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

// Comparar las etiquetas y los atributos en orden, sin fijar los nombres
// por huella de las hojas y módulos ni el mecanismo de ámbito de CSS.
func compararElementos(t *testing.T, ruta string, a, b []byte) {
	t.Helper()
	type elemento struct {
		tag       string
		atributos map[string]string
	}
	siguiente := func(z *html.Tokenizer) elemento {
		for {
			tipo := z.Next()
			if tipo == html.ErrorToken {
				return elemento{}
			}
			if tipo != html.StartTagToken && tipo != html.SelfClosingTagToken {
				continue
			}
			tok := z.Token()
			switch tok.Data {
			case "script", "link", "style":
				continue
			}
			x := elemento{tok.Data, map[string]string{}}
			for _, attr := range tok.Attr {
				if !strings.HasPrefix(attr.Key, "data-astro-cid-") && !strings.HasPrefix(attr.Key, "data-v-") {
					x.atributos[attr.Key] = attr.Val
				}
			}
			return x
		}
	}
	ref, goHTML := html.NewTokenizer(bytes.NewReader(a)), html.NewTokenizer(bytes.NewReader(b))
	for {
		x, y := siguiente(ref), siguiente(goHTML)
		if !reflect.DeepEqual(x, y) {
			t.Errorf("%s: se esperaba %.300v, se obtuvo %.300v", ruta, x, y)
			return
		}
		if x.tag == "" {
			return
		}
	}
}
