package textos

import (
	"fmt"
	"math"
	"regexp"
	"strconv"
	"strings"
)

// jsRound replica Math.round de JavaScript (empates hacia +Inf).
func jsRound(x float64) int {
	return int(math.Floor(x + 0.5))
}

// Duracion formatea minutos en forma corta: 7 -> "7 min", 60 -> "1 h", 160 -> "2 h 40 min".
func Duracion(min float64) string {
	m := jsRound(min)
	if m < 1 {
		m = 1
	}
	if m < 60 {
		return fmt.Sprintf("%d min", m)
	}
	h := m / 60
	resto := m % 60
	if resto != 0 {
		return fmt.Sprintf("%d h %d min", h, resto)
	}
	return fmt.Sprintf("%d h", h)
}

// Redondear redondea una estimación al minuto hasta 10 y de 5 en 5 desde los 10 minutos.
func Redondear(min float64) int {
	if min < 10 {
		m := jsRound(min)
		if m < 1 {
			return 1
		}
		return m
	}
	return jsRound(min/5) * 5
}

// Aprox devuelve una duración redondeada de 5 en 5 desde los 10 minutos: "5 h", no "5 h 1 min".
func Aprox(min float64) string {
	return Duracion(float64(Redondear(min)))
}

func totalDeClase(min int) int {
	if min < 60 {
		return min
	}
	return jsRound(float64(min)/30) * 30
}

func resta(min int, t *T) string {
	n := 2
	if min == 1 || min == 60 {
		n = 1
	}
	return t.T("progreso.resta", Vars{"n": n, "t": Duracion(float64(min))})
}

// Quedan formatea lo que resta de una clase, sin superar ni su total ni el total anunciado.
func Quedan(min float64, total int, t *T) string {
	if t == nil {
		t = Traductor(Respaldo)
	}
	r := Redondear(min)
	if total < r {
		r = total
	}
	if tc := totalDeClase(total); tc < r {
		r = tc
	}
	return resta(r, t)
}

// QuedanDeLectura formatea lo que resta de una lectura, siempre al minuto.
func QuedanDeLectura(min float64, t *T) string {
	if t == nil {
		t = Traductor(Respaldo)
	}
	m := jsRound(min)
	if m < 1 {
		m = 1
	}
	return resta(m, t)
}

// Alrededor formatea una duración declarada: "alrededor de 1 hora y 15 minutos".
func Alrededor(min int, t *T) string {
	if t == nil {
		t = Traductor(Respaldo)
	}
	h := min / 60
	m := min % 60
	minutos := t.T("tiempo.minutos", Vars{"n": m})
	horas := t.T("tiempo.horas", Vars{"n": h})
	var dur string
	switch {
	case h == 0:
		dur = minutos
	case m == 0:
		dur = horas
	case m == 30:
		dur = t.T("tiempo.yMedia", Vars{"horas": horas, "minutos": minutos})
	default:
		dur = t.T("tiempo.yMinutos", Vars{"horas": horas, "minutos": minutos})
	}
	return t.T("tiempo.alrededor", Vars{"t": dur})
}

// AlrededorDeClase formatea el total de una clase redondeando a la media hora desde una hora.
func AlrededorDeClase(min int, t *T) string {
	return Alrededor(totalDeClase(min), t)
}

var (
	reMinTitulo   = regexp.MustCompile(`(?i)\s*\((\d+)\s*min(?:utos)?\)\s*$`)
	reMinPaso     = regexp.MustCompile(`(?i)\s*(?:[·,]\s*(\d+)\s*min(?:utos)?\.?|\((\d+)\s*min(?:utos)?\))\s*$`)
	reH1Md        = regexp.MustCompile(`(?m)^#\s+(.+?)\s*$`)
	reEncabezados = regexp.MustCompile(`(?m)^#{1,6}\s+.+$`)
)

// MinutosTitulo separa los minutos al final del título de un paso ("Sin mirar · 3 min").
func MinutosTitulo(titulo string) (string, int, bool) {
	loc := reMinPaso.FindStringSubmatchIndex(titulo)
	if loc == nil {
		return strings.TrimSpace(titulo), 0, false
	}
	var numStr string
	if loc[2] >= 0 {
		numStr = titulo[loc[2]:loc[3]]
	} else {
		numStr = titulo[loc[4]:loc[5]]
	}
	n, _ := strconv.Atoi(numStr)
	return strings.TrimSpace(titulo[:loc[0]]), n, true
}

// TituloMd devuelve el primer encabezado # del Markdown sin el "(N min)" del final.
func TituloMd(md string) (string, bool) {
	m := reH1Md.FindStringSubmatch(md)
	if m == nil {
		return "", false
	}
	return strings.TrimSpace(reMinTitulo.ReplaceAllString(m[1], "")), true
}

// MinutosMd devuelve los minutos declarados en el H1 o la suma de los declarados en secciones.
func MinutosMd(md string) (int, bool) {
	encs := reEncabezados.FindAllString(md, -1)
	for _, e := range encs {
		if strings.HasPrefix(e, "# ") || strings.HasPrefix(e, "#\t") {
			if m := reMinTitulo.FindStringSubmatch(e); m != nil {
				n, _ := strconv.Atoi(m[1])
				return n, true
			}
			break
		}
	}
	suma := 0
	hay := false
	for _, e := range encs {
		if m := reMinTitulo.FindStringSubmatch(e); m != nil {
			n, _ := strconv.Atoi(m[1])
			suma += n
			hay = true
		}
	}
	return suma, hay
}
