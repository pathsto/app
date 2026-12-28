// Imágenes, fórmulas y diagramas en el Markdown del material: lo que comparten el validador y el sitio.
// Todo se resuelve al armar el sitio, sin JavaScript en el navegador:
// - Fórmulas en LaTeX, $…$ en el renglón y $$…$$ aparte, convertidas con KaTeX a HTML y MathML. La página con fórmulas
//   carga la hoja de estilos de KaTeX (site/src/middleware.ts); las demás, no.
// - Diagramas en bloques ```mermaid, convertidos a SVG con beautiful-mermaid, que entiende la sintaxis de Mermaid y dibuja
//   sin navegador (Mermaid necesita uno sin cabeza para medir el texto: demasiado pesado para el build en Docker).
//   El texto alternativo sale de accTitle y accDescr, como en Mermaid.
// - Imágenes de la carpeta de la clase (o del desafío), con texto alternativo obligatorio y un tope de tamaño. El sitio
//   las sirve con un nombre que sale de su contenido, en WebP las que no son SVG, con medidas y carga diferida.
// Detalle para quien escribe: docs/medios.md.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, resolve, relative, dirname, extname, sep, isAbsolute } from "node:path";
import { Marked } from "marked";
import katex from "katex";
import { renderMermaidSVG } from "beautiful-mermaid";
import { carpetaTramos } from "./formato.mjs";
import { conTodoALaVista } from "./marcas.mjs";

