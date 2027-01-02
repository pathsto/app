package sitio

import (
	"fmt"
	"regexp"
	"strings"

	"github.com/pathsto/app/internal/textos"
	"golang.org/x/text/language"
	"golang.org/x/text/language/display"
)

var claseFijas = map[string][2]string{
	"sin-licencia-abierta":            {"Sin licencia abierta conocida: solo se enlaza", "No known open license: linked only"},
	"sin-licencia-abierta-verificada": {"Sin licencia abierta: solo se enlaza", "No open license: linked only"},
	"youtube-estandar":                {"Licencia estándar de YouTube: se enlaza o se mira con el reproductor de YouTube", "Standard YouTube license: linked or watched with YouTube's player"},
	"dominio-publico":                 {"Dominio público: se puede copiar y adaptar", "Public domain: can be copied and adapted"},
	"dominio-publico-eeuu":            {"Dominio público en Estados Unidos: se puede copiar y adaptar", "Public domain in the United States: can be copied and adapted"},
	"cc0":                             {"CC0, dominio público: se puede copiar y adaptar", "CC0, public domain: can be copied and adapted"},
	"opencontent":                     {"Licencia OpenContent: se puede copiar y adaptar citando la fuente", "OpenContent license: can be copied and adapted with attribution"},
	"psf-2.0":                         {"Licencia de la Python Software Foundation (PSF 2.0): se puede copiar y adaptar citando la fuente", "Python Software Foundation license (PSF 2.0): can be copied and adapted with attribution"},
}
var claseCC = map[string][2]string{
	"BY":       {"se puede copiar y adaptar citando la fuente", "can be copied and adapted with attribution"},
	"BY-SA":    {"se puede copiar y adaptar citando la fuente y con la misma licencia", "can be copied and adapted with attribution and under the same license"},
	"BY-ND":    {"sin cambios, solo se enlaza", "no changes, linked only"},
	"BY-NC":    {"uso no comercial, solo se enlaza", "non-commercial use, linked only"},
	"BY-NC-SA": {"uso no comercial, solo se enlaza", "non-commercial use, linked only"},
	"BY-NC-ND": {"uso no comercial y sin cambios, solo se enlaza", "non-commercial use and no changes, linked only"},
}
var (
	claseCCPatron     = regexp.MustCompile(`(?i)^CC[- ](BY(?:-NC)?(?:-SA|-ND)?)[- ](\d\.\d)(-or-later)?$`)
	claseGPL          = regexp.MustCompile(`(?i)^(A|L)?GPL-(\d(?:\.\d)?)(-only|-or-later|\+)?`)
	claseYoutube      = regexp.MustCompile(`^https://(?:(?:www\.|m\.)?youtube\.com/watch\?(?:[^#]*&)?v=|youtu\.be/)([A-Za-z0-9_-]{6,})(?:[&#?]|$)`)
	claseVimeo        = regexp.MustCompile(`^https://(?:www\.|player\.)?vimeo\.com/(?:video/)?(\d{6,})`)
	claseArchivoVideo = regexp.MustCompile(`(?i)^https://[^?#]+\.(mp4|webm|ogv|ogg)(\?[^#]*)?$`)
)

