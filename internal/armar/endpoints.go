package armar

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"encoding/xml"
	"errors"
	"fmt"
	"io/fs"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"strings"
	"time"
)

type Catalogos struct {
	Planes   json.RawMessage
	Dirs     []string
	Lenguas  []Lengua
	Atajos   []Atajo
	Desafios []Desafio
	Caminos  []Camino
}
type Lengua struct {
	Indice
	Prefijo   string
	Trozos    []json.RawMessage
	Preguntas []Preguntas
}
type Preguntas struct {
	Coleccion, Curso string
	Banco            json.RawMessage
}
type Atajo struct{ Curso, Dir, Ruta string }
type Desafio struct{ Href, Dir, Ruta string }
type Camino struct {
	ID, Correlativas string
	Tramos           []Tramo
}
type Tramo struct {
	ID                    string
	Clases, Desafios      []string
	Evaluarte, Evaluacion bool
}

type Activos struct {
	Cliente                    Metafile
	HojaKatex                  string
	Avance                     map[string][]string
	Redirecciones              map[string]string
	Esbuild, Medios, Endpoints time.Duration
}

// Destino normaliza antes de crear el padre. El temporal debe ser hermano
// de la salida. No se puede publicar sobre la raíz ni el directorio actual.
func Destino(ruta string) (string, error) {
	ruta = filepath.Clean(ruta)
	abs, e := filepath.Abs(ruta)
	if e != nil {
		return "", e
	}
	actual, e := os.Getwd()
	if e != nil {
		return "", e
	}
	if ruta == "." || abs == actual || abs == filepath.Dir(abs) {
		return "", fmt.Errorf("destino inválido: %s", ruta)
	}
	return abs, nil
}

// ConPaginas comparte el manifiesto y el proceso de medios con el generador.
// Publica únicamente si las páginas y los endpoints se escribieron sin colisiones.
func ConPaginas(ctx context.Context, destino string, generar func(*Fuentes, Activos, string) ([]string, error)) (a Activos, err error) {
	destino, e := Destino(destino)
	if e != nil {
		return a, e
	}
	tmp, e := os.MkdirTemp(filepath.Dir(destino), ".armar-*")
	if e != nil {
		return a, e
	}
	defer os.RemoveAll(tmp)
	inicio := time.Now()
	a.Cliente, e = Cliente(".", tmp)
	if e != nil {
		return a, e
	}
	a.Esbuild = time.Since(inicio)
	inicio = time.Now()
	var fuentes *Fuentes
	var c Catalogos
	e = ConMedios(ctx, ".", func(m *Medios) error {
		var e error
		fuentes, c, e = cargarCatalogos(m)
		if e != nil {
			return e
		}
		a.Endpoints = time.Since(inicio)
		var indices []Indice
		for _, l := range c.Lenguas {
			indices = append(indices, l.Indice)
		}
		hoja, e := m.Recursos(c.Dirs, tmp)
		if e != nil {
			return e
		}
		a.HojaKatex = hoja
		if e := m.Pagefind(indices, tmp); e != nil {
			return e
		}
		a.Medios = time.Since(inicio) - a.Endpoints
		return nil
	})
	if e != nil {
		return a, e
	}
	// El proceso de medios ya terminó: las páginas sólo leen el lote resuelto.
	_, a.Redirecciones = redirecciones(c)
	if e := a.escribirAvance(tmp, c); e != nil {
		return a, e
	}
	paginas, e := generar(fuentes, a, tmp)
	if e != nil {
		return a, e
	}
	inicio = time.Now()
	if e := a.materializar(".", tmp, c, paginas); e != nil {
		return a, e
	}
	a.Endpoints += time.Since(inicio)
	if e = ctx.Err(); e != nil {
		return a, e
	}
	if e = os.Chmod(tmp, 0755); e != nil {
		return a, e
	}
	return a, publicar(tmp, destino)
}