/** Los formatos que se aceptan y su tipo. Otros (GIF, BMP, TIFF) pesan de más para lo que muestran. */
export const FORMATOS_IMAGEN = { ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml" };
/** Tope por archivo de imagen, en KB. Una foto en WebP de 1440 px de ancho entra con holgura; un PNG que no, conviene pasarlo a WebP. */
export const TOPE_IMAGEN_KB = 300;
/** Ancho máximo con el que se sirve una imagen que no es SVG: la columna de lectura, al doble para pantallas densas. */
export const ANCHO_MAXIMO = 1440;
/** El tamaño de letra más chico, en px, con que se muestra el texto de un diagrama. */
export const TEXTO_MINIMO = 12;
/** Dónde sirve el sitio las imágenes y la hoja de estilos de KaTeX (una dirección reservada: ninguna carrera puede llamarse así). */
export const DIR_MEDIOS = "medios";

// --- Fórmulas

const OPCIONES_KATEX = { throwOnError: false, strict: "ignore", output: "htmlAndMathml" };

// $$…$$ como bloque: al principio de un renglón, en uno o en varios.
const FORMULA_BLOQUE = /^ {0,3}\$\$([\s\S]+?)\$\$[ \t]*(?:\n+|$)/;
// $$…$$ dentro de un párrafo se muestra aparte; $…$, en el renglón. Como en Pandoc, para no tomar precios por fórmulas
// («de $5 a $10»): sin espacio después del primer $ ni antes del segundo, y el segundo no va seguido de un número. Una
// fórmula en el renglón no cruza un código (`…`) ni un \$, que es un signo de pesos escrito a propósito.
const FORMULA_EN_LINEA = /^\$\$((?:\\[^$]|[^\\$`])+?)\$\$|^\$(?![\s$])((?:\\[^$]|[^\\$\n`])+?)(?<!\s)\$(?!\d)/;

/**
 * Los estilos en línea que KaTeX repite en casi cada fórmula: los espacios entre símbolos (mspace), las correcciones de
 * itálica de las letras más usadas (mord) y la altura de los renglones más comunes (katex-strut). Cada uno pasa a una
 * clase corta de la hoja de estilos de KaTeX que sirve el sitio (cssKatex, en site/src/lib/medios.ts), que se baja una
 * vez y queda en caché: la fórmula se ve igual y pesa menos en cada página. Los que no están acá quedan en línea.
 */
export const ESTILOS_KATEX = [
  "margin-right:0.2222em;",
  "margin-right:0.2778em;",
  "margin-right:0.1667em;",
  "height:0.6833em;",
  "height:1em;vertical-align:-0.25em;",
  "height:0.6444em;",
  "height:0.4306em;",
  "height:0.6944em;",
  "height:0.75em;vertical-align:-0.1944em;",
  "height:0.625em;vertical-align:-0.1944em;",
  "height:0.8889em;vertical-align:-0.1944em;",
  "height:0.8778em;vertical-align:-0.1944em;",
  "height:0.7278em;vertical-align:-0.0833em;",
  "height:0.7667em;vertical-align:-0.0833em;",
  "height:0.8141em;",
  "margin-right:0.0502em;",
  "margin-right:0.0576em;",
  "margin-right:0.0715em;",
  "margin-right:0.1389em;",
  "margin-right:0.109em;",
  "margin-right:0.0785em;",
  "margin-right:0.0359em;",
  "margin-right:0.0077em;",
  "margin-right:0.0278em;",
  // Subíndices, superíndices y fracciones: la altura de la columna (vlist), su puntal (pstrut), dónde va cada pedazo
  // (top) y el grosor de la raya de la fracción. Constantes de KaTeX, iguales en todas las fórmulas.
  "height:2.7em;",
  "height:3em;",
  "top:-3.063em;margin-right:0.05em;",
  "top:-2.55em;margin-left:0em;margin-right:0.05em;",
  "top:-3.113em;margin-right:0.05em;",
  "top:-2.655em;",
  "top:-3.394em;",
  "top:-3.23em;",
  "top:-3em;",
  "height:0.15em;",
  "border-bottom-width:0.04em;",
  "height:0.8389em;vertical-align:-0.1944em;",
  "height:0.7651em;vertical-align:-0.15em;",
  "height:1.1901em;vertical-align:-0.345em;",
  "height:0.6667em;vertical-align:-0.0833em;",
  "height:0.1514em;",
  "height:0.3361em;",
  "height:0.8451em;",
  "height:0.345em;",
  "margin-right:0.1076em;",
];
const CLASE_ESTILO = new Map(ESTILOS_KATEX.map((estilo, i) => [estilo, `k${i.toString(36)}`]));
/**
 * Un operador o una relación con el mismo espacio a cada lado (« ∧ », « = ») KaTeX lo arma con tres elementos: un mspace,
 * el símbolo y otro mspace. Con los espacios de ESTILOS_KATEX (los tres primeros), queda uno: el símbolo con ese margen a
 * los dos lados (m0, m1, m2), que ocupa lo mismo.
 */
const ESPACIOS_A_LOS_LADOS = ESTILOS_KATEX.slice(0, 3);
/** Las reglas de esas clases, para la hoja de estilos de KaTeX. */
export const cssEstilosKatex = () =>
  ESTILOS_KATEX.map((estilo, i) => `.katex .k${i.toString(36)}{${estilo.replace(/;$/, "")}}`).join("") +
  ESPACIOS_A_LOS_LADOS.map((estilo, i) => `.katex .m${i}{margin-inline:${estilo.match(/:(.*);/)[1]}}`).join("");

/**
 * El HTML de KaTeX sin lo que no cambia nada en la pantalla ni en el lector: el xmlns de <math> (en HTML el navegador ya
 * lo pone en MathML), el TeX original que KaTeX guarda en <annotation> (no se muestra ni se lee), el <mrow> que envuelve
 * todo (<math> ya agrupa), stretchy="false" (el MathML no se ve: lo leen el lector de pantalla y «Escuchar») y los
 * estilos repetidos, pasados a clases (ESTILOS_KATEX, ESPACIOS_A_LOS_LADOS). Una clase con muchas fórmulas pesaba en
 * esto casi la mitad de la página.
 */
export const compactarKatex = (html) =>
  html
    .replaceAll(' xmlns="http://www.w3.org/1998/Math/MathML"', "")
    .replace(/<semantics>([\s\S]*?)<annotation encoding="application\/x-tex">[^<]*<\/annotation><\/semantics>/g, "$1")
    .replace(/<math([^>]*)><mrow>([\s\S]*?)<\/mrow><\/math>/g, (todo, atributos, dentro) => (equilibrado(dentro) ? `<math${atributos}>${dentro}</math>` : todo))
    .replaceAll(' stretchy="false"', "")
    .replace(/ class="(mspace|katex-strut|mord(?: [a-z]+)*|vlist|pstrut|frac-line)" style="([^"]*)"/g, (todo, clase, estilo) => (CLASE_ESTILO.has(estilo) ? ` class="${clase} ${CLASE_ESTILO.get(estilo)}"` : todo))
    .replace(/<span style="([^"]*)">/g, (todo, estilo) => (CLASE_ESTILO.has(estilo) ? `<span class="${CLASE_ESTILO.get(estilo)}">` : todo))
    .replace(/<span class="mspace k([0-2])"><\/span><span class="(mbin|mrel)">([^<]*)<\/span><span class="mspace k\1"><\/span>/g, '<span class="$2 m$1">$3</span>');

