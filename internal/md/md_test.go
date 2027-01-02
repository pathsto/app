package md

import (
	"encoding/binary"
	"os"
	"path/filepath"
	"reflect"
	"regexp"
	"strings"
	"testing"
)

var hostiles = []string{
	`</script><img src=x onerror="window.inyectado = 1">`,
	"</SCRIPT\t><script>window.inyectado = 1</script>",
	"</script",
	"<!--",
	"<!-- <script>",
	"<!--<script></script>-->",
	"]]><![CDATA[",
	"antes\u2028medio\u2029después",
	"\"comillas\" 'simples' `invertidas`",
	"\\\"},{\\\\u003c \\u003c/script\\u003e \\",
	"&lt;/script&gt; &quot; &amp; <b>negrita</b>",
	"\u0000\u001f\n\r\t",
}

func TestEnLineaYSinFormato(t *testing.T) {
	motor := Nuevo(RenderizadorDeterminista{})
	if got := motor.EnLinea("`eax` 6 y `edi` 2"); got != "<code>eax</code> 6 y <code>edi</code> 2" {
		t.Fatalf("got %q", got)
	}
	if got := motor.EnLinea("un nivel *high*, **dos** sellos"); got != "un nivel <em>high</em>, <strong>dos</strong> sellos" {
		t.Fatalf("got %q", got)
	}
	if got := motor.EnLinea("son $n - 1$"); !strings.Contains(got, `class="katex"`) {
		t.Fatalf("fórmula en línea faltante: %q", got)
	}

	casosHTML := [][2]string{
		{"Un título con <b> y «Teo <el del martes>»", "Un título con &lt;b&gt; y «Teo &lt;el del martes&gt;»"},
		{"/proc/<PID>/fd, a < b && c > d, &amp;", "/proc/&lt;PID&gt;/fd, a &lt; b &amp;&amp; c &gt; d, &amp;amp;"},
		{"`<b>` &lt;", "<code>&lt;b&gt;</code> &amp;lt;"},
		{"<code>`a`</code><script>x<y</script>", "&lt;code&gt;<code>a</code>&lt;/code&gt;&lt;script&gt;x&lt;y&lt;/script&gt;"},
		{"<!-- nota -->", "&lt;!-- nota --&gt;"},
		{"<img src=x onerror=alert(1)> <b>n</b> &amp;", "&lt;img src=x onerror=alert(1)&gt; &lt;b&gt;n&lt;/b&gt; &amp;amp;"},
	}
	for _, c := range casosHTML {
		if got := motor.EnLinea(c[0]); got != c[1] {
			t.Errorf("EnLinea(%q) = %q, want %q", c[0], got, c[1])
		}
	}

	if got := motor.EnLinea("de [la `lista`](https://ejemplo.invalid/)"); got != "de la <code>lista</code>" {
		t.Errorf("enlace en línea: %q", got)
	}
	if got := motor.EnLinea("[x](javascript:alert(1)) ![una <b>](x.png)"); got != "x una &lt;b&gt;" {
		t.Errorf("imagen/enlace: %q", got)
	}
	if got := motor.EnLinea("`&#39; \\*`"); got != "<code>&amp;#39; \\*</code>" {
		t.Errorf("código con entidad: %q", got)
	}
	if got := motor.EnLinea("![el `a\\*` y C:\\* &#39;](x.png)"); got != "el <code>a\\*</code> y C:\\* &amp;#39;" {
		t.Errorf("alt con formato: %q", got)
	}
	if got := SinFormato("![el `a\\*` y C:\\* &#39;](x.png)"); got != "el a\\* y C:\\* &#39;" {
		t.Errorf("SinFormato alt: %q", got)
	}
	if got := motor.EnLinea("~~a~~ \\$5"); got != "<del>a</del> $5" {
		t.Errorf("tachado y pesos: %q", got)
	}
	if got := motor.EnLinea("de $5 a $10 y maxmem=256*1024*1024 y __pycache__ y ~5 a ~8"); strings.Contains(got, "<") {
		t.Errorf("no debería generar etiquetas: %q", got)
	}
	if got := SinFormato("Paso con `a < b`, *dos* y [la lista](https://ejemplo.invalid/) <b> &amp;"); got != "Paso con a < b, dos y la lista <b> &amp;" {
		t.Errorf("SinFormato: %q", got)
	}

	// Énfasis anidado (paridad con site/src/lib/en-linea.ts).
	anidados := [][3]string{
		{"*uno *dos* tres*", "<em>uno <em>dos</em> tres</em>", "uno dos tres"},
		{"**uno **dos** tres**", "<strong>uno <strong>dos</strong> tres</strong>", "uno dos tres"},
		{"*uno **dos** tres*", "<em>uno <strong>dos</strong> tres</em>", "uno dos tres"},
		{"**uno *dos* tres**", "<strong>uno <em>dos</em> tres</strong>", "uno dos tres"},
		{"*a *b *c* d* e*", "<em>a <em>b <em>c</em> d</em> e</em>", "a b c d e"},
		{"***a** b*", "<em><strong>a</strong> b</em>", "a b"},
		{"***a* b**", "<strong><em>a</em> b</strong>", "a b"},
		{"*a *b c*", "*a <em>b c</em>", "*a b c"},
		{"*a b* c*", "<em>a b</em> c*", "a b c*"},
	}
	for _, c := range anidados {
		if got := motor.EnLinea(c[0]); got != c[1] {
			t.Errorf("EnLinea(%q) = %q, want %q", c[0], got, c[1])
		}
		if got := SinFormato(c[0]); got != c[2] {
			t.Errorf("SinFormato(%q) = %q, want %q", c[0], got, c[2])
		}
	}

	reTagNoPermitido := regexp.MustCompile(`<(/?)([a-zA-Z0-9-]+)`)
	permitidas := map[string]bool{"code": true, "strong": true, "em": true, "del": true, "br": true}
	for _, h := range append(append([]string{}, hostiles...), `<a href="#">a</a><button>b</button><input>`, "**<img src=x onerror=1>**", `[**<b>**](a "<b>")`) {
		out := motor.EnLinea(h)
		for _, m := range reTagNoPermitido.FindAllStringSubmatch(out, -1) {
			if !permitidas[strings.ToLower(m[2])] {
				t.Errorf("etiqueta prohibida %q en EnLinea(%q) = %q", m[0], h, out)
			}
		}
	}
}

