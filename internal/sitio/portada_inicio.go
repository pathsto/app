package sitio

import (
	"encoding/json"
	"net/url"
	"os"
	"path/filepath"
	"slices"
	"strings"

	"github.com/pathsto/app/internal/modelo"
)

func (c *contexto) vInicio(p M, slots ...M) M {
	var pasos, aportes []any
	for _, paso := range []string{"intento", "contraste", "practica", "repaso"} {
		pasos = append(pasos, vista("Inicio-2", M{"t": c.t("portada.como." + paso)}))
	}
	titulo, href := c.portadaEjemplo()
	var ejemplo any
	if titulo != "" {
		ejemplo = vista("Inicio-21", M{"href": href, "portadaAportarMaterial": c.t("portada.aportar.material", M{"clase": titulo})})
	}
	for _, paso := range []string{"base", "planes", "sitio"} {
		clave := "portada.aportar." + paso
		a := M{"t": c.t(clave)}
		if paso == "base" && titulo != "" {
			a["paso5"] = c.t("portada.aportar.baseEjemplo", M{"clase": titulo})
		} else {
			a["paso5"] = c.t(clave + "Detalle")
		}
		switch paso {
		case "base":
			a["paso"] = vista("Inicio-18", M{})
		case "planes":
			a["paso2"] = vista("Inicio-19", M{})
			a["i"] = vista("Inicio-17", M{"t": c.t("portada.aportar.compartir")})
		case "sitio":
			a["paso3"] = vista("Inicio-20", M{})
			a["i"] = vista("Inicio-17", M{"t": c.t("portada.aportar.armar")})
		}
		aportes = append(aportes, vista("Inicio-16", a))
	}
	guia := "english"
	if c.i.Codigo == "es" {
		guia = "español"
	}
	cuerpo := M{
		"portadaAportarTitulo":    c.t("portada.aportar.titulo"),
		"portadaAportarTexto":     c.t("portada.aportar.texto"),
		"pieContribuir":           c.t("pie.contribuir"),
		"portadaAportarEjemplo":   c.t("portada.aportar.ejemplo"),
		"portadaAportarLicencias": c.t("portada.aportar.licencias"),
		"portadaAportarAntes":     c.t("portada.aportar.antes"),
		"portadaAportarConfusa":   c.t("portada.aportar.confusa"),
		"portadaAportarDespues":   c.t("portada.aportar.despues"),
		"portadaAportarClara":     c.t("portada.aportar.clara"),
		"portadaAportarCodigo":    c.t("portada.aportar.codigo"),
		"portadaAportarGuia":      c.t("portada.aportar.guia"),
		"href34":                  c.t("portada.aportar.url"),
		"portadaAportarMas":       c.t("portada.aportar.mas"),
		"portadaFuentes":          c.t("portada.fuentes"),
		"portadaH1":               c.t("portada.h1"),
		"portadaBajada":           c.t("portada.bajada"),
		"portadaVerOferta":        c.t("portada.verOferta"),
		"portadaRitmo":            c.t("portada.ritmo"),
		"portadaAbierto":          c.t("portada.abierto"),
		"portadaComoTitulo":       c.t("portada.como.titulo"),
		"portadaComoTexto":        c.t("portada.como.texto"),
		"href":                    c.t("portada.como.url"),
		"barraAcerca":             c.t("barra.acerca"),
		"href10":                  c.t("portada.como.urlDatos"),
		"portadaComoDatos":        c.t("portada.como.datos"),
		"portadaOferta":           c.t("portada.oferta"),
		"portadaExplorar":         c.t("portada.explorar"),
		"portadaCarrerasTitulo":   c.t("portada.carreras.titulo"),
		"portadaCarrerasTexto":    c.t("portada.carreras.texto"),
		"valor":                   pasos, "href13": c.url("explorar"), "gruposMap": c.portadaGrupos(), "coleccionesMap": c.portadaColecciones(),
		"valor21": aportes, "ejemplo": ejemplo, "href30": "https://github.com/pathsto/app",
		"href32": "https://github.com/pathsto/.github/blob/main/CONTRIBUTING.md#" + guia,
	}
	return vista("Inicio", M{"Pagina": c.vPagina(M{"titulo": c.t("portada.h1"), "tituloPestana": c.t("portada.titulo"), "idioma": c.i.Codigo, "descripcion": c.t("portada.bajada"), "cabecera": false, "sinVecinas": true}, M{"default": vista("Inicio-1", cuerpo)})})
}

