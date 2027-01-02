package md

import (
	"encoding/json"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"unicode/utf16"
)

const (
	// LicenciaWikipediaNombre es la licencia de los resúmenes de Wikipedia mostrados en las fichas.
	LicenciaWikipediaNombre = "CC BY-SA 4.0"
	// LicenciaWikipediaURL es el enlace oficial de la licencia CC BY-SA 4.0.
	LicenciaWikipediaURL = "https://creativecommons.org/licenses/by-sa/4.0/"
)

// EntradaWikipedia describe un artículo guardado en site/wikipedia.json.
type EntradaWikipedia struct {
	Titulo   string `json:"titulo"`
	Extracto string `json:"extracto"`
	URL      string `json:"url"`
	Idioma   string `json:"idioma"`
}

// TextosWikipedia son las etiquetas localizadas de la ficha popover.
type TextosWikipedia struct {
	Cerrar string `json:"cerrar"`
	Fuente string `json:"fuente"`
	Leer   string `json:"leer"`
}

// ArticuloWikipedia identifica un artículo extraído de una URL de Wikipedia.
type ArticuloWikipedia struct {
	Idioma string
	Titulo string
	Clave  string
}

var (
	reURLWikipedia     = regexp.MustCompile(`(?i)^https?://([a-z][a-z-]{1,11})(?:\.m)?\.wikipedia\.org/wiki/([^?#]+)`)
	reEspacioWikipedia = regexp.MustCompile(`(?i)^(?:Especial|Special|Archivo|File|Categoría|Category|Wikipedia|Ayuda|Help|Plantilla|Template):`)
	reEnlaceHTML       = regexp.MustCompile(`<a href="([^"]*)"([^>]*)>([\s\S]*?)</a>`)
)

// ArticuloDeURL reconoce URLs de artículos de Wikipedia y descarta espacios especiales u otros sitios.
func ArticuloDeURL(href string) (ArticuloWikipedia, bool) {
	m := reURLWikipedia.FindStringSubmatch(href)
	if m == nil {
		return ArticuloWikipedia{}, false
	}
	titulo, err := url.PathUnescape(m[2])
	if err != nil {
		return ArticuloWikipedia{}, false
	}
	titulo = strings.ReplaceAll(titulo, " ", "_")
	if titulo == "" || reEspacioWikipedia.MatchString(titulo) {
		return ArticuloWikipedia{}, false
	}
	idioma := strings.ToLower(m[1])
	return ArticuloWikipedia{
		Idioma: idioma,
		Titulo: titulo,
		Clave:  idioma + ":" + titulo,
	}, true
}

func rutaCacheWikipedia(ruta string) string {
	if ruta != "" {
		return ruta
	}
	if env := os.Getenv("WIKIPEDIA_CACHE"); env != "" {
		return env
	}
	if wd, err := os.Getwd(); err == nil {
		for dir := wd; ; dir = filepath.Dir(dir) {
			cand := filepath.Join(dir, "site", "wikipedia.json")
			if _, err := os.Stat(cand); err == nil {
				return cand
			}
			padre := filepath.Dir(dir)
			if padre == dir {
				break
			}
		}
	}
	return filepath.Join("site", "wikipedia.json")
}

// LeerCacheWikipedia lee la caché de Wikipedia desde ruta, WIKIPEDIA_CACHE o site/wikipedia.json.
// Si el archivo no existe devuelve un mapa vacío sin error (paridad con tools/wikipedia.mjs:leerCache).
func LeerCacheWikipedia(ruta string) (map[string]EntradaWikipedia, error) {
	p := rutaCacheWikipedia(ruta)
	b, err := os.ReadFile(p)
	if err != nil {
		if os.IsNotExist(err) {
			return map[string]EntradaWikipedia{}, nil
		}
		return nil, err
	}
	cache := make(map[string]EntradaWikipedia)
	if err := json.Unmarshal(b, &cache); err != nil {
		return nil, fmt.Errorf("leer caché Wikipedia %s: %w", p, err)
	}
	return cache, nil
}

