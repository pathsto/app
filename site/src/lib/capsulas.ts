// Lee los cursos en cápsulas desde su repo al armar el sitio (docs/capsulas.md). Como las carreras, la app no tiene
// ninguno escrito: salen de "capsulas" y "atajos" en caminos.json (o de CAPSULAS y ATAJOS), y astro.config.mjs deja sus carpetas en
// GUFA_CAPSULAS. El contenido ya pasó por el validador, así que acá se confía en su forma.
// Un atajo con lecciones (atajo.json, docs/atajos.md) se lee con la misma forma: cada etapa es una unidad y cada lección, una
// cápsula en lectura continua, con sus textos («Etapa», «lección») en textosDe.
// Cada lector recibe el idioma de la página: con traducción (capsula.en.json, texto.en.md) se usa, y si no, el original.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { marked, Marked, type Token, type Tokens } from "marked";
import { rutaTraduccion } from "../../../tools/idiomas.mjs";
import { enlaceArchivo, leerLecciones } from "../../../tools/lecciones.mjs";
import { comoCurso } from "../../../tools/manifiesto-lecciones.mjs";
import { planDeCurso } from "../../../tools/formato.mjs";
import { conImagenes } from "../../../tools/medios.mjs";
import { conReposVigentes } from "../../../tools/carrera.mjs";
import { carpetaUnidad, colorDe, iconoDe, idCapsula, leerDiagrama, lugarDeComparacion, partesDe, repasoDe, tipoDe } from "../../../tools/capsulas.mjs";
import { traductor } from "./textos.ts";
import type { T, Vars } from "./traductor.ts";
import { SECCIONES, SUFIJO, type Seccion } from "./lugar.ts";
import { mdOpcion } from "./datos-md.ts";
import { estadoTraduccion, leerEn, leerMd, md, mdLinea, original, prefijo, type Cobertura, type Pregunta, type Recurso } from "./contenido.ts";

const carpetas = (): { dir: string; atajo?: "borrador" | "publicado" | "individual"; borrador: boolean }[] => JSON.parse(process.env.GUFA_CAPSULAS ?? "[]");

export interface CapsulaDelPlan {
  numero: number;
  titulo: string;
  tipo?: "capsula" | "integracion";
  carpeta?: string;
  /** En un atajo con lecciones: su lugar en la etapa, que es lo que se muestra, y la lección del plan. */
  posicion?: number;
  optativa?: true;
  grupo?: string;
  leccion?: { titulo: string; minutos: number; lectura: string; practica?: string; rapida?: true; preparacion?: { de: string; minutos: number; texto: string }; preguntas?: Pregunta[]; ficha?: Partial<Record<"elegilo_si" | "requisitos" | "para_que", string>> };
}
export interface Unidad {
  id: string;
  numero: number;
  titulo: string;
  color?: string;
  icono?: string;
  capsulas: CapsulaDelPlan[];
}
export interface Curso {
  individual: boolean;
  borrador: boolean;
  coleccion: "capsulas" | "atajos";
  id: string;
  titulo: string;
  version: string;
  repo: string;
  descripcion?: string;
  idiomas?: string[];
  licencia?: string;
  repaso?: number[];
  /** Solo en un atajo con lecciones (atajo.json). */
  etapas?: unknown[];
  nota_tiempo?: string;
  nota_rapida?: string;
  archivos?: string[];
  unidades: Unidad[];
  dir: string;
}
export interface Fuente {
  ref: string;
  para_que?: string;
}
/** El caso en cuatro pasos de una cápsula (comparacion.json). Si pasa sale de comparar esperado con real. */
export interface EstadoComparado {
  estado: string;
  texto?: string;
}
export interface Comparacion {
  titulo: string;
  /** El título de la tarjeta de texto a la que sigue, en el original. */
  despues_de: string;
  rotulos?: Partial<Record<"pide" | "inicial" | "responde" | "hizo" | "esperado" | "real", string>>;
  textos?: Partial<Record<"pedido" | "accion" | "estados" | "veredicto", string>>;
  pide: string;
  inicial: EstadoComparado;
  responde: string;
  esperado: EstadoComparado;
  resultados: { id: string; nombre: string; actuo: boolean; hizo: string; real: EstadoComparado; por_que?: string }[];
}
export interface Capsula {
  id: string;
  titulo: string;
  version: string;
  estado?: string;
  minutos: number;
  fuentes: Fuente[];
  preguntas: Pregunta[];
  /** Preguntas solo para el repaso; sin ellas, el repaso usa las de la cápsula. */
  repaso?: Pregunta[];
  tipo: "capsula" | "integracion";
  numero: number;
  /** El número que se muestra. */
  posicion: number;
  dir: string;
  /** El texto ya convertido y el idioma en que quedó (el original, si falta la traducción). */
  html: string;
  /** Las tarjetas de texto: texto.md cortado en cada «## » (tools/capsulas.mjs, partesDe). */
  partes: Parte[];
  idiomaTexto: string;
  /** Con la posición de la tarjeta de texto a la que sigue. */
  comparacion?: Comparacion & { lugar: number };
  /** Cuánto de la cápsula está traducido al idioma pedido. */
  cobertura: Cobertura;
}

