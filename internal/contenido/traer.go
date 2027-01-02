package contenido

import (
	"fmt"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

type sinGit struct{ fs.FS }

func (s sinGit) ReadDir(p string) ([]fs.DirEntry, error) {
	ds, e := fs.ReadDir(s.FS, p)
	out := ds[:0]
	for _, d := range ds {
		if d.Name() != ".git" {
			out = append(out, d)
		}
	}
	return out, e
}

func (c Config) Traer(args []string) error {
	dest := "carreras"
	local := map[string]string{}
	var candidatas []string
	for i := 0; i < len(args); i++ {
		if args[i] != "--local" {
			dest = args[i]
			continue
		}
		i++
		if i >= len(args) {
			return fmt.Errorf("falta carpeta local")
		}
		dir := args[i]
		ds, e := os.ReadDir(dir)
		if os.IsNotExist(e) {
			continue
		}
		if e != nil {
			return e
		}
		dirs := []string{dir}
		for _, d := range ds {
			if d.IsDir() {
				dirs = append(dirs, filepath.Join(dir, d.Name()))
			}
		}
		candidatas = append(candidatas, dirs...)
		for _, d := range dirs {
			src := d
			if existe(filepath.Join(d, "atajos.json")) {
				lista, e := (Repo{Dir: d}).Cursos()
				if e != nil {
					return e
				}
				if len(lista) > 0 {
					src = lista[0].Dir
				}
			}
			for _, f := range []string{"camino.json", "carrera.json", "base.json", "atajo.json", "capsulas.json"} {
				p := filepath.Join(src, f)
				if !existe(p) {
					continue
				}
				var plan Repo
				if e := leer(p, &plan); e != nil {
					return e
				}
				if k := c.Vigente(plan.Repo); k != "" && local[k] == "" {
					local[k] = d
				}
			}
		}
	}
	// Sólo las colecciones sin manifiesto necesitan el nombre de la carpeta.
	for _, r := range c.Atajos {
		if local[r.Repo] != "" {
			continue
		}
		for _, d := range candidatas {
			if filepath.Base(d) == filepath.Base(r.Repo) {
				local[r.Repo] = d
				break
			}
		}
	}
	dest, e := filepath.Abs(dest)
	if e != nil {
		return e
	}
	if e = os.MkdirAll(dest, 0755); e != nil {
		return e
	}
	var salida strings.Builder
	for i, lista := range [][]Repo{c.Caminos, c.Bases, c.Capsulas, c.Atajos} {
		var dirs []string
		for _, r := range lista {
			nombre := filepath.Base(r.Repo)
			if !filepath.IsLocal(nombre) || nombre == "." {
				return fmt.Errorf("repo inválido: %s", r.Repo)
			}
			d := filepath.Join(dest, nombre)
			dirs = append(dirs, d)
			if src := local[r.Repo]; src != "" {
				abs, e := filepath.Abs(src)
				if e != nil {
					return e
				}
				if rel, e := filepath.Rel(abs, d); e != nil || filepath.IsLocal(rel) {
					return fmt.Errorf("destino dentro de %s", src)
				}
				if e = os.CopyFS(d, sinGit{os.DirFS(src)}); e != nil {
					return e
				}
			} else {
				cmd := exec.Command("git", "clone", "--quiet", "--depth", "1", "--branch", r.Rama, "https://github.com/"+r.Repo+".git", d)
				cmd.Stderr = os.Stderr
				if e := cmd.Run(); e != nil {
					return e
				}
			}
		}
		fmt.Fprintf(&salida, "%s=%s\n", []string{"CAMINOS", "BASES", "CAPSULAS", "ATAJOS"}[i], strings.Join(dirs, ","))
	}
	fmt.Print(salida.String())
	return nil
}