// hashWiki replica FNV-1a 32-bit sobre unidades UTF-16 de site/src/lib/wikipedia.ts.
func hashWiki(t string) string {
	u16 := utf16.Encode([]rune(t))
	h := uint32(0x811c9dc5)
	for _, c := range u16 {
		h = (h ^ uint32(c)) * 0x01000193
	}
	return strconv.FormatUint(uint64(h), 36)
}

var reURLSegura = regexp.MustCompile(`(?i)^https?://`)

func esURLSeguraWikipedia(u string) bool {
	return reURLSegura.MatchString(strings.TrimSpace(u))
}

// PalabrasClave reemplaza cada enlace a Wikipedia con texto propio presente en la caché
// por el botón .gufa-wiki y su ficha popover .gufa-wiki-ficha (paridad con site/src/lib/wikipedia.ts).
//
// Frontera de confianza: htmlStr se asume producido por el render Markdown del contenido validado
// del sitio (el HTML interno de cada enlace se preserva dentro del botón). Todos los campos leídos
// desde la caché JSON (titulo, extracto, url, idioma) se escapan al inyectarse, y cualquier entrada
// cuya URL no comience por http:// o https:// se rechaza dejando el enlace original sin modificar.
func PalabrasClave(htmlStr string, cache map[string]EntradaWikipedia, textos TextosWikipedia, pagina string) string {
	if len(cache) == 0 || !strings.Contains(htmlStr, "wikipedia.org/wiki/") {
		return htmlStr
	}
	base := "wiki-" + hashWiki(htmlStr)
	n := 0
	return reEnlaceHTML.ReplaceAllStringFunc(htmlStr, func(todo string) string {
		m := reEnlaceHTML.FindStringSubmatch(todo)
		if m == nil {
			return todo
		}
		href, dentro := m[1], m[3]
		hrefDec := desescaparHTML(href)
		articulo, ok := ArticuloDeURL(hrefDec)
		if !ok {
			return todo
		}
		texto := strings.TrimSpace(reTagsHTML.ReplaceAllString(dentro, ""))
		if texto == "" || desescaparHTML(texto) == hrefDec {
			return todo
		}
		e, ok := cache[articulo.Clave]
		if !ok || e.Extracto == "" || !esURLSeguraWikipedia(e.URL) {
			return todo
		}
		n++
		id := fmt.Sprintf("%s-%d", base, n)
		urlEsc := escaparHTMLComillas(e.URL)
		idiomaEsc := escaparHTMLComillas(e.Idioma)
		tituloEsc := escaparHTMLComillas(e.Titulo)
		paginaEsc := escaparHTMLComillas(pagina)
		articuloLink := `<a href="` + urlEsc + `" hreflang="` + idiomaEsc + `">«<span lang="` + idiomaEsc + `">` + tituloEsc + `</span>»</a>`
		licencia := `<a href="` + LicenciaWikipediaURL + `" rel="license">` + LicenciaWikipediaNombre + `</a>`
		fuente := strings.Replace(strings.Replace(escaparHTMLComillas(textos.Fuente), "{articulo}", articuloLink, 1), "{licencia}", licencia, 1)
		return `<button type="button" class="gufa-wiki" popovertarget="` + id + `" aria-haspopup="dialog">` + dentro + `</button>` +
			`<span id="` + id + `" popover class="gufa-wiki-ficha not-content" role="dialog" aria-labelledby="` + id + `-t" lang="` + paginaEsc + `">` +
			`<span class="gufa-wiki-cabeza"><strong id="` + id + `-t" lang="` + idiomaEsc + `">` + tituloEsc + `</strong>` +
			`<button type="button" class="gufa-wiki-cerrar" popovertarget="` + id + `" popovertargetaction="hide" aria-label="` + escaparHTMLComillas(textos.Cerrar) + `">×</button></span>` +
			`<span class="gufa-wiki-extracto" lang="` + idiomaEsc + `">` + escaparHTMLComillas(e.Extracto) + `</span>` +
			`<a class="gufa-wiki-leer" href="` + urlEsc + `" hreflang="` + idiomaEsc + `">` + escaparHTMLComillas(textos.Leer) + `</a>` +
			`<span class="gufa-wiki-fuente">` + fuente + `</span>` +
			`</span>`
	})
}
