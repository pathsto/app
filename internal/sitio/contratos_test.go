package sitio

import (
	"bytes"
	"context"
	"errors"
	"html/template"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/pathsto/app/internal/armar"
	"github.com/pathsto/app/internal/textos"
)

func TestDestino(t *testing.T) {
	base := t.TempDir()
	t.Chdir(base)
	for _, dir := range []string{".", base, filepath.VolumeName(base) + string(filepath.Separator)} {
		if _, e := Armar(t.Context(), dir); e == nil || !strings.Contains(e.Error(), "destino inválido") {
			t.Errorf("%s: %v", dir, e)
		}
		if _, e := armar.ConPaginas(t.Context(), base, dir, nil); e == nil || !strings.Contains(e.Error(), "destino inválido") {
			t.Errorf("ConPaginas %s: %v", dir, e)
		}
	}
	t.Setenv("CAMINOS_JSON", filepath.Join(base, "no-existe.json"))
	destino := filepath.Join(base, "padre", "dist")
	if _, e := Armar(t.Context(), destino+"/"); e == nil {
		t.Fatal("aceptó configuración ausente")
	}
	if _, e := os.Stat(destino); !os.IsNotExist(e) {
		t.Fatalf("destino creado ante fallo: %v", e)
	}
}

func TestJSONJS(t *testing.T) {
	v, e := jsonJS("\"</script>\u2028\u2029\"")
	if e != nil || v != `"\u003c/script>\u2028\u2029"` {
		t.Fatal(v, e)
	}
	if _, e := jsonJS("{"); e == nil {
		t.Fatal("aceptó JSON inválido")
	}
}

func TestAtributo(t *testing.T) {
	if got := atributo("title", `"<>&`); got != `title="&#34;&lt;&gt;&amp;"` {
		t.Fatal(got)
	}
	for _, k := range []string{"href", "src", "action"} {
		for _, v := range []string{"javascript:x", " vbScript:x", "data:text/html,x", "java\nscript:x"} {
			if got := atributo(k, v); got != "" {
				t.Errorf("%s: %s", k, got)
			}
		}
		for _, v := range []string{"../ruta", "/", "/a:b", "#x", "?a:b", "http://example.org", "HTTPS://example.org", "mailto:a@example.org"} {
			if got := atributo(k, v); string(got) != k+`="`+v+`"` {
				t.Errorf("%s: %s", k, got)
			}
		}
	}
}

func generadorPrueba(t *testing.T) *generador {
	t.Helper()
	c, e := textos.Cargar("../../site/src/textos")
	if e != nil {
		t.Fatal(e)
	}
	return &generador{lecturas: &lecturas{textos: c}}
}

func TestCrudo(t *testing.T) {
	f := fragmento{pagina: &pagina{generador: generadorPrueba(t)}}
	for _, v := range []any{nil, "<em>texto</em>"} {
		got, e := f.Crudo(v)
		if e != nil || v == nil && got != "" || v != nil && string(got) != v {
			t.Fatal(got, e)
		}
	}
	got, e := f.Crudo(map[string]any{"pagina": `es" x="y`, "idioma": "en", "nota": "<nota>", "html": "<p>texto</p>"})
	if e != nil || !strings.Contains(string(got), `lang="es&#34; x=&#34;y">&lt;nota&gt;</p><p>texto</p>`) {
		t.Fatal(got, e)
	}
}

func TestRedirigir(t *testing.T) {
	var b bytes.Buffer
	if e := redirigir.Execute(&b, "/nuevo/"); e != nil {
		t.Fatal(e)
	}
	for _, s := range []string{`rel="canonical" href="/nuevo/"`, `location.replace("/nuevo/" + location.search + location.hash)`, `content="0;url=/nuevo/"`, `<a href="/nuevo/">`} {
		if !strings.Contains(b.String(), s) {
			t.Errorf("falta %s: %s", s, b.String())
		}
	}
}

func TestGenerar(t *testing.T) {
	g := generadorPrueba(t)
	dir := t.TempDir()
	rutas := []string{"/ejemplo/"}
	fallo := errors.New("fallo de datos")
	if e := g.generar(t.Context(), dir, rutas, func(any, any) error { return fallo }); !errors.Is(e, fallo) {
		t.Fatal(e)
	}
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	if e := g.generar(ctx, dir, rutas, nil); !errors.Is(e, context.Canceled) {
		t.Fatal(e)
	}
	g.plantillas = template.New("prueba")
	e := g.generar(t.Context(), dir, rutas, func(_ any, out any) error {
		*out.(*[]any) = []any{map[string]any{"n": "ausente"}}
		return nil
	})
	if e == nil || !strings.Contains(e.Error(), "/ejemplo/") || !strings.Contains(e.Error(), "ausente") {
		t.Fatal(e)
	}
}
