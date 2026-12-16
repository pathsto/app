#!/usr/bin/env node
// El peso del sitio armado: cuánto pesa cada página HTML, qué la ocupa y el total del sitio. Falla si alguna página pasa
// el tope, así un cambio que la engorda (la barra lateral con todas las carreras, íconos repetidos en cada página) se ve
// en el CI antes de llegar a quien estudia con datos móviles.
//
// Uso: node tools/peso.mjs [--armar] [--dist <carpeta>] [--tope <KB>] [--pagina <ruta>]
//   --armar   corre antes npm run build (validador y sitio) y dice cuánto tardó
//   --dist    la carpeta del sitio armado (site/dist)
//   --tope    el tope por página, en KB de 1024 bytes, sin comprimir (también PESO_TOPE_KB). Ver TOPE_KB.
//   --pagina  la página a desglosar (por defecto, la clase más pesada)
// El peso es el del HTML sin comprimir: es el que crece con el contenido y con lo que se repite en cada página. Los
// archivos compartidos (CSS, JS, íconos) se bajan una vez y quedan en caché.
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { raiz } from "./carrera.mjs";

/**
 * El tope por página, en KB sin comprimir. La clase más pesada de hoy pesa unos 96 KB (casi todo, su contenido): 128 KB
 * deja lugar para clases más largas, y una barra con todas las carreras o íconos repetidos lo pasan enseguida.
 */
export const TOPE_KB = 128;

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;
const bytes = (s) => Buffer.byteLength(s, "utf8");

/** Lo que ocupa un elemento que empieza en la etiqueta de apertura que encuentra re (con su cierre balanceado). */
function elemento(html, re) {
  const m = re.exec(html);
  if (!m) return "";
  const tag = m[1];
  const abre = new RegExp(`<${tag}\\b|</${tag}>`, "g");
  abre.lastIndex = m.index + m[0].length;
  let nivel = 1;
  for (let x; (x = abre.exec(html)); ) {
    nivel += x[0].startsWith("</") ? -1 : 1;
    if (nivel === 0) return html.slice(m.index, x.index + x[0].length);
  }
  return html.slice(m.index);
}

const todos = (html, re) => [...html.matchAll(re)].map((m) => m[0]);

/**
 * Qué ocupa una página, en bytes. contenido: <main>; barra: la navegación de la carrera (dentro de <main>); encabezado y pie: los
 * del sitio; cabeza: <head>. Las demás son transversales (se superponen con las de arriba): iconos, los <svg> en línea
 * fuera del contenido (de la interfaz, no de la clase), con cuántos son; scripts y estilos en línea.
 */
