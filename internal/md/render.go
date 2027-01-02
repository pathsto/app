package md

import (
	"bytes"
	"path"
	"regexp"
	"strings"

	"github.com/yuin/goldmark"
	"github.com/yuin/goldmark/ast"
	"github.com/yuin/goldmark/extension"
	"github.com/yuin/goldmark/parser"
	"github.com/yuin/goldmark/renderer"
	"github.com/yuin/goldmark/renderer/html"
	"github.com/yuin/goldmark/text"
	"github.com/yuin/goldmark/util"
)

// OpcionesClase configura la reescritura de enlaces .md vecinos e imágenes de una clase (html() de contenido.ts).
type OpcionesClase struct {
	DirClase    string
	Archivo     string
	Repo        string
	RutaMateria string
}

// OpcionesDesafio configura la reescritura de enlaces de rúbrica e imágenes de un desafío (htmlDesafio() de contenido.ts).
type OpcionesDesafio struct {
	DirDesafio string
	Archivo    string
	Idioma     string
	Rubrica    string
}

// Motor agrupa los pipelines Markdown configurados con un RenderizadorMedios.
type Motor struct {
	medios    RenderizadorMedios
	completo  goldmark.Markdown
	sinHTML   goldmark.Markdown
	linea     goldmark.Markdown
	sinEnlace goldmark.Markdown
}

var motorPorDefecto = Nuevo(nil)

// Nuevo crea un motor de render Markdown conectado a medios (puede ser nil).
func Nuevo(medios RenderizadorMedios) *Motor {
	completo := goldmark.New(
		goldmark.WithExtensions(extension.Linkify, extension.Strikethrough, extension.TaskList,
			extension.NewTable(extension.WithTableCellAlignMethod(extension.TableCellAlignAttribute)), ExtensionMedios(medios)),
		goldmark.WithRendererOptions(html.WithUnsafe()),
	)
	return &Motor{
		medios:    medios,
		completo:  completo,
		sinHTML:   nuevoSinHTML(medios, false, false),
		linea:     nuevoSinHTML(medios, true, false),
		sinEnlace: nuevoSinHTML(medios, true, true),
	}
}

func normalizarSaltos(s string) string {
	return strings.ReplaceAll(strings.ReplaceAll(s, "\r\n", "\n"), "\r", "\n")
}

// Render convierte un Markdown completo (GFM + HTML + medios) a HTML.
func (m *Motor) Render(src string) string {
	return m.renderConTransform(src, nil)
}

func (m *Motor) renderConTransform(src string, transformar func(*ast.Document)) string {
	data := []byte(normalizarSaltos(src))
	doc := m.completo.Parser().Parse(text.NewReader(data))
	if transformar != nil {
		transformar(doc.(*ast.Document))
	}
	var buf bytes.Buffer
	_ = m.completo.Renderer().Render(&buf, data, doc)
	return buf.String()
}

var reEsquemaORaiz = regexp.MustCompile(`(?i)^(?:[a-z][a-z0-9+.-]*:|/)`)

// UnirRuta une una ruta relativa a una carpeta resolviendo ./ y ../ (paridad con evaluacion.ts:unirRuta).
func UnirRuta(carpeta, relativa string) string {
	var partes []string
	for _, p := range strings.Split(carpeta, "/") {
		if p != "" {
			partes = append(partes, p)
		}
	}
	sinAncla := relativa
	if i := strings.IndexByte(sinAncla, '#'); i >= 0 {
		sinAncla = sinAncla[:i]
	}
	for _, p := range strings.Split(sinAncla, "/") {
		switch p {
		case "", ".":
		case "..":
			if len(partes) > 0 {
				partes = partes[:len(partes)-1]
			}
		default:
			partes = append(partes, p)
		}
	}
	return strings.Join(partes, "/")
}

// RutaTraduccion devuelve el nombre del archivo traducido (lectura.md, "en" -> lectura.en.md).
func RutaTraduccion(archivo, idioma string) string {
	if idioma == "" {
		return archivo
	}
	ext := path.Ext(archivo)
	if ext == "" {
		return archivo + "." + idioma
	}
	return strings.TrimSuffix(archivo, ext) + "." + idioma + ext
}

