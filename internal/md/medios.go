// Package md implementa el motor de render Markdown (goldmark + GFM),
// helpers en línea, reescritura de enlaces e imágenes, indexador de encabezados
// e inyector de fichas de Wikipedia con paridad respecto a site/src/lib/.
package md

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/yuin/goldmark"
	"github.com/yuin/goldmark/ast"
	"github.com/yuin/goldmark/extension"
	"github.com/yuin/goldmark/parser"
	"github.com/yuin/goldmark/renderer"
	"github.com/yuin/goldmark/text"
	"github.com/yuin/goldmark/util"
)

// RenderizadorMedios convierte fórmulas LaTeX y diagramas Mermaid a HTML.
// En el armado completo se conecta al puente con KaTeX y beautiful-mermaid;
// en pruebas unitarias puede usarse RenderizadorDeterminista.
type RenderizadorMedios interface {
	Formula(tex string, aparte bool) (string, error)
	Diagrama(fuente string) (string, error)
}

// RenderizadorDeterminista implementa RenderizadorMedios con salida HTML determinista
// para pruebas unitarias sin depender de Node.
type RenderizadorDeterminista struct{}

// Formula devuelve un marcador HTML determinista para la fórmula dada.
func (RenderizadorDeterminista) Formula(tex string, aparte bool) (string, error) {
	modo := "inline"
	if aparte {
		modo = "display"
	}
	return fmt.Sprintf(`<span class="katex" data-modo="%s" data-tex="%s">%s</span>`,
		modo, escaparAtributo(strings.TrimSpace(tex)), escaparHTML(strings.TrimSpace(tex))), nil
}

// Diagrama devuelve una figura SVG determinista para el diagrama dado.
func (RenderizadorDeterminista) Diagrama(fuente string) (string, error) {
	titulo, desc, _ := AccesibilidadDeDiagrama(fuente)
	nombre := titulo
	if nombre != "" && desc != "" {
		nombre += ". " + desc
	} else if desc != "" {
		nombre = desc
	}
	sum := sha256.Sum256([]byte(fuente))
	id := "gufa-diagrama-" + hex.EncodeToString(sum[:])[:10]
	aria := ""
	if nombre != "" {
		aria = fmt.Sprintf(` aria-label="%s"`, escaparAtributo(nombre))
	}
	return fmt.Sprintf(`<figure class="gufa-diagrama" tabindex="0" style="overflow-x:auto"><svg id="%s" role="img"%s style="width:640px;max-width:none;height:auto"></svg></figure>`+"\n", id, aria), nil
}

var (
	reAccDescrBloque = regexp.MustCompile(`(?m)^[ \t]*accDescr[ \t]*\{([\s\S]*?)\}[ \t]*$`)
	reAccTitle       = regexp.MustCompile(`(?m)^[ \t]*accTitle[ \t]*:(.*)$`)
	reAccDescrLinea  = regexp.MustCompile(`(?m)^[ \t]*accDescr[ \t]*:(.*)$`)
	reEspacios       = regexp.MustCompile(`\s+`)
)

// AccesibilidadDeDiagrama separa accTitle y accDescr del resto de la fuente Mermaid.
func AccesibilidadDeDiagrama(fuente string) (titulo, descripcion, sinAcc string) {
	s := reAccDescrBloque.ReplaceAllStringFunc(fuente, func(m string) string {
		if sub := reAccDescrBloque.FindStringSubmatch(m); sub != nil {
			descripcion = reEspacios.ReplaceAllString(strings.TrimSpace(sub[1]), " ")
		}
		return ""
	})
	s = reAccTitle.ReplaceAllStringFunc(s, func(m string) string {
		if sub := reAccTitle.FindStringSubmatch(m); sub != nil {
			titulo = strings.TrimSpace(sub[1])
		}
		return ""
	})
	s = reAccDescrLinea.ReplaceAllStringFunc(s, func(m string) string {
		if sub := reAccDescrLinea.FindStringSubmatch(m); sub != nil {
			descripcion = strings.TrimSpace(sub[1])
		}
		return ""
	})
	return titulo, descripcion, s
}

// FormulaExtraida representa una fórmula extraída del Markdown.
type FormulaExtraida struct {
	Tex    string
	Aparte bool
}

// DiagramaExtraido representa un diagrama Mermaid extraído del Markdown.
type DiagramaExtraido struct {
	Fuente string
}

// MediosExtraidos agrupa fórmulas y diagramas encontrados en el Markdown en orden de aparición.
type MediosExtraidos struct {
	Formulas  []FormulaExtraida
	Diagramas []DiagramaExtraido
}

