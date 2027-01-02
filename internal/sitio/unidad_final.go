package sitio

import (
	"slices"
	"strings"

	"github.com/pathsto/app/internal/textos"
)

func (v *unidadVista) final(x M) {
	t := v.t
	fuentes := v.fuentes()
	x["clases"] = []any{M{"cap-tarjeta": !v.continua && len(fuentes) == 0}, "cap-fin", "cap-u-" + v.color}
	x["alFinQue"] = v.fin
	if len(fuentes) > 0 {
		x["fuentesUnidadLength"] = vista("unidad-63", M{"capsulasFuentes": t("capsulas.fuentes"), "fuentesUnidadMap": fuentes})
	}
	var planificadas []string
	for _, k := range lista(v.u["capsulas"]) {
		if !si(k["carpeta"]) {
			planificadas = append(planificadas, "«"+s(k["titulo"])+"»")
		}
	}
	if len(planificadas) > 0 {
		x["planificadasLength"] = vista("unidad-54", M{"capsulasVienen": t("capsulas.vienen"), "enLista": textos.EnLista(v.idioma, planificadas)})
	}
	siguiente := v.vecina(1)
	conMaterial := unidadPrimera(siguiente, false, false) != nil
	if siguiente != nil && !conMaterial {
		x["siguiente"] = vista("unidad-62", M{"capsulasEnPreparacion": t("capsulas.enPreparacion", M{"n": siguiente["numero"], "titulo": siguiente["titulo"]})})
	}
	soloCompleto := unidadSi(v.rapido, "solo-completo", "")
	if v.sola != 0 {
		k := v.escritas[0]
		var otras []any
		for _, rapido := range []bool{false, true} {
			if cantidad := len(v.otras(k, rapido)); cantidad > 0 {
				otras = append(otras, vista("unidad-56", M{
					"clases":         []any{"btn secundario", unidadSi(rapido, "solo-rapido", soloCompleto)},
					"href":           v.plan + "#eleccion-" + s(k["grupo"]),
					"leccionesOtras": t("lecciones.otras", M{"n": cantidad}),
				}))
			}
		}
		x["sola"] = vista("unidad-55", M{"href": v.plan, "leccionesAlPlan": t("lecciones.alPlan"), "valor": otras})
		x["sola18"] = vista("unidad-68", M{"href": "#c-" + dos(v.sola) + "-titulo", "leccionesAlComienzo": t("lecciones.alComienzo")})
		return
	}
	var anteriores []any
	anterior := func(u M, href, clase string) {
		anteriores = append(anteriores, vista("unidad-59", M{
			"clases":        []any{"btn secundario", clase},
			"href":          href,
			"sitioAnterior": t("sitio.anterior"),
			"aTitulo":       u["titulo"],
		}))
	}
	if v.atajo {
		x["atajo"] = v.siguientes(-1)
		if u := v.vecina(-1); unidadPrimera(u, false, false) != nil {
			anterior(u, v.urlUnidad(u), soloCompleto)
		} else if !conMaterial {
			return
		}
	}
	if v.rapido {
		for _, u := range slices.Backward(v.unidades) {
			if n(u["numero"]) < n(v.u["numero"]) && unidadPrimera(u, true, true) != nil {
				anterior(u, s(v.etapa(u, true)["href"]), "solo-rapido")
				break
			}
		}
	}
	acciones := M{"anterioresMap": anteriores}
	if !v.atajo && conMaterial {
		acciones["valor"] = vista("unidad-60", M{"href": v.urlUnidad(siguiente), "capsulasSeguirUnidad": t("capsulas.seguirUnidad", M{"n": siguiente["numero"], "titulo": siguiente["titulo"]})})
	}
	if !v.atajo || conMaterial {
		var etiqueta string
		if v.atajo {
			etiqueta = s(v.alPlan()["que"])
		} else {
			etiqueta = t("capsulas.alCurso")
		}
		acciones["valor2"] = vista("unidad-61", M{"clases": []any{"btn", M{"secundario": conMaterial}}, "href": v.plan, "atajo": etiqueta})
	}
	x["valor"] = vista("unidad-58", acciones)
}

// Una fuente por referencia, una nota por texto distinto y una mención por parte.
// Las tres listas conservan el orden de primera aparición.
func (v *unidadVista) fuentes() []any {
	type nota struct {
		texto, titulo string
		numeros       []string
	}
	type fuente struct {
		ficha    M
		notas    []*nota
		porTexto map[string]*nota
	}
	fichas := map[string]M{}
	for _, f := range lista(v.curso["recursos"]) {
		fichas[s(f["id"])] = f
	}
	porRef := map[string]*fuente{}
	var fuentes []*fuente
	for _, k := range v.escritas {
		d := obj(k["detalle"])
		num := dos(d["posicion"])
		for _, f := range lista(d["fuentes"]) {
			ref := s(f["ref"])
			if fichas[ref] == nil {
				continue
			}
			entrada := porRef[ref]
			if entrada == nil {
				entrada = &fuente{ficha: fichas[ref], porTexto: map[string]*nota{}}
				porRef[ref] = entrada
				fuentes = append(fuentes, entrada)
			}
			texto := strings.TrimSpace(s(f["para_que"]))
			if texto == "" {
				continue
			}
			grupo := entrada.porTexto[texto]
			if grupo == nil {
				grupo = &nota{texto: texto, titulo: s(d["titulo"])}
				entrada.porTexto[texto] = grupo
				entrada.notas = append(entrada.notas, grupo)
			}
			if !slices.Contains(grupo.numeros, num) {
				grupo.numeros = append(grupo.numeros, num)
			}
		}
	}
	var out []any
	for _, entrada := range fuentes {
		f := entrada.ficha
		titulo := f["titulo"]
		if titulo == nil {
			titulo = f["url"]
		}
		p := M{"href": f["url"], "hreflang": f["idioma"], "fichaTitulo": titulo, "fichaAutor": f["autor"]}
		var notas []any
		for _, g := range entrada.notas {
			etiqueta := strings.Join(g.numeros, ", ")
			if len(g.numeros) == 1 {
				etiqueta += " · " + g.titulo
			}
			notas = append(notas, vista("unidad-67", M{"etiqueta": etiqueta, "mdLinea": v.i.Motor.MDLinea(g.texto)}))
		}
		if len(notas) > 0 {
			p["notasLength"] = vista("unidad-66", M{"notasMap": notas})
		} else if si(f["por_que"]) {
			p["resumen"] = vista("unidad-65", M{"mdLinea": v.i.Motor.MDLinea(s(f["por_que"]))})
		}
		out = append(out, vista("unidad-64", p))
	}
	return out
}
