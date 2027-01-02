package sitio

import (
	"fmt"
	"slices"
	"strings"
)

// El script conserva el orden del plan y el de los campos, no el orden alfabético de un mapa.
func (g *grafoPlan) avance(carrera M) string {
	type clase struct {
		ID       string `json:"id"`
		Pasos    int    `json:"pasos"`
		Profunda bool   `json:"profunda,omitempty"`
	}
	type avance struct {
		Ambito   string  `json:"ambito"`
		Total    int     `json:"clasesEnPrograma"`
		Visibles *int    `json:"aLaVista,omitempty"`
		Clases   []clase `json:"clases"`
	}
	materiales := map[string]M{}
	for _, a := range g.nodos {
		if a.material != nil {
			materiales[a.id] = a.material
		}
	}
	var campos []string
	for _, m := range lista(carrera["materias"]) {
		id := s(m["id"])
		material := materiales[id]
		if material == nil {
			continue
		}
		clases := lista(material["clases"])
		datos := avance{Ambito: s(material["ambito"]), Total: len(clases), Clases: []clase{}}
		visibles := len(clases)
		for _, cl := range clases {
			profunda := cl["nivel"] == "profundizar"
			if profunda {
				visibles--
				datos.Visibles = &visibles
			}
			if !si(cl["carpeta"]) {
				continue
			}
			pasos := n(cl["pasos"])
			if detalle := obj(cl["detalle"]); detalle != nil {
				pasos = len(lista(detalle["pasos"]))
			}
			datos.Clases = append(datos.Clases, clase{id + "/" + dos(cl["numero"]), pasos, profunda})
		}
		campos = append(campos, jsonTexto(id)+":"+jsonTexto(datos))
	}
	return "{" + strings.Join(campos, ",") + "}"
}

type grafoVista struct {
	*contexto
	*grafoPlan
	carrera, menos string
}

func (v grafoVista) href(a *grafoNodo) string {
	if a.material != nil {
		return v.url(v.carrera, "tramos", a.id)
	}
	return "#materia-" + a.id
}

func (a *grafoNodo) clase() string {
	if a.material != nil {
		return "con"
	}
	return "sin"
}

func grafoLineas(lineas []string, x, alto int, nombre string) []any {
	var r []any
	dy := 0
	for _, linea := range lineas {
		r = append(r, vista(nombre, M{"x": x, "dy": dy, "t": linea}))
		dy = alto
	}
	return r
}

func (v grafoVista) caja(a *grafoNodo) M {
	t := v.t
	x := a.x + a.ancho/2
	area := grafoAlto
	lineas := grafoCortar(a.titulo, 20, 3)
	clases := []any{"nodo", a.clase()}
	titulo := a.titulo
	d := M{"href": v.href(a), "dataId": a.id, "x": a.x - 4, "y": a.y - 4, "width": a.ancho + 8, "height": grafoAlto + 8,
		"x9": a.x, "y10": a.y, "width11": a.ancho, "height12": grafoAlto, "x13": x}
	if a.nivel != "" {
		nivel := t("correl." + a.nivel)
		titulo += " (" + nivel + ")"
		d["nConNiveles"] = vista("correlatividades-14", M{"x": x, "y": a.y + grafoAlto + 13, "t": nivel})
	}
	var etiqueta, estado string
	if a == v.final {
		clases = append(clases, "final")
		lineas = grafoCortar(a.titulo, 60, 1)
		if len(v.omitidos) == 0 {
			etiqueta = t("correl.etiquetaFinal", M{"t": titulo})
			estado = t("correl.requiereTodas")
		} else {
			etiqueta = t("correl.etiquetaFinalCon", M{"t": titulo, "lista": v.menos, "donde": t("correl.lista")})
			estado = t("correl.requiereTramos", M{"n": len(a.necesita)})
		}
	} else {
		clave := "correl.planificadaSin"
		if a.material != nil {
			clave = "correl.tienePrograma"
			estado = t("correl.verPrograma")
		}
		etiqueta = t("correl.etiqueta", M{"t": titulo, "n": a.paso, "estado": t(clave)})
	}
	if a.material != nil || a == v.final {
		area -= 22
		d["valor"] = vista("correlatividades-13", M{"x": x, "y": a.y + grafoAlto - 12, "nFinal": estado})
	}
	d["clases"], d["ariaLabel"], d["dataEtiqueta"] = clases, etiqueta, etiqueta
	d["y14"] = float64(a.y+area/2+5) - float64((len(lineas)-1)*15)/2
	d["nRenglonesMap"] = grafoLineas(lineas, x, 15, "correlatividades-12")
	return vista("correlatividades-11", d)
}

