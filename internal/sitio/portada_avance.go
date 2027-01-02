package sitio

import (
	"encoding/json"
	"slices"
	"strconv"
	"strings"

	"github.com/pathsto/app/internal/modelo"
)

// Los trozos conservan el orden de publicación y ya combinan los caminos de cada clase.
func (c *contexto) portadaDatosAvance() (M, bool) {
	var primera, visible M
	decisiones := false
	for _, raw := range c.i.Avance {
		var trozo struct {
			Clases     [][2]json.RawMessage
			Decisiones []json.RawMessage
		}
		if err := json.Unmarshal(raw, &trozo); err != nil {
			panic(err)
		}
		decisiones = decisiones || len(trozo.Decisiones) > 0
		if visible != nil {
			continue
		}
		for _, par := range trozo.Clases {
			var clase M
			if err := json.Unmarshal(par[1], &clase); err != nil {
				panic(err)
			}
			if primera == nil {
				primera = clase
			}
			if !si(clase["caminos"]) {
				visible = clase
				break
			}
		}
	}
	if visible != nil {
		return visible, decisiones
	}
	return primera, decisiones
}

// El JSON incrustado conserva el orden de las claves de los textos del navegador.
func (c *contexto) portadaLlevar() string {
	var pares []string
	agregar := func(k, v string) { pares = append(pares, jsonTexto(k)+":"+jsonTexto(v)) }
	for _, k := range []string{
		"crear.creando", "crear.lista", "crear.robot", "recuperar.invalido", "recuperar.cortado", "recuperar.trayendo", "recuperar.si", "recuperar.otraLlave",
		"llave.nombre", "llave.mostrar", "llave.ocultar", "llave.copiado", "sincro.ultima", "sincro.alDia", "sincro.subido",
		"archivo.nada", "archivo.invalido", "salir.pregunta", "salir.sinSincronizar", "salir.pudoVencer", "salir.sinCopia", "salir.igual", "salir.hecho", "borrar.pregunta", "borrar.hecho", "noDisponible",
	} {
		agregar(k, c.t("llevar."+k))
	}
	agregar("recuperar.deNuevo", c.t("avance.sinDatos.boton"))
	for _, k := range []string{"no-existe", "red", "limite", "turnstile", "grande", "llave", "version", "servidor"} {
		agregar("errores."+k, c.t("llevar.errores."+k))
	}
	plural := func(clave string) string {
		return jsonTexto(M{"one": c.t(clave, M{"n": 1, "nombre": "{nombre}"}), "other": c.t(clave, M{"n": "{n}", "nombre": "{nombre}"})})
	}
	return `{"textos":{` + strings.Join(pares, ",") + `},"hecho":` + plural("llevar.recuperar.hecho") + `,"sumado":` + plural("llevar.archivo.sumado") + `,"prefijo":` + jsonTexto(c.i.Prefijo) + "}"
}

