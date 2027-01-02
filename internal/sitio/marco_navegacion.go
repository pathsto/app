package sitio

import (
	"maps"
	"regexp"
	"slices"
	"strings"
)

func marcoActual(actual any) any {
	if si(actual) {
		return "page"
	}
	return nil
}

func (c *contexto) vMigas(p M, slots ...M) M {
	var items []any
	for _, m := range lista(p["migas"]) {
		x := vista("Migas-3", M{"mTexto": m["texto"]})
		if si(m["href"]) {
			x = vista("Migas-2", M{"href": m["href"], "mTexto": m["texto"]})
		}
		items = append(items, vista("Migas-1", M{"mHref": x}))
	}
	return vista("Migas", M{"ariaLabel": c.t("navegacion.migas"), "migasMap": items})
}

func (c *contexto) vNavegacion(p M, slots ...M) M {
	var camino, presentacion, materia, programa M
	for _, x := range lista(p["barra"]) {
		if x["type"] == "group" {
			camino = x
			break
		}
	}
	for _, x := range lista(camino["entries"]) {
		if x["type"] == "link" && presentacion == nil {
			presentacion = x
		}
		if x["type"] == "group" && materia == nil {
			var primero M
			for _, e := range lista(x["entries"]) {
				if e["type"] != "link" {
					continue
				}
				if primero == nil {
					primero = e
				}
				if e["label"] == c.t("barra.programa") {
					materia, programa = x, primero
					break
				}
			}
		}
	}
	if camino == nil || si(presentacion["isCurrent"]) {
		return nil
	}
	enTramo := si(programa["isCurrent"])
	migas := []M{{"texto": camino["label"], "href": presentacion["href"]}}
	if materia != nil && !enTramo {
		migas = append(migas, M{"texto": materia["label"], "href": programa["href"]})
	}
	v := M{"clases": []any{"gufa-navegacion", p["caja"]}, "Migas": c.vMigas(M{"migas": migas})}
	if si(p["conContenidos"]) {
		v["conContenidos"] = vista("Navegacion-1", M{"contenidosBoton": c.t("contenidos.boton")})
	} else if !enTramo && !(materia != nil && strings.HasSuffix(c.ruta, "/bibliografia/")) {
		indice := M{}
		entradas := lista(camino["entries"])
		if materia != nil {
			entradas = lista(materia["entries"])
			indice["titulo"] = c.t("navegacion.materia")
			indice["materia"] = vista("Navegacion-6", M{"href": presentacion["href"], "navegacionVerCarrera": c.t("navegacion.verCarrera", M{"carrera": camino["label"]})})
		} else {
			indice["titulo"] = c.t("navegacion.carrera")
		}
		var items []any
		for _, e := range entradas {
			if e["type"] == "link" {
				link := M{"href": e["href"], "ariaCurrent": marcoActual(e["isCurrent"]), "eLabel": e["label"]}
				if si(e["profunda"]) && !si(e["isCurrent"]) {
					link["class"] = "con-profundizar"
				}
				items = append(items, vista("Navegacion-3", link))
			} else {
				var enlaces []any
				for _, x := range lista(e["entries"]) {
					if x["type"] == "link" {
						enlaces = append(enlaces, vista("Navegacion-5", M{"href": x["href"], "ariaCurrent": marcoActual(x["isCurrent"]), "xLabel": x["label"]}))
					}
				}
				items = append(items, vista("Navegacion-4", M{"eLabel": e["label"], "eEntriesMap": enlaces}))
			}
		}
		indice["listaMap"] = items
		v["conContenidos"] = vista("Navegacion-2", indice)
	}
	return vista("Navegacion", v)
}

func (c *contexto) marcoContenidos(base M) M {
	if !si(base["ambito"]) {
		return nil
	}
	ruta := strings.TrimSuffix(c.ruta, "/") + "/"
	resto := strings.TrimPrefix(ruta, s(obj(base["materia"])["href"]))
	if ok, _ := regexp.MatchString(`^(desafios/)?[0-9]{2}/$`, resto); !ok {
		return nil
	}
	marcar := func(x M) M { r := maps.Clone(x); r["actual"] = x["href"] == ruta; return r }
	datos := maps.Clone(base)
	for _, k := range []string{"clases", "desafios"} {
		var filas []M
		for _, x := range lista(base[k]) {
			filas = append(filas, marcar(x))
		}
		datos[k] = filas
	}
	if x := obj(base["evaluacion"]); len(x) > 0 {
		datos["evaluacion"] = marcar(x)
	}
	return datos
}

func (c *contexto) vContenidos(p M, slots ...M) M {
	d := obj(p["contenidos"])
	m := obj(d["materia"])
	v := M{
		"ariaLabel": c.t("contenidos.nombre"), "dataAmbito": d["ambito"], "dataAntes": d["antes"],
		"dataHecha": c.t("contenidos.hecha"), "dataHecho": c.t("contenidos.hecho"), "dataBloqueado": c.t("contenidos.bloqueado"),
		"href": m["href"], "contenidosVolver": c.t("contenidos.volver"), "cMateriaTitulo": m["titulo"],
		"contenidosEsconder": c.t("contenidos.esconder"), "contenidosCerrar": c.t("contenidos.cerrar"),
	}
	var clases []any
	for _, x := range lista(d["clases"]) {
		actual := si(x["actual"])
		fila := M{"dataClase": x["id"], "dataPasos": x["pasos"], "clases": M{"actual": actual, "con-profundizar": si(x["profunda"]) && !actual}, "href": x["href"], "ariaCurrent": marcoActual(actual), "xNumero": x["numero"], "xTitulo": x["titulo"]}
		if actual {
			var pasos []any
			for _, paso := range lista(p["pasos"]) {
				numero := paso["numero"]
				if numero == nil {
					numero = "·"
				}
				pasos = append(pasos, vista("Contenidos-4", M{"href": "#" + s(paso["id"]), "pNumero": numero, "enLinea": c.i.Motor.EnLinea(s(paso["titulo"]))}))
			}
			if len(pasos) > 0 {
				fila["xActual"] = vista("Contenidos-3", M{"ariaLabel": c.t("contenidos.pasos"), "pasosMap": pasos})
			}
		}
		clases = append(clases, vista("Contenidos-2", fila))
	}
	if len(clases) > 0 {
		v["cClasesLength"] = vista("Contenidos-1", M{"contenidosClases": c.t("contenidos.clases"), "cClasesMap": clases})
	}
	otros := slices.Clone(lista(d["desafios"]))
	clave := "contenidos.desafios"
	if ev := obj(d["evaluacion"]); len(ev) > 0 {
		clave = "contenidos.desafiosYEvaluacion"
		if len(otros) == 0 {
			clave = "barra.evaluacion"
		}
		otros = append(otros, ev)
	}
	if len(otros) > 0 {
		var filas []any
		for _, x := range otros {
			filas = append(filas, vista("Contenidos-6", M{"clases": M{"actual": x["actual"]}, "href": x["href"], "ariaCurrent": marcoActual(x["actual"]), "xTitulo": x["titulo"]}))
		}
		v["otrosLength"] = vista("Contenidos-5", M{"rotuloOtros": c.t(clave), "otrosMap": filas})
	}
	return vista("Contenidos", v)
}
