package sitio

import (
	"crypto/sha256"
	"fmt"
	"net/url"
	"path/filepath"
	"regexp"
	"slices"
	"strings"

	"github.com/pathsto/app/internal/md"
	"github.com/pathsto/app/internal/modelo"
	"github.com/pathsto/app/internal/textos"
)

var (
	pruebaH2        = regexp.MustCompile(`^##\s+(.+?)\s*#*\s*$`)
	pruebaH3        = regexp.MustCompile(`^###\s+`)
	pruebaSeparador = regexp.MustCompile(`^\s{0,3}(?:-{3,}|\*{3,}|_{3,})\s*$`)
	pruebaPregunta  = regexp.MustCompile(`^\d+[.)]\s+\S`)
	pruebaCasilla   = regexp.MustCompile(`^\s{0,3}[-*+] \[[ xX]\] `)
	pruebaID        = regexp.MustCompile(`[ \t]*<!--[ \t]*c\d{2,}[ \t]*-->[ \t]*$`)
	pruebaTitulo    = regexp.MustCompile(`^#\s+.*\n?`)
	pruebaReadme    = regexp.MustCompile(`(?i)^(?:\./)?README(?:\.[a-z]{2})?\.md$`)
	pruebaEnlace    = regexp.MustCompile(`(?s)<a href="([^"]*)"([^>]*)>(.*?)</a>`)
	pruebaSeccion   = regexp.MustCompile(`(?s)<h2([^>]*)>(.*?)</h2>`)
	pruebaEntrada   = regexp.MustCompile(`(?s)<li>\s*<input (?:checked="" )?disabled="" type="checkbox"\s*/?>\s?(.*?)</li>`)
)

func pruebaLineas(texto string, f func(string, bool)) {
	codigo := false
	for _, linea := range strings.Split(strings.NewReplacer("\r\n", "\n", "\r", "\n").Replace(texto), "\n") {
		x := strings.TrimSpace(linea)
		valla := strings.HasPrefix(x, "\x60\x60\x60") || strings.HasPrefix(x, "~~~")
		f(linea, codigo || valla)
		if valla {
			codigo = !codigo
		}
	}
}
func pruebaSecciones(texto string) ([]string, []int) {
	ts, indices := []string{}, []int{}
	titulo := ""
	j := -1
	pruebaLineas(texto, func(linea string, codigo bool) {
		if codigo {
			return
		}
		if h := pruebaH2.FindStringSubmatch(linea); h != nil {
			j++
			titulo = strings.TrimSpace(h[1])
		}
		if titulo != "" && pruebaCasilla.MatchString(linea) {
			ts = append(ts, titulo)
			indices = append(indices, j)
			titulo = ""
		}
	})
	return ts, indices
}
func (d *pruebaDatos) sinMarca(titulo string) string {
	if j := strings.LastIndex(titulo, "·"); j >= 0 && slices.Contains(d.marcas, strings.ToLower(strings.TrimSpace(titulo[j+len("·"):]))) {
		return strings.TrimSpace(titulo[:j])
	}
	return titulo
}
func (d *pruebaDatos) pruebaTitulos(c *contexto) []string {
	archivo := s(d.ev["lista"])
	if archivo == "" {
		return nil
	}
	original, _ := modelo.LeerMd(d.dir, archivo, c.datos.Idiomas[0])
	ts, _ := pruebaSecciones(original)
	texto, _ := modelo.LeerMd(d.dir, archivo, c.i.Codigo)
	trad, _ := pruebaSecciones(texto)
	if len(trad) != len(ts) {
		trad = ts
	}
	for _, x := range trad {
		d.titulos = append(d.titulos, strings.TrimSpace(pruebaFormato.Replace(d.sinMarca(x))))
	}
	return ts
}