func (c *contexto) vmiAvance(p M, slots ...M) M {
	primera, decisiones := c.portadaDatosAvance()
	bajada := M{"valor": M{"buscando": c.t("avance.cargandoCorto")}}
	if primera != nil {
		bajada["primeraClase"] = c.t("avance.arriba.empezar", M{"clase": primera["titulo"]})
		bajada["primeraClase1"] = vista("mi-avance-2", M{"href": primera["href"], "avanceArribaBotonEmpezar": c.t("avance.arriba.botonEmpezar")})
	} else {
		bajada["primeraClase"] = c.t("avance.arriba.sinClases")
	}
	trozos := c.activos.Avance[c.i.Codigo]
	if trozos == nil {
		trozos = []string{}
	}
	cuerpo := M{
		"avanceDondeCargando":          c.t("avance.dondeCargando"),
		"llevarRecuperarDesdeLink":     c.t("llevar.recuperar.desdeLink"),
		"llevarRecuperarSi":            c.t("llevar.recuperar.si"),
		"avanceSinJs":                  c.t("avance.sinJs"),
		"dataTexto":                    c.t("avance.sinDatos.texto"),
		"dataBoton":                    c.t("avance.sinDatos.boton"),
		"dataCorto":                    c.t("avance.sinDatos.corto"),
		"dataArriba":                   c.t("avance.sinDatos.arriba"),
		"dataBuscando":                 c.t("avance.cargandoCorto"),
		"avanceRepasoTitulo":           c.t("avance.repaso.titulo"),
		"avanceRepasoCargando":         c.t("avance.repaso.cargando"),
		"avanceRepasoComo":             c.t("avance.repaso.como"),
		"avanceActividadTitulo":        c.t("avance.actividad.titulo"),
		"avanceActividadLead":          c.t("avance.actividad.lead"),
		"avanceActividadCargando":      c.t("avance.actividad.cargando"),
		"ariaLabel":                    c.t("avance.actividad.grilla"),
		"avanceActividadDetalleAyuda":  c.t("avance.actividad.detalleAyuda"),
		"avanceLeyMenos":               c.t("avance.ley.menos"),
		"ariaLabel22":                  c.t("avance.ley.escala"),
		"avanceLeyMas":                 c.t("avance.ley.mas"),
		"avanceActividadTeclado":       c.t("avance.actividad.teclado"),
		"avanceDemostradoTitulo":       c.t("avance.demostrado.titulo"),
		"avanceDemostradoLead":         c.t("avance.demostrado.lead"),
		"avanceCargandoCorto":          c.t("avance.cargandoCorto"),
		"avanceMaterias":               c.t("avance.materias"),
		"avanceLead":                   c.t("avance.lead"),
		"avanceReferencias":            c.t("avance.referencias"),
		"avanceLeyMenos33":             c.t("avance.ley.menos"),
		"avanceLeyMas35":               c.t("avance.ley.mas"),
		"avanceEstadoAprobada":         c.t("avance.estado.aprobada"),
		"avanceLeyAprobadaMarca":       c.t("avance.ley.aprobada.marca"),
		"avanceLeyAprobadaTexto":       c.t("avance.ley.aprobada.texto"),
		"avanceEstadoDisponible":       c.t("avance.estado.disponible"),
		"avanceLeyDisponibleMarca":     c.t("avance.ley.disponible.marca"),
		"avanceLeyDisponibleTexto":     c.t("avance.ley.disponible.texto"),
		"avanceEstadoSinClases":        c.t("avance.estado.sin-clases"),
		"avanceLeySinClasesMarca":      c.t("avance.ley.sinClases.marca"),
		"avanceLeySinClasesTexto":      c.t("avance.ley.sinClases.texto"),
		"avanceEstadoBloqueada":        c.t("avance.estado.bloqueada"),
		"avanceLeyBloqueadaMarca":      c.t("avance.ley.bloqueada.marca"),
		"avanceLeyBloqueadaTexto":      c.t("avance.ley.bloqueada.texto"),
		"avanceParaVos":                c.t("avance.paraVos"),
		"llevarCrearTitulo":            c.t("llevar.crear.titulo"),
		"llevarLlaveTitulo":            c.t("llevar.llave.titulo"),
		"llevarCrearIntro":             c.t("llevar.crear.intro"),
		"llevarSaberLink":              c.t("llevar.saber.link"),
		"llevarSaberVence":             c.t("llevar.saber.vence"),
		"llevarSaberPerder":            c.t("llevar.saber.perder"),
		"llevarSaberArchivo":           c.t("llevar.saber.archivo"),
		"llevarLlaveSinCopia":          c.t("llevar.llave.sinCopia"),
		"llevarLlaveForoAnterior":      c.t("llevar.llave.foroAnterior"),
		"llevarCrearBoton":             c.t("llevar.crear.boton"),
		"llevarLlaveRenovar":           c.t("llevar.llave.renovar"),
		"llevarLlaveMostrar":           c.t("llevar.llave.mostrar"),
		"llevarSincroBoton":            c.t("llevar.sincro.boton"),
		"llevarArchivoBajar":           c.t("llevar.archivo.bajar"),
		"llevarLlaveLink":              c.t("llevar.llave.link"),
		"llevarLlaveCopiar":            c.t("llevar.llave.copiar"),
		"ariaLabel69":                  c.t("llevar.llave.qr"),
		"llevarSalirBoton":             c.t("llevar.salir.boton"),
		"llevarBorrarBoton":            c.t("llevar.borrar.boton"),
		"llevarRecuperarTitulo":        c.t("llevar.recuperar.titulo"),
		"llevarRecuperarIntro":         c.t("llevar.recuperar.intro"),
		"llevarRecuperarIntroConLlave": c.t("llevar.recuperar.introConLlave"),
		"llevarRecuperarCampo":         c.t("llevar.recuperar.campo"),
		"llevarRecuperarQr":            c.t("llevar.recuperar.qr"),
		"llevarRecuperarBoton":         c.t("llevar.recuperar.boton"),
		"llevarArchivoSubir":           c.t("llevar.archivo.subir"),
		"datosAvanceJson":              jsonTexto(M{"trozos": trozos}), "JSONStringify": c.portadaLlevar(),
		"valor":         M{"conLlave": c.t("avance.dondeLlave"), "sinLlave": c.t("avance.dondeNavegador")},
		"tilde":         `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`,
		"PreguntaAlias": c.vPreguntaAlias(M{"idioma": c.i.Codigo, "modo": "editar"}),
		"valor55":       M{"plantilla": c.t("llevar.llave.nombre")},
	}
	if decisiones {
		cuerpo["datosDecisionesLength"] = vista("mi-avance-5", M{"avanceDecisionesTitulo": c.t("avance.decisiones.titulo"), "avanceDecisionesLead": c.t("avance.decisiones.lead"), "avanceDecisionesCargando": c.t("avance.decisiones.cargando")})
	}
	var dias, cuadros, enlaces, carreras, confirmar []any
	niveles := c.i.T.MustLista("avance.ley.niveles")
	for j := range 5 {
		nivel := "nivel-" + strconv.Itoa(j)
		dias = append(dias, vista("mi-avance-6", M{"class": "gufa-dia " + nivel}))
		cuadros = append(cuadros, vista("mi-avance-9", M{"class": "gufa-cuadro chico " + nivel, "ariaLabel": niveles[j], "title": niveles[j]}))
	}
	cuerpo["valor23"], cuerpo["valor34"] = dias, cuadros
	for _, carrera := range c.i.Carreras {
		enlaces = append(enlaces, vista("mi-avance-8", M{"href": "#carrera-" + s(carrera["id"]), "carreraTitulo": carrera["titulo"]}))
		carreras = append(carreras, c.portadaPlan(carrera))
	}
	if len(enlaces) > 1 {
		cuerpo["listaLength"] = vista("mi-avance-7", M{"ariaLabel": c.t("avance.carreras"), "listaMap": enlaces})
	}
	cuerpo["listaMap"] = carreras
	for _, k := range []string{"salir", "borrar"} {
		confirmar = append(confirmar, vista("mi-avance-14", M{"ariaLabelledby": k + "-pregunta", "dataConfirmar": k, "id": k + "-pregunta", "t": c.t("llevar." + k + ".si"), "t4": c.t("llevar." + k + ".no")}))
	}
	cuerpo["valor72"] = confirmar
	return vista("mi-avance", M{"Pagina": c.vPagina(M{"titulo": c.t("avance.titulo"), "idioma": c.i.Codigo, "descripcion": c.t("avance.descripcion"), "cabecera": "hero", "rotulo": c.t("avance.arriba.rotulo"), "avisos": false}, M{
		"bajada": vista("mi-avance-1", bajada), "arte": vista("mi-avance-3", M{}), "default": vista("mi-avance-4", cuerpo),
	})})
}

