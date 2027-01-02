package modelo

import (
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/pathsto/app/internal/contenido"
)

var desafioNombre = regexp.MustCompile("^[A-Za-z0-9_][A-Za-z0-9._-]*$")

// DescargasDesafio usa el ámbito de la materia para no duplicar bases compartidas.
func DescargasDesafio(materia, detalle M) []M {
	dir, err := filepath.Abs(S(detalle["dir"]))
	if err != nil {
		panic(err)
	}
	base := "/medios/desafios/" + S(materia["ambito"]) + "/" + S(materia["id"]) + "/" + S(detalle["carpeta"])[:2] + "/"
	archivos := []M{}
	for _, archivo := range Cadenas(detalle["archivos"]) {
		ext := filepath.Ext(archivo)
		if ext == "." {
			ext = ""
		}
		for _, nombre := range []string{archivo, strings.TrimSuffix(archivo, ext) + ".en" + ext} {
			if !desafioNombre.MatchString(nombre) {
				panic(fmt.Errorf("nombre inválido de archivo de trabajo: %s", nombre))
			}
			ruta := filepath.Join(dir, nombre)
			info, e := os.Stat(ruta)
			if os.IsNotExist(e) {
				continue
			}
			if e != nil {
				panic(e)
			}
			if !info.Mode().IsRegular() {
				continue
			}
			// Hasta la carpeta de tramos inclusive; el repositorio sí admite enlaces.
			p := ruta
			for j := 0; j <= 4; j++ {
				f, e := os.Lstat(p)
				if e != nil {
					panic(e)
				}
				if f.Mode()&os.ModeSymlink != 0 {
					panic(fmt.Errorf("%s: es un enlace simbólico", p))
				}
				p = filepath.Dir(p)
			}
			switch strings.ToLower(filepath.Ext(nombre)) {
			case ".html", ".htm":
				panic(fmt.Errorf("%s: es una página web", ruta))
			}
			if info.Size() > 5<<20 {
				panic(fmt.Errorf("%s: supera el tope de 5 MB", ruta))
			}
			archivos = append(archivos, M{"href": base + nombre, "ruta": ruta})
		}
	}
	return archivos
}

func ConAsistente(d M) bool { return contenido.ConAsistente(S(d["validacion"])) }