func claseLicencia(id, idioma string) string {
	i := 0
	if idioma == "en" {
		i = 1
	}
	id = strings.TrimSpace(id)
	if id == "" {
		return [2]string{"Licencia sin indicar: solo se enlaza", "License not stated: linked only"}[i]
	}
	if x, ok := claseFijas[strings.ToLower(id)]; ok {
		return x[i]
	}
	posterior := [2]string{" o posterior", " or later"}[i]
	if m := claseCCPatron.FindStringSubmatch(id); m != nil {
		tipo := strings.ToUpper(m[1])
		if m[3] == "" {
			posterior = ""
		}
		return "CC " + tipo + " " + m[2] + posterior + ": " + claseCC[tipo][i]
	}
	if m := claseGPL.FindStringSubmatch(id); m != nil {
		if m[3] != "+" && !strings.EqualFold(m[3], "-or-later") {
			posterior = ""
		}
		return fmt.Sprintf([2]string{"Licencia libre %s: solo se enlaza", "Free license %s: linked only"}[i], strings.ToUpper(m[1])+"GPL "+m[2]+posterior)
	}
	return [2]string{"Otra licencia: solo se enlaza", "Other license: linked only"}[i]
}
func claseSeg(v any) int {
	t := 0
	for _, a := range strings.Split(s(v), ":") {
		t = t*60 + n(a)
	}
	return t
}
func claseReloj(t int) string {
	if t >= 3600 {
		return fmt.Sprintf("%d:%02d:%02d", t/3600, t/60%60, t%60)
	}
	return fmt.Sprintf("%d:%02d", t/60, t%60)
}
func claseTramo(p M, idioma string) (string, bool) {
	d, h := claseSeg(p["desde"]), claseSeg(p["hasta"])
	i := 0
	if idioma == "en" {
		i = 1
	}
	switch {
	case d > 0 && h > d:
		return fmt.Sprintf([2]string{"mirá de %s a %s", "watch from %s to %s"}[i], claseReloj(d), claseReloj(h)), false
	case d > 0:
		return [2]string{"mirá desde ", "watch from "}[i] + claseReloj(d), false
	case h == 0:
		return "", false
	case n(obj(p["ficha"])["minutos"])*60-h > 60:
		return [2]string{"mirá los primeros ", "watch the first "}[i] + claseReloj(h), false
	default:
		return [2]string{"dura ", "lasts "}[i] + claseReloj(h), true
	}
}
func (c *contexto) vFichaRecurso(p M, slots ...M) M {
	r, t, idioma := obj(p["ficha"]), c.t, c.i.Codigo
	nombre := func(codigo string) string {
		tag, err := language.Parse(codigo)
		if err == nil {
			if x := display.Languages(language.Make(idioma)).Name(tag); x != "" {
				return x
			}
		}
		return codigo
	}
	tipo := s(r["tipo"])
	if c.i.T.Hay("recurso.tipo." + tipo) {
		tipo = t("recurso.tipo." + tipo)
	}
	var partes []string
	for _, x := range []string{s(r["autor"]), tipo, t("recurso.idioma", M{"idioma": nombre(s(r["idioma"]))})} {
		if x != "" {
			partes = append(partes, x)
		}
	}
	var subtitulos []string
	for _, x := range cadenas(r["subtitulos"]) {
		subtitulos = append(subtitulos, nombre(x))
	}
	if len(subtitulos) > 0 {
		partes = append(partes, t("recurso.subtitulos", M{"idiomas": textos.EnLista(idioma, subtitulos)}))
	}
	v := M{}
	duracion := ""
	if si(r["minutos"]) {
		duracion = s(r["minutos"]) + " min"
	}
	if si(p["completa"]) {
		if tramo, entero := claseTramo(p, idioma); entero {
			duracion = tramo
		}
		v["completa"] = vista("FichaRecurso-1", M{"licenciaEnPalabras": claseLicencia(s(r["licencia"]), idioma)})
	}
	if duracion != "" {
		partes = append(partes, duracion)
	}
	v["partesJoin"] = strings.Join(partes, " · ")
	return vista("FichaRecurso", v)
}
func (c *contexto) vVideo(p M, slots ...M) M {
	f, t := obj(p["ficha"]), c.t
	if !si(f["embebible"]) {
		return vista("Video", M{})
	}
	titulo := s(f["titulo"])
	if f["titulo"] == nil {
		titulo = t("video.sinTitulo")
	}
	etiqueta := t("video.titulo", M{"titulo": titulo})
	url := s(f["url"])
	d, h := claseSeg(p["desde"]), claseSeg(p["hasta"])
	proveedor, src := "", ""
	var video M
	if m := claseYoutube.FindStringSubmatch(url); m != nil {
		proveedor = "YouTube"
		src = "https://www.youtube-nocookie.com/embed/" + m[1]
		var params []string
		if d != 0 {
			params = append(params, "start="+s(d))
		}
		if h != 0 {
			params = append(params, "end="+s(h))
		}
		if len(params) > 0 {
			src += "?" + strings.Join(params, "&")
		}
	} else if m := claseVimeo.FindStringSubmatch(url); m != nil {
		proveedor = "Vimeo"
		src = "https://player.vimeo.com/video/" + m[1] + "?dnt=1"
		if d != 0 {
			src += "#t=" + s(d) + "s"
		}
	} else if claseArchivoVideo.MatchString(url) {
		src = url
		if d != 0 || h != 0 {
			src += "#t=" + s(d)
		}
		if h != 0 {
			src += "," + s(h)
		}
		video = vista("Video-3", M{"src": src, "title": etiqueta, "href": url, "videoDescargar": t("video.descargar")})
	} else {
		return vista("Video", M{})
	}
	if proveedor != "" {
		minutos := ""
		if si(p["minutos"]) {
			minutos = " · " + s(p["minutos"]) + " min"
		}
		video = vista("Video-2", M{"dataSrc": src, "dataTitulo": etiqueta, "videoReproducir": t("video.reproducir"), "minutos": minutos, "titulo": titulo, "videoCarga": t("video.carga", M{"proveedor": proveedor})})
	}
	return vista("Video", M{"valor": vista("Video-1", M{"iframe": video})})
}
