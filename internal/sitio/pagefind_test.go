package sitio

import (
	"bytes"
	"compress/gzip"
	"encoding/json"
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

type entradaExplorar struct{ idioma, url, tipo string }

func compararPagefind(t *testing.T, astro, goDist string) {
	t.Helper()
	esperadas, obtenidas := entradasPagefind(t, astro), entradasPagefind(t, goDist)
	for k, n := range esperadas {
		if m := obtenidas[k]; m != n {
			t.Errorf("Explorar %+v: Astro %d, Go %d", k, n, m)
		}
		delete(obtenidas, k)
	}
	for k, n := range obtenidas {
		t.Errorf("Explorar: sobran %d de %+v", n, k)
	}
}

func entradasPagefind(t *testing.T, dist string) map[entradaExplorar]int {
	dir := filepath.Join(dist, "medios", "pagefind")
	var indice struct {
		Languages map[string]struct {
			Cantidad int `json:"page_count"`
		}
	}
	b, err := os.ReadFile(filepath.Join(dir, "pagefind-entry.json"))
	if err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal(b, &indice); err != nil {
		t.Fatal(err)
	}
	entradas := map[entradaExplorar]int{}
	for _, idioma := range []string{"es", "en"} {
		archivos, err := filepath.Glob(filepath.Join(dir, "fragment", idioma+"_*.pf_fragment"))
		if err != nil {
			t.Fatal(err)
		}
		if len(archivos) == 0 || len(archivos) != indice.Languages[idioma].Cantidad {
			t.Fatalf("%s: fragmentos incompletos para %s (%d)", dir, idioma, len(archivos))
		}
		for _, ruta := range archivos {
			b, err := os.ReadFile(ruta)
			if err != nil {
				t.Fatal(err)
			}
			gz, err := gzip.NewReader(bytes.NewReader(b))
			if err != nil {
				t.Fatal(err)
			}
			datos, err := io.ReadAll(gz)
			gz.Close()
			if err != nil {
				t.Fatal(err)
			}
			// Pagefind 1.6 antepone su firma al JSON comprimido.
			var f struct {
				URL     string
				Filters struct{ Tipo []string }
			}
			if err := json.Unmarshal(bytes.TrimPrefix(datos, []byte("pagefind_dcd")), &f); err != nil {
				t.Fatalf("%s: %v", ruta, err)
			}
			if f.URL == "" || strings.HasPrefix(f.URL, "/en/") != (idioma == "en") || len(f.Filters.Tipo) != 1 || f.Filters.Tipo[0] == "" {
				t.Fatalf("%s: entrada inválida %+v", ruta, f)
			}
			entradas[entradaExplorar{idioma, f.URL, f.Filters.Tipo[0]}]++
		}
	}
	return entradas
}