// ExtraerMedios recorre el AST de un Markdown y extrae sus fórmulas y diagramas,
// preservando bloques de código y código en línea.
func ExtraerMedios(src string) MediosExtraidos {
	md := goldmark.New(
		goldmark.WithExtensions(extension.GFM, ExtensionMedios(nil)),
	)
	data := []byte(normalizarSaltos(src))
	doc := md.Parser().Parse(text.NewReader(data))
	var out MediosExtraidos
	_ = ast.Walk(doc, func(n ast.Node, entering bool) (ast.WalkStatus, error) {
		if !entering {
			return ast.WalkContinue, nil
		}
		switch x := n.(type) {
		case *NodoFormulaBloque:
			out.Formulas = append(out.Formulas, FormulaExtraida{Tex: x.Tex, Aparte: true})
		case *NodoFormula:
			out.Formulas = append(out.Formulas, FormulaExtraida{Tex: x.Tex, Aparte: x.Aparte})
		case *NodoDiagrama:
			out.Diagramas = append(out.Diagramas, DiagramaExtraido{Fuente: x.Fuente})
		}
		return ast.WalkContinue, nil
	})
	return out
}

// --- Nodos AST personalizados ---

var (
	KindFormulaBloque = ast.NewNodeKind("FormulaBloque")
	KindFormula       = ast.NewNodeKind("Formula")
	KindDiagrama      = ast.NewNodeKind("Diagrama")
)

type NodoFormulaBloque struct {
	ast.BaseBlock
	Tex string
}

func (n *NodoFormulaBloque) Kind() ast.NodeKind { return KindFormulaBloque }
func (n *NodoFormulaBloque) Dump(source []byte, level int) {
	ast.DumpHelper(n, source, level, map[string]string{"Tex": n.Tex}, nil)
}

type NodoFormula struct {
	ast.BaseInline
	Tex    string
	Raw    string
	Aparte bool
}

func (n *NodoFormula) Kind() ast.NodeKind { return KindFormula }
func (n *NodoFormula) Dump(source []byte, level int) {
	ast.DumpHelper(n, source, level, map[string]string{"Tex": n.Tex}, nil)
}

type NodoDiagrama struct {
	ast.BaseBlock
	Fuente string
}

func (n *NodoDiagrama) Kind() ast.NodeKind { return KindDiagrama }
func (n *NodoDiagrama) Dump(source []byte, level int) {
	ast.DumpHelper(n, source, level, map[string]string{"Fuente": n.Fuente}, nil)
}

// --- Parser de bloque $$...$$ ---

type formulaBloqueParser struct{}

func (formulaBloqueParser) Trigger() []byte { return []byte{'$'} }

func soloEspaciosFinLinea(b []byte) bool {
	for _, c := range b {
		if c != ' ' && c != '\t' && c != '\r' && c != '\n' {
			return false
		}
	}
	return true
}

func avanzarLineaSinSalto(reader text.Reader, line []byte) {
	n := len(line)
	if n > 0 && line[n-1] == '\n' {
		n--
	}
	reader.Advance(n)
}

func (formulaBloqueParser) Open(parent ast.Node, reader text.Reader, pc parser.Context) (ast.Node, parser.State) {
	line, seg := reader.PeekLine()
	indent := 0
	for indent < len(line) && indent < 3 && line[indent] == ' ' {
		indent++
	}
	rest := line[indent:]
	if !bytes.HasPrefix(rest, []byte("$$")) {
		return nil, parser.NoChildren
	}
	afterOpen := rest[2:]
	// Caso en una sola línea: $$...$$ seguido solo de espacios hasta fin de línea.
	if idx := bytes.Index(afterOpen, []byte("$$")); idx >= 0 {
		if idx == 0 {
			return nil, parser.NoChildren
		}
		if !soloEspaciosFinLinea(afterOpen[idx+2:]) {
			return nil, parser.NoChildren
		}
		node := &NodoFormulaBloque{Tex: string(afterOpen[:idx])}
		node.SetAttributeString("cerrado", true)
		avanzarLineaSinSalto(reader, line)
		return node, parser.NoChildren
	}
	// Caso multilínea: verificar que exista un cierre $$ al final de alguna línea posterior.
	src := reader.Source()
	rem := src[seg.Start+indent+2:]
	if !tieneCierreBloqueFormula(rem) {
		return nil, parser.NoChildren
	}
	node := &NodoFormulaBloque{Tex: string(afterOpen)}
	avanzarLineaSinSalto(reader, line)
	return node, parser.NoChildren
}

func tieneCierreBloqueFormula(rem []byte) bool {
	off := 0
	for {
		idx := bytes.Index(rem[off:], []byte("$$"))
		if idx < 0 {
			return false
		}
		pos := off + idx + 2
		// Verificar que desde pos hasta fin de línea solo haya espacios/tabs.
		nl := bytes.IndexByte(rem[pos:], '\n')
		var cola []byte
		if nl < 0 {
			cola = rem[pos:]
		} else {
			cola = rem[pos : pos+nl]
		}
		if soloEspaciosFinLinea(cola) {
			return off+idx > 0
		}
		off = pos
	}
}

