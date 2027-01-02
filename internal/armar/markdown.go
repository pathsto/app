package armar

import (
	"bytes"
	"encoding/json"
	"fmt"
	"path/filepath"
	"slices"
	"strings"

	"github.com/pathsto/app/internal/contenido"
	"github.com/pathsto/app/internal/md"
)

type lote map[Medio]string

func formula(t string, b bool) Medio {
	modo := "linea"
	if b {
		modo = "bloque"
	}
	return Medio{Fuente: t, Modo: modo}
}
func (l lote) Formula(t string, b bool) (string, error) { return l[formula(t, b)], nil }
func (l lote) Diagrama(t string) (string, error)        { return l[Medio{Fuente: t, Modo: "diagrama"}], nil }

// Tanto las lecturas como los campos JSON (preguntas, opciones, etc.) pueden
// contener fórmulas. Resolverlos juntos antes de indexar o repartir páginas.
func (m *Medios) markdown(s contenido.Sitio) (*md.Motor, error) {
	var pedidos []Medio
	var agregar func(any)
	agregar = func(v any) {
		switch x := v.(type) {
		case []any:
			for _, a := range x {
				agregar(a)
			}
		case map[string]any:
			for _, a := range x {
				agregar(a)
			}
		case string:
			if !strings.Contains(x, "$") && !strings.Contains(x, "mermaid") {
				return
			}
			medios := md.ExtraerMedios(x)
			for _, f := range medios.Formulas {
				pedidos = append(pedidos, formula(f.Tex, f.Aparte))
			}
			for _, d := range medios.Diagramas {
				pedidos = append(pedidos, Medio{Fuente: d.Fuente, Modo: "diagrama"})
			}
		}
	}
	for _, p := range slices.Concat(s.Caminos, s.Bases, s.Cursos) {
		for nombre, d := range p.Documentos {
			for _, b := range [][]byte{d.Original, d.Ingles} {
				if !bytes.ContainsRune(b, '$') && !bytes.Contains(b, []byte("mermaid")) {
					continue
				}
				if filepath.Ext(nombre) == ".json" {
					var datos any
					if err := json.Unmarshal(b, &datos); err != nil {
						return nil, fmt.Errorf("%s: %w", nombre, err)
					}
					agregar(datos)
				} else {
					agregar(string(b))
				}
			}
		}
	}
	resultados, err := m.Render(pedidos)
	if err != nil {
		return nil, err
	}
	cache := lote{}
	for j, x := range pedidos {
		cache[x] = resultados[j]
	}
	return md.Nuevo(cache), nil
}