func TestDatosMD(t *testing.T) {
	motor := Nuevo(RenderizadorDeterminista{})
	if got := motor.MD("«Manguera <reforzada>» sale como «Manguera»."); got != "<p>«Manguera &lt;reforzada&gt;» sale como «Manguera».</p>\n" {
		t.Errorf("MD HTML escapado: %q", got)
	}
	if got := motor.MDLinea("a < b && c, `<b>` y <img src=x onerror=alert(1)>"); got != "a &lt; b &amp;&amp; c, <code>&lt;b&gt;</code> y &lt;img src=x onerror=alert(1)&gt;" {
		t.Errorf("MDLinea HTML: %q", got)
	}
	if got := motor.MDLinea("&lt;b&gt; &amp; &#39;"); got != "&amp;lt;b&amp;gt; &amp;amp; &amp;#39;" {
		t.Errorf("MDLinea entidades: %q", got)
	}
	if got := motor.MDLinea(`Va <a href="https://ejemplo.invalid/x">`); got != `Va &lt;a href=&quot;https://ejemplo.invalid/x&quot;&gt;` {
		t.Errorf("MDLinea URL dentro de etiqueta: %q", got)
	}
	if got := motor.MDLinea("![<b> &lt; `c` \\* &#39;](a.png)"); got != `<img src="a.png" alt="&lt;b&gt; &amp;lt; c * &amp;#39;">` {
		t.Errorf("MDLinea alt imagen: %q", got)
	}
	if got := motor.MDLinea("A \\ B, \\*x\\*, l'agua"); got != "A \\ B, *x*, l&#39;agua" {
		t.Errorf("MDLinea escapes: %q", got)
	}
	if got := motor.MDOpcion("[_a_ <b>](https://ejemplo.invalid/)"); got != "<em>a</em> &lt;b&gt;" {
		t.Errorf("MDOpcion sin enlaces: %q", got)
	}
	if got := motor.MDOpcion("https://ejemplo.invalid/ <https://ejemplo.invalid/> ana@ejemplo.invalid"); got != "https://ejemplo.invalid/ &lt;https://ejemplo.invalid/&gt; ana@ejemplo.invalid" {
		t.Errorf("MDOpcion sin autolinks: %q", got)
	}
}