func (formulaBloqueParser) Continue(node ast.Node, reader text.Reader, pc parser.Context) parser.State {
	n := node.(*NodoFormulaBloque)
	if _, ok := n.AttributeString("cerrado"); ok {
		return parser.Close
	}
	line, _ := reader.PeekLine()
	if idx := bytes.Index(line, []byte("$$")); idx >= 0 && soloEspaciosFinLinea(line[idx+2:]) {
		n.Tex += string(line[:idx])
		n.SetAttributeString("cerrado", true)
		avanzarLineaSinSalto(reader, line)
		return parser.Close
	}
	n.Tex += string(line)
	avanzarLineaSinSalto(reader, line)
	return parser.Continue | parser.NoChildren
}

func (formulaBloqueParser) Close(node ast.Node, reader text.Reader, pc parser.Context) {}
func (formulaBloqueParser) CanInterruptParagraph() bool                               { return true }
func (formulaBloqueParser) CanAcceptIndentedLine() bool                               { return false }

// --- Parser en línea $...$ y $$...$$ ---

// escanearFormulaEnLinea busca una fórmula en línea al inicio de s (paridad con FORMULA_EN_LINEA de tools/medios.mjs).
func escanearFormulaEnLinea(s string) (tex string, aparte bool, largo int, ok bool) {
	if len(s) < 3 || s[0] != '$' {
		return "", false, 0, false
	}
	// $$...$$ en línea (displayMode: true)
	if s[1] == '$' {
		i := 2
		for i < len(s) {
			c := s[i]
			if c == '`' {
				return "", false, 0, false
			}
			if c == '\\' {
				if i+1 < len(s) && s[i+1] != '$' {
					i += 2
					continue
				}
				return "", false, 0, false
			}
			if c == '$' {
				if i+1 < len(s) && s[i+1] == '$' && i > 2 {
					return s[2:i], true, i + 2, true
				}
				return "", false, 0, false
			}
			i++
		}
		return "", false, 0, false
	}
	// $...$ en línea: no espacio ni $ tras el primer $, no salto ni backtick adentro,
	// no espacio antes del cierre, y el cierre no va seguido de dígito.
	r1, _ := utf8.DecodeRuneInString(s[1:])
	if unicode.IsSpace(r1) || r1 == '$' {
		return "", false, 0, false
	}
	i := 1
	for i < len(s) {
		c := s[i]
		if c == '\n' || c == '\r' || c == '`' {
			return "", false, 0, false
		}
		if c == '\\' {
			if i+1 < len(s) && s[i+1] != '$' {
				i += 2
				continue
			}
			return "", false, 0, false
		}
		if c == '$' {
			if i == 1 {
				return "", false, 0, false
			}
			prev, _ := utf8.DecodeLastRuneInString(s[:i])
			if unicode.IsSpace(prev) {
				return "", false, 0, false
			}
			if i+1 < len(s) && s[i+1] >= '0' && s[i+1] <= '9' {
				return "", false, 0, false
			}
			return s[1:i], false, i + 1, true
		}
		i++
	}
	return "", false, 0, false
}

type formulaEnLineaParser struct{}

func (formulaEnLineaParser) Trigger() []byte { return []byte{'$'} }

func (formulaEnLineaParser) Parse(parent ast.Node, block text.Reader, pc parser.Context) ast.Node {
	line, seg := block.PeekLine()
	if tex, aparte, largo, ok := escanearFormulaEnLinea(string(line)); ok {
		block.Advance(largo)
		return &NodoFormula{Tex: tex, Raw: string(line[:largo]), Aparte: aparte}
	}
	// Soportar $$...$$ en línea que abarque varias líneas dentro de un mismo párrafo.
	if len(line) >= 2 && line[0] == '$' && line[1] == '$' {
		rem := string(block.Source()[seg.Start:])
		if idx := strings.Index(rem, "\n\n"); idx >= 0 {
			rem = rem[:idx]
		}
		if tex, aparte, largo, ok := escanearFormulaEnLinea(rem); ok && aparte {
			block.Advance(largo)
			return &NodoFormula{Tex: tex, Raw: rem[:largo], Aparte: true}
		}
	}
	return nil
}

// --- Transformador de bloques ```mermaid ---

var reLangMermaid = regexp.MustCompile(`^mermaid\b`)

type mermaidTransformer struct{}

