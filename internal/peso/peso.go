package peso

import (
	"bytes"
	"errors"
	"flag"
	"fmt"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
)

type pagina struct {
	ruta         string
	total, marco int
}

var clase = regexp.MustCompile(`/tramos/[^/]+/\d{2}/$`)

func elemento(tag, atrib string) func([]byte) []byte {
	ini := regexp.MustCompile("<" + tag + atrib + `\b[^>]*>`)
	etiquetas := regexp.MustCompile("<" + tag + `\b|</` + tag + ">")
	return func(b []byte) []byte {
		m := ini.FindIndex(b)
		if m == nil {
			return nil
		}
		nivel := 1
		for _, x := range etiquetas.FindAllIndex(b[m[1]:], -1) {
			if b[m[1]+x[0]+1] == '/' {
				nivel--
			} else {
				nivel++
			}
			if nivel == 0 {
				return b[m[0] : m[1]+x[1]]
			}
		}
		return b[m[0]:]
	}
}

var principal = elemento("main", "")
var navegacion = elemento("div", ` class="gufa-navegacion`)
var barra = elemento("nav", ` class="gufa-contenidos`)
var encabezado = elemento("header", ` class="encabezado`)
var pie = elemento("footer", ` class="gufa-pie`)
var cabeza = elemento("head", "")

func desglose(b []byte) {
	main := principal(b)
	nav := len(navegacion(b))
	fuera := bytes.Replace(b, main, nil, 1)
	fila := func(k string, n int) { fmt.Printf("  %-34s %9s\n", k, kb(n)) }
	fila("total", len(b))
	fila("marco", len(fuera)+nav)
	fila("contenido (<main>)", len(main))
	fila("navegación", nav+len(barra(b)))
	fila("encabezado", len(encabezado(b)))
	fila("pie", len(pie(b)))
	fila("<head>", len(cabeza(b)))
	for _, tag := range []string{"svg", "script", "style"} {
		src := b
		if tag == "svg" {
			src = fuera
		}
		xs := regexp.MustCompile("(?s)<"+tag+`\b.*?</`+tag+">").FindAll(src, -1)
		n := 0
		for _, x := range xs {
			n += len(x)
		}
		fila(fmt.Sprintf("%s (%d)", tag, len(xs)), n)
	}
}

func kb(n int) string { return fmt.Sprintf("%.1f KB", float64(n)/1024) }
func limite(k string, n float64) float64 {
	if v, e := strconv.ParseFloat(os.Getenv(k), 64); e == nil {
		return v
	}
	return n
}

func Ejecutar(args []string) error {
	f := flag.NewFlagSet("peso", flag.ContinueOnError)
	dir := f.String("dist", "site/dist", "sitio")
	tope := f.Float64("tope", limite("PESO_TOPE_KB", 176), "KB")
	marco := f.Float64("tope-marco", limite("PESO_TOPE_MARCO_KB", 32), "KB")
	ruta := f.String("pagina", "", "ruta")
	armar := f.Bool("armar", false, "armar sitio")
	if e := f.Parse(args); e != nil {
		return e
	}
	if *armar {
		inicio := time.Now()
		cmd := exec.Command("npm", "run", "build")
		cmd.Stdout = os.Stdout
		cmd.Stderr = os.Stderr
		if e := cmd.Run(); e != nil {
			return e
		}
		fmt.Printf("Tiempo de armado: %.1f s\n", time.Since(inicio).Seconds())
	}
	var paginas []pagina
	total, html, n := 0, 0, 0
	var elegida []byte
	var nombre string
	e := fs.WalkDir(os.DirFS(*dir), ".", func(p string, d fs.DirEntry, e error) error {
		if e != nil {
			return e
		}
		if d.IsDir() {
			return nil
		}
		archivo := filepath.Join(*dir, p)
		info, e := os.Stat(archivo)
		if e != nil {
			return e
		}
		total += int(info.Size())
		n++
		if !strings.HasSuffix(p, ".html") {
			return nil
		}
		b, e := os.ReadFile(archivo)
		if e != nil {
			return e
		}
		if bytes.Contains(b[:min(600, len(b))], []byte(`<meta http-equiv="refresh"`)) {
			return nil
		}
		r := "/" + strings.TrimSuffix(p, "index.html")
		html += len(b)
		paginas = append(paginas, pagina{r, len(b), len(b) - len(principal(b)) + len(navegacion(b))})
		if r == *ruta || *ruta == "" && (clase.MatchString(r) && !clase.MatchString(nombre) || clase.MatchString(r) == clase.MatchString(nombre) && len(b) > len(elegida)) {
			elegida = b
			nombre = r
		}
		return nil
	})
	if e != nil {
		return e
	}
	slices.SortStableFunc(paginas, func(a, b pagina) int { return b.total - a.total })
	fmt.Printf("Total del sitio: %s en %d archivos; %d páginas HTML, %s entre todas.\nLas más pesadas:\n", kb(total), n, len(paginas), kb(html))
	for _, p := range paginas[:min(len(paginas), 5)] {
		fmt.Printf("  %9s  %s\n", kb(p.total), p.ruta)
	}
	if elegida != nil {
		fmt.Printf("Qué ocupa %s:\n", nombre)
		desglose(elegida)
	}
	var problemas []error
	for _, p := range paginas {
		if float64(p.total) > *tope*1024 {
			problemas = append(problemas, fmt.Errorf("%s pesa %s, máximo %g KB", p.ruta, kb(p.total), *tope))
		}
		if float64(p.marco) > *marco*1024 {
			problemas = append(problemas, fmt.Errorf("marco de %s pesa %s, máximo %g KB", p.ruta, kb(p.marco), *marco))
		}
	}
	return errors.Join(problemas...)
}
