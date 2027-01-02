package sitio

import (
	"fmt"
	"net/url"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"github.com/pathsto/app/internal/md"
	"github.com/pathsto/app/internal/modelo"
	"github.com/pathsto/app/internal/textos"
)

func (c *contexto) vdesafio(p M, slots ...M) M {
	m, d, t := obj(p["materia"]), obj(p["desafio"]), c.t
	id, carrera, carpeta := s(m["id"]), s(m["carrera"]), s(d["carpeta"])
	num := carpeta[:2]
	numero, _ := strconv.Atoi(num)
	ruta := s(m["ruta"]) + "/desafios/" + carpeta
	repo := s(m["repo"])
	titulos := map[string]string{}
	for _, otra := range c.i.Materias {
		if otra["carrera"] != carrera {
			continue
		}
		for _, cl := range lista(otra["clases"]) {
			titulos[s(otra["id"])+"/"+dos(cl["numero"])] = s(cl["titulo"])
		}
	}
	var cubre, objetivos []any
	var desc []string
	for _, ref := range cadenas(d["clases"]) {
		titulo, ok := titulos[ref]
		if !ok {
			titulo = ref
		}
		a := M{"href": c.url(append([]string{carrera, "tramos"}, strings.Split(ref, "/")...)...), "cTitulo": titulo}
		if !ok || !strings.HasPrefix(ref, id+"/") {
			a["cMateria"] = vista("desafio-5", M{"desafioOtraMateria": t("desafio.otraMateria")})
		}
		cubre = append(cubre, vista("desafio-4", a))
	}
	for _, o := range cadenas(d["objetivos"]) {
		objetivos = append(objetivos, vista("desafio-3", M{"enLinea": c.i.Motor.EnLinea(o)}))
		desc = append(desc, sinFormato(o))
	}
	esc := strings.NewReplacer("&", "&amp;", "<", "&lt;", ">", "&gt;", `"`, "&quot;").Replace
	rotulo := `<a href="` + esc(c.url(carrera, "tramos", id)) + `">` + esc(s(m["titulo"])) + `</a> · ` + esc(t("desafio.meta", M{"n": num}))
	v := M{"desafioObjetivos": t("desafio.objetivos"),
		"desafioTitulo": t("desafio.titulo"),
		"desafioClases": t("desafio.clases"),
		"desafioFloja":  t("desafio.floja"),

		"desafioObjetivosMap": objetivos, "alrededor": textos.Alrededor(n(d["minutos"]), c.i.T), "desafioCubre": t("desafio.cubre", M{"n": len(cubre)}), "cubreMap": cubre}
	archivos := []string{"desafio.json", "consigna.md"}
	if modelo.ConAsistente(d) {
		archivos = append(archivos, "validador.md", "comparar.md")
		if _, e := os.Stat(filepath.Join(s(d["dir"]), "autoevaluacion.json")); e == nil {
			archivos = append(archivos, "autoevaluacion.json")
		}
		v["t"] = t("desafio.asistente.nota")
		v["asistente"] = vista("desafio-6", M{"DesafioConAsistente": c.vDesafioConAsistente(p)})
	} else {
		escrita := obj(d["escrita"])
		rubrica := s(escrita["rubrica"])
		archivos = append(archivos, rubrica)
		red, sinRed := "desafio.conRed", ""
		if !si(d["red"]) {
			red, sinRed = "desafio.sinRed", t("desafio.entornoSinRed")
		}
		maximo := M{"n": escrita["palabras_max"]}
		v["valor"] = "· " + t(red) + " · " + t("desafio.escrita", maximo)
		v["t"] = t("desafio.aprobar")
		comandos := "bash desafiar.sh " + ruta + "\n" + t("desafio.comentario") + "\nbash desafiar.sh --verificar"
		a := M{"desafioConsigna": t("desafio.consigna"),
			"desafioPracticar":          t("desafio.practicar"),
			"desafioNoCuenta":           t("desafio.noCuenta"),
			"desafioPruebasTitulo":      t("desafio.pruebas.titulo"),
			"desafioPruebasIntro":       t("desafio.pruebas.intro"),
			"desafioPruebasSalida":      t("desafio.pruebas.salida"),
			"desafioPruebasSalidaAyuda": t("desafio.pruebas.salidaAyuda"),
			"desafioPruebasMarcar":      t("desafio.pruebas.marcar"),
			"desafioPruebasVerSalida":   t("desafio.pruebas.verSalida"),
			"desafioPruebasDesmarcar":   t("desafio.pruebas.desmarcar"),
			"desafioParteEscrita":       t("desafio.parteEscrita"),

			"Md": c.pruebaDesafioMD(m, d, "consigna.md", nil), "Md19": c.pruebaDesafioMD(m, d, rubrica, nil),
			"desafioNecesitas": t("desafio.necesitas", M{"sinRed": sinRed}), "dataAmbito": m["ambito"], "dataMateria": id, "dataVersion": d["version"], "dataDesafio": numero, "desafioEscritaIntro": t("desafio.escritaIntro", maximo)}
		if repo != "" {
			link := "https://github.com/" + repo + "/tree/HEAD/" + ruta
			a["linkSolucion"] = vista("desafio-8", M{"desafioSolucion": t("desafio.solucion"),
				"desafioSolucionAviso": t("desafio.solucionAviso"),
				"desafioVerSolucion":   t("desafio.verSolucion"),
				"href":                 link + "/solucion"})
			a["linkCarpeta"] = vista("desafio-9", M{"desafioVerCarpeta": t("desafio.verCarpeta"),
				"desafioCarpetaResto": t("desafio.carpetaResto"),
				"href":                link})
			comandos = "git clone https://github.com/" + repo + "\ncd " + strings.Split(repo, "/")[1] + "\n" + comandos
		}
		a["comandos"] = comandos
		v["asistente"] = vista("desafio-7", a)
	}
	v["AvisoIdioma"] = c.avisoIdioma(s(d["dir"]), archivos...)
	if repo != "" {
		pagina := c.ruta
		if base, e := url.Parse(os.Getenv("SITE_URL")); e == nil && base.IsAbs() {
			pagina = base.ResolveReference(&url.URL{Path: c.ruta}).String()
		}
		cuerpo := "Página: " + pagina + "\nArchivo en el repo: " + ruta + "/\n\nQué está mal y, si sabés, cómo debería ser:\n"
		cod := func(x string) string { return strings.NewReplacer("~", "%7E", "%2A", "*").Replace(url.QueryEscape(x)) }
		v["avisar"] = vista("desafio-10", M{"errorLink": t("error.link"),
			"href": "https://github.com/" + repo + "/issues/new?title=" + cod("Error en "+s(d["titulo"])) + "&body=" + cod(cuerpo)})
	}
	slot := M{"default": vista("desafio-1", v)}
	if estado := s(d["estado"]); estado != "publicada" {
		if estado == "" {
			estado = "borrador"
		}
		slot["bajada"] = vista("desafio-2", M{"t": t("estado." + estado)})
	}
	return vista("desafio", M{"Pagina": c.vPagina(M{"titulo": d["titulo"], "idioma": c.i.Codigo, "rotulo": rotulo, "ancho": "lectura", "descripcion": s(d["titulo"]) + ": " + strings.Join(desc, "; ")}, slot)})
}