func (v grafoVista) enlaces(nodos []*grafoNodo, numero int) []any {
	var r []any
	for i, a := range nodos {
		d := M{"href": v.href(a), "titulo": a.titulo}
		if i > 0 {
			d["i"] = ", "
		}
		if numero == 26 || numero == 29 || numero == 35 {
			valor := " (" + v.t("correl."+a.nivel) + ")"
			if numero == 26 {
				d["xTitulo"] = a.titulo
				if i == len(nodos)-1 {
					valor += "."
				}
			}
			d["valor"] = valor
		}
		r = append(r, vista(fmt.Sprintf("correlatividades-%d", numero), d))
	}
	return r
}

func (v grafoVista) relaciones(a *grafoNodo) M {
	t := v.t
	todos := len(v.omitidos) == 0
	d := M{"correlNecesita": t("correl.necesita")}
	if a == v.final {
		if todos {
			d["correlTodasAnteriores"] = t("correl.todasAnteriores")
			return vista("correlatividades-23", d)
		}
		d["nFinal"] = vista("correlatividades-25", M{"correlNoHaceFalta": t("correl.noHaceFalta", M{"n": len(v.omitidos)}), "valor": " ", "noPideMap": v.enlaces(v.omitidos, 26)})
	}
	d["valor"] = " "
	if len(a.necesita) == 0 {
		d["nNecesitaLength"] = t("correl.ninguna")
	} else {
		d["nNecesitaLength"] = v.enlaces(a.necesita, 27)
	}
	if len(a.ayuda) > 0 {
		d["nAyudaLength"] = vista("correlatividades-28", M{"correlAyudaHaber": t("correl.ayudaHaber"), "valor": " ", "nAyudaMap": v.enlaces(a.ayuda, 29)})
	}
	habilita := a.habilita
	if a.nivel != "" {
		habilita = nil
		clave := "correl.salteaRecomendado"
		if a.nivel == "optativo" {
			clave = "correl.salteaOptativo"
		}
		d["nConNiveles"] = vista("correlatividades-30", M{"t": t(clave)})
	} else if len(habilita) == 0 && v.final != nil && a != v.final {
		habilita = []*grafoNodo{v.final}
	}
	if todos || len(habilita) > 0 {
		d["valor6"] = vista("correlatividades-31", M{"correlHabilita": t("correl.habilita"), "valor": " ", "habilita": v.enlaces(habilita, 32)})
	}
	if b := a.junto; b != nil && a.nivel == "" && b.nivel == "" {
		d["nJuntoCon"] = vista("correlatividades-33", M{"correlJunto": t("correl.junto"), "href": v.href(b), "titulo": b.titulo})
	}
	if len(a.opcionales) > 0 {
		d["nSiQueresLength"] = vista("correlatividades-34", M{"correlJuntoSiQueres": t("correl.juntoSiQueres"), "valor": " ", "nSiQueresMap": v.enlaces(a.opcionales, 35)})
	}
	return vista("correlatividades-24", d)
}

func (v grafoVista) materia(a *grafoNodo) M {
	d := M{"id": "materia-" + a.id, "clases": []any{"gufa-correl-materia", a.clase()}, "dataId": a.id, "nBloque": a.bloque, "nFinal": v.relaciones(a)}
	if a.material != nil {
		d["nConContenido"] = vista("correlatividades-18", M{"href": v.href(a), "nTitulo": a.titulo})
	} else {
		d["nConContenido"] = vista("correlatividades-19", M{"nTitulo": a.titulo})
		d["valor"] = vista("correlatividades-20", M{"etiquetaPlanificada": v.t("etiqueta.planificada")})
	}
	if a.nivel != "" {
		d["nConNiveles"] = vista("correlatividades-21", M{"t": v.t("correl." + a.nivel)})
	}
	if a.desde != "" {
		d["comunesHas"] = vista("correlatividades-22", M{"correlComun": v.t("correl.comun", M{"base": a.desde})})
	}
	return vista("correlatividades-17", d)
}