func portadaPasos(plan []M) ([]int, map[int][]M) {
	var pasos []int
	grupos := map[int][]M{}
	for _, m := range plan {
		paso := n(m["paso"])
		if grupos[paso] == nil {
			pasos = append(pasos, paso)
		}
		grupos[paso] = append(grupos[paso], m)
	}
	return pasos, grupos
}

func (c *contexto) portadaPlan(carrera M) M {
	id := s(carrera["id"])
	plan := modelo.PlanConAvance(c.i, carrera)
	paso := func(p int) string { return c.t("inicio.paso", M{"n": p}) }
	etiqueta := func(m M) string { return c.t("avance.cargando", M{"t": m["titulo"], "n": m["paso"]}) }
	mapa := c.vMapaPlan(M{"carrera": carrera, "idioma": c.i.Codigo, "paso": paso, "avance": M{"plan": plan, "etiqueta": etiqueta}})
	pasos, grupos := portadaPasos(plan)
	var filas []any
	profundas := false
	for _, p := range pasos {
		var conClases, sinClases []any
		for _, m := range grupos[p] {
			profundas = profundas || si(m["profundizar"])
			fila := vista("mi-avance-13", M{"dataId": m["id"], "href": m["href"], "mTitulo": m["titulo"], "avanceCargandoCorto": c.t("avance.cargandoCorto")})
			if len(lista(m["clases"])) > 0 {
				conClases = append(conClases, fila)
			} else {
				sinClases = append(sinClases, fila)
			}
		}
		filas = append(filas, vista("mi-avance-12", M{"inicioPaso": paso(p), "plan": append(conClases, sinClases...)}))
	}
	valores := M{"id": "carrera-" + id, "dataCarrera": id, "ariaLabelledby": "titulo-" + id, "id3": "titulo-" + id, "carreraTitulo": carrera["titulo"],
		"avanceAyuda": c.t("avance.ayuda"), "MapaPlan": mapa, "avanceDetalleAyuda": c.t("avance.detalleAyuda"), "avanceLista": c.t("avance.lista"), "valor": filas}
	if profundas {
		valores["carreraMateriasSome"] = vista("mi-avance-11", M{"profundizarAvance": c.t("profundizar.avance"), "href": c.url(id) + "#profundizar", "profundizarCambiar": c.t("profundizar.cambiar")})
	}
	return vista("mi-avance-10", valores)
}