func pruebaDescarga(d M, archivos []M, href, idioma string) M {
	nombre := strings.FieldsFunc(href, func(r rune) bool { return r == '?' || r == '#' })
	if len(nombre) == 0 {
		return nil
	}
	a := nombre[0]
	if x, e := url.PathUnescape(a); e == nil {
		a = x
	}
	base := "/" + s(d["carpeta"])
	a, _ = filepath.Rel(base, path.Join(base, a))
	if idioma != "es" && slices.Contains(cadenas(d["archivos"]), a) {
		ext := path.Ext(a)
		par := strings.TrimSuffix(a, ext) + "." + idioma + ext
		if _, e := os.Stat(filepath.Join(s(d["dir"]), par)); e == nil {
			a = par
		}
	}
	for _, f := range archivos {
		if path.Base(s(f["href"])) == a {
			return f
		}
	}
	return nil
}

var pruebaH1 = regexp.MustCompile(`(?s)^\s*<h1\b[^>]*>.*?</h1>\s*`)
var pruebaH = regexp.MustCompile(`</?h[1-6]\b`)
var pruebaExterno = regexp.MustCompile(`(?i)^(?:[a-z][a-z0-9+.-]*:|#|/)`)
var pruebaLink = regexp.MustCompile(`(?is)<a\s((?:[^>]*?[^\w-])?)href=(?:"([^"]*)"|'([^']*)')([^>]*)>(.*?)</a>`)