// El defer de ConPaginas retira el árbol anterior después del intercambio.
// Nunca tomar un directorio arbitrario como una salida previa del generador.
func publicar(tmp, destino string) error {
	info, e := os.Lstat(destino)
	if os.IsNotExist(e) {
		return os.Rename(tmp, destino)
	}
	if e != nil {
		return e
	}
	if !info.IsDir() {
		return fmt.Errorf("destino inválido: %s", destino)
	}
	entradas, e := os.ReadDir(destino)
	if e != nil {
		return e
	}
	if len(entradas) > 0 {
		for _, nombre := range []string{"version.json", "index.html", "medios/planes.json", "_headers"} {
			if f, e := os.Lstat(filepath.Join(destino, nombre)); e != nil || !f.Mode().IsRegular() {
				return fmt.Errorf("destino ocupado: %s", destino)
			}
		}
	}
	return intercambiar(tmp, destino)
}

func escribir(dir, ruta string, b []byte) error {
	if !fs.ValidPath(ruta) || ruta == "." || strings.Contains(ruta, "\\") {
		return fmt.Errorf("ruta inválida: %q", ruta)
	}
	f := filepath.Join(dir, ruta)
	if e := os.MkdirAll(filepath.Dir(f), 0755); e != nil {
		return e
	}
	w, e := os.OpenFile(f, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0644)
	if e != nil {
		return e
	}
	_, e = w.Write(b)
	return errors.Join(e, w.Close())
}

// Revisar cada componente, no sólo el nombre final de una descarga.
func copiar(dir, ruta, base, rel string) error {
	if !fs.ValidPath(rel) || rel == "." || strings.Contains(rel, "\\") {
		return fmt.Errorf("descarga inválida: %q", rel)
	}
	info, e := os.Stat(base)
	if e != nil {
		return e
	}
	if !info.IsDir() {
		return fmt.Errorf("directorio no permitido: %s", base)
	}
	origen := base
	partes := strings.Split(rel, "/")
	for i, parte := range partes {
		origen = filepath.Join(origen, parte)
		info, e := os.Lstat(origen)
		if e != nil {
			return e
		}
		ultimo := i == len(partes)-1
		if (ultimo && !info.Mode().IsRegular()) || (!ultimo && !info.IsDir()) {
			return fmt.Errorf("archivo no permitido: %s", origen)
		}
	}
	b, e := os.ReadFile(origen)
	if e != nil {
		return e
	}
	return escribir(dir, ruta, b)
}

func (a *Activos) materializar(raiz, dir string, c Catalogos, paginas []string) error {
	public := filepath.Join(raiz, "site/public")
	if e := fs.WalkDir(os.DirFS(public), ".", func(p string, d fs.DirEntry, e error) error {
		if e != nil || d.IsDir() {
			return e
		}
		return copiar(dir, p, public, p)
	}); e != nil {
		return e
	}
	if e := escribir(dir, "medios/planes.json", c.Planes); e != nil {
		return e
	}
	for _, l := range c.Lenguas {
		for _, q := range l.Preguntas {
			p := strings.TrimPrefix(l.Prefijo+"/"+q.Coleccion+"/"+q.Curso+"/preguntas.json", "/")
			if e := escribir(dir, p, q.Banco); e != nil {
				return e
			}
		}
	}
	for _, x := range c.Atajos {
		if e := copiar(dir, "atajos/"+x.Curso+"/archivos/"+x.Ruta, x.Dir, x.Ruta); e != nil {
			return e
		}
	}
	for _, x := range c.Desafios {
		if !strings.HasPrefix(x.Href, "/medios/desafios/") {
			return fmt.Errorf("descarga inválida: %s", x.Href)
		}
		if e := copiar(dir, x.Href[1:], x.Dir, x.Ruta); e != nil {
			return e
		}
	}
	reglas, viejas := redirecciones(c)
	a.Redirecciones = viejas
	if _, e := os.Stat(filepath.Join(public, "_redirects")); os.IsNotExist(e) {
		if e := escribir(dir, "_redirects", []byte(reglas)); e != nil {
			return e
		}
	}
	if site := os.Getenv("SITE_URL"); site != "" {
		b, e := sitemap(site, paginas, viejas)
		if e != nil {
			return e
		}
		return escribir(dir, "sitemap.xml", b)
	}
	return nil
}

