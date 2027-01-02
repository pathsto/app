package sitio

import (
	"strings"
	"unicode"

	"github.com/pathsto/app/internal/textos"
)

var claseEscape = strings.NewReplacer("&", "&amp;", "<", "&lt;", ">", "&gt;", "\"", "&quot;")

func claseMayuscula(x string) string {
	r := []rune(x)
	if len(r) > 0 {
		r[0] = unicode.ToUpper(r[0])
	}
	return string(r)
}

func claseBloque(estilo, pregunta string, profunda bool, titulo M, nombre string, contenido M) M {
	bloque, encabezado, css := "details", "summary", "gufa-objetivos gufa-pregunta"
	if estilo == "tramo" {
		bloque, encabezado, css = "section", "h2", "gufa-pregunta"
	}
	if profunda {
		css += " con-profundizar"
	}
	contenido["Titulo"] = vista(encabezado, M{"contenido": titulo})
	return M{"Bloque": vista(bloque, M{"clase": css, "pregunta": pregunta, "contenido": vista(nombre, contenido)})}
}

func (c *contexto) vSaberAntes(p M, slots ...M) M {
	estilo := s(p["estilo"])
	linea := estilo == "" || estilo == "linea"
	sinFinal := func(x string) string { return strings.TrimRight(strings.TrimSpace(x), ".;:,") }
	var cosas, citas []string
	for _, x := range cadenas(p["escrito"]) {
		if linea {
			x = sinFinal(x)
		}
		cosas = append(cosas, c.i.Motor.EnLinea(x))
	}
	if len(cosas) == 0 {
		cs := lista(p["correlativas"])
		for _, r := range cs {
			enlace := claseEscape.Replace(s(r["titulo"]))
			if si(r["href"]) {
				enlace = `<a href="` + claseEscape.Replace(s(r["href"])) + `">` + enlace + "</a>"
			}
			cita := c.t("preguntas.cita", M{"t": enlace})
			entender := cadenas(r["entender"])
			if len(entender) == 0 || linea && len(cs) > 2 {
				citas = append(citas, cita)
				continue
			}
			var items []string
			for _, x := range entender {
				letras := []rune(sinFinal(x))
				if len(letras) > 1 && unicode.IsUpper(letras[0]) && unicode.IsLower(letras[1]) {
					letras[0] = unicode.ToLower(letras[0])
				}
				items = append(items, c.i.Motor.EnLinea(string(letras)))
			}
			texto := strings.Join(items, "; ")
			if linea {
				cosas = append(cosas, cita+" ("+texto+")")
			} else {
				cosas = append(cosas, cita+": "+texto)
			}
		}
		if len(citas) > 0 {
			cosas = append(cosas, c.t("preguntas.loQueSeVe", M{"lista": textos.EnLista(c.i.Codigo, citas)}))
		}
	}
	v := M{}
	if len(cosas) > 0 {
		if linea {
			x := strings.Join(cosas, "; ")
			if strings.TrimRight(x, ".!?…") == x {
				x += "."
			}
			v["cosasLength"] = vista("SaberAntes-1", M{"preguntasTitulo": c.t("preguntas.titulo"), "unaLinea": x})
		} else {
			var items []any
			for _, x := range cosas {
				items = append(items, vista("SaberAntes-5", M{"xCharAt": claseMayuscula(x)}))
			}
			v["cosasLength1"] = vista("SaberAntes-2", claseBloque(estilo, "saber-antes", false, vista("SaberAntes-4", M{"preguntasSaberAntes": c.t("preguntas.saberAntes")}), "SaberAntes-3", M{"cosasMap": items}))
		}
	}
	return vista("SaberAntes", v)
}

func (c *contexto) vTresPreguntas(p M, slots ...M) M {
	q, estilo := obj(p["preguntas"]), s(p["estilo"])
	if estilo == "" {
		estilo = "objetivos"
	}
	v := M{}
	if p["conAntes"] != false {
		v["conAntes"] = vista("TresPreguntas-1", M{"SaberAntes": c.vSaberAntes(M{"idioma": c.i.Codigo, "escrito": q["saber_antes"], "correlativas": p["correlativas"], "estilo": estilo})})
	}
	rotulo := c.t("preguntas.entender")
	var filas []any
	profunda := true
	agregar := func(x string, css any) {
		profunda = profunda && css == "con-profundizar"
		filas = append(filas, vista("TresPreguntas-5", M{"class": css, "enLinea": c.i.Motor.EnLinea(x)}))
	}
	for _, x := range cadenas(q["entender"]) {
		agregar(x, nil)
	}
	if len(filas) == 0 {
		rotulo = c.t("preguntas.alTerminar")
		switch xs := p["objetivos"].(type) {
		case []string:
			for _, x := range xs {
				agregar(x, nil)
			}
		case []M:
			for _, x := range xs {
				agregar(s(x["texto"]), x["class"])
			}
		case []any:
			for _, x := range xs {
				if r, ok := x.(M); ok {
					agregar(s(r["texto"]), r["class"])
				} else {
					agregar(s(x), nil)
				}
			}
		}
	}
	if len(filas) > 0 {
		v["entenderLength"] = vista("TresPreguntas-2", claseBloque(estilo, "entender", profunda, vista("TresPreguntas-4", M{"rotuloEntender": rotulo}), "TresPreguntas-3", M{"renglonesMap": filas}))
	}
	if r := obj(q["construir"]); r != nil {
		v["construir"] = vista("TresPreguntas-6", claseBloque(estilo, "construir", false, vista("TresPreguntas-8", M{"preguntasConstruir": c.t("preguntas.construir")}), "TresPreguntas-7", M{"enLinea": c.i.Motor.EnLinea(s(r["que"])), "preguntasComprobar": c.t("preguntas.comprobar"), "enLinea3": c.i.Motor.EnLinea(s(r["comprobar"]))}))
	}
	return vista("TresPreguntas", v)
}