func (mermaidTransformer) Transform(doc *ast.Document, reader text.Reader, pc parser.Context) {
	source := reader.Source()
	var reemplazar []*ast.FencedCodeBlock
	_ = ast.Walk(doc, func(n ast.Node, entering bool) (ast.WalkStatus, error) {
		if !entering {
			return ast.WalkContinue, nil
		}
		fcb, ok := n.(*ast.FencedCodeBlock)
		if !ok || fcb.Info == nil {
			return ast.WalkContinue, nil
		}
		info := strings.TrimSpace(string(fcb.Info.Segment.Value(source)))
		if reLangMermaid.MatchString(info) {
			reemplazar = append(reemplazar, fcb)
		}
		return ast.WalkContinue, nil
	})
	for _, fcb := range reemplazar {
		var buf bytes.Buffer
		lines := fcb.Lines()
		for i := 0; i < lines.Len(); i++ {
			seg := lines.At(i)
			buf.Write(seg.Value(source))
		}
		fuente := strings.TrimSuffix(buf.String(), "\n")
		nodo := &NodoDiagrama{Fuente: fuente}
		if p := fcb.Parent(); p != nil {
			p.ReplaceChild(p, fcb, nodo)
		}
	}
}

// --- Renderizador AST de nodos de medios ---

type mediosRenderer struct {
	medios RenderizadorMedios
}

func (r mediosRenderer) RegisterFuncs(reg renderer.NodeRendererFuncRegisterer) {
	reg.Register(KindFormulaBloque, r.renderFormulaBloque)
	reg.Register(KindFormula, r.renderFormula)
	reg.Register(KindDiagrama, r.renderDiagrama)
}

func (r mediosRenderer) renderFormulaBloque(w util.BufWriter, source []byte, node ast.Node, entering bool) (ast.WalkStatus, error) {
	if !entering {
		return ast.WalkContinue, nil
	}
	n := node.(*NodoFormulaBloque)
	if r.medios == nil {
		_, _ = w.WriteString(`<div class="gufa-formula">`)
		_, _ = w.WriteString(escaparHTML(strings.TrimSpace(n.Tex)))
		_, _ = w.WriteString("</div>\n")
		return ast.WalkContinue, nil
	}
	out, err := r.medios.Formula(n.Tex, true)
	if err != nil {
		out = escaparHTML(strings.TrimSpace(n.Tex))
	}
	_, _ = w.WriteString(`<div class="gufa-formula">`)
	_, _ = w.WriteString(out)
	_, _ = w.WriteString("</div>\n")
	return ast.WalkContinue, nil
}

func (r mediosRenderer) renderFormula(w util.BufWriter, source []byte, node ast.Node, entering bool) (ast.WalkStatus, error) {
	if !entering {
		return ast.WalkContinue, nil
	}
	n := node.(*NodoFormula)
	if r.medios == nil {
		_, _ = w.WriteString(escaparHTML(n.Raw))
		return ast.WalkContinue, nil
	}
	out, err := r.medios.Formula(n.Tex, n.Aparte)
	if err != nil {
		out = escaparHTML(n.Raw)
	}
	_, _ = w.WriteString(out)
	return ast.WalkContinue, nil
}

func (r mediosRenderer) renderDiagrama(w util.BufWriter, source []byte, node ast.Node, entering bool) (ast.WalkStatus, error) {
	if !entering {
		return ast.WalkContinue, nil
	}
	n := node.(*NodoDiagrama)
	if r.medios != nil {
		if out, err := r.medios.Diagrama(n.Fuente); err == nil {
			_, _ = w.WriteString(out)
			if !strings.HasSuffix(out, "\n") {
				_, _ = w.WriteString("\n")
			}
			return ast.WalkContinue, nil
		}
	}
	_, _ = w.WriteString(`<pre><code class="language-mermaid">`)
	_, _ = w.WriteString(escaparHTMLTexto(n.Fuente))
	_, _ = w.WriteString("\n</code></pre>\n")
	return ast.WalkContinue, nil
}

type extensionMedios struct {
	medios RenderizadorMedios
}

// ExtensionMedios registra el soporte de bloques mermaid y fórmulas $...$ / $$...$$ en goldmark.
func ExtensionMedios(medios RenderizadorMedios) goldmark.Extender {
	return extensionMedios{medios: medios}
}

func (e extensionMedios) Extend(m goldmark.Markdown) {
	m.Parser().AddOptions(
		parser.WithBlockParsers(util.Prioritized(formulaBloqueParser{}, 850)),
		parser.WithInlineParsers(util.Prioritized(formulaEnLineaParser{}, 150)),
		parser.WithASTTransformers(util.Prioritized(mermaidTransformer{}, 500)),
	)
	m.Renderer().AddOptions(
		renderer.WithNodeRenderers(util.Prioritized(mediosRenderer{medios: e.medios}, 500)),
	)
}
