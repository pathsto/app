package sitio

import (
	"net/url"
	"os"
	"strings"
	"unicode/utf16"
)

const marcoMarca = "Paths To"

func marcoError(ruta string) bool { return ruta == "/404" || ruta == "/404/" || ruta == "/404.html" }
func (c *contexto) marcoSinPrefijo(ruta string) string {
	if marcoError(ruta) {
		return "/"
	}
	sin := strings.TrimPrefix(ruta, c.i.Prefijo)
	if sin == "" {
		return "/"
	}
	return sin
}

func marcoResumen(descripcion string) string {
	etiqueta := false
	plano := strings.Map(func(r rune) rune {
		switch r {
		case '<':
			etiqueta = true
		case '>':
			etiqueta = false
		case '`', '*', '_':
			return -1
		case '\ufeff':
			if !etiqueta {
				return ' '
			}
		default:
			if !etiqueta {
				return r
			}
		}
		return -1
	}, descripcion)
	plano = strings.Join(strings.Fields(plano), " ")
	// Los límites de la descripción se miden en unidades UTF-16.
	unidades := utf16.Encode([]rune(plano))
	if len(unidades) <= 160 {
		return plano
	}
	fin := 159
	for j := 158; j > 100; j-- {
		if unidades[j] == ' ' {
			fin = j
			break
		}
	}
	return strings.TrimRight(string(utf16.Decode(unidades[:fin])), " ,;:.") + "…"
}

