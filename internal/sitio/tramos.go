package sitio

import (
	"cmp"
	"math"
	"strings"

	"github.com/pathsto/app/internal/textos"
)

var tramoEscapar = strings.NewReplacer("&", "&amp;", "<", "&lt;", ">", "&gt;", `"`, "&quot;")

func (c *contexto) tramoComun(m M) M {
	var enlaces []string
	for _, carrera := range c.i.Carreras {
		for _, ref := range lista(carrera["materias"]) {
			if ref["id"] == m["id"] && ref["desde"] == obj(m["comun"])["repo"] {
				href := c.url(s(carrera["id"]), "tramos", s(m["id"]))
				enlaces = append(enlaces, `<a href="`+tramoEscapar.Replace(href)+`">`+tramoEscapar.Replace(s(carrera["titulo"]))+"</a>")
				break
			}
		}
	}
	return vista("Tramo-19", M{"comun": c.t("materia.comun", M{"carreras": textos.EnLista(c.i.Codigo, enlaces)})})
}

func (c *contexto) tramoRotulos(m M, lugar, visibles int) string {
	clases := lista(m["clases"])
	rotulo := func(cantidad int, horas any, ocultas bool) string {
		var partes []string
		if lugar > 0 {
			partes = append(partes, c.t("materia.numero", M{"n": lugar}))
		}
		if ocultas && cantidad == 0 {
			partes = append(partes, c.t("profundizar.tramoCorto"))
		} else {
			partes = append(partes, c.t("materia.clasesN", M{"n": cantidad}))
		}
		if si(horas) {
			partes = append(partes, c.t("materia.horasCorto", M{"n": horas}))
		}
		return tramoEscapar.Replace(strings.Join(partes, " · "))
	}
	completo := rotulo(len(clases), m["horas"], false)
	if visibles == len(clases) {
		return completo
	}
	horas := 0
	if visibles > 0 && si(m["horas"]) {
		total, ok := m["horas"].(float64)
		if !ok {
			total = float64(n(m["horas"]))
		}
		menos := 0.0
		for _, x := range clases {
			if !tramoProfunda(x) {
				continue
			}
			if min := obj(x["detalle"])["minutos"]; min != nil {
				menos += float64(n(min))
			} else {
				menos += total * 60 / float64(len(clases))
			}
		}
		horas = max(1, int(math.Round(total-menos/60)))
	}
	return `<span class="con-profundizar">` + completo + `</span><span class="sin-profundizar">` + rotulo(visibles, horas, true) + "</span>"
}

func (c *contexto) tramoPrevias(camino, id string) (int, []M) {
	plan := c.tramoPlan(camino)
	for j, ref := range plan.orden {
		if ref["id"] != id {
			continue
		}
		var previas []M
		for _, req := range cadenas(ref["requiere"]) {
			titulo, ok := plan.titulos[req]
			if !ok {
				continue
			}
			x := M{"titulo": titulo}
			if m := plan.material[req]; m != nil {
				x["titulo"] = cmp.Or(s(m["titulo"]), titulo)
				x["href"] = c.url(camino, "tramos", req)
				x["entender"] = m["entender"]
			}
			previas = append(previas, x)
		}
		return j + 1, previas
	}
	return 0, nil
}

func (c *contexto) vTramo(p M, slots ...M) M {
	m := obj(p["materia"])
	idioma, camino, id := c.i.Codigo, s(m["carrera"]), s(m["id"])
	clases := lista(m["clases"])
	visibles := 0
	var primera, primeraVisible M
	var objetivos []M
	for _, x := range clases {
		if !tramoProfunda(x) {
			visibles++
		}
		if !si(x["carpeta"]) {
			continue
		}
		if primera == nil {
			primera = x
		}
		if primeraVisible == nil && !tramoProfunda(x) {
			primeraVisible = x
		}
		for _, texto := range cadenas(obj(x["detalle"])["objetivos"]) {
			o := M{"texto": texto}
			if tramoProfunda(x) {
				o["class"] = "con-profundizar"
			}
			objetivos = append(objetivos, o)
		}
	}
	lugar, previas := c.tramoPrevias(camino, id)
	bajada := M{"materiaObjetivo": m["objetivo"]}
	if si(m["objetivo_con_niveles"]) {
		bajada["materiaObjetivo_con_niveles"] = vista("Tramo-2", M{"materiaObjetivo_con_niveles": m["objetivo_con_niveles"]})
	}
	v := M{"recorridoTramoClases": c.t("recorridoTramo.clases"), "AvisoIdioma": c.tramoAviso(m, "recursos.json"),
		"TresPreguntas": c.vTresPreguntas(M{"preguntas": m, "idioma": idioma, "correlativas": previas, "objetivos": objetivos, "estilo": "tramo"}),
		"Foro":          c.vForo(M{"idioma": idioma, "ambito": m["ambito"], "materia": id})}
	fuentes := map[string]bool{}
	for _, r := range lista(m["recursos"]) {
		fuentes[s(r["url"])] = true
	}
	if len(fuentes) > 0 {
		v["fuentes"] = vista("Tramo-5", M{"href": c.url(camino, "tramos", id, "bibliografia"), "recorridoTramoBibliografia": c.t("recorridoTramo.bibliografia"), "recorridoTramoFuentes": c.t("recorridoTramo.fuentes", M{"n": len(fuentes)})})
	}
	if profundas := len(clases) - visibles; profundas > 0 {
		v["profundas"] = vista("Tramo-6", M{"FiltroProfundizar": c.vFiltroProfundizar(M{"idioma": idioma, "camino": camino, "n": profundas, "donde": "tramo"})})
	}
	if primera == nil {
		v["valor"] = vista("Tramo-7", M{"materiaSinClases": c.t("materia.sinClases")})
	} else if primeraVisible == nil {
		clave := "profundizar.tramoOculto"
		if visibles > 0 {
			clave = "profundizar.soloPlan"
		}
		v["escritasLength"] = vista("Tramo-8", M{"t": c.t(clave), "MostrarProfundizar": c.vMostrarProfundizar(M{"idioma": idioma, "camino": camino, "foco": "#profundizar input"})})
	} else {
		primera = primeraVisible
	}
	v["tramosMap"] = c.tramoUnidades(m, primera)
	if si(m["comun"]) {
		v["comun"] = c.tramoComun(m)
	}
	c.tramoEvaluacion(v, m, primera != nil)
	return vista("Tramo", M{"Pagina": c.vPagina(M{"titulo": m["titulo"], "idioma": idioma, "ancho": "lectura", "rotulo": c.tramoRotulos(m, lugar, visibles), "descripcion": m["objetivo"]}, M{"bajada": vista("Tramo-1", bajada), "default": vista("Tramo-3", v)})})
}

