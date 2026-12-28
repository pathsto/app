// El formato de los campos de un renglón (site/src/lib/en-linea.ts): las opciones, la pregunta previa, los títulos de los
// pasos… Lo que se ve en la página armada está en tools/sumar-carrera.test.mjs y tools/probar-navegador.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { HOSTILES } from "./hostiles.mjs";

const { enLinea, sinFormato } = await import("../site/src/lib/en-linea.ts");
const { cosasParaSaber, unaLinea } = await import("../site/src/lib/saber-antes.ts");
const leer = (html) => html.replace(/<\/?(?:code|strong|em)>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

test("el código, la cursiva y la negrita se ven con formato", () => {
  assert.equal(enLinea("`eax` 6 y `edi` 2"), "<code>eax</code> 6 y <code>edi</code> 2");
  assert.equal(enLinea("un nivel *high*, **dos** sellos"), "un nivel <em>high</em>, <strong>dos</strong> sellos");
  assert.match(enLinea("son $n - 1$"), /class="katex"/);
});

test("el HTML se lee como está escrito, adentro y afuera del código", () => {
  for (const [texto, html] of [
    ["Un título con <b> y «Teo <el del martes>»", "Un título con &lt;b&gt; y «Teo &lt;el del martes&gt;»"],
    ["/proc/<PID>/fd, a < b && c > d, &amp;", "/proc/&lt;PID&gt;/fd, a &lt; b &amp;&amp; c &gt; d, &amp;amp;"],
    ["`<b>` &lt;", "<code>&lt;b&gt;</code> &amp;lt;"],
    ["<code>`a`</code><script>x<y</script>", "&lt;code&gt;<code>a</code>&lt;/code&gt;&lt;script&gt;x&lt;y&lt;/script&gt;"],
    ["<!-- nota -->", "&lt;!-- nota --&gt;"],
    ["<img src=x onerror=alert(1)> <b>n</b> &amp;", "&lt;img src=x onerror=alert(1)&gt; &lt;b&gt;n&lt;/b&gt; &amp;amp;"],
  ]) assert.equal(enLinea(texto), html);
});

test("nunca sale un enlace, un botón ni una etiqueta que no sea del formato", () => {
  assert.equal(enLinea("de [la `lista`](https://ejemplo.invalid/)"), "de la <code>lista</code>");
  assert.equal(enLinea("[x](javascript:alert(1)) ![una <b>](x.png)"), "x una &lt;b&gt;");
  for (const x of ["https://ejemplo.invalid/a_b_c", "<https://ejemplo.invalid/>", "www.ejemplo.invalid", "ana@ejemplo.invalid"]) assert.equal(leer(enLinea(x)), x);
  for (const x of [...HOSTILES, '<a href="#">a</a><button>b</button><input>', "**<img src=x onerror=1>**", "[**<b>**](a \"<b>\")"]) assert.doesNotMatch(enLinea(x), /<(?!\/?(?:code|strong|em|del|br)>)/, x);
});

test("lo que no es formato queda igual", () => {
  // Las flechas de nube/09, las cuentas y los nombres con guiones bajos.
  assert.equal(enLinea("`role/afiches` --maquina--> `role/funciones`"), "<code>role/afiches</code> --maquina--&gt; <code>role/funciones</code>");
  for (const x of ["maxmem=256*1024*1024; sin eso", "2**3**2", "la carpeta __pycache__ y mi_archivo_dos", "de $5 a $10", "E \\ (S ∩ C)", "una ` suelta", "~/a y ~/b"]) assert.equal(leer(enLinea(x)), x);
});

test("las barras, las entidades y las tildes quedan como están escritas", () => {
  for (const x of ["C:\\*.txt y *.md", "\\*no\\*", "a \\< b", "&#39; &#60;b&#62; &#x27; &quot;", "**a \\* &#39;**", "[a \\* &#39;](x)", "de ~5 a ~8", "~a~ y ~b~", "uno\\\ndos"]) {
    const visto = x.replace(/^\*\*|\*\*$|^\[|\]\(x\)$/g, "");
    assert.equal(leer(enLinea(x)), visto);
    assert.equal(sinFormato(x), visto);
  }
  assert.equal(enLinea("`&#39; \\*`"), "<code>&amp;#39; \\*</code>");
  // De una imagen queda su texto alternativo, con las mismas reglas que un enlace.
  assert.equal(enLinea("![el `a\\*` y C:\\* &#39;](x.png)"), "el <code>a\\*</code> y C:\\* &amp;#39;");
  assert.equal(sinFormato("![el `a\\*` y C:\\* &#39;](x.png)"), "el a\\* y C:\\* &#39;");
  // Lo que sigue siendo formato: lo tachado y el signo de pesos que no abre una fórmula.
  assert.equal(enLinea("~~a~~ \\$5"), "<del>a</del> $5");
});

test("sin formato se lee lo mismo, sin las marcas", () => {
  assert.equal(sinFormato("Paso con `a < b`, *dos* y [la lista](https://ejemplo.invalid/) <b> &amp;"), "Paso con a < b, dos y la lista <b> &amp;");
  for (const x of ["`eax` 6 y `edi` 2", "**<b>** `&lt;`", "256*1024*1024", "a --b--> `c`"]) assert.equal(sinFormato(x), leer(enLinea(x)));
});

test("«Antes de empezar» usa el mismo formato", () => {
  const t = (_, { t: x } = {}) => x;
  assert.equal(unaLinea(cosasParaSaber(t, "es", ["Usar `cat`.", "Qué es <b>"], [], "linea")), "Usar <code>cat</code>; Qué es &lt;b&gt;.");
  assert.match(cosasParaSaber(t, "es", [], [{ titulo: "Una", entender: ["Qué hace `if`."] }], "linea")[0], /\(qué hace <code>if<\/code>\)/);
});
