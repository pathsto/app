package sitio

import (
	"strings"

	"github.com/pathsto/app/internal/modelo"
)

func (c *contexto) vCapsulasDibujos(p M, slots ...M) M {
	v := M{}
	if !si(p["lecciones"]) {
		v["valor"] = vista("CapsulasDibujos-1", M{})
		v["valor1"] = vista("CapsulasDibujos-2", M{})
	}
	return vista("CapsulasDibujos", v)
}

func (c *contexto) vRecorridoElegido(p M, slots ...M) M {
	return vista("RecorridoElegido", M{"valor": M{"clave": "gufa-recorrido-" + s(p["curso"])}})
}

func (c *contexto) vSeguir(p M, slots ...M) M {
	flecha := "→"
	if strings.HasPrefix(s(p["href"]), "#") {
		flecha = "↓"
	}
	v := M{"clases": []any{"seguir", p["class"]}, "href": p["href"], "traductor": c.t("capsulas.siguiente"), "que": p["que"], "hrefStartsWith": flecha}
	if hecho := obj(p["hecho"]); hecho != nil {
		v["dataCierres"] = jsonTexto(hecho["grupos"])
		v["dataHecho"] = hecho["que"]
	}
	return vista("Seguir", v)
}

func (c *contexto) vRecorridoAtajo(p M, slots ...M) M {
	t := modelo.TextosCurso(c.i, obj(p["curso"])).T
	v := M{
		"ariaLabel":    t("atajos.plan"),
		"href":         p["plan"],
		"atajosPlan":   t("atajos.plan"),
		"atajosPlanDe": t("atajos.planDe", M{"titulo": p["titulo"]}),
		"dataComienzo": p["aca"],
		"aca":          p["aca"],
	}
	partes := lista(p["partes"])
	if len(partes) == 0 {
		return vista("RecorridoAtajo", v)
	}
	v["ariaLabel"] = t("atajos.contenidos")
	panel := M{"contenidosBoton": t("contenidos.boton")}
	if si(p["rotulo"]) {
		panel["rotulo"] = vista("RecorridoAtajo-2", M{"rotulo": p["rotulo"]})
	}
	sufijo := map[string]string{"lectura": "", "practica": "-practica", "solucion": "-solucion", "memoria": "-pregunta-1"}
	var filas []any
	for _, parte := range partes {
		ancla := "#" + s(parte["ancla"])
		fila := M{"dataParte": parte["id"], "href": parte["href"], "pNumero": parte["numero"], "pTitulo": parte["titulo"], "atajosLeida": t("atajos.leida")}
		if parte["href"] == nil {
			fila["href"] = ancla
		}
		if !si(parte["href"]) {
			var enlaces []any
			for _, sec := range cadenas(parte["secciones"]) {
				enlaces = append(enlaces, vista("RecorridoAtajo-5", M{"href": ancla + sufijo[sec], "dataSeccion": sec, "t": t("atajos.secciones." + sec)}))
			}
			fila["valor"] = vista("RecorridoAtajo-4", M{"pSeccionesMap": enlaces})
		}
		filas = append(filas, vista("RecorridoAtajo-3", fila))
	}
	panel["partesMap"] = filas
	if avance, ok := p["conAvance"]; !ok || si(avance) {
		panel["conAvance"] = vista("RecorridoAtajo-6", M{
			"max":              len(partes),
			"ariaLabel":        t("capsulas.progresoNombre"),
			"capsulasProgreso": t("capsulas.progreso", M{"n": 0, "total": len(partes)}),
		})
	}
	v["partesLength"] = vista("RecorridoAtajo-1", panel)
	return vista("RecorridoAtajo", v)
}

