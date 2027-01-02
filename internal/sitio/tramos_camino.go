package sitio

import (
	"cmp"
	"math"
	"path/filepath"
	"regexp"
	"slices"
	"strings"

	"github.com/pathsto/app/internal/md"
	"github.com/pathsto/app/internal/modelo"
)

type tramoPlan struct {
	carrera  M
	orden    []M
	titulos  map[string]string
	material map[string]M
}

func (c *contexto) tramoPlan(id string) tramoPlan {
	p := tramoPlan{titulos: map[string]string{}, material: map[string]M{}}
	for _, carrera := range c.i.Carreras {
		if carrera["id"] == id {
			p.carrera = carrera
			break
		}
	}
	p.orden = slices.Clone(lista(p.carrera["materias"]))
	numero := func(m M) int {
		if m["numero"] == nil {
			return math.MaxInt
		}
		return n(m["numero"])
	}
	slices.SortStableFunc(p.orden, func(a, b M) int {
		return cmp.Or(cmp.Compare(n(a["paso"]), n(b["paso"])), cmp.Compare(numero(a), numero(b)))
	})
	for _, x := range p.orden {
		p.titulos[s(x["id"])] = s(x["titulo"])
	}
	for _, m := range c.i.Materias {
		if m["carrera"] == id {
			p.material[s(m["id"])] = m
		}
	}
	return p
}

func (c *contexto) tramoRequisitos(plan tramoPlan, j int) string {
	req := cadenas(plan.orden[j]["requiere"])
	if len(req) == 0 {
		return " · " + c.t("recorridoTramo.entrada")
	}
	if j > 1 && len(req) == j && !slices.ContainsFunc(plan.orden[:j], func(x M) bool { return !slices.Contains(req, s(x["id"])) }) {
		return c.t("inicio.necesitaTodas")
	}
	var nombres []string
	for _, id := range req {
		nombres = append(nombres, cmp.Or(plan.titulos[id], id))
	}
	return c.t("inicio.necesita", M{"lista": strings.Join(nombres, ", ")})
}

func (c *contexto) tramoFila(plan tramoPlan, j, total, visibles int, siguiente bool) M {
	ref := plan.orden[j]
	id := s(ref["id"])
	m := plan.material[id]
	req := c.tramoRequisitos(plan, j)
	v := M{"clases": []any{"fila", "gufa-camino-tramo", tramoEstado(m != nil), M{"siguiente": siguiente}}, "dataTramo": id,
		"clases3": []any{"num", M{"sol": total > 0}}, "i": j + 1, "inicioTramoN": c.t("inicio.tramoN", M{"n": j + 1}),
		"inicioSeguiPorAca": c.t("inicio.seguiPorAca"), "inicioTramoHecho": c.t("inicio.tramoHecho")}
	if siguiente {
		v["ariaCurrent"] = "step"
	}
	if m != nil {
		v["escritasHas"] = vista("Camino-9", M{"href": c.url(s(plan.carrera["id"]), "tramos", id), "mTitulo": ref["titulo"]})
		if total == 0 {
			v["escritasHas10"] = vista("Camino-12", M{"inicioSinClases": c.t("inicio.sinClases")})
		}
		if si(m["objetivo"]) {
			v["objetivosGet"] = vista("Camino-13", M{"objetivosGet": m["objetivo"]})
		}
	} else {
		v["escritasHas"] = vista("Camino-10", M{"mTitulo": ref["titulo"]})
		v["valor"] = vista("Camino-11", M{"etiquetaPlanificada": c.t("etiqueta.planificada")})
	}
	if total == 0 {
		req = strings.TrimPrefix(req, " · ")
	} else {
		cuenta := c.t("inicio.clasesDeMateria", M{"n": total})
		v["publicadas"] = cuenta
		if visibles < total {
			breve := c.t("profundizar.tramoCorto")
			if visibles > 0 {
				breve = c.t("inicio.clasesDeMateria", M{"n": visibles})
			}
			v["publicadas"] = vista("Camino-14", M{"inicioClasesDeMateria": cuenta, "visibles": breve})
		}
	}
	v["conClases"] = req
	if otro := s(ref["junto_con"]); otro != "" {
		v["mJunto_con"] = c.t("inicio.juntoCon", M{"m": cmp.Or(plan.titulos[otro], otro)})
	}
	return vista("Camino-8", v)
}

