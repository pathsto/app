package textos

import (
	"errors"
	"fmt"
	"math"
	"regexp"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"
)

// Arbol es un diccionario jerárquico cargado desde JSON.
type Arbol = map[string]any

// Vars contiene las variables de interpolación {clave}.
type Vars = map[string]any

// Plural representa las formas de plural de una clave (one, other, many, etc.).
type Plural = map[string]string

var (
	// ErrFaltaTexto indica que la clave no existe ni en el idioma ni en el respaldo.
	ErrFaltaTexto = errors.New("falta el texto")
	// ErrEsLista indica que se pidió como texto una clave cuyo valor es una lista.
	ErrEsLista = errors.New("es una lista")
	// ErrFaltaLista indica que se pidió como lista una clave que no es una lista.
	ErrFaltaLista = errors.New("falta la lista")
)

var formasPlural = map[string]bool{
	"zero":  true,
	"one":   true,
	"two":   true,
	"few":   true,
	"many":  true,
	"other": true,
}

type entrada struct {
	texto  string
	esList bool
	lista  []string
	esPlur bool
	plural Plural
	orden  []string // orden de claves para respaldo en plurales
}

// T traduce claves del sitio en un idioma con interpolación, plurales y términos.
type T struct {
	lecciones bool
	Idioma    string
	terminos  map[string]string
	propio    map[string]entrada
	otro      map[string]entrada
}

func esObjetoPlural(m map[string]any) bool {
	if len(m) == 0 {
		return false
	}
	for k, v := range m {
		if !formasPlural[k] {
			return false
		}
		if _, ok := v.(string); !ok {
			return false
		}
	}
	return true
}

func extraerTerminos(dic Arbol) map[string]string {
	if dic == nil {
		return nil
	}
	raw, ok := dic["terminos"]
	if !ok {
		return nil
	}
	m, ok := raw.(map[string]any)
	if !ok {
		return nil
	}
	out := make(map[string]string, len(m))
	for k, v := range m {
		if s, ok := v.(string); ok {
			out[k] = s
		}
	}
	return out
}

func aplanar(arbol Arbol, prefijo string, salida map[string]entrada, omitirTerminos bool) {
	for k, v := range arbol {
		if omitirTerminos && prefijo == "" && k == "terminos" {
			continue
		}
		clave := prefijo + k
		switch x := v.(type) {
		case string:
			salida[clave] = entrada{texto: x}
		case []any:
			lista := make([]string, 0, len(x))
			for _, item := range x {
				if s, ok := item.(string); ok {
					lista = append(lista, s)
				}
			}
			salida[clave] = entrada{esList: true, lista: lista}
		case []string:
			cp := make([]string, len(x))
			copy(cp, x)
			salida[clave] = entrada{esList: true, lista: cp}
		case map[string]string:
			if len(x) > 0 {
				pl := true
				for pk := range x {
					if !formasPlural[pk] {
						pl = false
						break
					}
				}
				if pl {
					cp := make(Plural, len(x))
					orden := make([]string, 0, len(x))
					for pk, pv := range x {
						cp[pk] = pv
						orden = append(orden, pk)
					}
					salida[clave] = entrada{esPlur: true, plural: cp, orden: orden}
				} else {
					sub := make(Arbol, len(x))
					for sk, sv := range x {
						sub[sk] = sv
					}
					aplanar(sub, clave+".", salida, false)
				}
			}
		case map[string]any:
			if esObjetoPlural(x) {
				pl := make(Plural, len(x))
				orden := make([]string, 0, len(x))
				for pk, pv := range x {
					pl[pk] = pv.(string)
					orden = append(orden, pk)
				}
				salida[clave] = entrada{esPlur: true, plural: pl, orden: orden}
			} else {
				aplanar(x, clave+".", salida, false)
			}
		}
	}
}

// CrearTraductor arma un traductor para idioma con diccionario principal y respaldo opcional.
func CrearTraductor(idioma string, dic, respaldo Arbol) *T {
	terminos := make(map[string]string)
	for k, v := range extraerTerminos(respaldo) {
		terminos[k] = v
	}
	for k, v := range extraerTerminos(dic) {
		terminos[k] = v
	}
	propio := make(map[string]entrada)
	otro := make(map[string]entrada)
	if dic != nil {
		aplanar(dic, "", propio, true)
	}
	if respaldo != nil {
		aplanar(respaldo, "", otro, true)
	}
	return &T{
		Idioma:   idioma,
		terminos: terminos,
		propio:   propio,
		otro:     otro,
	}
}

var reTermino = regexp.MustCompile(`\{\{(\w+)\}\}`)

func primeraMinuscula(s string) string {
	r, size := utf8.DecodeRuneInString(s)
	if r == utf8.RuneError && size == 0 {
		return s
	}
	return string(unicode.ToLower(r)) + s[size:]
}

