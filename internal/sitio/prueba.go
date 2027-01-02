package sitio

import (
	"maps"
	"math"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"github.com/pathsto/app/internal/modelo"
	"github.com/pathsto/app/internal/textos"
)

type pruebaDatos struct {
	m, ev, vf, regla, midio         M
	dir, idioma, volver, href, modo string
	preguntas, criterios            []M
	cubiertas, publicadas           []int
	fuera, nombres, titulos, marcas []string
	total, por, minimo, parcial     int
	aprueba, apruebaParcial         float64
	requisito, requisitoParcial     string
	tramos                          []M
	niveles                         bool
	cuentan                         map[int]bool
}

func pruebaNums(v any) []int {
	if xs, ok := v.([]int); ok {
		return slices.Clone(xs)
	}
	out := []int{}
	for _, x := range cadenas(v) {
		out = append(out, n(x))
	}
	return out
}
func pruebaOrden(xs []int) []int { slices.Sort(xs); return slices.Compact(xs) }
func pruebaValor(x any, def int) int {
	if x == nil {
		return def
	}
	return n(x)
}
func pruebaPrefijo(q M) string {
	id := s(q["id"])
	if j := strings.LastIndexByte(id, '-'); j >= 0 && j < len(id)-1 {
		return id[:j]
	}
	return id
}
func (c *contexto) pruebaSinTraducir(en string) string {
	return c.t("idioma.sinTraducir", M{"original": tramoIdioma(en, c.i.Codigo)})
}

func (c *contexto) pruebaNumero(x float64) string {
	a := strconv.FormatFloat(math.Round(math.Abs(x)*100)/100, 'f', -1, 64)
	if x < 0 {
		a = "−" + a
	}
	if c.i.Codigo == "es" {
		a = strings.Replace(a, ".", ",", 1)
	}
	return a
}
func (c *contexto) pruebaPuntos(x float64) string {
	return c.t("vf.cuantosPuntos", M{"n": x, "numero": c.pruebaNumero(x)})
}
func (c *contexto) pruebaRequisito(a float64, total, minimo int) string {
	return c.t("vf.requisito", M{"aprueba": c.pruebaNumero(a), "puntosAprueba": c.pruebaPuntos(a), "n": total, "puntosN": c.pruebaPuntos(float64(total)), "puntosMin": c.pruebaPuntos(float64(minimo))})
}

