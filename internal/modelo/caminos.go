package modelo

import (
	"fmt"
	"os"
	"path/filepath"
	"slices"

	"github.com/pathsto/app/internal/contenido"
)

func caminosDir(dir string) string {
	abs, err := filepath.Abs(dir)
	if err != nil {
		panic(err)
	}
	return abs
}

func caminosNombre(dir, actual, viejo string) string {
	if !caminosArchivo(filepath.Join(dir, actual)) && caminosArchivo(filepath.Join(dir, viejo)) {
		return viejo
	}
	return actual
}

func caminosIdiomas(config contenido.Config) []string {
	var idiomas []string
	agregar := func(ruta string) {
		lenguas := Cadenas(caminosObjeto(ruta)["idiomas"])
		if len(lenguas) == 0 {
			lenguas = []string{"es", "en"}
		}
		for _, codigo := range lenguas {
			if !slices.Contains(idiomas, codigo) {
				idiomas = append(idiomas, codigo)
			}
		}
	}
	for _, r := range config.Caminos {
		agregar(filepath.Join(r.Dir, caminosNombre(r.Dir, "camino.json", "carrera.json")))
	}
	if len(idiomas) == 0 {
		idiomas = []string{"es"}
	}
	for _, r := range slices.Concat(config.Capsulas, config.Atajos) {
		cursos, err := r.Cursos()
		if err != nil {
			panic(err)
		}
		for _, curso := range cursos {
			agregar(filepath.Join(curso.Dir, caminosNombre(curso.Dir, "atajo.json", "capsulas.json")))
		}
	}
	return idiomas
}

func caminosAmpliadas() M {
	ruta := os.Getenv("CLASES_AMPLIADAS")
	if ruta == "" {
		ruta = "clases-ampliadas.json"
	}
	todas := caminosObjeto(ruta)
	delete(todas, "$comentario")
	for clave, entradas := range todas {
		cambios := []M{}
		for _, x := range Lista(entradas) {
			cambio := M{"armado": x["armado"], "pasos": x["pasos"], "nuevos": x["nuevos"]}
			if Si(x["prueba"]) {
				cambio["prueba"] = x["prueba"]
			}
			cambios = append(cambios, cambio)
		}
		todas[clave] = cambios
	}
	return todas
}

func CargarCaminos(d *Datos, config contenido.Config) {
	d.Config = config
	historicos := avanceHistoricos()
	d.Dirs = nil
	for _, r := range config.Caminos {
		d.Dirs = append(d.Dirs, caminosDir(r.Dir))
	}
	var comunes []string
	for _, r := range config.Bases {
		if caminosArchivo(filepath.Join(r.Dir, "base.json")) {
			comunes = append(comunes, caminosDir(r.Dir))
		}
	}
	d.Dirs = append(d.Dirs, comunes...)
	d.Ampliadas = caminosAmpliadas()
	d.Idiomas = caminosIdiomas(config)
	caminosOriginal = d.Idiomas[0]
	d.PorIdioma = make(map[string]*Idioma)
	for _, codigo := range d.Idiomas {
		i := &Idioma{Historicos: historicos, Codigo: codigo, Carreras: []M{}, Materias: []M{}}
		if codigo != caminosOriginal {
			i.Prefijo = "/" + codigo
		}
		d.PorIdioma[codigo] = i
		bases := map[string]M{}
		for _, dir := range comunes {
			b := caminosPlan(config, dir, "base.json", codigo)
			if repo := S(b["repo"]); bases[repo] == nil {
				bases[repo] = b
			}
		}
		for j, r := range config.Caminos {
			dir := d.Dirs[j]
			archivo := caminosNombre(dir, "camino.json", "carrera.json")
			c := caminosPlan(config, dir, archivo, codigo)
			c["archivo"], c["conNiveles"] = archivo, r.Niveles
			i.Carreras = append(i.Carreras, c)
			for _, ref := range Lista(c["materias"]) {
				caminosRequisitos(ref, r.Niveles)
				origen := c
				if desde := S(ref["desde"]); desde != "" {
					origen = bases[desde]
					if origen == nil {
						panic(fmt.Errorf("no está la base %s: configurala en caminos.json o en BASES", desde))
					}
				}
				if m := caminosMateria(c, origen, ref, codigo, r.Niveles); m != nil {
					i.Materias = append(i.Materias, m)
				}
			}
		}
	}
}