/** El tipo de una tarjeta de texto: la portada de la cápsula o el que marca su título (tools/capsulas.mjs, TIPOS_TARJETA). */
export type TipoTarjeta = "portada" | "idea" | "ejemplo" | "dialogo" | "llevarte";
export interface Parte {
  titulo: string | null;
  tipo: TipoTarjeta;
  html: string;
}

/** Los cursos configurados, en el orden de carreras.json, en un idioma. */
export function cursos(idioma = original()): Curso[] {
  type Plan = Omit<Curso, "dir" | "coleccion" | "borrador" | "individual">;
  return carpetas().map(({ dir, atajo, borrador }) => {
    const leido = leerEn<Plan>(join(dir, planDeCurso(dir)!), idioma);
    const plan = leido.etapas ? (comoCurso(leido) as Plan) : leido;
    return { ...(conReposVigentes(plan) as Plan), dir, borrador, individual: atajo === "individual", coleccion: atajo ? "atajos" : "capsulas" };
  });
}

/** Los textos de la interfaz para un curso: en un atajo con lecciones, los de «lecciones» van primero. */
export function textosDe(c: Curso | undefined, idioma: string): T {
  const t = traductor(idioma);
  if (!c?.etapas) return t;
  return Object.assign((clave: string, vars?: Vars) => t(t.hay(`lecciones.${clave}`) ? `lecciones.${clave}` : clave, vars), t);
}

/**
 * Lo que dice la tarjeta de un atajo en la portada. Uno con atajo.json, su descripción, la misma que en /atajos/. En los
 * demás, solo si es una pregunta; es opcional, y el plan conserva el original si falta la traducción.
 */
export function textoDePortada(c: Curso, idioma: string): string | undefined {
  if (c.descripcion === undefined || c.etapas) return c.descripcion;
  let descripcion = c.descripcion;
  if (idioma !== original()) {
    const archivo = join(c.dir, rutaTraduccion(planDeCurso(c.dir)!, idioma));
    if (!existsSync(archivo)) return;
    descripcion = JSON.parse(readFileSync(archivo, "utf8")).descripcion;
  }
  return descripcion?.trimEnd().endsWith("?") ? descripcion : undefined;
}

export function curso(id: string, idioma = original()): Curso {
  const c = cursos(idioma).find((x) => x.id === id);
  if (!c) throw new Error(`no hay ningún curso en cápsulas ${id}`);
  return c;
}

export const dos = (n: number) => String(n).padStart(2, "0");
/** La dirección de un curso o de una de sus unidades: /<coleccion>/<curso>/[<unidad>/], con /en delante en inglés. */
export const urlCurso = (idioma: string, c: Pick<Curso, "id" | "coleccion">, ...partes: string[]) => `${prefijo(idioma)}/${[c.coleccion, c.id, ...partes].join("/")}/`;
/** El ancla de una cápsula en la página de su unidad. */
export const ancla = (numero: number) => `c-${dos(numero)}`;
/** Dónde está una parte, y en ella una sección: en la página de su unidad o, si es de un grupo de elección, en la suya. */
export function urlParte(idioma: string, c: Pick<Curso, "id" | "coleccion">, u: Pick<Unidad, "id">, k: Pick<CapsulaDelPlan, "numero" | "grupo">, seccion: Seccion = "lectura") {
  if (!k.grupo) return `${urlCurso(idioma, c, u.id)}#${ancla(k.numero)}${SUFIJO[seccion]}`;
  return urlCurso(idioma, c, u.id, dos(k.numero)) + (seccion === "lectura" ? "" : `#${ancla(k.numero)}${SUFIJO[seccion]}`);
}
export { colorDe, iconoDe, idCapsula, repasoDe, tipoDe };

