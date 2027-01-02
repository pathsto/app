package validar

import (
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"

	"github.com/pathsto/app/internal/contenido"
)

func (r *revision) comunes(p *contenido.Plan, bases []*contenido.Plan) {
	ids := map[string][]string{}
	for _, x := range p.Tramos {
		ids[x.ID] = x.Requiere
	}
	for _, x := range p.Tramos {
		if x.Desde == "" {
			continue
		}
		alcanzables := map[string]bool{}
		pendientes := slices.Clone(x.Requiere)
		for len(pendientes) > 0 {
			id := pendientes[0]
			pendientes = pendientes[1:]
			if !alcanzables[id] {
				alcanzables[id] = true
				pendientes = append(pendientes, ids[id]...)
			}
		}
		for _, b := range bases {
			if b.Repo != x.Desde {
				continue
			}
			if len(b.Idiomas) > 0 && len(p.Idiomas) > 0 && b.Idiomas[0] != p.Idiomas[0] {
				r.errorf("%s y %s: idiomas originales distintos", p.ID, b.ID)
			}
			for _, t := range b.Tramos {
				if t.ID == x.ID {
					for _, req := range t.Requiere {
						if !alcanzables[req] {
							r.errorf("%s: %s requiere %s en %s", p.ID, x.ID, req, b.ID)
						}
					}
				}
			}
		}
	}
}

func (r *revision) decision(c contenido.Clase) {
	d := c.Decision
	if d == nil || d.Descartada {
		return
	}
	lectura := false
	for _, x := range c.Pasos {
		if x.Tipo == "lectura" {
			lectura = true
		}
		if x.ID == d.Paso && x.Tipo == "autoevaluacion" && lectura && len(d.Pregunta) <= 58 && slices.ContainsFunc(x.Preguntas, func(q contenido.Pregunta) bool { return q.ID == d.Pregunta && q.Tipo == "opcion" }) {
			return
		}
	}
	r.errorf("%s: decisión inválida %s/%s", c.ID, d.Paso, d.Pregunta)
}

// Lstat sólo inspecciona el último componente; revisar también cada directorio.
func archivoLocal(root *os.Root, ruta string) bool {
	if !filepath.IsLocal(ruta) {
		return false
	}
	partes := strings.Split(filepath.ToSlash(ruta), "/")
	actual := ""
	for i, parte := range partes {
		actual = filepath.Join(actual, parte)
		info, e := root.Lstat(actual)
		if e != nil {
			return false
		}
		if i == len(partes)-1 {
			return info.Mode().IsRegular()
		}
		if !info.IsDir() {
			return false
		}
	}
	return false
}

func (r *revision) archivos(p *contenido.Plan) {
	root, e := os.OpenRoot(p.Dir)
	if e != nil {
		r.errores = append(r.errores, e)
		return
	}
	defer root.Close()
	exigir := func(dir, f string) {
		ruta := filepath.Join(dir, f)
		if !filepath.IsLocal(f) || !archivoLocal(root, ruta) {
			r.errorf("%s: falta el archivo local %s", p.Dir, ruta)
		}
	}
	for _, f := range p.Archivos {
		exigir("", f)
	}
	for _, t := range p.Tramos {
		m := t.Tramo
		if t.Desde != "" || m == nil {
			continue
		}
		for _, c := range m.Clases {
			for _, x := range c.Pasos {
				if x.Tipo != "practica" {
					continue
				}
				if x.Lab != "" {
					for _, f := range []string{"README.md", "probar.sh"} {
						exigir(m.Dir, filepath.Join(x.Lab, f))
					}
				}
				if x.Lab != "" || x.Verifica != "" {
					if x.Lab == "" || !strings.HasPrefix(x.Verifica, x.Lab+"/") {
						r.errorf("%s: verificador fuera del laboratorio", c.ID)
					} else {
						exigir(m.Dir, x.Verifica)
					}
				}
			}
		}
		for _, d := range m.Desafios {
			if d.Carpeta == "" {
				continue
			}
			dir := filepath.Join(m.Dir, "desafios", d.Carpeta)
			if d.Validacion == "agente" {
				for _, f := range d.Archivos {
					if filepath.Base(f) != f {
						r.errorf("%s: ruta inválida %s", dir, f)
					}
					exigir(dir, f)
				}
				continue
			}
			for _, f := range []string{"consigna.md", "rubrica.md", "entorno/Dockerfile", "entorno/generar.sh", "pruebas/verificar.sh", "solucion/resolver.sh"} {
				exigir(dir, f)
			}
			trampas, _ := root.Open(filepath.Join(dir, "trampas"))
			ok := false
			if trampas != nil {
				ds, _ := trampas.ReadDir(-1)
				trampas.Close()
				ok = slices.ContainsFunc(ds, func(d os.DirEntry) bool { return d.Type().IsRegular() && strings.HasSuffix(d.Name(), ".sh") })
			}
			if !ok {
				r.errorf("%s: falta trampa .sh", dir)
			}
		}
	}
}

