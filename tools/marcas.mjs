// Las instrucciones que cambian con los niveles (docs/formato.md): un pedazo de Markdown que se muestra solo en un camino con los
// niveles prendidos, o solo en uno con los niveles apagados. Van en los textos de la evaluación de un tramo y en los de sus desafíos.
//
//   <!-- con-niveles texto -->                      solo con los niveles prendidos. En GitHub no se ve.
//   <!-- sin-niveles -->texto<!-- /sin-niveles -->  solo con los niveles apagados. En GitHub se ve.
//
// Se resuelven en el texto, antes de convertirlo: lo que se muestra y lo que se copia salen sin marcas. Un texto sin marcas queda
// como está, byte por byte. Lo usan el validador, el sitio y los tests.
import { Marked } from "marked";
import { CASILLA, estructuraDeLista, partesDeCasos } from "./casos.mjs";

/** Un comentario que quiere ser una marca, esté bien escrito o no. */
const PARECE = /^\s*\/?\s*(?:con|sin)[\s_-]*niveles/i;
/** Lo que queda en el lugar de una marca mientras se resuelve. */
const HUECO = "\u0000";
/** Algo que quedaría a la vista si no se resuelve: una marca, o su nombre suelto porque el comentario está mal escrito. */
const NOMBRADA = /<!--\s*\/?\s*(?:con|sin)[\s_-]*niveles|(?<![\w-])\/?(?:con|sin)-niveles(?![\w-])/i;
export const nombraMarcas = (texto) => NOMBRADA.test(texto);

const COMO = "van <!-- con-niveles texto --> o <!-- sin-niveles -->texto<!-- /sin-niveles -->";

/**
 * Las marcas de un Markdown, en orden: { tipo: "con" | "sin", inicio, fin, desde, hasta, bloque, seccion, renglon }. inicio y fin son la
 * marca entera; desde y hasta, su texto. bloque: está sola en sus renglones. seccion: cuántos títulos hay antes. errores: frases con el renglón.
 */