// El ejemplo debe tener título propio en el idioma de la página, sin traducción de respaldo.
func (c *contexto) portadaEjemplo() (string, string) {
	var tramo M
	var carpeta string
	maximo := 0
	for _, m := range c.i.Materias {
		if !si(m["comun"]) {
			continue
		}
		cantidad, primera := 0, ""
		for _, k := range lista(m["clases"]) {
			if si(k["carpeta"]) {
				cantidad++
				if primera == "" {
					primera = s(k["carpeta"])
				}
			}
		}
		if cantidad > maximo {
			maximo, tramo, carpeta = cantidad, m, primera
		}
	}
	if tramo == nil {
		return "", ""
	}
	archivo := "clase.json"
	if c.i.Prefijo != "" {
		archivo = "clase." + c.i.Codigo + ".json"
	}
	b, err := os.ReadFile(filepath.Join(s(tramo["dir"]), "clases", carpeta, archivo))
	if os.IsNotExist(err) {
		return "", ""
	}
	if err != nil {
		panic(err)
	}
	var clase M
	if err := json.Unmarshal(b, &clase); err != nil {
		panic(err)
	}
	partes := append(strings.Split(s(tramo["ruta"]), "/"), "clases", carpeta)
	for j, x := range partes {
		partes[j] = url.PathEscape(x)
	}
	return strings.TrimSpace(s(clase["titulo"])), "https://github.com/" + s(obj(tramo["comun"])["repo"]) + "/tree/HEAD/" + strings.Join(partes, "/")
}

func (c *contexto) portadaGrupos() []any {
	var ids []string
	nombres := map[string]string{}
	grupos := map[string][]M{}
	for _, carrera := range c.i.Carreras {
		v := obj(carrera["vertical"])
		id := s(v["id"])
		if id != "" && grupos[id] == nil {
			ids = append(ids, id)
			nombres[id] = s(v["nombre"])
			if nombres[id] == "" {
				nombres[id] = id
			}
		}
		grupos[id] = append(grupos[id], carrera)
	}
	conTitulo := len(ids) > 0
	if len(grupos[""]) > 0 {
		ids = append(ids, "")
	}
	var salida []any
	for _, id := range ids {
		var tarjetas []any
		for _, carrera := range grupos[id] {
			tarjetas = append(tarjetas, c.portadaCarrera(carrera, conTitulo))
		}
		g := M{"gCarrerasMap": tarjetas}
		if conTitulo {
			nombre := nombres[id]
			if id == "" {
				id = "otras"
				nombre = c.t("portada.carreras.otras")
			}
			g["id"] = "area-" + id
			g["conTitulo"] = vista("Inicio-4", M{"gNombre": nombre})
		}
		salida = append(salida, vista("Inicio-3", g))
	}
	return salida
}

func portadaOrden(a, b M) int {
	if d := n(a["paso"]) - n(b["paso"]); d != 0 {
		return d
	}
	if a["numero"] == nil && b["numero"] != nil {
		return 1
	}
	if b["numero"] == nil && a["numero"] != nil {
		return -1
	}
	return n(a["numero"]) - n(b["numero"])
}

func (c *contexto) portadaMaterias(id string) map[string]M {
	materias := map[string]M{}
	for _, m := range c.i.Materias {
		if s(m["carrera"]) == id {
			materias[s(m["id"])] = m
		}
	}
	return materias
}

