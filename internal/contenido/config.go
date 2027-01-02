package contenido

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
)

type Repo struct {
	Repo, Dir, Rama, Estado string
	Antes                   []string
	Niveles                 bool
}

type Config struct {
	Caminos, Carreras, Bases, Capsulas, Atajos []Repo
	renombres                                  map[string]string
}

func (c Config) Todos() []Repo { return slices.Concat(c.Caminos, c.Bases, c.Capsulas, c.Atajos) }
func (c Config) Vigente(s string) string {
	if v := c.renombres[s]; v != "" {
		return v
	}
	for _, r := range c.Todos() {
		if slices.Contains(r.Antes, s) {
			return r.Repo
		}
	}
	return s
}

func primero(ss ...string) string {
	for _, s := range ss {
		if s != "" {
			return s
		}
	}
	return ""
}

func existe(p string) bool { _, e := os.Stat(p); return e == nil }
func leer(p string, v any) error {
	b, e := os.ReadFile(p)
	if e != nil {
		return e
	}
	if e = json.Unmarshal(b, v); e != nil {
		return fmt.Errorf("%s: %w", p, e)
	}
	return nil
}

func Configuracion() (Config, error) {
	var c Config
	p := primero(os.Getenv("CAMINOS_JSON"), os.Getenv("CARRERAS_JSON"))
	if p == "" {
		p = "caminos.json"
		if !existe(p) {
			p = "carreras.json"
		}
	}
	if e := leer(p, &c); e != nil {
		return c, e
	}
	if c.Caminos == nil {
		c.Caminos = c.Carreras
	}
	for grupo, lista := range [][]Repo{c.Caminos, c.Bases, c.Capsulas, c.Atajos} {
		for i := range lista {
			r := &lista[i]
			if r.Niveles && (grupo != 0 || caminosSueltos() == "") {
				return c, fmt.Errorf("%s: niveles aún no disponibles", r.Repo)
			}
			r.Rama = primero(r.Rama, "main")
			r.Dir = primero(r.Dir, filepath.Join("..", filepath.Base(r.Repo)))
			if !filepath.IsAbs(r.Dir) {
				r.Dir = filepath.Join(filepath.Dir(p), r.Dir)
			}
		}
	}
	return c, nil
}

func carpetas(s string) []Repo {
	var out []Repo
	for _, d := range strings.Split(s, ",") {
		if d = strings.TrimSpace(d); d != "" {
			out = append(out, Repo{Dir: d})
		}
	}
	return out
}

func caminosSueltos() string {
	return primero(os.Getenv("CAMINOS"), os.Getenv("CARRERAS"), os.Getenv("CONTENT_DIR"))
}

func (c Config) Entorno() (Config, error) {
	c.renombres = map[string]string{}
	for _, r := range c.Todos() {
		for _, viejo := range r.Antes {
			c.renombres[viejo] = r.Repo
		}
	}
	propios := caminosSueltos()
	prueba := carpetas(os.Getenv("NIVELES_DE_PRUEBA"))
	if len(prueba) > 0 && propios == "" {
		return c, fmt.Errorf("NIVELES_DE_PRUEBA es solo para probar carpetas sueltas (CAMINOS, CARRERAS o CONTENT_DIR)")
	}
	if propios != "" {
		elegidas := carpetas(propios)
		porDir := map[string]bool{}
		for j, r := range elegidas {
			dir, err := filepath.Abs(r.Dir)
			if err != nil {
				return c, err
			}
			porDir[dir] = slices.ContainsFunc(c.Caminos, func(a Repo) bool { return a.Niveles && filepath.Base(a.Repo) == filepath.Base(dir) })
			elegidas[j].Dir = dir
		}
		for _, r := range prueba {
			dir, err := filepath.Abs(r.Dir)
			if err != nil {
				return c, err
			}
			if _, ok := porDir[dir]; !ok {
				return c, fmt.Errorf("NIVELES_DE_PRUEBA nombra %s, que no está entre los caminos elegidos", dir)
			}
			porDir[dir] = true
		}
		for j, r := range elegidas {
			elegidas[j].Niveles = porDir[r.Dir]
		}
		c.Caminos = elegidas
	}
	if s, ok := os.LookupEnv("BASES"); ok {
		c.Bases = carpetas(s)
	}
	if s, ok := os.LookupEnv("CAPSULAS"); ok || propios != "" {
		c.Capsulas = carpetas(s)
	}
	if s, ok := os.LookupEnv("ATAJOS"); ok || propios != "" {
		lista := carpetas(s)
		for i, r := range lista {
			for _, a := range c.Atajos {
				if filepath.Base(a.Repo) == filepath.Base(r.Dir) {
					lista[i].Estado = a.Estado
				}
			}
		}
		c.Atajos = lista
	}
	return c, nil
}

