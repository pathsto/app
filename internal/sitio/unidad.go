package sitio

import (
	"encoding/json"
	"strings"

	"github.com/pathsto/app/internal/modelo"
)

func (c *contexto) vparte(p M, slots ...M) M { return vista("parte", M{"Unidad": c.vunidad(p)}) }

func (c *contexto) vunidad(p M, slots ...M) M {
	curso, u := obj(p["curso"]), obj(p["unidad"])
	v := &unidadVista{contexto: c, curso: curso, u: u, unidades: lista(curso["unidades"]), sola: n(p["sola"]), idioma: c.i.Codigo,
		atajo: curso["coleccion"] == "atajos", continua: si(u["lecciones"]), plan: c.url(s(curso["coleccion"]), s(curso["id"])), t: modelo.TextosCurso(c.i, curso).T}
	for _, x := range v.unidades {
		for _, k := range lista(x["capsulas"]) {
			if unidadRapida(k) {
				v.rapido = true
			}
		}
	}
	for _, k := range lista(u["capsulas"]) {
		if si(k["carpeta"]) && (v.sola == 0 || n(k["numero"]) == v.sola) {
			v.escritas = append(v.escritas, k)
		}
	}
	j := n(u["numero"]) - 1
	v.color = s(u["color"])
	if u["color"] == nil {
		v.color = []string{"azul", "verde", "coral", "violeta", "ambar"}[j%5]
	}
	v.icono = s(u["icono"])
	if u["icono"] == nil {
		v.icono = []string{"balanza", "flechas", "alerta", "lupa", "bombilla", "brujula"}[j%6]
	}
	titulo := s(u["titulo"])
	if v.sola != 0 {
		titulo = s(obj(v.escritas[0]["detalle"])["titulo"])
		v.fin = v.t("lecciones.finCierre")
	} else {
		v.fin = v.t("capsulas.fin", M{"n": u["numero"]})
	}
	entrar := c.url("mi-avance") + "#guardar"
	raiz := M{"clases": []any{"cap", "cap-u-" + v.color}, "JSONStringify": v.datosCliente(entrar),
		"clases7": []any{M{"cap-tarjeta": !v.continua}, "cap-repaso"}, "capsulasRepaso": v.t("capsulas.repaso"), "capsulasRepasoVolver": v.t("capsulas.repasoVolver")}
	completo := titulo + " · " + s(curso["titulo"])
	pag := M{
		"titulo":        completo,
		"tituloPestana": completo + " · Paths To",
		"idioma":        v.idioma,
		"descripcion":   curso["descripcion"],
		"cabecera":      false,
		"ancho":         unidadSi(v.atajo, "sitio", "lectura"),
		"sinVecinas":    true,
	}
	if v.atajo {
		v.cabecera(raiz, pag, titulo)
	} else {
		hilo := v.hilo(u)
		raiz["atajo4"] = vista("unidad-10", M{
			"ariaLabel":        hilo,
			"href":             v.plan,
			"cursoTitulo":      curso["titulo"],
			"hilo":             hilo,
			"max":              len(v.escritas),
			"ariaLabel5":       v.t("capsulas.progresoNombre"),
			"capsulasProgreso": v.t("capsulas.progreso", M{"n": 0, "total": len(v.escritas)}),
		})
		raiz["valor"] = vista("unidad-11", M{"hilo": hilo, "cursoTitulo": curso["titulo"]})
	}
	cuerpo := M{
		"capsulasSesion": v.t("capsulas.sesion"),
		"href":           entrar,
		"capsulasEntrar": v.t("capsulas.entrar"),
		"Dibujos":        c.vCapsulasDibujos(M{"lecciones": v.continua}),
		"class":          unidadSi(v.continua, "cap-continua", "cap-mazo"),
	}
	cuerpo[unidadSi(v.continua, "dataContinua", "dataMazo")] = true
	aparte := M{}
	var tarjetas []any
	primera := true
	for i, k := range v.escritas {
		d := obj(k["detalle"])
		if v.sola == 0 && si(k["grupo"]) {
			aparte[unidadAncla(k)] = modelo.URLParte(c.i, curso, u, k)
		}
		tarjetas = append(tarjetas, v.tarjeta(i, k, d, primera))
		if si(d["comparacion"]) {
			primera = false
		}
		if len(lista(d["preguntas"])) > 0 {
			cuerpo["listaSome11"] = vista("unidad-53", M{"capsulasFinBajada": v.t("capsulas.finBajada")})
		}
	}
	if len(aparte) > 0 {
		raiz["redireccion"] = vista("unidad-13", M{"valor": M{"aparte": aparte}})
	}
	cuerpo["listaMap"] = tarjetas
	v.final(cuerpo)
	raiz["Cuerpo"] = elemento(unidadSi(v.atajo, "div", ""), M{"class": "cap-cuerpo"}, M{"default": vista("unidad-12", cuerpo)})
	return vista("unidad", M{"Pagina": c.vPagina(pag, M{"default": vista("unidad-1", raiz)})})
}