func (c *contexto) portadaCarrera(carrera M, conTitulo bool) M {
	id := s(carrera["id"])
	materias := c.portadaMaterias(id)
	plan := slices.Clone(lista(carrera["materias"]))
	slices.SortStableFunc(plan, portadaOrden)
	var todas, visibles []string
	for _, m := range plan {
		tramo := s(m["id"])
		for _, k := range lista(materias[tramo]["clases"]) {
			if !si(k["carpeta"]) {
				continue
			}
			href := c.url(id, "tramos", tramo, dos(k["numero"]))
			todas = append(todas, href)
			if k["nivel"] != "profundizar" {
				visibles = append(visibles, href)
			}
		}
	}
	h := "h4"
	if conTitulo {
		h = "h5"
	}
	tarjeta := M{"HCarrera": elemento(h, M{"class": "tarjeta-titulo"}, M{"default": vista("Inicio-6", M{"href": c.url(id), "cTitulo": carrera["titulo"]})})}
	version := func(clase any, clases []string) M {
		if len(clases) == 0 {
			clave := "portada.carreras.sinClases"
			if clase != nil {
				clave = "profundizar.caminoOculto"
			}
			return vista("Inicio-9", M{"class": clase, "t": c.t(clave)})
		}
		href := clases[0]
		if len(visibles) > 0 {
			href = visibles[0]
		}
		return vista("Inicio-8", M{"class": clase, "class2": clase, "href": href,
			"portadaCarrerasDisponibles": c.t("portada.carreras.disponibles", M{"n": len(clases)}),
			"ariaLabel":                  c.t("portada.primeraClase", M{"tema": carrera["titulo"]}), "portadaClase": c.t("portada.clase")})
	}
	if len(todas) == len(visibles) {
		tarjeta["versionesMap"] = []any{version(nil, todas)}
	} else {
		tarjeta["id"] = "camino-" + id
		tarjeta["versionesLength"] = vista("Inicio-7", M{"ProfundizarElegido": c.vProfundizarElegido(M{"camino": id, "en": tarjeta["id"]})})
		tarjeta["versionesMap"] = []any{version("con-profundizar", todas), version("sin-profundizar", visibles)}
	}
	return vista("Inicio-5", tarjeta)
}

func (c *contexto) portadaColecciones() []any {
	var colecciones []any
	for _, id := range []string{"atajos", "capsulas"} {
		var temas []any
		for _, curso := range c.i.Cursos {
			if curso["coleccion"] != id {
				continue
			}
			tema := M{"href": c.url(id, s(curso["id"])), "titulo": curso["titulo"]}
			if id == "atajos" && si(curso["textoDePortada"]) {
				tema["texto"] = vista("Inicio-12", M{"texto": curso["textoDePortada"]})
			}
			lecturas := modelo.CatalogoCurso(c.i, curso)
			if len(lecturas) > 0 {
				duracion, inicio, accion := "portada.duracion", "portada.primeraCapsula", "portada.capsula"
				if id == "atajos" {
					duracion, inicio, accion = "portada.atajos.duracion", "portada.atajos.inicio", "portada.atajos.empezar"
				}
				datos := M{"href": lecturas[0]["href"], "ariaLabel": c.t(inicio, M{"tema": curso["titulo"]}), "t": c.t(accion)}
				if si(curso["borrador"]) {
					datos["borrador"] = vista("Inicio-14", M{"atajosBorrador": c.t("atajos.borrador")})
				}
				if modelo.TieneLecciones(curso) {
					datos["partes"] = modelo.TextosCurso(c.i, curso).T("atajos.partes", M{"n": len(lecturas)})
				}
				if !si(datos["partes"]) {
					minutos := 0
					for _, l := range lecturas {
						minutos += n(l["minutos"])
					}
					datos["partes"] = c.t(duracion, M{"n": len(lecturas), "min": minutos})
				}
				tema["lecturasLength"] = vista("Inicio-13", datos)
			}
			temas = append(temas, vista("Inicio-11", tema))
		}
		if len(temas) == 0 {
			continue
		}
		grupo := M{"id": id, "ariaLabelledby": id + "-titulo", "id2": id + "-titulo", "t": c.t("portada." + id + ".titulo"), "t4": c.t("portada." + id + ".texto"), "temasMap": temas}
		if id == "atajos" {
			grupo["id6"] = vista("Inicio-15", M{"href": c.url("atajos"), "atajosVer": c.t("atajos.ver")})
		}
		colecciones = append(colecciones, vista("Inicio-10", grupo))
	}
	return colecciones
}
