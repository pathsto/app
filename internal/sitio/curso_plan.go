package sitio

func (c *contexto) cursoBajada(plan *cursoPlan, cierres map[string][]any) M {
	curso, t := plan.curso, plan.trad.T
	v := M{}
	if plan.rapidas {
		v["rapidasLength"] = vista("Curso-2", M{"RecorridoElegido": c.vRecorridoElegido(M{"curso": curso["id"]})})
		v["rapidasLength4"] = vista("Curso-13", M{"recorridosYaCompleto": t("recorridos.yaCompleto"), "recorridosAlCompleto": t("recorridos.alCompleto")})
	}
	if si(curso["descripcion"]) {
		v["cursoDescripcion"] = vista("Curso-3", M{"cursoDescripcion": curso["descripcion"]})
	}
	var quedan, otras []any
	for _, g := range plan.grupos {
		href := "#eleccion-" + g
		total := len(cierres[g])
		quedan = append(quedan, vista("Curso-11", M{"dataQuedan": g, "href": href, "leccionesIrOtras": t("lecciones.irOtras", M{"n": total - 1})}))
		completo := t("lecciones.otras", M{"n": total - 1})
		rapido := completo
		if cantidad := plan.opcionesRapidas[g]; cantidad > 1 {
			rapido = t("lecciones.otras", M{"n": cantidad - 1})
		}
		var textos []any
		if rapido == completo {
			textos = []any{vista("Curso-17", M{"xTexto": completo})}
		} else {
			textos = []any{vista("Curso-17", M{"class": "solo-completo", "xTexto": completo}), vista("Curso-17", M{"class": "solo-rapido", "xTexto": rapido})}
		}
		otras = append(otras, vista("Curso-16", M{"href": href, "dataOtras": g, "verOtras": textos}))
	}
	total := cursoCuenta(plan.partes, false)
	if plan.atajo {
		nota := M{"minutos": plan.resumen}
		if si(curso["borrador"]) {
			nota["cursoBorrador"] = vista("Curso-5", M{"atajosBorrador": t("atajos.borrador")})
		}
		if plan.etapas {
			tiempo := M{"conTiempo": cursoTiempo(plan.trad, "lecciones.tiempo", total.minutos)}
			if len(plan.grupos) > 0 {
				tiempo["cierresLength"] = t("lecciones.conCierre", M{"n": len(plan.grupos)})
			}
			if total.minutosOptativas > 0 {
				tiempo["minutosOptativas"] = " " + cursoTiempo(plan.trad, "lecciones.ademas", total.minutosOptativas)
			}
			if rapido := cursoCuenta(plan.partes, true); rapido.minutos > 0 {
				tiempo["minutosRapido"] = vista("Curso-7", M{"recorridosNombre": t("recorridos.nombre"), "t": cursoTiempo(plan.trad, "recorridos", rapido.minutos)})
			}
			if si(curso["nota_tiempo"]) {
				tiempo["cursoNota_tiempo"] = " " + s(curso["nota_tiempo"])
			}
			nota["minutos"] = vista("Curso-6", tiempo)
		}
		v["atajo"] = vista("Curso-4", nota)
	} else {
		v["atajo"] = vista("Curso-8", M{
			"capsulasResumen":    t("capsulas.resumen", M{"n": len(lista(curso["unidades"]))}),
			"capsulasPublicadas": t("capsulas.publicadas", M{"n": len(plan.datos.Catalogo)}),
		})
	}
	if plan.etapas {
		fin := M{"leccionesTerminaste": t("lecciones.terminaste"), "leccionesSiQueres": t("lecciones.siQueres"), "cierresMap": quedan}
		if plan.rapidas {
			fin["rapidasLength"] = vista("Curso-10", M{"recorridosTerminaste": t("recorridos.terminaste")})
		}
		if total.minutosOptativas > 0 {
			fin["valor"] = vista("Curso-12", M{"leccionesIrOptativas": t("lecciones.irOptativas")})
		}
		v["partes"] = vista("Curso-9", fin)
	}
	if plan.primera != nil {
		acciones := M{"href": plan.primera["href"], "capsulasEmpezar": t("capsulas.empezar"), "cierresMap": otras, "href4": plan.url + "repaso/"}
		if plan.etapas {
			acciones["partes"] = vista("Curso-15", M{"leccionesVolver": t("lecciones.volver")})
		}
		v["primera"] = vista("Curso-14", acciones)
	}
	return vista("Curso-1", v)
}

