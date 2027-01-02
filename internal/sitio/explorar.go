package sitio

import (
	"github.com/pathsto/app/internal/textos"
	"golang.org/x/text/language"
	"golang.org/x/text/language/display"
)

// Los campos siguen el orden de JSON.stringify en data-textos.
type explorarTipos struct {
	Camino  string `json:"camino,omitempty"`
	Tramo   string `json:"tramo,omitempty"`
	Clase   string `json:"clase,omitempty"`
	Desafio string `json:"desafio,omitempty"`
	Atajo   string `json:"atajo,omitempty"`
	Capsula string `json:"capsula,omitempty"`
}
type explorarTextos struct {
	Tipos       explorarTipos `json:"tipos"`
	Buscando    string        `json:"buscando"`
	Encontrados textos.Plural `json:"encontrados"`
	Original    string        `json:"original"`
	Borrador    string        `json:"borrador"`
}

func (c *contexto) vexplorar(p M, slots ...M) M {
	cantidades := map[string]int{"": len(c.i.Registros)}
	for _, r := range c.i.Registros {
		cantidades[s(r["tipo"])]++
	}
	formas, err := c.i.T.Formas("explorar.encontrados")
	if err != nil {
		panic(err)
	}
	original := display.Tags(language.Make(c.i.Codigo)).Name(language.Make(c.datos.Idiomas[0]))
	etiquetas := explorarTextos{
		Buscando: c.t("explorar.buscando"), Encontrados: formas,
		Original: c.t("explorar.original", textos.Vars{"original": original}), Borrador: c.t("atajos.borrador"),
	}
	tipos := &etiquetas.Tipos
	filtros := []any{}
	for _, f := range []struct {
		id     string
		nombre *string
	}{
		{"", nil}, {"camino", &tipos.Camino}, {"tramo", &tipos.Tramo}, {"clase", &tipos.Clase},
		{"desafio", &tipos.Desafio}, {"atajo", &tipos.Atajo}, {"capsula", &tipos.Capsula},
	} {
		id := f.id
		clave := "explorar.todos"
		if id != "" {
			if cantidades[id] == 0 {
				continue
			}
			*f.nombre = c.t("explorar.tipos." + id)
			clave = "explorar.filtros." + id
		}
		filtros = append(filtros, vista("explorar-3", M{"value": id, "checked": id == "", "t": c.t(clave), "dataCuantos": id, "n": cantidades[id]}))
	}

	grupos := []any{}
	for _, grupo := range []struct {
		id, coleccion string
		elementos     []M
	}{
		{"camino", "", c.i.Carreras}, {"atajo", "atajos", c.i.Cursos}, {"capsula", "capsulas", c.i.Cursos},
	} {
		items := []any{}
		for _, x := range grupo.elementos {
			id := s(x["id"])
			href := c.url(id)
			if grupo.coleccion != "" {
				if x["coleccion"] != grupo.coleccion {
					continue
				}
				href = c.url(grupo.coleccion, id)
			}
			items = append(items, vista("explorar-5", M{"href": href, "titulo": x["titulo"]}))
		}
		if len(items) > 0 {
			grupos = append(grupos, vista("explorar-4", M{"t": c.t("explorar.filtros." + grupo.id), "itemsMap": items}))
		}
	}
	descripcion := c.t("explorar.descripcion")
	return vista("explorar", M{"Pagina": c.vPagina(M{
		"titulo": c.t("explorar.titulo"), "idioma": c.i.Codigo, "descripcion": descripcion, "cabecera": "simple", "avisos": false,
	}, M{
		"bajada": vista("explorar-1", M{"explorarDescripcion": descripcion}),
		"default": vista("explorar-2", M{
			"dataIndice": "/medios/pagefind/", "dataTextos": jsonTexto(etiquetas),
			"explorarSinJs":      c.t("explorar.sinJs"),
			"explorarEtiqueta":   c.t("explorar.etiqueta"),
			"explorarBuscar":     c.t("explorar.buscar"),
			"explorarAyuda":      c.t("explorar.ayuda"),
			"explorarTipo":       c.t("explorar.tipo"),
			"valor":              filtros,
			"explorarError":      c.t("explorar.error"),
			"explorarReintentar": c.t("explorar.reintentar"),
			"explorarResultados": c.t("explorar.resultados"),
			"explorarMas":        c.t("explorar.mas"),
			"explorarNada":       c.t("explorar.nada"),
			"explorarNadaAyuda":  c.t("explorar.nadaAyuda"),
			"explorarNadaTipo":   c.t("explorar.nadaTipo"),
			"explorarVerTodos":   c.t("explorar.verTodos"),
			"explorarCapacidad":  c.t("explorar.capacidad"),
			"explorarRecorrer":   c.t("explorar.recorrer"),
			"gruposMap":          grupos,
		}),
	})})
}