func TestMediosExtraccionYRender(t *testing.T) {
	src := strings.Join([]string{
		"Un precio de $5 a $10 y \\$no\\$ y `$tampoco$`.",
		"",
		"Fórmula en línea: $a^2 + b^2 = c^2$ y aparte en línea $$x + y$$.",
		"",
		"$$",
		"\\frac{1}{2}",
		"$$",
		"",
		"```sh",
		"echo $HOME $$",
		"```",
		"",
		"```mermaid",
		"flowchart LR",
		"  accTitle: Flujo simple",
		"  A --> B",
		"```",
	}, "\n")

	ext := ExtraerMedios(src)
	if len(ext.Formulas) != 3 {
		t.Fatalf("esperaba 3 fórmulas, obtuve %d: %+v", len(ext.Formulas), ext.Formulas)
	}
	if ext.Formulas[0] != (FormulaExtraida{Tex: "a^2 + b^2 = c^2", Aparte: false}) {
		t.Errorf("formula[0] = %+v", ext.Formulas[0])
	}
	if ext.Formulas[1] != (FormulaExtraida{Tex: "x + y", Aparte: true}) {
		t.Errorf("formula[1] = %+v", ext.Formulas[1])
	}
	if strings.TrimSpace(ext.Formulas[2].Tex) != `\frac{1}{2}` || !ext.Formulas[2].Aparte {
		t.Errorf("formula[2] = %+v", ext.Formulas[2])
	}
	if len(ext.Diagramas) != 1 || !strings.Contains(ext.Diagramas[0].Fuente, "A --> B") {
		t.Fatalf("diagramas = %+v", ext.Diagramas)
	}

	motor := Nuevo(RenderizadorDeterminista{})
	out := motor.Render(src)
	if !strings.Contains(out, `<div class="gufa-formula"><span class="katex"`) {
		t.Errorf("falta bloque fórmula: %s", out)
	}
	if !strings.Contains(out, `<figure class="gufa-diagrama"`) || !strings.Contains(out, `aria-label="Flujo simple"`) {
		t.Errorf("falta diagrama con accesibilidad: %s", out)
	}
	if !strings.Contains(out, `<pre><code class="language-sh">echo $HOME $$`) {
		t.Errorf("bloque de código alterado: %s", out)
	}
	if !strings.Contains(out, "de $5 a $10") {
		t.Errorf("precio alterado: %s", out)
	}

	// Sin RenderizadorMedios (nil), mermaid cae a bloque de código.
	outNil := Render("```mermaid\nflowchart LR\n  A --> B\n```\n")
	if !strings.Contains(outNil, `<pre><code class="language-mermaid">`) {
		t.Errorf("fallback mermaid: %s", outNil)
	}
}

func TestHTMLYHTMLDesafioReescritura(t *testing.T) {
	t.Chdir("../..")
	dirClase := filepath.Join("tools", "ejemplo", "tramos", "contar", "clases", "03-figuras-y-formulas")
	motor := Nuevo(RenderizadorDeterminista{})

	mdClase := "Ver [guía](extra.md), [arriba](../01-contar-renglones/lectura.md), [externo](https://ejemplo.invalid/a.md) y ![Barras](img/renglones.svg)."
	outClase := motor.HTML(mdClase, OpcionesClase{
		DirClase:    dirClase,
		Archivo:     "lectura.md",
		Repo:        "pathsto/ejemplo",
		RutaMateria: "tramos/contar",
	})
	if !strings.Contains(outClase, `href="https://github.com/pathsto/ejemplo/blob/HEAD/tramos/contar/clases/03-figuras-y-formulas/extra.md"`) {
		t.Errorf("enlace vecino no reescrito: %s", outClase)
	}
	if !strings.Contains(outClase, `href="https://github.com/pathsto/ejemplo/blob/HEAD/tramos/contar/clases/01-contar-renglones/lectura.md"`) {
		t.Errorf("enlace ../.md no reescrito: %s", outClase)
	}
	if !strings.Contains(outClase, `href="https://ejemplo.invalid/a.md"`) {
		t.Errorf("enlace externo no debe reescribirse: %s", outClase)
	}
	if !regexp.MustCompile(`src="/medios/img/[0-9a-f]{16}\.svg" alt="Barras" width="320" height="160" data-ampliar="275" loading="lazy" decoding="async"`).MatchString(outClase) {
		t.Errorf("imagen SVG no reescrita con huella y medidas: %s", outClase)
	}

	mdDes := "Mirar [la rúbrica](rubrica.en.md) y [la original](rubrica.md) y [otra](otra.md)."
	outDes := motor.HTMLDesafio(mdDes, OpcionesDesafio{
		Idioma:  "en",
		Rubrica: "rubrica.md",
	})
	if strings.Count(outDes, `href="#rubrica"`) != 2 || !strings.Contains(outDes, `href="otra.md"`) {
		t.Errorf("reescritura de rúbrica incorrecta: %s", outDes)
	}
}