func (c *contexto) cursoDatosRepaso(curso M, url, entrar string) string {
	t := modelo.TextosCurso(c.i, curso).T
	type entrada struct {
		ID           any `json:"id"`
		Version      any `json:"version"`
		SinPreguntas any `json:"sinPreguntas,omitempty"`
	}
	catalogo := []entrada{}
	for _, k := range modelo.CatalogoCurso(c.i, curso) {
		catalogo = append(catalogo, entrada{k["id"], k["version"], k["sinPreguntas"]})
	}
	type etiquetas struct {
		Bien            string `json:"bien"`
		Mal             string `json:"mal"`
		LaRespuesta     string `json:"laRespuesta"`
		RespuestaModelo string `json:"respuestaModelo"`
		Elegi           string `json:"elegi"`
		EscribiAlgo     string `json:"escribiAlgo"`
		Anotado         string `json:"anotado"`
		Repaso          string `json:"repaso"`
		RepasoVolver    string `json:"repasoVolver"`
		Progreso        string `json:"progreso"`
		Comprobar       string `json:"comprobar"`
		VerRespuesta    string `json:"verRespuesta"`
		TuRespuesta     string `json:"tuRespuesta"`
		ComoTeFue       string `json:"comoTeFue"`
		LaSabia         string `json:"laSabia"`
		NoDelTodo       string `json:"noDelTodo"`
	}
	datos := struct {
		Curso       any       `json:"curso"`
		Repaso      any       `json:"repaso"`
		Preguntas   string    `json:"preguntas"`
		Entrar      string    `json:"entrar"`
		Catalogo    []entrada `json:"catalogo"`
		SoloRepaso  bool      `json:"soloRepaso"`
		Textos      etiquetas `json:"textos"`
		RepasoDe    M         `json:"repasoDe"`
		ProgresoAca M         `json:"progresoAca"`
	}{
		Curso: curso["id"], Repaso: obj(curso["banco"])["repaso"], Preguntas: url + "preguntas.json", Entrar: entrar, Catalogo: catalogo, SoloRepaso: true,
		Textos: etiquetas{
			Bien:            t("capsulas.bien"),
			Mal:             t("capsulas.mal"),
			LaRespuesta:     t("capsulas.laRespuesta"),
			RespuestaModelo: t("capsulas.respuestaModelo"),
			Elegi:           t("capsulas.elegi"),
			EscribiAlgo:     t("capsulas.escribiAlgo"),
			Anotado:         t("capsulas.anotado"),
			Repaso:          t("capsulas.repaso"),
			RepasoVolver:    t("capsulas.repasoVolver"),
			Progreso:        t("capsulas.progreso"),
			Comprobar:       t("capsulas.comprobar"),
			VerRespuesta:    t("capsulas.verRespuesta"),
			TuRespuesta:     t("capsulas.tuRespuesta"),
			ComoTeFue:       t("capsulas.comoTeFue"),
			LaSabia:         t("capsulas.laSabia"),
			NoDelTodo:       t("capsulas.noDelTodo"),
		},
		RepasoDe: M{"one": t("capsulas.repasoDe", M{"n": 1, "titulo": "{titulo}"}), "other": t("capsulas.repasoDe", M{"n": "{n}", "titulo": "{titulo}"})},
		ProgresoAca: M{
			"one":   t("capsulas.progresoAca", M{"n": 1, "aca": "{aca}", "total": "{total}"}),
			"other": t("capsulas.progresoAca", M{"n": "{n}", "aca": "{aca}", "total": "{total}"}),
		},
	}
	return jsonTexto(datos)
}

func (c *contexto) vrepaso(p M, slots ...M) M {
	curso := obj(p["curso"])
	t := modelo.TextosCurso(c.i, curso).T
	url := c.url(s(curso["coleccion"]), s(curso["id"]))
	entrar := c.url("mi-avance") + "#guardar"
	nombre := t("capsulas.repasoTitulo")
	titulo := nombre + " · " + s(curso["titulo"])
	pagina := M{
		"titulo":        titulo,
		"tituloPestana": titulo + " · Paths To",
		"idioma":        c.i.Codigo,
		"descripcion":   curso["descripcion"],
		"cabecera":      false,
		"ancho":         "lectura",
		"sinVecinas":    true,
	}
	v := M{
		"JSONStringify":        c.cursoDatosRepaso(curso, url, entrar),
		"capsulasRepaso":       t("capsulas.repaso"),
		"capsulasRepasoVolver": t("capsulas.repasoVolver"),
	}
	cuerpo := M{
		"capsulasSesion": t("capsulas.sesion"), "href": entrar, "capsulasEntrar": t("capsulas.entrar"), "Dibujos": c.vCapsulasDibujos(M{}),
		"capsulasRepasoTitulo": nombre, "capsulasRepasoBajada": t("capsulas.repasoBajada"), "capsulasSinRepasos": t("capsulas.sinRepasos"), "capsulasRepasoSinJs": t("capsulas.repasoSinJs"),
		"capsulasConRepasos": t("capsulas.conRepasos"), "capsulasFinBajada": t("capsulas.finBajada"),
	}
	etiqueta := ""
	if curso["coleccion"] == "atajos" {
		etiqueta = "div"
		pagina["ancho"] = "sitio"
		pagina["migas"] = []M{{"texto": t("atajos.titulo"), "href": c.url("atajos")}, {"texto": curso["titulo"], "href": url}, {"texto": nombre}}
		v["dataAtajo"] = true
		v["atajo"] = vista("repaso-2", M{"Recorrido": c.vRecorridoAtajo(M{"curso": curso, "idioma": c.i.Codigo, "titulo": curso["titulo"], "plan": url, "aca": nombre})})
		seguir := M{"Seguir": c.vSeguir(M{"idioma": c.i.Codigo, "href": url, "que": t("atajos.planDe", M{"titulo": curso["titulo"]})})}
		cuerpo["atajo"] = vista("repaso-5", seguir)
		cuerpo["atajo11"] = vista("repaso-7", seguir)
	} else {
		v["atajo"] = vista("repaso-3", M{"ariaLabel": nombre, "href": url, "cursoTitulo": curso["titulo"], "capsulasRepasoTitulo": nombre})
		enlace := M{"href": url, "capsulasSeguirLeyendo": t("capsulas.seguirLeyendo")}
		cuerpo["atajo"] = vista("repaso-6", enlace)
		cuerpo["atajo11"] = vista("repaso-8", enlace)
	}
	v["Cuerpo"] = elemento(etiqueta, M{"class": "cap-cuerpo"}, M{"default": vista("repaso-4", cuerpo)})
	return vista("repaso", M{"Pagina": c.vPagina(pagina, M{"default": vista("repaso-1", v)})})
}
