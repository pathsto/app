package sitio

import (
	"slices"
	"strings"

	"github.com/pathsto/app/internal/modelo"
)

func (c *contexto) vevaluarte(p M, slots ...M) M {
	m, t, idioma := obj(p["materia"]), c.t, c.i.Codigo
	d := c.pruebaDatos(m, true)
	materia := M{"materia": m["titulo"]}
	clases := pruebaNums(d.regla["clases"])
	tramo := func(clave string) string {
		if len(clases) > 0 {
			return c.pruebaTramo(clave, clases)
		}
		return t("evaluarte.regla." + clave)
	}
	v := d.base(M{"ariaLabel": t("evaluarte.titulo"),
		"evaluarteIntro": t("evaluarte.intro"),

		"href": d.volver, "evaluarteVolver": t("evaluarte.volver", materia), "dataCamino": m["carrera"], "dataFaltaTitulo": tramo("falta")})
	if d.modo == "sin-clases" {
		v["cobModo"] = vista("evaluarte-2", M{"evaluarteSinClases": t("evaluarte.sinClases")})
	}
	if si(d.regla["verdaderoFalso"]) || len(lista(d.regla["pares"])) > 0 {
		r := M{"evaluarteReglaIntro": t("evaluarte.regla.intro"),
			"evaluarteReglaNota":       t("evaluarte.regla.nota"),
			"evaluarteReglaFaltaVf":    t("evaluarte.regla.faltaVf"),
			"evaluarteReglaFaltaCasos": t("evaluarte.regla.faltaCasos"),

			"reglaClases": tramo("titulo"), "href": d.href}
		if si(d.regla["verdaderoFalso"]) && d.vf != nil {
			r["reglaVerdaderoFalso"] = vista("evaluarte-4", M{"evaluarteReglaVf": t("evaluarte.regla.vf", M{"requisito": d.requisito})})
		}
		if len(lista(d.regla["pares"])) > 0 {
			r["reglaParesLength"] = vista("evaluarte-5", M{"evaluarteReglaCasos": t("evaluarte.regla.casos")})
		}
		if len(clases) > 0 {
			normal, profunda := false, false
			for _, cl := range lista(m["clases"]) {
				if slices.Contains(clases, n(cl["numero"])) {
					continue
				}
				if cl["nivel"] == "profundizar" {
					profunda = true
				} else {
					normal = true
				}
			}
			if normal {
				nota := M{"textoTramo": tramo("nota")}
				if profunda {
					nota["fueraSome"] = " " + t("profundizar.noCuentan")
				}
				r["reglaClases4"] = vista("evaluarte-6", nota)
			}
		}
		v["conRegla"] = vista("evaluarte-3", r)
	}
	practica := len(d.fuera) > 0
	if d.modo == "parcial" {
		a := M{"evaluarteParcialTitulo": t("evaluarte.parcial.titulo"),

			"evaluarteParcialClases": t("evaluarte.parcial.clases", M{"n": len(d.publicadas), "clases": c.pruebaTramo("nombre", d.cubiertas), "escritas": c.pruebaTramo("nombre", d.publicadas)})}
		if practica && d.parcial > 0 {
			var nombres []any
			for _, nombre := range d.nombres {
				nombres = append(nombres, vista("evaluarte-9", M{"n": nombre}))
			}
			a["vfParcial"] = vista("evaluarte-8", M{"evaluarteParcialFuera": t("evaluarte.parcial.fuera"),
				"evaluarteParcialAprobar": t("evaluarte.parcial.aprobar"),
				"cobNombresFueraMap":      nombres})
		}
		v["cobModo12"] = vista("evaluarte-7", a)
	}
	if d.vf != nil {
		a := M{"evaluarteVfTitulo": t("evaluarte.vf.titulo"),
			"evaluarteVfFormato": t("evaluarte.vf.formato"),
			"dataRequisito":      d.requisito}
		if practica && d.parcial > 0 {
			a["vfParcial"] = vista("evaluarte-11", M{"evaluarteVfIr": t("evaluarte.vf.ir"),
				"vfParcialCompleta": t("vf.parcial.completa"),

				"evaluarteVfIntroParcial": t("evaluarte.vf.introParcial", M{"n": d.parcial, "requisito": d.requisitoParcial}), "href": d.href, "valor": " ", "href4": d.href + "?completa"})
		} else {
			href := d.href
			if practica {
				href += "?completa"
			}
			a["vfParcial"] = vista("evaluarte-12", M{"evaluarteVfIr": t("evaluarte.vf.ir"),

				"evaluarteVfIntro": t("evaluarte.vf.intro", M{"n": d.total, "requisito": d.requisito}), "href": href})
		}
		v["vf"] = vista("evaluarte-10", a)
	}
	casos := []M{}
	if si(d.ev["casos"]) {
		v["casos"], casos = c.pruebaCasos(d)
	}
	if si(d.ev["lista"]) {
		v["lista"] = c.pruebaLista(d, casos)
	}
	if archivo := s(d.ev["examinador"]); archivo != "" {
		texto, en := modelo.LeerMd(d.dir, archivo, idioma)
		a := M{"evaluarteExaminadorTitulo": t("evaluarte.examinador.titulo"),
			"evaluarteExaminadorInstrucciones": t("evaluarte.examinador.instrucciones"),
			"evaluarteExaminadorRotulo":        t("evaluarte.examinador.rotulo"),
			"ariaLabel":                        t("evaluarte.examinador.rotulo"),
			"evaluarteExaminadorCopiar":        t("evaluarte.examinador.copiar"),
			"examinadorTexto":                  strings.TrimSpace(texto)}
		if en != idioma {
			a["lang"] = en
			a["examinadorIdioma"] = vista("evaluarte-24", M{"sinTraducir": c.pruebaSinTraducir(en)})
		}
		v["examinador"] = vista("evaluarte-23", a)
	}
	datos := M{"casos": casos, "criterios": d.titulos}
	if len(d.titulos) > 0 {
		datos["midio"] = d.medidaLista()
	}
	v["jsonEnScript"] = d.pagina(datos)
	return vista("evaluarte", M{"Pagina": c.vPagina(M{"titulo": t("evaluarte.tituloPagina", materia), "idioma": idioma, "descripcion": t("evaluarte.descripcion", M{"materia": m["titulo"], "objetivo": m["objetivo"]})}, M{"default": vista("evaluarte-1", v)})})
}
