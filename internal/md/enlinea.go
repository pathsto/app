package md

import (
	"strings"
	"unicode"
	"unicode/utf8"
)

// SinFormato devuelve el texto leído en EnLinea sin formato HTML (paridad con site/src/lib/en-linea.ts:sinFormato).
func SinFormato(src string) string {
	return parseEnLinea(normalizarSaltos(src), nil, true)
}

func renderEnLinea(src string, medios RenderizadorMedios) string {
	return parseEnLinea(normalizarSaltos(src), medios, false)
}

// esAnteriorBloqueoEm replica /[\p{L}\p{N}*]/u de en-linea.ts.
func esAnteriorBloqueoEm(s string, pos int) bool {
	if pos <= 0 {
		return false
	}
	r, _ := utf8.DecodeLastRuneInString(s[:pos])
	return r == '*' || unicode.IsLetter(r) || unicode.IsNumber(r)
}

func esPuntuacionUnicode(r rune) bool {
	return unicode.IsPunct(r) || unicode.IsSymbol(r)
}

type nodoEnLinea struct {
	html     string // contenido ya renderizado (o literal si es delimitador *)
	esDelim  bool
	cant     int
	origCant int
	abre     bool
	cierra   bool
	tag      string // "em" o "strong" para nodos envueltos
	hijos    []*nodoEnLinea
}

// parseEnLinea implementa el tokenizador inline cerrado de site/src/lib/en-linea.ts:
// - sin HTML, sin enlaces ni URLs automáticas;
// - barras y entidades quedan literales (salvo \$ -> $);
// - ~~tachado~~ solo con doble ~;
// - *cursiva* y **negrita** (incluyendo énfasis anidado) solo con * y sin letra/número/* inmediatamente antes;
// - código en línea con backticks y fórmulas $...$ / $$...$$;
// - [texto](url) y ![alt](url) muestran solo su texto/alt interno.
func parseEnLinea(s string, medios RenderizadorMedios, plano bool) string {
	var nodos []*nodoEnLinea
	agregarTexto := func(t string) {
		if !plano {
			t = escaparHTMLComillas(t)
		}
		if len(nodos) > 0 && !nodos[len(nodos)-1].esDelim && nodos[len(nodos)-1].tag == "" {
			nodos[len(nodos)-1].html += t
			return
		}
		nodos = append(nodos, &nodoEnLinea{html: t})
	}
	agregarHTML := func(h string) {
		nodos = append(nodos, &nodoEnLinea{html: h})
	}

	i := 0
	for i < len(s) {
		// 1. Escape con barra invertida (ASCII punctuation).
		if s[i] == '\\' && i+1 < len(s) && esPuntuacionASCII(s[i+1]) {
			if s[i+1] == '$' {
				agregarTexto("$")
			} else {
				agregarTexto(s[i : i+2])
			}
			i += 2
			continue
		}

		// 2. Código en línea (`...`).
		if s[i] == '`' {
			if contenido, fin, ok := escanearCodigoEnLinea(s, i); ok {
				if plano {
					agregarHTML(contenido)
				} else {
					agregarHTML("<code>" + escaparHTMLTodo(contenido) + "</code>")
				}
				i = fin
				continue
			}
			j := i
			for j < len(s) && s[j] == '`' {
				j++
			}
			agregarTexto(s[i:j])
			i = j
			continue
		}

		// 3. Fórmulas en línea ($...$ o $$...$$).
		if s[i] == '$' {
			if tex, aparte, largo, ok := escanearFormulaEnLinea(s[i:]); ok {
				if plano {
					agregarHTML(s[i : i+largo])
				} else if medios != nil {
					if out, err := medios.Formula(tex, aparte); err == nil {
						agregarHTML(out)
					} else {
						agregarTexto(s[i : i+largo])
					}
				} else {
					agregarTexto(s[i : i+largo])
				}
				i += largo
				continue
			}
			agregarTexto("$")
			i++
			continue
		}

		// 4. Salto de línea forzado (dos o más espacios seguidos de \n).
		if s[i] == ' ' {
			j := i
			for j < len(s) && s[j] == ' ' {
				j++
			}
			if j-i >= 2 && j < len(s) && s[j] == '\n' {
				if plano {
					agregarHTML("\n")
				} else {
					agregarHTML("<br>")
				}
				i = j + 1
				continue
			}
		}

		// 5. Enlace [texto](dest) o imagen ![alt](dest): se renderiza solo el contenido interno.
		if s[i] == '[' || (s[i] == '!' && i+1 < len(s) && s[i+1] == '[') {
			if interno, fin, ok := escanearEnlaceOImagen(s, i); ok {
				agregarHTML(parseEnLinea(interno, medios, plano))
				i = fin
				continue
			}
		}

		// 6. Tachado ~~...~~ (solo doble ~).
		if s[i] == '~' && i+1 < len(s) && s[i+1] == '~' {
			if interno, fin, ok := escanearTachado(s, i); ok {
				dentro := parseEnLinea(interno, medios, plano)
				if plano {
					agregarHTML(dentro)
				} else {
					agregarHTML("<del>" + dentro + "</del>")
				}
				i = fin
				continue
			}
		}

		// 7. Corrida de asteriscos: clasificar apertura/cierre según CommonMark + regla de en-linea.ts.
		if s[i] == '*' {
			j := i
			for j < len(s) && s[j] == '*' {
				j++
			}
			cant := j - i
			prevSpace := i == 0
			prevPunct := false
			if !prevSpace {
				r, _ := utf8.DecodeLastRuneInString(s[:i])
				prevSpace = unicode.IsSpace(r)
				prevPunct = esPuntuacionUnicode(r)
			}
			nextSpace := j == len(s)
			nextPunct := false
			if !nextSpace {
				r, _ := utf8.DecodeRuneInString(s[j:])
				nextSpace = unicode.IsSpace(r)
				nextPunct = esPuntuacionUnicode(r)
			}
			leftFlanking := !nextSpace && (!nextPunct || prevSpace || prevPunct)
			rightFlanking := !prevSpace && (!prevPunct || nextSpace || nextPunct)
			abre := leftFlanking && !esAnteriorBloqueoEm(s, i)
			cierra := rightFlanking
			nodos = append(nodos, &nodoEnLinea{
				esDelim:  true,
				cant:     cant,
				origCant: cant,
				abre:     abre,
				cierra:   cierra,
			})
			i = j
			continue
		}

		// Carácter ordinario.
		_, size := utf8.DecodeRuneInString(s[i:])
		agregarTexto(s[i : i+size])
		i += size
	}

	nodos = resolverEnfasisAsteriscos(nodos)

	var b strings.Builder
	b.Grow(len(s))
	escribirNodos(&b, nodos, plano)
	return b.String()
}