/** Si las etiquetas mrow de un pedazo de MathML abren y cierran parejas (para sacar la de afuera sin romper nada). */
function equilibrado(mathml) {
  let nivel = 0;
  for (const [etiqueta] of mathml.matchAll(/<\/?mrow\b/g)) {
    nivel += etiqueta.startsWith("</") ? -1 : 1;
    if (nivel < 0) return false;
  }
  return nivel === 0;
}

/** La fórmula como HTML de KaTeX (con MathML para los lectores de pantalla). */
export const formula = (tex, aparte) => compactarKatex(katex.renderToString(tex.trim(), { ...OPCIONES_KATEX, displayMode: aparte }));

// --- Diagramas

const DIAGRAMA = /^ {0,3}(`{3,}|~{3,})[ \t]*mermaid\b[^\n]*\n([\s\S]*?)(?:\n {0,3}\1[`~]*[ \t]*(?:\n+|$)|$)/;

/** Separa accTitle y accDescr (el texto alternativo, como en Mermaid) del resto del diagrama. */
export function accesibilidadDeDiagrama(fuente) {
  let titulo = "";
  let descripcion = "";
  const sinAcc = fuente
    .replace(/^[ \t]*accDescr[ \t]*\{([\s\S]*?)\}[ \t]*$/m, (_, d) => ((descripcion = d.trim().replace(/\s+/g, " ")), ""))
    .replace(/^[ \t]*accTitle[ \t]*:(.*)$/m, (_, t) => ((titulo = t.trim()), ""))
    .replace(/^[ \t]*accDescr[ \t]*:(.*)$/m, (_, d) => ((descripcion = d.trim()), ""));
  return { titulo, descripcion, fuente: sinAcc };
}

const atributo = (t) => t.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const huella = (datos, largo = 16) => createHash("sha256").update(datos).digest("hex").slice(0, largo);

/**
 * El diagrama como SVG listo para ir dentro de la página: con los colores del tema (claro u oscuro, siguen a Starlight),
 * la letra de la página, sin pedir fuentes afuera, con ids propios (para que dos diagramas no choquen) y con nombre para
 * los lectores de pantalla. Tira un error si Mermaid no lo entiende.
 */
