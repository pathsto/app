package md

import (
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"fmt"
	"math"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
)

const (
	// AnchoMaximo es el ancho máximo con que se sirve una imagen no-SVG.
	AnchoMaximo = 1440
	// TextoMinimo es el tamaño mínimo de letra (en px) para considerar legible un diagrama SVG.
	TextoMinimo = 12
	// DirMedios es el prefijo de ruta donde el sitio sirve imágenes y activos generados.
	DirMedios = "medios"
)

var formatosImagen = map[string]string{
	".webp": "image/webp",
	".png":  "image/png",
	".jpg":  "image/jpeg",
	".jpeg": "image/jpeg",
	".svg":  "image/svg+xml",
}

// Medidas guarda el ancho y alto en píxeles de una imagen.
type Medidas struct {
	Ancho int
	Alto  int
}

// ImagenServidaInfo describe una imagen lista para servir por huella de contenido.
type ImagenServidaInfo struct {
	Nombre string
	URL    string
	Ext    string
	Salida string
	Ancho  int
	Alto   int
}

var (
	reSvgTag      = regexp.MustCompile(`(?i)<svg\b[^>]*>`)
	reSvgWidth    = regexp.MustCompile(`(?i)\swidth\s*=\s*["']\s*([\d.]+)\s*(?:px)?\s*["']`)
	reSvgHeight   = regexp.MustCompile(`(?i)\sheight\s*=\s*["']\s*([\d.]+)\s*(?:px)?\s*["']`)
	reSvgViewBox  = regexp.MustCompile(`(?i)\sviewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*["']`)
	reSvgViewBoxW = regexp.MustCompile(`(?i)\sviewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)`)
	reSvgText     = regexp.MustCompile(`(?i)<text\b`)
	reFontSize    = regexp.MustCompile(`(?i)font-size\s*[=:]\s*["']?\s*([\d.]+)(?:px)?\s*["';}]`)
	reAttrSrc     = regexp.MustCompile(`(?i)\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)')`)
)

func numeroAttrSVG(svgTag string, re *regexp.Regexp) (float64, bool) {
	m := re.FindStringSubmatch(svgTag)
	if m == nil {
		return 0, false
	}
	v, err := strconv.ParseFloat(m[1], 64)
	if err != nil || v <= 0 {
		return 0, false
	}
	return v, true
}

// MedidasImagen lee ancho y alto de la cabecera de PNG, WebP, JPEG o SVG sin decodificarlos.
func MedidasImagen(datos []byte, ext string) (Medidas, bool) {
	switch strings.ToLower(ext) {
	case ".png":
		if len(datos) < 24 || string(datos[1:4]) != "PNG" || string(datos[12:16]) != "IHDR" {
			return Medidas{}, false
		}
		return Medidas{
			Ancho: int(binary.BigEndian.Uint32(datos[16:20])),
			Alto:  int(binary.BigEndian.Uint32(datos[20:24])),
		}, true
	case ".webp":
		if len(datos) < 30 || string(datos[0:4]) != "RIFF" || string(datos[8:12]) != "WEBP" {
			return Medidas{}, false
		}
		switch string(datos[12:16]) {
		case "VP8 ":
			return Medidas{
				Ancho: int(binary.LittleEndian.Uint16(datos[26:28]) & 0x3fff),
				Alto:  int(binary.LittleEndian.Uint16(datos[28:30]) & 0x3fff),
			}, true
		case "VP8L":
			b := binary.LittleEndian.Uint32(datos[21:25])
			return Medidas{
				Ancho: int(b&0x3fff) + 1,
				Alto:  int((b>>14)&0x3fff) + 1,
			}, true
		case "VP8X":
			w := int(datos[24]) | int(datos[25])<<8 | int(datos[26])<<16
			h := int(datos[27]) | int(datos[28])<<8 | int(datos[29])<<16
			return Medidas{Ancho: w + 1, Alto: h + 1}, true
		}
		return Medidas{}, false
	case ".jpg", ".jpeg":
		if len(datos) < 2 || datos[0] != 0xff || datos[1] != 0xd8 {
			return Medidas{}, false
		}
		i := 2
		for i+9 < len(datos) {
			if datos[i] != 0xff {
				return Medidas{}, false
			}
			marca := datos[i+1]
			if marca >= 0xc0 && marca <= 0xcf && marca != 0xc4 && marca != 0xc8 && marca != 0xcc {
				return Medidas{
					Ancho: int(binary.BigEndian.Uint16(datos[i+7 : i+9])),
					Alto:  int(binary.BigEndian.Uint16(datos[i+5 : i+7])),
				}, true
			}
			segLen := int(binary.BigEndian.Uint16(datos[i+2 : i+4]))
			if segLen < 2 {
				return Medidas{}, false
			}
			i += 2 + segLen
		}
		return Medidas{}, false
	case ".svg":
		tag := reSvgTag.FindString(string(datos))
		if tag == "" {
			return Medidas{}, false
		}
		w, okW := numeroAttrSVG(tag, reSvgWidth)
		h, okH := numeroAttrSVG(tag, reSvgHeight)
		if okW && okH {
			return Medidas{Ancho: int(math.Floor(w + 0.5)), Alto: int(math.Floor(h + 0.5))}, true
		}
		if m := reSvgViewBox.FindStringSubmatch(tag); m != nil {
			vw, err1 := strconv.ParseFloat(m[1], 64)
			vh, err2 := strconv.ParseFloat(m[2], 64)
			if err1 == nil && err2 == nil && vw > 0 && vh > 0 {
				return Medidas{Ancho: int(math.Floor(vw + 0.5)), Alto: int(math.Floor(vh + 0.5))}, true
			}
		}
		return Medidas{}, false
	}
	return Medidas{}, false
}

