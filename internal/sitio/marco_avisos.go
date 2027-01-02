package sitio

import (
	"strings"
	"unicode/utf8"

	"golang.org/x/text/cases"
	"golang.org/x/text/language"
	"golang.org/x/text/language/display"
)

func (c *contexto) vEncabezado(p M, slots ...M) M {
	ruta := s(p["ruta"])
	actual := func(href string) any { return marcoActual(ruta == href || ruta+"/" == href) }
	var otros []any
	for _, i := range c.datos.Idiomas {
		if i == c.i.Codigo {
			continue
		}
		tag := language.Make(i)
		nombre := display.Languages(tag).Name(tag)
		if nombre == "" {
			nombre = i
		}
		_, ancho := utf8.DecodeRuneInString(nombre)
		nombre = cases.Upper(tag).String(nombre[:ancho]) + nombre[ancho:]
		otros = append(otros, vista("Encabezado-1", M{"href": c.datos.PorIdioma[i].Prefijo + c.marcoSinPrefijo(ruta), "lang": i, "hreflang": i, "title": nombre, "ariaLabel": nombre, "iToUpperCase": strings.ToUpper(i)}))
	}
	explorar, avance := c.url("explorar"), c.url("mi-avance")
	sin, con := c.t("encabezado.avance"), c.t("sesion.conAlias")
	return vista("Encabezado", M{
		"ariaLabel": c.t("encabezado.nav"), "href": c.url(), "ariaLabel2": c.t("encabezado.inicio"), "MARCA": marcoMarca,
		"href4": explorar, "ariaCurrent": actual(explorar), "encabezadoExplorar": c.t("encabezado.explorar"),
		"href7": avance, "ariaCurrent8": actual(avance), "dataTextos": jsonTexto(struct {
			Sin string `json:"sinAlias"`
			Con string `json:"conAlias"`
		}{sin, con}),
		"encabezadoAvance": sin, "valor": M{"conAlias": con}, "otrosMap": otros,
	})
}
func (c *contexto) vProfundizarElegido(p M, slots ...M) M {
	return vista("ProfundizarElegido", M{"valor": M{"clave": "gufa-profundizar-" + s(p["camino"]), "cambio": "gufa:profundizar", "en": p["en"]}})
}
func (c *contexto) vPreguntaAlias(p M, slots ...M) M {
	campo := "alias-" + s(p["modo"])
	nota := campo + "-nota"
	t := func(k string) string { return c.t("avisos.alias." + k) }
	textos := struct {
		Listo    string `json:"listo"`
		ConLlave string `json:"listoConLlave"`
		Guardado string `json:"guardado"`
		Borrado  string `json:"borrado"`
	}{t("listo"), t("listoConLlave"), t("guardado"), t("borrado")}
	v := M{"dataTextos": jsonTexto(textos), "for": campo, "avisosAliasOpcional": t("opcional"), "maxlength": 40, "ariaDescribedby": nota, "avisosAliasNota": t("nota"), "avisosAliasGuardar": t("guardar")}
	nombre := "PreguntaAlias-2"
	if p["modo"] == "editar" {
		nombre = "PreguntaAlias-1"
		v["avisosAliasTitulo"] = t("titulo")
		v["avisosAliasCampo"] = t("campo")
		v["id"], v["id8"] = campo, nota
		v["avisosAliasBorrar"] = t("borrar")
	} else {
		v["ariaLabel"] = t("rotulo")
		v["avisosAliasPregunta"] = t("pregunta")
		v["id"], v["id7"] = nota, campo
		v["avisosAliasSaltear"] = t("saltear")
		v["avisosAliasOfrecer"] = t("ofrecer")
		v["href"] = c.url("mi-avance") + "#guardar"
		v["avisosAliasCrear"] = t("crear")
		v["avisosAliasCerrar"] = t("cerrar")
	}
	return vista("PreguntaAlias", M{"modo": vista(nombre, v)})
}
func (c *contexto) vAvisoGuardar(p M, slots ...M) M {
	id := "aviso-guardar"
	v := M{"ariaLabel": c.t("avisos.guardar.rotulo"), "avisosGuardarTexto": c.t("avisos.guardar.texto"), "href": c.url("mi-avance") + "#guardar", "avisosGuardarBoton": c.t("avisos.guardar.boton"), "avisosGuardarAhoraNo": c.t("avisos.guardar.ahoraNo"), "valor": M{"cada": 3}}
	if si(p["alTerminar"]) {
		id += "-fin"
		v["dataAlTerminar"] = ""
	} else if si(p["entrePasos"]) {
		id += "-pasos"
	}
	if si(p["entrePasos"]) {
		v["dataEntrePasos"] = ""
	}
	v["id"], v["dataAvisoVoz"] = id, id
	return vista("AvisoGuardar", v)
}
