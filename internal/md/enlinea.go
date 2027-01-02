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

// parseEnLinea implementa exactamente el tokenizador inline cerrado de site/src/lib/en-linea.ts:
// - sin HTML, sin enlaces ni URLs automáticas;
// - barras y entidades quedan literales (salvo \$ -> $);
// - ~~tachado~~ solo con doble ~;
// - *cursiva* y **negrita** solo con * y sin letra/número/* inmediatamente antes;
// - código en línea con backticks y fórmulas $...$ / $$...$$;
// - [texto](url) y ![alt](url) muestran solo su texto/alt interno.
func parseEnLinea(s string, medios RenderizadorMedios, plano bool) string {
	var b strings.Builder
	b.Grow(len(s))

	escribirTexto := func(t string) {
		if plano {
			b.WriteString(t)
		} else {
			b.WriteString(escaparHTMLComillas(t))
		}
	}

	i := 0
	for i < len(s) {
		// 1. Escape con barra invertida (ASCII punctuation).
		if s[i] == '\\' && i+1 < len(s) && esPuntuacionASCII(s[i+1]) {
			if s[i+1] == '$' {
				escribirTexto("$")
			} else {
				escribirTexto(s[i : i+2])
			}
			i += 2
			continue
		}

		// 2. Código en línea (`...`).
		if s[i] == '`' {
			if contenido, fin, ok := escanearCodigoEnLinea(s, i); ok {
				if plano {
					b.WriteString(contenido)
				} else {
					b.WriteString("<code>")
					b.WriteString(escaparHTMLTodo(contenido))
					b.WriteString("</code>")
				}
				i = fin
				continue
			}
			// Backtick suelto: consumir la corrida entera como literal.
			j := i
			for j < len(s) && s[j] == '`' {
				j++
			}
			escribirTexto(s[i:j])
			i = j
			continue
		}

		// 3. Fórmulas en línea ($...$ o $$...$$).
		if s[i] == '$' {
			if tex, aparte, largo, ok := escanearFormulaEnLinea(s[i:]); ok {
				if plano {
					b.WriteString(s[i : i+largo])
				} else if medios != nil {
					if out, err := medios.Formula(tex, aparte); err == nil {
						b.WriteString(out)
					} else {
						escribirTexto(s[i : i+largo])
					}
				} else {
					escribirTexto(s[i : i+largo])
				}
				i += largo
				continue
			}
			escribirTexto("$")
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
					b.WriteByte('\n')
				} else {
					b.WriteString("<br>")
				}
				i = j + 1
				continue
			}
		}

		// 5. Enlace [texto](dest) o imagen ![alt](dest): se renderiza solo el contenido interno.
		if s[i] == '[' || (s[i] == '!' && i+1 < len(s) && s[i+1] == '[') {
			if interno, fin, ok := escanearEnlaceOImagen(s, i); ok {
				b.WriteString(parseEnLinea(interno, medios, plano))
				i = fin
				continue
			}
		}

		// 6. Tachado ~~...~~ (solo doble ~).
		if s[i] == '~' && i+1 < len(s) && s[i+1] == '~' {
			if interno, fin, ok := escanearTachado(s, i); ok {
				if !plano {
					b.WriteString("<del>")
				}
				b.WriteString(parseEnLinea(interno, medios, plano))
				if !plano {
					b.WriteString("</del>")
				}
				i = fin
				continue
			}
		}

		// 7. Énfasis/Negrita con * (nunca _ y nunca tras letra, número o *).
		if s[i] == '*' && !esAnteriorBloqueoEm(s, i) {
			if tag, interno, fin, ok := escanearAsteriscos(s, i); ok {
				if !plano {
					b.WriteString("<" + tag + ">")
				}
				b.WriteString(parseEnLinea(interno, medios, plano))
				if !plano {
					b.WriteString("</" + tag + ">")
				}
				i = fin
				continue
			}
		}

		// Carácter ordinario.
		_, size := utf8.DecodeRuneInString(s[i:])
		escribirTexto(s[i : i+size])
		i += size
	}
	return b.String()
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

func escanearAsteriscos(s string, inicio int) (tag, interno string, fin int, ok bool) {
	// Contar asteriscos de apertura.
	n := 0
	for inicio+n < len(s) && s[inicio+n] == '*' {
		n++
	}
	if n == 0 || inicio+n >= len(s) {
		return "", "", 0, false
	}
	// Regla left-flanking: no puede seguirle un espacio.
	rDespues, _ := utf8.DecodeRuneInString(s[inicio+n:])
	if unicode.IsSpace(rDespues) {
		return "", "", 0, false
	}

	// Caso ***...*** -> <em><strong>...</strong></em> (paridad con marked).
	if n >= 3 {
		if cierre, found := buscarCierreAsteriscos(s, inicio+3, 3); found {
			return "em", "**" + s[inicio+3:cierre] + "**", cierre + 3, true
		}
	}
	// Caso **...** -> <strong>...</strong>
	if n >= 2 {
		if cierre, found := buscarCierreAsteriscos(s, inicio+2, 2); found {
			return "strong", s[inicio+2 : cierre], cierre + 2, true
		}
	}
	// Caso *...* -> <em>...</em>
	if cierre, found := buscarCierreAsteriscos(s, inicio+1, 1); found {
		return "em", s[inicio+1 : cierre], cierre + 1, true
	}
	return "", "", 0, false
}

func buscarCierreAsteriscos(s string, desde, n int) (int, bool) {
	i := desde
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
		if s[i] == '*' {
			j := i
			for j < len(s) && s[j] == '*' {
				j++
			}
			cant := j - i
			prev, _ := utf8.DecodeLastRuneInString(s[:i])
			if !unicode.IsSpace(prev) && i > desde {
				// Coincidencia exacta de longitud (o mayor si estamos cerrando 1 o 2 dentro de ***).
				if cant == n {
					return i, true
				}
				if cant > n && (n == 1 || n == 2) {
					// Evitar que ** dentro de *...* cierre prematuramente si forma un **...** interno.
					if n == 1 && cant == 2 {
						i = j
						continue
					}
					return i + (cant - n), true
				}
			}
			i = j
			continue
		}
		i++
	}
	return 0, false
}
