package contenido

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestNivelesDePrueba(t *testing.T) {
	dir := t.TempDir()
	t.Chdir(dir)
	for _, k := range []string{"CAMINOS", "CARRERAS", "CONTENT_DIR"} {
		t.Setenv(k, "")
	}
	t.Setenv("CAMINOS_JSON", filepath.Join(dir, "caminos.json"))
	if err := os.WriteFile("caminos.json", []byte(`{"caminos":[{"repo":"grupo/dos","niveles":true}]}`), 0600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("NIVELES_DE_PRUEBA", " , "+filepath.Join(dir, "uno")+", ")
	for _, k := range []string{"CAMINOS", "CARRERAS", "CONTENT_DIR"} {
		t.Run(k, func(t *testing.T) {
			t.Setenv(k, "./uno, otro/dos, otro/uno")
			config, err := Configuracion()
			if err != nil {
				t.Fatal(err)
			}
			c, err := config.Entorno()
			if err != nil {
				t.Fatal(err)
			}
			if len(c.Caminos) != 3 || !c.Caminos[0].Niveles || !c.Caminos[1].Niveles || c.Caminos[2].Niveles {
				t.Fatal(c.Caminos)
			}
		})
	}
	for _, s := range []string{"", "otro/uno"} {
		t.Setenv("CAMINOS", s)
		if _, err := (Config{}).Entorno(); err == nil || !strings.Contains(err.Error(), "NIVELES_DE_PRUEBA") {
			t.Fatalf("CAMINOS=%q: %v", s, err)
		}
	}
}