func (c *contexto) vPagina(p M, slots ...M) M {
	var slot M
	if len(slots) > 0 {
		slot = slots[0]
	}
	caja := "caja"
	if p["ancho"] == "lectura" {
		caja = "caja-lectura"
	}
	titulo := s(p["titulo"])
	pestana := titulo
	if p["tituloPestana"] != nil {
		pestana = s(p["tituloPestana"])
	} else if !strings.Contains(titulo, marcoMarca) {
		pestana += " · " + marcoMarca
	}
	v := M{
		"lang": c.i.Codigo, "pestana": pestana, "href": c.activos.Cliente["fuentes/commissioner.woff2"].URL,
		"dataNombreCodigo": c.t("desplazar.codigo"), "dataNombreFormula": c.t("desplazar.formula"), "sitioSaltar": c.t("sitio.saltar"),
		"Encabezado": c.vEncabezado(M{"ruta": c.ruta}), "clases20": []any{"contenido", caja}, "valor": slot["default"],
		"Pie": c.vPie(M{"mejora": p["mejora"]}),
	}
	resumen := marcoResumen(s(p["descripcion"]))
	if resumen != "" {
		v["resumen"] = vista("Pagina-1", M{"content": resumen})
	}
	if si(p["sinIndexar"]) {
		v["sinIndexar"] = vista("Pagina-2", M{})
	}
	site := os.Getenv("SITE_URL")
	absoluta := func(ruta string) string {
		if site == "" {
			return ruta
		}
		base, err := url.Parse(site)
		if err != nil {
			panic(err)
		}
		u, err := base.Parse(ruta)
		if err != nil {
			panic(err)
		}
		return u.String()
	}
	if site != "" {
		og := M{"content": marcoMarca, "content1": pestana, "content3": absoluta(c.ruta), "content4": absoluta("/og.png"), "content5": c.t("sitio.imagen")}
		if resumen != "" {
			og["resumen"] = vista("Pagina-4", M{"content": resumen})
		}
		v["contextoSite"] = vista("Pagina-3", og)
		v["contextoSite6"] = vista("Pagina-5", M{"href": absoluta(c.ruta)})
	}
	if !marcoError(c.ruta) && len(c.datos.Idiomas) > 1 {
		var alternas []any
		for _, i := range c.datos.Idiomas {
			alternas = append(alternas, vista("Pagina-6", M{"hreflang": i, "href": absoluta(c.datos.PorIdioma[i].Prefijo + c.marcoSinPrefijo(c.ruta))}))
		}
		v["alternasLength"] = alternas
	}
	if len(c.datos.Ampliadas) > 0 {
		v["ObjectKeys"] = vista("Pagina-8", M{"jsonEnScript": jsonTexto(c.datos.Ampliadas)})
	}
	if b, mid := c.marcoUbicacion(); b != nil {
		if b.profundas {
			v["conProfundas"] = vista("Pagina-7", M{"ProfundizarElegido": c.vProfundizarElegido(M{"camino": b.camino["id"]})})
		}
		contenidos := c.marcoContenidos(b.contenidos[mid])
		if contenidos != nil {
			v["clases"] = M{"con-contenidos": true}
			v["contenidos"] = vista("Pagina-9", M{"Contenidos": c.vContenidos(M{"contenidos": contenidos, "pasos": p["pasos"]})})
		}
		nav := c.vNavegacion(M{"barra": c.marcoBarra(b, mid), "caja": caja, "conContenidos": contenidos != nil})
		if nav != nil {
			v["barraLength"] = vista("Pagina-11", M{"Navegacion": nav})
		}
		if !si(p["sinVecinas"]) {
			v["vecinasMap"] = c.marcoVecinas(caja)
		}
	}
	if si(p["migas"]) {
		v["migas"] = vista("Pagina-10", M{"clases": []any{"gufa-navegacion", "caja"}, "Migas": c.vMigas(p)})
	}
	cab := M{"titulo": titulo, "valor": slot["bajada"]}
	switch p["cabecera"] {
	case "hero":
		cab["clases"] = []any{"hero-dentro", caja, M{"con-arte": si(slot["arte"])}}
		cab["valor4"] = slot["arte"]
		if si(p["rotulo"]) {
			cab["rotulo"] = vista("Pagina-13", M{"rotulo": p["rotulo"]})
		}
		v["cabecera"] = vista("Pagina-12", cab)
	case nil, "simple":
		cab["clases"] = []any{"cabecera", caja}
		if si(p["rotulo"]) {
			cab["rotulo"] = vista("Pagina-15", M{"rotulo": p["rotulo"]})
		}
		v["cabecera19"] = vista("Pagina-14", cab)
	}
	if si(p["preguntarAlias"]) {
		v["preguntarAlias"] = vista("Pagina-16", M{"PreguntaAlias": c.vPreguntaAlias(M{"modo": "empezar"})})
	}
	if p["avisos"] == nil || si(p["avisos"]) {
		v["avisos"] = vista("Pagina-17", M{"AvisoGuardar": c.vAvisoGuardar(M{})})
	}
	return vista("Pagina", v)
}

func (c *contexto) marcoVecinas(caja string) []any {
	todas, visibles := c.vecinas(false), c.vecinas(true)
	var filas []any
	agregar := func(par M, clase string) {
		prev, next := obj(par["prev"]), obj(par["next"])
		if prev == nil && next == nil {
			return
		}
		v := M{"clases": []any{"gufa-pagina-vecinas", caja, clase}, "ariaLabel": c.t("sitio.vecinas")}
		if prev != nil {
			v["prev"] = vista("Pagina-19", M{"href": prev["href"], "sitioAnterior": c.t("sitio.anterior"), "prevLabel": prev["label"]})
		} else {
			v["prev"] = vista("Pagina-20", M{})
		}
		if next != nil {
			v["next"] = vista("Pagina-21", M{"href": next["href"], "sitioSiguiente": c.t("sitio.siguiente"), "nextLabel": next["label"]})
		}
		filas = append(filas, vista("Pagina-18", v))
	}
	if obj(todas["prev"])["href"] == obj(visibles["prev"])["href"] && obj(todas["next"])["href"] == obj(visibles["next"])["href"] {
		agregar(todas, "")
	} else {
		agregar(todas, "con-profundizar")
		agregar(visibles, "sin-profundizar")
	}
	return filas
}