func (c *contexto) pruebaEnlaces(d *pruebaDatos, html string, casos bool) string {
	secciones := map[string]string{}
	agregar := func(a, id string) {
		if a == "" {
			return
		}
		secciones[a] = id
		for _, i := range c.datos.Idiomas {
			secciones[md.RutaTraduccion(a, i)] = id
		}
	}
	agregar(s(d.ev["examinador"]), "#examinador")
	agregar(s(obj(d.ev["casos"])["archivo"]), "#casos")
	if casos {
		agregar(s(d.ev["lista"]), "#lista-cotejo")
	}
	return pruebaEnlace.ReplaceAllStringFunc(pruebaBajar(html, 2), func(link string) string {
		x := pruebaEnlace.FindStringSubmatch(link)
		if pruebaExterno.MatchString(x[1]) {
			return link
		}
		archivo := strings.Split(x[1], "#")[0]
		dest := secciones[archivo]
		if pruebaReadme.MatchString(archivo) {
			dest = "#regla"
		}
		if dest == "" {
			if !si(d.m["repo"]) {
				return x[3]
			}
			dest = "https://github.com/" + s(d.m["repo"]) + "/blob/HEAD/" + md.UnirRuta(s(d.m["ruta"])+"/"+s(d.ev["carpeta"]), x[1])
		}
		return `<a href="` + dest + `"` + x[2] + ">" + x[3] + "</a>"
	})
}
func (c *contexto) pruebaLista(d *pruebaDatos, casos []M) M {
	t := c.t
	archivo := s(d.ev["lista"])
	original, _ := modelo.LeerMd(d.dir, archivo, c.datos.Idiomas[0])
	_, indices := pruebaSecciones(original)
	esenciales := map[int]bool{}
	for _, j := range pruebaNums(d.regla["esenciales"]) {
		if j >= 0 && j < len(indices) {
			esenciales[indices[j]] = true
		}
	}
	texto, en := modelo.LeerMd(d.dir, archivo, c.i.Codigo)
	lineas := strings.Split(strings.ReplaceAll(texto, "\r\n", "\n"), "\n")
	for i, l := range lineas {
		if pruebaCasilla.MatchString(l) {
			lineas[i] = pruebaID.ReplaceAllString(l, "")
		}
	}
	html := pruebaH1.ReplaceAllString(pruebaHTML(texto, c.i.Motor.Render(strings.Join(lineas, "\n"))), "")
	seccion, total := -1, 0
	html = pruebaSeccion.ReplaceAllStringFunc(html, func(h string) string {
		seccion++
		if !esenciales[seccion] {
			return h
		}
		x := pruebaSeccion.FindStringSubmatch(h)
		return "<h2" + x[1] + ` data-esencial="">` + d.sinMarca(x[2]) + ` <span class="gufa-etiqueta gufa-esencial">` + t("evaluarte.lista.esencial") + "</span></h2>"
	})
	html = pruebaEntrada.ReplaceAllStringFunc(html, func(li string) string {
		x := strings.TrimSpace(pruebaEntrada.FindStringSubmatch(li)[1])
		j := s(total)
		total++
		return `<li class="gufa-casilla"><label><input type="checkbox" data-casilla="` + j + `"> <span>` + x + `</span></label><label class="gufa-frase"><span>` + t("evaluarte.lista.frase", M{"n": total}) + `</span><textarea data-frase="` + j + `" rows="2"></textarea></label></li>`
	})
	var opciones []any
	for _, b := range casos {
		clave := "evaluarte.lista.opcionCaso"
		if si(b["de"]) {
			clave = "evaluarte.lista.opcionVariante"
		}
		opciones = append(opciones, vista("evaluarte-22", M{"value": b["id"], "cTipo": t(clave, M{"caso": b["id"], "de": b["de"]})}))
	}
	v := M{"evaluarteListaTitulo": t("evaluarte.lista.titulo"),
		"evaluarteListaIntro":       t("evaluarte.lista.intro"),
		"evaluarteListaCaso":        t("evaluarte.lista.caso"),
		"evaluarteListaPractica":    t("evaluarte.lista.practica"),
		"evaluarteListaGuardar":     t("evaluarte.lista.guardar"),
		"evaluarteListaVaciar":      t("evaluarte.lista.vaciar"),
		"evaluarteListaCriterio":    t("evaluarte.lista.criterio"),
		"evaluarteListaNivelTitulo": t("evaluarte.lista.nivel.titulo"),
		"evaluarteListaConfianza":   t("evaluarte.lista.confianza"),
		"evaluarteListaIntentos":    t("evaluarte.lista.intentos"),

		"soloCasosMap": opciones, "Md": c.vMd(M{"html": c.pruebaEnlaces(d, html, false), "idioma": en, "pagina": c.i.Codigo}),
		"evaluarteListaMarcadas": t("evaluarte.lista.marcadas", M{"n": 0, "total": total})}
	if len(casos) > 0 {
		v["soloCasosLength"] = vista("evaluarte-21", M{"evaluarteListaElegir": t("evaluarte.lista.elegir")})
	}
	return vista("evaluarte-20", v)
}

