// Textos de la interfaz: una clave, un idioma y sus variables. Sin dependencias, así lo usa también node --test.
// Los diccionarios (src/textos/<idioma>.json) son árboles y las claves se piden con puntos: "portada.titulo".
// Un valor puede tener formas de plural ({ "one": "{n} paso", "other": "{n} pasos" }), que se eligen con Intl.PluralRules,
// o ser una lista de textos (los párrafos de una sección). Si a un idioma le falta una clave, se usa la del respaldo (el castellano).
// Un diccionario puede tener además "terminos": las palabras de la escalera (camino, tramo) en ese idioma, que sus textos
// nombran con {{camino}}, {{tramos}}… ({{Tramo}} con mayúscula). Así cambiarlas es cambiar una línea (en.json: path y stage).

export type Plural = Record<string, string>;
export type Arbol = { [k: string]: string | string[] | Arbol };
export type Vars = Record<string, string | number>;
export type T = ((clave: string, vars?: Vars) => string) & { idioma: string; lista: (clave: string) => string[]; hay: (clave: string) => boolean; formas: (clave: string) => Plural };

const FORMAS = new Set(["zero", "one", "two", "few", "many", "other"]);
const esPlural = (v: object) => !Array.isArray(v) && Object.keys(v).length > 0 && Object.keys(v).every((k) => FORMAS.has(k));

/** El árbol aplanado: "portada.titulo" → texto, plural o lista. */
function aplanar(arbol: Arbol, prefijo = "", salida: Record<string, string | string[] | Plural> = {}) {
  for (const [k, v] of Object.entries(arbol)) {
    if (typeof v === "object" && !Array.isArray(v) && !esPlural(v)) aplanar(v, `${prefijo}${k}.`, salida);
    else salida[prefijo + k] = v as string | string[] | Plural;
  }
  return salida;
}

/** Reemplaza {{termino}} por su palabra en terminos; {{Termino}}, con mayúscula. Lo que no está queda como está. */
export function conTerminos(texto: string, terminos: Record<string, string>): string {
  return texto.replace(/\{\{(\w+)\}\}/g, (todo, k: string) => {
    const palabra = terminos[k] ?? terminos[k.charAt(0).toLowerCase() + k.slice(1)];
    if (palabra === undefined) return todo;
    return k.charAt(0) === k.charAt(0).toUpperCase() ? palabra.charAt(0).toUpperCase() + palabra.slice(1) : palabra;
  });
}

/** Las variables que citan una opción de una pregunta. */
const OPCIONES = new Set(["opcion", "correcta", "despues"]);
// Lo que puede venir después del cierre de una opción: unas comillas o una etiqueta que cierran.
const DESPUES = String.raw`(?:[»”’"']|</\w+>|&(?:quot|raquo|rdquo|rsquo|#39);)*\s*$`;
/**
 * Con qué termina una opción citada para que no lleve además el punto de la oración. En castellano, solo con su punto: después de un signo
 * o de puntos suspensivos el punto va igual, afuera de las comillas. En inglés, también con signo o con puntos suspensivos.
 */
const TERMINA: Record<string, RegExp> = { es: new RegExp(String.raw`(?<!\.\.)\.${DESPUES}`), en: new RegExp(`[.…?!]${DESPUES}`) };

export function crearTraductor(idioma: string, dic: Arbol, respaldo: Arbol = {}): T {
  const { terminos: propios, ...sinTerminos } = dic as Arbol & { terminos?: Record<string, string> };
  const { terminos: deRespaldo, ...respaldoSinTerminos } = respaldo as Arbol & { terminos?: Record<string, string> };
  const terminos = { ...(deRespaldo ?? {}), ...(propios ?? {}) };
  dic = sinTerminos;
  respaldo = respaldoSinTerminos;
  const propio = aplanar(dic);
  const otro = aplanar(respaldo);
  const reglas = new Intl.PluralRules(idioma);
  const buscar = (clave: string) => {
    const v = propio[clave] ?? otro[clave];
    if (v === undefined) throw new Error(`falta el texto ${clave}`);
    return v;
  };
  const t = (clave: string, vars: Vars = {}) => {
    let v = buscar(clave);
    if (Array.isArray(v)) throw new Error(`${clave} es una lista`);
    if (typeof v === "object") v = v[reglas.select(Number(vars.n ?? 0))] ?? v.other ?? Object.values(v)[0];
    // «{opcion}». con una opción que ya termina así va sin el punto de la interfaz: «Dejo el cambio.» y no «Dejo el cambio.».
    return conTerminos(v, terminos).replace(/\{(\w+)\}([»”]\.)?/g, (todo, k: string, cierre = "") => {
      if (!(k in vars)) return todo;
      const valor = String(vars[k]);
      return valor + (cierre && OPCIONES.has(k) && (TERMINA[idioma] ?? TERMINA.es).test(valor) ? cierre[0] : cierre);
    });
  };
  const lista = (clave: string) => {
    const v = buscar(clave);
    if (!Array.isArray(v)) throw new Error(`falta la lista ${clave}`);
    return v.map((x) => conTerminos(x, terminos));
  };
  /** Si existe la clave, para textos que dependen de un dato (el tipo de un recurso). */
  const hay = (clave: string) => clave in propio || clave in otro;
  /** Las formas de plural de un texto, sin reemplazar las variables: para un script en línea que elige con Intl.PluralRules. */
  const formas = (clave: string): Plural => {
    const v = buscar(clave);
    if (Array.isArray(v)) throw new Error(`${clave} es una lista`);
    return typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, conTerminos(x, terminos)])) : { other: conTerminos(v, terminos) };
  };
  return Object.assign(t, { idioma, lista, hay, formas });
}

/** "a, b y c" en el idioma: Intl.ListFormat. */
export const enLista = (idioma: string, items: string[]) => new Intl.ListFormat(idioma, { type: "conjunction" }).format(items);

/**
 * Varias fechas ISO en una lista, en orden, cada día una vez y sin repetir el mes ni el año si son los mismos: «20 y 22 de diciembre de
 * 2026», «30 de noviembre y 2 de diciembre de 2026», «30 de diciembre de 2026 y 2 de enero de 2027».
 */
export function fechasJuntas(idioma: string, fechas: string[]): string {
  const larga = new Intl.DateTimeFormat(idioma, { dateStyle: "long" }), corta = new Intl.DateTimeFormat(idioma, { day: "numeric", month: "long" });
  const dias = [...new Map(fechas.map((f) => new Date(f)).sort((a, b) => a.getTime() - b.getTime()).map((d) => [larga.format(d), d])).values()];
  const iguales = (parte: (d: Date) => number) => new Set(dias.map(parte)).size === 1;
  if (!iguales((d) => d.getFullYear())) return enLista(idioma, dias.map((d) => larga.format(d)));
  if (!iguales((d) => d.getMonth())) return enLista(idioma, dias.map((d, i) => (i < dias.length - 1 ? corta : larga).format(d)));
  return larga.formatToParts(dias[0]).map((p) => (p.type === "day" ? enLista(idioma, dias.map((d) => String(d.getDate()))) : p.value)).join("");
}
