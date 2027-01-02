package modelo

import (
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/pathsto/app/internal/contenido"
	"github.com/pathsto/app/internal/md"
	"github.com/pathsto/app/internal/textos"
)

func TestAvancePartir(t *testing.T) {
	p := avancePartidor{peso: 2}
	p.agregar("planes", []any{"vacío"})
	p.agregar("planes", []any{"otro", M{"titulo": "<a>&", "id": "m"}})
	p.agregar("repasos", M{"titulo": strings.Repeat("á", 16365)})
	p.cerrar()
	if len(p.trozos) != 2 || string(p.trozos[0]) != `{"planes":[["vacío"],["otro",{"id":"m","titulo":"<a>&"}]]}` || !json.Valid(p.trozos[1]) {
		t.Fatal("partición o serialización incorrecta")
	}
}

func TestAvanceReferencias(t *testing.T) {
	dir := os.Getenv("AVANCE_REFERENCIA")
	if dir == "" {
		t.Skip("falta el directorio de referencias de Mi avance")
	}
	t.Chdir("../..")
	config, err := contenido.Configuracion()
	if err != nil {
		t.Fatal(err)
	}
	for _, tipo := range []string{"ejemplo", "real"} {
		t.Run(tipo, func(t *testing.T) {
			c := config
			if tipo == "ejemplo" {
				t.Setenv("CAMINOS", "tools/ejemplo")
				t.Setenv("BASES", "tools/ejemplo-base")
				t.Setenv("CAPSULAS", "tools/ejemplo-capsulas")
				t.Setenv("ATAJOS", "tools/fixtures/atajo,tools/fixtures/atajo-lecciones")
				c = c.Entorno()
			}
			d := new(Datos)
			CargarCaminos(d, c)
			for _, i := range d.PorIdioma {
				i.Motor = md.Nuevo(nil)
				i.T = textos.Traductor(i.Codigo)
			}
			carpeta := filepath.Join(dir, "antes-"+tipo, "medios", "avance")
			nombres := map[string]bool{}
			for _, codigo := range d.Idiomas {
				i := d.PorIdioma[codigo]
				trozos := Trozos(d, i)
				urls := []string{}
				for j, trozo := range trozos {
					nombre := fmt.Sprintf("%x", sha256.Sum256(trozo))[:16] + ".json"
					nombres[nombre] = true
					urls = append(urls, "/medios/avance/"+nombre)
					ref, e := os.ReadFile(filepath.Join(carpeta, nombre))
					if e != nil || string(ref) != string(trozo) {
						t.Errorf("%s trozo %d: %s no coincide", codigo, j, nombre)
					}
				}
				pagina, e := os.ReadFile(filepath.Join(dir, "antes-"+tipo, i.Prefijo, "mi-avance", "index.html"))
				if e != nil || !strings.Contains(string(pagina), JSON(urls)) {
					t.Errorf("%s: el orden de los trozos no coincide con la página", codigo)
				}
			}
			refs, err := filepath.Glob(filepath.Join(carpeta, "*.json"))
			if err != nil || len(nombres) != len(refs) {
				t.Fatalf("hay %d trozos, se esperaban %d", len(nombres), len(refs))
			}
			t.Logf("%d trozos", len(nombres))
		})
	}
}

func TestAvancePlanYTerminados(t *testing.T) {
	t.Chdir("../..")
	c := M{"id": "camino", "materias": []M{
		{"id": "otro", "paso": 2, "requiere": []string{"otro", "ausente", "comun"}},
		{"id": "comun", "paso": 1},
	}}
	m := M{"id": "comun", "carrera": "camino", "ambito": "base", "clases": []M{
		{"numero": 1, "carpeta": "01", "nivel": "profundizar", "detalle": M{"pasos": []M{{}}}},
		{"numero": 2},
	}, "evaluacion": M{"verdadero_falso": M{}}}
	i := &Idioma{Materias: []M{m}, Carreras: []M{c}}
	plan := PlanConAvance(i, c)
	if plan[0]["id"] != "comun" || JSON(plan[1]["requiere"]) != `["comun"]` || plan[1]["href"] != "/camino/correlatividades/#materia-otro" {
		t.Fatal(plan)
	}
	if len(TerminadosDe(i, m, false)) != 0 {
		t.Fatal("se incluyó una evaluación del tramo entero")
	}
	tramos := TerminadosDe(i, m, true)
	if len(tramos) != 1 || JSON(tramos[0]["profundizar"]) != "[1]" || JSON(tramos[0]["clases"]) != `[{"id":"comun/01","numero":1,"pasos":1}]` {
		t.Fatal(tramos)
	}
}