type pruebaBloque struct {
	id, titulo, enunciado, comparar string
	preguntas                       int
}

func pruebaBloques(texto string, pares map[string]M) []pruebaBloque {
	var out []pruebaBloque
	var b pruebaBloque
	var cuerpo, comparar []string
	cerrar := func() {
		b.enunciado = strings.TrimSpace(strings.Join(cuerpo, "\n"))
		b.comparar = strings.TrimSpace(strings.Join(comparar, "\n"))
		if b.id != "" || b.enunciado != "" {
			out = append(out, b)
		}
		b = pruebaBloque{}
		cuerpo, comparar = nil, nil
	}
	pruebaLineas(texto, func(l string, codigo bool) {
		if !codigo {
			if h := pruebaH2.FindStringSubmatch(l); h != nil {
				if b.id != "" {
					cerrar()
				}
				palabras := strings.Fields(pruebaFormato.Replace(strings.Split(h[1], " · ")[0]))
				if len(palabras) > 0 {
					id := palabras[len(palabras)-1]
					if pares[id] != nil {
						cerrar()
						b.id = id
						b.titulo = strings.TrimSpace(h[1])
						return
					}
				}
			}
			if pruebaSeparador.MatchString(l) {
				if b.id != "" {
					cerrar()
				}
				return
			}
			if b.id != "" && comparar == nil {
				if pruebaH3.MatchString(l) {
					comparar = []string{}
					return
				}
				if pruebaPregunta.MatchString(l) {
					b.preguntas++
				}
			}
		}
		if comparar != nil {
			comparar = append(comparar, l)
		} else {
			cuerpo = append(cuerpo, l)
		}
	})
	cerrar()
	return out
}
func (c *contexto) pruebaCasos(d *pruebaDatos) (M, []M) {
	t := c.t
	config := obj(d.ev["casos"])
	archivo := s(config["archivo"])
	texto, en := modelo.LeerMd(d.dir, archivo, c.i.Codigo)
	pares := map[string]M{}
	for _, p := range lista(config["pares"]) {
		pares[s(p["caso"])] = p
		pares[s(p["variante"])] = p
	}
	huellas := map[string]string{}
	if en == c.datos.Idiomas[0] || !c.desactualizado(filepath.Join(d.dir, archivo)) {
		original, _ := modelo.LeerMd(d.dir, archivo, c.datos.Idiomas[0])
		for _, b := range pruebaBloques(original, pares) {
			if b.id != "" {
				huellas[b.id] = fmt.Sprintf("%x", sha256.Sum256([]byte(jsonTexto([]string{b.titulo, b.enunciado, b.comparar}))))[:8]
			}
		}
	}
	render := func(src string) M {
		return c.vMd(M{"html": c.pruebaEnlaces(d, pruebaHTML(src, c.i.Motor.Render(src)), true), "idioma": en, "pagina": c.i.Codigo})
	}
	datos := []M{}
	var bloques []any
	for _, b := range pruebaBloques(texto, pares) {
		id := b.id
		if id == "" {
			bloques = append(bloques, vista("evaluarte-16", M{"Md": render(pruebaTitulo.ReplaceAllString(b.enunciado, ""))}))
			continue
		}
		x := M{"id": id, "preguntas": b.preguntas}
		if huellas[id] != "" {
			x["consigna"] = huellas[id]
		}
		par := pares[id]
		var de string
		if par["caso"] == id {
			de = t("evaluarte.casos.tieneVariante", M{"variante": par["variante"]})
		} else {
			x["de"] = par["caso"]
			de = t("evaluarte.casos.variante", M{"caso": par["caso"]})
		}
		datos = append(datos, x)
		var preguntas []any
		for j := 0; j < b.preguntas; j++ {
			var opciones []any
			for k := 1; k <= 5; k++ {
				opciones = append(opciones, vista("evaluarte-19", M{"name": id + "-" + s(j), "value": k, "v": k}))
			}
			rotulo := t("evaluarte.casos.pregunta", M{"n": j + 1})
			preguntas = append(preguntas, vista("evaluarte-18", M{"ariaLabel": rotulo, "evaluarteCasosPregunta": rotulo, "valor": opciones}))
		}
		bloques = append(bloques, vista("evaluarte-17", M{"evaluarteCasosConfianza": t("evaluarte.casos.confianza"),
			"evaluarteCasosRevelar":  t("evaluarte.casos.revelar"),
			"ariaLabel":              t("evaluarte.casos.comparar"),
			"evaluarteCasosComparar": t("evaluarte.casos.comparar"),

			"dataCaso": id, "id": "caso-" + id, "bTitulo": b.titulo, "bDe": de, "Md": render(b.enunciado), "dataConfianza": id, "ArrayFrom": preguntas,
			"dataRevelar": id, "dataEstadoCaso": id, "dataComparar": id, "Md14": render(b.comparar)}))
	}
	v := M{"evaluarteCasosTitulo": t("evaluarte.casos.titulo"),
		"evaluarteCasosIntro": t("evaluarte.casos.intro"),
		"evaluarteCasosSinJs": t("evaluarte.casos.sinJs"),
		"casosBloquesMap":     bloques}
	if en != c.i.Codigo {
		v["casosIdioma"] = vista("evaluarte-15", M{"sinTraducir": c.pruebaSinTraducir(en)})
	}
	if fuera := pruebaNums(d.regla["fuera"]); d.modo == "parcial" && len(fuera) > 0 {
		var nombres []string
		for _, j := range fuera {
			x := s(j + 1)
			if j < len(d.titulos) {
				x = d.titulos[j]
			}
			nombres = append(nombres, pruebaLimpio(x))
		}
		v["cobModo"] = vista("evaluarte-14", M{"evaluarteCasosFuera": t("evaluarte.casos.fuera", M{"lista": textos.EnLista(c.i.Codigo, nombres)})})
	}
	return vista("evaluarte-13", v), datos
}

