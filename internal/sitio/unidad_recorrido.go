package sitio

import (
	"reflect"
	"strings"

	"github.com/pathsto/app/internal/modelo"
)

type unidadVista struct {
	*contexto
	curso, u                        M
	unidades, escritas              []M
	sola                            int
	atajo, continua, rapido         bool
	color, icono, plan, fin, idioma string
	t                               func(string, ...M) string
}

func unidadID(u, k M) string { return s(u["id"]) + "/" + dos(k["numero"]) }
func unidadAncla(k M) string { return "c-" + dos(k["numero"]) }
func unidadRapida(k M) bool  { return si(obj(k["leccion"])["rapida"]) }
func unidadIncluye(k M, rapido bool) bool {
	if si(k["grupo"]) {
		return false
	}
	if rapido {
		return unidadRapida(k)
	}
	return !si(k["optativa"])
}
func unidadPrimera(u M, recorrido bool, rapido bool) M {
	for _, k := range lista(u["capsulas"]) {
		if si(k["carpeta"]) && (!recorrido || unidadIncluye(k, rapido)) {
			return k
		}
	}
	return nil
}
func (v *unidadVista) urlUnidad(u M) string { return v.plan + s(u["id"]) + "/" }
func (v *unidadVista) hilo(u M) string {
	return v.t("capsulas.hilo", M{"n": u["numero"], "titulo": u["titulo"]})
}
func (v *unidadVista) etapa(u M, rapido bool) M {
	href := v.urlUnidad(u)
	if rapido {
		href = modelo.URLParte(v.i, v.curso, u, unidadPrimera(u, true, true))
	}
	return M{"href": href, "que": v.hilo(u)}
}
func (v *unidadVista) vecina(delta int) M {
	for _, u := range v.unidades {
		if n(u["numero"]) == n(v.u["numero"])+delta {
			return u
		}
	}
	return nil
}
func (v *unidadVista) posterior(rapido bool) M {
	for _, u := range v.unidades {
		if n(u["numero"]) > n(v.u["numero"]) && unidadPrimera(u, true, rapido) != nil {
			return u
		}
	}
	return nil
}
func (v *unidadVista) alPlan() M {
	return M{"href": v.plan, "que": v.t("atajos.planDe", M{"titulo": v.curso["titulo"]})}
}

// El navegador consume los grupos en el orden del plan, con las claves en este orden.
type unidadGrupo struct {
	IDs  []string `json:"ids"`
	Href string   `json:"href"`
	Que  string   `json:"que"`
}

func (v *unidadVista) cierre(rapido bool) M {
	primero := ""
	indices := map[string]int{}
	grupos := []unidadGrupo{}
	for _, u := range v.unidades {
		for _, k := range lista(u["capsulas"]) {
			g := s(k["grupo"])
			if g == "" {
				continue
			}
			if primero == "" {
				primero = g
			}
			if rapido && !unidadRapida(k) {
				continue
			}
			j, ok := indices[g]
			if !ok {
				j = len(grupos)
				indices[g] = j
				grupos = append(grupos, unidadGrupo{Href: modelo.URLParte(v.i, v.curso, u, k), Que: s(k["titulo"])})
			} else {
				grupos[j].Href = v.plan + "#eleccion-" + g
				grupos[j].Que = v.t("lecciones.elegir")
			}
			grupos[j].IDs = append(grupos[j].IDs, unidadID(u, k))
		}
	}
	if primero == "" {
		return v.alPlan()
	}
	href, que := v.plan+"#eleccion-"+primero, v.t("lecciones.elegir")
	if len(grupos) > 0 {
		href, que = grupos[0].Href, grupos[0].Que
	}
	return M{"href": href, "que": que, "hecho": M{"grupos": grupos, "que": v.t("lecciones.alPlan")}}
}

// El índice -1 representa el paso posterior al final de la unidad.
func (v *unidadVista) despues(i int, rapido bool) M {
	if i >= 0 {
		if v.sola == 0 {
			for _, k := range v.escritas[i+1:] {
				if unidadIncluye(k, rapido) {
					return M{"href": "#" + unidadAncla(k), "que": obj(k["detalle"])["titulo"]}
				}
			}
			if si(v.curso["etapas"]) && v.posterior(rapido) == nil {
				return v.cierre(rapido)
			}
		}
		return M{"href": "#cap-fin", "que": v.fin}
	}
	if si(v.curso["etapas"]) {
		if u := v.posterior(rapido); u != nil {
			return v.etapa(u, rapido)
		}
		return v.cierre(rapido)
	}
	if u := v.vecina(1); unidadPrimera(u, false, false) != nil {
		return v.etapa(u, false)
	}
	return v.alPlan()
}

func (v *unidadVista) siguientes(i int) []any {
	a := v.despues(i, false)
	pasos := []M{a}
	if v.rapido {
		if b := v.despues(i, true); !reflect.DeepEqual(a, b) {
			a["class"] = "solo-completo"
			b["class"] = "solo-rapido"
			pasos = append(pasos, b)
		}
	}
	var out []any
	for _, p := range pasos {
		p["idioma"] = v.idioma
		nombre := "unidad-57"
		if i >= 0 {
			nombre = "unidad-19"
			p["class"] = strings.TrimSpace("cap-siguiente " + s(p["class"]))
		}
		out = append(out, vista(nombre, M{"Seguir": v.vSeguir(p)}))
	}
	return out
}

func (v *unidadVista) otras(k M, rapido bool) []string {
	var otras []string
	if !si(k["grupo"]) || rapido && !unidadRapida(k) {
		return otras
	}
	for _, u := range v.unidades {
		for _, x := range lista(u["capsulas"]) {
			if si(x["carpeta"]) && x["grupo"] == k["grupo"] && unidadID(u, x) != unidadID(v.u, k) && (!rapido || unidadRapida(x)) {
				otras = append(otras, v.t("lecciones.cita", M{"titulo": x["titulo"]}))
			}
		}
	}
	return otras
}
func (v *unidadVista) nota(k M, rapido bool) string {
	if si(k["optativa"]) {
		return v.t("lecciones.optativaNota")
	}
	otras := v.otras(k, rapido)
	if len(otras) == 0 {
		return ""
	}
	texto := otras[0]
	if j := len(otras) - 1; j > 0 {
		sep := " o "
		if v.idioma == "en" {
			sep = " or "
			if j > 1 {
				sep = ", or "
			}
		}
		texto = strings.Join(otras[:j], ", ") + sep + otras[j]
	}
	return v.t("lecciones.eleccionNota", M{"otras": texto})
}
func (v *unidadVista) resumen(k M, campo string) M {
	notas := []M{{"texto": v.nota(k, false), "class": unidadSi(v.rapido, "solo-completo", "")}}
	if len(v.otras(k, true)) > 0 {
		notas = append(notas, M{"texto": v.nota(k, true), "class": "solo-rapido"})
	}
	return v.vResumenCierre(M{"curso": v.curso, "idioma": v.idioma, "parte": k, "notas": notas, "campo": campo})
}