func TestMedidasImagen(t *testing.T) {
	// PNG mínimo
	png := make([]byte, 33)
	copy(png, []byte{0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a})
	binary.BigEndian.PutUint32(png[8:12], 13)
	copy(png[12:16], "IHDR")
	binary.BigEndian.PutUint32(png[16:20], 640)
	binary.BigEndian.PutUint32(png[20:24], 360)
	if m, ok := MedidasImagen(png, ".png"); !ok || m != (Medidas{640, 360}) {
		t.Fatalf("PNG: %+v %v", m, ok)
	}
	// WebP VP8L
	vp8l := make([]byte, 30)
	copy(vp8l[0:4], "RIFF")
	copy(vp8l[8:12], "WEBP")
	copy(vp8l[12:16], "VP8L")
	binary.LittleEndian.PutUint32(vp8l[21:25], (300-1)|((200-1)<<14))
	if m, ok := MedidasImagen(vp8l, ".webp"); !ok || m != (Medidas{300, 200}) {
		t.Fatalf("VP8L: %+v %v", m, ok)
	}
	// JPEG SOF0
	jpg := []byte{0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0xe0, 0x02, 0x80, 0x03, 0, 0, 0, 0, 0, 0}
	if m, ok := MedidasImagen(jpg, ".jpg"); !ok || m != (Medidas{640, 480}) {
		t.Fatalf("JPEG: %+v %v", m, ok)
	}
	// SVG viewBox
	if m, ok := MedidasImagen([]byte(`<svg width="100%" viewBox="0 0 300.5 150">`), ".svg"); !ok || m != (Medidas{301, 150}) {
		t.Fatalf("SVG: %+v %v", m, ok)
	}
}

func TestConImagenesRechazaSymlinkEscape(t *testing.T) {
	raiz := t.TempDir()
	fuera := t.TempDir()
	svg := `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><rect width="100" height="50"/></svg>`

	if err := os.MkdirAll(filepath.Join(raiz, "img"), 0755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(raiz, "img", "local.svg"), []byte(svg), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(fuera, "secreto.svg"), []byte(svg), 0600); err != nil {
		t.Fatal(err)
	}
	// Symlink directo al archivo fuera de la raíz y symlink en directorio intermedio.
	if err := os.Symlink(filepath.Join(fuera, "secreto.svg"), filepath.Join(raiz, "img", "escape.svg")); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(fuera, filepath.Join(raiz, "enlace-dir")); err != nil {
		t.Fatal(err)
	}

	in := `<p><img src="img/local.svg" alt="ok"><img src="img/escape.svg" alt="escape"><img src="enlace-dir/secreto.svg" alt="dir"></p>`
	out := ConImagenes(in, raiz, "lectura.md")

	if !strings.Contains(out, `src="/medios/img/`) {
		t.Fatalf("la imagen válida dentro de raíz debería reescribirse: %s", out)
	}
	if !strings.Contains(out, `<img src="img/escape.svg" alt="escape">`) {
		t.Fatalf("el symlink directo fuera de raíz debió rechazarse: %s", out)
	}
	if !strings.Contains(out, `<img src="enlace-dir/secreto.svg" alt="dir">`) {
		t.Fatalf("el symlink en carpeta intermedia fuera de raíz debió rechazarse: %s", out)
	}
}