func curso(d string) bool {
	return existe(filepath.Join(d, "atajo.json")) || existe(filepath.Join(d, "capsulas.json"))
}

var slug = regexp.MustCompile("^[a-z0-9-]+$")

func (r Repo) Cursos() ([]Repo, error) {
	if r.Estado != "" && r.Estado != "publicado" && r.Estado != "borrador" {
		return nil, fmt.Errorf("%s: estado inválido", r.Dir)
	}
	if curso(r.Dir) {
		if r.Repo != "" && r.Estado == "" && existe(filepath.Join(r.Dir, "atajo.json")) {
			return nil, fmt.Errorf("%s: falta estado", r.Dir)
		}
		return []Repo{r}, nil
	}
	if _, e := os.Stat(r.Dir); e != nil {
		return nil, e
	}
	var indice struct {
		Atajos []struct{ ID, Carpeta, Estado string }
	}
	p := filepath.Join(r.Dir, "atajos.json")
	if existe(p) {
		if e := leer(p, &indice); e != nil {
			return nil, e
		}
	}
	dir := filepath.Join(r.Dir, "atajos")
	if f, e := os.Lstat(dir); e == nil && f.Mode()&os.ModeSymlink != 0 {
		return nil, fmt.Errorf("%s: enlace simbólico", dir)
	}
	vistos := map[string]bool{}
	var out []Repo
	agregar := func(id, estado string) {
		a := r
		a.Dir = filepath.Join(dir, id)
		if r.Estado != "borrador" {
			a.Estado = estado
		}
		out = append(out, a)
		vistos[id] = true
	}
	for _, a := range indice.Atajos {
		f, e := os.Lstat(filepath.Join(dir, a.ID))
		if !slug.MatchString(a.ID) || a.Carpeta != a.ID || vistos[a.ID] || e != nil || !f.IsDir() || !curso(filepath.Join(dir, a.ID)) || (a.Estado != "publicado" && a.Estado != "borrador") {
			return nil, fmt.Errorf("%s: entrada inválida %s", p, a.ID)
		}
		agregar(a.ID, a.Estado)
	}
	entradas, e := os.ReadDir(dir)
	if e != nil && !os.IsNotExist(e) {
		return nil, e
	}
	for _, d := range entradas {
		if d.IsDir() && !strings.HasPrefix(d.Name(), ".") && !vistos[d.Name()] && curso(filepath.Join(dir, d.Name())) {
			agregar(d.Name(), "borrador")
		}
	}
	return out, nil
}

// Seleccionar mantiene las bases para resolver tramos comunes de un camino suelto.
func (c Config) Seleccionar(dir string) Config {
	r := []Repo{{Dir: dir}}
	c.Caminos = nil
	c.Atajos = nil
	c.Capsulas = nil
	switch {
	case curso(dir):
		c.Bases = nil
		c.Atajos = r
	case existe(filepath.Join(dir, "base.json")):
		c.Bases = r
	case existe(filepath.Join(dir, "atajos.json")):
		c.Bases = nil
		c.Atajos = r
	default:
		c.Caminos = r
	}
	return c
}
