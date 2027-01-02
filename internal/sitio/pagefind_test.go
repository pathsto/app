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

func verificarPagefind(t *testing.T, dist string) {
	t.Helper()
	tipos := map[string]string{
		"/atajos/entregas-a-tiempo/":               "atajo",
		"/atajos/entregas-a-tiempo/entrega/#c-01":  "atajo",
		"/atajos/entregas-a-tiempo/entrega/#c-03":  "atajo",
		"/atajos/entregas-a-tiempo/entrega/#c-04":  "atajo",
		"/atajos/entregas-a-tiempo/entrega/05/":    "atajo",
		"/atajos/entregas-a-tiempo/informe/01/":    "atajo",
		"/atajos/entregas-a-tiempo/pedido/#c-01":   "atajo",
		"/atajos/entregas-a-tiempo/pedido/#c-02":   "atajo",
		"/atajos/entregas-a-tiempo/pedido/#c-03":   "atajo",
		"/atajos/taller-ficticio/":                 "atajo",
		"/atajos/taller-ficticio/cierre/#c-01":     "atajo",
		"/atajos/taller-ficticio/contar/#c-01":     "atajo",
		"/atajos/taller-ficticio/contar/#c-02":     "atajo",
		"/atajos/taller-ficticio/entrada/#c-01":    "atajo",
		"/capsulas/capsulas-ficticias/":            "capsula",
		"/capsulas/capsulas-ficticias/mirar/#c-01": "capsula",
		"/capsulas/capsulas-ficticias/mirar/#c-02": "capsula",
		"/ejemplo/":                           "camino",
		"/ejemplo/tramos/contar/":             "tramo",
		"/ejemplo/tramos/contar/01/":          "clase",
		"/ejemplo/tramos/contar/03/":          "clase",
		"/ejemplo/tramos/contar/desafios/01/": "desafio",
		"/ejemplo/tramos/leer/":               "tramo",
		"/ejemplo/tramos/leer/01/":            "clase",
		"/ejemplo/tramos/leer/desafios/01/":   "desafio",
		"/ejemplo/tramos/medir/":              "tramo",
	}
	obtenidas := entradasPagefind(t, dist)
	for url, tipo := range tipos {
		for _, k := range []entradaExplorar{{"es", url, tipo}, {"en", "/en" + url, tipo}} {
			if n := obtenidas[k]; n != 1 {
				t.Errorf("Explorar %+v: %d entradas", k, n)
			}
			delete(obtenidas, k)
		}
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