func caminosPlan(config contenido.Config, dir, archivo, idioma string) M {
	p := LeerEn(filepath.Join(dir, archivo), idioma)
	p["dir"] = dir
	if tramos, ok := p["tramos"]; ok {
		p["materias"] = tramos
		delete(p, "tramos")
	}
	if Si(p["repo"]) {
		p["repo"] = config.Vigente(S(p["repo"]))
	}
	for _, m := range Lista(p["materias"]) {
		if Si(m["desde"]) {
			m["desde"] = config.Vigente(S(m["desde"]))
		}
	}
	return p
}

func caminosRequisitos(x M, niveles bool) {
	if req, ok := x["requiere_con_niveles"]; ok && niveles {
		x["requiere"] = req
	}
	delete(x, "requiere_con_niveles")
	if !niveles || !Si(x["con_niveles"]) {
		delete(x, "con_niveles")
	}
}

// Cada aparición de una materia común conserva el ámbito de la base, pero
// se lee por separado para aplicar los niveles de la carrera que la muestra.
func caminosMateria(c, origen, ref M, idioma string, niveles bool) M {
	raiz := S(origen["dir"])
	carpeta := "tramos"
	if f, e := os.Stat(filepath.Join(raiz, carpeta)); e != nil || !f.IsDir() {
		carpeta = "materias"
	}
	ruta := carpeta + "/" + S(ref["id"])
	dir := filepath.Join(raiz, ruta)
	archivo := caminosNombre(dir, "tramo.json", "materia.json")
	if !caminosArchivo(filepath.Join(dir, archivo)) {
		return nil
	}
	m := LeerEn(filepath.Join(dir, archivo), idioma)
	m["carrera"], m["conNiveles"] = c["id"], niveles
	m["ambito"], m["dir"], m["ruta"], m["archivo"] = origen["id"], dir, ruta, archivo
	if repo, ok := origen["repo"]; ok {
		m["repo"] = repo
	}
	if Si(ref["desde"]) {
		m["comun"] = M{"id": origen["id"], "titulo": origen["titulo"], "repo": origen["repo"]}
	}
	delete(m, "niveles")
	if !niveles || !Si(m["objetivo_con_niveles"]) {
		delete(m, "objetivo_con_niveles")
	}
	m["recursos"] = []M{}
	if recursos := filepath.Join(dir, "recursos.json"); caminosArchivo(recursos) {
		m["recursos"] = Lista(LeerEn(recursos, idioma)["recursos"])
	}
	for _, clase := range Lista(m["clases"]) {
		if !niveles {
			delete(clase, "nivel")
		}
		if Si(clase["carpeta"]) {
			detalle := caminosDetalle(dir, "clases", "clase.json", clase, idioma)
			caminosRequisitos(detalle, niveles)
		}
	}
	for _, desafio := range Lista(m["desafios"]) {
		if Si(desafio["carpeta"]) {
			detalle := caminosDetalle(dir, "desafios", "desafio.json", desafio, idioma)
			detalle["carpeta"] = desafio["carpeta"]
		}
	}
	return m
}

func caminosDetalle(dir, grupo, archivo string, ref M, idioma string) M {
	carpeta := filepath.Join(dir, grupo, S(ref["carpeta"]))
	detalle := LeerEn(filepath.Join(carpeta, archivo), idioma)
	detalle["dir"], detalle["idioma"] = carpeta, idioma
	ref["detalle"] = detalle
	return detalle
}
