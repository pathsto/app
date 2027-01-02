package sitio

import (
	"path/filepath"

	"strings"

	"github.com/pathsto/app/internal/modelo"
	"golang.org/x/text/cases"
	"golang.org/x/text/language"
	"golang.org/x/text/language/display"
)

func (c *contexto) vFiltroProfundizar(p M, slots ...M) M {
	return vista("FiltroProfundizar", M{
		"dataCamino": p["camino"], "dataSeVen": c.t("profundizar.seVen"), "dataNoSeVen": c.t("profundizar.noSeVen"),
		"profundizarMostrar": c.t("profundizar.mostrar"), "t": c.t("profundizar."+s(p["donde"]), M{"n": p["n"]}), "profundizarNota": c.t("profundizar.nota"),
	})
}

func (c *contexto) vMostrarProfundizar(p M, slots ...M) M {
	return vista("MostrarProfundizar", M{"dataMostrar": p["camino"], "dataFoco": p["foco"], "traductor": c.t("profundizar.mostrar")})
}

func (c *contexto) vForo(p M, slots ...M) M {
	hilo := s(p["idioma"]) + "/" + s(p["ambito"]) + "/" + s(p["materia"])
	tipo := "Tramo"
	if si(p["clase"]) {
		hilo += "/" + s(p["clase"])
		tipo = "Clase"
	}
	v := M{"dataHilo": hilo, "t": c.t("foro.titulo" + tipo), "t2": c.t("foro.intro" + tipo), "foroSinJs": c.t("foro.sinJs")}
	if si(p["hrefTramo"]) {
		v["hrefTramo"] = vista("Foro-1", M{"href": s(p["hrefTramo"]) + "#foro", "foroIrAlTramo": c.t("foro.irAlTramo")})
	}
	return vista("Foro", v)
}

func tramoIdioma(codigo, en string) string {
	return display.Languages(language.Make(en)).Name(language.Make(codigo))
}

func (c *contexto) vAvisoIdioma(p M, slots ...M) M {
	estado := obj(p["estado"])
	clave := s(estado["cobertura"])
	if clave != "ninguna" && clave != "parcial" {
		if !si(estado["desactualizada"]) {
			return vista("AvisoIdioma", M{})
		}
		clave = "desactualizada"
	}
	idioma := s(p["idioma"])
	texto := c.t("idioma."+clave, M{"idioma": tramoIdioma(idioma, idioma), "original": tramoIdioma(c.datos.Idiomas[0], idioma)})
	return vista("AvisoIdioma", M{"texto": vista("AvisoIdioma-1", M{"texto": texto})})
}

func (c *contexto) tramoDecision(det M) M {
	d := obj(det["decision"])
	if len(d) == 0 {
		return nil
	}
	dir := s(det["dir"])
	for _, paso := range lista(det["pasos"]) {
		if paso["id"] != d["paso"] || paso["tipo"] != "autoevaluacion" {
			continue
		}
		archivo := s(paso["archivo"])
		ruta := filepath.Join(dir, archivo)
		if !tramoExiste(ruta) {
			return nil
		}
		for _, q := range lista(modelo.LeerEn(ruta, c.i.Codigo)["preguntas"]) {
			if q["id"] == d["pregunta"] && q["tipo"] == "opcion" {
				return vista("ClaseDelPlan-3", M{"materiaAntesDeLeer": c.t("materia.antesDeLeer"), "lang": modelo.IdiomaArchivo(dir, archivo, c.i.Codigo), "enLinea": c.i.Motor.EnLinea(modelo.SinRotulo(s(q["enunciado"])))})
			}
		}
	}
	return nil
}

func tramoProfunda(x M) bool { return x["nivel"] == "profundizar" }
func tramoEstado(disponible bool) string {
	if disponible {
		return "disponible"
	}
	return "planificada"
}

func (c *contexto) vClaseDelPlan(p M, slots ...M) M {
	m, x := obj(p["materia"]), obj(p["clase"])
	primera, escrita := si(p["primera"]), si(x["carpeta"])
	numero := dos(x["numero"])
	clases := []any{"fila", nil, tramoEstado(escrita)}
	v := M{"value": x["numero"], "clases": clases, "clases2": []any{"num", M{"sol": primera}}, "numero": numero}
	if escrita {
		a := M{"href": c.url(s(m["carrera"]), "tramos", s(m["id"]), numero), "cTitulo": x["titulo"]}
		if primera {
			a["dataInicio"] = true
			if decision := c.tramoDecision(obj(x["detalle"])); decision != nil {
				v["decision"] = decision
			}
		}
		v["cCarpeta"] = vista("ClaseDelPlan-1", a)
	} else {
		v["cCarpeta"] = vista("ClaseDelPlan-2", M{"cTitulo": x["titulo"]})
		v["valor"] = vista("ClaseDelPlan-7", M{"etiquetaPorEscribir": c.t("etiqueta.porEscribir")})
	}
	if si(x["practica"]) {
		v["cPractica"] = vista("ClaseDelPlan-4", M{"planPractica": c.t("plan.practica", M{"p": c.i.Motor.EnLinea(s(x["practica"]))})})
	}
	var idiomas []string
	parcial := false
	for _, i := range lista(p["idiomas"]) {
		codigo := s(i["idioma"])
		nombre := cases.Title(language.Make(codigo), cases.NoLower).String(tramoIdioma(codigo, codigo))
		if i["cobertura"] == "parcial" {
			parcial = true
			nombre += " (" + c.t("idioma.enParte") + ")"
		}
		idiomas = append(idiomas, nombre)
	}
	if parcial {
		v["idiomasSome"] = vista("ClaseDelPlan-5", M{"idiomaDisponible": c.t("idioma.disponible"), "enIdiomas": strings.Join(idiomas, " · ")})
	}
	if tramoProfunda(x) {
		clases[1] = "con-profundizar"
		v["esProfunda"] = vista("ClaseDelPlan-6", M{"profundizarEtiqueta": c.t("profundizar.etiqueta")})
	}
	return vista("ClaseDelPlan", v)
}
