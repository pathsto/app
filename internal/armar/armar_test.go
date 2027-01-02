package armar

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"
)

func TestMedios(t *testing.T) {
	fin := errors.New("interrumpir el armado")
	e := ConMedios(t.Context(), raiz, func(m *Medios) error {
		x := Medio{"x^2", "linea"}
		lote := []Medio{x, {"x^2", "bloque"}, x, {"graph TD\n A --> B", "diagrama"}}
		salida, e := m.Render(lote)
		if e != nil {
			return e
		}
		if len(m.cache) != 3 || salida[0] != salida[2] || salida[0] == salida[1] || !strings.Contains(salida[0], "<math") || !strings.Contains(salida[3], "<svg") {
			t.Error("lote incorrecto")
		}
		if _, e := m.Render(lote); e != nil || len(m.cache) != 3 {
			t.Error("caché incorrecta")
		}
		if _, e := m.Render([]Medio{{"no es mermaid", "diagrama"}}); e == nil {
			t.Error("se aceptó un diagrama inválido")
		}
		if _, e := m.Render([]Medio{{"y", "linea"}}); e != nil {
			return e
		}
		return fin
	})
	if !errors.Is(e, fin) {
		t.Fatal(e)
	}
}

func TestSVG(t *testing.T) {
	base := t.TempDir()
	dir := filepath.Join(base, "tramos", "uno", "clases", "01")
	if e := os.MkdirAll(dir, 0755); e != nil {
		t.Fatal(e)
	}
	if e := os.WriteFile(filepath.Join(dir, "x.svg"), []byte("<svg><script/></svg>"), 0644); e != nil {
		t.Fatal(e)
	}
	e := ConMedios(t.Context(), raiz, func(m *Medios) error {
		_, e := m.Recursos([]string{base}, t.TempDir())
		return e
	})
	if e == nil || !strings.Contains(e.Error(), "elemento script") {
		t.Fatalf("SVG sin revisar: %v", e)
	}
}

func TestDescargas(t *testing.T) {
	dir, base := t.TempDir(), t.TempDir()
	if e := os.WriteFile(filepath.Join(base, "x"), []byte("x"), 0644); e != nil {
		t.Fatal(e)
	}
	for _, par := range [][2]string{{"archivo", "x"}, {"sub", base}} {
		if e := os.Symlink(par[1], filepath.Join(base, par[0])); e != nil {
			t.Fatal(e)
		}
	}
	for _, p := range []string{"archivo", "sub/x", "../x", ".", "x/.", "x/sub", `sub\x`} {
		if e := copiar(dir, "x", base, p); e == nil {
			t.Fatal(p)
		}
	}
	if e := copiar(dir, "x", base, "x"); e != nil {
		t.Fatal(e)
	}
	if e := escribir(dir, "x", nil); !errors.Is(e, os.ErrExist) {
		t.Fatal("no detectó colisión")
	}
	if e := escribir(dir, "../otro", nil); e == nil {
		t.Fatal("ruta fuera de salida")
	}
}

func TestTrozosCompartidos(t *testing.T) {
	t.Setenv("SITE_URL", "")
	dir := t.TempDir()
	var a Activos
	l := Lengua{Indice: Indice{Idioma: "es"}}
	l.Trozos = append(l.Trozos, []byte(`{"clases":[]}`))
	otro := l
	otro.Idioma = "en"
	otro.Prefijo = "en"
	if e := a.materializar(raiz, dir, Catalogos{Planes: []byte("{}"), Lenguas: []Lengua{l, otro}}, nil); e != nil {
		t.Fatal(e)
	}
	archivos, e := os.ReadDir(filepath.Join(dir, "medios/avance"))
	if e != nil || len(archivos) != 1 || a.Avance["es"][0] != a.Avance["en"][0] {
		t.Fatal(archivos, e)
	}
	if _, e := os.Stat(filepath.Join(dir, "sitemap.xml")); !os.IsNotExist(e) {
		t.Fatal("sitemap sin SITE_URL")
	}
}

