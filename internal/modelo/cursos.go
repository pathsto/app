package modelo

import (
	"fmt"
	"path/filepath"
	"slices"
	"strings"

	"github.com/pathsto/app/internal/contenido"
	"github.com/pathsto/app/internal/md"
	"github.com/pathsto/app/internal/textos"
)

func TextosCurso(i *Idioma, c M) *textos.T {
	if Si(c["etapas"]) {
		return i.T.ConLecciones()
	}
	return i.T
}

func URLParte(i *Idioma, c, u, k M, seccion ...string) string {
	partes := []string{S(c["coleccion"]), S(c["id"]), S(u["id"])}
	nn := Dos(k["numero"])
	sufijo := ""
	if len(seccion) > 0 {
		sufijo = map[string]string{"practica": "-practica", "solucion": "-solucion", "memoria": "-pregunta-1"}[seccion[0]]
	}
	if Si(k["grupo"]) {
		partes = append(partes, nn)
		if sufijo == "" {
			return URL(i, partes...)
		}
	}
	return URL(i, partes...) + "#c-" + nn + sufijo
}

func TieneLecciones(c M) bool {
	return c["coleccion"] == "atajos" && (Si(c["etapas"]) || caminosArchivo(filepath.Join(S(c["dir"]), "lecciones.json")))
}

func CargarCursos(i *Idioma, config contenido.Config) {
	i.Cursos = []M{}
	for _, r := range config.Capsulas {
		i.Cursos = append(i.Cursos, cursoLeer(i, config, r, "capsulas", false))
	}
	for _, r := range config.Atajos {
		cursos, err := r.Cursos()
		if err != nil {
			panic(err)
		}
		for _, a := range cursos {
			i.Cursos = append(i.Cursos, cursoLeer(i, config, a, "atajos", a.Dir == r.Dir))
		}
	}
}

func cursoLeer(i *Idioma, config contenido.Config, r contenido.Repo, coleccion string, individual bool) M {
	dir, err := filepath.Abs(r.Dir)
	if err != nil {
		panic(err)
	}
	archivo := "capsulas.json"
	if caminosArchivo(filepath.Join(dir, "atajo.json")) {
		if coleccion != "atajos" {
			panic(fmt.Errorf("%s: atajo.json fuera de atajos", dir))
		}
		archivo = "atajo.json"
	}
	ruta := filepath.Join(dir, archivo)
	c := LeerEn(ruta, i.Codigo)
	if Si(c["repo"]) {
		c["repo"] = config.Vigente(S(c["repo"]))
	}
	c["dir"], c["coleccion"], c["individual"] = dir, coleccion, individual
	borrador := coleccion == "atajos" && r.Estado == "borrador"
	if Si(c["etapas"]) {
		c["unidades"] = cursoEtapas(c)
		if individual {
			borrador = r.Estado != "publicado"
		}
		if c["descripcion"] != nil {
			c["textoDePortada"] = c["descripcion"]
		}
	} else if c["descripcion"] != nil {
		descripcion := S(c["descripcion"])
		if i.Codigo != caminosOriginal {
			descripcion = ""
			if trad := caminosTraduccion(ruta, i.Codigo); caminosArchivo(trad) {
				descripcion = S(caminosObjeto(trad)["descripcion"])
			}
		}
		if strings.HasSuffix(strings.TrimSpace(descripcion), "?") {
			c["textoDePortada"] = descripcion
		}
	}
	c["recursos"] = []M{}
	if ruta := filepath.Join(dir, "recursos.json"); caminosArchivo(ruta) {
		c["recursos"] = Lista(LeerEn(ruta, i.Codigo)["recursos"])
	}
	banco := M{}
	for _, u := range Lista(c["unidades"]) {
		for _, k := range Lista(u["capsulas"]) {
			if !Si(k["carpeta"]) {
				if individual {
					borrador = true
				}
				continue
			}
			x := cursoDetalle(i, c, u, k)
			k["detalle"] = x
			if individual && !Si(c["etapas"]) && x["estado"] != "publicada" {
				borrador = true
			}
			preguntas := Lista(x["repaso"])
			if len(preguntas) == 0 {
				preguntas = Lista(x["preguntas"])
			}
			html := make([]M, 0, len(preguntas))
			for _, q := range preguntas {
				html = append(html, PreguntaHTML(i, q))
			}
			banco[cursoID(u, k)] = M{"titulo": x["titulo"], "unidad": u["numero"], "numero": k["numero"], "href": URLParte(i, c, u, k), "version": x["version"], "preguntas": html}
		}
	}
	c["borrador"] = borrador
	c["banco"] = M{"curso": c["id"], "repaso": cursoRepaso(c), "capsulas": banco}
	if TieneLecciones(c) {
		cursoLecciones(i, c)
	}
	return c
}

