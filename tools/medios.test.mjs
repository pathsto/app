// Imágenes, fórmulas y diagramas (tools/medios.mjs): lo que controla el validador y cómo los arma el sitio.
// Contra la clase de prueba de la carrera de ejemplo, contar/03, que usa los tres.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { Marked } from "marked";
import katex from "katex";
import { validarContenido } from "./validar.mjs";
import { RESERVADAS } from "./carrera.mjs";
import { anchoLegible, extensionesMedios, medidas, conImagenes, diagrama, imagenServida, imagenesDeContenido, revisarMedios, riesgosDeSvg, TOPE_IMAGEN_KB, ANCHO_MAXIMO, TEXTO_MINIMO, formula, compactarKatex, cssEstilosKatex, ESTILOS_KATEX, compactarSvg } from "./medios.mjs";

const tools = dirname(fileURLToPath(import.meta.url));
const contenido = join(tools, "ejemplo");
process.env.BASES = join(tools, "ejemplo-base");
const clase3 = "tramos/contar/clases/03-figuras-y-formulas";

/** Un PNG mínimo: la firma y la cabecera IHDR con sus medidas (el validador no lo decodifica). */
const png = (ancho, alto, relleno = 0) => {
  const b = Buffer.alloc(33 + relleno);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write("IHDR", 12, "ascii");
  b.writeUInt32BE(ancho, 16);
  b.writeUInt32BE(alto, 20);
  return b;
};

// Copia la carrera de ejemplo, cambia algo de la clase de prueba y devuelve lo que dice el validador.
function validarCon(cambiar) {
  const dir = mkdtempSync(join(tmpdir(), "gufa-medios-"));
  cpSync(contenido, dir, { recursive: true });
  try {
    cambiar(join(dir, clase3));
    const { errores, avisos } = validarContenido(dir);
    return { errores: errores.join("\n"), avisos: avisos.join("\n") };
  } finally {
    rmSync(dir, { recursive: true });
  }
}
const conLectura = (agregado, archivo = "lectura.md") => (d) => writeFileSync(join(d, archivo), readFileSync(join(d, archivo), "utf8") + `\n${agregado}\n`);

test("la clase de prueba, con imágenes, fórmulas y diagramas, es válida", () => {
  assert.deepEqual(validarContenido(contenido).errores, []);
  const { errores, avisos } = revisarMedios(join(contenido, clase3));
  assert.deepEqual(errores, []);
  assert.deepEqual(avisos, []);
});