// resolverEnfasisAsteriscos aplica la pila de delimitadores de CommonMark sobre corridas de *,
// soportando énfasis y negritas anidadas con paridad exacta respecto a marked/en-linea.ts.
func resolverEnfasisAsteriscos(nodos []*nodoEnLinea) []*nodoEnLinea {
	for ci := 0; ci < len(nodos); ci++ {
		c := nodos[ci]
		if !c.esDelim || !c.cierra || c.cant == 0 {
			continue
		}
		for c.cant > 0 {
			oi := -1
			for j := ci - 1; j >= 0; j-- {
				o := nodos[j]
				if !o.esDelim || !o.abre || o.cant == 0 {
					continue
				}
				// Regla de múltiplos de 3 de CommonMark para delimitadores que abren y cierran.
				if (o.cierra || c.abre) && (o.origCant+c.origCant)%3 == 0 && (o.origCant%3 != 0 || c.origCant%3 != 0) {
					continue
				}
				oi = j
				break
			}
			if oi < 0 {
				break
			}
			o := nodos[oi]
			usar := 1
			tag := "em"
			if o.cant >= 2 && c.cant >= 2 {
				usar = 2
				tag = "strong"
			}
			o.cant -= usar
			c.cant -= usar

			internos := make([]*nodoEnLinea, ci-oi-1)
			copy(internos, nodos[oi+1:ci])
			// Los delimitadores sin cerrar dentro del rango quedan como texto literal.
			for _, in := range internos {
				if in.esDelim {
					in.abre = false
					in.cierra = false
				}
			}
			envuelto := &nodoEnLinea{tag: tag, hijos: internos}

			// Reemplazar nodos[oi+1 : ci] por envuelto (y eliminar o/c si quedaron en 0).
			inicio := oi + 1
			if o.cant == 0 {
				inicio = oi
			}
			fin := ci
			if c.cant == 0 {
				fin = ci + 1
			}
			nuevo := make([]*nodoEnLinea, 0, len(nodos)-(fin-inicio)+1)
			nuevo = append(nuevo, nodos[:inicio]...)
			nuevo = append(nuevo, envuelto)
			nuevo = append(nuevo, nodos[fin:]...)
			nodos = nuevo
			if c.cant == 0 {
				ci = inicio
				break
			}
			ci = inicio + 1
		}
	}
	return nodos
}

