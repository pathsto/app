package desplegar

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"time"
	"unicode/utf16"

	"github.com/pathsto/app/internal/contenido"
)

var dinamica = regexp.MustCompile(`\*|/:[A-Za-z]`)
var codigo = regexp.MustCompile("^30[12378]$")

type Uso struct {
	Archivos, Fijas, Dinamicas int
	Mayor                      int64
}

func (u *Uso) redirects(b string) error {
	var problemas []error
	for _, l := range strings.Split(b, "\n") {
		l = strings.TrimSpace(l)
		if l == "" || strings.HasPrefix(l, "#") {
			continue
		}
		p := strings.Fields(l)
		if dinamica.MatchString(p[0]) {
			u.Dinamicas++
		} else {
			u.Fijas++
		}
		if len(utf16.Encode([]rune(l))) > 1000 || len(p) < 2 || len(p) > 3 || len(p) == 3 && !codigo.MatchString(p[2]) {
			problemas = append(problemas, fmt.Errorf("_redirects: línea inválida: %.80s", l))
		}
	}
	if u.Fijas > 2000 || u.Dinamicas > 100 {
		problemas = append(problemas, fmt.Errorf("_redirects: %d/2000 fijas, %d/100 dinámicas", u.Fijas, u.Dinamicas))
	}
	return errors.Join(problemas...)
}

func Revisar(dir string) (Uso, error) {
	var u Uso
	var problemas []error
	e := filepath.WalkDir(dir, func(p string, d fs.DirEntry, e error) error {
		if e != nil {
			return e
		}
		if d.IsDir() {
			return nil
		}
		f, e := os.Stat(p)
		if e != nil {
			return e
		}
		u.Archivos++
		u.Mayor = max(u.Mayor, f.Size())
		if f.Size() > 25<<20 {
			problemas = append(problemas, fmt.Errorf("%s pesa más de 25 MiB", p))
		}
		return nil
	})
	if e != nil {
		return u, e
	}
	if u.Archivos > 20000 {
		problemas = append(problemas, fmt.Errorf("%d archivos, máximo 20000", u.Archivos))
	}
	b, e := os.ReadFile(filepath.Join(dir, "_redirects"))
	if e != nil && !os.IsNotExist(e) {
		return u, e
	}
	return u, errors.Join(append(problemas, u.redirects(string(b)))...)
}

func head(dir string) (string, error) {
	b, e := exec.Command("git", "-C", dir, "rev-parse", "HEAD").Output()
	if e != nil {
		return "", fmt.Errorf("%s: %w", dir, e)
	}
	return strings.TrimSpace(string(b)), nil
}

func commit() (string, error) {
	sha := regexp.MustCompile("^[a-f0-9]{40}$")
	for _, k := range []string{"WORKERS_CI_COMMIT_SHA", "GITHUB_SHA"} {
		if s := os.Getenv(k); sha.MatchString(s) {
			return s, nil
		}
	}
	return head(".")
}

func Ejecutar(args []string) error {
	dir := "site/dist"
	if len(args) == 3 && args[1] == "--dist" {
		dir = args[2]
	} else if len(args) != 1 {
		return errors.New("uso: desplegar revisar|preparar [--dist carpeta]")
	}
	u, e := Revisar(dir)
	if e != nil {
		return e
	}
	switch args[0] {
	case "revisar":
		fmt.Printf("Entra en los límites de Workers: %d de 20000 archivos, el mayor de %.1f de 25 MiB; %d de 2000 redirecciones fijas y %d de 100 dinámicas.\n", u.Archivos, float64(u.Mayor)/(1<<20), u.Fijas, u.Dinamicas)
		return nil
	case "preparar":
		p := filepath.Join(dir, "version.json")
		if _, e = os.Stat(p); os.IsNotExist(e) && u.Archivos == 20000 {
			return errors.New("version.json superaría los 20000 archivos")
		}
		return version(dir, true)
	default:
		return errors.New("se esperaba revisar o preparar")
	}
}

// VersionArmado registra los commits disponibles. Las copias de traer --local
// no incluyen .git; sólo preparar exige un clon de cada repo configurado.
func VersionArmado(dir string) error {
	return version(dir, false)
}

func version(dir string, exigirClones bool) error {
	c, e := contenido.Configuracion()
	if e != nil {
		return e
	}
	app, e := commit()
	if e != nil {
		return e
	}
	repos := map[string]string{}
	c, e = c.Entorno()
	if e != nil {
		return e
	}
	for _, r := range c.Todos() {
		if r.Repo == "" {
			continue
		}
		// Sin este control Git podría devolver el HEAD de una carpeta superior.
		if _, err := os.Stat(filepath.Join(r.Dir, ".git")); err != nil {
			if !exigirClones && os.IsNotExist(err) {
				if info, errDir := os.Stat(r.Dir); errDir == nil && info.IsDir() {
					continue
				}
			}
			return fmt.Errorf("%s: %w", r.Repo, err)
		}
		repos[r.Repo], e = head(r.Dir)
		if e != nil {
			return e
		}
	}
	b, e := json.MarshalIndent(map[string]any{"app": app, "repos": repos, "armado": time.Now().UTC().Format("2006-01-02T15:04:05.000Z")}, "", "  ")
	if e != nil {
		return e
	}
	p := filepath.Join(dir, "version.json")
	return os.WriteFile(p, append(b, '\n'), 0644)
}
