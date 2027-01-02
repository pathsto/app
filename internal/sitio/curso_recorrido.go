package sitio

import (
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/pathsto/app/internal/modelo"
	"github.com/pathsto/app/internal/textos"
)

func cursoID(u, k M) string { return s(u["id"]) + "/" + dos(k["numero"]) }

func cursoHayRapidas(curso M) bool {
	for _, u := range lista(curso["unidades"]) {
		for _, k := range lista(u["capsulas"]) {
			if si(obj(k["leccion"])["rapida"]) {
				return true
			}
		}
	}
	return false
}

func (c *contexto) vFilaAtajo(p M, slots ...M) M {
	curso, u, k := obj(p["curso"]), obj(p["unidad"]), obj(p["parte"])
	t := modelo.TextosCurso(c.i, curso).T
	l := obj(k["leccion"])
	numero := k["posicion"]
	if numero == nil {
		numero = k["numero"]
	}
	if si(k["grupo"]) {
		numero = "•"
	}
	v := M{
		"dataId":      cursoID(u, k),
		"kGrupo":      numero,
		"href":        modelo.URLParte(c.i, curso, u, k),
		"kTitulo":     k["titulo"],
		"atajosLeida": t("atajos.leida"),
		"atajosAca":   t("atajos.aca"),
	}
	var tipo []string
	if si(k["optativa"]) {
		tipo = []string{t("lecciones.optativa"), t("lecciones.salteable")}
	}
	if l != nil {
		tipo = append(tipo, textos.Duracion(float64(n(l["minutos"]))))
	}
	if len(tipo) > 0 || si(k["grupo"]) {
		nota := M{"tipoJoin": strings.Join(tipo, " · ")}
		if si(k["grupo"]) {
			eleccion := t("lecciones.eleccion")
			if len(tipo) > 0 {
				eleccion += " · "
			}
			nota["eleccion"] = vista("FilaAtajo-2", M{"eleccion": eleccion})
		}
		v["valor"] = vista("FilaAtajo-1", nota)
	}
	if !si(l["rapida"]) && cursoHayRapidas(curso) {
		v["dataFuera"] = ""
		v["fuera"] = vista("FilaAtajo-3", M{"recorridosFuera": t("recorridos.fuera")})
	}
	var ficha []any
	for _, campo := range []string{"elegilo_si", "requisitos", "para_que"} {
		if valor := obj(l["ficha"])[campo]; si(valor) {
			ficha = append(ficha, vista("FilaAtajo-5", M{"t": t("lecciones." + campo), "valor": valor}))
		}
	}
	if len(ficha) > 0 {
		v["fichaLength"] = vista("FilaAtajo-4", M{"fichaMap": ficha})
	}
	var enlaces []any
	partes := obj(obj(p["lecciones"])[dos(k["numero"])])
	for _, sec := range []string{"practica", "memoria"} {
		if sec == "practica" && !si(partes["practica"]) || sec == "memoria" && p["conPreguntas"] == false {
			continue
		}
		titulo := t("atajos.secciones." + sec)
		enlaces = append(enlaces, vista("FilaAtajo-7", M{
			"href":        modelo.URLParte(c.i, curso, u, k, sec),
			"dataSeccion": sec,
			"ariaLabel":   titulo + ": " + s(k["titulo"]),
			"t":           titulo,
		}))
	}
	if len(enlaces) > 0 {
		v["subseccionesLength"] = vista("FilaAtajo-6", M{"subseccionesMap": enlaces})
	}
	return vista("FilaAtajo", v)
}

func cursoPartes(curso M) []M {
	var partes []M
	for _, e := range lista(curso["etapas"]) {
		for _, l := range lista(e["lecciones"]) {
			p := M{"id": cursoID(e, l), "minutos": l["minutos"]}
			if si(l["optativa"]) {
				p["optativa"] = true
			}
			if si(l["grupo_eleccion"]) {
				p["grupo"] = l["grupo_eleccion"]
			}
			if si(l["rapida"]) {
				p["rapida"] = true
			}
			if prep := obj(l["preparacion"]); prep != nil {
				p["preparacion"] = prep["minutos"]
			}
			partes = append(partes, p)
		}
	}
	return partes
}