// HTML renderiza un Markdown de clase, reescribiendo enlaces .md vecinos al repo de GitHub
// e imágenes locales a /medios/img/... (paridad con contenido.ts:html).
func (m *Motor) HTML(src string, opts OpcionesClase) string {
	baseClase := path.Base(strings.ReplaceAll(opts.DirClase, "\\", "/"))
	carpeta := strings.TrimSuffix(opts.RutaMateria, "/") + "/clases/" + baseClase
	cuerpo := m.renderConTransform(src, func(doc *ast.Document) {
		if strings.Contains(src, "://") {
			enlacesSueltos(doc, []byte(normalizarSaltos(src)))
		}
		if opts.Repo == "" {
			return
		}
		_ = ast.Walk(doc, func(n ast.Node, entering bool) (ast.WalkStatus, error) {
			if !entering {
				return ast.WalkContinue, nil
			}
			link, ok := n.(*ast.Link)
			if !ok {
				return ast.WalkContinue, nil
			}
			href := string(link.Destination)
			if reEsquemaORaiz.MatchString(href) || !strings.HasSuffix(href, ".md") {
				return ast.WalkContinue, nil
			}
			link.Destination = []byte("https://github.com/" + opts.Repo + "/blob/HEAD/" + UnirRuta(carpeta, href))
			return ast.WalkContinue, nil
		})
	})
	if opts.DirClase != "" {
		return ConImagenes(cuerpo, opts.DirClase, opts.Archivo)
	}
	return cuerpo
}

// HTMLDesafio renderiza un Markdown de desafío, reescribiendo enlaces a la rúbrica hacia #rubrica
// e imágenes locales a /medios/img/... (paridad con contenido.ts:htmlDesafio).
func (m *Motor) HTMLDesafio(src string, opts OpcionesDesafio) string {
	rubricaTrad := ""
	if opts.Rubrica != "" && opts.Idioma != "" {
		rubricaTrad = RutaTraduccion(opts.Rubrica, opts.Idioma)
	}
	cuerpo := m.renderConTransform(src, func(doc *ast.Document) {
		if opts.Rubrica == "" {
			return
		}
		_ = ast.Walk(doc, func(n ast.Node, entering bool) (ast.WalkStatus, error) {
			if !entering {
				return ast.WalkContinue, nil
			}
			link, ok := n.(*ast.Link)
			if !ok {
				return ast.WalkContinue, nil
			}
			href := string(link.Destination)
			if href == opts.Rubrica || (rubricaTrad != "" && href == rubricaTrad) {
				link.Destination = []byte("#rubrica")
			}
			return ast.WalkContinue, nil
		})
	})
	if opts.DirDesafio != "" {
		return ConImagenes(cuerpo, opts.DirDesafio, opts.Archivo)
	}
	return cuerpo
}

// MD renderiza Markdown de datos JSON (sin HTML crudo; paridad con datos-md.ts:md).
func (m *Motor) MD(src string) string {
	data := []byte(normalizarSaltos(src))
	var buf bytes.Buffer
	_ = m.sinHTML.Convert(data, &buf)
	return buf.String()
}

// MDLinea renderiza Markdown en línea de datos JSON sin envolver en <p> (paridad con datos-md.ts:mdLinea).
func (m *Motor) MDLinea(src string) string {
	return renderizarInlineUnico(m.linea, src)
}

// MDOpcion renderiza una opción de cápsula: como MDLinea pero sin enlaces (paridad con datos-md.ts:mdOpcion).
func (m *Motor) MDOpcion(src string) string {
	return renderizarInlineUnico(m.sinEnlace, src)
}

// EnLinea renderiza texto en línea estricto sin HTML ni enlaces (paridad con en-linea.ts:enLinea).
func (m *Motor) EnLinea(src string) string {
	return renderEnLinea(src, m.medios)
}

// Funciones de conveniencia sobre el motor por defecto (sin RenderizadorMedios).
func Render(src string) string                         { return motorPorDefecto.Render(src) }
func HTML(src string, opts OpcionesClase) string       { return motorPorDefecto.HTML(src, opts) }
func HTMLDesafio(src string, o OpcionesDesafio) string { return motorPorDefecto.HTMLDesafio(src, o) }
func MD(src string) string                             { return motorPorDefecto.MD(src) }
func MDLinea(src string) string                        { return motorPorDefecto.MDLinea(src) }
func MDOpcion(src string) string                       { return motorPorDefecto.MDOpcion(src) }
func EnLinea(src string) string                        { return motorPorDefecto.EnLinea(src) }