func cursoEtapas(c M) []M {
	unidades := []M{}
	for j, e := range Lista(c["etapas"]) {
		ks := []M{}
		for p, l := range Lista(e["lecciones"]) {
			k := M{"numero": l["numero"], "posicion": p + 1, "titulo": l["titulo"], "carpeta": Dos(l["numero"]), "leccion": l}
			if Si(l["optativa"]) {
				k["optativa"] = l["optativa"]
			}
			if Si(l["grupo_eleccion"]) {
				k["grupo"] = l["grupo_eleccion"]
			}
			ks = append(ks, k)
		}
		unidades = append(unidades, M{"id": e["id"], "numero": j + 1, "titulo": e["titulo"], "capsulas": ks})
	}
	return unidades
}

func cursoRepaso(c M) []int {
	var dias []int
	for _, d := range Cadenas(c["repaso"]) {
		dias = append(dias, N(d))
	}
	if len(dias) == 0 {
		return []int{1, 3, 7, 21}
	}
	slices.Sort(dias)
	return dias
}

func cursoID(u, k M) string { return S(u["id"]) + "/" + Dos(k["numero"]) }
func cursoCarpeta(u, k M) string {
	return "unidades/" + Dos(u["numero"]) + "-" + S(u["id"]) + "/" + S(k["carpeta"])
}
func cursoCobertura(dir, idioma string, archivos ...string) string {
	faltan := 0
	for _, a := range archivos {
		if IdiomaArchivo(dir, a, idioma) != idioma {
			faltan++
		}
	}
	if faltan == 0 {
		return "completa"
	}
	if faltan == len(archivos) {
		return "ninguna"
	}
	return "parcial"
}

func cursoDetalle(i *Idioma, c, u, k M) M {
	dir := S(c["dir"])
	if l := Obj(k["leccion"]); l != nil {
		preguntas := Lista(l["preguntas"])
		if preguntas == nil {
			preguntas = []M{}
		}
		return M{"id": cursoID(u, k), "titulo": l["titulo"], "version": c["version"], "minutos": l["minutos"], "preguntas": preguntas, "fuentes": []M{}, "tipo": "capsula", "numero": k["numero"], "posicion": k["posicion"], "dir": dir, "html": "", "partes": []M{}, "idiomaTexto": i.Codigo, "cobertura": cursoCobertura(dir, i.Codigo, "atajo.json", S(l["lectura"]))}
	}
	dir = filepath.Join(dir, cursoCarpeta(u, k))
	x := LeerEn(filepath.Join(dir, "capsula.json"), i.Codigo)
	texto, en := LeerMd(dir, "texto.md", i.Codigo)
	x["tipo"] = k["tipo"]
	if x["tipo"] == nil {
		x["tipo"] = "capsula"
	}
	x["numero"], x["posicion"], x["dir"], x["idiomaTexto"] = k["numero"], k["numero"], dir, en
	x["html"] = md.ConImagenes(cursoHTML(i.Motor.Render(texto)), dir, "texto.md")
	partes := cursoPartes(texto)
	for _, p := range partes {
		html := md.ConImagenes(cursoHTML(i.Motor.Render(S(p["cuerpo"]))), dir, "texto.md")
		p["html"] = cursoTarjeta(i, html, S(p["tipo"]))
		delete(p, "cuerpo")
	}
	x["partes"] = partes
	archivos := []string{"capsula.json", "texto.md"}
	if ruta := filepath.Join(dir, "comparacion.json"); caminosArchivo(ruta) {
		comparacion := LeerEn(ruta, i.Codigo)
		original, _ := LeerMd(dir, "texto.md", caminosOriginal)
		comparacion["lugar"] = slices.IndexFunc(cursoPartes(original), func(p M) bool { return p["titulo"] == comparacion["despues_de"] })
		x["comparacion"] = comparacion
		archivos = append(archivos, "comparacion.json")
	}
	x["cobertura"] = cursoCobertura(dir, i.Codigo, archivos...)
	return x
}

func PreguntaHTML(i *Idioma, q M) M {
	p := M{"id": q["id"], "tipo": q["tipo"], "enunciado": i.Motor.MDLinea(S(q["enunciado"])), "explicacion": i.Motor.MD(S(q["explicacion"]))}
	if q["tipo"] == "opcion" {
		opciones := []string{}
		for _, o := range Cadenas(q["opciones"]) {
			opciones = append(opciones, i.Motor.MDOpcion(o))
		}
		p["opciones"], p["correcta"], p["respuesta"] = opciones, q["correcta"], opciones[N(q["correcta"])]
	} else {
		p["respuesta"] = i.Motor.MD(S(q["respuesta_modelo"]))
	}
	return p
}

func CatalogoCurso(i *Idioma, c M) []M {
	catalogo := []M{}
	for _, u := range Lista(c["unidades"]) {
		for _, k := range Lista(u["capsulas"]) {
			if !Si(k["carpeta"]) {
				continue
			}
			x := Obj(k["detalle"])
			item := M{"id": cursoID(u, k), "version": x["version"], "titulo": x["titulo"], "minutos": x["minutos"], "href": URLParte(i, c, u, k)}
			if len(Lista(x["preguntas"])) == 0 {
				item["sinPreguntas"] = true
			}
			catalogo = append(catalogo, item)
		}
	}
	return catalogo
}
