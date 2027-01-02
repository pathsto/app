package armar

import (
	"bytes"
	"encoding/json"
	"encoding/xml"
	"io/fs"
	"os"
	"os/exec"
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

// Con ARMAR_DIST se compara con el build ya generado de los repos configurados.
// Por defecto se arma Astro en un directorio descartable con los ejemplos.
func TestParidad(t *testing.T) {
	t.Setenv("SITE_URL", "https://example.org")
	astro := os.Getenv("ARMAR_DIST")
	if astro == "" {
		t.Setenv("CAMINOS", "tools/ejemplo")
		t.Setenv("BASES", "tools/ejemplo-base")
		t.Setenv("ATAJOS", "tools/fixtures/atajo-lecciones")
		t.Setenv("CAPSULAS", "tools/ejemplo-capsulas")
		astro = filepath.Join(t.TempDir(), "astro")
		cmd := exec.CommandContext(t.Context(), "node", "../node_modules/astro/bin/astro.mjs", "build", "--outDir", astro)
		cmd.Dir = filepath.Join(raiz, "site")
		if out, e := cmd.CombinedOutput(); e != nil {
			t.Fatalf("%v: %s", e, out)
		}
	}
	var paginas []string
	rutas := func(dir string) map[string]bool {
		archivos := map[string]bool{}
		e := fs.WalkDir(os.DirFS(dir), ".", func(p string, d fs.DirEntry, e error) error {
			if e != nil || d.IsDir() || strings.HasPrefix(p, "_astro/") {
				return e
			}
			if strings.HasSuffix(p, "index.html") && !strings.Contains(p, "/archivos/") && !strings.HasPrefix(p, "medios/") {
				paginas = append(paginas, strings.TrimSuffix(p, "index.html"))
			} else if p != "404.html" {
				archivos[p] = true
			}
			return nil
		})
		if e != nil {
			t.Fatal(e)
		}
		return archivos
	}
	esperados := rutas(astro)
	dir := filepath.Join(t.TempDir(), "dist")
	a, e := Armar(t.Context(), raiz, dir+"/", paginas)
	if e != nil {
		t.Fatal(e)
	}
	t.Logf("esbuild %d ms, medios %d ms, endpoints %d ms; %d archivos", a.Esbuild.Milliseconds(), a.Medios.Milliseconds(), a.Endpoints.Milliseconds(), len(esperados))
	obtenidos := rutas(dir)
	for p := range obtenidos {
		if !esperados[p] {
			t.Fatalf("sobra %s", p)
		}
	}
	for p := range esperados {
		if !obtenidos[p] {
			t.Fatalf("falta %s", p)
		}
		x, y := leer(t, astro, p), leer(t, dir, p)
		switch {
		case p == "sitemap.xml":
			if !reflect.DeepEqual(enlaces(t, x), enlaces(t, y)) {
				t.Errorf("sitemap diferente: %d vs %d", len(enlaces(t, x)), len(enlaces(t, y)))
			}
		case strings.HasSuffix(p, ".json") && !strings.Contains(p, "/archivos/") && !strings.HasPrefix(p, "medios/desafios/"):
			var u, v any
			if json.Unmarshal(x, &u) != nil || json.Unmarshal(y, &v) != nil || !reflect.DeepEqual(u, v) {
				t.Errorf("JSON diferente: %s", p)
			}
		default:
			if !bytes.Equal(x, y) {
				t.Fatalf("bytes diferentes: %s", p)
			}
		}
	}
	// Los hashes de Vite y esbuild son distintos. Comparar los nombres de
	// origen (incluidos los tres index.astro), no el hash del empaquetador.
	scripts, e := filepath.Glob(filepath.Join(astro, "_astro", "*.astro_astro_type_script_*.js"))
	if e != nil {
		t.Fatal(e)
	}
	modulos := map[string]int{}
	for _, p := range scripts {
		nombre, _, _ := strings.Cut(filepath.Base(p), "_astro_type_script_")
		modulos[nombre]++
	}
	css := 0
	for p, x := range a.Cliente {
		if !strings.HasPrefix(x.URL, "/_astro/") || strings.ContainsAny(x.URL, "[]") {
			t.Errorf("%s: %s", p, x.URL)
		}
		leer(t, dir, x.URL)
		switch filepath.Ext(p) {
		case ".astro":
			nombre := strings.NewReplacer("[", "_", "]", "_").Replace(filepath.Base(p))
			modulos[nombre]--
		case ".css":
			css++
		}
	}
	for nombre, n := range modulos {
		if n != 0 {
			t.Errorf("diferencia de %d entradas para %s", n, nombre)
		}
	}
	if len(scripts) != 24 || css != 9 {
		t.Errorf("%d módulos, %d CSS", len(scripts), css)
	}
	fuente := func(dir string) []byte {
		archivos, e := filepath.Glob(filepath.Join(dir, "_astro", "commissioner*.woff2"))
		if e != nil || len(archivos) != 1 {
			t.Fatalf("fuentes: %v, %v", archivos, e)
		}
		return leer(t, "", archivos[0])
	}
	urlFuente := a.Cliente["fuentes/commissioner.woff2"].URL
	if !strings.HasPrefix(urlFuente, "/_astro/commissioner-") || !bytes.Equal(fuente(astro), leer(t, dir, urlFuente)) {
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