// --- Modo sinHtml (datos-md.ts: md, mdLinea, mdOpcion) ---

var KindTagLiteral = ast.NewNodeKind("TagLiteral")

type nodoTagLiteral struct {
	ast.BaseInline
	Raw string
}

func (n *nodoTagLiteral) Kind() ast.NodeKind { return KindTagLiteral }
func (n *nodoTagLiteral) Dump(source []byte, level int) {
	ast.DumpHelper(n, source, level, map[string]string{"Raw": n.Raw}, nil)
}

// reInlineTag replica la regla inline.tag de marked (etiquetas, comentarios, PI, CDATA).
var reInlineTag = regexp.MustCompile(
	`^(?:<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<![A-Z][^>]*>|</[A-Za-z][A-Za-z0-9-]*\s*>|<[A-Za-z][A-Za-z0-9-]*(?:\s+[A-Za-z_:][A-Za-z0-9_.:-]*(?:\s*=\s*(?:[^\s"'=<>` + "`" + `]+|'[^']*'|"[^"]*"))?)*\s*/?>)`,
)

type tagLiteralParser struct{}

func (tagLiteralParser) Trigger() []byte { return []byte{'<'} }

func (tagLiteralParser) Parse(parent ast.Node, block text.Reader, pc parser.Context) ast.Node {
	line, seg := block.PeekLine()
	if m := reInlineTag.FindString(string(line)); m != "" {
		block.Advance(len(m))
		return &nodoTagLiteral{Raw: m}
	}
	// Comentarios HTML multilínea <!-- ... -->
	if bytes.HasPrefix(line, []byte("<!--")) {
		rem := string(block.Source()[seg.Start:])
		if m := reInlineTag.FindString(rem); m != "" {
			block.Advance(len(m))
			return &nodoTagLiteral{Raw: m}
		}
	}
	return nil
}

// parrafoUnicoParser agrupa todo el texto en un único ast.Paragraph sin interpretar bloques
// (para mdLinea / mdOpcion).
type parrafoUnicoParser struct{}

func (parrafoUnicoParser) Trigger() []byte { return nil }

func (parrafoUnicoParser) Open(parent ast.Node, reader text.Reader, pc parser.Context) (ast.Node, parser.State) {
	line, seg := reader.PeekLine()
	if len(line) == 0 {
		return nil, parser.NoChildren
	}
	p := ast.NewParagraph()
	p.Lines().Append(seg)
	avanzarLineaSinSalto(reader, line)
	return p, parser.NoChildren
}

func (parrafoUnicoParser) Continue(node ast.Node, reader text.Reader, pc parser.Context) parser.State {
	line, seg := reader.PeekLine()
	if len(line) == 0 {
		return parser.Close
	}
	node.Lines().Append(seg)
	avanzarLineaSinSalto(reader, line)
	return parser.Continue | parser.NoChildren
}

func (parrafoUnicoParser) Close(node ast.Node, reader text.Reader, pc parser.Context) {}
func (parrafoUnicoParser) CanInterruptParagraph() bool                                { return false }
func (parrafoUnicoParser) CanAcceptIndentedLine() bool                                { return true }

type sinHTMLRenderer struct {
	sinEnlaces bool
	medios     RenderizadorMedios
}

func (r sinHTMLRenderer) RegisterFuncs(reg renderer.NodeRendererFuncRegisterer) {
	reg.Register(KindTagLiteral, r.renderTagLiteral)
	reg.Register(ast.KindText, r.renderText)
	reg.Register(ast.KindCodeSpan, r.renderCodeSpan)
	reg.Register(ast.KindCodeBlock, r.renderCodeBlock)
	reg.Register(ast.KindFencedCodeBlock, r.renderFencedCodeBlock)
	reg.Register(ast.KindImage, r.renderImage)
	if r.sinEnlaces {
		reg.Register(ast.KindLink, r.renderLinkComoTexto)
		reg.Register(ast.KindAutoLink, r.renderAutoLinkComoTexto)
	}
}

func (r sinHTMLRenderer) renderTagLiteral(w util.BufWriter, source []byte, node ast.Node, entering bool) (ast.WalkStatus, error) {
	if !entering {
		return ast.WalkContinue, nil
	}
	_, _ = w.WriteString(escaparHTMLTodo(node.(*nodoTagLiteral).Raw))
	return ast.WalkContinue, nil
}

