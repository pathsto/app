package sitio

import (
	"fmt"
	"strings"

	"github.com/pathsto/app/internal/modelo"
)

func (v *unidadVista) encabezado(attrs, contenido M) any {
	return elemento(unidadSi(v.sola != 0, "h2", "h3"), attrs, M{"default": contenido})
}
func (v *unidadVista) pie(i int) M {
	if v.atajo {
		return vista("unidad-18", M{"atajo": v.siguientes(i)})
	}
	p := M{"href": "#cap-fin", "capsulasSiguiente": v.t("capsulas.siguiente")}
	if i+1 < len(v.escritas) {
		sig := obj(v.escritas[i+1]["detalle"])
		p["href"] = "#" + unidadAncla(sig)
		p["sig"] = ": " + s(sig["titulo"])
	}
	return vista("unidad-18", M{"atajo": vista("unidad-20", p)})
}

func (v *unidadVista) tarjeta(i int, k, d M, primera bool) M {
	a, id := unidadAncla(k), unidadID(v.u, k)
	t := v.t
	x := M{"id": a, "dataId": id, "ariaLabelledby": a + "-titulo"}
	if v.sola == 0 && si(k["grupo"]) {
		x["clases"] = []any{"cap-capsula", "cap-aparte", "cap-u-" + v.color}
		x["id4"] = a + "-titulo"
		x["cPosicion"] = d["posicion"]
		x["cTitulo"] = d["titulo"]
		x["Resumen"] = v.resumen(k, "elegilo_si")
		if v.rapido && !unidadRapida(k) {
			x["conRapido"] = vista("unidad-15", M{"recorridosFuera": t("recorridos.fuera")})
		}
		x["href"] = modelo.URLParte(v.i, v.curso, v.u, k)
		x["ariaDescribedby"] = a + "-titulo"
		x["leccionesAbrirCierre"] = t("lecciones.abrirCierre")
		return vista("unidad-14", x)
	}
	x["clases"] = []any{"cap-capsula", "cap-u-" + v.color, M{"cap-integracion": d["tipo"] == "integracion"}}
	x["dataVersion"] = d["version"]
	x["dataNumero"] = d["numero"]
	if unidadRapida(k) && !si(k["grupo"]) {
		x["dataRapida"] = ""
	}
	if v.nota(k, false) != "" {
		x["dataLibre"] = ""
	}
	partes, preguntas := lista(d["partes"]), lista(d["preguntas"])
	total := len(partes) + len(preguntas)
	pie := v.pie(i)
	var caso M
	if !v.continua {
		caso = obj(d["comparacion"])
	}
	estilo := func(n, i int) string { return fmt.Sprintf("--n:%d;--i:%d", n, i) }
	contador := func(n, i int) string { return t("capsulas.tarjetas", M{"n": i, "total": n}) }
	pasos := func(j int) M {
		p := M{"style": estilo(total, j), "capsulasTarjetas": contador(total, j)}
		if caso != nil {
			if j > n(caso["lugar"])+1 {
				j++
			}
			p["dataCon"] = estilo(total+1, j)
			p["dataCon2"] = contador(total+1, j)
		}
		return vista("unidad-16", p)
	}
	if v.continua {
		x["lecciones"] = v.lectura(i, k, d, pie)
	} else {
		sigue := vista("unidad-17", M{"cTitulo": d["titulo"]})
		var texto []any
		for j, parte := range partes {
			texto = append(texto, v.parte(d, parte, j, len(partes), pasos(j+1), sigue))
			if caso != nil && j == n(caso["lugar"]) {
				texto = append(texto, vista("unidad-43", M{
					"ariaLabel":        s(d["titulo"]) + ": " + s(caso["titulo"]),
					"style":            estilo(total+1, j+2),
					"capsulasTarjetas": contador(total+1, j+2),
					"sigue":            sigue,
					"casoTitulo":       caso["titulo"],
					"Comparacion":      v.vComparacion(M{"datos": caso, "id": a + "-comparacion", "idioma": v.idioma, "conEstilo": primera}),
				}))
			}
		}
		x["lecciones"] = texto
		if caso != nil {
			x["caso"] = vista("unidad-52", M{})
		}
	}
	var ids []string
	var memoria []any
	for j, q := range preguntas {
		ids = append(ids, s(q["id"]))
		p := M{}
		if !v.continua {
			p["class3"] = "cap-panel"
			p["valor"] = pasos(len(partes) + j + 1)
			if j == 0 {
				p["valor5"] = vista("unidad-45", M{"capsulasPlegado": t("capsulas.plegado")})
			}
			p["valor6"] = vista("unidad-46", M{})
		}
		if j == len(preguntas)-1 {
			p["k"] = pie
		}
		memoria = append(memoria, v.pregunta(p, d, modelo.PreguntaHTML(v.i, q), j, len(preguntas)))
	}
	x["dataPreguntas"] = strings.Join(ids, " ")
	x["preguntasMap"] = memoria
	return vista("unidad-21", x)
}