func imagenServidaDesdeBytes(datos []byte, ext string) (ImagenServidaInfo, bool) {
	ext = strings.ToLower(ext)
	if _, ok := formatosImagen[ext]; !ok {
		return ImagenServidaInfo{}, false
	}
	m, okM := MedidasImagen(datos, ext)
	salida := "webp"
	if ext == ".svg" {
		salida = "svg"
	}
	sum := sha256.Sum256(datos)
	nombre := hex.EncodeToString(sum[:])[:16] + "." + salida
	info := ImagenServidaInfo{
		Nombre: nombre,
		URL:    fmt.Sprintf("/%s/img/%s", DirMedios, nombre),
		Ext:    ext,
		Salida: salida,
	}
	if okM {
		ancho, alto := m.Ancho, m.Alto
		if salida == "webp" && ancho > AnchoMaximo {
			alto = int(math.Floor(float64(alto*AnchoMaximo)/float64(ancho) + 0.5))
			ancho = AnchoMaximo
		}
		info.Ancho = ancho
		info.Alto = alto
	}
	return info, true
}

// ImagenServida calcula URL con huella SHA-256 (16 hex), formato y medidas de salida de una imagen.
func ImagenServida(ruta string) (ImagenServidaInfo, bool) {
	ext := strings.ToLower(filepath.Ext(ruta))
	if _, ok := formatosImagen[ext]; !ok {
		return ImagenServidaInfo{}, false
	}
	fi, err := os.Stat(ruta)
	if err != nil || fi.IsDir() {
		return ImagenServidaInfo{}, false
	}
	datos, err := os.ReadFile(ruta)
	if err != nil {
		return ImagenServidaInfo{}, false
	}
	return imagenServidaDesdeBytes(datos, ext)
}

func imagenServidaEnRoot(root *os.Root, rel string) (ImagenServidaInfo, []byte, bool) {
	ext := strings.ToLower(filepath.Ext(rel))
	if _, ok := formatosImagen[ext]; !ok {
		return ImagenServidaInfo{}, nil, false
	}
	fi, err := root.Stat(rel)
	if err != nil || fi.IsDir() {
		return ImagenServidaInfo{}, nil, false
	}
	datos, err := root.ReadFile(rel)
	if err != nil {
		return ImagenServidaInfo{}, nil, false
	}
	info, ok := imagenServidaDesdeBytes(datos, ext)
	if !ok {
		return ImagenServidaInfo{}, nil, false
	}
	return info, datos, true
}

// AnchoLegible calcula el ancho en px al que la letra más chica de un SVG llega a TextoMinimo.
func AnchoLegible(svg string, ancho int) (int, bool) {
	if ancho <= 0 || !reSvgText.MatchString(svg) {
		return 0, false
	}
	vbW := float64(ancho)
	if m := reSvgViewBoxW.FindStringSubmatch(svg); m != nil {
		if v, err := strconv.ParseFloat(m[1], 64); err == nil && v > 0 {
			vbW = v
		}
	}
	matches := reFontSize.FindAllStringSubmatch(svg, -1)
	minTam := math.Inf(1)
	for _, m := range matches {
		if v, err := strconv.ParseFloat(m[1], 64); err == nil && v > 0 && v < minTam {
			minTam = v
		}
	}
	if math.IsInf(minTam, 1) {
		return 0, false
	}
	return int(math.Ceil(vbW * float64(TextoMinimo) / minTam)), true
}