func (r sinHTMLRenderer) renderText(w util.BufWriter, source []byte, node ast.Node, entering bool) (ast.WalkStatus, error) {
	if !entering {
		return ast.WalkContinue, nil
	}
	n := node.(*ast.Text)
	raw := string(n.Segment.Value(source))
	if !n.IsRaw() {
		raw = desescaparBarrasASCII(raw)
	}
	_, _ = w.WriteString(escaparHTMLTodo(raw))
	if n.HardLineBreak() {
		_, _ = w.WriteString("<br>\n")
	} else if n.SoftLineBreak() {
		_, _ = w.WriteString("\n")
	}
	return ast.WalkContinue, nil
}

func (r sinHTMLRenderer) renderCodeSpan(w util.BufWriter, source []byte, node ast.Node, entering bool) (ast.WalkStatus, error) {
	if !entering {
		return ast.WalkContinue, nil
	}
	_, _ = w.WriteString("<code>")
	for c := node.FirstChild(); c != nil; c = c.NextSibling() {
		seg := c.(*ast.Text).Segment
		val := string(seg.Value(source))
		if strings.HasSuffix(val, "\n") {
			val = val[:len(val)-1] + " "
		}
		_, _ = w.WriteString(escaparHTMLTodo(val))
	}
	_, _ = w.WriteString("</code>")
	return ast.WalkSkipChildren, nil
}

func (r sinHTMLRenderer) renderCodeBlock(w util.BufWriter, source []byte, node ast.Node, entering bool) (ast.WalkStatus, error) {
	if !entering {
		return ast.WalkContinue, nil
	}
	_, _ = w.WriteString("<pre><code>")
	lines := node.Lines()
	for i := 0; i < lines.Len(); i++ {
		seg := lines.At(i)
		_, _ = w.WriteString(escaparHTMLTodo(string(seg.Value(source))))
	}
	_, _ = w.WriteString("</code></pre>\n")
	return ast.WalkSkipChildren, nil
}

func (r sinHTMLRenderer) renderFencedCodeBlock(w util.BufWriter, source []byte, node ast.Node, entering bool) (ast.WalkStatus, error) {
	if !entering {
		return ast.WalkContinue, nil
	}
	n := node.(*ast.FencedCodeBlock)
	_, _ = w.WriteString("<pre><code")
	if lang := n.Language(source); len(lang) > 0 {
		_, _ = w.WriteString(` class="language-`)
		_, _ = w.WriteString(escaparHTMLTodo(string(lang)))
		_ = w.WriteByte('"')
	}
	_ = w.WriteByte('>')
	lines := n.Lines()
	for i := 0; i < lines.Len(); i++ {
		seg := lines.At(i)
		_, _ = w.WriteString(escaparHTMLTodo(string(seg.Value(source))))
	}
	_, _ = w.WriteString("</code></pre>\n")
	return ast.WalkSkipChildren, nil
}

func (r sinHTMLRenderer) renderImage(w util.BufWriter, source []byte, node ast.Node, entering bool) (ast.WalkStatus, error) {
	if !entering {
		return ast.WalkContinue, nil
	}
	n := node.(*ast.Image)
	_, _ = w.WriteString(`<img src="`)
	_, _ = w.WriteString(escaparHTMLTodo(string(n.Destination)))
	_, _ = w.WriteString(`" alt="`)
	_, _ = w.WriteString(escaparHTMLTodo(textoPlanoNodo(n, source)))
	_ = w.WriteByte('"')
	if len(n.Title) > 0 {
		_, _ = w.WriteString(` title="`)
		_, _ = w.WriteString(escaparHTMLTodo(string(n.Title)))
		_ = w.WriteByte('"')
	}
	_ = w.WriteByte('>')
	return ast.WalkSkipChildren, nil
}

func (r sinHTMLRenderer) renderLinkComoTexto(w util.BufWriter, source []byte, node ast.Node, entering bool) (ast.WalkStatus, error) {
	return ast.WalkContinue, nil
}

func (r sinHTMLRenderer) renderAutoLinkComoTexto(w util.BufWriter, source []byte, node ast.Node, entering bool) (ast.WalkStatus, error) {
	if !entering {
		return ast.WalkContinue, nil
	}
	n := node.(*ast.AutoLink)
	_, _ = w.WriteString(escaparHTMLTodo(string(n.Label(source))))
	return ast.WalkSkipChildren, nil
}