func TestPortadaSinBarra(t *testing.T) {
	b, e := sitemap("https://pathsto.org", []string{"", "en/"}, nil)
	if e != nil {
		t.Fatal(e)
	}
	urls := enlaces(t, b)
	if !urls["https://pathsto.org/"] || !urls["https://pathsto.org/en/"] {
		t.Fatal(urls)
	}
}

func TestDesafioConEnlaces(t *testing.T) {
	t.Setenv("SITE_URL", "")
	repo := t.TempDir()
	base := filepath.Join(t.TempDir(), "repo")
	if e := os.Symlink(repo, base); e != nil {
		t.Fatal(e)
	}
	const rel = "tramos/uno/desafios/01/datos.csv"
	archivo := filepath.Join(repo, rel)
	if e := os.MkdirAll(filepath.Dir(archivo), 0755); e != nil {
		t.Fatal(e)
	}
	if e := os.WriteFile(archivo, []byte("ok"), 0644); e != nil {
		t.Fatal(e)
	}
	c := Catalogos{Planes: []byte("{}"), Desafios: []Desafio{{Href: "/medios/desafios/datos.csv", Dir: base, Ruta: rel}}}
	var a Activos
	if e := a.materializar(raiz, t.TempDir(), c, nil); e != nil {
		t.Fatal(e)
	}
	for _, p := range []string{"tramos", "tramos/uno", "tramos/uno/desafios", "tramos/uno/desafios/01", rel} {
		original := filepath.Join(repo, p)
		if e := os.Rename(original, original+".real"); e != nil {
			t.Fatal(e)
		}
		if e := os.Symlink(original+".real", original); e != nil {
			t.Fatal(e)
		}
		if e := a.materializar(raiz, t.TempDir(), c, nil); e == nil || !strings.Contains(e.Error(), "archivo no permitido") {
			t.Fatalf("%s: %v", p, e)
		}
		if e := os.Remove(original); e != nil {
			t.Fatal(e)
		}
		if e := os.Rename(original+".real", original); e != nil {
			t.Fatal(e)
		}
	}
}

func TestCierreConSalidaLlena(t *testing.T) {
	dir := t.TempDir()
	for _, p := range []string{"tools", "site"} {
		if e := os.Mkdir(filepath.Join(dir, p), 0755); e != nil {
			t.Fatal(e)
		}
	}
	// El primer byte invalida el protocolo y queda más de un pipe sin leer.
	if e := os.WriteFile(filepath.Join(dir, "tools/medios-lote.mjs"), []byte(`process.stdout.write("x".repeat(1024*1024));`), 0644); e != nil {
		t.Fatal(e)
	}
	ctx, cancelar := context.WithTimeout(t.Context(), 5*time.Second)
	defer cancelar()
	e := ConMedios(ctx, dir, func(m *Medios) error { return m.pedir("prueba", nil, nil) })
	if e == nil || ctx.Err() != nil {
		t.Fatalf("cierre: %v, contexto: %v", e, ctx.Err())
	}
}

func TestPublicar(t *testing.T) {
	base := t.TempDir()
	nuevo, viejo := filepath.Join(base, "nuevo"), filepath.Join(base, "viejo")
	if e := escribir(viejo, "ajeno", []byte("original")); e != nil {
		t.Fatal(e)
	}
	if e := escribir(nuevo, "index.html", []byte("nuevo")); e != nil {
		t.Fatal(e)
	}
	if e := publicar(nuevo, viejo); e == nil {
		t.Fatal("reemplazó un directorio ajeno")
	}
	if string(leer(t, viejo, "ajeno")) != "original" {
		t.Fatal("se perdió el original")
	}
	if runtime.GOOS != "darwin" && runtime.GOOS != "linux" {
		return
	}
	for _, p := range []string{"version.json", "index.html", "medios/planes.json", "_headers"} {
		if e := escribir(viejo, p, []byte("anterior")); e != nil {
			t.Fatal(e)
		}
	}
	if e := publicar(nuevo, viejo); e != nil {
		t.Fatal(e)
	}
	if string(leer(t, viejo, "index.html")) != "nuevo" || string(leer(t, nuevo, "index.html")) != "anterior" {
		t.Fatal("no se intercambiaron los árboles")
	}
}
