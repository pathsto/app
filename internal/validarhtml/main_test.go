package validarhtml

import (
	"strings"
	"testing"
	"testing/fstest"
)

const baseHTML = `<html lang="es"><title>Inicio</title><main><h1>Inicio</h1></main><footer></footer></html>`

func sitio() fstest.MapFS {
	fs := fstest.MapFS{}
	for _, prefijo := range []string{"", "en/"} {
		for _, ruta := range []string{"", "mi-avance/", "explorar/", "acerca/"} {
			fs[prefijo+ruta+"index.html"] = &fstest.MapFile{Data: []byte(baseHTML)}
		}
		fs[prefijo+"curso/tramos/m/01/index.html"] = &fstest.MapFile{Data: []byte(strings.Replace(baseHTML, "<main>", `<main id="clase">`, 1))}
	}
	return fs
}

func TestSitio(t *testing.T) {
	fs := sitio()
	fs["a.png"] = &fstest.MapFile{}
	fs["antes/index.html"] = &fstest.MapFile{Data: []byte(`<title>Antes</title><meta http-equiv="refresh" content="0;url=/">`)}
	fs["curso/tramos/m/01/solucion/p/index.html"] = &fstest.MapFile{Data: []byte(baseHTML + `<div class="gufa-md gufa-solucion"><p>Resultado</p></div>`)}
	f := fs["curso/tramos/m/01/index.html"]
	f.Data = append(f.Data, `<div class="gufa-md"><h1>Lectura</h1></div>
 <svg id="gráfico"></svg><a href="#gr%C3%A1fico">Ver</a>
 <a href="/en/curso/tramos/m/01/?a=b#clase">EN</a>
 <a href="/">Inicio</a><img src="../../../../a.png" alt="">
 <a href="mailto:x@y"></a><a href="https://example.com/"></a>
 <li class="gufa-pregunta" data-correcta="1"></li>
 <div class="gufa-solucion" hidden data-solucion="/curso/tramos/m/01/solucion/p/"><p class="gufa-solucion-cargando">Cargando</p></div>
 <noscript><a href="/curso/tramos/m/01/solucion/p/">Ver</a></noscript>`...)
	r := validar(fs)
	if len(r.fallas) != 0 || r.paginas != 12 || r.enlaces != 6 {
		t.Fatalf("%+v", r)
	}
}

func TestFallas(t *testing.T) {
	for _, tc := range []struct{ antes, despues, motivo string }{
		{"</main>", `<a href="/no/">No</a>`, "destino inexistente: /no/"},
		{"</main>", `<a href="">Nada</a>`, "enlace vacío"},
		{"</main>", `<script src="no.js"></script>`, "destino inexistente: no.js"},
		{"</main>", `<link href="/no.css">`, "destino inexistente: /no.css"},
		{"</main>", `<img src="data:,">`, "sin alt"},
		{"</main>", `<a href="/en/#no">No</a>`, "ancla inexistente"},
		{"<title>Inicio</title>", "", "title"},
		{`lang="es"`, "", "lang"},
		{`lang="es"`, `lang="??"`, "lang"},
		{`<main id="clase">`, "", "falta main"},
		{"<footer>", "", "falta footer"},
		{"</main>", "<h1>Otro</h1>", "un h1"},
		{"</main>", `<div class="gufa-md gufa-solucion"><p>Resultado</p></div>`, "solución en línea"},
		{"</main>", `<div class="gufa-solucion" hidden data-solucion="/solucion/p/">Resultado</div>`, "contenido de solución"},
		{"</main>", `<label class="correcta">Sí</label>`, "respuesta marcada"},
	} {
		t.Run(tc.motivo, func(t *testing.T) {
			fs := sitio()
			ruta := "curso/tramos/m/01/index.html"
			f := fs[ruta]
			f.Data = []byte(strings.Replace(string(f.Data), tc.antes, tc.despues, 1))
			r := validar(fs)
			if !strings.Contains(strings.Join(r.fallas, "\n"), tc.motivo) {
				t.Fatalf("%+v", r)
			}
		})
	}
}

func TestFaltaRuta(t *testing.T) {
	fs := sitio()
	delete(fs, "en/explorar/index.html")
	r := validar(fs)
	if len(r.fallas) != 1 || r.fallas[0] != "/en/explorar/: falta página esperada" {
		t.Fatalf("%+v", r)
	}
}

func TestSolucionSinRespaldo(t *testing.T) {
	fs := sitio()
	f := fs["curso/tramos/m/01/index.html"]
	f.Data = append(f.Data, `<div class="gufa-solucion" hidden data-solucion="/solucion/p/"></div>`...)
	r := validar(fs)
	for _, motivo := range []string{"falta enlace sin JS", "falta página con solución"} {
		if !strings.Contains(strings.Join(r.fallas, "\n"), motivo) {
			t.Fatalf("%+v", r)
		}
	}
}
