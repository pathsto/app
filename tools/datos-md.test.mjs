// El Markdown de los textos de un JSON (site/src/lib/datos-md.ts): el enunciado, la explicación y la respuesta modelo de un
// chequeo, el verdadero o falso y las cápsulas. Se importa desde contenido.ts, de donde lo toman las páginas.
// Lo que se ve en el sitio armado, cápsulas incluidas, está en tools/sumar-carrera.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { HOSTILES } from "./hostiles.mjs";

const { md, mdLinea } = await import("../site/src/lib/contenido.ts");
const { mdOpcion } = await import("../site/src/lib/datos-md.ts");

test("el HTML de un enunciado se lee como está escrito", () => {
  // El caso de desarrollo-web/04: con el HTML crudo, «<reforzada>» no se veía.
  assert.equal(md("«Manguera <reforzada>» sale como «Manguera»."), "<p>«Manguera &lt;reforzada&gt;» sale como «Manguera».</p>\n");
  assert.equal(mdLinea("a < b && c, `<b>` y <img src=x onerror=alert(1)>"), "a &lt; b &amp;&amp; c, <code>&lt;b&gt;</code> y &lt;img src=x onerror=alert(1)&gt;");
  for (const f of [md, mdLinea]) assert.match(f("&lt;b&gt; &amp; &#39;"), /&amp;lt;b&amp;gt; &amp;amp; &amp;#39;/, "una entidad escrita se lee como está, y nada se escapa dos veces");
  assert.equal(md("<div>\n<b>x</b>\n</div>\n\n<!-- nota -->"), "<p>&lt;div&gt;\n&lt;b&gt;x&lt;/b&gt;\n&lt;/div&gt;</p>\n<p>&lt;!-- nota --&gt;</p>\n");
});

test("una dirección adentro de una etiqueta escrita no se vuelve un enlace", () => {
  for (const x of ['<a href="https://ejemplo.invalid/x">', "<img src=https://ejemplo.invalid/a.png>", '<a href="mailto:ana@ejemplo.invalid">', "<!-- https://ejemplo.invalid/ -->"]) {
    const escrito = x.replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    assert.equal(mdLinea(`Va ${x}`), `Va ${escrito}`);
    assert.equal(md(x), `<p>${escrito}</p>\n`);
  }
});

test("el texto alternativo de una imagen también se lee como está escrito", () => {
  assert.equal(mdLinea("![<b> &lt; `c` \\* &#39;](a.png)"), '<img src="a.png" alt="&lt;b&gt; &amp;lt; c * &amp;#39;">');
  assert.equal(mdLinea('![una "foto"](a.png "título")'), '<img src="a.png" alt="una &quot;foto&quot;" title="título">');
});

test("los párrafos, las listas, las tablas, el código, las fórmulas y los enlaces siguen igual", () => {
  assert.equal(md("Uno\ndos\n\n- a <i>\n- **b**"), "<p>Uno\ndos</p>\n<ul>\n<li>a &lt;i&gt;</li>\n<li><strong>b</strong></li>\n</ul>\n");
  assert.equal(md('```html\n<b>&amp;</b>\n```'), '<pre><code class="language-html">&lt;b&gt;&amp;amp;&lt;/b&gt;\n</code></pre>\n');
  assert.match(md("| <b> | n |\n| --- | --- |\n| a | 2 |"), /<table>[^]*<th>&lt;b&gt;<\/th>[^]*<td>2<\/td>/);
  assert.equal(mdLinea("Ver [la página](https://ejemplo.invalid/a?b=1) y <https://ejemplo.invalid/>"), 'Ver <a href="https://ejemplo.invalid/a?b=1">la página</a> y <a href="https://ejemplo.invalid/">https://ejemplo.invalid/</a>');
  assert.match(md("Son $n - 1$"), /class="katex"/);
  assert.equal(mdLinea("A \\ B, \\*x\\*, l'agua"), "A \\ B, *x*, l&#39;agua");
});

test("la opción de una cápsula lleva el formato de siempre, sin enlaces ni HTML", () => {
  assert.equal(mdOpcion("_a_ __b__ ~c~ ~~d~~ x**y** \\* `e`"), "<em>a</em> <strong>b</strong> <del>c</del> <del>d</del> x<strong>y</strong> * <code>e</code>");
  for (const x of ["_a_ y **b**", "x**y**z", "\\*no\\*", "`a` ~b~ $n - 1$", "<b> &lt; l'agua", "![<b>](a.png)", "a \\ b"]) assert.equal(mdOpcion(x), mdLinea(x), x);
  assert.equal(mdOpcion("[_a_ <b>](https://ejemplo.invalid/)"), "<em>a</em> &lt;b&gt;");
  assert.equal(mdOpcion("https://ejemplo.invalid/ <https://ejemplo.invalid/> ana@ejemplo.invalid"), "https://ejemplo.invalid/ &lt;https://ejemplo.invalid/&gt; ana@ejemplo.invalid");
  for (const x of HOSTILES) assert.doesNotMatch(mdOpcion(x), /<(?:a|button|input|label|script|iframe)\b/i, x);
});

test("de un texto hostil nunca sale una etiqueta que no sea del formato", () => {
  for (const x of [...HOSTILES, "**<img src=x onerror=1>**", "- <script>x</script>", "> <iframe>"]) {
    const formato = /<(?!\/?(?:p|a|code|pre|strong|em|del|br|hr|ul|ol|li|blockquote|h[1-6]|img|table|thead|tbody|tr|th|td)\b)/;
    assert.doesNotMatch(md(x), formato, x);
    assert.doesNotMatch(mdLinea(x), formato, x);
    assert.doesNotMatch(md(x) + mdLinea(x), /<[^>]*\son\w+=/, x);
  }
});