func (r *revision) curso(p *contenido.Plan) {
	fuentes := map[string]bool{}
	for _, x := range p.Recursos {
		fuentes[x.ID] = true
	}
	unidades := map[string]bool{}
	for i, u := range p.Unidades {
		if u.Numero != i+1 || unidades[u.ID] {
			r.errorf("%s: unidad inválida %s", p.ID, u.ID)
		}
		unidades[u.ID] = true
		for j, c := range u.Capsulas {
			if c.Numero != j+1 {
				r.errorf("%s: número de cápsula inválido %d", u.ID, c.Numero)
			}
			if c.Carpeta == "" {
				continue
			}
			if c.ID != fmt.Sprintf("%s/%02d", u.ID, c.Numero) || !strings.HasPrefix(c.Carpeta, fmt.Sprintf("%02d", c.Numero)) {
				r.errorf("%s: carpeta o id inválido %s", u.ID, c.ID)
			}
			for _, f := range c.Fuentes {
				if !fuentes[f.Ref] {
					r.errorf("%s: fuente desconocida %s", c.ID, f.Ref)
				}
			}
		}
	}
	for id, lecciones := range p.Lecciones {
		if !unidades[id] {
			r.errorf("unidad desconocida %s", id)
		}
		for n, x := range lecciones {
			if (x.Practica == "") != (x.Solucion == "") {
				r.errorf("%s/%s: práctica y solución van juntas", id, n)
			}
		}
	}
}

func (r *revision) carpetas(p *contenido.Plan) {
	if p.Tramos == nil {
		return
	}
	dir := "tramos"
	if _, e := os.Stat(filepath.Join(p.Dir, dir)); os.IsNotExist(e) {
		dir = "materias"
	}
	revisar := func(base string, permitidas map[string]bool) {
		ds, e := os.ReadDir(filepath.Join(p.Dir, base))
		if e != nil && !os.IsNotExist(e) {
			r.errores = append(r.errores, e)
		}
		for _, d := range ds {
			if d.IsDir() && !permitidas[d.Name()] {
				r.errorf("%s/%s: carpeta sin declarar o sin manifiesto", base, d.Name())
			}
		}
	}
	propias := map[string]bool{}
	for _, x := range p.Tramos {
		m := x.Tramo
		if x.Desde != "" || m == nil {
			continue
		}
		propias[x.ID] = true
		clases, desafios := map[string]bool{}, map[string]bool{}
		for _, c := range m.Clases {
			clases[c.Carpeta] = true
		}
		for _, d := range m.Desafios {
			desafios[d.Carpeta] = true
		}
		revisar(filepath.Join(m.Dir, "clases"), clases)
		revisar(filepath.Join(m.Dir, "desafios"), desafios)
	}
	revisar(dir, propias)
}