func (c *contexto) pruebaDatos(m M, todas bool) *pruebaDatos {
	ev := obj(m["evaluacion"])
	volver := c.url(s(m["carrera"]), "tramos", s(m["id"]))
	d := &pruebaDatos{m: m, ev: ev, vf: obj(ev["verdadero_falso"]), dir: filepath.Join(s(m["dir"]), s(ev["carpeta"])), volver: volver, href: volver + "evaluacion/", modo: "completa", niveles: si(m["conNiveles"]), cuentan: map[int]bool{}, titulos: []string{}}
	var plan []int
	escritas := map[int]bool{}
	for _, cl := range lista(m["clases"]) {
		k := n(cl["numero"])
		plan = append(plan, k)
		escritas[k] = si(cl["carpeta"])
		if !d.niveles || cl["nivel"] != "profundizar" {
			d.cuentan[k] = true
		}
	}
	if len(d.cuentan) == 0 {
		for _, k := range plan {
			d.cuentan[k] = true
		}
	}
	d.cubiertas = pruebaNums(ev["clases"])
	if len(d.cubiertas) == 0 {
		d.cubiertas = slices.Clone(plan)
	}
	d.cubiertas = pruebaOrden(d.cubiertas)
	for _, k := range d.cubiertas {
		if escritas[k] {
			d.publicadas = append(d.publicadas, k)
		}
	}
	if len(d.publicadas) < len(d.cubiertas) {
		d.modo = "parcial"
		if len(d.publicadas) == 0 {
			d.modo = "sin-clases"
		}
	}
	// Tomar la misma regla que usa el avance, incluso si la prueba no necesita publicar el tramo.
	d.tramos = modelo.TerminadosDe(c.i, m, true)
	for _, tr := range d.tramos {
		if tr["camino"] == m["carrera"] {
			d.regla = obj(tr["evaluacion"])
			break
		}
	}
	if !todas {
		d.tramos = modelo.TerminadosDe(c.i, m, false)
	}
	if d.regla == nil {
		d.regla = M{"verdaderoFalso": false, "pares": []M{}, "criterios": []M{}, "esenciales": []int{}, "todas": plan}
	}
	for _, i := range c.datos.Idiomas {
		d.marcas = append(d.marcas, strings.ToLower(c.datos.PorIdioma[i].T.T("evaluarte.lista.esencial")))
	}
	originales := d.pruebaTitulos(c)
	if d.vf != nil {
		d.por = pruebaValor(d.vf["por_criterio"], 4)
		d.minimo = pruebaValor(d.vf["minimo_por_criterio"], 1)
		archivo := s(d.vf["archivo"])
		d.idioma = modelo.IdiomaArchivo(d.dir, archivo, c.i.Codigo)
		porPrefijo := map[string][]M{}
		d.criterios = slices.Clone(lista(d.vf["criterios"]))
		vistos := map[string]bool{}
		for _, x := range d.criterios {
			vistos[s(x["prefijo"])] = true
		}
		for _, q := range lista(modelo.LeerEn(filepath.Join(d.dir, archivo), c.i.Codigo)["preguntas"]) {
			if d.niveles && (q["nivel"] == "profundizar" || !d.cuentan[n(q["clase"])]) {
				continue
			}
			pref := pruebaPrefijo(q)
			if !vistos[pref] {
				vistos[pref] = true
				d.criterios = append(d.criterios, M{"prefijo": pref, "nombre": pref})
			}
			porPrefijo[pref] = append(porPrefijo[pref], q)
			d.preguntas = append(d.preguntas, q)
		}
		d.total = d.por * len(d.criterios)
		d.aprueba = float64(pruebaValor(d.vf["aprueba"], int(math.Ceil(float64(d.total)*0.8))))
		d.requisito = c.pruebaRequisito(d.aprueba, d.total, d.minimo)
		medidas := M{}
		for _, x := range d.criterios {
			pref := s(x["prefijo"])
			clases := pruebaNums(x["clases"])
			if d.modo == "parcial" && (len(clases) == 0 || slices.ContainsFunc(clases, func(j int) bool { return !escritas[j] })) {
				d.fuera = append(d.fuera, pref)
				d.nombres = append(d.nombres, pruebaNombre(x))
			} else {
				d.parcial += min(8, len(porPrefijo[pref]))
			}
			qs := porPrefijo[pref]
			if len(qs) > 0 && !slices.ContainsFunc(qs, func(q M) bool { return q["clase"] == nil }) {
				clases = nil
				for _, q := range qs {
					clases = append(clases, n(q["clase"]))
				}
			}
			v := M{"revision": pruebaValor(x["revision"], 1)}
			if len(clases) > 0 {
				v["clases"] = pruebaOrden(clases)
			}
			medidas[pref] = v
		}
		d.midio = M{"niveles": d.niveles, "criterios": medidas}
		if len(d.fuera) > 0 {
			d.apruebaParcial = d.aprueba
			if d.total != 0 {
				d.apruebaParcial = d.aprueba * float64(d.parcial) / float64(d.total)
			}
			d.requisitoParcial = c.pruebaRequisito(d.apruebaParcial, d.parcial, d.minimo)
		}
	}
	if d.modo == "parcial" {
		orig := d.vf
		if c.i.Codigo != "es" && si(m["archivo"]) {
			orig = obj(obj(modelo.LeerEn(filepath.Join(s(m["dir"]), s(m["archivo"])), "es")["evaluacion"])["verdadero_falso"])
		}
		vistos := map[string]bool{}
		for _, x := range lista(orig["criterios"]) {
			if slices.Contains(d.fuera, s(x["prefijo"])) {
				vistos[strings.ToLower(pruebaLimpio(pruebaNombre(x)))] = true
			}
		}
		for _, j := range pruebaNums(d.regla["fuera"]) {
			if j >= len(originales) {
				continue
			}
			k := strings.ToLower(pruebaLimpio(originales[j]))
			nombre := pruebaLimpio(d.titulos[j])
			if !vistos[k] && !slices.Contains(d.nombres, nombre) {
				d.nombres = append(d.nombres, nombre)
			}
			if c.i.Codigo == "es" {
				vistos[k] = true
			}
		}
	}
	return d
}
func pruebaNombre(x M) string {
	if x["nombre"] == nil {
		return s(x["prefijo"])
	}
	return s(x["nombre"])
}

var pruebaNumeracion = regexp.MustCompile(`^\s*\d+[.)]\s*`)
var pruebaSufijo = regexp.MustCompile(`\s*·\s*[^·]+$`)
var pruebaFormato = strings.NewReplacer("*", "", "_", "", "\x60", "")