func TestIndexarEnvolverTablasYConAmpliar(t *testing.T) {
	in := `<h1>Decidir (7 min)</h1><h2>1. Del objeto a lo que vale</h2><p>x</p><h3>Qué <em>pasa</em> acá</h3><h2>1. Del objeto a lo que vale</h2><h2 id="propio">Hola</h2>`
	gotHTML, gotSec := Indexar(in, "lectura")
	wantSec := []Seccion{
		{ID: "lectura-1-del-objeto-a-lo-que-vale", Texto: "1. Del objeto a lo que vale", Nivel: 2},
		{ID: "lectura-que-pasa-aca", Texto: "Qué pasa acá", Nivel: 3},
		{ID: "lectura-1-del-objeto-a-lo-que-vale-2", Texto: "1. Del objeto a lo que vale", Nivel: 2},
	}
	if !reflect.DeepEqual(gotSec, wantSec) {
		t.Fatalf("secciones=%+v, want=%+v", gotSec, wantSec)
	}
	if !strings.Contains(gotHTML, "<h1>Decidir</h1>") || !strings.Contains(gotHTML, `<h3 id="lectura-que-pasa-aca">Qué <em>pasa</em> acá</h3>`) || !strings.Contains(gotHTML, `<h2 id="propio">Hola</h2>`) {
		t.Fatalf("HTML indexado: %s", gotHTML)
	}

	tablas := EnvolverTablas(`<p>a</p><table><thead><tr><th>Propiedad</th><th>Caso &quot;ficticio&quot;</th></tr></thead><tbody><tr><td>x</td><td>y</td></tr></tbody></table><table><tr><td>z</td></tr></table>`, "Tabla")
	if strings.Count(tablas, `<div class="gufa-tabla" role="region" tabindex="0"`) != 2 {
		t.Fatalf("envolverTablas: %s", tablas)
	}
	if !strings.Contains(tablas, `aria-label="Tabla: Propiedad, Caso &quot;ficticio&quot;"><table>`) || !strings.Contains(tablas, `aria-label="Tabla"><table><tr><td>z</td></tr></table></div>`) {
		t.Fatalf("aria-label tablas: %s", tablas)
	}

	ampliar := TextosAmpliar{Nombre: "Diagrama", Ampliar: "Ver diagrama completo", Cerrar: "Cerrar"}
	img := `<img src="/medios/img/a.svg" alt="Dos cajas" width="1200" height="700" data-ampliar="800" loading="lazy">`
	amp := ConAmpliar(`<p>`+img+`</p><ul><li>Así: `+img+`</li></ul><p><a href="/z">`+img+`</a></p>`, ampliar, "")
	if strings.Count(amp, `class="gufa-ampliar"`) != 2 || strings.Contains(amp, "data-ampliar") {
		t.Fatalf("conAmpliar imágenes: %s", amp)
	}
	if !strings.Contains(amp, `<div class="gufa-ampliar" data-desde="800">`) || !strings.Contains(amp, `<span class="gufa-ampliar" data-desde="800">`) {
		t.Fatalf("conAmpliar bloque vs inline: %s", amp)
	}

	// Diagrama ancho emitido por RenderizadorDeterminista (style="width:640px;...") y por beautiful-mermaid (style="--bg:x;width:640px;...").
	diagDet, err := (RenderizadorDeterminista{}).Diagrama("flowchart LR\n  accTitle: Red\n  A --> B")
	if err != nil {
		t.Fatal(err)
	}
	ampDet := ConAmpliar(diagDet, ampliar, "")
	if !strings.Contains(ampDet, `<div class="gufa-ampliar" data-desde="640"`) || !strings.Contains(ampDet, `>Ver diagrama completo</a>`) || !strings.Contains(ampDet, `class="gufa-ampliar-cerrar"`) {
		t.Fatalf("conAmpliar no generó enlace Ampliar en diagrama determinista: %s", ampDet)
	}
	diagReal := `<figure class="gufa-diagrama" tabindex="0" style="overflow-x:auto"><svg id="d1" role="img" style="--bg:x;width:720px;max-width:none;height:auto"></svg></figure>`
	ampReal := ConAmpliar(diagReal, ampliar, "en")
	if !strings.Contains(ampReal, `<div class="gufa-ampliar" data-desde="720" lang="en" id="d1-ampliar">`) || !strings.Contains(ampReal, `href="#d1"`) {
		t.Fatalf("conAmpliar no generó enlace Ampliar en diagrama con prefijo CSS: %s", ampReal)
	}
}

