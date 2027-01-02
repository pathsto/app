package contenido

import (
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"reflect"
	"slices"
	"testing"
)

func TestParidad(t *testing.T) {
	t.Chdir("../..")
	for _, real := range []bool{false, true} {
		t.Run(fmt.Sprint(real), func(t *testing.T) {
			c, e := Configuracion()
			if e != nil {
				t.Fatal(e)
			}
			if !real {
				c = Config{Caminos: carpetas("tools/ejemplo"), Bases: carpetas("tools/ejemplo-base"), Capsulas: carpetas("tools/ejemplo-capsulas"), Atajos: carpetas("tools/fixtures/atajo-lecciones")}
			} else {
				for _, r := range c.Todos() {
					if _, e := os.Stat(r.Dir); os.IsNotExist(e) {
						t.Skip("sin repos reales")
					}
				}
			}
			s, e := c.Cargar("es")
			if e != nil {
				t.Fatal(e)
			}
			got := s.Catalogo()
			t.Log(len(got.Planes), len(got.Avance), len(got.Evaluaciones))
			en, e := c.Cargar("en")
			if e != nil {
				t.Fatal(e)
			}
			if !reflect.DeepEqual(got, en.Catalogo()) {
				t.Fatal("cambió el catálogo en inglés")
			}
			if !existe("node_modules/marked") {
				t.Skip("paridad con Node requiere npm ci")
			}
			dirs := func(rs []Repo) string {
				var ds []string
				for _, r := range rs {
					ds = append(ds, r.Dir)
				}
				b, _ := json.Marshal(ds)
				return string(b)
			}
			args := []string{"--experimental-strip-types", "internal/contenido/paridad.mjs"}
			huellas := map[string]string{}
			for _, p := range slices.Concat(s.Caminos, s.Bases, s.Cursos) {
				args = append(args, p.Dir)
				for ruta, d := range p.Documentos {
					huellas[filepath.Join(p.Dir, ruta)] = d.Huella
				}
			}
			cmd := exec.Command("node", args...)
			cmd.Env = append(os.Environ(), "GUFA_CARRERAS="+dirs(c.Caminos), "GUFA_BASES="+dirs(c.Bases))
			cmd.Stderr = os.Stderr
			b, e := cmd.Output()
			if e != nil {
				t.Fatal(e)
			}
			var want struct {
				Catalogo
				Huellas map[string]string
			}
			if e = json.Unmarshal(b, &want); e != nil {
				t.Fatal(e)
			}
			t.Logf("%d huellas Go vs %d JS", len(huellas), len(want.Huellas))
			for ruta, h := range want.Huellas {
				if huellas[ruta] != h {
					t.Fatalf("%s: huella %s, esperaba %s", ruta, huellas[ruta], h)
				}
			}
			if !reflect.DeepEqual(huellas, want.Huellas) {
				t.Fatal("huellas extra")
			}
			if !reflect.DeepEqual(got, want.Catalogo) {
				t.Fatalf("catálogo diferente: %d vs %d planes", len(got.Planes), len(want.Planes))
			}
		})
	}
}

func TestTraduccion(t *testing.T) {
	d := Documento{Tipo: "clase", Original: []byte(`{"titulo":"Uno","pasos":[{"id":"a","texto":"A"},{"id":"b","texto":"B"}]}`), Ingles: []byte(`{"original":"vieja","titulo":"One","pasos":{"b":{"texto":"Two","id":"x"}}}`)}
	b, e := d.traducir("en")
	if e != nil {
		t.Fatal(e)
	}
	var c Clase
	if e = json.Unmarshal(b, &c); e != nil || c.Titulo != "One" || c.Pasos[0].Texto != "A" || c.Pasos[1].ID != "b" || c.Pasos[1].Texto != "Two" || d.Estado != "desactualizada" {
		t.Fatal(string(b), e, d.Estado)
	}
	d.Ingles = []byte(`{"titulo":true}`)
	if _, e = d.traducir("es"); e == nil {
		t.Fatal("traducción inválida aceptada")
	}
}

func TestTraer(t *testing.T) {
	src := t.TempDir()
	dest := t.TempDir()
	if e := os.Mkdir(filepath.Join(src, ".git"), 0755); e != nil {
		t.Fatal(e)
	}
	if e := os.WriteFile(filepath.Join(src, "camino.json"), []byte(`{"repo":"org/anterior"}`), 0600); e != nil {
		t.Fatal(e)
	}
	c := Config{Caminos: []Repo{{Repo: "org/actual", Antes: []string{"org/anterior"}}}}
	if e := c.Traer([]string{dest, "--local", src}); e != nil {
		t.Fatal(e)
	}
	if !existe(filepath.Join(dest, "actual", "camino.json")) || existe(filepath.Join(dest, "actual", ".git")) {
		t.Fatal("copia local incorrecta")
	}
}

func TestTraerPrefiereManifiestoAntesQueNombre(t *testing.T) {
	raiz, real, dest := t.TempDir(), t.TempDir(), t.TempDir()
	if e := os.Mkdir(filepath.Join(raiz, "atajos"), 0755); e != nil {
		t.Fatal(e)
	}
	if e := os.WriteFile(filepath.Join(real, "capsulas.json"), []byte(`{"repo":"org/atajos"}`), 0600); e != nil {
		t.Fatal(e)
	}
	c := Config{Atajos: []Repo{{Repo: "org/atajos"}}}
	if e := c.Traer([]string{dest, "--local", raiz, "--local", real}); e != nil {
		t.Fatal(e)
	}
	if !existe(filepath.Join(dest, "atajos", "capsulas.json")) {
		t.Fatal("se eligió la carpeta homónima en vez del manifiesto")
	}
}

func TestLimiteIndiceJS(t *testing.T) {
	if indice("4294967294") != 4294967294 || indice("4294967295") != indice("texto") {
		t.Fatal("el índice máximo de un array es 2^32 - 2")
	}
}