func primeraMayuscula(s string) string {
	r, size := utf8.DecodeRuneInString(s)
	if r == utf8.RuneError && size == 0 {
		return s
	}
	return string(unicode.ToUpper(r)) + s[size:]
}

func empiezaConMayuscula(s string) bool {
	r, size := utf8.DecodeRuneInString(s)
	if size == 0 {
		return false
	}
	return unicode.ToUpper(r) == r && r != unicode.ToLower(r)
}

// ConTerminos reemplaza {{termino}} por su palabra en terminos; {{Termino}} con mayúscula inicial.
func ConTerminos(texto string, terminos map[string]string) string {
	if !strings.Contains(texto, "{{") {
		return texto
	}
	return reTermino.ReplaceAllStringFunc(texto, func(todo string) string {
		k := todo[2 : len(todo)-2]
		palabra, ok := terminos[k]
		if !ok {
			palabra, ok = terminos[primeraMinuscula(k)]
		}
		if !ok {
			return todo
		}
		if empiezaConMayuscula(k) {
			return primeraMayuscula(palabra)
		}
		return palabra
	})
}

var reVar = regexp.MustCompile(`\{(\w+)\}([»”]\.)?`)

var opcionesCitadas = map[string]bool{
	"opcion":   true,
	"correcta": true,
	"despues":  true,
}

var reCierreOpcion = regexp.MustCompile(`(?:[»”’"']|</\w+>|&(?:quot|raquo|rdquo|rsquo|#39);)$`)

func terminaOpcion(idioma, valor string) bool {
	s := strings.TrimRightFunc(valor, unicode.IsSpace)
	for {
		loc := reCierreOpcion.FindStringIndex(s)
		if loc == nil {
			break
		}
		s = s[:loc[0]]
	}
	if s == "" {
		return false
	}
	if idioma == "en" {
		r, _ := utf8.DecodeLastRuneInString(s)
		return r == '.' || r == '…' || r == '?' || r == '!'
	}
	// Español (y respaldo): solo punto simple, no puntos suspensivos ("...").
	return strings.HasSuffix(s, ".") && !strings.HasSuffix(s, "...")
}

func aNumero(v any) float64 {
	switch x := v.(type) {
	case nil:
		return 0
	case int:
		return float64(x)
	case int8:
		return float64(x)
	case int16:
		return float64(x)
	case int32:
		return float64(x)
	case int64:
		return float64(x)
	case uint:
		return float64(x)
	case uint64:
		return float64(x)
	case float32:
		return float64(x)
	case float64:
		return x
	case string:
		if f, err := strconv.ParseFloat(strings.TrimSpace(x), 64); err == nil {
			return f
		}
		return math.NaN()
	default:
		return math.NaN()
	}
}

func aCadena(v any) string {
	switch x := v.(type) {
	case string:
		return x
	case int:
		return strconv.Itoa(x)
	case int64:
		return strconv.FormatInt(x, 10)
	case float64:
		return strconv.FormatFloat(x, 'f', -1, 64)
	case float32:
		return strconv.FormatFloat(float64(x), 'f', -1, 32)
	default:
		return fmt.Sprint(x)
	}
}

// seleccionarPlural replica Intl.PluralRules(idioma).select(n) para es, en y respaldos comunes.
func seleccionarPlural(idioma string, n float64) string {
	if math.IsNaN(n) || math.IsInf(n, 0) {
		return "other"
	}
	abs := math.Abs(n)
	base := strings.ToLower(idioma)
	if i := strings.IndexAny(base, "-_"); i >= 0 {
		base = base[:i]
	}
	switch base {
	case "pt", "fr":
		if abs >= 0 && abs < 2 && math.Trunc(abs) == abs {
			return "one"
		}
		if abs > 0 && math.Trunc(abs) == abs && math.Mod(abs, 1000000) == 0 {
			return "many"
		}
		return "other"
	case "es":
		if abs == 1 {
			return "one"
		}
		if abs > 0 && math.Trunc(abs) == abs && math.Mod(abs, 1000000) == 0 {
			return "many"
		}
		return "other"
	default:
		if abs == 1 {
			return "one"
		}
		return "other"
	}
}

func (t *T) buscar(clave string) (entrada, error) {
	if e, ok := t.propio[clave]; ok {
		return e, nil
	}
	if e, ok := t.otro[clave]; ok {
		return e, nil
	}
	return entrada{}, fmt.Errorf("%w %s", ErrFaltaTexto, clave)
}

// Hay informa si existe la clave en el diccionario del idioma o en el respaldo.
func (t *T) Hay(clave string) bool {
	if _, ok := t.propio[clave]; ok {
		return true
	}
	_, ok := t.otro[clave]
	return ok
}