func pruebaBajar(html string, niveles byte) string {
	return pruebaH.ReplaceAllStringFunc(html, func(h string) string { i := len(h) - 1; return h[:i] + string(min(byte('6'), h[i]+niveles)) })
}

func (c *contexto) pruebaDesafioMD(m, d M, archivo string, archivos []M) M {
	dir := s(d["dir"])
	texto, en := modelo.LeerMd(dir, archivo, c.i.Codigo)
	html := c.i.Motor.HTMLDesafio(texto, md.OpcionesDesafio{DirDesafio: dir, Archivo: archivo, Idioma: en, Rubrica: s(obj(d["escrita"])["rubrica"])})
	if modelo.ConAsistente(d) {
		html = pruebaBajar(pruebaH1.ReplaceAllString(html, ""), 1)
		secciones := map[string]string{}
		for f, id := range map[string]string{"consigna.md": "#consigna", "comparar.md": "#comparar", "validador.md": "#validar"} {
			secciones[f] = id
			for _, i := range c.datos.Idiomas {
				secciones[md.RutaTraduccion(f, i)] = id
			}
		}
		commit := ""
		html = pruebaLink.ReplaceAllStringFunc(html, func(link string) string {
			x := pruebaLink.FindStringSubmatch(link)
			href := x[2] + x[3]
			if pruebaExterno.MatchString(href) {
				return link
			}
			if baja := pruebaDescarga(d, archivos, href, en); baja != nil {
				ruta := s(baja["href"])
				return `<a href="` + ruta + `" download="` + path.Base(ruta) + `" ` + x[1] + x[4] + ">" + x[5] + "</a>"
			}
			for strings.HasPrefix(href, "./") {
				href = href[2:]
			}
			dest := secciones[strings.Split(href, "#")[0]]
			if dest == "" {
				if !si(m["repo"]) {
					return x[5]
				}
				if commit == "" {
					commit = "HEAD"
					if out, e := exec.Command("git", "-C", s(m["dir"]), "rev-parse", "--show-prefix", "HEAD").Output(); e == nil {
						partes := strings.Split(string(out), "\n")
						if len(partes) > 1 && strings.TrimSuffix(partes[0], "/") == s(m["ruta"]) {
							commit = partes[1]
						}
					}
				}
				resto := ""
				if i := strings.IndexAny(href, "?#"); i >= 0 {
					href, resto = href[:i], href[i:]
				}
				dest = "https://github.com/" + s(m["repo"]) + "/blob/" + commit + "/" + md.UnirRuta(s(m["ruta"])+"/desafios/"+s(d["carpeta"]), href) + resto
			}
			return "<a " + x[1] + `href="` + dest + `"` + x[4] + ">" + x[5] + "</a>"
		})
	}
	return c.vMd(M{"html": pruebaHTML(texto, html), "idioma": en, "pagina": c.i.Codigo})
}