func pruebaLimpio(x string) string {
	return strings.TrimSpace(pruebaSufijo.ReplaceAllString(pruebaNumeracion.ReplaceAllString(pruebaFormato.Replace(x), ""), ""))
}

func (d *pruebaDatos) pagina(enPagina M) string {
	tramos := []M{}
	regla := jsonTexto(d.regla)
	for _, tr := range d.tramos {
		if tr["evaluacion"] != nil && jsonTexto(tr["evaluacion"]) == regla {
			tr = maps.Clone(tr)
			tr["evaluacion"] = true
		}
		tramos = append(tramos, tr)
	}
	enPagina["regla"] = d.regla
	enPagina["tramos"] = tramos
	return d.jsonPagina(enPagina)
}
func (d *pruebaDatos) base(v M) M {
	v["dataAmbito"], v["dataMateria"], v["dataVersion"] = d.m["ambito"], d.m["id"], d.m["version"]
	if d.m["ambito"] != d.m["carrera"] {
		v["dataAntes"] = d.m["carrera"]
	}
	return v
}
func pruebaRangos(xs []int, formato func(int, int) []string) []string {
	var r []string
	for i := 0; i < len(xs); i++ {
		a := xs[i]
		for i+1 < len(xs) && xs[i+1] == xs[i]+1 {
			i++
		}
		r = append(r, formato(a, xs[i])...)
	}
	return r
}
func (c *contexto) pruebaTramo(clave string, xs []int) string {
	r := pruebaRangos(xs, func(a, b int) []string {
		if a == b {
			return []string{s(a)}
		}
		if b == a+1 {
			return []string{s(a), s(b)}
		}
		return []string{c.t("evaluarte.tramo.rango", M{"desde": a, "hasta": b})}
	})
	return c.t("evaluarte.tramo."+clave, M{"n": len(xs), "clases": textos.EnLista(c.i.Codigo, r)})
}
func (d *pruebaDatos) medidaLista() string {
	var clases []int
	for _, x := range d.cubiertas {
		if d.cuentan[x] {
			clases = append(clases, x)
		}
	}
	r := pruebaRangos(clases, func(a, b int) []string {
		if a == b {
			return []string{s(a)}
		}
		return []string{s(a) + "-" + s(b)}
	})
	var revisiones []string
	for j := range d.titulos {
		revisiones = append(revisiones, s(pruebaValor(obj(d.ev["lista_revisiones"])[s(j+1)], 1)))
	}
	nivel := "n"
	if d.niveles {
		nivel = "s"
	}
	return nivel + strings.Join(r, ".") + "r" + strings.Join(revisiones, ".")
}

// Conservar el orden de las propiedades del contrato publicado, incluidos los
// prefijos del banco (que no necesariamente están en orden alfabético).
func (d *pruebaDatos) jsonPagina(v any) string {
	switch x := v.(type) {
	case []M:
		valores := make([]string, len(x))
		for j, a := range x {
			valores[j] = d.jsonPagina(a)
		}
		return "[" + strings.Join(valores, ",") + "]"
	case M:
		var claves []string
		switch {
		case x["regla"] != nil:
			claves = []string{"regla", "tramos", "casos", "criterios", "midio"}
		case x["camino"] != nil:
			claves = []string{"camino", "id", "ambito", "clasesEnPrograma", "clases", "profundizar", "evaluacion", "anteriores", "terminados", "revertidas"}
		case x["preguntas"] != nil:
			claves = []string{"id", "preguntas", "consigna", "de"}
		case x["niveles"] != nil:
			claves = []string{"niveles", "criterios"}
		case x["pasos"] != nil:
			claves = []string{"id", "numero", "pasos"}
		case x["revision"] != nil:
			claves = []string{"clases", "revision"}
		default:
			return tramoJSON(x)
		}
		var pares []string
		for _, k := range claves {
			val, ok := x[k]
			if !ok {
				continue
			}
			var valor string
			if k == "criterios" && x["niveles"] != nil {
				var criterios []string
				for _, cr := range d.criterios {
					pref := s(cr["prefijo"])
					criterios = append(criterios, jsonTexto(pref)+":"+d.jsonPagina(obj(val)[pref]))
				}
				valor = "{" + strings.Join(criterios, ",") + "}"
			} else {
				valor = d.jsonPagina(val)
			}
			pares = append(pares, jsonTexto(k)+":"+valor)
		}
		return "{" + strings.Join(pares, ",") + "}"
	}
	return jsonTexto(v)
}