// Texto resuelve una clave con interpolación y plurales, devolviendo error si falta o es una lista.
func (t *T) Texto(clave string, vars ...Vars) (string, error) {
	if t.lecciones && t.Hay("lecciones."+clave) {
		clave = "lecciones." + clave
	}
	e, err := t.buscar(clave)
	if err != nil {
		return "", err
	}
	if e.esList {
		return "", fmt.Errorf("%s %w", clave, ErrEsLista)
	}
	var v Vars
	if len(vars) > 0 {
		v = vars[0]
	}
	texto := e.texto
	if e.esPlur {
		n := 0.0
		if v != nil {
			if raw, ok := v["n"]; ok {
				n = aNumero(raw)
			}
		}
		forma := seleccionarPlural(t.Idioma, n)
		if s, ok := e.plural[forma]; ok {
			texto = s
		} else if s, ok := e.plural["other"]; ok {
			texto = s
		} else if len(e.orden) > 0 {
			texto = e.plural[e.orden[0]]
		}
	}
	expandido := ConTerminos(texto, t.terminos)
	if !strings.Contains(expandido, "{") || len(v) == 0 {
		return expandido, nil
	}
	return reVar.ReplaceAllStringFunc(expandido, func(todo string) string {
		m := reVar.FindStringSubmatch(todo)
		k := m[1]
		cierre := m[2]
		raw, ok := v[k]
		if !ok {
			return todo
		}
		valor := aCadena(raw)
		if cierre != "" && opcionesCitadas[k] && terminaOpcion(t.Idioma, valor) {
			r, _ := utf8.DecodeRuneInString(cierre)
			return valor + string(r)
		}
		return valor + cierre
	}), nil
}

// T resuelve una clave y hace panic si falta o si es una lista (paridad con traductor.ts).
func (t *T) T(clave string, vars ...Vars) string {
	s, err := t.Texto(clave, vars...)
	if err != nil {
		panic(err)
	}
	return s
}

// Lista devuelve una lista de textos con términos expandidos, o error si falta o no es lista.
func (t *T) Lista(clave string) ([]string, error) {
	e, err := t.buscar(clave)
	if err != nil {
		return nil, err
	}
	if !e.esList {
		return nil, fmt.Errorf("%w %s", ErrFaltaLista, clave)
	}
	out := make([]string, len(e.lista))
	for i, s := range e.lista {
		out[i] = ConTerminos(s, t.terminos)
	}
	return out, nil
}

// MustLista devuelve una lista de textos y hace panic si falta o no es lista.
func (t *T) MustLista(clave string) []string {
	l, err := t.Lista(clave)
	if err != nil {
		panic(err)
	}
	return l
}

// Formas devuelve las formas de plural de una clave, con términos expandidos y sin reemplazar variables.
func (t *T) Formas(clave string) (Plural, error) {
	e, err := t.buscar(clave)
	if err != nil {
		return nil, err
	}
	if e.esList {
		return nil, fmt.Errorf("%s %w", clave, ErrEsLista)
	}
	if e.esPlur {
		out := make(Plural, len(e.plural))
		for k, s := range e.plural {
			out[k] = ConTerminos(s, t.terminos)
		}
		return out, nil
	}
	return Plural{"other": ConTerminos(e.texto, t.terminos)}, nil
}

// EnLista formatea una lista con conjunción según idioma (paridad con Intl.ListFormat).
func EnLista(idioma string, items []string) string {
	switch len(items) {
	case 0:
		return ""
	case 1:
		return items[0]
	}
	base := idioma
	if i := strings.IndexAny(base, "-_"); i >= 0 {
		base = base[:i]
	}
	if strings.EqualFold(base, "en") {
		if len(items) == 2 {
			return items[0] + " and " + items[1]
		}
		return strings.Join(items[:len(items)-1], ", ") + ", and " + items[len(items)-1]
	}
	if strings.EqualFold(base, "pt") {
		if len(items) == 2 {
			return items[0] + " e " + items[1]
		}
		return strings.Join(items[:len(items)-1], ", ") + " e " + items[len(items)-1]
	}
	// Español (y respaldo): "y" pasa a "e" antes de "i" o "hi" (salvo "hia"/"hie"), como ICU Intl.ListFormat("es").
	ultimo := items[len(items)-1]
	conj := " y "
	if usaEEnEspanol(ultimo) {
		conj = " e "
	}
	if len(items) == 2 {
		return items[0] + conj + ultimo
	}
	return strings.Join(items[:len(items)-1], ", ") + conj + ultimo
}

func usaEEnEspanol(s string) bool {
	if len(s) == 0 {
		return false
	}
	c0 := s[0]
	if c0 == 'i' || c0 == 'I' {
		return true
	}
	if (c0 == 'h' || c0 == 'H') && len(s) >= 2 && (s[1] == 'i' || s[1] == 'I') {
		if len(s) == 2 {
			return true
		}
		c2 := s[2]
		return c2 != 'a' && c2 != 'A' && c2 != 'e' && c2 != 'E'
	}
	return false
}

// ConLecciones prioriza el vocabulario del atajo sin modificar el traductor común.
func (t T) ConLecciones() *T { t.lecciones = true; return &t }