func (c *contexto) vDesafioConAsistente(p M, slots ...M) M {
	m, d, t := obj(p["materia"]), obj(p["desafio"]), c.t
	dir, idioma := s(d["dir"]), c.i.Codigo
	archivos := modelo.DescargasDesafio(m, d)
	texto, en := modelo.LeerMd(dir, "validador.md", idioma)
	if en != "es" {
		texto = strings.TrimPrefix(strings.TrimPrefix(texto, "\r"), "\n")
	}
	numero, _ := strconv.Atoi(s(d["carpeta"])[:2])
	v := M{"desafioConsigna": t("desafio.consigna"),
		"desafioAsistenteCompararTitulo":       t("desafio.asistente.comparar.titulo"),
		"desafioAsistenteCompararAlcanza":      t("desafio.asistente.comparar.alcanza"),
		"desafioAsistenteCompararAntes":        t("desafio.asistente.comparar.antes"),
		"desafioAsistenteCompararVer":          t("desafio.asistente.comparar.ver"),
		"desafioAsistenteValidarTitulo":        t("desafio.asistente.validar.titulo"),
		"desafioAsistenteValidarPistas":        t("desafio.asistente.validar.pistas"),
		"desafioAsistenteValidarInstrucciones": t("desafio.asistente.validar.instrucciones"),
		"desafioAsistenteLogradoTitulo":        t("desafio.asistente.logrado.titulo"),
		"desafioAsistenteLogradoTexto":         t("desafio.asistente.logrado.texto"),
		"desafioAsistenteLogradoMarcar":        t("desafio.asistente.logrado.marcar"),
		"desafioAsistenteLogradoDesmarcar":     t("desafio.asistente.logrado.desmarcar"),
		"desafioAsistenteValidarAviso":         t("desafio.asistente.validar.aviso"),
		"ariaLabel":                            t("desafio.asistente.validar.rotulo"),
		"desafioAsistenteValidarCopiar":        t("desafio.asistente.validar.copiar"),

		"Md": c.pruebaDesafioMD(m, d, "consigna.md", archivos), "Md7": c.pruebaDesafioMD(m, d, "comparar.md", archivos),
		"valor": "\n" + texto, "dataAmbito": m["ambito"], "dataMateria": m["id"], "dataDesafio": numero}
	if en != idioma {
		v["lang"] = en
		v["validadorIdioma"] = vista("DesafioConAsistente-3", M{"sinTraducir": c.pruebaSinTraducir(en)})
	}
	var links []any
	for _, a := range cadenas(d["archivos"]) {
		baja := pruebaDescarga(d, archivos, a, idioma)
		if baja == nil {
			panic(fmt.Errorf("%s/desafio.json: archivos nombra %s, que no está", dir, a))
		}
		nombre := path.Base(s(baja["href"]))
		links = append(links, vista("DesafioConAsistente-2", M{"href": baja["href"], "download": nombre, "desafioAsistenteBajar": t("desafio.asistente.bajar", M{"archivo": nombre})}))
	}
	if len(links) > 0 {
		nota := "desafio.asistente.archivosNota"
		if len(links) == 1 {
			nota = "desafio.asistente.archivoNota"
		}
		v["archivosLength"] = vista("DesafioConAsistente-1", M{"desafioAsistenteArchivos": t("desafio.asistente.archivos"),
			"t": t(nota), "archivosMap": links})
	}
	const auto = "autoevaluacion.json"
	if ruta := filepath.Join(dir, auto); pruebaExiste(ruta) {
		en := modelo.IdiomaArchivo(dir, auto, idioma)
		var preguntas []any
		for _, q := range lista(modelo.LeerEn(ruta, idioma)["preguntas"]) {
			op := cadenas(q["opciones"])
			var opciones []any
			for _, o := range op {
				opciones = append(opciones, vista("DesafioConAsistente-6", M{"mdLinea": c.i.Motor.MDLinea(o)}))
			}
			a := M{"desafioAsistentePreguntasVer": t("desafio.asistente.preguntas.ver"),
				"md": c.i.Motor.MD(s(q["enunciado"])), "valor": opciones, "desafioAsistentePreguntasRespuesta": t("desafio.asistente.preguntas.respuesta", M{"opcion": c.i.Motor.MDLinea(op[n(q["correcta"])])}), "md5": c.i.Motor.MD(s(q["explicacion"]))}
			if en != idioma {
				a["lang"] = idioma
			}
			preguntas = append(preguntas, vista("DesafioConAsistente-5", a))
		}
		a := M{"desafioAsistentePreguntasTitulo": t("desafio.asistente.preguntas.titulo"),
			"desafioAsistentePreguntasNota": t("desafio.asistente.preguntas.nota"),
			"preguntasPreguntasMap":         preguntas}
		if en != idioma {
			a["lang"] = en
		}
		v["preguntas"] = vista("DesafioConAsistente-4", a)
	}
	return vista("DesafioConAsistente", v)
}
func pruebaExiste(ruta string) bool { _, err := os.Stat(ruta); return err == nil }
