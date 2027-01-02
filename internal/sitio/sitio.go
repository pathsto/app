// Package sitio genera el sitio estático en un árbol temporal.
package sitio

import (
	"bytes"
	"context"
	"fmt"
	"html/template"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"sync"

	"github.com/pathsto/app/internal/armar"
	"github.com/pathsto/app/internal/desplegar"
	"github.com/pathsto/app/internal/md"
)

type parametros struct {
	Patron string
	Params map[string]string
}

func rutas(lista []parametros, viejas map[string]string) ([]string, error) {
	var paginas []string
	vistas := map[string]bool{}
	for _, p := range lista {
		partes := []string{}
		for _, s := range strings.Split(p.Patron, "/") {
			if s == "index" {
				continue
			}
			if strings.HasPrefix(s, "[") {
				k := strings.Trim(s, "[].")
				s = p.Params[k]
				if k == "idioma" && s == "" {
					continue
				}
				if !fs.ValidPath(s) || s == "." || strings.ContainsAny(s, "/\\?#") {
					return nil, fmt.Errorf("parámetro %s inválido: %q", k, s)
				}
			}
			partes = append(partes, s)
		}
		ruta := "/" + strings.Join(partes, "/")
		if ruta == "/404" {
			ruta = "/404.html"
		} else if ruta != "/" {
			ruta += "/"
		}
		if vistas[ruta] || viejas[strings.TrimSuffix(ruta, "/")] != "" {
			return nil, fmt.Errorf("ruta repetida: %s", ruta)
		}
		vistas[ruta] = true
		paginas = append(paginas, ruta)
	}
	return paginas, nil
}

func archivo(ruta string) string {
	if ruta == "/404.html" {
		return "404.html"
	}
	return strings.TrimPrefix(ruta, "/") + "index.html"
}

var redirigir = template.Must(template.New("redirigir").Parse(`<!doctype html><meta charset="utf-8"><title>{{.}}</title><meta name="robots" content="noindex"><link rel="canonical" href="{{.}}"><script>location.replace({{.}} + location.search + location.hash)</script><meta http-equiv="refresh" content="0;url={{.}}"><a href="{{.}}">{{.}}</a>`))

func Armar(ctx context.Context, destino string) (int, error) {
	destino, e := armar.Destino(destino)
	if e != nil {
		return 0, e
	}
	if e := os.MkdirAll(filepath.Dir(destino), 0755); e != nil {
		return 0, e
	}
	l, e := cargar()
	if e != nil {
		return 0, e
	}
	n := 0
	_, e = armar.ConPaginas(ctx, ".", destino, func(m *armar.Medios, a armar.Activos, dir string) ([]string, error) {
		l.medios = m
		var lista []parametros
		if e := m.Parametros(&lista); e != nil {
			return nil, e
		}
		paginas, e := rutas(lista, a.Redirecciones)
		if e != nil {
			return nil, e
		}
		g := generador{activos: a, lecturas: l}
		if e = g.preparar(dir); e != nil {
			return nil, e
		}
		if e = g.generar(ctx, dir, paginas, m.Valores); e != nil {
			return nil, e
		}
		for de, a := range a.Redirecciones {
			var b bytes.Buffer
			if e := redirigir.Execute(&b, a); e != nil {
				return nil, e
			}
			if e := armar.Escribir(dir, archivo(de+"/"), b.Bytes()); e != nil {
				return nil, e
			}
		}
		if e := desplegar.VersionArmado(dir); e != nil {
			return nil, e
		}
		n = len(paginas)
		return paginas, nil
	})
	return n, e
}

func (g *generador) generar(ctx context.Context, dir string, rutas []string, valores func(any, any) error) error {
	if e := context.Cause(ctx); e != nil {
		return e
	}
	acerca := map[string]any{}
	for _, i := range g.textos.Idiomas() {
		d, _ := g.textos.Acerca(i)
		acerca[i] = map[string]string{"title": d.Titulo, "description": d.Descripcion, "body": acercaHTML(d.Cuerpo)}
	}
	type trabajo struct {
		ruta  string
		vista any
	}
	ctx, cancelar := context.WithCancelCause(ctx)
	defer cancelar(nil)
	cola := make(chan trabajo, 32)
	var wg sync.WaitGroup
	for range runtime.GOMAXPROCS(0) {
		wg.Go(func() {
			for t := range cola {
				if ctx.Err() != nil {
					return
				}
				b, e := g.pagina(t.vista)
				if e == nil {
					e = armar.Escribir(dir, archivo(t.ruta), b)
				}
				if e != nil {
					cancelar(fmt.Errorf("%s: %w", t.ruta, e))
					return
				}
			}
		})
	}
	const lote = 32
lotes:
	for i := 0; i < len(rutas); i += lote {
		if ctx.Err() != nil {
			break
		}
		rs := rutas[i:min(i+lote, len(rutas))]
		pedido := map[string]any{"rutas": rs, "inicio": i, "acerca": acerca, "fuente": g.activos.Cliente["fuentes/commissioner.woff2"].URL, "hoja": g.activos.Cliente["styles/comparacion.css"].URL}
		var vistas []any
		if e := valores(pedido, &vistas); e != nil {
			cancelar(e)
			break
		}
		if len(vistas) != len(rs) {
			cancelar(fmt.Errorf("lote incompleto"))
			break
		}
		for j, v := range vistas {
			select {
			case cola <- trabajo{rs[j], v}:
			case <-ctx.Done():
				break lotes
			}
		}
	}
	close(cola)
	wg.Wait()
	return context.Cause(ctx)
}

// Los enlaces de la portada conservan acentos en los identificadores.
var tituloAcerca = regexp.MustCompile(`<h2>([^<]+)</h2>`)
var puntuacion = regexp.MustCompile(`[^\pL\pN -]`)

func acercaHTML(src string) string {
	return tituloAcerca.ReplaceAllStringFunc(md.Render(src), func(h string) string {
		titulo := tituloAcerca.FindStringSubmatch(h)[1]
		id := strings.ReplaceAll(puntuacion.ReplaceAllString(strings.ToLower(titulo), ""), " ", "-")
		return `<h2 id="` + id + `">` + titulo + `</h2>`
	})
}
