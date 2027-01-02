package armar

import (
	"bytes"
	"encoding/json"
	"encoding/xml"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

const raiz = "../.."

func leer(t *testing.T, dir, p string) []byte {
	t.Helper()
	b, e := os.ReadFile(filepath.Join(dir, p))
	if e != nil {
		t.Fatal(e)
	}
	return b
}

func TestActivosEjemplo(t *testing.T) {
	t.Setenv("SITE_URL", "https://example.org")
	t.Setenv("CAMINOS", "tools/ejemplo")
	t.Setenv("BASES", "tools/ejemplo-base")
	t.Setenv("ATAJOS", "tools/fixtures/atajo-lecciones")
	t.Setenv("CAPSULAS", "tools/ejemplo-capsulas")
	dir := filepath.Join(t.TempDir(), "dist")
	t.Chdir(raiz)
	a, e := ConPaginas(t.Context(), dir, func(*Fuentes, Activos, string) ([]string, error) {
		return []string{"", "en/", "404.html", "materias/contar/01/", "ejemplo/solucion/1/"}, nil
	})
	if e != nil {
		t.Fatal(e)
	}
	if !reflect.DeepEqual(enlaces(t, leer(t, dir, "sitemap.xml")), map[string]bool{"https://example.org/": true, "https://example.org/en/": true}) {
		t.Error("sitemap incorrecto")
	}
	if !json.Valid(leer(t, dir, "medios/planes.json")) {
		t.Error("planes inválidos")
	}
	modulos := 0
	css := 0
	for p, x := range a.Cliente {
		if !strings.HasPrefix(x.URL, "/_astro/") || strings.ContainsAny(x.URL, "[]") {
			t.Errorf("%s: %s", p, x.URL)
		}
		leer(t, dir, x.URL)
		if strings.HasPrefix(p, "entradas/") {
			modulos++
		}
		if filepath.Ext(p) == ".css" {
			css++
		}
	}
	if modulos != 24 || css != 9 {
		t.Errorf("%d módulos, %d CSS", modulos, css)
	}
	urlFuente := a.Cliente["fuentes/commissioner.woff2"].URL
	if !strings.HasPrefix(urlFuente, "/_astro/commissioner-") || !bytes.Equal(leer(t, ".", "site/src/fuentes/commissioner.woff2"), leer(t, dir, urlFuente)) {
		t.Error("fuente diferente")
	}
	for _, p := range []string{"lib/clase.ts", "lib/voz.ts", "lib/llevar-pagina.ts", "lib/foro-cliente.ts"} {
		if a.Cliente[p].URL == "" {
			t.Errorf("sin %s", p)
		}
	}
	if len(a.Avance) != 2 || a.HojaKatex == "" {
		t.Fatal("faltan enlaces")
	}
}

func enlaces(t *testing.T, b []byte) map[string]bool {
	var m struct {
		URLs []string `xml:"url>loc"`
	}
	if e := xml.Unmarshal(b, &m); e != nil {
		t.Fatal(e)
	}
	urls := map[string]bool{}
	for _, x := range m.URLs {
		urls[x] = true
	}
	return urls
}