const desescapar = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

/**
 * El HTML de una tarjeta, con lo que la hace tarjeta: la frase clave (==así==) resaltada, los diagramas (```argumento,
 * ```condicional) dibujados con HTML y CSS, sin imágenes, y en un diálogo, un globo por cada «**Nombre:** lo que dice».
 * Se arma al construir el sitio; el formato está en docs/capsulas.md.
 */
export function tarjetaHtml(html: string, tipo: TipoTarjeta, idioma: string): string {
  const t = traductor(idioma);
  let salida = html.replace(/<pre><code class="language-(argumento|condicional)">([\s\S]*?)<\/code><\/pre>/g, (todo, cual: string, cuerpo: string) => {
    const d = leerDiagrama(cual, desescapar(cuerpo));
    if (d.error) return todo;
    if (cual === "argumento")
      return (
        `<figure class="cap-diagrama cap-argumento"><ol class="cap-premisas" aria-label="${t("capsulas.premisas")}">${d.antes.map((l: string) => `<li>${mdLinea(l)}</li>`).join("")}</ol>` +
        `<p class="cap-conclusion"><span class="cap-rotulo">${t("capsulas.porLoTanto")}</span> ${mdLinea(d.despues[0])}</p></figure>`
      );
    return (
      `<figure class="cap-diagrama cap-condicional"><p class="cap-si"><span class="cap-rotulo">${t("capsulas.si")}</span> ${mdLinea(d.antes[0])}</p>` +
      `<p class="cap-entonces"><span class="cap-rotulo">${t("capsulas.entonces")}</span> ${mdLinea(d.despues[0])}</p></figure>`
    );
  });
  // La frase clave: cada «==» del texto (nunca de una etiqueta, así no toca atributos ni direcciones) abre o cierra el
  // resaltado, aunque adentro haya una negrita o un enlace. El validador pide que vayan de a pares.
  let abierta = false;
  salida = salida.replace(/(^|>)([^<]+)/g, (_, a: string, texto: string) =>
    a +
    texto.replace(/==/g, () => {
      abierta = !abierta;
      return abierta ? '<mark class="cap-clave">' : "</mark>";
    }),
  );
  if (tipo === "dialogo") {
    const quienes: string[] = [];
    // Un chat citado con «>» también vale: los globos ya marcan que son mensajes.
    salida = salida.replace(/<\/?blockquote>\s*/g, "");
    salida = salida.replace(/<p><strong>([^<]{1,40}):<\/strong>\s*([\s\S]*?)<\/p>/g, (_, quien: string, dice: string) => {
      if (!quienes.includes(quien)) quienes.push(quien);
      const lado = quienes.indexOf(quien) % 2 ? "b" : "a";
      return `<div class="cap-globo cap-globo-${lado}"><p><strong class="cap-quien">${quien}:</strong> ${dice}</p></div>`;
    });
  }
  return salida;
}

