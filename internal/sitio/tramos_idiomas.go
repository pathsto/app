package sitio

import (
	"encoding/json"
	"os"
	"path/filepath"
	"slices"

	"github.com/pathsto/app/internal/modelo"
)

func tramoExiste(ruta string) bool {
	f, err := os.Stat(ruta)
	return err == nil && f.Mode().IsRegular()
}
func tramoBytes(ruta string) []byte {
	b, err := os.ReadFile(ruta)
	if err != nil {
		panic(err)
	}
	return b
}
func tramoLeer(ruta string) M {
	var m M
	if err := json.Unmarshal(tramoBytes(ruta), &m); err != nil {
		panic(err)
	}
	return m
}

// Las huellas ya se comprobaron al cargar cada documento del sitio.
func (c *contexto) desactualizado(ruta string) bool {
	d := c.documentos[ruta]
	return d != nil && (d.Estado == "sin-huella" || d.Estado == "desactualizada")
}

func (c *contexto) tramoAviso(m M, extra string) M {
	dir := s(m["dir"])
	if !tramoExiste(filepath.Join(dir, extra)) {
		extra = ""
	}
	return c.avisoIdioma(dir, s(m["archivo"]), extra)
}

func (c *contexto) avisoIdioma(dir string, archivos ...string) M {
	estado := M{"cobertura": "completa"}
	if c.i.Prefijo != "" {
		total, faltan := 0, 0
		for _, a := range archivos {
			if a == "" {
				continue
			}
			total++
			ruta := filepath.Join(dir, a)
			if modelo.IdiomaArchivo(dir, a, c.i.Codigo) != c.i.Codigo {
				faltan++
			} else if c.desactualizado(ruta) {
				estado["desactualizada"] = true
			}
		}
		if faltan > 0 {
			estado["cobertura"] = "parcial"
			if faltan == total {
				estado["cobertura"] = "ninguna"
			}
		}
	}
	return c.vAvisoIdioma(M{"estado": estado, "idioma": c.i.Codigo})
}

func (c *contexto) tramoIdiomas(x M) []M {
	if !si(x["carpeta"]) {
		return nil
	}
	det := obj(x["detalle"])
	dir := s(det["dir"])
	archivos := []string{"clase.json"}
	for _, paso := range lista(det["pasos"]) {
		for _, k := range []string{"archivo", "solucion", "plantilla"} {
			if a, ok := paso[k].(string); ok && !slices.Contains(archivos, a) {
				archivos = append(archivos, a)
			}
		}
	}
	var idiomas []M
	for _, idioma := range c.datos.Idiomas {
		cantidad := 0
		for _, a := range archivos {
			if modelo.IdiomaArchivo(dir, a, idioma) == idioma {
				cantidad++
			}
		}
		if cantidad > 0 {
			cobertura := "completa"
			if cantidad < len(archivos) {
				cobertura = "parcial"
			}
			idiomas = append(idiomas, M{"idioma": idioma, "cobertura": cobertura})
		}
	}
	return idiomas
}