// El orden de inserción de las clases también desempata avances con la misma fecha.
func tramoObjeto(pares []string) string { return "{" + strings.Join(pares, ",") + "}" }

func tramoJSON(v any) string {
	switch x := v.(type) {
	case M:
		var pares []string
		claves := []string{"ambito", "clasesEnPrograma", "clases", "profundizar", "conNiveles", "evaluacion", "anteriores", "terminados", "revertidas"}
		switch {
		case x["armado"] != nil:
			claves = []string{"armado", "clases", "programa", "nuevos", "optativas", "evaluacion"}
		case x["verdaderoFalso"] != nil:
			claves = []string{"verdaderoFalso", "pares", "criterios", "esenciales", "clases", "todas", "fuera", "posiciones"}
		case x["caso"] != nil:
			claves = []string{"caso", "variante", "consigna_incierta"}
		case x["logrado"] != nil:
			claves = []string{"logrado", "destacado"}
		case x["versiones"] != nil:
			claves = []string{"sin_version", "versiones"}
		case x["version"] != nil:
			claves = []string{"version", "ids", "criterios", "esenciales", "pares", "prueba", "profundizar", "clases", "cubria"}
		case x["aprueba"] != nil:
			claves = []string{"total", "aprueba", "minimo_por_criterio", "criterios", "sorteados", "clases"}
		}
		var extras []string
		for k := range x {
			if !slices.Contains(claves, k) {
				extras = append(extras, k)
			}
		}
		slices.Sort(extras)
		for _, k := range append(claves, extras...) {
			if val, ok := x[k]; ok {
				pares = append(pares, jsonTexto(k)+":"+tramoJSON(val))
			}
		}
		return tramoObjeto(pares)
	case []M:
		var partes []string
		for _, a := range x {
			partes = append(partes, tramoJSON(a))
		}
		return "[" + strings.Join(partes, ",") + "]"
	case []any:
		partes := make([]string, len(x))
		for j, a := range x {
			partes[j] = tramoJSON(a)
		}
		return "[" + strings.Join(partes, ",") + "]"
	}
	return jsonTexto(v)
}

func tramoAvance(m M) string {
	v := M{}
	for _, k := range []string{"ambito", "clasesEnPrograma", "profundizar", "conNiveles", "evaluacion", "anteriores", "terminados", "revertidas"} {
		if m[k] != nil {
			v[k] = m[k]
		}
	}
	clases := []any{}
	for _, x := range lista(m["clases"]) {
		clases = append(clases, []any{x["numero"], x["pasos"]})
	}
	v["clases"] = clases
	return tramoJSON(v)
}

func (c *contexto) tramoTitulos(m M) map[int]bool {
	titulos := map[int]bool{}
	ruta := filepath.Join(s(m["dir"]), s(m["archivo"]))
	if c.i.Prefijo != "" {
		ruta = md.RutaTraduccion(ruta, c.i.Codigo)
	}
	if tramoExiste(ruta) {
		clases := tramoLeer(ruta)["clases"]
		for _, x := range lista(clases) {
			titulos[n(x["numero"])] = strings.TrimSpace(s(x["titulo"])) != ""
		}
		for k, x := range obj(clases) {
			titulos[n(k)] = strings.TrimSpace(s(obj(x)["titulo"])) != ""
		}
	}
	return titulos
}

var tramoH1 = regexp.MustCompile(`^\s*# .*\n`)

