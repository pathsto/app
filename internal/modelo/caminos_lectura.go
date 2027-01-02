package modelo

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/pathsto/app/internal/contenido"
)

// El armador carga un sitio por proceso. Se fija antes de leer las traducciones.
var caminosOriginal = "es"

func caminosLeer(ruta string) []byte {
	b, err := os.ReadFile(ruta)
	if err != nil {
		panic(err)
	}
	return b
}

func caminosJSON(ruta string, destino any) {
	if err := json.Unmarshal(caminosLeer(ruta), destino); err != nil {
		panic(fmt.Errorf("%s: %w", ruta, err))
	}
}

func caminosObjeto(ruta string) M {
	var m M
	caminosJSON(ruta, &m)
	return m
}

func caminosArchivo(ruta string) bool {
	f, err := os.Stat(ruta)
	return err == nil && f.Mode().IsRegular()
}

func caminosTraduccion(ruta, idioma string) string {
	ext := filepath.Ext(ruta)
	if ext != ".md" && ext != ".json" {
		return ruta
	}
	return strings.TrimSuffix(ruta, ext) + "." + idioma + ext
}

func IdiomaArchivo(dir, archivo, idioma string) string {
	if idioma != caminosOriginal && caminosArchivo(filepath.Join(dir, caminosTraduccion(archivo, idioma))) {
		return idioma
	}
	return caminosOriginal
}

var caminosCabecera = regexp.MustCompile("(?s)^---\\n.*?\\n---\\n?")

func LeerMd(dir, archivo, idioma string) (string, string) {
	real := IdiomaArchivo(dir, archivo, idioma)
	if real != caminosOriginal {
		archivo = caminosTraduccion(archivo, real)
	}
	texto := string(caminosLeer(filepath.Join(dir, archivo)))
	normal := strings.ReplaceAll(texto, "\r\n", "\n")
	if cab := caminosCabecera.FindStringIndex(normal); cab != nil {
		texto = normal[cab[1]:]
	}
	return texto, real
}

func LeerEn(ruta, idioma string) M {
	original := caminosObjeto(ruta)
	if idioma == caminosOriginal {
		return original
	}
	archivo := caminosTraduccion(ruta, idioma)
	if !caminosArchivo(archivo) {
		return original
	}
	trad := caminosObjeto(archivo)
	tipo := strings.TrimSuffix(filepath.Base(ruta), ".json")
	switch tipo {
	case "camino":
		tipo = "carrera"
	case "tramo":
		tipo = "materia"
	}
	if (tipo == "carrera" || tipo == "base") && trad != nil {
		clave, otra := "tramos", "materias"
		if _, ok := original[clave]; !ok {
			clave, otra = otra, clave
		}
		if _, ok := trad[clave]; !ok {
			trad[clave] = trad[otra]
		}
	}
	contenido.AplicarTraduccion(tipo, original, trad)
	return original
}