// Ajustes del HTML de Goldmark al formato publicado por Marked. En las listas
// compactas no hay salto antes de una sublista; las sueltas abren el párrafo
// junto al elemento. Las comillas tipográficas cierran el enlace automático.
var pruebaSublista = regexp.MustCompile(`<li>[^\n]*\n<[uo]l>`)
var pruebaAutolink = regexp.MustCompile(`<a href="(https?://[^"]+)">([^<]+)</a>([»”])`)
var pruebaContinuacion = regexp.MustCompile("(?m)^(?:    (?:\\x60\\x60\\x60|~~~|\\|.*\\|))\\n\\n    (\\S[^\\n]*)")

func pruebaHTML(src, html string) string {
	html = strings.ReplaceAll(normalizarFicha(html), "<li>\n<p>", "<li><p>")
	html = pruebaSublista.ReplaceAllStringFunc(html, func(x string) string {
		if strings.Contains(x, "</p>\n") {
			return x
		}
		return strings.Replace(x, "\n", "", 1)
	})
	html = pruebaAutolink.ReplaceAllStringFunc(html, func(x string) string {
		a := pruebaAutolink.FindStringSubmatch(x)
		if a[1] != a[2] || !strings.Contains(src, a[2]+a[3]) {
			return x
		}
		return `<a href="` + a[1] + url.PathEscape(a[3]) + `">` + a[2] + a[3] + "</a>"
	})
	// Al continuar una lista de un dígito, de cuatro espacios queda uno.
	for _, m := range pruebaContinuacion.FindAllStringSubmatch(src, -1) {
		prefijo := normalizarFicha(md.MDLinea(m[1]))
		antes := "</table>\n<p>"
		if !strings.HasPrefix(m[0], "    |") {
			antes = "</pre>\n<p>"
		}
		html = strings.Replace(html, antes+prefijo, antes+" "+prefijo, 1)
	}
	return html
}