export function desglose(html) {
  const main = elemento(html, /<(main)\b[^>]*>/);
  const fuera = html.replace(main, "");
  const iconos = todos(fuera, /<svg\b[\s\S]*?<\/svg>/g);
  return {
    total: bytes(html),
    contenido: bytes(main),
    // La navegación de la carrera y, en una clase o un desafío, la barra de contenidos de su materia.
    barra: bytes(elemento(html, /<(div) class="gufa-navegacion\b[^>]*>/)) + bytes(elemento(html, /<(nav) class="gufa-contenidos\b[^>]*>/)),
    encabezado: bytes(elemento(html, /<(header) class="encabezado\b[^>]*>/)),
    pie: bytes(elemento(html, /<(footer) class="gufa-pie\b[^>]*>/)),
    cabeza: bytes(elemento(html, /<(head)>/)),
    iconos: iconos.reduce((n, s) => n + bytes(s), 0),
    cantidadIconos: iconos.length,
    scripts: todos(html, /<script\b[\s\S]*?<\/script>/g).reduce((n, s) => n + bytes(s), 0),
    estilos: todos(html, /<style\b[\s\S]*?<\/style>/g).reduce((n, s) => n + bytes(s), 0),
  };
}

function archivos(dir) {
  return readdirSync(dir, { recursive: true })
    .map(String)
    .filter((f) => statSync(join(dir, f)).isFile());
}

/** Las páginas del sitio armado ({ ruta, bytes }, de la más pesada a la más liviana) y el total de todos sus archivos. */
export function medirSitio(dist) {
  const todosLosArchivos = archivos(dist);
  const total = todosLosArchivos.reduce((n, f) => n + statSync(join(dist, f)).size, 0);
  const paginas = todosLosArchivos
    .filter((f) => f.endsWith(".html"))
    .map((f) => ({ ruta: `/${f.split(sep).join("/").replace(/index\.html$/, "")}`, archivo: join(dist, f), bytes: statSync(join(dist, f)).size }))
    // Las redirecciones de las direcciones viejas son páginas mínimas: no cuentan.
    .filter((p) => !/<meta http-equiv="refresh"/.test(readFileSync(p.archivo, "utf8").slice(0, 600)))
    .sort((a, b) => b.bytes - a.bytes);
  return { total, archivos: todosLosArchivos.length, paginas, html: paginas.reduce((n, p) => n + p.bytes, 0) };
}

/** Las páginas que pasan el tope (en KB). */
export const pasadas = (paginas, topeKb = TOPE_KB) => paginas.filter((p) => p.bytes > topeKb * 1024);

/** Las líneas del desglose de una página, para el informe. */
export function lineasDesglose(d) {
  const fila = (nombre, b, extra = "") => `  ${nombre.padEnd(34)} ${kb(b).padStart(9)}${extra}`;
  return [
    fila("total", d.total),
    fila("contenido (<main>)", d.contenido),
    fila("navegación de la carrera", d.barra),
    fila("encabezado", d.encabezado),
    fila("pie", d.pie),
    fila("<head>", d.cabeza),
    fila("íconos SVG en línea fuera de <main>", d.iconos, ` (${d.cantidadIconos})`),
    fila("scripts en línea", d.scripts),
    fila("estilos en línea", d.estilos),
  ];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const valor = (nombre) => (args.includes(nombre) ? args[args.indexOf(nombre) + 1] : undefined);
  const dist = resolve(valor("--dist") ?? join(raiz, "site", "dist"));
  const tope = Number(valor("--tope") ?? process.env.PESO_TOPE_KB ?? TOPE_KB);
  let segundos = null;
  if (args.includes("--armar")) {
    const inicio = performance.now();
    execFileSync("npm", ["run", "build"], { cwd: raiz, stdio: "inherit" });
    segundos = (performance.now() - inicio) / 1000;
  }
  if (!existsSync(dist)) {
    console.error(`error: no está el sitio armado en ${dist}. Armalo con npm run build o pasá --armar.`);
    process.exit(1);
  }
  const sitio = medirSitio(dist);
  const clases = sitio.paginas.filter((p) => /\/materias\/[^/]+\/\d{2}\/$/.test(p.ruta));
  const elegida = valor("--pagina") ? sitio.paginas.find((p) => p.ruta === valor("--pagina")) : (clases[0] ?? sitio.paginas[0]);
  console.log("");
  if (segundos !== null) console.log(`Tiempo de armado (validador y sitio): ${segundos.toFixed(1)} s`);
  console.log(`Total del sitio: ${kb(sitio.total)} en ${sitio.archivos} archivos; ${sitio.paginas.length} páginas HTML, ${kb(sitio.html)} entre todas.`);
  console.log("Las más pesadas:");
  for (const p of sitio.paginas.slice(0, 5)) console.log(`  ${kb(p.bytes).padStart(9)}  ${p.ruta}`);
  if (elegida) {
    console.log(`Qué ocupa ${elegida.ruta}:`);
    for (const l of lineasDesglose(desglose(readFileSync(elegida.archivo, "utf8")))) console.log(l);
  }
  const pesadas = pasadas(sitio.paginas, tope);
  if (pesadas.length) {
    for (const p of pesadas) console.error(`error: ${p.ruta} pesa ${kb(p.bytes)}, más que el tope de ${tope} KB por página (${relative(raiz, p.archivo)})`);
    console.error("Mirá qué la ocupa con node tools/peso.mjs --pagina <ruta>; el tope está en tools/peso.mjs (TOPE_KB).");
    process.exit(1);
  }
  console.log(`Ninguna página pasa el tope de ${tope} KB.`);
}
