package sitio

import (
	"strings"

	"github.com/pathsto/app/internal/modelo"
	"github.com/pathsto/app/internal/textos"
)

func (c *contexto) claseDecision(cl M, pasos []clasePaso) (int, string, M) {
	d := obj(cl["decision"])
	if d == nil {
		return -1, "", nil
	}
	pos := len(pasos)
	for i, x := range pasos {
		if x.paso["tipo"] != "pregunta_previa" && x.paso["tipo"] != "autoevaluacion" {
			pos = i
			break
		}
	}
	for i, x := range pasos {
		if x.paso["id"] != d["paso"] {
			continue
		}
		for _, q := range x.preguntas {
			if q["id"] != d["pregunta"] || q["tipo"] != "opcion" {
				continue
			}
			nombre, op := "clase-9", "clase-10"
			if pos == len(pasos) {
				nombre, op = "clase-36", "clase-37"
			}
			var opciones []any
			for k, o := range cadenas(q["opciones"]) {
				opciones = append(opciones, vista(op, M{"value": k, "enLinea": c.i.Motor.EnLinea(o)}))
			}
			t := c.t
			id := s(q["id"])
			v := M{"dataDecision": "antes-" + id, "dataPregunta": id, "dataPaso": x.paso["id"], "decisionRotulo": t("decision.rotulo"),
				"enLinea": c.i.Motor.EnLinea(s(q["enunciado"])), "decisionAyuda": t("decision.ayuda", M{"n": i + 1}), "decisionOpciones": t("decision.opciones"),
				"decisionOpcionesMap": opciones, "value": "nose", "decisionNoSe": t("decision.noSe")}
			if lang := modelo.IdiomaArchivo(s(cl["dir"]), s(x.paso["archivo"]), c.i.Codigo); lang != c.i.Codigo {
				v["lang"], v["lang7"], v["lang10"] = lang, lang, c.i.Codigo
			}
			return pos, id, vista(nombre, v)
		}
	}
	return -1, "", nil
}

// Conservar los límites del párrafo y la tabla del formato de preguntas publicado.
func (c *contexto) preguntaMD(src string) string {
	html := c.i.Motor.MD(src)
	html = strings.ReplaceAll(html, "<tbody>\n<tr>", "<tbody><tr>")
	html = strings.ReplaceAll(html, "</tbody>\n</table>", "</tbody></table>")
	if strings.Contains(src, " \n\n```") {
		html = strings.ReplaceAll(html, "</p>\n<pre>", " </p>\n<pre>")
	}
	return html
}

func (c *contexto) claseChequeo(cl M, x clasePaso, decision string) M {
	t, idioma, p := c.t, c.i.Codigo, x.paso
	v := M{"autoevConsigna": t("autoev.consigna")}
	if si(p["sin_ia"]) {
		v["valor"] = vista("clase-27", M{"autoevNota": t("autoev.nota")})
	}
	if lang := modelo.IdiomaArchivo(s(cl["dir"]), s(p["archivo"]), idioma); lang != idioma {
		v["lang"] = lang
	}
	var preguntas []any
	for _, q := range x.preguntas {
		r := M{"dataPregunta": q["id"], "dataTipo": q["tipo"], "dataCorrecta": q["correcta"], "md": c.preguntaMD(s(q["enunciado"])),
			"lang": idioma, "autoevResponder": t("autoev.responder"), "md9": c.preguntaMD(s(q["explicacion"]))}
		if q["tipo"] == "opcion" {
			var opciones []any
			for k, o := range cadenas(q["opciones"]) {
				opciones = append(opciones, vista("clase-30", M{"name": s(p["id"]) + "-" + s(q["id"]), "value": k, "enLinea": c.i.Motor.EnLinea(o)}))
			}
			r["qTipo"] = vista("clase-29", M{"valor": opciones})
		} else {
			r["qTipo"] = vista("clase-31", M{"placeholder": t("autoev.placeholder"), "lang": idioma})
		}
		if decision != "" && q["id"] == decision {
			r["decision"] = vista("clase-32", M{"lang": idioma})
		}
		if si(q["respuesta_modelo"]) {
			r["qRespuesta_modelo"] = vista("clase-33", M{"lang": idioma, "autoevModelo": t("autoev.modelo"), "md": c.preguntaMD(s(q["respuesta_modelo"]))})
		}
		if q["tipo"] == "abierta" {
			r["qTipo10"] = vista("clase-34", M{"lang": idioma, "autoevComparada": t("autoev.comparada"), "autoevBien": t("autoev.bien"), "autoevAMedias": t("autoev.aMedias"), "autoevMal": t("autoev.mal")})
		}
		preguntas = append(preguntas, vista("clase-28", r))
	}
	v["preguntas"] = preguntas
	return vista("clase-26", v)
}

func claseTituloFicha(f M) any {
	if f["titulo"] != nil {
		return f["titulo"]
	}
	return f["url"]
}