func textoPlanoNodo(node ast.Node, source []byte) string {
	var b strings.Builder
	_ = ast.Walk(node, func(n ast.Node, entering bool) (ast.WalkStatus, error) {
		if !entering || n == node {
			return ast.WalkContinue, nil
		}
		switch x := n.(type) {
		case *nodoTagLiteral:
			b.WriteString(x.Raw)
		case *NodoFormula:
			b.WriteString(x.Raw)
		case *ast.Text:
			raw := string(x.Segment.Value(source))
			if !x.IsRaw() {
				raw = desescaparBarrasASCII(raw)
			}
			b.WriteString(raw)
		case *ast.String:
			b.Write(x.Value)
		}
		return ast.WalkContinue, nil
	})
	return b.String()
}

func nuevoSinHTML(medios RenderizadorMedios, soloLinea, sinEnlaces bool) goldmark.Markdown {
	var bloques []util.PrioritizedValue
	if soloLinea {
		bloques = []util.PrioritizedValue{util.Prioritized(parrafoUnicoParser{}, 1000)}
	} else {
		for _, bp := range parser.DefaultBlockParsers() {
			if bp.Priority == 900 { // Omitir HTMLBlockParser
				continue
			}
			bloques = append(bloques, bp)
		}
	}

	var inlines []util.PrioritizedValue
	for _, ip := range parser.DefaultInlineParsers() {
		if ip.Priority == 400 { // Omitir RawHTMLParser
			continue
		}
		if sinEnlaces && ip.Priority == 300 { // Omitir AutoLinkParser en mdOpcion
			continue
		}
		inlines = append(inlines, ip)
	}
	inlines = append(inlines, util.Prioritized(tagLiteralParser{}, 350))

	exts := []goldmark.Extender{
		extension.Strikethrough,
		ExtensionMedios(medios),
	}
	if !soloLinea {
		exts = append(exts, extension.Table, extension.TaskList)
	}
	if !sinEnlaces {
		exts = append(exts, extension.Linkify)
	}

	optsParser := []parser.Option{
		parser.WithBlockParsers(bloques...),
		parser.WithInlineParsers(inlines...),
	}
	if !soloLinea {
		optsParser = append(optsParser, parser.WithParagraphTransformers(parser.DefaultParagraphTransformers()...))
	}
	p := parser.NewParser(optsParser...)
	r := renderer.NewRenderer(
		renderer.WithNodeRenderers(
			util.Prioritized(html.NewRenderer(), 1000),
			util.Prioritized(sinHTMLRenderer{sinEnlaces: sinEnlaces, medios: medios}, 100),
		),
	)
	m := goldmark.New(
		goldmark.WithParser(p),
		goldmark.WithRenderer(r),
		goldmark.WithExtensions(exts...),
	)
	return m
}

func renderizarInlineUnico(m goldmark.Markdown, src string) string {
	norm := normalizarSaltos(src)
	if len(norm) == 0 {
		return ""
	}
	// Goldmark omite espacios/tabs sueltos tras el último salto de línea en un párrafo;
	// en modo inline puro (mdLinea/mdOpcion) se preservan literales como en marked.parseInline.
	cola := ""
	if idx := strings.LastIndexByte(norm, '\n'); idx >= 0 {
		despues := norm[idx+1:]
		if len(despues) > 0 && strings.Trim(despues, " \t") == "" {
			cola = despues
			norm = norm[:idx+1]
		}
	}
	data := []byte(norm)
	doc := m.Parser().Parse(text.NewReader(data))
	var buf bytes.Buffer
	first := doc.FirstChild()
	if first == nil {
		return cola
	}
	// Si es un párrafo, renderizar solo sus hijos (sin <p>...</p>).
	if first.Kind() == ast.KindParagraph && first.NextSibling() == nil {
		for c := first.FirstChild(); c != nil; c = c.NextSibling() {
			_ = m.Renderer().Render(&buf, data, c)
		}
		buf.WriteString(cola)
		return buf.String()
	}
	_ = m.Renderer().Render(&buf, data, doc)
	buf.WriteString(cola)
	return buf.String()
}

// --- Helpers de escape ---

