package sitio

import (
	"maps"
	"strings"

	"github.com/pathsto/app/internal/modelo"
)

type productor func(*contexto, M, ...M) M
type entrada struct {
	idioma      *modelo.Idioma
	producir    productor
	propiedades M
}

// Agrupar por plantilla conserva el orden de publicación del mapa del sitio.
func entradas(d *modelo.Datos) ([]parametros, []entrada) {
	var rutas []parametros
	var paginas []entrada
	const camino = "[carrera]/"
	const tramo = camino + "tramos/[materia]/"
	const curso = "[coleccion]/[curso]/"
	type grupo struct {
		patron   string
		producir productor
	}
	grupos := []grupo{
		{"404", (*contexto).v404},
		{camino + "correlatividades", (*contexto).vcorrelatividades},
		{camino + "index", (*contexto).vCamino},
		{tramo + "[clase]", (*contexto).vclase},
		{tramo + "[clase]/solucion/[paso]", (*contexto).vpaso},
		{tramo + "bibliografia", (*contexto).vbibliografia},
		{tramo + "desafios/[desafio]", (*contexto).vdesafio},
		{tramo + "evaluacion", (*contexto).vevaluacion},
		{tramo + "evaluarte", (*contexto).vevaluarte},
		{tramo + "index", (*contexto).vTramo},
		{curso + "[unidad]", (*contexto).vunidad},
		{curso + "[unidad]/[parte]", (*contexto).vparte},
		{curso + "index", (*contexto).vCurso},
		{curso + "repaso", (*contexto).vrepaso},
		{"acerca", (*contexto).vacerca},
		{"atajos", (*contexto).vatajos},
		{"explorar", (*contexto).vexplorar},
		{"index", (*contexto).vInicio},
		{"mi-avance", (*contexto).vmiAvance},
	}
	for _, g := range grupos {
		for _, codigo := range d.Idiomas {
			i := d.PorIdioma[codigo]
			patron := "[...idioma]/" + g.patron
			if g.patron == "404" {
				if codigo != d.Idiomas[0] {
					continue
				}
				patron = "404"
			}
			agregar := func(params map[string]string, p M) {
				params = maps.Clone(params)
				params["idioma"] = strings.TrimPrefix(i.Prefijo, "/")
				p["idioma"] = codigo
				rutas = append(rutas, parametros{patron, params})
				paginas = append(paginas, entrada{i, g.producir, p})
			}
			switch {
			case strings.HasPrefix(g.patron, tramo):
				for _, m := range i.Materias {
					rutasTramo(m, strings.TrimPrefix(g.patron, tramo), agregar)
				}
			case strings.HasPrefix(g.patron, camino):
				for _, c := range i.Carreras {
					agregar(map[string]string{"carrera": s(c["id"])}, M{"carrera": c})
				}
			case strings.HasPrefix(g.patron, curso):
				for _, x := range i.Cursos {
					rutasCurso(x, strings.TrimPrefix(g.patron, curso), agregar)
				}
			default:
				agregar(map[string]string{}, M{})
			}
		}
	}
	return rutas, paginas
}

type registrar func(map[string]string, M)

func rutasTramo(m M, tipo string, agregar registrar) {
	params := map[string]string{"carrera": s(m["carrera"]), "materia": s(m["id"])}
	switch tipo {
	case "[clase]", "[clase]/solucion/[paso]":
		for _, x := range lista(m["clases"]) {
			clase := obj(x["detalle"])
			if clase == nil {
				continue
			}
			params["clase"] = dos(x["numero"])
			if tipo == "[clase]" {
				agregar(params, M{"materia": m, "clase": clase})
				continue
			}
			for _, paso := range lista(clase["pasos"]) {
				_, solucion := paso["solucion"].(string)
				if solucion && (paso["tipo"] == "error_plantado" || paso["tipo"] == "practica" && paso["entrega"] == true) {
					params["paso"] = s(paso["id"])
					agregar(params, M{"materia": m, "clase": clase, "paso": paso})
				}
			}
		}
	case "desafios/[desafio]":
		for _, x := range lista(m["desafios"]) {
			if detalle := obj(x["detalle"]); detalle != nil {
				params["desafio"] = dos(x["numero"])
				agregar(params, M{"materia": m, "desafio": detalle})
			}
		}
	default:
		if tipo == "bibliografia" && len(lista(m["recursos"])) == 0 || tipo == "evaluacion" && !si(obj(m["evaluacion"])["verdadero_falso"]) || tipo == "evaluarte" && !si(m["evaluacion"]) {
			return
		}
		agregar(params, M{"materia": m})
	}
}

func rutasCurso(c M, tipo string, agregar registrar) {
	params := map[string]string{"coleccion": s(c["coleccion"]), "curso": s(c["id"])}
	if tipo == "index" || tipo == "repaso" {
		agregar(params, M{"curso": c})
		return
	}
	for _, u := range lista(c["unidades"]) {
		params["unidad"] = s(u["id"])
		for _, k := range lista(u["capsulas"]) {
			if !si(k["carpeta"]) {
				continue
			}
			if tipo == "[unidad]" {
				agregar(params, M{"curso": c, "unidad": u})
				break
			}
			if si(k["grupo"]) {
				params["parte"] = dos(k["numero"])
				agregar(params, M{"curso": c, "unidad": u, "sola": k["numero"]})
			}
		}
	}
}
