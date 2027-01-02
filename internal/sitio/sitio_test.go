package sitio

import (
	"bytes"
	"encoding/json"
	"encoding/xml"
	"io/fs"
	"os"
	"path/filepath"
	"reflect"
	"regexp"
	"strings"
	"testing"

	"github.com/pathsto/app/internal/desplegar"
	"github.com/pathsto/app/internal/peso"
	"github.com/pathsto/app/internal/validarhtml"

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
	if n, e := Armar(t.Context(), goDist); e != nil || n != 77 {
		t.Fatalf("%d páginas: %v", n, e)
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
	// El salto de un enlace viejo puede interrumpir el HTML antes del mazo.
	for _, prefijo := range []string{"", "en/"} {
		etapa := leer(prefijo + "atajos/entregas-a-tiempo/entrega/index.html")
		salto := bytes.Index(etapa, []byte("location.replace("))
		raiz := bytes.Index(etapa, []byte(" data-capsulas "))
		mazo := bytes.Index(etapa, []byte(" data-continua"))
		if salto < 0 || salto >= raiz || raiz >= mazo {
			t.Errorf("%sentrega: se esperaba el salto antes de la raíz y el mazo", prefijo)
		}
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
	verificarPagefind(t, goDist)
	verificarTranscripcion(t, goDist, "", "Transcripción ficticia del video: un párrafo corto en español que nadie debe escuchar en voz alta.")
	verificarTranscripcion(t, goDist, "en/", "Fictional video transcript: a short paragraph in English that must not be read aloud.")
	if fallas := validarhtml.Revisar(goDist); len(fallas) > 0 {
		t.Fatal(fallas)
	}
	if e := peso.Ejecutar([]string{"--dist", goDist}); e != nil {
		t.Fatal(e)
	}
	if _, e := desplegar.Revisar(goDist); e != nil {
		t.Fatal(e)
	}
	var version struct {
		App, Armado string
		Repos       map[string]string
	}
	if e := json.Unmarshal(leer("version.json"), &version); e != nil || version.App == "" || version.Armado == "" || version.Repos == nil {
		t.Fatalf("versión inválida: %v", e)
	}
	if b, e := os.ReadFile("site/public/_headers"); e != nil || !bytes.Equal(b, leer("_headers")) {
		t.Error("encabezados distintos")
	}
	if !bytes.Contains(leer("_redirects"), []byte("/entrar /mi-avance/ 301")) {
		t.Error("falta redirección")
	}
	mapa := urls(t, leer("sitemap.xml"))
	if len(mapa) != 68 || !mapa["https://example.org/en/ejemplo/tramos/leer/01/"] {
		t.Error("sitemap incorrecto")
	}
	for _, s := range []string{
		`<meta name="description" content="Leer un aviso:`,
		`<meta property="og:url" content="https://example.org/ejemplo/tramos/leer/01/"`,
		`rel="canonical" href="https://example.org/ejemplo/tramos/leer/01/"`,
		`rel="alternate" hreflang="en" href="https://example.org/en/ejemplo/tramos/leer/01/"`,
		`href="/ejemplo/tramos/leer/"`,
	} {
		if !bytes.Contains(clase, []byte(s)) {
			t.Errorf("falta %s", s)
		}
	}
	var scripts []string
	for _, m := range regexp.MustCompile(`<script type="module" src="/_astro/(.+?)-[A-Z0-9]{8}[.]js"`).FindAllSubmatch(clase, -1) {
		scripts = append(scripts, string(m[1]))
	}
	if !reflect.DeepEqual(scripts, []string{"Encabezado", "Contenidos", "Md", "Video", "Foro", "Pie", "clase"}) {
		t.Errorf("orden: %v", scripts)
	}
	bloques := regexp.MustCompile(`(?s)<script type="application/json"[^>]*>(.*?)</script>`)
	for _, prefijo := range []string{"", "en/"} {
		curso := prefijo + "capsulas/capsulas-ficticias/"
		m := bloques.FindSubmatch(leer(curso + "mirar/index.html"))
		var unidad struct {
			Curso, Preguntas string
			Repaso           []int
		}
		if m == nil || json.Unmarshal(m[1], &unidad) != nil || unidad.Curso != "capsulas-ficticias" ||
			unidad.Preguntas != "/"+curso+"preguntas.json" || !reflect.DeepEqual(unidad.Repaso, []int{1, 3, 7}) {
			t.Errorf("%s: datos de repaso incorrectos: %+v", curso, unidad)
		}
	}
	redirecciones, datos := 0, 0
	e := fs.WalkDir(os.DirFS(goDist), ".", func(p string, d fs.DirEntry, e error) error {
		if e != nil || d.IsDir() {
			return e
		}
		if strings.HasSuffix(p, ".json") && !json.Valid(leer(p)) {
			t.Errorf("%s: JSON inválido", p)
		}
		if !strings.HasSuffix(p, ".html") {
			return nil
		}
		b := leer(p)
		if bytes.Contains(b, []byte(`http-equiv="refresh"`)) {
			redirecciones++
		}
		for _, m := range bloques.FindAllSubmatch(b, -1) {
			if !json.Valid(m[1]) {
				t.Errorf("%s: datos inválidos", p)
			}
			datos++
		}
		return nil
	})
	if e != nil || redirecciones != 33 || datos != 42 {
		t.Fatalf("%d redirecciones, %d bloques JSON: %v", redirecciones, datos, e)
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
