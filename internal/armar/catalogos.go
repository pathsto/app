package armar

import (
	"fmt"
	"path/filepath"
	"strings"

	"github.com/pathsto/app/internal/contenido"
	"github.com/pathsto/app/internal/modelo"
	"github.com/pathsto/app/internal/textos"
)

// Fuentes reúne lo que se lee una vez antes de repartir las páginas.
type Fuentes struct {
	Datos  modelo.Datos
	Sitio  contenido.Sitio
	Textos *textos.Catalogo
}

func cargarCatalogos(m *Medios) (f *Fuentes, c Catalogos, err error) {
	defer func() {
		if fallo := recover(); fallo != nil {
			err = fmt.Errorf("catálogos: %v", fallo)
		}
	}()
	config, err := contenido.Configuracion()
	if err != nil {
		return nil, c, err
	}
	config, err = config.Entorno()
	if err != nil {
		return nil, c, err
	}
	f = &Fuentes{}
	f.Textos, err = textos.Cargar("site/src/textos")
	if err != nil {
		return nil, c, err
	}
	d := &f.Datos
	modelo.CargarCaminos(d, config)
	if len(d.Idiomas) == 0 {
		return nil, c, fmt.Errorf("sin idioma original")
	}
	f.Sitio, err = config.Cargar(d.Idiomas[0])
	if err != nil {
		return nil, c, err
	}
	motor, err := m.markdown(f.Sitio)
	if err != nil {
		return nil, c, err
	}
	c.Planes = []byte(modelo.JSON(f.Sitio.Catalogo().Planes))
	c.Dirs = d.Dirs
	for _, codigo := range d.Idiomas {
		i := d.PorIdioma[codigo]
		i.Motor = motor
		i.T = f.Textos.Traductor(codigo)
		modelo.CargarCursos(i, config)
		i.Avance = modelo.Trozos(d, i)
		i.Registros = modelo.Explorar(d, i)
		l := Lengua{Indice: Indice{Idioma: codigo, Registros: i.Registros}, Prefijo: strings.TrimPrefix(i.Prefijo, "/"), Trozos: i.Avance}
		for _, curso := range i.Cursos {
			l.Preguntas = append(l.Preguntas, Preguntas{modelo.S(curso["coleccion"]), modelo.S(curso["id"]), []byte(modelo.JSON(curso["banco"]))})
		}
		c.Lenguas = append(c.Lenguas, l)
	}
	original := d.PorIdioma[d.Idiomas[0]]
	for _, curso := range original.Cursos {
		if !modelo.Si(curso["etapas"]) {
			continue
		}
		for _, ruta := range modelo.DescargasCurso(curso) {
			c.Atajos = append(c.Atajos, Atajo{modelo.S(curso["id"]), modelo.S(curso["dir"]), ruta})
		}
	}
	vistos := map[string]bool{}
	for _, carrera := range original.Carreras {
		id := modelo.S(carrera["id"])
		camino := Camino{ID: id, Correlativas: modelo.URL(original, id, "correlatividades")}
		for _, m := range original.Materias {
			if m["carrera"] != id {
				continue
			}
			ev := modelo.Obj(m["evaluacion"])
			tramo := Tramo{ID: modelo.S(m["id"]), Evaluarte: ev != nil, Evaluacion: modelo.Si(ev["verdadero_falso"])}
			for _, x := range modelo.Lista(m["clases"]) {
				if modelo.Si(x["carpeta"]) {
					tramo.Clases = append(tramo.Clases, modelo.Dos(x["numero"]))
				}
			}
			for _, x := range modelo.Lista(m["desafios"]) {
				if !modelo.Si(x["carpeta"]) {
					continue
				}
				tramo.Desafios = append(tramo.Desafios, modelo.Dos(x["numero"]))
				for _, a := range modelo.DescargasDesafio(m, modelo.Obj(x["detalle"])) {
					href := modelo.S(a["href"])
					if vistos[href] {
						continue
					}
					descarga, e := descargaLocal(d.Dirs, href, modelo.S(a["ruta"]))
					if e != nil {
						return nil, c, e
					}
					vistos[href] = true
					c.Desafios = append(c.Desafios, descarga)
				}
			}
			camino.Tramos = append(camino.Tramos, tramo)
		}
		c.Caminos = append(c.Caminos, camino)
	}
	return f, c, nil
}

func descargaLocal(dirs []string, href, archivo string) (Desafio, error) {
	for _, dir := range dirs {
		rel, e := filepath.Rel(dir, archivo)
		if e == nil && filepath.IsLocal(rel) {
			return Desafio{href, dir, filepath.ToSlash(rel)}, nil
		}
	}
	return Desafio{}, fmt.Errorf("descarga fuera de los repos: %s", archivo)
}