func (c *contexto) tramoRango(xs []M) string {
	if len(xs) == 1 {
		return c.t("rango.una", M{"n": xs[0]["numero"]})
	}
	var numeros []string
	seguidas := true
	for j, x := range xs {
		numeros = append(numeros, s(x["numero"]))
		if j > 0 && n(x["numero"]) != n(xs[j-1]["numero"])+1 {
			seguidas = false
		}
	}
	if seguidas {
		return c.t("rango.seguidas", M{"a": xs[0]["numero"], "b": xs[len(xs)-1]["numero"]})
	}
	return c.t("rango.lista", M{"lista": strings.Join(numeros, ", ")})
}

func (c *contexto) tramoUnidades(m, primera M) []any {
	type grupo struct {
		desafio M
		clases  []M
	}
	porClase := map[int]*grupo{}
	for _, d := range lista(m["desafios"]) {
		g := &grupo{desafio: d}
		for _, num := range cadenas(d["clases"]) {
			if porClase[n(num)] == nil {
				porClase[n(num)] = g
			}
		}
	}
	// Cada desafío aparece al encontrar su primera clase; las sueltas contiguas comparten lista.
	var grupos []*grupo
	for _, x := range lista(m["clases"]) {
		g := porClase[n(x["numero"])]
		if g == nil {
			if len(grupos) > 0 && grupos[len(grupos)-1].desafio == nil {
				g = grupos[len(grupos)-1]
			} else {
				g = &grupo{}
			}
		}
		if len(g.clases) == 0 {
			grupos = append(grupos, g)
		}
		g.clases = append(g.clases, x)
	}
	var salida []any
	for _, g := range grupos {
		nombre := "Tramo-18"
		if g.desafio != nil {
			nombre = "Tramo-11"
		}
		var filas []any
		for _, x := range g.clases {
			clase := c.vClaseDelPlan(M{"materia": m, "clase": x, "primera": x["numero"] == primera["numero"], "idioma": c.i.Codigo, "idiomas": c.tramoIdiomas(x)})
			filas = append(filas, vista(nombre, M{"ClaseDelPlan": clase}))
		}
		if g.desafio == nil {
			salida = append(salida, vista("Tramo-17", M{"trClasesMap": filas}))
		} else {
			salida = append(salida, c.tramoUnidad(m, g.desafio, g.clases, filas))
		}
	}
	return salida
}

func (c *contexto) tramoUnidad(m, d M, clases []M, filas []any) M {
	num := d["numero"]
	id := "unidad-" + s(num)
	det := obj(d["detalle"])
	v := M{"ariaLabelledby": id, "id": id, "materiaUnidad": c.t("materia.unidad", M{"n": num}), "trClasesMap": filas,
		"class": "fila gufa-unidad-desafio " + tramoEstado(det != nil), "trDesafioNumero": num, "materiaDesafio": c.t("materia.desafio", M{"n": num})}
	var visibles []M
	for _, x := range clases {
		if !tramoProfunda(x) {
			visibles = append(visibles, x)
		}
	}
	rango := c.tramoRango(clases)
	v["trClasesSome"] = rango
	if len(visibles) < len(clases) {
		breve := c.t("profundizar.unidad")
		if len(visibles) > 0 {
			breve = c.tramoRango(visibles)
		}
		v["trClasesSome"] = vista("Tramo-10", M{"rango": rango, "visibles": breve})
	}
	if det != nil {
		v["trEscrito"] = vista("Tramo-12", M{"href": c.url(s(m["carrera"]), "tramos", s(m["id"]), "desafios", dos(num)), "trDesafioTitulo": d["titulo"]})
		v["trEscrito9"] = vista("Tramo-14", M{"alrededor": textos.Alrededor(n(det["minutos"]), c.i.T)})
		if det["estado"] != "publicada" {
			v["trEscrito11"] = vista("Tramo-16", M{"t": c.t("estado." + cmp.Or(s(det["estado"]), "borrador"))})
		}
	} else {
		v["trEscrito"] = vista("Tramo-13", M{"trDesafioTitulo": d["titulo"]})
		v["valor"] = vista("Tramo-15", M{"etiquetaPorEscribir": c.t("etiqueta.porEscribir")})
	}
	return vista("Tramo-9", v)
}
