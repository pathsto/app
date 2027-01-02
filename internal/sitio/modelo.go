package sitio

import (
	"github.com/pathsto/app/internal/modelo"
	"github.com/pathsto/app/internal/textos"
)

type M = map[string]any
type contexto struct {
	*generador
	datos *modelo.Datos
	i     *modelo.Idioma
	ruta  string
}

func (c *contexto) url(partes ...string) string                { return modelo.URL(c.i, partes...) }
func (c *contexto) t(clave string, vars ...textos.Vars) string { return c.i.T.T(clave, vars...) }
func s(v any) string                                           { return modelo.S(v) }
func n(v any) int                                              { return modelo.N(v) }
func si(v any) bool                                            { return modelo.Si(v) }
func obj(v any) M                                              { return modelo.Obj(v) }
func lista(v any) []M                                          { return modelo.Lista(v) }
func cadenas(v any) []string                                   { return modelo.Cadenas(v) }
func dos(v any) string                                         { return modelo.Dos(v) }
func jsonTexto(v any) string                                   { return modelo.JSON(v) }
func sinFormato(v string) string                               { return modelo.SinFormato(v) }

func vista(nombre string, valores M) M { return M{"n": nombre, "v": valores} }
func elemento(nombre string, attrs, slots M) any {
	if nombre == "" {
		return slots["default"]
	}
	return vista(nombre, M{"contenido": slots["default"], "clase": attrs["class"], "pregunta": attrs["data-pregunta"], "id": attrs["id"], "tabindex": attrs["tabindex"]})
}

func (c *contexto) markdown(html any, idioma, pagina string) M {
	x := M{"html": html, "idioma": idioma, "pagina": pagina}
	if idioma != pagina {
		nombre := tramoIdioma(idioma, pagina)
		x["nota"] = c.textos.Traductor(pagina).T("idioma.sinTraducir", M{"original": nombre})
	}
	return x
}
func (c *contexto) vMd(p M, slots ...M) M {
	idioma, pagina := s(p["idioma"]), s(p["pagina"])
	v := M{"clases": []any{"gufa-md", p["class"]}, "hidden": p["hidden"], "contextoMarkdown": c.markdown(p["html"], idioma, pagina)}
	if idioma != pagina {
		v["lang"] = idioma
	}
	return vista("Md", v)
}
