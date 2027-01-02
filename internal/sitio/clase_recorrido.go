package sitio

import (
	"path/filepath"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf16"

	"github.com/pathsto/app/internal/modelo"
	"github.com/pathsto/app/internal/textos"
)

type clasePaso struct {
	paso                           M
	tipo, titulo, cantidad, bloque string
	minutos                        int
	estimado                       bool
	preguntas                      []M
}

var claseOracion = regexp.MustCompile(`^.+?[.?!](?:[\s\p{Z}]|$)`)

func clasePrimera(x string) string {
	if m := claseOracion.FindString(x); m != "" {
		x = strings.TrimRightFunc(m, unicode.IsSpace)
	}
	letras := utf16.Encode([]rune(x))
	if len(letras) > 80 {
		return strings.TrimRightFunc(string(utf16.Decode(letras[:77])), unicode.IsSpace) + "…"
	}
	return x
}

func (c *contexto) claseRecorrido(cl M, fichas map[string]M) []clasePaso {
	t := c.t
	abierto := ""
	lecturas, estimados, resto := 0, 0, n(cl["minutos"])
	var salida []clasePaso
	for _, p := range lista(cl["pasos"]) {
		tipo := s(p["tipo"])
		nombre := tipo
		if c.i.T.Hay("tipo." + tipo) {
			nombre = t("tipo." + tipo)
		}
		titulo, minutos, declarado := textos.MinutosTitulo(s(p["titulo"]))
		if strings.EqualFold(titulo, nombre) {
			titulo = ""
		}
		x := clasePaso{paso: p, titulo: titulo, tipo: nombre, bloque: abierto}
		if abierto == "" {
			x.bloque = t("bloque.practicar")
			if lecturas == 0 {
				x.bloque = t("bloque.arrancar")
			}
		}
		estimado := 5
		var fijo bool
		switch tipo {
		case "pregunta_previa":
			if titulo == "" {
				x.titulo = clasePrimera(s(p["texto"]))
			}
		case "lectura", "practica", "error_plantado", "entrega":
			archivo := s(p["archivo"])
			if tipo == "entrega" {
				archivo = s(p["plantilla"])
			}
			texto, _ := modelo.LeerMd(s(cl["dir"]), archivo, c.i.Codigo)
			if titulo == "" {
				var ok bool
				x.titulo, ok = textos.TituloMd(texto)
				if !ok {
					x.titulo = nombre
					if tipo == "lectura" {
						x.titulo = t("recorrido.lecturaN", M{"n": lecturas + 1})
					}
				}
			}
			abierto = ""
			if tipo != "entrega" {
				x.minutos, fijo = textos.MinutosMd(texto)
			}
			switch tipo {
			case "lectura":
				lecturas++
				estimado = (len(strings.Fields(texto)) + 199) / 200
				abierto = t("bloque.lectura", M{"n": lecturas, "titulo": x.titulo})
				x.bloque = abierto
			case "entrega":
				estimado = 20
				x.bloque = t("bloque.cerrar")
			default:
				estimado = 30
				if tipo == "error_plantado" {
					estimado = 15
				}
				x.bloque = t("bloque.practicar")
			}
		case "recurso":
			f := fichas[s(p["ref"])]
			switch s(f["tipo"]) {
			case "video", "articulo", "documento", "libro", "curso":
				x.tipo = t("ficha." + s(f["tipo"]))
			}
			if titulo == "" {
				x.titulo = nombre
				if f["titulo"] != nil {
					x.titulo = s(f["titulo"])
				}
			}
			estimado = 10
			if tramo := claseSeg(p["hasta"]) - claseSeg(p["desde"]); tramo > 0 {
				x.minutos, fijo = (tramo+59)/60, true
			} else if f["minutos"] != nil {
				x.minutos, fijo = n(f["minutos"]), true
			}
		case "autoevaluacion":
			x.preguntas = lista(modelo.LeerEn(filepath.Join(s(cl["dir"]), s(p["archivo"])), c.i.Codigo)["preguntas"])
			estimado = len(x.preguntas)
			for _, q := range x.preguntas {
				if q["tipo"] == "abierta" {
					estimado++
				}
			}
			cantidad := t("recorrido.preguntas", M{"n": len(x.preguntas)})
			if si(p["agregado"]) && titulo != "" {
				x.cantidad = " · " + cantidad
			}
			if abierto != "" {
				x.tipo = t("tipo.chequeo")
				if x.cantidad == "" {
					x.titulo = t("recorrido.sobreBloque", M{"preguntas": cantidad})
				}
				abierto = ""
			} else if lecturas == 0 {
				if p["id"] == "repaso" {
					x.tipo = t("tipo.repaso")
				}
				if titulo == "" {
					x.titulo = t("recorrido.anteriores", M{"preguntas": cantidad})
				}
			} else {
				x.bloque = t("bloque.cerrar")
				if titulo == "" {
					x.titulo = cantidad
				}
			}
		default:
			if titulo == "" {
				x.titulo = nombre
			}
			if abierto == "" {
				x.bloque = t("bloque.practicar")
			}
		}
		if declarado {
			x.minutos, fijo = minutos, true
		}
		if fijo {
			resto -= x.minutos
		} else {
			x.estimado = true
			x.minutos = estimado
			estimados += estimado
		}
		salida = append(salida, x)
	}
	// Solo se redistribuye el tiempo de los pasos sin duración declarada.
	if resto > 0 && estimados > 0 && resto != estimados {
		factor := float64(resto) / float64(estimados)
		for i, x := range salida {
			if x.estimado {
				salida[i].minutos = textos.Redondear(float64(x.minutos) * factor)
			}
		}
	}
	return salida
}