type cursoTotal struct{ pasos, minutos, optativas, minutosOptativas int }

// Cada grupo cuenta como un paso con la duración de su opción más larga.
func cursoCuenta(partes []M, rapido bool) cursoTotal {
	var total cursoTotal
	grupos := map[string]int{}
	for _, p := range partes {
		minutos := n(p["minutos"])
		if rapido {
			if !si(p["rapida"]) {
				continue
			}
			minutos += n(p["preparacion"])
		}
		if si(p["optativa"]) {
			total.optativas++
			total.minutosOptativas += minutos
		}
		if g := s(p["grupo"]); g != "" {
			grupos[g] = max(grupos[g], minutos)
		} else if !si(p["optativa"]) {
			total.pasos++
			total.minutos += minutos
		}
	}
	for _, minutos := range grupos {
		total.pasos++
		total.minutos += minutos
	}
	return total
}

func cursoTiempo(t *textos.T, clave string, minutos int) string {
	if minutos < 60 {
		return t.T(clave+".minutos", M{"n": textos.Redondear(float64(minutos))})
	}
	return t.T(clave+".horas", M{"n": (minutos + 30) / 60})
}

func (c *contexto) vElegirRecorrido(p M, slots ...M) M {
	curso, partes := obj(p["curso"]), lista(p["partes"])
	trad := modelo.TextosCurso(c.i, curso)
	t := trad.T
	de := func(total cursoTotal) M {
		return M{"n": total.pasos, "tiempo": cursoTiempo(trad, "recorridos", total.minutos)}
	}
	total := cursoCuenta(partes, false)
	completo, rapido := de(total), de(cursoCuenta(partes, true))
	var cierres []string
	for _, u := range lista(curso["unidades"]) {
		for _, k := range lista(u["capsulas"]) {
			if si(k["grupo"]) && si(obj(k["leccion"])["rapida"]) {
				cierres = append(cierres, s(k["titulo"]))
			}
		}
	}
	clave := "recorridos.lecciones"
	if len(cierres) > 0 {
		clave = "recorridos.conCierre"
	}
	detalle := t(clave, completo) + "."
	if total.optativas > 0 {
		detalle += " " + t("recorridos.optativas", M{"n": total.optativas})
	}
	orden := t("recorridos.mismoOrden", M{"lecciones": t("recorridos.lecciones", M{"n": rapido["n"]})})
	if len(cierres) == 1 {
		if pos := strings.IndexAny(cierres[0], "·:"); pos > 0 {
			corto := strings.TrimRightFunc(cierres[0][:pos], unicode.IsSpace)
			if corto != "" {
				r, tam := utf8.DecodeRuneInString(corto)
				orden += t("recorridos.termina", M{"cierre": string(unicode.ToLower(r)) + corto[tam:]})
			}
		}
	}
	if si(curso["nota_rapida"]) {
		orden = s(curso["nota_rapida"]) + " " + orden
	}
	opciones := []any{
		vista("ElegirRecorrido-1", M{"value": "completo", "checked": true, "titulo": t("recorridos.completo", completo), "detalleFilter": detalle}),
		vista("ElegirRecorrido-1", M{"value": "rapido", "checked": false, "titulo": t("recorridos.rapido", rapido), "detalleFilter": orden + "."}),
	}
	return vista("ElegirRecorrido", M{
		"recorridosTitulo": t("recorridos.titulo"),
		"opcionesMap":      opciones,
		"recorridosNota":   t("recorridos.nota"),
		"dataAviso":        jsonTexto(M{"completo": t("recorridos.ahoraCompleto"), "rapido": t("recorridos.ahoraRapido")}),
	})
}