func (v *unidadVista) parte(d, p M, j, total int, pasos, sigue M) M {
	tipo := s(p["tipo"])
	t := v.t
	x := M{"pasos": pasos, "Md": v.vMd(M{"html": p["html"], "idioma": d["idiomaTexto"], "pagina": v.idioma, "class": "cap-texto"})}
	titulo := v.i.Motor.MDLinea(s(p["titulo"]))
	if j == 0 {
		tipo = "portada"
		icono := v.icono
		var etiqueta string
		if d["tipo"] == "integracion" {
			etiqueta = t("capsulas.integracion")
			icono = "pieza"
		} else {
			etiqueta = t("capsulas.unidad", M{"n": v.u["numero"]})
		}
		portada := M{
			"cTipo":            etiqueta,
			"capsulasPosicion": t("capsulas.posicion", M{"n": d["numero"], "total": len(lista(v.u["capsulas"]))}),
			"capsulasMinutos":  t("capsulas.minutos", M{"n": d["minutos"]}),
			"href":             "#cap-d-" + icono,
			"String":           dos(d["numero"]),
			"id":               unidadAncla(d) + "-titulo",
			"cTitulo":          d["titulo"],
		}
		if si(p["titulo"]) {
			portada["parteTitulo"] = vista("unidad-38", M{"mdLinea": titulo})
		}
		x["j"] = vista("unidad-37", portada)
	} else {
		x["ariaLabel"] = s(d["titulo"]) + ": " + s(p["titulo"])
		cuerpo := M{"sigue": sigue, "mdLinea": titulo}
		if tipo == "ejemplo" || tipo == "dialogo" {
			rotulo := tipo
			if tipo == "dialogo" && strings.Count(s(p["html"]), `class="cap-globo `) <= 1 {
				rotulo = "mensaje"
			}
			cuerpo["valor"] = vista("unidad-41", M{"href": "#cap-i-" + rotulo, "t": t("capsulas." + rotulo)})
		}
		x["j"] = vista(unidadSi(tipo == "llevarte", "unidad-39", "unidad-40"), cuerpo)
	}
	x["clases"] = []any{"cap-tarjeta", "cap-parte", "cap-t-" + tipo}
	if j == total-1 {
		x["j5"] = vista("unidad-42", M{"capsulasYaLei": t("capsulas.yaLei"), "capsulasYaLeiBajada": t("capsulas.yaLeiBajada")})
	}
	return vista("unidad-36", x)
}

func (v *unidadVista) pregunta(p, d, q M, j, total int) M {
	a := unidadAncla(d)
	t := v.t
	p["id"] = fmt.Sprintf("%s-pregunta-%d", a, j+1)
	p["class"] = unidadSi(v.continua, "cap-preguntas", "cap-tarjeta cap-preguntas")
	p["ariaLabelledby"] = fmt.Sprintf("%s-memoria-%d", a, j)
	p["capsulasDeMemoria"] = t("capsulas.deMemoria")
	vars := M{"n": j + 1, "total": total, "titulo": d["titulo"]}
	if total > 1 {
		p["preguntasLength"] = vista("unidad-47", M{"capsulasPosicion": t("capsulas.posicion", vars)})
	}
	p["H"] = v.encabezado(M{
		"id":       p["ariaLabelledby"],
		"class":    "sr-only",
		"tabindex": "-1",
	}, vista("unidad-48", M{"preguntasLength": t(unidadSi(total > 1, "capsulas.deMemoriaDeN", "capsulas.deMemoriaDe"), vars)}))
	p["dataPregunta"] = q["id"]
	p["dataTipo"] = q["tipo"]
	p["dataCorrecta"] = q["correcta"]
	p["qEnunciado"] = q["enunciado"]
	name := unidadID(v.u, d) + "-" + s(q["id"])
	if q["tipo"] == "opcion" {
		var opciones []any
		for i, o := range cadenas(q["opciones"]) {
			opciones = append(opciones, vista("unidad-50", M{"name": name, "value": i, "o": o}))
		}
		p["qTipo"] = vista("unidad-49", M{"valor": opciones})
		p["qTipo16"] = t("capsulas.laRespuesta")
	} else {
		p["qTipo"] = vista("unidad-51", M{"capsulasTuRespuesta": t("capsulas.tuRespuesta"), "name": name})
		p["qTipo16"] = t("capsulas.respuestaModelo")
	}
	p["capsulasVerRespuesta"] = t("capsulas.verRespuesta")
	p["qRespuesta"] = q["respuesta"]
	p["qExplicacion"] = q["explicacion"]
	return vista("unidad-44", p)
}
