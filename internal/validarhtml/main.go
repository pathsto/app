package validarhtml

import (
	"fmt"
	"io/fs"
	"net/url"
	"os"
	"path"
	"runtime"
	"slices"
	"strings"
	"sync"
	"time"
)

type informe struct {
	paginas, enlaces int
	fallas           []string
}

func validar(dist fs.FS) informe {
	var r informe
	archivos := map[string]bool{}
	paginas := map[string]*pagina{}
	err := fs.WalkDir(dist, ".", func(nombre string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.Type().IsRegular() {
			ruta := "/" + nombre
			archivos[ruta] = true
			if strings.HasSuffix(ruta, ".html") {
				paginas[ruta] = &pagina{ruta: ruta}
			}
		}
		return nil
	})
	if err != nil {
		r.fallas = append(r.fallas, err.Error())
		return r
	}
	r.paginas = len(paginas)
	// Primero indexar todos los IDs; recién después resolver enlaces entre páginas.
	cola := make(chan *pagina)
	var wg sync.WaitGroup
	for range runtime.GOMAXPROCS(0) {
		wg.Go(func() {
			for p := range cola {
				p.leer(dist)
			}
		})
	}
	for _, p := range paginas {
		cola <- p
	}
	close(cola)
	wg.Wait()
	clases := map[bool]bool{}
	for ruta, p := range paginas {
		if p.clase {
			clases[strings.HasPrefix(ruta, "/en/")] = true
		}
		r.enlaces += p.revisarEnlaces(archivos, paginas)
		for _, f := range p.fallas {
			r.fallas = append(r.fallas, ruta+": "+f)
		}
	}
	for en, prefijo := range map[bool]string{false: "/", true: "/en/"} {
		for _, seccion := range []string{"", "mi-avance/", "explorar/", "acerca/"} {
			ruta := prefijo + seccion
			if paginas[ruta+"index.html"] == nil {
				r.fallas = append(r.fallas, ruta+": falta página esperada")
			}
		}
		if !clases[en] {
			r.fallas = append(r.fallas, prefijo+": faltan clases")
		}
	}
	slices.Sort(r.fallas)
	return r
}

func (p *pagina) revisarEnlaces(archivos map[string]bool, paginas map[string]*pagina) int {
	total := 0
	for _, href := range p.soluciones {
		if dest := paginas[path.Join(href, "index.html")]; dest == nil || !dest.solucion {
			p.fallas = append(p.fallas, "falta página con solución: "+href)
		}
	}
	base := url.URL{Path: p.ruta}
	for _, href := range p.enlaces {
		raw := strings.TrimSpace(href)
		u, err := url.Parse(raw)
		if err != nil || raw == "" || raw == "#" {
			p.fallas = append(p.fallas, "enlace vacío o inválido: "+href)
			continue
		}
		if u.IsAbs() || u.Host != "" {
			continue
		}
		total++
		destino := base.ResolveReference(u).Path
		if !archivos[destino] {
			destino = path.Join(destino, "index.html")
		}
		if !archivos[destino] {
			p.fallas = append(p.fallas, "destino inexistente: "+href)
		} else if otra := paginas[destino]; otra != nil && u.Fragment != "" && !otra.ids[u.Fragment] {
			p.fallas = append(p.fallas, "ancla inexistente: "+href)
		}
	}
	return total
}

// Revisar devuelve los errores de enlaces y estructura del sitio.
func Revisar(dir string) []string { return validar(os.DirFS(dir)).fallas }

func Ejecutar(args []string) {
	if len(args) != 1 {
		fmt.Fprintln(os.Stderr, "Uso: validar-html <site/dist>")
		os.Exit(2)
	}
	inicio := time.Now()
	r := validar(os.DirFS(args[0]))
	for _, f := range r.fallas {
		fmt.Fprintln(os.Stderr, f)
	}
	fmt.Printf("%d páginas HTML, %d enlaces internos, %d errores en %d ms\n", r.paginas, r.enlaces, len(r.fallas), time.Since(inicio).Milliseconds())
	if len(r.fallas) > 0 {
		os.Exit(1)
	}
}
