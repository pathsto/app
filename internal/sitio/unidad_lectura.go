package sitio

import (
	"github.com/pathsto/app/internal/modelo"
	"github.com/pathsto/app/internal/textos"
)

func (v *unidadVista) lectura(i int, k, d, pie M) M {
	a := unidadAncla(k)
	t := v.t
	extra := obj(obj(v.u["lecciones"])[dos(k["numero"])])
	leer := func(campo string) M {
		return v.vMd(M{"html": extra[campo], "idioma": unidadSi(v.idioma == "en", "en", "es"), "pagina": v.idioma})
	}
	seguir := func(seccion, sufijo string) M {
		return v.vSeguir(M{"idioma": v.idioma, "href": "#" + a + sufijo, "que": t("atajos.secciones." + seccion)})
	}
	x := M{}
	if v.sola != 0 {
		x["sola"] = vista("unidad-23", M{"nombre": t("atajos.secciones.lectura")})
	} else {
		x["sola"] = vista("unidad-24", M{"id": a + "-titulo", "cPosicion": d["posicion"], "cTitulo": d["titulo"]})
		if nota := v.nota(k, false); nota != "" {
			x["valor"] = vista("unidad-25", M{"clases": []any{"gufa-nota", unidadSi(v.rapido, "solo-completo", "")}, "nota": nota})
		}
		if v.rapido && !unidadRapida(k) {
			sig := v.despues(i, true)
			if sig["href"] == "#cap-fin" {
				sig = v.despues(-1, true)
			}
			vuelta := M{"recorridosAfuera": t("recorridos.afuera"), "href": sig["href"], "recorridosVolver": t("recorridos.volver")}
			if hecho := obj(sig["hecho"]); hecho != nil {
				vuelta["dataCierres"] = jsonTexto(hecho["grupos"])
			}
			x["valor2"] = vista("unidad-26", vuelta)
		}
	}
	if prep := obj(obj(k["leccion"])["preparacion"]); prep != nil && si(extra["preparacion"]) {
		de := s(prep["de"])
		for _, u := range v.unidades {
			for _, p := range lista(u["capsulas"]) {
				if unidadID(u, p) == de {
					x["preparacion"] = vista("unidad-27", M{
						"recorridosAntes":   t("recorridos.antes", M{"min": textos.Duracion(float64(n(prep["minutos"])))}),
						"recorridosVieneDe": t("recorridos.vieneDe"),
						"href":              modelo.URLParte(v.i, v.curso, u, p),
						"deId":              p["titulo"],
						"Md":                leer("preparacion"),
						"valor":             M{"clave": "gufa:" + s(v.curso["id"]) + ":" + de},
					})
				}
			}
		}
	}
	if si(extra["lectura"]) {
		x["extraLectura"] = vista("unidad-28", M{"Md": leer("lectura")})
	} else {
		var partes []any
		for _, parte := range lista(d["partes"]) {
			p := M{"Md": v.vMd(M{"html": parte["html"], "idioma": d["idiomaTexto"], "pagina": v.idioma})}
			if si(parte["titulo"]) {
				p["parteTitulo"] = vista("unidad-30", M{"mdLinea": v.i.Motor.MDLinea(s(parte["titulo"]))})
			}
			partes = append(partes, vista("unidad-29", p))
		}
		x["extraLectura"] = partes
	}
	if si(extra["practica"]) {
		id := a + "-practica-titulo"
		practica := M{
			"Seguir":         seguir("practica", "-practica"),
			"id":             a + "-practica",
			"ariaLabelledby": id,
			"H":              v.encabezado(M{"id": id}, vista("unidad-32", M{"capsulasPractica": t("capsulas.practica")})),
			"Md":             leer("practica"),
		}
		if si(extra["solucion"]) {
			practica["extraSolucion"] = vista("unidad-33", M{
				"id":               a + "-solucion",
				"capsulasSolucion": t("capsulas.solucion"),
				"Md":               leer("solucion"),
			})
		}
		x["extraPractica"] = vista("unidad-31", practica)
	}
	if len(lista(d["preguntas"])) > 0 {
		x["preguntasLength"] = vista("unidad-34", M{"Seguir": seguir("memoria", "-pregunta-1")})
	} else {
		x["preguntasLength"] = vista("unidad-35", M{
			"ariaDescribedby":  a + "-titulo",
			"atajosMarcar":     t("atajos.marcar"),
			"dataTextoMarcada": t("atajos.marcada"),
			"pie":              pie,
		})
	}
	return vista("unidad-22", x)
}
