// Package textos carga los diccionarios i18n (es/en), las páginas acerca/*.md
// y ofrece el traductor con interpolación, plurales, listas y duraciones.
package textos

import (
	"encoding/json"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"sync"
)

// Respaldo es el idioma de respaldo cuando falta una clave o diccionario.
const Respaldo = "es"

// DocAcerca representa el contenido y los metadatos de site/src/textos/acerca/<idioma>.md.
type DocAcerca struct {
	Titulo      string
	Descripcion string
	Cuerpo      string
	Idioma      string
}

// Catalogo contiene los diccionarios y los documentos acerca cargados.
type Catalogo struct {
	diccionarios map[string]Arbol
	acerca       map[string]DocAcerca
}

// DesdeFS carga los diccionarios (*.json) y documentos (acerca/*.md) desde un fs.FS.
func DesdeFS(fsys fs.FS) (*Catalogo, error) {
	c := &Catalogo{
		diccionarios: make(map[string]Arbol),
		acerca:       make(map[string]DocAcerca),
	}
	entradas, err := fs.ReadDir(fsys, ".")
	if err != nil {
		return nil, fmt.Errorf("leer textos: %w", err)
	}
	for _, e := range entradas {
		if e.IsDir() || !strings.HasSuffix(e.Name(), ".json") {
			continue
		}
		idioma := strings.TrimSuffix(e.Name(), ".json")
		b, err := fs.ReadFile(fsys, e.Name())
		if err != nil {
			return nil, fmt.Errorf("leer %s: %w", e.Name(), err)
		}
		var arbol Arbol
		if err := json.Unmarshal(b, &arbol); err != nil {
			return nil, fmt.Errorf("parsear %s: %w", e.Name(), err)
		}
		c.diccionarios[idioma] = arbol
	}
	if _, ok := c.diccionarios[Respaldo]; !ok {
		return nil, fmt.Errorf("falta el diccionario de respaldo %s.json", Respaldo)
	}
	if entradasAcerca, err := fs.ReadDir(fsys, "acerca"); err == nil {
		for _, e := range entradasAcerca {
			if e.IsDir() || !strings.HasSuffix(e.Name(), ".md") {
				continue
			}
			idioma := strings.TrimSuffix(e.Name(), ".md")
			b, err := fs.ReadFile(fsys, "acerca/"+e.Name())
			if err != nil {
				return nil, fmt.Errorf("leer acerca/%s: %w", e.Name(), err)
			}
			c.acerca[idioma] = parsearAcerca(string(b), idioma)
		}
	}
	return c, nil
}

// Cargar carga los diccionarios y acerca/*.md desde una carpeta en disco (p. ej. site/src/textos).
func Cargar(dir string) (*Catalogo, error) {
	return DesdeFS(os.DirFS(dir))
}

func parsearAcerca(raw, idioma string) DocAcerca {
	s := strings.ReplaceAll(raw, "\r\n", "\n")
	doc := DocAcerca{Idioma: idioma, Cuerpo: s}
	if !strings.HasPrefix(s, "---\n") {
		return doc
	}
	cabeza, resto, ok := strings.Cut(s[4:], "\n---")
	if !ok {
		return doc
	}
	doc.Cuerpo = strings.TrimPrefix(resto, "\n")
	for _, linea := range strings.Split(cabeza, "\n") {
		k, v, ok := strings.Cut(linea, ":")
		if !ok {
			continue
		}
		k = strings.TrimSpace(k)
		v = strings.Trim(strings.TrimSpace(v), `"'`)
		switch k {
		case "title":
			doc.Titulo = v
		case "description":
			doc.Descripcion = v
		}
	}
	return doc
}

// Traductor devuelve un traductor para el idioma pedido, usando Respaldo ("es") si falta una clave o idioma.
func (c *Catalogo) Traductor(idioma string) *T {
	if idioma == "" {
		idioma = Respaldo
	}
	return CrearTraductor(idioma, c.diccionarios[idioma], c.diccionarios[Respaldo])
}

// Acerca devuelve el documento acerca/<idioma>.md, con respaldo al idioma original ("es").
func (c *Catalogo) Acerca(idioma string) (DocAcerca, bool) {
	if d, ok := c.acerca[idioma]; ok {
		return d, true
	}
	d, ok := c.acerca[Respaldo]
	return d, ok
}

// Idiomas devuelve los códigos de idioma cargados en el catálogo.
func (c *Catalogo) Idiomas() []string {
	out := make([]string, 0, len(c.diccionarios))
	for k := range c.diccionarios {
		out = append(out, k)
	}
	return out
}

var (
	defaultOnce sync.Once
	defaultCat  *Catalogo
	defaultErr  error
)

func buscarDirTextos() (string, error) {
	if env := os.Getenv("PATHSTO_TEXTOS"); env != "" {
		return env, nil
	}
	wd, err := os.Getwd()
	if err != nil {
		return "", err
	}
	for dir := wd; ; dir = filepath.Dir(dir) {
		cand := filepath.Join(dir, "site", "src", "textos")
		if _, err := os.Stat(filepath.Join(cand, Respaldo+".json")); err == nil {
			return cand, nil
		}
		padre := filepath.Dir(dir)
		if padre == dir {
			break
		}
	}
	return "", fmt.Errorf("no se encontró site/src/textos/%s.json desde %s", Respaldo, wd)
}

// Default devuelve el catálogo cargado desde site/src/textos (o PATHSTO_TEXTOS).
func Default() (*Catalogo, error) {
	defaultOnce.Do(func() {
		dir, err := buscarDirTextos()
		if err != nil {
			defaultErr = err
			return
		}
		defaultCat, defaultErr = Cargar(dir)
	})
	return defaultCat, defaultErr
}

// Traductor devuelve el traductor para el idioma pedido usando el catálogo por defecto.
func Traductor(idioma string) *T {
	c, err := Default()
	if err != nil {
		panic(err)
	}
	return c.Traductor(idioma)
}

// Acerca devuelve el documento acerca/<idioma>.md usando el catálogo por defecto.
func Acerca(idioma string) (DocAcerca, error) {
	c, err := Default()
	if err != nil {
		return DocAcerca{}, err
	}
	doc, ok := c.Acerca(idioma)
	if !ok {
		return DocAcerca{}, fmt.Errorf("falta acerca/%s.md", idioma)
	}
	return doc, nil
}