export function leerMarcas(original) {
  const texto = original.replace(/\r\n?/g, "\n"), marcas = [], errores = [];
  if (!nombraMarcas(texto)) return { texto, marcas, errores };
  const renglonDe = (i) => texto.slice(0, i).split("\n").length;
  const mal = (i, que) => errores.push(`renglón ${renglonDe(i)}: ${que}`);
  const tocado = []; // lo que ya se miró: lo que queda afuera no puede nombrar una marca
  let abierta = null;
  const sumar = (m) => {
    if (!texto.slice(m.desde, m.hasta).trim()) mal(m.inicio, `la marca ${m.tipo}-niveles está vacía`);
    marcas.push(m);
  };
  for (const { 0: entero, 1: dentro, 2: cierre, index: inicio } of texto.matchAll(/<!--([\s\S]*?)(--!?>|$(?![\s\S]))/g)) {
    if (!PARECE.test(dentro)) continue;
    const fin = inicio + entero.length;
    tocado.push([inicio, fin]);
    const con = /^[ \t]*con-niveles(?=\s|$(?![\s\S]))[ \t]?/.exec(dentro);
    if (!cierre) mal(inicio, "a la marca le falta cerrarse con -->");
    else if (cierre !== "-->") mal(inicio, "la marca se cierra con --!>, y tiene que cerrarse con -->"); // en HTML también termina un comentario
    else if (con) {
      if (dentro.includes("<!--")) mal(inicio, "adentro de con-niveles hay otro comentario, o le falta cerrarse con -->");
      else if (abierta) mal(inicio, "hay un con-niveles adentro de un sin-niveles, y no se vería nunca");
      else sumar({ tipo: "con", inicio, fin, desde: inicio + 4 + con[0].length, hasta: fin - 3 });
    } else if (/^[ \t]*sin-niveles[ \t]*$/.test(dentro)) {
      if (abierta) mal(inicio, `hay un sin-niveles adentro de otro, abierto en el renglón ${renglonDe(abierta.inicio)}`);
      else abierta = { inicio, desde: fin };
    } else if (/^[ \t]*\/sin-niveles[ \t]*$/.test(dentro)) {
      if (!abierta) mal(inicio, "se cierra un sin-niveles que no está abierto");
      else sumar({ tipo: "sin", inicio: abierta.inicio, fin, desde: abierta.desde, hasta: inicio });
      abierta = null;
    } else mal(inicio, `la marca está mal escrita: ${COMO}`);
  }
  if (abierta) mal(abierta.inicio, "a sin-niveles le falta su cierre, <!-- /sin-niveles -->");
  let afuera = "", hasta = 0;
  for (const [a, b] of tocado) { afuera += texto.slice(hasta, a).padEnd(b - hasta); hasta = b; }
  const suelta = NOMBRADA.exec(afuera + texto.slice(hasta));
  if (suelta) mal(suelta.index, `nombra ${suelta[0].trim()} fuera de una marca, y se vería escrito: ${COMO}`);

  const titulos = fueraDeCodigo(texto).filter((x) => /^ {0,3}#{1,6}(?:\s|$)/.test(x.renglon)).map((x) => x.inicio);
  for (const m of marcas) {
    m.renglon = renglonDe(m.inicio);
    m.bloque = /(?:^|\n)[ \t]*$/.test(texto.slice(0, m.inicio)) && /^[ \t]*(?:\n|$)/.test(texto.slice(m.fin));
    m.seccion = titulos.filter((i) => i < m.inicio).length;
  }
  if (!errores.length) errores.push(...cortadas(texto, marcas).map(([i, que]) => `renglón ${renglonDe(i)}: ${que}`));
  return { texto, marcas, errores };
}

/**
 * Lo que está bien escrito y aun así se vería mal: una marca que parte un bloque de código, un --> que la termina antes de tiempo, y un
 * renglón que en un modo queda en su viñeta, su # o su >. Son [dónde, qué]: un error, y no un arreglo, porque lo que quiso decir quien
 * escribe no se puede saber, y con los niveles apagados quedaría un resto a la vista.
 */
function cortadas(texto, marcas) {
  const mal = [];
  // El texto con los signos de cada marca en blanco: las mismas posiciones, y las vallas que quedan son las del contenido.
  const blanco = (x) => x.replace(/[^\n]/g, " ");
  let limpio = "", i = 0;
  for (const m of marcas) { limpio += texto.slice(i, m.inicio) + blanco(texto.slice(m.inicio, m.desde)) + texto.slice(m.desde, m.hasta) + blanco(texto.slice(m.hasta, m.fin)); i = m.fin; }
  limpio += texto.slice(i);
  const renglones = conVallas(limpio), en = (p) => renglones.findLast((r) => r.inicio <= p);
  for (const m of marcas) if (en(m.desde).antes !== en(m.hasta).despues) mal.push([m.inicio, `la marca ${m.tipo}-niveles abre o cierra un bloque de código que no empieza y termina adentro de ella. ${FLECHA}`]);
  if (mal.length) return mal;
  // Un --> (o --!>, que en HTML también cierra) sin su <!-- después de un con-niveles: puede ser el cierre de verdad. En un bloque de código sin marcas es de un diagrama.
  const comentarios = [...limpio.matchAll(/<!--[\s\S]*?--!?>/g)].map((c) => [c.index, c.index + c[0].length]);
  for (const { index } of limpio.matchAll(/--!?>/g)) {
    if (comentarios.some(([a, b]) => index >= a && index < b)) continue;
    const marca = marcas.findLast((m) => m.tipo === "con" && m.fin <= index), { antes } = en(index);
    if (!marca || (antes && !marcas.some((m) => en(m.inicio).antes === antes))) continue;
    mal.push([index, `hay un --> suelto después de la marca con-niveles del renglón ${texto.slice(0, marca.inicio).split("\n").length}, que termina en el primero que encuentra. ${FLECHA}`]);
    break;
  }
  if (mal.length) return mal;
  for (const prendidos of [true, false]) {
    const veo = (m) => (m.tipo === "con") === prendidos, huecos = marcas.flatMap((m) => (veo(m) ? [m, m] : [m]));
    for (const crudo of conHuecos(texto, marcas, veo).split("\n")) {
      const suyas = huecos.splice(0, crudo.split(HUECO).length - 1);
      if (suyas.length && SOLO_SIGNO.test(crudo.replaceAll(HUECO, "")) && !mal.some(([p]) => p === suyas[0].inicio)) mal.push([suyas[0].inicio, `con los niveles ${prendidos ? "prendidos" : "apagados"} el renglón queda vacío, con su viñeta, su # o su > solo: poné ese signo adentro de la marca`]);
    }
  }
  return mal;
}
const FLECHA = "Adentro de con-niveles no puede ir -->, ni en una flecha ni en un diagrama: escribí → o sacá el diagrama de la marca";
/** Un renglón que tiene solo el signo de una viñeta, un título o una cita. */
const SOLO_SIGNO = /^\s*(?:(?:>|[-*+]|\d+[.)]|#{1,6})(?:\s+|$))+$/;

/** Cada renglón de un Markdown, con el bloque de código en que está antes y después de leerlo, o null: { inicio, renglon, antes, despues }. */
function conVallas(texto) {
  let inicio = 0, bloque = null;
  return texto.split("\n").map((renglon) => {
    const [, v, resto] = /^\s*(`{3,}|~{3,})(.*)$/.exec(renglon) ?? [], r = { inicio, renglon, antes: bloque };
    if (!bloque) { if (v) bloque = { valla: v }; }
    else if (v && v[0] === bloque.valla[0] && v.length >= bloque.valla.length && !resto.trim()) bloque = null;
    inicio += renglon.length + 1;
    return { ...r, despues: bloque };
  });
}
/** Los renglones que no están en un bloque de código. */
const fueraDeCodigo = (texto) => conVallas(texto).filter((r) => !r.antes && !r.despues);

/**
 * El texto sin las marcas, con lo que muestra cada una según ver(marca). Donde había una queda un hueco, y al final se acomoda lo de
 * alrededor: un renglón que tenía solo marcas se va, y no quedan dos espacios ni dos renglones vacíos en su lugar.
 */
function resolver(texto, marcas, ver) {
  const renglones = [];
  let saltar = false;
  for (const crudo of conHuecos(texto, marcas, ver).split("\n")) {
    if (saltar && !crudo.trim()) { saltar = false; continue; }
    saltar = false;
    if (!crudo.includes(HUECO)) { renglones.push(crudo); continue; }
    if (!crudo.replaceAll(HUECO, "").trim()) { saltar = !renglones.at(-1)?.trim(); continue; }
    renglones.push(crudo.replace(/^([ \t]*)\u0000+[ \t]+/, "$1").replace(/[ \t]\u0000+(?=[ \t]|$)/g, "").replaceAll(HUECO, ""));
  }
  return renglones.join("\n");
}

/** El texto con un hueco en el lugar de cada marca, o a los dos lados de lo que muestra. */
function conHuecos(texto, marcas, ver) {
  let salida = "", i = 0;
  for (const m of marcas) {
    salida += texto.slice(i, m.inicio) + HUECO + (ver(m) ? texto.slice(m.desde, m.hasta) + HUECO : "");
    i = m.fin;
  }
  return salida + texto.slice(i);
}

/** El Markdown que le toca a un camino con los niveles prendidos o apagados. Una marca mal puesta frena el armado: a medias, se vería. */
export function segunNiveles(original, prendidos, ruta = "el texto") {
  if (!nombraMarcas(original)) return original;
  const { texto, marcas, errores } = leerMarcas(original);
  if (errores.length) throw new Error(`${ruta}: ${errores.join("; ")}`);
  return resolver(texto, marcas, (m) => (m.tipo === "con") === !!prendidos);
}

/** El Markdown con lo de los dos modos a la vista, para revisar sus enlaces y sus imágenes de una vez. Con una marca mal puesta, como está. */
export function conTodoALaVista(original) {
  if (!nombraMarcas(original)) return original;
  const { texto, marcas, errores } = leerMarcas(original);
  return errores.length ? original : resolver(texto, marcas, () => true);
}

/**
 * Los errores de las marcas de un archivo, sin su ruta. que: "casos" (con ids, los de los casos declarados), "lista", "proyecto"
 * (validar-proyecto.md) u otro.
 */
export function erroresDeMarcas(original, { que, ids = [] } = {}) {
  if (!nombraMarcas(original)) return [];
  const { texto, marcas, errores } = leerMarcas(original);
  if (errores.length) return errores;
  const casillas = renglonesDeCasillas(texto);
  const enCasilla = marcas.filter((m) => casillas.some(([a, b]) => [m.inicio, m.fin - 1].some((i) => i >= a && i < b)));
  if (enCasilla.length) return enCasilla.map((m) => `renglón ${m.renglon}: la marca ${m.tipo}-niveles está en una casilla, que tiene que decir lo mismo con los niveles prendidos y apagados`);
  const modos = [true, false].map((prendidos) => segunNiveles(texto, prendidos));
  modos.forEach((x, i) => { if (!sinFrontmatter(x).trim()) errores.push(`con los niveles ${i ? "apagados" : "prendidos"} queda vacío`); });
  // Leído con las marcas, prendido y apagado tiene que dar lo mismo: si no, una marca está adentro o cambia dónde termina.
  const versiones = [texto, ...modos];
  if (que === "casos") {
    const deCada = versiones.map((x) => partesDeCasos(x, ids).filter((b) => b.tipo === "caso"));
    const de = (casos, id) => JSON.stringify(casos.filter((c) => c.id === id));
    const mal = [...new Set(ids)].filter((id) => deCada.some((casos) => de(casos, id) !== de(deCada[0], id)));
    for (const id of mal) errores.push(`hay una marca de niveles en el caso ${id}, y su texto tiene que ser uno solo: los intentos guardados dicen cuál se resolvió. Va afuera, después de un renglón ---`);
  }
  if (que === "lista" || que === "proyecto") {
    const deCada = versiones.map((x) => {
      const { criterios, casillas } = estructuraDeLista(x);
      return JSON.stringify(que === "lista" ? [criterios.map(({ titulo, logrado, destacado }) => [titulo, logrado, destacado]), casillas] : casillas);
    });
    if (deCada.some((x) => x !== deCada[0])) errores.push(`una marca de niveles cambia las casillas${que === "lista" ? ", el título de un criterio o qué casillas son de «Logrado»" : ""}: tienen que ser las mismas con los niveles prendidos y apagados`);
  }
  // El prompt es el primer bloque de código, y es lo que se copia: si está, está en los dos modos.
  if (que === "proyecto" && conPrompt(conTodoALaVista(texto))) modos.forEach((x, i) => { if (!conPrompt(x)) errores.push(`con los niveles ${i ? "apagados" : "prendidos"} se queda sin el prompt: el bloque de código va afuera de la marca, o uno en cada modo`); });
  return errores;
}
const conPrompt = (texto) => new Marked().lexer(sinFrontmatter(texto)).some((p) => p.type === "code" && p.text.trim());

const sinFrontmatter = (texto) => texto.replace(/^---\n[\s\S]*?\n---\n/, "");

/** Dónde empieza y termina cada renglón de una casilla, también los que la siguen con sangría. */
function renglonesDeCasillas(texto) {
  let dentro = false;
  return fueraDeCodigo(texto).flatMap(({ inicio, renglon }) => {
    dentro = CASILLA.test(renglon) || (dentro && /^\s+\S/.test(renglon));
    return dentro ? [[inicio, inicio + renglon.length + 1]] : [];
  });
}

const nombrar = (m) => `${m.tipo}-niveles ${m.bloque ? "en bloque" : "dentro de un renglón"}, en ${m.seccion ? `la sección ${m.seccion}` : "el comienzo"} (renglón ${m.renglon})`;

/** Los errores de una traducción que no tiene las mismas marcas, en el mismo orden: del mismo tipo, en bloque o en renglón, y en la misma sección. */
export function erroresDeMarcasTraducidas(original, traduccion, archivo) {
  const [a, b] = [original, traduccion].map(leerMarcas);
  if (a.errores.length || b.errores.length) return []; // ya están dichos
  const i = Array.from({ length: Math.max(a.marcas.length, b.marcas.length) }).findIndex((_, k) => !a.marcas[k] || !b.marcas[k] || ["tipo", "bloque", "seccion"].some((c) => a.marcas[k][c] !== b.marcas[k][c]));
  if (i < 0) return [];
  const [suya, otra] = [a.marcas[i], b.marcas[i]];
  return [`no tiene las mismas marcas de niveles que ${archivo}: la ${i + 1}.ª ${otra ? `es ${nombrar(otra)}` : "falta"}, y en el original ${suya ? `es ${nombrar(suya)}` : "no está"}`];
}

/** Lo que dice el validador de una marca en un archivo donde no se resuelve. */
export const DONDE_VAN = "las marcas de niveles van solo en la evaluación de un tramo (casos, lista, examinador y validar-proyecto.md) y en la consigna, comparar.md y validador.md de un desafío. Acá va un texto que valga siempre";
