package validar

import (
	"strings"
	"testing"

	"github.com/pathsto/app/internal/contenido"
)

func TestEjemplo(t *testing.T) {
	t.Chdir("../..")
	c := contenido.Config{Caminos: []contenido.Repo{{Dir: "tools/ejemplo"}}, Bases: []contenido.Repo{{Dir: "tools/ejemplo-base"}}, Capsulas: []contenido.Repo{{Dir: "tools/ejemplo-capsulas"}}, Atajos: []contenido.Repo{{Dir: "tools/fixtures/atajo-lecciones"}, {Dir: "tools/fixtures/atajo"}}}
	s, e := c.Cargar("es")
	if e != nil {
		t.Fatal(e)
	}
	if e = Revisar(s); e != nil {
		t.Fatal(e)
	}
	p := s.Caminos[0]
	p.Tramos[0].Requiere = []string{p.Tramos[0].ID}
	p.Documentos["camino.json"].Original = []byte("{}")
	for _, x := range p.Tramos {
		if x.Desde == "" && x.Tramo != nil && len(x.Tramo.Clases) > 0 {
			x.Tramo.Clases[0].Pasos = nil
			x.Tramo.Recursos = nil
		}
	}
	e = Revisar(s)
	if e == nil {
		t.Fatal("aceptó contenido inválido")
	}
	for _, msg := range []string{"camino.json", "ciclo", "falta un paso", "referencia"} {
		if !strings.Contains(e.Error(), msg) {
			t.Errorf("falta %s en %v", msg, e)
		}
	}
}