func (v grafoVista) conexiones(d M) {
	var flechas, juntas []any
	vistos := map[[2]string]bool{}
	ayuda := false
	for _, a := range v.nodos {
		if a == v.final {
			continue
		}
		for _, o := range slices.Concat(a.necesita, a.ayuda) {
			if o == v.final {
				continue
			}
			clases := []any{"flecha"}
			if o.nivel != "" {
				ayuda = true
				clases = append(clases, "ayuda")
			}
			flechas = append(flechas, vista("correlatividades-9", M{"clases": clases, "dataDe": o.id, "dataA": a.id, "d": grafoFlecha(o, a)}))
		}
		b := a.junto
		if b == nil || a.nivel != "" || b.nivel != "" {
			continue
		}
		par := [2]string{min(a.id, b.id), max(a.id, b.id)}
		if vistos[par] {
			continue
		}
		vistos[par] = true
		if a.x > b.x {
			a, b = b, a
		}
		juntas = append(juntas, vista("correlatividades-10", M{"dataDe": a.id, "dataA": b.id, "d": grafoJunta(a, b)}))
	}
	d["grafoFlechasMap"], d["grafoJuntasMap"] = flechas, juntas
	if ayuda {
		d["grafoFlechasSome"] = vista("correlatividades-3", M{"correlLeyAyuda": v.t("correl.leyAyuda")})
	}
	if len(v.omitidos) == 0 || len(juntas) > 0 {
		d["valor11"] = vista("correlatividades-4", M{"correlLeyJunta": v.t("correl.leyJunta")})
	}
}

func (c *contexto) vcorrelatividades(p M, slots ...M) M {
	carrera := obj(p["carrera"])
	t := c.t
	g := c.grafoCalcular(carrera)
	v := grafoVista{contexto: c, grafoPlan: g, carrera: s(carrera["id"])}
	var nombres []string
	for _, a := range g.omitidos {
		nombres = append(nombres, a.titulo)
	}
	if l := len(nombres); l == 1 {
		v.menos = nombres[0]
	} else if l > 1 {
		v.menos = t("correl.menosVarios", M{"lista": strings.Join(nombres[:l-1], ", "), "ultimo": nombres[l-1]})
	}
	var carriles, filas, cajas, pasos, secciones []any
	for i, col := range g.carriles {
		lineas := grafoCortar(col.bloque, col.ancho*2/17, 2)
		x := col.x + col.ancho/2
		d := M{"x": x, "y": 28, "cRenglonesMap": grafoLineas(lineas, x, 16, "correlatividades-7")}
		if len(lineas) == 1 {
			d["y"] = 36
		}
		if i%2 == 0 {
			d["i"] = vista("correlatividades-6", M{"x": col.x, "width": col.ancho, "height": g.alto})
		}
		carriles = append(carriles, vista("correlatividades-5", d))
	}
	porPaso := map[int][]any{}
	for _, a := range g.nodos {
		cajas = append(cajas, v.caja(a))
		porPaso[a.paso] = append(porPaso[a.paso], v.materia(a))
	}
	for i, paso := range g.pasos {
		id := fmt.Sprintf("paso-%d", paso)
		nombre := t("correl.paso", M{"n": paso})
		filas = append(filas, vista("correlatividades-8", M{"y": grafoCabecera + i*grafoFila + 56, "correlPaso": nombre}))
		pasos = append(pasos, vista("correlatividades-15", M{"href": "#" + id, "ariaLabel": nombre, "p": paso}))
		secciones = append(secciones, vista("correlatividades-16", M{"id": id, "ariaLabelledby": id, "correlPaso": nombre, "grafoNodos": porPaso[paso]}))
	}
	d := M{"dataCarrera": v.carrera, "correlMapa": t("correl.mapa"), "correlSrMapa": t("correl.srMapa", M{"n": len(g.nodos)}),
		"correlAyuda": t("correl.ayuda"), "valor": " ", "correlSaltar": t("correl.saltar"), "ariaLabel": t("correl.referencias"),
		"correlLeyCon": t("correl.leyCon"), "correlLeySin": t("correl.leySin"), "correlLeyFlecha": t("correl.leyFlecha"),
		"viewBox": fmt.Sprintf("0 0 %d %d", g.ancho, g.alto), "width": g.ancho, "height": g.alto,
		"grafoCarrilesMap": carriles, "grafoFilasMap": filas, "grafoNodosMap": cajas, "correlLista": t("correl.lista"), "correlIrPaso": t("correl.irPaso"),
		"pasosMap": pasos, "pasosMap23": secciones, "jsonEnScript": g.avance(carrera)}
	v.conexiones(d)
	return vista("correlatividades", M{"Pagina": c.vPagina(M{"titulo": t("correl.titulo"), "idioma": p["idioma"], "descripcion": t("correl.descripcion", M{"carrera": carrera["titulo"]})}, M{
		"bajada": vista("correlatividades-1", M{"correlLead": t("correl.lead")}), "default": vista("correlatividades-2", d)})})
}