/** El rótulo de una tarjeta de ejemplo o de diálogo: un diálogo de un solo globo se rotula «Mensaje». */
export const rotuloDe = (p: Parte): "ejemplo" | "dialogo" | "mensaje" =>
  p.tipo === "dialogo" ? ((p.html.match(/class="cap-globo /g) ?? []).length > 1 ? "dialogo" : "mensaje") : "ejemplo";

/** Las cápsulas escritas de una unidad, o de todo el curso. */
export const escritas = (u: Unidad) => u.capsulas.filter((c) => c.carpeta);
export const conMaterial = (c: Curso) => c.unidades.filter((u) => escritas(u).length > 0);

const dirDe = (c: Curso, u: Unidad, k: CapsulaDelPlan) => join(c.dir, "unidades", carpetaUnidad(u), k.carpeta!);

/** Una cápsula escrita, en un idioma, con su texto convertido. El de una lección lo da leccionesDe. */
export function capsula(c: Curso, u: Unidad, k: CapsulaDelPlan, idioma = original()): Capsula {
  if (k.leccion) {
    const { titulo, minutos, preguntas = [], lectura } = k.leccion;
    return {
      id: idCapsula(u, k), titulo, version: c.version, minutos, preguntas, fuentes: [], tipo: "capsula", numero: k.numero, posicion: k.posicion!,
      dir: c.dir, html: "", partes: [], idiomaTexto: idioma, cobertura: estadoTraduccion(c.dir, ["atajo.json", lectura], idioma).cobertura,
    };
  }
  const dir = dirDe(c, u, k);
  const datos = leerEn<Omit<Capsula, "dir" | "html" | "partes" | "idiomaTexto" | "tipo" | "numero" | "posicion" | "cobertura">>(join(dir, "capsula.json"), idioma);
  const { texto, idioma: idiomaTexto } = leerMd(dir, "texto.md", idioma);
  const rutaComparacion = join(dir, "comparacion.json");
  const comparacion = existsSync(rutaComparacion) ? leerEn<Comparacion>(rutaComparacion, idioma) : undefined;
  return {
    ...datos,
    tipo: tipoDe(k),
    numero: k.numero,
    posicion: k.numero,
    dir,
    html: conImagenes(marked.parse(texto, { async: false }), dir, "texto.md"),
    partes: partesDe(texto).map((p) => ({ titulo: p.titulo, tipo: p.tipo as TipoTarjeta, html: tarjetaHtml(conImagenes(marked.parse(p.cuerpo, { async: false }), dir, "texto.md"), p.tipo as TipoTarjeta, idioma) })),
    idiomaTexto,
    comparacion: comparacion && { ...comparacion, lugar: lugarDeComparacion(leerMd(dir, "texto.md", original()).texto, comparacion) },
    cobertura: estadoTraduccion(dir, ["capsula.json", "texto.md", ...(comparacion ? ["comparacion.json"] : [])], idioma).cobertura,
  };
}

/** Las fichas de las fuentes del curso (recursos.json en la raíz del repo), por id. */
export function recursos(c: Curso, idioma = original()): Map<string, Recurso> {
  const ruta = join(c.dir, "recursos.json");
  if (!existsSync(ruta)) return new Map();
  return new Map(leerEn<{ recursos: Recurso[] }>(ruta, idioma).recursos.map((r) => [r.id, r]));
}

/** La presentación del curso: INICIO.md (o su traducción), sin el título ni los comentarios. null si no hay. */
export function inicio(c: Curso, idioma = original()) {
  if (!existsSync(join(c.dir, "INICIO.md"))) return null;
  const { texto, idioma: en } = leerMd(c.dir, "INICIO.md", idioma);
  const t = traductor(idioma);
  const enlaces = new Map<string, string>();
  const preguntas = new Map<string, string>();
  let tieneIndice = false;
  let cuerpo = texto.replace(/^\s*# .*\n/, "").trim();
  let resumen = "";
  if (c.coleccion === "atajos") {
    // En el repo el resumen y la pregunta guía abren INICIO. Acá van en la cabecera.
    const parrafos = cuerpo.split(/\n{2,}/);
    const estado = `**${traductor(en)("atajos.borrador")}** · `;
    if (parrafos[0]?.startsWith(estado)) resumen = parrafos.shift()!.slice(estado.length);
    if (parrafos[0]?.trim() === c.descripcion?.trim()) parrafos.shift();
    // Las fichas traducidas reúnen la fuente y sus notas en la misma sección.
    const ultimo = parrafos.at(-1);
    if (ultimo) parrafos[parrafos.length - 1] = ultimo.replace(/(\]\(recursos\.json\)) · \[[^\]]+\]\(recursos\.[a-z]{2,3}\.json\)$/, "$1");
    cuerpo = parrafos.join("\n\n");
    // En GitHub los enlaces de INICIO abren archivos. En el sitio llevan a su tarjeta o a las fuentes.
    for (const u of conMaterial(c)) {
      for (const k of escritas(u)) {
        const ruta = `unidades/${carpetaUnidad(u)}/${k.carpeta}/`;
        const destino = urlParte(idioma, c, u, k);
        if (k.leccion) {
          enlaces.set(k.leccion.lectura, destino);
          if (k.leccion.practica) enlaces.set(k.leccion.practica, urlParte(idioma, c, u, k, "practica"));
          continue;
        }
        enlaces.set(ruta + "texto.md", destino);
        enlaces.set(ruta + "capsula.json", destino + "-pregunta-1");
        preguntas.set(destino + "-pregunta-1", k.titulo);
      }
    }
    enlaces.set("recursos.json", "#fuentes");
  }
  const destinoDe = (href: string) => enlaces.get(href.replace(/^\.\//, "").replace(/\.[a-z]{2,3}\.(md|json)$/, ".$1"));
  // El plan arma su propio índice, con las secciones de cada parte y por dónde seguir. Una lista de INICIO que solo repite
  // ese índice (cada renglón, enlaces a las partes y, en atajo.json, sus minutos y rótulos en negrita) no se muestra otra vez, ni el título que la presenta.
  const esIndice = (token: Token) =>
    token.type === "list" &&
    token.items.every((item: Tokens.ListItem) => {
      const partes = item.tokens.flatMap((x) => ("tokens" in x && x.tokens ? x.tokens : [x]));
      const links = partes.filter((x): x is Tokens.Link => x.type === "link");
      return links.length > 0 && links.every((x) => ![undefined, "#fuentes"].includes(destinoDe(x.href))) && partes.every((x) => x.type === "link" || /^[\s·]*$/.test(x.raw) || (c.etapas && (x.type === "strong" || /^[\s·]*\d+ min[\s·]*$/.test(x.raw))));
    });
  const sinIndice = (tokens: Token[]) => {
    const quedan: Token[] = [];
    for (const token of tokens) {
      if (!esIndice(token)) {
        quedan.push(token);
        continue;
      }
      const previo = quedan.findLastIndex((x) => x.type !== "space");
      if (quedan[previo]?.type === "heading") quedan.length = previo;
    }
    return quedan;
  };
  // Solo Markdown en la presentación. El analizador separa comentarios y HTML del texto y del código.
  const presentacion = new Marked({
    hooks: {
      processAllTokens(tokens) {
        if (c.coleccion !== "atajos") return tokens;
        tieneIndice = tokens.some(esIndice);
        return sinIndice(tokens);
      },
    },
    renderer: {
      html: () => "",
      link(token) {
        if (token.href === "#fuentes" && c.coleccion === "atajos") return `<a href="#fuentes">${t("capsulas.fuentes")}</a>`;
        const titulo = preguntas.get(token.href);
        if (!titulo) return false;
        const etiqueta = t("atajos.preguntaDe", { titulo }).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
        return `<a href="${token.href}" aria-label="${etiqueta}">${t("atajos.pregunta")}</a>`;
      },
    },
    walkTokens(token) {
      if (token.type !== "link" || c.coleccion !== "atajos") return;
      const ruta = token.href.replace(/^\.\//, "");
      const destino = destinoDe(token.href);
      if (destino) {
        token.href = destino;
      } else if (c.etapas) {
        if (!/^(?:#|\w+:)/.test(ruta)) token.href = enlaceArchivo(c, ruta, idioma);
      } else if (c.individual && /^(?:[\w-]+\/)*(?:[\w-]+(?:\.[a-z]{2,3})?\.md|[\w-]+\/)$/.test(ruta)) {
        // Las guías, las prácticas y el código viven junto al plan, fuera de las tarjetas.
        const vista = ruta.endsWith("/") ? "tree" : "blob";
        token.href = `https://github.com/${c.repo}/${vista}/main/${ruta}`;
      }
    },
  });
  const html = presentacion.parse(cuerpo, { async: false });
  // El separador forma parte del enlace que se oculta junto a las fuentes en escritorio.
  const contenido = c.coleccion === "atajos" ? html.replaceAll(' · <a href="#fuentes">', ' <a href="#fuentes"><span aria-hidden="true">· </span>') : html;
  return { html: contenido, idioma: en, resumen, tieneIndice };
}

/** Una pregunta con sus textos ya en HTML, para la tarjeta y para el repaso. */
export interface PreguntaHtml {
  id: string;
  tipo: "opcion" | "abierta";
  enunciado: string;
  opciones?: string[];
  correcta?: number;
  respuesta: string;
  explicacion: string;
}
// Las opciones van adentro de un <label>: con mdOpcion, sin enlaces (un control no lleva otro adentro).
export const preguntaHtml = (q: Pregunta): PreguntaHtml => ({
  id: q.id,
  tipo: q.tipo,
  enunciado: mdLinea(q.enunciado),
  ...(q.tipo === "opcion" ? { opciones: q.opciones!.map((o) => mdOpcion(o)), correcta: q.correcta } : {}),
  respuesta: q.tipo === "opcion" ? mdOpcion(q.opciones![q.correcta!]) : md(q.respuesta_modelo ?? ""),
  explicacion: md(q.explicacion),
});

/**
 * Lo que necesita el repaso de todo el curso, para el archivo preguntas.json: por cada cápsula escrita, su título, de
 * dónde es, su versión y sus preguntas. El navegador lo baja solo cuando le toca repasar algo.
 */
// En preguntas.json, «preguntas» son las del repaso de cada cápsula: las suyas de repaso o, si no tiene, las de la cápsula.
export function preguntasDelCurso(c: Curso, idioma = original()) {
  const capsulas: Record<string, { titulo: string; unidad: number; numero: number; href: string; version: string; preguntas: PreguntaHtml[] }> = {};
  for (const u of conMaterial(c)) {
    for (const k of escritas(u)) {
      const x = capsula(c, u, k, idioma);
      capsulas[idCapsula(u, k)] = { titulo: x.titulo, unidad: u.numero, numero: k.numero, href: urlParte(idioma, c, u, k), version: x.version, preguntas: (x.repaso?.length ? x.repaso : x.preguntas).map(preguntaHtml) };
    }
  }
  return { curso: c.id, repaso: repasoDe(c), capsulas };
}

/**
 * Lo que el navegador necesita saber del curso entero en cualquier página: cada cápsula escrita, en orden, con su
 * versión (va con cada respuesta que guarda la API), su título y su dirección. Sin preguntas, lo dice: no entra en el repaso.
 */
export function catalogoDelCurso(c: Curso, idioma = original()) {
  return conMaterial(c).flatMap((u) =>
    escritas(u).map((k) => {
      const x = k.leccion
        ? { ...k.leccion, version: c.version, preguntas: k.leccion.preguntas ?? [] }
        : leerEn<{ version: string; titulo: string; minutos: number; preguntas: Pregunta[] }>(join(dirDe(c, u, k), "capsula.json"), idioma);
      return { id: idCapsula(u, k), version: x.version, titulo: x.titulo, minutos: x.minutos, href: urlParte(idioma, c, u, k), ...(x.preguntas.length ? {} : { sinPreguntas: true }) };
    }),
  );
}

/** Las secciones de una parte de un atajo, en el orden de la página. La práctica y su solución salen de las lecciones. */
export function seccionesDe(lecciones: ReturnType<typeof leccionesDe>, numero: number, conPreguntas = true): Seccion[] {
  const partes = lecciones?.de(numero);
  const hay = { lectura: true, practica: partes?.practica, solucion: partes?.solucion, memoria: conPreguntas };
  return SECCIONES.filter((s) => hay[s]);
}

/** Los minutos de las fichas no cubren las lecciones del atajo. */
export function tieneLecciones(c: Curso) {
  return c.coleccion === "atajos" && (!!c.etapas || existsSync(join(c.dir, "lecciones.json")));
}

/** Solo una unidad declarada de un atajo cambia de presentación. */
export function leccionesDe(c: Curso, u: Unidad, idioma: string) {
  if (c.coleccion !== "atajos") return null;
  const { unidades, documentos } = leerLecciones(c, c.individual, u.id);
  if (!Object.hasOwn(unidades, u.id)) return null;
  const en = idioma === "en" ? "en" : "es";
  return {
    idioma: en,
    de(numero: number) {
      const partes = unidades[u.id][dos(numero)];
      const html = (ruta?: string) => ruta ? documentos.get(ruta)[en] : undefined;
      return { preparacion: html(partes?.preparacion), lectura: html(partes?.lectura), practica: html(partes?.practica), solucion: html(partes?.solucion) };
    },
  };
}