func (v *unidadVista) cabecera(raiz, pag M, titulo string) {
	t := v.t
	hilo := v.hilo(v.u)
	aca := t("capsulas.unidad", M{"n": v.u["numero"]})
	miga := M{"texto": aca}
	migas := []M{{"texto": t("atajos.titulo"), "href": v.url("atajos")}, {"texto": v.curso["titulo"], "href": v.plan}, miga}
	a := M{}
	if v.sola != 0 {
		miga["href"] = v.urlUnidad(v.u)
		migas = append(migas, M{"texto": strings.Split(titulo, " · ")[0]})
		a["sola"] = vista("unidad-3", M{"href": v.urlUnidad(v.u), "hilo": hilo})
		a["id"] = "c-" + dos(v.sola) + "-titulo"
		a["tabindex"] = -1
		a["sola4"] = vista("unidad-4", M{})
		a["sola5"] = vista("unidad-5", M{
			"dataUno":               t("lecciones.hayRepaso", M{"n": 1}),
			"dataVarios":            t("lecciones.hayRepaso", M{"n": "{n}"}),
			"leccionesRepasarAhora": t("lecciones.repasarAhora"),
		})
		a["sola6"] = vista("unidad-6", M{"Resumen": v.resumen(v.escritas[0], "requisitos")})
		hilo = titulo
	}
	pag["migas"] = migas
	a["valor"] = strings.ReplaceAll(hilo, " · ", "\u00a0· ")
	if v.rapido {
		a["conRapido"] = vista("unidad-7", M{
			"RecorridoElegido":  v.vRecorridoElegido(M{"curso": v.curso["id"]}),
			"recorridosNombre":  t("recorridos.nombre"),
			"href":              v.plan + "#recorridos",
			"recorridosCambiar": t("recorridos.cambiar"),
		})
		if v.sola != 0 && !unidadRapida(v.escritas[0]) {
			a["sola8"] = vista("unidad-8", M{"recorridosAfuera": t("recorridos.afuera"), "href": v.plan, "recorridosVolver": t("recorridos.volver")})
		}
	}
	raiz["atajo"] = vista("unidad-2", a)
	raiz["dataAtajo"] = true
	var partes []M
	for _, k := range v.escritas {
		d := obj(k["detalle"])
		extra := obj(obj(v.u["lecciones"])[dos(k["numero"])])
		secciones := []string{"lectura"}
		for _, x := range []string{"practica", "solucion"} {
			if si(extra[x]) {
				secciones = append(secciones, x)
			}
		}
		if len(lista(d["preguntas"])) > 0 {
			secciones = append(secciones, "memoria")
		}
		p := M{"id": unidadID(v.u, k), "numero": d["posicion"], "titulo": d["titulo"], "ancla": unidadAncla(k), "secciones": secciones}
		if v.sola == 0 && si(k["grupo"]) {
			p["href"] = modelo.URLParte(v.i, v.curso, v.u, k)
		}
		partes = append(partes, p)
	}
	raiz["atajo4"] = vista("unidad-9", M{"Recorrido": v.vRecorridoAtajo(M{"curso": v.curso, "idioma": v.idioma, "titulo": v.curso["titulo"], "plan": v.plan, "partes": partes, "aca": aca, "rotulo": t("atajos.unidadDe", M{"n": v.u["numero"], "total": len(v.unidades)}), "conAvance": v.sola == 0})})
}

// La serialización conserva el orden de inserción de JSON.stringify, incluso en los textos.
func (v *unidadVista) datosCliente(entrar string) string {
	type entrada struct {
		ID           any `json:"id"`
		Version      any `json:"version"`
		SinPreguntas any `json:"sinPreguntas,omitempty"`
	}
	catalogo := []entrada{}
	for _, k := range modelo.CatalogoCurso(v.i, v.curso) {
		catalogo = append(catalogo, entrada{k["id"], k["version"], k["sinPreguntas"]})
	}
	var textos []string
	for _, clave := range strings.Fields("bien mal laRespuesta respuestaModelo elegi escribiAlgo anotado repaso repasoVolver progreso comprobar verRespuesta tuRespuesta comoTeFue laSabia noDelTodo") {
		textos = append(textos, jsonTexto(clave)+":"+jsonTexto(v.t("capsulas."+clave)))
	}
	return jsonTexto(struct {
		Curso     any             `json:"curso"`
		Repaso    any             `json:"repaso"`
		Preguntas string          `json:"preguntas"`
		Entrar    string          `json:"entrar"`
		Catalogo  []entrada       `json:"catalogo"`
		Textos    json.RawMessage `json:"textos"`
		RepasoDe  M               `json:"repasoDe"`
		Progreso  M               `json:"progresoAca"`
	}{v.curso["id"], obj(v.curso["banco"])["repaso"], v.plan + "preguntas.json", entrar, catalogo, json.RawMessage("{" + strings.Join(textos, ",") + "}"),
		M{"one": v.t("capsulas.repasoDe", M{"n": 1, "titulo": "{titulo}"}), "other": v.t("capsulas.repasoDe", M{"n": "{n}", "titulo": "{titulo}"})},
		M{"one": v.t("capsulas.progresoAca", M{"n": 1, "aca": "{aca}", "total": "{total}"}), "other": v.t("capsulas.progresoAca", M{"n": "{n}", "aca": "{aca}", "total": "{total}"})}})
}