func (c *contexto) vMapaPlan(p M, slots ...M) M {
	carrera := obj(p["carrera"])
	paso := p["paso"].(func(int) string)
	pasos, grupos := portadaPasos(lista(carrera["materias"]))
	slices.Sort(pasos)
	valores := M{"style": "--pasos: " + strconv.Itoa(len(pasos))}
	var columnas []any
	if avance := obj(p["avance"]); avance != nil {
		etiqueta := avance["etiqueta"].(func(M) string)
		_, porPaso := portadaPasos(lista(avance["plan"]))
		for _, num := range pasos {
			var cuadros []any
			slices.SortStableFunc(porPaso[num], portadaOrden)
			for _, m := range porPaso[num] {
				texto := etiqueta(m)
				cuadros = append(cuadros, vista("MapaPlan-3", M{"href": m["href"], "dataId": m["id"], "ariaLabel": texto, "title": texto}))
			}
			columnas = append(columnas, vista("MapaPlan-2", M{"ariaLabel": paso(num), "paso": paso(num), "p": num, "planDelPaso": cuadros}))
		}
		valores["pasosMap"] = columnas
		return vista("MapaPlan", M{"avance": vista("MapaPlan-1", valores)})
	}
	materias := c.portadaMaterias(s(carrera["id"]))
	for _, num := range pasos {
		var estados [3][]any
		for _, m := range grupos[num] {
			material := materias[s(m["id"])]
			if si(m["conMaterial"]) {
				material = m
			}
			orden, estado := 2, "plan"
			if material != nil {
				orden, estado = 1, "material"
				for _, k := range lista(material["clases"]) {
					if si(k["carpeta"]) {
						orden, estado = 0, "clases"
						break
					}
				}
			}
			estados[orden] = append(estados[orden], vista("MapaPlan-6", M{"class": "gufa-cuadro " + estado, "title": m["titulo"]}))
		}
		columnas = append(columnas, vista("MapaPlan-5", M{"delPaso": slices.Concat(estados[:]...)}))
	}
	valores["pasosMap"] = columnas
	if len(pasos) > 0 {
		valores["paso"], valores["paso3"] = paso(pasos[0]), paso(pasos[len(pasos)-1])
	}
	return vista("MapaPlan", M{"avance": vista("MapaPlan-4", valores)})
}
