package contenido

import (
	"bytes"
	"cmp"
	"crypto/sha256"
	_ "embed"
	"encoding/json"
	"fmt"
	"regexp"
	"slices"
	"strconv"
	"strings"
)

//go:generate node textos.mjs
//go:embed textos.json
var textos []byte

type campo struct {
	Nombre, Tipo, Por string
	Campos            []campo
}

var formas map[string][]campo

func init() {
	if e := json.Unmarshal(textos, &formas); e != nil {
		panic(e)
	}
}

var casilla = regexp.MustCompile(`(?m)^(\s{0,3}[-*+] \[[ xX]\] [^\n]*?)[ \t]*<!--[ \t]*c\d{2,}[ \t]*-->[ \t]*$`)
var original = regexp.MustCompile(`(?m)^original:\s*["']?([^"'\s]+)`)

func (d *Documento) estado(b []byte, dice string) {
	d.Huella = fmt.Sprintf("%x", sha256.Sum256(b))[:12]
	switch {
	case d.Ingles == nil:
		d.Estado = "falta"
	case dice == "":
		d.Estado = "sin-huella"
	case dice != d.Huella:
		d.Estado = "desactualizada"
	default:
		d.Estado = "al-dia"
	}
}

func (d *Documento) markdown() {
	md := strings.ReplaceAll(string(d.Original), "\r\n", "\n")
	dice := ""
	if partes := strings.SplitN(strings.ReplaceAll(string(d.Ingles), "\r\n", "\n"), "---", 3); len(partes) == 3 && partes[0] == "" {
		if m := original.FindStringSubmatch(partes[1]); m != nil {
			dice = m[1]
		}
	}
	d.estado([]byte(casilla.ReplaceAllString(md, "$1")), dice)
}

type objeto = map[string]any

func obj(v any) objeto { x, _ := v.(objeto); return x }
func js(v any) []byte {
	var b bytes.Buffer
	e := json.NewEncoder(&b)
	e.SetEscapeHTML(false)
	_ = e.Encode(v)
	return bytes.TrimSuffix(b.Bytes(), []byte("\n"))
}

// JSON.stringify enumera primero los índices numéricos y después las claves en orden de inserción.
func indice(k string) uint64 {
	n, e := strconv.ParseUint(k, 10, 32)
	if e != nil || n >= 1<<32-1 || strconv.FormatUint(n, 10) != k {
		return 1 << 32
	}
	return n
}

func proyectar(campos []campo, o, t objeto) []byte {
	var pares []string
	for _, f := range campos {
		k := f.Nombre
		v := o[k]
		if v == nil {
			continue
		}
		var b []byte
		switch {
		case f.Tipo == "texto":
			if _, ok := v.(string); ok {
				b = js(v)
				if x, ok := t[k].(string); ok {
					o[k] = x
				}
			}
		case f.Tipo == "lista":
			if a, ok := v.([]any); ok {
				b = js(a)
				if x, ok := t[k].([]any); ok && len(x) == len(a) && !slices.ContainsFunc(x, func(v any) bool { _, ok := v.(string); return !ok }) {
					o[k] = x
				}
			}
		case f.Por != "":
			a, _ := v.([]any)
			var claves []string
			items := map[string][]byte{}
			for _, item := range a {
				x := obj(item)
				id := fmt.Sprint(x[f.Por])
				sub := proyectar(f.Campos, x, obj(obj(t[k])[id]))
				if len(sub) > 0 {
					if items[id] == nil {
						claves = append(claves, id)
					}
					items[id] = sub
				}
			}
			slices.SortStableFunc(claves, func(a, b string) int { return cmp.Compare(indice(a), indice(b)) })
			var ps []string
			for _, id := range claves {
				ps = append(ps, string(js(id))+":"+string(items[id]))
			}
			if len(ps) > 0 {
				b = []byte("{" + strings.Join(ps, ",") + "}")
			}
		default:
			b = proyectar(f.Campos, obj(v), obj(t[k]))
		}
		if len(b) > 0 {
			pares = append(pares, string(js(k))+":"+string(b))
		}
	}
	if len(pares) == 0 {
		return nil
	}
	return []byte("{" + strings.Join(pares, ",") + "}")
}

// AplicarTraduccion actualiza sólo los textos declarados del documento.
// Los bancos de preguntas pueden tener nombres elegidos por el autor.
func AplicarTraduccion(tipo string, original, traduccion map[string]any) {
	campos, ok := formas[tipo]
	if !ok {
		campos = formas["autoevaluacion"]
	}
	proyectar(campos, original, traduccion)
}

func (d *Documento) traducir(idioma string) ([]byte, error) {
	var o, t objeto
	if e := json.Unmarshal(d.Original, &o); e != nil {
		return nil, e
	}
	if d.Ingles != nil {
		if e := json.Unmarshal(d.Ingles, &t); e != nil {
			return nil, e
		}
	}
	tipo := d.Tipo
	switch tipo {
	case "camino":
		tipo = "carrera"
	case "tramo":
		tipo = "materia"
	case "preguntasDeDesafio":
		tipo = "autoevaluacion"
	}
	if tipo == "carrera" || tipo == "base" {
		for _, m := range []objeto{o, t} {
			if x, ok := m["tramos"]; ok {
				m["materias"] = x
				delete(m, "tramos")
			}
		}
	}
	if e := revisarForma(formas[tipo], t, "en"); e != nil {
		return nil, e
	}
	dice, _ := t["original"].(string)
	if idioma != "en" {
		t = nil
	}
	b := proyectar(formas[tipo], o, t)
	if b == nil {
		b = []byte("{}")
	}
	d.estado(b, dice)
	if idioma == "en" && t != nil {
		return json.Marshal(o)
	}
	return d.Original, nil
}

// Validar sólo los campos traducibles. Las claves retiradas se ignoran igual
// que en el lector, pero una traducción no puede cambiar el tipo del texto.
func revisarForma(campos []campo, t objeto, ruta string) error {
	for _, f := range campos {
		v, ok := t[f.Nombre]
		if !ok {
			continue
		}
		nombre := ruta + "." + f.Nombre
		switch f.Tipo {
		case "texto":
			if _, ok := v.(string); !ok {
				return fmt.Errorf("%s: se esperaba un texto", nombre)
			}
		case "lista":
			xs, ok := v.([]any)
			if !ok || slices.ContainsFunc(xs, func(x any) bool { _, ok := x.(string); return !ok }) {
				return fmt.Errorf("%s: se esperaba una lista de textos", nombre)
			}
		default:
			if obj(v) == nil {
				return fmt.Errorf("%s: se esperaba un objeto", nombre)
			}
			if f.Por == "" {
				if e := revisarForma(f.Campos, obj(v), nombre); e != nil {
					return e
				}
				continue
			}
			for id, x := range obj(v) {
				if obj(x) == nil {
					return fmt.Errorf("%s.%s: se esperaba un objeto", nombre, id)
				}
				if e := revisarForma(f.Campos, obj(x), nombre+"."+id); e != nil {
					return e
				}
			}
		}
	}
	return nil
}

// Markdown devuelve el cuerpo y el idioma efectivo; el original cubre las traducciones faltantes.
func (d *Documento) Markdown(idioma string) (string, string) {
	if idioma != "en" || d.Ingles == nil {
		return string(d.Original), "es"
	}
	s := strings.ReplaceAll(string(d.Ingles), "\r\n", "\n")
	if strings.HasPrefix(s, "---\n") {
		if _, resto, ok := strings.Cut(s[4:], "\n---"); ok {
			return strings.TrimPrefix(resto, "\n"), "en"
		}
	}
	return s, "en"
}
