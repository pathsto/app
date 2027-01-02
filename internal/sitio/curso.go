package sitio

import (
	"strings"

	"github.com/pathsto/app/internal/modelo"
	"github.com/pathsto/app/internal/textos"
)

// El orden de los campos conserva el JSON que recibe el navegador.
type cursoEntrada struct {
	ID           string `json:"id"`
	Titulo       any    `json:"titulo"`
	Href         any    `json:"href"`
	SinPreguntas any    `json:"sinPreguntas,omitempty"`
	Minutos      any    `json:"minutos,omitempty"`
	Optativa     any    `json:"optativa,omitempty"`
	Grupo        any    `json:"grupo,omitempty"`
	Rapida       any    `json:"rapida,omitempty"`
	Preparacion  any    `json:"preparacion,omitempty"`
}

type cursoSecciones struct {
	Lectura  string `json:"lectura"`
	Practica string `json:"practica"`
	Solucion string `json:"solucion"`
	Memoria  string `json:"memoria"`
}

type cursoDatos struct {
	Secciones *cursoSecciones `json:"secciones,omitempty"`
	Curso     any             `json:"curso"`
	Repaso    any             `json:"repaso"`
	Repasar   M               `json:"repasar"`
	Faltan    M               `json:"faltan,omitempty"`
	MasHechas M               `json:"masHechas,omitempty"`
	DelRapido string          `json:"delRapido,omitempty"`
	Catalogo  []cursoEntrada  `json:"catalogo"`
	Elegir    string          `json:"elegir,omitempty"`
	Seguir    string          `json:"seguir"`
	Terminado string          `json:"terminado"`
	Leidas    string          `json:"leidas"`
}

type cursoPlan struct {
	curso, inicio          M
	trad                   *textos.T
	url                    string
	atajo, etapas, rapidas bool
	partes                 []M
	grupos                 []string
	opcionesRapidas        map[string]int
	obligatorias           map[string]int
	sinPreguntas           map[string]bool
	primera                M
	resumen                string
	datos                  cursoDatos
}

func (c *contexto) cursoPlan(curso M) *cursoPlan {
	plan := &cursoPlan{
		curso:           curso,
		inicio:          modelo.InicioCurso(c.i, curso),
		trad:            modelo.TextosCurso(c.i, curso),
		url:             c.url(s(curso["coleccion"]), s(curso["id"])),
		atajo:           curso["coleccion"] == "atajos",
		etapas:          si(curso["etapas"]),
		partes:          cursoPartes(curso),
		opcionesRapidas: map[string]int{},
		obligatorias:    map[string]int{},
		sinPreguntas:    map[string]bool{},
	}
	t := plan.trad.T
	porID := map[string]M{}
	for _, p := range plan.partes {
		porID[s(p["id"])] = p
		if g := s(p["grupo"]); g != "" {
			if _, ok := plan.opcionesRapidas[g]; !ok {
				plan.grupos = append(plan.grupos, g)
				plan.opcionesRapidas[g] = 0
			}
			if si(p["rapida"]) {
				plan.opcionesRapidas[g]++
			}
		}
		plan.rapidas = plan.rapidas || si(p["rapida"])
	}
	catalogo := modelo.CatalogoCurso(c.i, curso)
	entradas := make([]cursoEntrada, 0, len(catalogo))
	var menor, mayor int
	for j, k := range catalogo {
		id := s(k["id"])
		p := porID[id]
		entradas = append(entradas, cursoEntrada{
			id,
			k["titulo"],
			k["href"],
			k["sinPreguntas"],
			p["minutos"],
			p["optativa"],
			p["grupo"],
			p["rapida"],
			p["preparacion"],
		})
		plan.sinPreguntas[id] = si(k["sinPreguntas"])
		if !si(p["grupo"]) && !si(p["optativa"]) {
			if plan.primera == nil {
				plan.primera = k
			}
			unidad, _, _ := strings.Cut(id, "/")
			plan.obligatorias[unidad]++
		}
		minutos := n(k["minutos"])
		if j == 0 {
			menor, mayor = minutos, minutos
		}
		menor, mayor = min(menor, minutos), max(mayor, minutos)
	}
	if plan.primera == nil && len(catalogo) > 0 {
		plan.primera = catalogo[0]
	}
	cantidad := t("capsulas.cuenta", M{"n": len(catalogo)})
	switch {
	case modelo.TieneLecciones(curso):
		plan.resumen = t("atajos.partes", M{"n": len(catalogo)})
	case !si(curso["individual"]) && mayor-menor == 1:
		plan.resumen = t("atajos.duracion", M{"cantidad": cantidad, "min": menor, "max": mayor})
	case si(plan.inicio["resumen"]):
		plan.resumen = s(plan.inicio["resumen"])
	default:
		plan.resumen = cantidad
	}
	cuantas := func(clave string) M { return M{"one": t(clave, M{"n": 1}), "other": t(clave, M{"n": "{n}"})} }
	cuenta := M{"n": "{n}", "total": "{total}"}
	d := cursoDatos{
		Curso:     curso["id"],
		Repaso:    obj(curso["banco"])["repaso"],
		Repasar:   cuantas("capsulas.repasar"),
		Catalogo:  entradas,
		Terminado: t("capsulas.terminado"),
		Leidas:    t("capsulas.leidas", cuenta),
	}
	if plan.atajo {
		d.Secciones = &cursoSecciones{
			t("atajos.secciones.lectura"),
			t("atajos.secciones.practica"),
			t("atajos.secciones.solucion"),
			t("atajos.secciones.memoria"),
		}
		d.Seguir = t("atajos.seguir", M{"titulo": "{titulo}", "seccion": "{seccion}"})
	} else {
		d.Seguir = t("capsulas.seguir", M{"titulo": "{titulo}"})
	}
	if plan.etapas {
		d.Elegir = t("lecciones.elegir")
	}
	if plan.rapidas {
		d.Faltan = cuantas("recorridos.faltan")
		d.MasHechas = cuantas("recorridos.masHechas")
		d.DelRapido = t("recorridos.hechas", cuenta)
	}
	plan.datos = d
	return plan
}

