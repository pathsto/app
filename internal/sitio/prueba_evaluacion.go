package sitio

import (
	"math"
	"strings"
)

type pruebaRepaso struct {
	Texto string `json:"texto"`
	Href  string `json:"href,omitempty"`
}
type pruebaCriterio struct {
	Prefijo string         `json:"prefijo"`
	Nombre  string         `json:"nombre"`
	Clases  []int          `json:"clases"`
	Repasar []pruebaRepaso `json:"repasar"`
}

func (c *contexto) vevaluacion(p M, slots ...M) M {
	m, t, idioma := obj(p["materia"]), c.t, c.i.Codigo
	d := c.pruebaDatos(m, false)
	volver := d.volver + "evaluarte/"
	materia := M{"materia": m["titulo"]}
	regla := t("vf.reglas.aprueba", M{"requisito": d.requisito, "n": d.total, "aprueba": c.pruebaNumero(d.aprueba), "aciertos": int(math.Ceil((float64(d.total) + d.aprueba) / 2))})
	corte := min(len(regla), strings.Index(regla, d.requisito)+len(d.requisito)+1)
	criterios := []pruebaCriterio{}
	var nombres []string
	for _, x := range d.criterios {
		cr := pruebaCriterio{s(x["prefijo"]), pruebaNombre(x), pruebaNums(x["clases"]), []pruebaRepaso{}}
		for _, k := range cr.Clases {
			for _, cl := range lista(m["clases"]) {
				if n(cl["numero"]) != k {
					continue
				}
				r := pruebaRepaso{Texto: t("vf.clase", M{"n": k, "titulo": cl["titulo"]})}
				if si(cl["carpeta"]) {
					r.Href = d.volver + dos(k) + "/"
				}
				cr.Repasar = append(cr.Repasar, r)
				break
			}
		}
		criterios = append(criterios, cr)
		nombres = append(nombres, cr.Nombre)
	}
	var preguntas []any
	for _, q := range d.preguntas {
		var opciones []any
		for j, o := range cadenas(q["opciones"]) {
			opciones = append(opciones, vista("evaluacion-5", M{"name": q["id"], "value": j, "o": o}))
		}
		a := M{"dataId": q["id"], "dataCriterio": pruebaPrefijo(q), "dataCorrecta": q["correcta"], "lang": idioma, "mdLinea": c.i.Motor.MDLinea(s(q["enunciado"])), "valor": opciones, "lang7": idioma, "md": c.i.Motor.MD(s(q["explicacion"]))}
		if d.niveles {
			a["dataClase"] = q["clase"]
		}
		preguntas = append(preguntas, vista("evaluacion-4", a))
	}
	v := d.base(M{"vfReglasPuntaje": t("vf.reglas.puntaje"),
		"vfReglasDespues":   t("vf.reglas.despues"),
		"vfReglasValidarte": t("vf.reglas.validarte"),
		"vfSinJs":           t("vf.sinJs"),
		"vfPorCriterio":     t("vf.porCriterio"),
		"vfCriterio":        t("vf.criterio"),
		"vfPuntos":          t("vf.puntos"),
		"vfRepasar":         t("vf.repasar"),
		"vfOtro":            t("vf.otro"),
		"vfCorregir":        t("vf.corregir"),
		"vfOtro37":          t("vf.otro"),

		"dataPorCriterio": d.por, "dataAprueba": d.aprueba, "dataMinimoPorCriterio": d.minimo, "dataRequisito": d.requisito, "dataVolver": d.volver, "dataEvaluarte": volver,
		"dataCriterios": jsonTexto(criterios), "href": volver, "vfVolver": t("vf.volver", materia),
		"AvisoIdioma":    c.avisoIdioma(d.dir, s(d.ev["examinador"]), s(obj(d.ev["casos"])["archivo"]), s(d.ev["lista"]), s(d.vf["archivo"])),
		"vfReglasSorteo": t("vf.reglas.sorteo", M{"n": d.total, "por": d.por}), "destacado": regla[:corte], "explicacion": regla[corte:],
		"vfRepasarNota":  t("vf.repasarNota", M{"puntosMin": c.pruebaPuntos(float64(d.minimo))}),
		"vfPreguntasMap": preguntas, "jsonEnScript": d.pagina(M{"midio": d.midio})})
	if len(d.fuera) > 0 {
		v["dataFuera"] = jsonTexto(d.fuera)
		v["dataApruebaParcial"] = d.apruebaParcial
		v["dataPorCriterioParcial"] = 8
		v["dataTotalParcial"] = d.parcial
		v["dataRequisitoParcial"] = d.requisitoParcial
	}
	if d.modo == "sin-clases" {
		v["cobModo"] = vista("evaluacion-2", M{"vfSinClases": t("vf.sinClases")})
	}
	if d.idioma != idioma {
		v["otro"] = vista("evaluacion-3", M{"idiomaSinTraducir": c.pruebaSinTraducir(d.idioma)})
		v["lang"] = d.idioma
	}
	return vista("evaluacion", M{"Pagina": c.vPagina(M{"titulo": t("vf.titulo", materia), "idioma": idioma, "descripcion": t("vf.descripcion", M{"materia": m["titulo"], "criterios": strings.Join(nombres, "; ")})}, M{"default": vista("evaluacion-1", v)})})
}
