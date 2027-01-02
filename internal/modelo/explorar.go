package modelo

import (
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/pathsto/app/internal/md"
	"github.com/pathsto/app/internal/textos"
)

var explorarTitulo = regexp.MustCompile("^[\\s\\p{Z}\\x{FEFF}]*# [^\\r\\n]*\\n")

func explorarExiste(dir, archivo string) bool {
	_, err := os.Stat(filepath.Join(dir, archivo))
	return err == nil
}

func explorarLista(valores ...string) []string {
	out := []string{}
	for _, v := range valores {
		if v != "" {
			out = append(out, v)
		}
	}
	return out
}

// Explorar conserva el orden del plan: Pagefind lo usa para desempatar resultados.
func Explorar(d *Datos, i *Idioma) []M {
	original := d.Idiomas[0]
	salida := []M{}
	agregar := func(r M, dir string, archivos ...string) {
		salida = append(salida, r)
		if i.Codigo == original || len(archivos) == 0 {
			return
		}
		for _, a := range archivos {
			if IdiomaArchivo(dir, a, i.Codigo) == i.Codigo {
				return
			}
		}
		r["sinTraducir"] = original
	}
	titulos := map[string]string{}
	for _, c := range i.Carreras {
		id, dir := S(c["id"]), S(c["dir"])
		titulos[id] = S(c["titulo"])
		cuerpo := ""
		archivos := []string{S(c["archivo"])}
		if explorarExiste(dir, "INICIO.md") {
			archivos = append(archivos, "INICIO.md")
			texto, _ := LeerMd(dir, "INICIO.md", i.Codigo)
			cuerpo = i.Motor.Render(explorarTitulo.ReplaceAllString(texto, ""))
		}
		r := M{"tipo": "camino", "href": URL(i, id), "titulo": c["titulo"],
			"capacidades": explorarLista(S(c["objetivo"])), "temas": explorarLista(S(c["descripcion"])), "cuerpo": cuerpo}
		if lugar := Obj(c["vertical"])["nombre"]; lugar != nil {
			r["lugar"] = lugar
		}
		agregar(r, dir, archivos...)
	}

	// Los tramos comunes se publican una vez, con la dirección del primer camino.
	type tramo struct {
		materia M
		caminos []string
	}
	porClave := map[string]*tramo{}
	var tramos []*tramo
	for _, m := range i.Materias {
		clave := S(m["ambito"]) + "/" + S(m["id"])
		t := porClave[clave]
		if t == nil {
			t = &tramo{materia: m}
			porClave[clave] = t
			tramos = append(tramos, t)
		}
		t.caminos = append(t.caminos, titulos[S(m["carrera"])])
	}
	for _, t := range tramos {
		m := t.materia
		dir := S(m["dir"])
		href := URL(i, S(m["carrera"]), "tramos", S(m["id"]))
		lugar := textos.EnLista(i.Codigo, t.caminos)
		archivos := []string{S(m["archivo"])}
		if explorarExiste(dir, "recursos.json") {
			archivos = append(archivos, "recursos.json")
		}
		temas := append([]string{}, Cadenas(m["contenidos"])...)
		agregar(M{"tipo": "tramo", "href": href, "titulo": m["titulo"], "lugar": lugar,
			"capacidades": explorarLista(S(m["objetivo"]), S(Obj(m["construir"])["que"])),
			"temas":       append(temas, Cadenas(m["entender"])...), "cuerpo": ""}, dir, archivos...)
		lugar = S(m["titulo"]) + " · " + lugar
		for _, k := range Lista(m["clases"]) {
			if !Si(k["carpeta"]) {
				continue
			}
			c := Obj(k["detalle"])
			dir := S(c["dir"])
			archivos := []string{"clase.json"}
			var lecturas []string
			for _, p := range Lista(c["pasos"]) {
				for _, campo := range []string{"archivo", "solucion", "plantilla"} {
					if a, ok := p[campo].(string); ok {
						archivos = append(archivos, a)
					}
				}
				if a, ok := p["archivo"].(string); ok && p["tipo"] == "lectura" {
					texto, _ := LeerMd(dir, a, i.Codigo)
					// Pagefind separa las oraciones antes de decodificar las entidades.
					html := i.Motor.HTML(texto, md.OpcionesClase{DirClase: dir, Archivo: a})
					lecturas = append(lecturas, strings.ReplaceAll(html, "'", "&#39;"))
				}
			}
			objetivos := append([]string{}, Cadenas(c["objetivos"])...)
			agregar(M{"tipo": "clase", "href": href + Dos(k["numero"]) + "/", "titulo": c["titulo"], "lugar": lugar,
				"capacidades": explorarLista(append(objetivos, S(Obj(c["construir"])["que"]))...),
				"temas":       append([]string{}, Cadenas(c["entender"])...), "cuerpo": strings.Join(lecturas, "\n")}, dir, archivos...)
		}
		for _, u := range Lista(m["desafios"]) {
			if !Si(u["carpeta"]) {
				continue
			}
			x := Obj(u["detalle"])
			dir := S(x["dir"])
			rubrica := S(Obj(x["escrita"])["rubrica"])
			archivos := []string{"desafio.json", "consigna.md"}
			if ConAsistente(x) {
				archivos = append(archivos, "validador.md", "comparar.md")
				if explorarExiste(dir, "autoevaluacion.json") {
					archivos = append(archivos, "autoevaluacion.json")
				}
			} else {
				archivos = append(archivos, rubrica)
			}
			texto, idioma := LeerMd(dir, "consigna.md", i.Codigo)
			cuerpo := i.Motor.HTMLDesafio(texto, md.OpcionesDesafio{DirDesafio: dir, Archivo: "consigna.md", Idioma: idioma, Rubrica: rubrica})
			agregar(M{"tipo": "desafio", "href": href + "desafios/" + S(x["carpeta"])[:2] + "/", "titulo": x["titulo"], "lugar": lugar,
				"capacidades": x["objetivos"], "temas": []string{}, "cuerpo": cuerpo}, dir, archivos...)
		}
	}
	for _, curso := range i.Cursos {
		tipo, rotulo := "capsula", "capsulas.rotuloCurso"
		if curso["coleccion"] == "atajos" {
			tipo, rotulo = "atajo", "atajos.rotulo"
		}
		t := TextosCurso(i, curso)
		publicar := func(r M) {
			r["tipo"] = tipo
			if Si(curso["borrador"]) {
				r["borrador"] = true
			}
			salida = append(salida, r)
		}
		publicar(M{"href": URL(i, S(curso["coleccion"]), S(curso["id"])), "titulo": curso["titulo"], "lugar": t.T(rotulo),
			"capacidades": []string{}, "temas": explorarLista(S(curso["descripcion"])), "cuerpo": S(InicioCurso(i, curso)["html"])})
		for _, u := range Lista(curso["unidades"]) {
			for _, k := range Lista(u["capsulas"]) {
				if !Si(k["carpeta"]) {
					continue
				}
				x := Obj(k["detalle"])
				lugar := S(curso["titulo"]) + " · " + t.T("capsulas.hilo", textos.Vars{"n": u["numero"], "titulo": u["titulo"]})
				r := M{"href": URLParte(i, curso, u, k), "titulo": x["titulo"], "lugar": lugar,
					"capacidades": []string{}, "temas": []string{}, "cuerpo": explorarLectura(x)}
				if x["cobertura"] == "ninguna" {
					r["sinTraducir"] = original
				}
				publicar(r)
			}
		}
	}
	explorarLimpiar(salida)
	return salida
}

func explorarLectura(x M) string {
	if lectura, ok := Obj(x["lecciones"])["lectura"].(string); ok {
		return lectura
	}
	var partes []string
	for _, p := range Lista(x["partes"]) {
		titulo := ""
		if Si(p["titulo"]) {
			titulo = "<h2>" + S(p["titulo"]) + "</h2>"
		}
		partes = append(partes, titulo+S(p["html"]))
	}
	return strings.Join(partes, "\n")
}