func (c *contexto) vCurso(p M, slots ...M) M {
	curso := obj(p["curso"])
	plan := c.cursoPlan(curso)
	t := plan.trad.T
	pagina := M{"titulo": curso["titulo"], "idioma": c.i.Codigo, "descripcion": curso["descripcion"], "cabecera": "hero"}
	cuerpo := M{"JSONStringify": jsonTexto(plan.datos), "clases": M{"atajo-plan": plan.atajo}}
	etiqueta := ""
	if plan.atajo {
		etiqueta = "div"
		pagina["rotulo"] = t("atajos.rotulo")
		pagina["migas"] = []M{{"texto": t("atajos.titulo"), "href": c.url("atajos")}, {"texto": curso["titulo"]}}
		cuerpo["dataAtajo"] = true
		var fuentes []any
		for _, r := range lista(curso["recursos"]) {
			titulo := r["titulo"]
			if titulo == nil {
				titulo = r["url"]
			}
			fuentes = append(fuentes, vista("Curso-41", M{
				"href":     r["url"],
				"hreflang": r["idioma"],
				"rTitulo":  titulo,
				"rAutor":   r["autor"],
				"mdLinea":  c.i.Motor.MDLinea(s(r["por_que"])),
			}))
		}
		if len(fuentes) > 0 {
			cuerpo["fuentesLength"] = vista("Curso-40", M{"capsulasFuentes": t("capsulas.fuentes"), "fuentesMap": fuentes})
		}
	} else {
		pagina["rotulo"] = t("capsulas.rotuloCurso")
	}
	unidades, cierres := c.cursoUnidades(plan)
	principal := M{"ariaLabelledby": "unidades-titulo", "id": "unidades-titulo", "capsulasUnidades": t("capsulas.unidades"), "cursoUnidadesMap": unidades}
	if plan.etapas {
		principal["ariaLabelledby"] = "etapas"
		principal["id"] = "etapas"
		principal["tabindex"] = "-1"
	}
	if inicio := plan.inicio; inicio != nil {
		principal["presentacion"] = vista("Curso-20", M{"Md": c.vMd(M{"html": inicio["html"], "idioma": inicio["idioma"], "pagina": c.i.Codigo, "class": "lectura"})})
	}
	if plan.rapidas {
		principal["rapidasLength"] = vista("Curso-21", M{"ElegirRecorrido": c.vElegirRecorrido(M{"curso": curso, "idioma": c.i.Codigo, "partes": plan.partes})})
		principal["rapidasLength6"] = vista("Curso-22", M{
			"dataSoloRapido":     t("recorridos.soloRapido"),
			"recorridosVerTodas": t("recorridos.verTodas", M{"n": len(plan.datos.Catalogo)}),
		})
		principal["rapidasLength7"] = vista("Curso-23", M{})
	}
	if !plan.atajo {
		principal["valor"] = vista("Curso-24", M{"capsulasUnidadesBajada": t("capsulas.unidadesBajada")})
	} else if !plan.etapas && len(lista(curso["unidades"])) == 1 && !si(plan.inicio["tieneIndice"]) {
		principal["atajo"] = vista("Curso-25", M{"atajosOrden": t("atajos.orden")})
	}
	var secciones []any
	for _, g := range plan.grupos {
		id := "eleccion-" + g
		v := M{
			"dataEleccion":        g,
			"ariaLabelledby":      id,
			"id":                  id,
			"unSolo":              plan.datos.Elegir,
			"class":               "gufa-nota ",
			"leccionesElegirNota": t("lecciones.elegirNota"),
			"suyasMap":            cierres[g],
		}
		if plan.opcionesRapidas[g] == 1 {
			v["unSolo"] = vista("Curso-38", M{"leccionesElegir": plan.datos.Elegir, "recorridosCierre": t("recorridos.cierre")})
			v["class"] = "gufa-nota solo-completo"
		}
		secciones = append(secciones, vista("Curso-37", v))
	}
	principal["cierresMap"] = secciones
	cuerpo["Principal"] = elemento(etiqueta, M{"class": "atajo-principal"}, M{"default": vista("Curso-19", principal)})
	return vista("Curso", M{"Pagina": c.vPagina(pagina, M{"bajada": c.cursoBajada(plan, cierres), "default": vista("Curso-18", cuerpo)})})
}