// Las rutas /<camino>/materias/ las resuelve el Worker; sólo las otras
// consumen reglas de _redirects. Para sitemap cuentan ambos grupos.
func redirecciones(c Catalogos) (string, map[string]string) {
	var reglas strings.Builder
	reglas.WriteString("# Las direcciones de antes (docs/formato.md), armadas por pathsto armar.\n")
	viejas := map[string]string{}
	agregar := func(de, a string) {
		if _, ok := viejas[de]; ok {
			return
		}
		viejas[de] = a
		fmt.Fprintf(&reglas, "%s %s 301\n%s/ %s 301\n", de, a, de, a)
	}
	for _, l := range c.Lenguas {
		for _, x := range []string{"entrar", "cuenta"} {
			agregar(path.Join("/", l.Prefijo, x), path.Join("/", l.Prefijo, "mi-avance")+"/")
		}
	}
	if len(c.Caminos) > 0 {
		agregar("/correlatividades", c.Caminos[0].Correlativas)
	}
	for _, camino := range c.Caminos {
		for _, m := range camino.Tramos {
			partes := append([]string{""}, m.Clases...)
			for _, d := range m.Desafios {
				partes = append(partes, "desafios/"+d)
			}
			if m.Evaluarte {
				partes = append(partes, "evaluarte")
			}
			if m.Evaluacion {
				partes = append(partes, "evaluacion")
			}
			for _, x := range partes {
				vieja := path.Join("/materias", m.ID, x)
				nueva := path.Join("/", camino.ID, "tramos", m.ID, x) + "/"
				if x != "evaluarte" && x != "evaluacion" {
					agregar(vieja, nueva)
				}
				for _, l := range c.Lenguas {
					viejas[path.Join("/", l.Prefijo, camino.ID, vieja)] = path.Join("/", l.Prefijo, nueva) + "/"
				}
			}
		}
	}
	return reglas.String(), viejas
}

var solucion = regexp.MustCompile(`/solucion/[^/]+$`)

func sitemap(site string, paginas []string, viejas map[string]string) ([]byte, error) {
	base, e := url.Parse(site)
	if e != nil || base.Host == "" || (base.Scheme != "https" && base.Scheme != "http") {
		return nil, fmt.Errorf("SITE_URL inválida: %s", site)
	}
	if base.Path == "" {
		base.Path = "/"
	}
	var b strings.Builder
	b.WriteString(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`)
	for _, p := range paginas {
		r := "/" + strings.Trim(p, "/")
		if r == "/404" || r == "/404.html" || viejas[r] != "" || solucion.MatchString(r) {
			continue
		}
		b.WriteString("<url><loc>")
		u := base.ResolveReference(&url.URL{Path: strings.TrimPrefix(p, "/")})
		if e := xml.EscapeText(&b, []byte(u.String())); e != nil {
			return nil, e
		}
		b.WriteString("</loc></url>")
	}
	b.WriteString("</urlset>\n")
	return []byte(b.String()), nil
}

// Escribir reserva la ruta en exclusiva, igual que para los endpoints.
func Escribir(dir, ruta string, b []byte) error { return escribir(dir, ruta, b) }

// Las vistas necesitan las URL con huella antes de generar Mi avance.
func (a *Activos) escribirAvance(dir string, c Catalogos) error {
	a.Avance = map[string][]string{}
	escritos := map[string]bool{}
	for _, l := range c.Lenguas {
		for _, b := range l.Trozos {
			h := sha256.Sum256(b)
			p := fmt.Sprintf("medios/avance/%x.json", h[:8])
			a.Avance[l.Idioma] = append(a.Avance[l.Idioma], "/"+p)
			if !escritos[p] {
				if e := escribir(dir, p, b); e != nil {
					return e
				}
				escritos[p] = true
			}
		}
	}
	return nil
}
