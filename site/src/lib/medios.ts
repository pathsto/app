// Lo del sitio para las fórmulas: dónde está la hoja de estilos de KaTeX y cuándo la necesita una página.
// Las fórmulas, los diagramas y las imágenes se arman en tools/medios.mjs, que comparte con el validador.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { cssEstilosKatex } from "../../../tools/medios.mjs";

/** La carpeta dist del paquete katex: la hoja de estilos y las fuentes. */
export const DIST_KATEX = join(dirname(createRequire(import.meta.url).resolve("katex/package.json")), "dist");
export const VERSION_KATEX: string = JSON.parse(readFileSync(join(DIST_KATEX, "..", "package.json"), "utf8")).version;

/**
 * La hoja de estilos de KaTeX como la sirve el sitio: solo con WOFF2, que entienden todos los navegadores de hoy, con
 * dos arreglos: una fórmula aparte muy larga se desplaza en vez de ensanchar la página en celu, y los SVG de KaTeX
 * (raíces, flechas) no toman el estilo que el sitio les pone a las imágenes del Markdown. Al final, las clases de los
 * estilos que KaTeX repetía en línea en cada fórmula (ESTILOS_KATEX, tools/medios.mjs).
 */
export const cssKatex = () =>
  readFileSync(join(DIST_KATEX, "katex.min.css"), "utf8").replace(/,\s*url\([^)]*\.woff\)\s*format\("woff"\)|,\s*url\([^)]*\.ttf\)\s*format\("truetype"\)/g, "") +
  "\n.katex-display{overflow-x:auto;overflow-y:hidden;padding-block:.25em}.gufa-md .katex svg{display:block;max-width:none}\n" +
  cssEstilosKatex() +
  "\n";

/** El nombre de la hoja: cambia con su contenido (la versión de KaTeX y las clases de arriba), así se puede guardar en caché para siempre. */
export const ARCHIVO_HOJA_KATEX = `katex-${createHash("sha256").update(cssKatex()).digest("hex").slice(0, 10)}.css`;

/** La dirección de la hoja de estilos. Las fuentes van al lado, en fonts/ (la hoja las pide con una dirección relativa). */
export const HOJA_KATEX = `/medios/katex/${VERSION_KATEX}/${ARCHIVO_HOJA_KATEX}`;

/** Si la página tiene alguna fórmula, le suma en el <head> el link a la hoja de estilos de KaTeX. Si no, la deja igual. */
export function conHojaDeFormulas(html: string): string {
  if (!/class=\\?["']katex[\s"'\\]/.test(html) || html.includes(HOJA_KATEX)) return html;
  return html.replace(/<\/head>/i, `<link rel="stylesheet" href="${HOJA_KATEX}"></head>`);
}