func (c *contexto) cursoUnidades(plan *cursoPlan) ([]any, map[string][]any) {
	var unidades []any
	cierres := map[string][]any{}
	t := plan.trad.T
	abierta := false
	for _, u := range lista(plan.curso["unidades"]) {
		id := s(u["id"])
		url := plan.url + id + "/"
		nombre := t("capsulas.unidad", M{"n": u["numero"]})
		capsulas := lista(u["capsulas"])
		escritas := 0
		for _, k := range capsulas {
			if si(k["carpeta"]) {
				escritas++
			}
		}
		if !plan.atajo {
			v := M{"capsulasUnidad": nombre, "uTitulo": u["titulo"]}
			if escritas == 0 {
				v["capsulasPlanificada"] = t("capsulas.planificada")
				unidades = append(unidades, vista("Curso-30", v))
				continue
			}
			v["open"] = !abierta
			abierta = true
			v["dataUnidadLeidas"] = id
			v["capsulasCuenta"] = t("capsulas.cuenta", M{"n": escritas})
			var filas []any
			for _, k := range capsulas {
				integracion := k["tipo"] == "integracion"
				fila := M{"clases": M{"planificada": !si(k["carpeta"]), "integracion": integracion}}
				if si(k["carpeta"]) {
					fila["dataId"] = cursoID(u, k)
					fila["kCarpeta"] = vista("Curso-33", M{"href": url + "#c-" + dos(k["numero"]), "kTitulo": k["titulo"]})
				} else {
					fila["kCarpeta"] = vista("Curso-34", M{"kTitulo": k["titulo"]})
					fila["valor"] = vista("Curso-36", M{"capsulasPlanificada": t("capsulas.planificada")})
				}
				if integracion {
					fila["tipoDe"] = vista("Curso-35", M{"capsulasIntegracion": t("capsulas.integracion")})
				}
				filas = append(filas, vista("Curso-32", fila))
			}
			v["uCapsulasMap"] = filas
			unidades = append(unidades, vista("Curso-31", v))
			continue
		}
		// Los cierres van juntos después de las etapas, incluso si pertenecen a distintas unidades.
		var filas []any
		hayRapida := false
		for _, k := range capsulas {
			g := s(k["grupo"])
			if g == "" && !si(k["carpeta"]) {
				filas = append(filas, vista("Curso-29", M{"kNumero": k["numero"], "kTitulo": k["titulo"], "capsulasPlanificada": t("capsulas.planificada")}))
				continue
			}
			fila := c.vFilaAtajo(M{
				"curso":        plan.curso,
				"unidad":       u,
				"parte":        k,
				"idioma":       c.i.Codigo,
				"lecciones":    u["lecciones"],
				"conPreguntas": !plan.sinPreguntas[cursoID(u, k)],
			})
			if g != "" {
				cierres[g] = append(cierres[g], vista("Curso-39", M{"Fila": fila}))
				continue
			}
			hayRapida = hayRapida || si(obj(k["leccion"])["rapida"])
			filas = append(filas, vista("Curso-28", M{"Fila": fila}))
		}
		if len(filas) == 0 {
			continue
		}
		v := M{"ariaLabelledby": "unidad-" + id, "id": "unidad-" + id, "capsulasUnidad": nombre, "suyasMap": filas}
		if plan.rapidas && !hayRapida {
			v["dataFuera"] = ""
		}
		if escritas > 0 {
			v["hay"] = vista("Curso-27", M{"href": url, "uTitulo": u["titulo"]})
			v["dataUnidadLeidas"] = id
			if total := plan.obligatorias[id]; total > 0 {
				v["hay6"] = t("capsulas.leidas", M{"n": 0, "total": total})
			}
		} else {
			v["hay"] = u["titulo"]
			v["hay6"] = t("capsulas.planificada")
		}
		unidades = append(unidades, vista("Curso-26", v))
	}
	return unidades, cierres
}