func esPuntuacionASCII(c byte) bool {
	return (c >= '!' && c <= '/') || (c >= ':' && c <= '@') || (c >= '[' && c <= '`') || (c >= '{' && c <= '~')
}

func desescaparBarrasASCII(s string) string {
	if !strings.ContainsRune(s, '\\') {
		return s
	}
	var b strings.Builder
	b.Grow(len(s))
	for i := 0; i < len(s); i++ {
		if s[i] == '\\' && i+1 < len(s) && esPuntuacionASCII(s[i+1]) {
			b.WriteByte(s[i+1])
			i++
			continue
		}
		b.WriteByte(s[i])
	}
	return b.String()
}

func escaparHTML(s string) string {
	return escaparHTMLTexto(s)
}

func escaparHTMLTexto(s string) string {
	var b strings.Builder
	b.Grow(len(s))
	for i := 0; i < len(s); i++ {
		switch s[i] {
		case '&':
			b.WriteString("&amp;")
		case '<':
			b.WriteString("&lt;")
		case '>':
			b.WriteString("&gt;")
		default:
			b.WriteByte(s[i])
		}
	}
	return b.String()
}

func escaparHTMLComillas(s string) string {
	var b strings.Builder
	b.Grow(len(s))
	for i := 0; i < len(s); i++ {
		switch s[i] {
		case '&':
			b.WriteString("&amp;")
		case '<':
			b.WriteString("&lt;")
		case '>':
			b.WriteString("&gt;")
		case '"':
			b.WriteString("&quot;")
		default:
			b.WriteByte(s[i])
		}
	}
	return b.String()
}

func escaparHTMLTodo(s string) string {
	var b strings.Builder
	b.Grow(len(s))
	for i := 0; i < len(s); i++ {
		switch s[i] {
		case '&':
			b.WriteString("&amp;")
		case '<':
			b.WriteString("&lt;")
		case '>':
			b.WriteString("&gt;")
		case '"':
			b.WriteString("&quot;")
		case '\'':
			b.WriteString("&#39;")
		default:
			b.WriteByte(s[i])
		}
	}
	return b.String()
}

func escaparAtributo(s string) string {
	var b strings.Builder
	b.Grow(len(s))
	for i := 0; i < len(s); i++ {
		switch s[i] {
		case '&':
			b.WriteString("&amp;")
		case '"':
			b.WriteString("&quot;")
		case '<':
			b.WriteString("&lt;")
		default:
			b.WriteByte(s[i])
		}
	}
	return b.String()
}

var replDesescapar = strings.NewReplacer(
	"&quot;", `"`,
	"&#39;", "'",
	"&lt;", "<",
	"&gt;", ">",
	"&amp;", "&",
)

func desescaparHTML(s string) string {
	return replDesescapar.Replace(s)
}

// Linkify no detecta una dirección entre comillas ni un host numérico.
// Completar sólo nodos de texto: nunca código, imágenes ni enlaces existentes.
var direccionSuelta = regexp.MustCompile(`(?:^|[\s«“'"])(https?://[^\s<>"']+)`)

func enlacesSueltos(doc *ast.Document, fuente []byte) {
	var textos []*ast.Text
	_ = ast.Walk(doc, func(n ast.Node, entrando bool) (ast.WalkStatus, error) {
		if entrando {
			switch x := n.(type) {
			case *ast.CodeSpan, *ast.Link, *ast.Image, *ast.AutoLink:
				return ast.WalkSkipChildren, nil
			case *ast.Text:
				if bytes.Contains(x.Segment.Value(fuente), []byte("://")) {
					textos = append(textos, x)
				}
			}
		}
		return ast.WalkContinue, nil
	})
	for _, n := range textos {
		s := n.Segment
		padre := n.Parent()
		for _, m := range direccionSuelta.FindAllSubmatchIndex(s.Value(fuente), -1) {
			inicio := s.Start + m[2]
			url := bytes.TrimRight(fuente[inicio:s.Start+m[3]], ".,;:!?)")
			if inicio > n.Segment.Start {
				padre.InsertBefore(padre, n, ast.NewTextSegment(text.NewSegment(n.Segment.Start, inicio)))
			}
			n.Segment.Start = inicio + len(url)
			enlace := ast.NewAutoLink(ast.AutoLinkURL, ast.NewTextSegment(text.NewSegment(inicio, n.Segment.Start)))
			padre.InsertBefore(padre, n, enlace)
		}
	}
}
