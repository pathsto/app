package sitio

import (
	"slices"
	"strings"
)

type grafoFuente struct {
	recurso           M
	creditos, motivos []string
	clases            []int
	base, citada      bool
}

func grafoAgregar[T comparable](xs []T, x T) []T {
	if slices.Contains(xs, x) {
		return xs
	}
	return append(xs, x)
}

func grafoFuentes(m M) []*grafoFuente {
	var fuentes []*grafoFuente
	porURL, porRef := map[string]*grafoFuente{}, map[string]*grafoFuente{}
	for _, r := range lista(m["recursos"]) {
		url := s(r["url"])
		f := porURL[url]
		if f == nil {
			f = &grafoFuente{recurso: r}
			fuentes = append(fuentes, f)
			porURL[url] = f
		}
		porRef[s(r["id"])] = f
		f.creditos = grafoAgregar(f.creditos, s(r["autor"])+" · "+s(r["licencia"]))
		f.motivos = grafoAgregar(f.motivos, s(r["por_que"]))
	}
	for _, cl := range lista(m["clases"]) {
		if !si(cl["carpeta"]) {
			continue
		}
		detalle := obj(cl["detalle"])
		numero := n(cl["numero"])
		// Las citas editoriales prevalecen sobre los recursos de los pasos.
		for _, obra := range lista(detalle["bibliografia"]) {
			if f := porRef[s(obra["ref"])]; f != nil {
				f.clases = grafoAgregar(f.clases, numero)
				f.base = obra["grupo"] == "base" || (f.citada && f.base)
				f.citada = true
			}
		}
		for _, paso := range lista(detalle["pasos"]) {
			ref, ok := paso["ref"].(string)
			if f := porRef[ref]; ok && paso["tipo"] == "recurso" && f != nil {
				f.clases = grafoAgregar(f.clases, numero)
				if !f.citada {
					f.base = true
				}
			}
		}
	}
	return fuentes
}

func (c *contexto) grafoObra(m M, f *grafoFuente, titulos map[int]string) M {
	r := f.recurso
	var motivos, enlaces []any
	for _, texto := range f.motivos {
		motivos = append(motivos, vista("bibliografia-8", M{"enLinea": c.i.Motor.EnLinea(texto)}))
	}
	for _, num := range f.clases {
		numero := dos(num)
		enlaces = append(enlaces, vista("bibliografia-10", M{
			"href": c.url(s(m["carrera"]), "tramos", s(m["id"]), numero), "numero": numero,
			"ariaLabel": c.t("recorridoTramo.clase", M{"numero": numero, "titulo": titulos[num]}),
		}))
	}
	d := M{"href": r["url"], "hreflang": r["idioma"], "rTitulo": r["titulo"], "valor": strings.Join(f.creditos, " / "), "valor5": motivos}
	if r["titulo"] == nil {
		d["rTitulo"] = r["url"]
	}
	if r["tipo"] == "video" {
		d["rTipo"] = c.t("recorridoTramo.video") + " · "
	}
	if len(enlaces) > 0 {
		d["clasesLength"] = vista("bibliografia-9", M{"materiaClases": c.t("materia.clases"), "clasesMap": enlaces})
	}
	return vista("bibliografia-7", d)
}

func (c *contexto) vbibliografia(p M, slots ...M) M {
	m := obj(p["materia"])
	t := c.t
	fuentes := grafoFuentes(m)
	titulos := map[int]string{}
	for _, cl := range lista(m["clases"]) {
		titulos[n(cl["numero"])] = s(cl["titulo"])
	}
	porClase := map[int]int{}
	for _, u := range lista(m["desafios"]) {
		for _, num := range cadenas(u["clases"]) {
			if _, ok := porClase[n(num)]; !ok {
				porClase[n(num)] = n(u["numero"])
			}
		}
	}
	d := M{}
	var grupos []any
	for _, base := range []bool{true, false} {
		obras := map[int][]any{}
		var unidades []int
		for _, f := range fuentes {
			if f.base != base {
				continue
			}
			// Las obras sin unidad o compartidas entre unidades van primero.
			unidad := 0
			for i, num := range f.clases {
				if i > 0 && unidad != porClase[num] {
					unidad = 0
					break
				}
				unidad = porClase[num]
			}
			if obras[unidad] == nil {
				unidades = append(unidades, unidad)
			}
			obras[unidad] = append(obras[unidad], c.grafoObra(m, f, titulos))
		}
		if len(unidades) == 0 {
			continue
		}
		slices.Sort(unidades)
		var listas []any
		for _, u := range unidades {
			valores := M{"obrasMap": obras[u]}
			if u != 0 {
				valores["unidad"] = vista("bibliografia-6", M{"materiaUnidad": t("materia.unidad", M{"n": u})})
			}
			listas = append(listas, vista("bibliografia-5", valores))
		}
		id, clave := "fuentes-base", "recorridoTramo.base"
		if !base {
			id, clave = "para-profundizar", "profundizar.etiqueta"
			d["fuentesSome"] = vista("bibliografia-3", M{"recorridoTramoSaltar": t("recorridoTramo.saltar")})
		}
		grupos = append(grupos, vista("bibliografia-4", M{"id": id, "titulo": t(clave), "listasMap": listas}))
	}
	d["gruposMap"] = grupos
	titulo := t("materia.bibliografia")
	return vista("bibliografia", M{"Pagina": c.vPagina(M{
		"titulo": titulo, "tituloPestana": titulo + " · " + s(m["titulo"]), "idioma": p["idioma"], "ancho": "lectura", "sinVecinas": true,
	}, M{
		"bajada":  vista("bibliografia-1", M{"materiaTitulo": m["titulo"], "recorridoTramoFuentes": t("recorridoTramo.fuentes", M{"n": len(fuentes)})}),
		"default": vista("bibliografia-2", d),
	})})
}
