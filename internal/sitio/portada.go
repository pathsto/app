package sitio

import "github.com/pathsto/app/internal/modelo"

func (c *contexto) v404(p M, slots ...M) M {
	var otros []any
	for _, id := range c.datos.Idiomas {
		if id == c.i.Codigo {
			continue
		}
		i := c.datos.PorIdioma[id]
		otros = append(otros, vista("404-3", M{"lang": id, "traductor": i.T.T("error404.texto"), "href": i.Prefijo + "/", "traductor3": i.T.T("error404.portada")}))
	}
	return vista("404", M{"Pagina": c.vPagina(M{"titulo": c.t("error404.titulo"), "idioma": c.i.Codigo, "rotulo": c.t("error404.rotulo"), "descripcion": c.t("error404.texto"), "avisos": false}, M{
		"bajada":  vista("404-1", M{"error404Texto": c.t("error404.texto")}),
		"default": vista("404-2", M{"error404Portada": c.t("error404.portada"), "encabezadoAvance": c.t("encabezado.avance"), "otrosMap": otros}),
	})})
}

func (c *contexto) vacerca(p M, slots ...M) M {
	d, _ := c.textos.Acerca(c.i.Codigo)
	return vista("acerca", M{"Pagina": c.vPagina(M{"titulo": d.Titulo, "idioma": c.i.Codigo, "descripcion": d.Descripcion, "cabecera": "hero", "ancho": "lectura"}, M{
		"bajada":  vista("acerca-1", M{"frontmatterDescription": d.Descripcion}),
		"default": vista("acerca-2", M{"frontmatterBody": acercaHTML(d.Cuerpo)}),
	})})
}

func (c *contexto) vatajos(p M, slots ...M) M {
	var tarjetas []any
	for _, curso := range c.i.Cursos {
		if curso["coleccion"] != "atajos" {
			continue
		}
		cuenta := 0
		for _, u := range lista(curso["unidades"]) {
			for _, k := range lista(u["capsulas"]) {
				if si(k["carpeta"]) {
					cuenta++
				}
			}
		}
		clave := "capsulas.cuenta"
		if modelo.TieneLecciones(curso) {
			clave = "atajos.partes"
		}
		tarjeta := M{"href": c.url("atajos", s(curso["id"])), "cursoTitulo": curso["titulo"], "textosDe": modelo.TextosCurso(c.i, curso).T(clave, M{"n": cuenta})}
		if si(curso["descripcion"]) {
			tarjeta["cursoDescripcion"] = vista("atajos-6", M{"cursoDescripcion": curso["descripcion"]})
		}
		if si(curso["borrador"]) {
			tarjeta["cursoBorrador"] = c.t("atajos.borrador") + " · "
		}
		tarjetas = append(tarjetas, vista("atajos-5", tarjeta))
	}
	contenido := vista("atajos-4", M{"atajosMap": tarjetas})
	if len(tarjetas) == 0 {
		contenido = vista("atajos-3", M{"atajosVacio": c.t("atajos.vacio")})
	}
	return vista("atajos", M{"Pagina": c.vPagina(M{"titulo": c.t("atajos.titulo"), "idioma": c.i.Codigo, "descripcion": c.t("atajos.descripcion"), "cabecera": "hero"}, M{
		"bajada":  vista("atajos-1", M{"atajosDescripcion": c.t("atajos.descripcion")}),
		"default": vista("atajos-2", M{"atajosLength": contenido}),
	})})
}