var (
	reExternaSrc = regexp.MustCompile(`(?i)^(?:[a-z][a-z0-9+.-]*:|//|/)`)
	reImgTag     = regexp.MustCompile(`(?i)<img\b([^>]*?)\s*/?>`)
	reAttrQuitar = regexp.MustCompile(`(?i)\s(?:src|width|height|loading|decoding)\s*=\s*(?:"[^"]*"|'[^']*')`)
)

func atributoSrc(attrs string) (string, bool) {
	m := reAttrSrc.FindStringSubmatch(attrs)
	if m == nil {
		return "", false
	}
	if m[1] != "" || strings.Contains(m[0], `"`) {
		return m[1], true
	}
	return m[2], true
}

// rutaRelativaImagen resuelve una ruta relativa de imagen respecto a la carpeta raíz permitida.
func rutaRelativaImagen(src, dirArchivo, raiz string) (string, bool) {
	if reExternaSrc.MatchString(src) {
		return "", false
	}
	limpio := src
	if i := strings.IndexAny(limpio, "?#"); i >= 0 {
		limpio = limpio[:i]
	}
	if dec, err := url.PathUnescape(limpio); err == nil {
		limpio = dec
	}
	absRaiz, err1 := filepath.Abs(raiz)
	absDir, err2 := filepath.Abs(dirArchivo)
	if err1 != nil || err2 != nil {
		return "", false
	}
	ruta := filepath.Clean(filepath.Join(absDir, limpio))
	rel, err := filepath.Rel(absRaiz, ruta)
	if err != nil || rel == "" || rel == "." || strings.HasPrefix(rel, "..") || filepath.IsAbs(rel) {
		return "", false
	}
	for _, parte := range strings.Split(rel, string(filepath.Separator)) {
		if parte == ".." {
			return "", false
		}
	}
	return rel, true
}

// RutaDeImagen resuelve una ruta relativa de imagen dentro de la carpeta raíz permitida.
func RutaDeImagen(src, dirArchivo, raiz string) (string, bool) {
	rel, ok := rutaRelativaImagen(src, dirArchivo, raiz)
	if !ok {
		return "", false
	}
	absRaiz, err := filepath.Abs(raiz)
	if err != nil {
		return "", false
	}
	return filepath.Join(absRaiz, rel), true
}

// ConImagenes reescribe imágenes locales del HTML a /medios/img/<huella>.<ext>,
// agregando width, height, data-ampliar (para SVG con texto), loading="lazy" y decoding="async".
// Las lecturas quedan confinadas a raiz mediante os.OpenRoot, bloqueando escapes vía enlaces simbólicos.
func ConImagenes(htmlStr, raiz, archivo string) string {
	if raiz == "" || !strings.Contains(strings.ToLower(htmlStr), "<img") {
		return htmlStr
	}
	root, err := os.OpenRoot(raiz)
	if err != nil {
		return htmlStr
	}
	defer root.Close()

	dirArchivo := filepath.Dir(filepath.Join(raiz, archivo))
	return reImgTag.ReplaceAllStringFunc(htmlStr, func(todo string) string {
		m := reImgTag.FindStringSubmatch(todo)
		if m == nil {
			return todo
		}
		attrs := m[1]
		src, ok := atributoSrc(attrs)
		if !ok {
			return todo
		}
		rel, ok := rutaRelativaImagen(desescaparHTML(src), dirArchivo, raiz)
		if !ok {
			return todo
		}
		img, datos, ok := imagenServidaEnRoot(root, rel)
		if !ok {
			return todo
		}
		resto := reAttrQuitar.ReplaceAllString(attrs, "")
		var b strings.Builder
		b.WriteString(`<img src="`)
		b.WriteString(img.URL)
		b.WriteByte('"')
		b.WriteString(resto)
		if img.Ancho > 0 {
			fmt.Fprintf(&b, ` width="%d" height="%d"`, img.Ancho, img.Alto)
		}
		if img.Salida == "svg" && img.Ancho > 0 {
			if legible, ok := AnchoLegible(string(datos), img.Ancho); ok {
				fmt.Fprintf(&b, ` data-ampliar="%d"`, legible)
			}
		}
		b.WriteString(` loading="lazy" decoding="async">`)
		return b.String()
	})
}