export function diagrama(fuenteCompleta) {
  const { titulo, descripcion, fuente } = accesibilidadDeDiagrama(fuenteCompleta);
  const svg = renderMermaidSVG(fuente, { bg: "var(--fondo, #fff)", fg: "var(--tinta, #27272a)", transparent: true });
  const id = `gufa-diagrama-${huella(fuenteCompleta, 10)}`;
  const ids = new Set([...svg.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  let limpio = svg
    .replace(/^[ \t]*@import\b.*\n?/gm, "") // la fuente de Google Fonts: ni pedidos afuera ni rastro de quien lee
    .replace(/^([ \t]*)text \{[^}]*\}/m, `$1#${id} text { font-family: inherit; }`)
    .replace(/^([ \t]*)svg \{/m, `$1#${id} {`)
    .replace(/\sdata-[a-z-]+="[^"]*"/g, "");
  for (const x of ids) limpio = limpio.replaceAll(`id="${x}"`, `id="${id}-${x}"`).replaceAll(`url(#${x})`, `url(#${id}-${x})`).replaceAll(`href="#${x}"`, `href="#${id}-${x}"`);
  // El texto secundario (etiquetas de las flechas, notas, tipos) va con el color del texto y no con una mezcla con el
  // fondo, que no llega a contraste 4,5:1 ni en claro ni en oscuro.
  limpio = limpio.replace(/(<text\b[^>]*\sfill=")var\(--_text-(?:sec|muted|faint)\)"/g, '$1var(--_text)"');
  // La letra más chica del diagrama no baja de TEXTO_MINIMO px: el SVG se muestra a ese ancho y, si no entra en la
  // columna (en celu), se desplaza de costado en vez de achicarse.
  const tamanos = [...limpio.matchAll(/font-size="([\d.]+)"/g)].map((m) => Number(m[1]));
  const escala = Math.max(1, TEXTO_MINIMO / Math.min(TEXTO_MINIMO, ...tamanos));
  const ancho = Math.ceil(Number(/^<svg\b[^>]*\swidth="([\d.]+)"/.exec(limpio)?.[1] ?? 0) * escala);
  const nombre = [titulo, descripcion].filter(Boolean).join(". ");
  limpio = limpio.replace(/^<svg\b/, `<svg id="${id}" role="img"${nombre ? ` aria-label="${atributo(nombre)}"` : ""}`);
  if (ancho) limpio = limpio.replace(/^(<svg\b[^>]*\sstyle=")([^"]*)"/, `$1$2;width:${ancho}px;max-width:none;height:auto"`);
  return `<figure class="gufa-diagrama" tabindex="0" style="overflow-x:auto">${compactarSvg(limpio.trim())}</figure>\n`;
}

/** Los atributos de geometría de un diagrama: posiciones, medidas, recorridos. */
const GEOMETRIA = /(\s(?:points|x|y|x1|y1|x2|y2|cx|cy|r|rx|ry|width|height|dx|dy|d|transform|viewBox|refX|refY|markerWidth|markerHeight)=")([^"]*)"/g;
/** Un número con más de cinco decimales. */
const DECIMALES_DE_MAS = /-?\d+\.\d{6,}/g;

/**
 * El SVG de un diagrama sin lo que no se ve: beautiful-mermaid escribe las coordenadas con hasta 16 decimales
 * (442.88749999999993) y sangra cada elemento. Las coordenadas van con cinco decimales, sin los espacios entre
 * etiquetas (los <text> no llevan <tspan>, así que no se junta nada que se lea) y la hoja de estilos de adentro, sin
 * comentarios ni sangría: un 14 % menos, y los 18 diagramas de los repos se ven igual, píxel a píxel en Chromium. Con dos
 * o tres decimales ya cambia el suavizado de algunos bordes y letras.
 */
export function compactarSvg(svg) {
  const redondear = (n) => String(Math.round(Number(n) * 1e5) / 1e5);
  return svg
    .replace(GEOMETRIA, (_, atributo, valor) => `${atributo}${valor.replace(DECIMALES_DE_MAS, redondear)}"`)
    .replace(/<style>([\s\S]*?)<\/style>/g, (_, css) => `<style>${css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ").replace(/\s*([{};:,])\s*/g, "$1").trim()}</style>`)
    .replace(/>\s+</g, "><")
    .replace(/\s+\/>/g, "/>");
}

// Dónde puede empezar un bloque: después de un salto de renglón (marked pregunta desde el segundo carácter del texto que
// le queda, que puede estar en medio de un renglón).
const desdeRenglon = (src, patron) => {
  const m = patron.exec(src);
  return m ? m.index + 1 : undefined;
};

/** Las extensiones de marked: fórmulas y diagramas. Se suman con marked.use(extensionesMedios). */
export const extensionesMedios = {
  extensions: [
    {
      name: "diagrama",
      level: "block",
      start: (src) => desdeRenglon(src, /\n {0,3}(?:`{3,}|~{3,})[ \t]*mermaid\b/),
      tokenizer(src) {
        const m = DIAGRAMA.exec(src);
        if (m) return { type: "diagrama", raw: m[0], text: m[2] };
      },
      renderer(token) {
        try {
          return diagrama(token.text);
        } catch {
          // El validador ya avisó; queda como código.
          return `<pre><code class="language-mermaid">${token.text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}\n</code></pre>\n`;
        }
      },
    },
    {
      name: "formulaBloque",
      level: "block",
      start: (src) => desdeRenglon(src, /\n {0,3}\$\$/),
      tokenizer(src) {
        const m = FORMULA_BLOQUE.exec(src);
        if (m) return { type: "formulaBloque", raw: m[0], text: m[1] };
      },
      renderer: (token) => `<div class="gufa-formula">${formula(token.text, true)}</div>\n`,
    },
    {
      name: "formula",
      level: "inline",
      start: (src) => {
        const i = src.indexOf("$");
        return i < 0 ? undefined : i;
      },
      tokenizer(src) {
        const m = FORMULA_EN_LINEA.exec(src);
        if (m) return { type: "formula", raw: m[0], text: m[1] ?? m[2], aparte: m[1] !== undefined };
      },
      renderer: (token) => formula(token.text, token.aparte),
    },
  ],
};

// --- Imágenes

const esArchivo = (ruta) => existsSync(ruta) && statSync(ruta).isFile();

/** Ancho y alto de una imagen, leídos de su cabecera (sin decodificarla). null si no se pueden leer. */
export function medidas(datos, ext) {
  try {
    if (ext === ".png") {
      if (datos.toString("ascii", 1, 4) !== "PNG" || datos.toString("ascii", 12, 16) !== "IHDR") return null;
      return { ancho: datos.readUInt32BE(16), alto: datos.readUInt32BE(20) };
    }
    if (ext === ".webp") {
      if (datos.toString("ascii", 0, 4) !== "RIFF" || datos.toString("ascii", 8, 12) !== "WEBP") return null;
      const trozo = datos.toString("ascii", 12, 16);
      if (trozo === "VP8 ") return { ancho: datos.readUInt16LE(26) & 0x3fff, alto: datos.readUInt16LE(28) & 0x3fff };
      if (trozo === "VP8L") {
        const b = datos.readUInt32LE(21);
        return { ancho: (b & 0x3fff) + 1, alto: ((b >> 14) & 0x3fff) + 1 };
      }
      if (trozo === "VP8X") return { ancho: datos.readUIntLE(24, 3) + 1, alto: datos.readUIntLE(27, 3) + 1 };
      return null;
    }
    if (ext === ".jpg" || ext === ".jpeg") {
      if (datos[0] !== 0xff || datos[1] !== 0xd8) return null;
      let i = 2;
      while (i + 9 < datos.length) {
        if (datos[i] !== 0xff) return null;
        const marca = datos[i + 1];
        if (marca >= 0xc0 && marca <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marca)) return { ancho: datos.readUInt16BE(i + 7), alto: datos.readUInt16BE(i + 5) };
        i += 2 + datos.readUInt16BE(i + 2);
      }
      return null;
    }
    if (ext === ".svg") {
      const svg = /<svg\b[^>]*>/i.exec(datos.toString("utf8"))?.[0];
      if (!svg) return null;
      const num = (nombre) => {
        const v = new RegExp(`\\s${nombre}\\s*=\\s*["']\\s*([\\d.]+)\\s*(px)?\\s*["']`, "i").exec(svg);
        return v ? Number(v[1]) : null;
      };
      const [ancho, alto] = [num("width"), num("height")];
      if (ancho && alto) return { ancho: Math.round(ancho), alto: Math.round(alto) };
      const caja = /\sviewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*["']/i.exec(svg);
      if (caja && Number(caja[1]) > 0 && Number(caja[2]) > 0) return { ancho: Math.round(Number(caja[1])), alto: Math.round(Number(caja[2])) };
      return null;
    }
  } catch {
    return null;
  }
  return null;
}

// Las entidades de XML (&#106;, &#x6A;, &colon;…) se leen como el carácter que son, para que no escondan nada.
const ENTIDADES = { colon: ":", tab: "\t", newline: "\n", lt: "<", gt: ">", amp: "&", quot: '"', apos: "'", sol: "/", lpar: "(", rpar: ")" };
const sinEntidades = (t) =>
  t.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));?/gi, (todo, hex, dec, nombre) => {
    if (hex || dec) {
      const n = parseInt(hex ?? dec, hex ? 16 : 10);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
    }
    return ENTIDADES[nombre.toLowerCase()] ?? todo;
  });

/**
 * Lo que un SVG no puede traer: se sirve desde el mismo origen que el sitio, y abierto solo correría su código. Se mira
 * cada elemento y cada atributo sin importar su prefijo de espacio de nombres (svg:script, xlink:href, ev:onclick), y las
 * direcciones con las entidades ya leídas y sin espacios ni caracteres de control en el medio (java&#x09;script:).
 */
export function riesgosDeSvg(texto) {
  const riesgos = [];
  const pre = "(?:[\\w.-]+:)?"; // un prefijo de espacio de nombres, si hay
  const elemento = (nombre) => new RegExp(`<\\s*${pre}${nombre}(?=[\\s/>])`, "i");
  if (elemento("script").test(texto)) riesgos.push("trae un elemento script");
  if (elemento("foreignObject").test(texto)) riesgos.push("trae un elemento foreignObject");
  if (elemento("(?:handler|listener)").test(texto)) riesgos.push("trae un elemento handler o listener (código que corre con un evento)");
  if (new RegExp(`[\\s"'/]${pre}on[a-z]+\\s*=`, "i").test(texto)) riesgos.push("trae atributos on… (código que corre al tocarlo)");
  const leido = sinEntidades(texto).replace(/[\u0000-\u0020\u007f-\u009f\u00ad\u200b-\u200f\u2028\u2029\ufeff]+/g, "");
  if (/(?:java|vb)script:/i.test(leido)) riesgos.push("trae un link javascript:");
  if (/data:text\/html/i.test(leido)) riesgos.push("trae un link data:text/html");
  if (/(?:href|src)=["'](?:https?:)?\/\//i.test(leido) || /@import|url\(["']?(?:https?:)?\/\//i.test(leido)) riesgos.push("pide algo a otro sitio");
  return riesgos;
}

/**
 * Cómo sirve el sitio una imagen: su dirección (un nombre que sale del contenido, así se puede guardar en caché para
 * siempre), el formato de salida y las medidas con que se muestra. Las que no son SVG salen en WebP y, si son más anchas
 * que ANCHO_MAXIMO, achicadas a ese ancho. null si no es una imagen que se pueda servir.
 */
export function imagenServida(ruta) {
  const ext = extname(ruta).toLowerCase();
  if (!FORMATOS_IMAGEN[ext] || !esArchivo(ruta)) return null;
  const datos = readFileSync(ruta);
  const m = medidas(datos, ext);
  const salida = ext === ".svg" ? "svg" : "webp";
  const nombre = `${huella(datos)}.${salida}`;
  let medidasSalida = m;
  if (m && salida === "webp" && m.ancho > ANCHO_MAXIMO) medidasSalida = { ancho: ANCHO_MAXIMO, alto: Math.round((m.alto * ANCHO_MAXIMO) / m.ancho) };
  return { nombre, url: `/${DIR_MEDIOS}/img/${nombre}`, ext, salida, ...(medidasSalida ?? {}) };
}

/**
 * El ancho, en px, con que la letra más chica de un SVG llega a TEXTO_MINIMO: en una columna más angosta, el sitio ofrece
 * verlo aparte a tamaño natural (conAmpliar, en site/src/lib/lectura.ts). null si no tiene texto o no dice su tamaño.
 */
export function anchoLegible(svg, ancho) {
  if (!ancho || !/<text\b/i.test(svg)) return null;
  const caja = /\sviewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)/i.exec(svg);
  const tamanos = [...svg.matchAll(/font-size\s*[=:]\s*["']?\s*([\d.]+)(?:px)?\s*(?=["';}])/gi)].map((m) => Number(m[1])).filter((n) => n > 0);
  return tamanos.length ? Math.ceil(((Number(caja?.[1]) || ancho) * TEXTO_MINIMO) / Math.min(...tamanos)) : null;
}

const atributoDe = (attrs, nombre) => {
  const m = new RegExp(`\\s${nombre}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(attrs);
  return m ? (m[1] ?? m[2]) : null;
};
const desescapar = (t) => t.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const esExterna = (src) => /^(?:[a-z][a-z0-9+.-]*:|\/\/|\/)/i.test(src);

/** La ruta de una imagen del Markdown en el disco, si queda dentro de la carpeta raiz (la de la clase o el desafío). */
export function rutaDeImagen(src, dirArchivo, raiz) {
  if (esExterna(src)) return null;
  let limpio = src.split(/[?#]/)[0];
  try {
    limpio = decodeURIComponent(limpio);
  } catch {}
  const ruta = resolve(dirArchivo, limpio);
  const rel = relative(resolve(raiz), ruta);
  if (!rel || rel.startsWith("..") || isAbsolute(rel) || rel.split(sep).includes("..")) return null;
  return ruta;
}

/**
 * Pasa las imágenes del HTML de un Markdown a las que sirve el sitio: dirección propia, ancho y alto (así la página no
 * salta al cargarlas) y carga diferida. archivo es la ruta del Markdown dentro de raiz, la carpeta de la clase o del
 * desafío: una imagen fuera de esa carpeta, o que no existe, queda como estaba (el validador ya lo marcó). Un SVG con
 * texto lleva además data-ampliar, el ancho desde el que se lee (anchoLegible).
 */
export function conImagenes(html, raiz, archivo) {
  const dirArchivo = dirname(join(raiz, archivo));
  return html.replace(/<img\b([^>]*?)\s*\/?>/gi, (todo, attrs) => {
    const src = atributoDe(attrs, "src");
    if (src === null) return todo;
    const ruta = rutaDeImagen(desescapar(src), dirArchivo, raiz);
    const img = ruta && imagenServida(ruta);
    if (!img) return todo;
    const resto = attrs.replace(/\s(?:src|width|height|loading|decoding)\s*=\s*(?:"[^"]*"|'[^']*')/gi, "");
    const medidasAttrs = img.ancho ? ` width="${img.ancho}" height="${img.alto}"` : "";
    const legible = img.salida === "svg" && anchoLegible(readFileSync(ruta, "utf8"), img.ancho);
    return `<img src="${img.url}"${resto}${medidasAttrs}${legible ? ` data-ampliar="${legible}"` : ""} loading="lazy" decoding="async">`;
  });
}

/** Todas las imágenes de las carpetas de clases y desafíos de unas carreras o bases, por el nombre con que se sirven. */
export function imagenesDeContenido(dirs) {
  const porNombre = new Map();
  for (const dir of dirs) {
    const dirMaterias = join(dir, carpetaTramos(dir));
    if (!existsSync(dirMaterias)) continue;
    for (const m of readdirSync(dirMaterias)) {
      for (const tipo of ["clases", "desafios"]) {
        const d = join(dirMaterias, m, tipo);
        if (!existsSync(d) || !statSync(d).isDirectory()) continue;
        for (const f of readdirSync(d, { recursive: true }).map(String)) {
          const img = FORMATOS_IMAGEN[extname(f).toLowerCase()] ? imagenServida(join(d, f)) : null;
          if (img && !porNombre.has(img.nombre)) porNombre.set(img.nombre, { ...img, ruta: join(d, f) });
        }
      }
    }
  }
  return porNombre;
}

// --- Validación

const lexer = new Marked(extensionesMedios);

/** Las imágenes, fórmulas y diagramas de un Markdown, en el orden en que aparecen. */
export function mediosDeMarkdown(texto) {
  const imagenes = [];
  const formulas = [];
  const diagramas = [];
  const html = [];
  lexer.walkTokens(lexer.lexer(texto), (t) => {
    if (t.type === "image") imagenes.push({ src: t.href, alt: t.text });
    else if (t.type === "formula" || t.type === "formulaBloque") formulas.push({ tex: t.text, aparte: t.type === "formulaBloque" || t.aparte });
    else if (t.type === "diagrama") diagramas.push({ fuente: t.text });
    else if (t.type === "code" && /^mermaid\b/i.test(t.lang ?? "")) diagramas.push({ fuente: t.text });
    else if (t.type === "html") html.push(t.raw);
  });
  for (const bloque of html) {
    for (const [, attrs] of bloque.matchAll(/<img\b([^>]*)>/gi)) imagenes.push({ src: atributoDe(attrs, "src") ?? "", alt: atributoDe(attrs, "alt"), html: true });
  }
  return { imagenes, formulas, diagramas };
}

const corto = (t, n = 60) => {
  const una = t.trim().replace(/\s+/g, " ");
  return una.length > n ? `${una.slice(0, n - 1)}…` : una;
};

/**
 * Revisa las imágenes, fórmulas y diagramas de los Markdown de una carpeta (una clase o un desafío), traducciones
 * incluidas: errores (lo que el sitio no puede mostrar bien) y avisos. Las imágenes tienen que estar en la carpeta, en un
 * formato liviano, con texto alternativo y hasta TOPE_IMAGEN_KB; las fórmulas, ser LaTeX que KaTeX entienda; los
 * diagramas, Mermaid que se pueda dibujar sin navegador y con texto alternativo (accTitle o accDescr).
 */
export function revisarMedios(raiz) {
  const errores = [];
  const avisos = [];
  const usadas = new Set();
  const archivos = readdirSync(raiz, { recursive: true }).map(String);
  for (const archivo of archivos.filter((f) => f.endsWith(".md"))) {
    const rutaMd = join(raiz, archivo);
    if (!esArchivo(rutaMd)) continue;
    const { imagenes, formulas, diagramas } = mediosDeMarkdown(conTodoALaVista(readFileSync(rutaMd, "utf8")));
    for (const { src, alt } of imagenes) {
      const quien = `${rutaMd}: la imagen ${src || "(sin dirección)"}`;
      if (!alt || !alt.trim()) errores.push(`${quien} no tiene texto alternativo: escribí qué muestra entre los corchetes, ![qué muestra](${src})`);
      if (esExterna(src)) {
        errores.push(`${quien} no está en el repo: las imágenes van en la carpeta de la clase, para que el sitio las sirva sin pedir nada a otro sitio`);
        continue;
      }
      const ruta = rutaDeImagen(src, dirname(rutaMd), raiz);
      if (!ruta) {
        errores.push(`${quien} queda fuera de la carpeta ${raiz}: las imágenes van junto a la clase`);
        continue;
      }
      const ext = extname(ruta).toLowerCase();
      if (!FORMATOS_IMAGEN[ext]) {
        errores.push(`${quien} es ${ext || "un archivo sin extensión"}: los formatos que se aceptan son ${Object.keys(FORMATOS_IMAGEN).join(", ")}`);
        continue;
      }
      if (!esArchivo(ruta)) {
        errores.push(`${quien} no existe`);
        continue;
      }
      usadas.add(ruta);
    }
    for (const { tex, aparte } of formulas) {
      try {
        katex.renderToString(tex.trim(), { ...OPCIONES_KATEX, throwOnError: true, displayMode: aparte });
      } catch (e) {
        errores.push(`${rutaMd}: la fórmula ${corto(tex)} no es LaTeX que KaTeX entienda (${String(e.message).replace(/^KaTeX parse error: /, "")})`);
      }
    }
    for (const { fuente } of diagramas) {
      const { titulo, descripcion } = accesibilidadDeDiagrama(fuente);
      const primera = corto(fuente.split("\n").find((l) => l.trim() && !/^\s*(?:acc|%%)/.test(l)) ?? fuente);
      try {
        diagrama(fuente);
      } catch (e) {
        errores.push(`${rutaMd}: el diagrama que empieza con «${primera}» no se puede dibujar (${e.message}). Se aceptan los tipos de Mermaid flowchart, stateDiagram, sequenceDiagram, classDiagram, erDiagram y xychart`);
        continue;
      }
      if (!titulo && !descripcion) errores.push(`${rutaMd}: el diagrama que empieza con «${primera}» no tiene texto alternativo: sumá un renglón accTitle: … o accDescr: … que diga qué muestra`);
    }
  }
  // Las imágenes: tamaño, medidas y, en un SVG, que no traiga código. También las que ningún Markdown usa: el sitio no las sirve.
  for (const f of archivos) {
    const ruta = join(raiz, f);
    const ext = extname(f).toLowerCase();
    if (!FORMATOS_IMAGEN[ext] || !esArchivo(ruta)) continue;
    const datos = readFileSync(ruta);
    const kb = Math.ceil(datos.length / 1024);
    if (kb > TOPE_IMAGEN_KB) errores.push(`${ruta}: pesa ${kb} KB y el tope es ${TOPE_IMAGEN_KB} KB. Pasala a WebP o achicala (con ${ANCHO_MAXIMO} px de ancho alcanza)`);
    const m = medidas(datos, ext);
    if (!m) errores.push(`${ruta}: no se pueden leer sus medidas${ext === ".svg" ? " (un SVG tiene que decir viewBox, o width y height)" : "; ¿el archivo está bien?"}, y el sitio las necesita para reservarle el lugar`);
    if (ext === ".svg") for (const r of riesgosDeSvg(datos.toString("utf8"))) errores.push(`${ruta}: el SVG ${r}; se sirve desde el sitio y no puede traer código ni pedir cosas afuera`);
    if (!usadas.has(ruta)) avisos.push(`${ruta}: ningún Markdown de la carpeta la usa`);
  }
  return { errores, avisos };
}
