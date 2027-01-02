package validar

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/pathsto/app/internal/contenido"
)

func TestClasesYCarpetaDelDesafio(t *testing.T) {
	for _, carpeta := range []string{"01-prueba", "02-prueba"} {
		t.Run(carpeta, func(t *testing.T) {
			d := contenido.Desafio{ID: "leer/desafio-01", Numero: 1, Carpeta: carpeta, Clases: []int{1, 2}, Referencias: []string{"leer/02", "leer/01"}}
			m := &contenido.Tramo{ID: "leer", Clases: []contenido.Clase{{Numero: 1}, {Numero: 2}}, Desafios: []contenido.Desafio{d}}
			var r revision
			r.plan(&contenido.Plan{Tramos: []contenido.Referencia{{ID: m.ID, Tramo: m}}})
			if (len(r.errores) == 0) != (carpeta == "01-prueba") {
				t.Fatalf("errores: %v", r.errores)
			}
			if d.Referencias[0] != "leer/02" {
				t.Fatal("se modificó el orden del original")
			}
		})
	}
}

func TestBancoLimites(t *testing.T) {
	for _, tc := range []struct {
		id     string
		minimo int
		valido bool
	}{{"vf-a-1", -1, true}, {"vf-a-1", -2, false}, {"vf-a-", 0, false}} {
		q := contenido.Pregunta{ID: tc.id, Tipo: "opcion", Opciones: []string{"V", "F", "?"}, Correcta: float64(0)}
		var r revision
		r.banco("leer", &contenido.Banco{PorCriterio: 1, Minimo: tc.minimo, Preguntas: []contenido.Pregunta{q}}, nil)
		if (len(r.errores) == 0) != tc.valido {
			t.Errorf("%+v: %v", tc, r.errores)
		}
	}
}

func TestCasosMarkdown(t *testing.T) {
	var ev contenido.Evaluacion
	if e := json.Unmarshal([]byte(`{"lista":"lista.md","casos":{"archivo":"casos.md","pares":[{"caso":"A","variante":"B"}]}}`), &ev); e != nil {
		t.Fatal(e)
	}
	revisar := func(a string, valido bool) {
		t.Helper()
		md := "## Caso A · título\n" + a + "\n## Caso B · variante\n1. Pregunta\n### Para comparar\nRespuesta"
		p := contenido.Plan{Documentos: map[string]*contenido.Documento{
			"lista.md": {Original: []byte("## Criterio\n- [ ] Prueba")},
			"casos.md": {Original: []byte(strings.ReplaceAll(md, "\n", "\r\n"))},
		}}
		var r revision
		r.evaluacion(&p, &contenido.Tramo{Evaluacion: &ev}, nil)
		if (len(r.errores) == 0) != valido {
			t.Errorf("%q: %v", a, r.errores)
		}
	}
	const inicio = "1. Pregunta\n### Para comparar\n"
	for _, valla := range []string{"```", "~~~"} {
		revisar(inicio+valla+"\n## Caso B\n---\n1. código\n"+valla, true)
		revisar(valla+"\n1. falsa\n"+valla+"\n### Para comparar\nRespuesta", false)
		revisar("1. Pregunta\n"+valla+"\n### Para comparar\nRespuesta\n"+valla, false)
	}
	for _, sep := range []string{"---", "----", "  ***  ", "___"} {
		revisar(inicio+sep+"\nTexto ajeno", false)
	}
}

func TestArchivoLocalSinEnlacesIntermedios(t *testing.T) {
	dir := t.TempDir()
	if e := os.Mkdir(filepath.Join(dir, "datos"), 0755); e != nil {
		t.Fatal(e)
	}
	if e := os.WriteFile(filepath.Join(dir, "datos", "x"), nil, 0600); e != nil {
		t.Fatal(e)
	}
	if e := os.Symlink("datos", filepath.Join(dir, "alias")); e != nil {
		t.Fatal(e)
	}
	root, e := os.OpenRoot(dir)
	if e != nil {
		t.Fatal(e)
	}
	defer root.Close()
	if !archivoLocal(root, "datos/x") || archivoLocal(root, "alias/x") {
		t.Fatal("no se distinguió el enlace intermedio")
	}
}
