package desplegar

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestRedirects(t *testing.T) {
	for _, s := range []string{"/x", "/x /y 300", "/a /b 301 extra", strings.Repeat("/a /b\n", 2001), strings.Repeat("/:id /b\n", 101), "/x /" + strings.Repeat("😀", 499)} {
		if new(Uso).redirects(s) == nil {
			t.Fatalf("aceptada %.30s", s)
		}
	}
	var u Uso
	if e := u.redirects("# comentario\n/a /b 301\n/a/* /b/:splat 308\n/:id /a\n"); e != nil || u.Fijas != 1 || u.Dinamicas != 2 {
		t.Fatal(u, e)
	}
}

func TestPreparar(t *testing.T) {
	dir := t.TempDir()
	cfg := filepath.Join(t.TempDir(), "config.json")
	if e := os.WriteFile(cfg, []byte("{}"), 0600); e != nil {
		t.Fatal(e)
	}
	t.Setenv("CAMINOS_JSON", cfg)
	t.Setenv("WORKERS_CI_COMMIT_SHA", "main")
	sha := strings.Repeat("b", 40)
	t.Setenv("GITHUB_SHA", sha)
	if e := Ejecutar([]string{"revisar", "--dist", dir}); e != nil {
		t.Fatal(e)
	}
	p := filepath.Join(dir, "version.json")
	if _, e := os.Stat(p); !os.IsNotExist(e) {
		t.Fatal("revisar escribió version.json")
	}
	if e := Ejecutar([]string{"preparar", "--dist", dir}); e != nil {
		t.Fatal(e)
	}
	b, e := os.ReadFile(p)
	if e != nil {
		t.Fatal(e)
	}
	var v struct {
		App, Armado string
		Repos       map[string]string
	}
	if e = json.Unmarshal(b, &v); e != nil || v.App != sha || v.Armado == "" || v.Repos == nil {
		t.Fatal(v, e)
	}
	if e = os.Truncate(p, (25<<20)+1); e != nil {
		t.Fatal(e)
	}
	if _, e = Revisar(dir); e == nil {
		t.Fatal("aceptó archivo >25 MiB")
	}
}

func TestCopiaSinGit(t *testing.T) {
	dir := t.TempDir()
	cfg := filepath.Join(dir, "caminos.json")
	if e := os.WriteFile(cfg, []byte(`{"caminos":[{"repo":"prueba/copia","dir":"."}]}`), 0600); e != nil {
		t.Fatal(e)
	}
	t.Setenv("CAMINOS_JSON", cfg)
	for _, k := range []string{"CAMINOS", "CARRERAS", "CONTENT_DIR", "BASES", "ATAJOS", "CAPSULAS"} {
		t.Setenv(k, "")
	}
	t.Setenv("GITHUB_SHA", strings.Repeat("a", 40))
	if e := VersionArmado(dir); e != nil {
		t.Fatal(e)
	}
	b, e := os.ReadFile(filepath.Join(dir, "version.json"))
	if e != nil || strings.Contains(string(b), "prueba/copia") {
		t.Fatalf("versión de copia: %s, %v", b, e)
	}
	if e := Ejecutar([]string{"preparar", "--dist", dir}); e == nil || !strings.Contains(e.Error(), ".git") {
		t.Fatalf("preparar sin clon: %v", e)
	}
}
