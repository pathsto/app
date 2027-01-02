// Package modelo reúne el contenido localizado que comparten las páginas y los catálogos.
package modelo

import (
	"bytes"
	"encoding/json"
	"fmt"
	"strconv"
	"strings"

	"github.com/pathsto/app/internal/contenido"
	"github.com/pathsto/app/internal/md"
	"github.com/pathsto/app/internal/textos"
)

// M conserva los campos opcionales de los documentos editoriales.
type M = map[string]any

// Datos se prepara una sola vez y es de solo lectura durante el armado.
type Datos struct {
	Config    contenido.Config
	Idiomas   []string
	PorIdioma map[string]*Idioma
	Dirs      []string
	Ampliadas M
}
type Idioma struct {
	Historicos                 M
	Motor                      *md.Motor
	Codigo, Prefijo            string
	T                          *textos.T
	Carreras, Materias, Cursos []M
	Registros                  []M
	Avance                     []json.RawMessage
}

func S(v any) string {
	if v == nil {
		return ""
	}
	if x, ok := v.(string); ok {
		return x
	}
	return fmt.Sprint(v)
}
func N(v any) int {
	switch x := v.(type) {
	case int:
		return x
	case float64:
		return int(x)
	case string:
		n, _ := strconv.Atoi(x)
		return n
	}
	return 0
}
func Si(v any) bool {
	switch x := v.(type) {
	case nil:
		return false
	case bool:
		return x
	case int:
		return x != 0
	case float64:
		return x != 0
	case string:
		return x != ""
	case M:
		return x != nil
	}
	return true
}
func Obj(v any) M { x, _ := v.(M); return x }

func Lista(v any) []M {
	if ms, ok := v.([]M); ok {
		return ms
	}
	xs, ok := v.([]any)
	if !ok {
		return nil
	}
	out := make([]M, len(xs))
	for j, x := range xs {
		out[j] = Obj(x)
	}
	return out
}
func Cadenas(v any) []string {
	if ss, ok := v.([]string); ok {
		return ss
	}
	xs, ok := v.([]any)
	if !ok {
		return nil
	}
	out := make([]string, len(xs))
	for j, x := range xs {
		out[j] = S(x)
	}
	return out
}
func Dos(v any) string { return fmt.Sprintf("%02d", N(v)) }
func URL(i *Idioma, partes ...string) string {
	if len(partes) == 0 {
		return i.Prefijo + "/"
	}
	return i.Prefijo + "/" + strings.Join(partes, "/") + "/"
}

// JSON serializa datos, no HTML. El escape para script se aplica en la plantilla.
func JSON(v any) string {
	var b bytes.Buffer
	enc := json.NewEncoder(&b)
	enc.SetEscapeHTML(false)
	if err := enc.Encode(v); err != nil {
		panic(err)
	}
	return strings.TrimSuffix(b.String(), "\n")
}
func SinFormato(s string) string { return md.SinFormato(s) }