func escribirNodos(b *strings.Builder, nodos []*nodoEnLinea, plano bool) {
	for _, n := range nodos {
		if n.esDelim {
			for k := 0; k < n.cant; k++ {
				b.WriteByte('*')
			}
			continue
		}
		if n.tag != "" {
			if !plano {
				b.WriteByte('<')
				b.WriteString(n.tag)
				b.WriteByte('>')
			}
			escribirNodos(b, n.hijos, plano)
			if !plano {
				b.WriteString("</")
				b.WriteString(n.tag)
				b.WriteByte('>')
			}
			continue
		}
		b.WriteString(n.html)
	}
}

func escanearCodigoEnLinea(s string, inicio int) (contenido string, fin int, ok bool) {
	ticks := 0
	for inicio+ticks < len(s) && s[inicio+ticks] == '`' {
		ticks++
	}
	i := inicio + ticks
	for i < len(s) {
		if s[i] == '`' {
			j := i
			for j < len(s) && s[j] == '`' {
				j++
			}
			if j-i == ticks {
				raw := s[inicio+ticks : i]
				raw = strings.ReplaceAll(raw, "\n", " ")
				if len(raw) >= 2 && raw[0] == ' ' && raw[len(raw)-1] == ' ' && strings.Trim(raw, " ") != "" {
					raw = raw[1 : len(raw)-1]
				}
				return raw, j, true
			}
			i = j
			continue
		}
		i++
	}
	return "", 0, false
}

func escanearEnlaceOImagen(s string, inicio int) (interno string, fin int, ok bool) {
	p := inicio
	if s[p] == '!' {
		p++
	}
	if p >= len(s) || s[p] != '[' {
		return "", 0, false
	}
	// Buscar ']' balanceando corchetes y saltando escapes y código en línea.
	nivel := 1
	i := p + 1
	for i < len(s) && nivel > 0 {
		if s[i] == '\\' && i+1 < len(s) {
			i += 2
			continue
		}
		if s[i] == '`' {
			if _, finCod, okCod := escanearCodigoEnLinea(s, i); okCod {
				i = finCod
				continue
			}
		}
		if s[i] == '[' {
			nivel++
		} else if s[i] == ']' {
			nivel--
			if nivel == 0 {
				break
			}
		}
		i++
	}
	if nivel != 0 || i+1 >= len(s) || s[i+1] != '(' {
		return "", 0, false
	}
	etiqueta := s[p+1 : i]
	// Escanear destino (...) respetando comillas de título y paréntesis balanceados.
	j := i + 2
	for j < len(s) && (s[j] == ' ' || s[j] == '\t' || s[j] == '\n') {
		j++
	}
	parNivel := 1
	var enComilla byte
	for j < len(s) && parNivel > 0 {
		c := s[j]
		if c == '\\' && j+1 < len(s) {
			j += 2
			continue
		}
		if enComilla != 0 {
			if c == enComilla {
				enComilla = 0
			}
			j++
			continue
		}
		if c == '"' || c == '\'' {
			enComilla = c
		} else if c == '(' {
			parNivel++
		} else if c == ')' {
			parNivel--
			if parNivel == 0 {
				return etiqueta, j + 1, true
			}
		}
		j++
	}
	return "", 0, false
}

func escanearTachado(s string, inicio int) (interno string, fin int, ok bool) {
	if inicio+2 >= len(s) {
		return "", 0, false
	}
	rNext, _ := utf8.DecodeRuneInString(s[inicio+2:])
	if unicode.IsSpace(rNext) || rNext == '~' {
		return "", 0, false
	}
	i := inicio + 2
	for i < len(s) {
		if s[i] == '\\' && i+1 < len(s) {
			i += 2
			continue
		}
		if s[i] == '`' {
			if _, finCod, okCod := escanearCodigoEnLinea(s, i); okCod {
				i = finCod
				continue
			}
		}
		if s[i] == '~' && i+1 < len(s) && s[i+1] == '~' && (i+2 >= len(s) || s[i+2] != '~') {
			prev, _ := utf8.DecodeLastRuneInString(s[:i])
			if !unicode.IsSpace(prev) && i > inicio+2 {
				return s[inicio+2 : i], i + 2, true
			}
		}
		i++
	}
	return "", 0, false
}