func (c *contexto) vCamino(p M, slots ...M) M {
	id := s(obj(p["carrera"])["id"])
	plan := c.tramoPlan(id)
	carrera := plan.carrera
	idioma := c.i.Codigo
	objetivo := carrera["objetivo"]
	if objetivo == nil {
		objetivo = carrera["descripcion"]
	}
	avance := map[string]M{}
	for _, x := range modelo.PlanConAvance(c.i, carrera) {
		avance[s(x["id"])] = x
	}
	var filas []any
	var nombres, tramos []string
	ocultas := []string{}
	profundas := 0
	primera, visible := "", ""
	for j, ref := range plan.orden {
		mid := s(ref["id"])
		m := plan.material[mid]
		tramos = append(tramos, jsonTexto(mid)+":"+tramoAvance(avance[mid]))
		total, visibles := 0, 0
		siguiente := visible == ""
		var titulos map[int]bool
		if m != nil {
			titulos = c.tramoTitulos(m)
		}
		for _, x := range lista(m["clases"]) {
			if tramoProfunda(x) {
				profundas++
			}
			if !si(x["carpeta"]) {
				continue
			}
			total++
			num := dos(x["numero"])
			clave := s(m["ambito"]) + " " + mid + "/" + num
			href := c.url(id, "tramos", mid, num)
			if primera == "" {
				primera = href
			}
			if tramoProfunda(x) {
				ocultas = append(ocultas, clave)
			} else {
				visibles++
				if visible == "" {
					visible = href
				}
			}
			titulo := s(x["titulo"])
			if !titulos[n(x["numero"])] {
				titulo = c.t("inicio.claseDelTramo", M{"tramo": ref["titulo"], "n": x["numero"]})
			}
			nombres = append(nombres, jsonTexto(clave)+":"+jsonTexto(titulo))
		}
		filas = append(filas, c.tramoFila(plan, j, total, visibles, siguiente && visibles > 0))
	}
	resumen := func(cantidad int, clase string) M {
		texto := c.t("inicio.tramos", M{"n": len(plan.orden)}) + " "
		switch {
		case cantidad > 0:
			texto += c.t("inicio.clases", M{"n": cantidad})
		case clase != "":
			texto += c.t("profundizar.caminoOculto")
		default:
			texto += c.t("inicio.clases0")
		}
		return vista("Camino-4", M{"clases": []any{"gufa-camino-resumen", clase}, "resumen": texto})
	}
	bajada := M{}
	if len(ocultas) == 0 {
		bajada["versionesMap"] = []any{resumen(len(nombres), "")}
	} else {
		bajada["versionesMap"] = []any{resumen(len(nombres), "con-profundizar"), resumen(len(nombres)-len(ocultas), "sin-profundizar")}
	}
	if si(objetivo) {
		bajada["objetivo"] = vista("Camino-2", M{"inicioObjetivo": c.t("inicio.objetivo")})
		bajada["objetivo1"] = vista("Camino-3", M{"objetivo": objetivo})
	}
	if primera != "" {
		bajada["primera"] = vista("Camino-5", M{"clases": []any{"btn", M{"con-profundizar": visible == ""}}, "href": cmp.Or(visible, primera), "portadaEmpezar": c.t("portada.empezar")})
	}
	formas, err := c.i.T.Formas("inicio.seguiDonde")
	if err != nil {
		panic(err)
	}
	datos := `{"tramosEn":` + jsonTexto(c.url(id, "tramos")) + `,"clases":` + tramoObjeto(nombres) + `,"tramos":` + tramoObjeto(tramos) + "}"
	cuerpo := M{"AvisoIdioma": c.tramoAviso(carrera, "INICIO.md"), "dataProfundas": jsonTexto(ocultas), "datosJson": datos, "valor": M{"formas": formas},
		"inicioTramosTitulo": c.t("inicio.tramosTitulo"), "href": c.url(id, "correlatividades"), "inicioMapaLink": c.t("inicio.mapa.link"),
		"dataCamino": id, "tramosMap": filas, "PreguntaAlias": c.vPreguntaAlias(M{"idioma": idioma, "modo": "empezar"})}
	if profundas > 0 {
		cuerpo["profundas"] = vista("Camino-7", M{"FiltroProfundizar": c.vFiltroProfundizar(M{"idioma": idioma, "camino": id, "n": profundas, "donde": "camino"})})
	}
	if dir := s(carrera["dir"]); tramoExiste(filepath.Join(dir, "INICIO.md")) {
		texto, en := modelo.LeerMd(dir, "INICIO.md", idioma)
		cuerpo["presentacion"] = vista("Camino-15", M{"Md": c.vMd(M{"html": normalizarFicha(strings.ReplaceAll(c.i.Motor.Render(tramoH1.ReplaceAllString(texto, "")), "-->\n<h2>", "--><h2>")), "idioma": en, "pagina": idioma, "class": "gufa-inicio seccion"})})
	}
	if repo := s(carrera["repo"]); repo != "" {
		cuerpo["carreraRepo"] = vista("Camino-16", M{"inicioRepo": c.t("inicio.repo"), "href": "https://github.com/" + repo, "carreraRepo": repo})
	}
	return vista("Camino", M{"Pagina": c.vPagina(M{"titulo": carrera["titulo"], "idioma": idioma, "descripcion": objetivo, "ancho": "lectura", "rotulo": c.t("inicio.rotulo")}, M{"bajada": vista("Camino-1", bajada), "default": vista("Camino-6", cuerpo)})})
}