func (c *contexto) claseRecurso(x clasePaso, f M) M {
	p, t := x.paso, c.t
	props := M{"ficha": f, "idioma": c.i.Codigo, "completa": true, "desde": p["desde"], "hasta": p["hasta"], "minutos": x.minutos}
	v := M{"href": f["url"], "hreflang": f["idioma"], "ficha": claseTituloFicha(f), "FichaRecurso": c.vFichaRecurso(props),
		"recursoParaQue": t("recurso.paraQue"), "enLinea": c.i.Motor.EnLinea(s(p["para_que"])), "Video": c.vVideo(props)}
	if tramo, entero := claseTramo(props, c.i.Codigo); tramo != "" && !entero {
		v["tramo"] = vista("clase-15", M{"mayuscula": claseMayuscula(tramo)})
	}
	if si(p["transcripcion"]) {
		v["valor"] = vista("clase-16", M{"videoAlternativa": t("video.alternativa"), "md": c.i.Motor.MD(s(p["transcripcion"]))})
	}
	return vista("clase-14", v)
}
func (c *contexto) clasePractica(m, cl, p M) M {
	t := c.t
	v := M{"Md": c.vMd(c.claseDocumento(m, cl, s(p["archivo"]), ""))}
	if lab := s(p["lab"]); lab != "" {
		link := M{"materiaRuta": m["ruta"], "s": lab}
		nombre := "clase-20"
		if si(m["repo"]) {
			nombre = "clase-19"
			link["href"] = claseRepo(m, lab)
		}
		verifica := strings.Split(s(p["verifica"]), "/")
		v["pLab"] = vista("clase-18", M{"practicaLab": t("practica.lab"), "valor": " ", "linkRepo": vista(nombre, link), "practicaEnRepo": t("practica.enRepo"), "s": verifica[len(verifica)-1]})
	}
	if si(p["entrega"]) {
		entrega := M{"practicaResultado": t("practica.resultado"), "placeholder": t("practica.placeholder"), "t": t("boton.guardarSeguir")}
		if si(p["solucion"]) {
			entrega["t"] = t("boton.guardarSolucion")
			entrega["pSolucion"] = c.claseLugar(m, cl, p)
		}
		v["valor"] = vista("clase-21", entrega)
	} else {
		v["valor"] = vista("clase-23", M{"botonLaHice": t("boton.laHice")})
	}
	return vista("clase-17", v)
}

func (c *contexto) clasePasos(v, m, cl M, fichas map[string]M, pasos []clasePaso) {
	t := c.t
	pos, pregunta, decision := c.claseDecision(cl, pasos)
	var barra, cuerpo, indice []any
	agregarDecision := func() {
		indice = append(indice, vista("clase-38", M{"href": "#decision", "xNumero": vista("clase-40", M{}), "enLinea": c.i.Motor.EnLinea(t("decision.rotulo"))}))
	}
	for i, x := range pasos {
		p := x.paso
		id := "paso-" + s(p["id"])
		barra = append(barra, vista("clase-7", M{"dataPaso": p["id"], "style": "flex-grow: " + s(x.minutos)}))
		a := M{"id": id, "dataPaso": p["id"], "dataTipo": p["tipo"], "dataI": i, "dataMin": x.minutos, "dataTipoNombre": x.tipo,
			"dataTitulo": sinFormato(x.titulo), "dataBloque": sinFormato(x.bloque), "ariaLabelledby": id + "-titulo",
			"recorridoPasoDe": t("recorrido.pasoDe", M{"i": i + 1, "n": len(pasos)}), "enLinea": c.i.Motor.EnLinea(x.bloque), "id12": id + "-titulo", "tipo": x.tipo,
			"enLinea14": c.i.Motor.EnLinea(x.titulo), "cantidad": x.cantidad, "pasoDuraUnos": t("paso.duraUnos"), "duracion": textos.Duracion(float64(x.minutos)), "id18": id + "-cuerpo"}
		if pos == i {
			agregarDecision()
			a["conDecision"] = decision
		}
		indice = append(indice, vista("clase-38", M{"href": "#" + id, "xNumero": vista("clase-39", M{"xNumero": i + 1}), "enLinea": c.i.Motor.EnLinea(x.titulo), "xCantidad": x.cantidad}))
		switch p["tipo"] {
		case "pregunta_previa":
			previa := M{"enLinea": c.i.Motor.EnLinea(s(p["texto"])), "placeholder": t("previa.placeholder"), "botonGuardarSeguir": t("boton.guardarSeguir")}
			if si(p["sin_ia"]) {
				previa["valor"] = vista("clase-12", M{"previaNota": t("previa.nota")})
			}
			a["pTipo"] = vista("clase-11", previa)
		case "lectura":
			doc := c.claseDocumento(m, cl, s(p["archivo"]), s(p["id"]))
			a["pTipo20"] = vista("clase-13", M{"dataMin": x.minutos, "dataLang": doc["idioma"], "Md": c.vMd(doc)})
		case "recurso":
			a["pTipo21"] = c.claseRecurso(x, fichas[s(p["ref"])])
		case "practica":
			a["pTipo22"] = c.clasePractica(m, cl, p)
		case "error_plantado":
			errorPaso := M{"Md": c.vMd(c.claseDocumento(m, cl, s(p["archivo"]), "")), "errorEncontraste": t("error.encontraste"), "placeholder": t("error.placeholder"), "botonGuardarSolucion": t("boton.guardarSolucion"), "lugarSolucion": c.claseLugar(m, cl, p)}
			if si(p["pista"]) {
				errorPaso["pPista"] = vista("clase-25", M{"errorPista": t("error.pista"), "enLinea": c.i.Motor.EnLinea(s(p["pista"]))})
			}
			a["pTipo23"] = vista("clase-24", errorPaso)
		case "autoevaluacion":
			a["pTipo24"] = c.claseChequeo(cl, x, pregunta)
		case "entrega":
			texto, lang := modelo.LeerMd(s(cl["dir"]), s(p["plantilla"]), c.i.Codigo)
			a["pTipo25"] = vista("clase-35", M{"entregaIntro": t("entrega.intro"), "lang": lang, "texto": texto, "entregaBoton": t("entrega.boton")})
		}
		cuerpo = append(cuerpo, vista("clase-8", a))
	}
	if pos == len(pasos) {
		agregarDecision()
		v["decision"] = decision
	}
	v["enOrdenMap"], v["enOrdenMap16"], v["indiceMap"] = barra, cuerpo, indice
}