const casos = [
  ["una imagen sin texto alternativo", conLectura("![](img/renglones.svg)"), /la imagen img\/renglones\.svg no tiene texto alternativo/],
  ["una imagen con texto alternativo en blanco", conLectura("![   ](img/renglones.svg)"), /no tiene texto alternativo/],
  ["una imagen <img> sin alt", conLectura('<img src="img/renglones.svg">'), /no tiene texto alternativo/],
  ["una imagen de otro sitio", conLectura("![Un logo](https://ejemplo.com/logo.png)"), /no está en el repo/],
  ["una imagen fuera de la carpeta de la clase", conLectura("![Algo](../01-contar-renglones/x.png)"), /queda fuera de la carpeta/],
  ["una imagen que no existe", conLectura("![Algo](img/no-esta.png)"), /la imagen img\/no-esta\.png no existe/],
  ["un GIF", (d) => (writeFileSync(join(d, "img/anim.gif"), "GIF89a"), conLectura("![Una animación](img/anim.gif)")(d)), /es \.gif: los formatos que se aceptan son/],
  [
    `una imagen de más de ${TOPE_IMAGEN_KB} KB`,
    (d) => (writeFileSync(join(d, "img/grande.png"), png(800, 600, (TOPE_IMAGEN_KB + 1) * 1024)), conLectura("![Una foto grande](img/grande.png)")(d)),
    new RegExp(`grande\\.png: pesa ${TOPE_IMAGEN_KB + 2} KB y el tope es ${TOPE_IMAGEN_KB} KB`),
  ],
  [
    "un SVG con código",
    (d) => (writeFileSync(join(d, "img/malo.svg"), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><script>alert(1)</script></svg>'), conLectura("![Algo](img/malo.svg)")(d)),
    /malo\.svg: el SVG trae un elemento script/,
  ],
  [
    "un SVG sin medidas",
    (d) => (writeFileSync(join(d, "img/sin.svg"), '<svg xmlns="http://www.w3.org/2000/svg"><rect width="5" height="5"/></svg>'), conLectura("![Algo](img/sin.svg)")(d)),
    /sin\.svg: no se pueden leer sus medidas \(un SVG tiene que decir viewBox/,
  ],
  ["un PNG roto", (d) => (writeFileSync(join(d, "img/roto.png"), "no soy un png"), conLectura("![Algo](img/roto.png)")(d)), /roto\.png: no se pueden leer sus medidas/],
  ["una fórmula que KaTeX no entiende", conLectura("Mal: $\\frac{1}{$ y bien: $x$."), /la fórmula \\frac\{1\}\{ no es LaTeX que KaTeX entienda/],
  ["una fórmula aparte que KaTeX no entiende", conLectura("$$\n\\begin{matrix} a \n$$"), /la fórmula \\begin\{matrix\} a no es LaTeX/],
  ["un diagrama sin texto alternativo", conLectura("```mermaid\nflowchart LR\n  A --> B\n```"), /el diagrama que empieza con «flowchart LR» no tiene texto alternativo: sumá un renglón accTitle/],
  ["un diagrama de un tipo que no se dibuja", conLectura('```mermaid\npie\n  accTitle: Una torta\n  "a": 1\n```'), /el diagrama que empieza con «pie» no se puede dibujar/],
  // Las traducciones se controlan igual.
  ["una imagen sin texto alternativo en la traducción", conLectura("![](img/renglones.svg)", "lectura.en.md"), /lectura\.en\.md: la imagen img\/renglones\.svg no tiene texto alternativo/],
  ["una fórmula rota en la traducción", conLectura("$\\sqrt{$", "lectura.en.md"), /lectura\.en\.md: la fórmula \\sqrt\{ no es LaTeX/],
];
for (const [nombre, cambiar, esperado] of casos) {
  test(`rechaza ${nombre}`, () => assert.match(validarCon(cambiar).errores, esperado));
}

test("un precio no es una fórmula, ni un $ escapado, ni el código", () => {
  const { errores } = validarCon(conLectura("De $5 a $10. Esto \\$no\\$ es fórmula. `$tampoco{$`.\n\n```sh\necho $HOME ${\n```"));
  assert.equal(errores, "");
});

test("avisa de una imagen que ningún Markdown usa, y no de una que usa solo la traducción", () => {
  const { avisos } = validarCon((d) => {
    writeFileSync(join(d, "img/suelta.png"), png(10, 10));
    writeFileSync(join(d, "img/en.png"), png(10, 10));
    conLectura("![Only in English](img/en.png)", "lectura.en.md")(d);
  });
  assert.match(avisos, /suelta\.png: ningún Markdown de la carpeta la usa/);
  assert.doesNotMatch(avisos, /en\.png: ningún/);
});

test("controla también las imágenes de un desafío", () => {
  const dir = mkdtempSync(join(tmpdir(), "gufa-medios-"));
  cpSync(contenido, dir, { recursive: true });
  const consigna = join(dir, "tramos/contar/desafios/01-contar-registros/consigna.md");
  writeFileSync(consigna, readFileSync(consigna, "utf8") + "\n![](no-esta.webp)\n");
  const errores = validarContenido(dir).errores.join("\n");
  rmSync(dir, { recursive: true });
  assert.match(errores, /consigna\.md: la imagen no-esta\.webp no tiene texto alternativo/);
  assert.match(errores, /consigna\.md: la imagen no-esta\.webp no existe/);
});

test("lee las medidas de PNG, WebP, JPEG y SVG sin decodificarlos", () => {
  assert.deepEqual(medidas(png(640, 360), ".png"), { ancho: 640, alto: 360 });
  // WebP sin pérdida (VP8L): 14 bits de ancho menos uno y 14 de alto menos uno.
  const vp8l = Buffer.alloc(30);
  vp8l.write("RIFF", 0, "ascii");
  vp8l.write("WEBP", 8, "ascii");
  vp8l.write("VP8L", 12, "ascii");
  vp8l.writeUInt32LE((300 - 1) | ((200 - 1) << 14), 21);
  assert.deepEqual(medidas(vp8l, ".webp"), { ancho: 300, alto: 200 });
  const vp8x = Buffer.alloc(30);
  vp8x.write("RIFF", 0, "ascii");
  vp8x.write("WEBP", 8, "ascii");
  vp8x.write("VP8X", 12, "ascii");
  vp8x.writeUIntLE(1919, 24, 3);
  vp8x.writeUIntLE(1079, 27, 3);
  assert.deepEqual(medidas(vp8x, ".webp"), { ancho: 1920, alto: 1080 });
  // JPEG: un segmento APP0 y después el SOF0 con alto y ancho.
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0xe0, 0x02, 0x80, 0x03, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(medidas(jpg, ".jpg"), { ancho: 640, alto: 480 });
  assert.deepEqual(medidas(Buffer.from('<svg width="120px" height="80">'), ".svg"), { ancho: 120, alto: 80 });
  assert.deepEqual(medidas(Buffer.from('<svg viewBox="0 0 300.5 150">'), ".svg"), { ancho: 301, alto: 150 });
  assert.deepEqual(medidas(Buffer.from('<svg width="100%" viewBox="0 0 40 20">'), ".svg"), { ancho: 40, alto: 20 });
  assert.equal(medidas(Buffer.from("cualquier cosa"), ".png"), null);
});

test("el SVG no puede traer código con prefijo de espacio de nombres ni escondido con entidades", () => {
  const malos = [
    ["<svg:script>alert(1)</svg:script>", /elemento script/],
    ['<svg xmlns:x="http://www.w3.org/2000/svg"><x:script href="a.js"/></svg>', /elemento script/],
    ["<SVG:Script>x</SVG:Script>", /elemento script/],
    ["<svg:foreignObject><div/></svg:foreignObject>", /elemento foreignObject/],
    ['<handler type="application/ecmascript">x()</handler>', /handler o listener/],
    ['<svg ev:onclick="x()">', /atributos on…/],
    ['<svg xlink:onload="x()">', /atributos on…/],
    ["<svg/onload=x>", /atributos on…/],
    ['<a xlink:href="javascript:alert(1)">', /javascript:/],
    ['<a href="java&#x09;script:alert(1)">', /javascript:/],
    ['<a href="&#106;avascript:x()">', /javascript:/],
    ['<a href="jav&#x61;script&colon;x()">', /javascript:/],
    ['<a svg:href=" JaVaScRiPt:x()">', /javascript:/],
    ['<set attributeName="href" to="javascript:x()"/>', /javascript:/],
    ['<a href="data:text/html,<b>x</b>">', /data:text\/html/],
    ['<image xlink:href="https://rastreo.example/p.gif"/>', /otro sitio/],
  ];
  for (const [svg, esperado] of malos) assert.match(riesgosDeSvg(svg).join(" | "), esperado, svg);
  // Lo que no es código pasa: un texto que nombra JavaScript, un id que empieza con «on», un href interno.
  assert.deepEqual(riesgosDeSvg('<svg viewBox="0 0 1 1"><text id="onda">javascript es un lenguaje</text><use href="#a"/></svg>'), []);
});

test("el validador rechaza un SVG con svg:script", () => {
  const { errores } = validarCon((d) => (writeFileSync(join(d, "img/ns.svg"), '<svg xmlns="http://www.w3.org/2000/svg" xmlns:svg="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><svg:script>alert(1)</svg:script></svg>'), conLectura("![Algo](img/ns.svg)")(d)));
  assert.match(errores, /ns\.svg: el SVG trae un elemento script/);
});

test("el SVG no puede traer código ni pedir cosas afuera", () => {
  assert.deepEqual(riesgosDeSvg(readFileSync(join(contenido, clase3, "img/renglones.svg"), "utf8")), []);
  assert.equal(riesgosDeSvg('<svg onload="x()">').length, 1);
  assert.equal(riesgosDeSvg('<svg><image href="https://rastreo.example/p.gif"/></svg>').length, 1);
  assert.equal(riesgosDeSvg("<svg><style>@import url(//x.example/a.css)</style></svg>").length, 1);
});

test("el sitio sirve cada imagen con un nombre que sale de su contenido, en WebP si no es SVG y con medidas", () => {
  const dir = join(contenido, clase3);
  const svg = imagenServida(join(dir, "img/renglones.svg"));
  assert.match(svg.url, /^\/medios\/img\/[0-9a-f]{16}\.svg$/);
  assert.deepEqual([svg.ancho, svg.alto], [320, 160]);
  // La captura mide 1800 × 600: se sirve a ANCHO_MAXIMO, con la misma proporción.
  const captura = imagenServida(join(dir, "img/archivo.png"));
  assert.match(captura.url, /^\/medios\/img\/[0-9a-f]{16}\.webp$/);
  assert.deepEqual([captura.ancho, captura.alto], [ANCHO_MAXIMO, 480]);
  const todas = imagenesDeContenido([contenido, join(tools, "ejemplo-base")]);
  assert.deepEqual([...todas.keys()].sort(), [svg.nombre, captura.nombre].sort());
  assert.ok(RESERVADAS.includes("medios"), "ninguna carrera puede llamarse como la carpeta de las imágenes");
});

test("las imágenes del HTML pasan a la dirección del sitio, con medidas y carga diferida", () => {
  const dir = join(contenido, clase3);
  const html = new Marked().parse("![Tres barras](img/renglones.svg)\n\n![Logo](https://ejemplo.com/a.png)\n\n![Fuera](../../x.png)\n");
  const salida = conImagenes(html, dir, "lectura.md");
  assert.match(salida, /<img src="\/medios\/img\/[0-9a-f]{16}\.svg" alt="Tres barras" width="320" height="160" data-ampliar="275" loading="lazy" decoding="async">/, "un SVG con texto dice desde qué ancho se lee");
  assert.match(salida, /<img src="https:\/\/ejemplo\.com\/a\.png" alt="Logo">/, "una imagen de afuera queda como estaba (el validador ya la rechazó)");
  assert.match(salida, /<img src="\.\.\/\.\.\/x\.png" alt="Fuera">/);
  // Un Markdown en una subcarpeta busca sus imágenes desde ahí.
  assert.match(conImagenes('<img src="renglones.svg" alt="x">', dir, "img/nota.md"), /src="\/medios\/img\/[0-9a-f]{16}\.svg"/);
});

test("anchoLegible dice con qué ancho la letra más chica de un SVG llega a 12 px", () => {
  const svg = (texto, resto = "") => `<svg viewBox="0 0 1200 700" font-size="20"${resto}>${texto}</svg>`;
  assert.equal(anchoLegible(svg('<text font-size="18">a</text>'), 1200), 800);
  assert.equal(anchoLegible(svg('<style>text{font-size:16px}</style><text>a</text>'), 1200), 900);
  assert.equal(anchoLegible(svg("<text>a</text>"), 600), 720, "cuenta en las unidades del viewBox");
  assert.equal(anchoLegible(svg("<rect/>"), 1200), null, "sin texto no hay nada que ampliar");
  assert.equal(anchoLegible('<svg viewBox="0 0 9 9"><text>a</text></svg>', 9), null);
});

const md = new Marked(extensionesMedios);

test("las fórmulas salen armadas del build, en el renglón y aparte", () => {
  const html = md.parse("La energía es $E = mc^2$.\n\n$$\n\\frac{a}{b}\n$$\n\nY $$x$$ aparte en el párrafo.");
  assert.match(html, /<p>La energía es <span class="katex"><span class="katex-mathml"><math/);
  assert.match(html, /<math><mi>E<\/mi><mo>=<\/mo><mi>m<\/mi><msup><mi>c<\/mi><mn>2<\/mn><\/msup><\/math>/, "el MathML, sin el TeX ni el <mrow> de afuera");
  assert.match(html, /<div class="gufa-formula"><span class="katex-display">/);
  assert.match(html, /<p>Y <span class="katex-display">/);
});

test("el HTML de KaTeX pierde lo que no se ve ni se lee, y los estilos repetidos pasan a clases de la hoja", () => {
  const original = katex.renderToString("\\neg(A \\lor B) = M[xx]", { throwOnError: false, strict: "ignore", output: "htmlAndMathml" });
  const html = formula("\\neg(A \\lor B) = M[xx]", false);
  assert.ok(html.length < original.length * 0.7, `de ${original.length} a ${html.length} bytes`);
  for (const fuera of ["xmlns=", "<annotation", "<semantics>", 'stretchy="false"', 'style="height:1em;vertical-align:-0.25em;"']) assert.ok(!html.includes(fuera), fuera);
  assert.match(html, /<span class="mbin m0">∨<\/span>/, "el operador con su espacio a cada lado, en un solo elemento");
  assert.match(html, /<span class="mord mathnormal k[0-9a-z]+">M<\/span>/, "la corrección de itálica, como clase");
  // Las reglas de esas clases están en la hoja, con los mismos valores.
  const css = cssEstilosKatex();
  for (const estilo of ESTILOS_KATEX) assert.ok(css.includes(`{${estilo.replace(/;$/, "")}}`), estilo);
  assert.match(css, /\.katex \.m0\{margin-inline:0\.2222em\}/);
  // Un estilo que no está en la lista queda en línea, y el texto de la fórmula no cambia.
  assert.equal(compactarKatex('<span class="mord" style="margin-right:0.5em;">x</span>'), '<span class="mord" style="margin-right:0.5em;">x</span>');
  const texto = (h) => h.replace(/<[^>]+>/g, "");
  assert.equal(texto(html), texto(original).replace("\\neg(A \\lor B) = M[xx]", ""));
});

test("un precio, un $ escapado y el código quedan como están", () => {
  const html = md.parse("De $5 a $10. Esto \\$no\\$. `$a$`\n\n```\n$x$\n```");
  assert.doesNotMatch(html, /katex/);
  assert.match(html, /De \$5 a \$10\. Esto \$no\$\. <code>\$a\$<\/code>/);
});

test("un diagrama sale como SVG dentro de la página, con nombre, los colores del tema y sin pedir nada afuera", () => {
  const html = md.parse("```mermaid\nflowchart LR\n  accTitle: Dos pasos\n  accDescr: A lleva a B.\n  A --> B\n```");
  assert.match(html, /^<figure class="gufa-diagrama"[^>]*><svg id="gufa-diagrama-[0-9a-f]{10}" role="img" aria-label="Dos pasos\. A lleva a B\."/);
  assert.doesNotMatch(html, /@import|googleapis|accTitle|data-label/);
  assert.match(html, /var\(--tinta/);
  // Los ids del SVG llevan el del diagrama, y el estilo queda dentro de él: dos diagramas en la misma página no chocan.
  const id = /<svg id="([^"]+)"/.exec(html)[1];
  assert.match(html, new RegExp(`id="${id}-arrowhead"`));
  assert.match(html, new RegExp(`url\\(#${id}-arrowhead\\)`));
  assert.match(html, new RegExp(`#${id} text\\{font-family:inherit;\\}`));
  // Compacto: sin sangría ni comentarios, y las coordenadas con hasta cinco decimales.
  assert.doesNotMatch(html, />\s+<|\/\*/);
  assert.equal(compactarSvg('<svg viewBox="0 0 10.123456789 5"><polyline points="442.88749999999993,76.9 1,2"/>\n  <text x="3.1234567">π 3.14159265</text></svg>'), '<svg viewBox="0 0 10.12346 5"><polyline points="442.8875,76.9 1,2"/><text x="3.12346">π 3.14159265</text></svg>', "el texto que se lee no se toca");
  assert.doesNotMatch(html, /^\s*svg \{/m);
  assert.notEqual(id, /<svg id="([^"]+)"/.exec(diagrama("flowchart LR\n  accTitle: Otro\n  A --> C"))[1]);
});

test("en un diagrama, el texto no baja de 12 px y el secundario tiene el color del texto", () => {
  // Un diagrama entidad-relación tiene letra de 9 px: se muestra a 12/9 de su ancho, y la figura se desplaza si no entra.
  const html = diagrama("erDiagram\n  accTitle: Dos tablas\n  A ||--o{ B : tiene\n  A {\n    string nombre PK\n  }");
  const ancho = Number(/<svg\b[^>]*\swidth="([\d.]+)"/.exec(html)[1]);
  const minimo = Math.min(...[...html.matchAll(/font-size="([\d.]+)"/g)].map((m) => Number(m[1])));
  assert.ok(minimo < TEXTO_MINIMO, "el ejemplo tiene que traer letra chica");
  const mostrado = Number(/width:(\d+)px;max-width:none;height:auto/.exec(html)[1]);
  assert.ok((minimo * mostrado) / ancho >= TEXTO_MINIMO, `la letra se ve a ${(minimo * mostrado) / ancho} px`);
  assert.match(html, /^<figure class="gufa-diagrama" tabindex="0" style="overflow-x:auto">/);
  assert.doesNotMatch(html.match(/<text\b[^>]*>/g).join(""), /var\(--_text-(?:sec|muted|faint)\)/);
  assert.doesNotMatch(html, /@import|display=swap|wght@/, "nada queda de la fuente de afuera");
});

test("un diagrama que no se puede dibujar queda como código", () => {
  assert.match(md.parse("```mermaid\npie\n  \"a\": 1\n```"), /<pre><code class="language-mermaid">pie/);
});

test("el mismo Markdown en otro idioma arma lo mismo", () => {
  const dir = join(contenido, clase3);
  const es = conImagenes(md.parse(readFileSync(join(dir, "lectura.md"), "utf8")), dir, "lectura.md");
  const en = conImagenes(md.parse(readFileSync(join(dir, "lectura.en.md"), "utf8").replace(/^---[\s\S]*?---\n/, "")), dir, "lectura.md");
  for (const html of [es, en]) {
    assert.equal(html.match(/<img src="\/medios\/img\//g).length, 2);
    assert.equal(html.match(/<figure class="gufa-diagrama"/g).length, 1);
    assert.ok(html.match(/class="katex"/g).length >= 3);
  }
  assert.match(en, /aria-label="How a line is counted\./);
});