func TestWikipediaCacheYPalabrasClave(t *testing.T) {
	t.Chdir("../..")
	art, ok := ArticuloDeURL("https://es.wikipedia.org/wiki/Nueva_l%C3%ADnea#Historia")
	if !ok || art != (ArticuloWikipedia{Idioma: "es", Titulo: "Nueva_línea", Clave: "es:Nueva_línea"}) {
		t.Fatalf("ArticuloDeURL: %+v %v", art, ok)
	}
	if _, ok := ArticuloDeURL("https://es.wikipedia.org/wiki/Especial:Buscar"); ok {
		t.Fatal("no debería aceptar Especial:")
	}

	cacheReal, err := LeerCacheWikipedia("")
	if err != nil {
		t.Fatal(err)
	}
	if cacheReal["es:Nueva_línea"].Extracto == "" || cacheReal["en:Newline"].Extracto == "" {
		t.Fatalf("faltan entradas esperadas en site/wikipedia.json")
	}

	// Leer desde WIKIPEDIA_CACHE
	tmp := filepath.Join(t.TempDir(), "wiki.json")
	if err := os.WriteFile(tmp, []byte(`{"es:Bit":{"titulo":"Bit","extracto":"Dígito binario.","url":"https://es.wikipedia.org/wiki/Bit","idioma":"es"}}`), 0600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("WIKIPEDIA_CACHE", tmp)
	cacheEnv, err := LeerCacheWikipedia("")
	if err != nil || cacheEnv["es:Bit"].Titulo != "Bit" {
		t.Fatalf("WIKIPEDIA_CACHE: %+v %v", cacheEnv, err)
	}

	// PalabrasClave preserva enlaces no Wikipedia, links pelados, código y encabezados.
	txt := TextosWikipedia{Cerrar: "Cerrar", Fuente: "Resumen de {articulo} ({licencia}).", Leer: "Leer más"}
	in := `<h2>Título</h2><p>Un <a href="https://es.wikipedia.org/wiki/Bit">bit</a>, <a href="https://es.wikipedia.org/wiki/Bit">https://es.wikipedia.org/wiki/Bit</a>, <a href="https://ejemplo.invalid">otro</a> y <code>&lt;a href="https://es.wikipedia.org/wiki/Bit"&gt;no&lt;/a&gt;</code>.</p>`
	out := PalabrasClave(in, cacheEnv, txt, "es")
	if strings.Count(out, `class="gufa-wiki"`) != 1 {
		t.Fatalf("esperaba 1 botón gufa-wiki: %s", out)
	}
	if !strings.Contains(out, `<h2>Título</h2>`) || !strings.Contains(out, `<a href="https://ejemplo.invalid">otro</a>`) || !strings.Contains(out, `<code>&lt;a href="https://es.wikipedia.org/wiki/Bit"&gt;no&lt;/a&gt;</code>`) {
		t.Fatalf("se alteró contenido que debía quedar intacto: %s", out)
	}

	// Endurecimiento: rechazar URLs de caché con esquemas peligrosos o vacíos.
	cacheMal := map[string]EntradaWikipedia{
		"es:Bit":  {Titulo: "Bit", Extracto: "Dígito binario.", URL: "javascript:alert(1)", Idioma: "es"},
		"es:Byte": {Titulo: "Byte", Extracto: "Ocho bits.", URL: "data:text/html,<script>x</script>", Idioma: "es"},
		"es:Red":  {Titulo: "Red", Extracto: "Conjunto.", URL: "", Idioma: "es"},
		"es:HTTP": {Titulo: "HTTP", Extracto: "Protocolo.", URL: "http://es.wikipedia.org/wiki/HTTP", Idioma: "es"},
	}
	inMal := `<p><a href="https://es.wikipedia.org/wiki/Bit">bit</a> <a href="https://es.wikipedia.org/wiki/Byte">byte</a> <a href="https://es.wikipedia.org/wiki/Red">red</a> <a href="https://es.wikipedia.org/wiki/HTTP">http</a></p>`
	outMal := PalabrasClave(inMal, cacheMal, txt, "es")
	if strings.Contains(outMal, "javascript:") || strings.Contains(outMal, "data:text/html") {
		t.Fatalf("se inyectó una URL peligrosa desde la caché: %s", outMal)
	}
	if strings.Count(outMal, `class="gufa-wiki"`) != 1 || !strings.Contains(outMal, `href="http://es.wikipedia.org/wiki/HTTP"`) {
		t.Fatalf("solo debía inyectarse la entrada con URL http(s): %s", outMal)
	}
}

func TestDireccionesSueltas(t *testing.T) {
	b := HTML("«https://example.org» y http://127.0.0.1:80, `http://127.0.0.1`", OpcionesClase{})
	if strings.Count(b, "<a ") != 2 || !strings.Contains(b, `href="http://127.0.0.1:80"`) {
		t.Fatal(b)
	}
}
