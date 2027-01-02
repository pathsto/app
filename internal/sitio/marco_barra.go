package sitio

import (
	"cmp"
	"maps"
	"slices"
	"strconv"
	"strings"
)

// El índice se comparte entre páginas. Sólo las entradas de la barra local
// llevan la marca de página actual; el recorrido nunca se modifica.
type marcoIndice struct {
	camino                    M
	profundas                 bool
	inicio, tramos, recorrido []M
	grupos                    map[string]M
	contenidos                map[string]M
}
type marcoClave struct{ idioma, camino string }

func marcoEnlace(nombre, href string) M {
	return M{"type": "link", "href": href, "label": nombre, "attrs": M{}, "isCurrent": false}
}
func marcoGrupo(nombre string, entradas []M) M {
	return M{"type": "group", "label": nombre, "entries": entradas, "collapsed": false}
}

func (c *contexto) marcoUbicacion() (*marcoIndice, string) {
	partes := strings.FieldsFunc(strings.TrimPrefix(c.ruta, c.i.Prefijo), func(r rune) bool { return r == '/' })
	if len(partes) == 0 {
		return nil, ""
	}
	tramo := ""
	if len(partes) >= 3 && partes[1] == "tramos" {
		tramo = partes[2]
	}
	clave := marcoClave{c.i.Codigo, partes[0]}
	if x, ok := c.barras.Load(clave); ok {
		return x.(*marcoIndice), tramo
	}
	for _, camino := range c.i.Carreras {
		if camino["id"] == clave.camino {
			x, _ := c.barras.LoadOrStore(clave, c.marcoCrear(camino))
			return x.(*marcoIndice), tramo
		}
	}
	return nil, ""
}
func (c *contexto) marcoCrear(camino M) *marcoIndice {
	id := s(camino["id"])
	b := &marcoIndice{camino: camino, grupos: map[string]M{}, contenidos: map[string]M{}}
	b.inicio = []M{marcoEnlace(c.t("barra.carrera"), c.url(id)), marcoEnlace(c.t("barra.correlatividades"), c.url(id, "correlatividades"))}
	b.recorrido = append([]M{marcoEnlace(c.t("barra.inicio"), c.i.Prefijo+"/")}, b.inicio...)
	materiales := map[string]M{}
	for _, m := range c.i.Materias {
		if m["carrera"] == id {
			materiales[s(m["id"])] = m
		}
	}
	plan := slices.Clone(lista(camino["materias"]))
	slices.SortStableFunc(plan, func(a, b M) int {
		if d := cmp.Compare(n(a["paso"]), n(b["paso"])); d != 0 {
			return d
		}
		if a["numero"] == nil && b["numero"] != nil {
			return 1
		}
		if b["numero"] == nil && a["numero"] != nil {
			return -1
		}
		return cmp.Compare(n(a["numero"]), n(b["numero"]))
	})
	for lugar, ref := range plan {
		mid := s(ref["id"])
		m := materiales[mid]
		if m == nil {
			continue
		}
		raiz := c.url(id, "tramos", mid)
		titulo := s(ref["titulo"])
		enlaces := []M{marcoEnlace(c.t("barra.programa"), raiz)}
		datos := M{"materia": M{"titulo": titulo, "href": raiz}, "ambito": m["ambito"]}
		if m["ambito"] != id {
			datos["antes"] = id
		}
		var clases, desafios []M
		for _, x := range lista(m["clases"]) {
			profunda := x["nivel"] == "profundizar"
			b.profundas = b.profundas || profunda
			if !si(x["carpeta"]) {
				continue
			}
			numero := dos(x["numero"])
			rotulo, _, _ := strings.Cut(s(x["titulo"]), ":")
			href := raiz + numero + "/"
			e := marcoEnlace(s(x["numero"])+". "+rotulo, href)
			if profunda {
				e["profunda"] = true
			}
			enlaces = append(enlaces, e)
			clases = append(clases, M{"titulo": rotulo, "href": href, "id": mid + "/" + numero, "numero": x["numero"], "profunda": profunda, "pasos": len(lista(obj(x["detalle"])["pasos"]))})
		}
		for _, d := range lista(m["desafios"]) {
			if !si(d["carpeta"]) {
				continue
			}
			rotulo := c.t("barra.desafio", M{"numero": d["numero"]})
			href := raiz + "desafios/" + dos(d["numero"]) + "/"
			enlaces = append(enlaces, marcoEnlace(rotulo, href))
			desafios = append(desafios, M{"titulo": rotulo, "href": href})
		}
		if len(clases) == 0 {
			titulo = c.t("barra.sinClases", M{"t": titulo})
		} else if si(m["evaluacion"]) {
			href := raiz + "evaluarte/"
			rotulo := c.t("barra.evaluacion")
			enlaces = append(enlaces, marcoEnlace(rotulo, href))
			datos["evaluacion"] = M{"titulo": rotulo, "href": href}
		}
		datos["clases"], datos["desafios"] = clases, desafios
		b.contenidos[mid] = datos
		b.grupos[mid] = marcoGrupo(titulo, enlaces)
		b.tramos = append(b.tramos, marcoEnlace(strconv.Itoa(lugar+1)+". "+titulo, raiz))
		b.recorrido = append(b.recorrido, enlaces...)
	}
	b.recorrido = append(b.recorrido, marcoEnlace(c.t("barra.cuenta"), c.url("mi-avance")+"#guardar"), marcoEnlace(c.t("barra.acerca"), c.url("acerca")))
	return b
}

func (c *contexto) marcoBarra(b *marcoIndice, mid string) []M {
	entradas := b.tramos
	if g := b.grupos[mid]; g != nil {
		entradas = []M{g}
	}
	grupo := marcoGrupo(s(b.camino["titulo"]), slices.Concat(b.inicio, entradas))
	var marcar func([]M) []M
	marcar = func(listaBase []M) []M {
		salida := make([]M, len(listaBase))
		for i, e := range listaBase {
			x := maps.Clone(e)
			if e["type"] == "link" {
				x["isCurrent"] = e["href"] == c.ruta
			} else {
				x["entries"] = marcar(lista(e["entries"]))
			}
			salida[i] = x
		}
		return salida
	}
	return marcar([]M{b.recorrido[0], grupo, b.recorrido[len(b.recorrido)-2], b.recorrido[len(b.recorrido)-1]})
}
func (c *contexto) vecinas(ocultar bool) M {
	b, _ := c.marcoUbicacion()
	v := M{}
	if b == nil {
		return v
	}
	for i, e := range b.recorrido {
		if e["href"] != c.ruta {
			continue
		}
		for paso, k := range map[int]string{-1: "prev", 1: "next"} {
			for j := i + paso; j >= 0 && j < len(b.recorrido); j += paso {
				vecina := b.recorrido[j]
				if !ocultar || !si(vecina["profunda"]) {
					v[k] = vecina
					break
				}
			}
		}
		break
	}
	return v
}
