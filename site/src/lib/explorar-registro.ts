// Lo que comparten el índice del explorador (explorar.ts, al armar el sitio) y su página (explorar-cliente.ts, en el
// navegador): los tipos de contenido, la forma de un registro y la búsqueda en la dirección. Sin dependencias, para
// probarlo con node --test. Ver docs/explorar.md.

/** Los tipos que se pueden filtrar, en el orden en que se muestran. */
export const TIPOS = ["camino", "tramo", "clase", "desafio", "atajo", "capsula"] as const;
export type Tipo = (typeof TIPOS)[number];
export const esTipo = (x: unknown): x is Tipo => (TIPOS as readonly unknown[]).includes(x);

/** Dónde queda el índice en el sitio: en /medios/, que Cloudflare sirve sin pasar por el Worker (wrangler.toml). */
export const CARPETA_INDICE = "/medios/pagefind/";

/** Una página (o una parte de una página) que se puede encontrar. */
export interface Registro {
  tipo: Tipo;
  href: string;
  titulo: string;
  /** Dónde está: el camino y el tramo de una clase, el atajo de una lección. */
  lugar?: string;
  /** Lo que vas a poder hacer. El primero se muestra en el resultado; todos se buscan. */
  capacidades: string[];
  /** De qué trata: los contenidos de un tramo, lo que se entiende en una clase. */
  temas: string[];
  /** El texto para leer, ya en HTML. Nunca soluciones, preguntas ni errores plantados; tampoco fuentes ni plantilla (explorar-texto.ts). */
  cuerpo: string;
  /** El idioma del texto, si no es el de la página porque falta traducirlo. */
  sinTraducir?: string;
  borrador?: boolean;
}

const escapar = (x: string) => x.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const conPunto = (x: string) => (/[.!?…]$/.test(x) ? x : `${x}.`);
const plano = (md: string) => md.replace(/[`*]+/g, "").replace(/\s+/g, " ").trim();

/**
 * El registro como una página mínima para Pagefind: de ahí salen el título, el filtro de tipo, el orden del plan y cuánto
 * vale cada parte. Lo que se puede hacer y los temas valen más que una palabra suelta en una lectura.
 */
export function paginaDeRegistro(r: Registro, idioma: string, orden: number): string {
  const dato = (clase: string) => (nombre: string, valor?: string) => (valor ? `<i data-pagefind-${clase}="${nombre}[data-v]" data-v="${escapar(valor)}"></i>` : "");
  const [meta, filtro] = [dato("meta"), dato("filter")];
  const lista = (textos: string[], peso: number) => textos.map((x) => `<p data-pagefind-weight="${peso}">${escapar(conPunto(plano(x)))}</p>`).join("");
  return (
    `<!doctype html><html lang="${escapar(idioma)}"><body data-pagefind-body>` +
    // Pagefind busca también en los datos (meta), y el lugar repite el nombre del camino: «agente» traía todas las clases de
    // un camino que lo dice en su título. Los filtros viajan con cada resultado y no se buscan.
    filtro("tipo", r.tipo) +
    filtro("lugar", r.lugar) +
    filtro("lengua", r.sinTraducir) +
    filtro("borrador", r.borrador ? "si" : undefined) +
    `<i data-pagefind-sort="orden[data-v]" data-v="${orden}"></i>` +
    meta("capacidad", r.capacidades[0] && plano(r.capacidades[0])) +
    // Solo como dato: se busca igual, y el extracto de un resultado no repite el título que ya tiene arriba.
    `<h1 data-pagefind-meta="title" data-pagefind-ignore>${escapar(plano(r.titulo))}</h1>` +
    lista(r.capacidades, 5) +
    lista(r.temas, 4) +
    `<div data-pagefind-weight="1">${r.cuerpo}</div></body></html>`
  );
}

export interface Busqueda {
  q: string;
  tipo: Tipo | null;
}

/** La búsqueda va después del «#»: se puede compartir y volver con Atrás, y no viaja al servidor con el pedido de la página. */
export function leerBusqueda(hash: string): Busqueda {
  const p = new URLSearchParams(hash.replace(/^#/, ""));
  const tipo = p.get("tipo");
  return { q: (p.get("q") ?? "").trim().slice(0, 200), tipo: esTipo(tipo) ? tipo : null };
}
export function escribirBusqueda({ q, tipo }: Busqueda): string {
  const p = new URLSearchParams();
  if (q.trim()) p.set("q", q.trim());
  if (tipo) p.set("tipo", tipo);
  const texto = p.toString();
  return texto ? `#${texto}` : "";
}

// Pagefind pide que estén todas las palabras. En «quiero aprender a programar en Python», las que dicen qué se busca son dos;
// las demás dejarían afuera la página de programación porque no dice «quiero» ni «aprender».
const INTENCION: Record<string, string> = {
  es: "aprender aprendo entender estudiar hacer necesito poder puedo quiero querria saber",
  en: "can could do does learn learning know make need study understand want would",
};
const VACIAS: Record<string, string> = {
  es: "a al algo como con cual cuando de del donde el en entre es eso esta este esto la las lo los me mi mis para pero por porque que quien se si sin sobre su sus un una uno unas unos y o",
  en: "a an and are at be by for from how i in into is it its me my of on or so that the this to what when where which who why with about",
};
const sinTildes = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const sinLas = (palabras: string[], lista = "") => {
  const fuera = new Set(lista.split(" "));
  return palabras.filter((x) => x && !fuera.has(sinTildes(x).replace(/[^\p{L}\p{N}]/gu, "")));
};
const entreComillas = (q: string) => /^\s*".+"\s*$/.test(q);

/** Lo que se le pide a Pagefind: las palabras que dicen qué se busca. Si no queda ninguna, o va entre comillas, todo tal cual. */
export function palabrasDe(q: string, idioma: string): string {
  if (entreComillas(q)) return q;
  return sinLas(sinLas(q.split(/\s+/), INTENCION[idioma]), VACIAS[idioma]).join(" ") || q;
}

/**
 * La frase exacta que conviene mostrar primero, o nada. Con una sola palabra clave, las cortas pueden ser parte de un
 * título: «Cuándo parar» no es cualquier página que diga «parar». Solo ordena: lo que diga la palabra sola también está.
 */
export function fraseDe(q: string, idioma: string): string {
  if (entreComillas(q)) return "";
  const conVacias = sinLas(q.replaceAll('"', "").split(/\s+/), INTENCION[idioma]);
  return conVacias.length > 1 && sinLas(conVacias, VACIAS[idioma]).length === 1 ? `"${conVacias.join(" ")}"` : "";
}

// Lo que cambia al conjugar: «corriendo» y «correr», «running» y «run»; o al derivar: «conectividad» y «conectar».
const TERMINACION = /^.{0,3}(ndo|ing|d[oa]s?|mos|ron|cion|ciones|dad|dades|mente|ity)$/;
const parecida = (pedida: string, hallada: string) => {
  let igual = 0;
  while (igual < pedida.length && pedida[igual] === hallada[igual]) igual++;
  return igual >= Math.min(pedida.length, Math.max(3, Math.floor(pedida.length * 0.6))) || (igual >= 3 && TERMINACION.test(pedida.slice(igual)));
};
const enPalabras = (x: string) => sinTildes(x).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/**
 * Si lo encontrado tiene que ver con lo pedido. Cuando una palabra no está, Pagefind le va sacando letras del final hasta
 * dar con algo: sirve para «contrasenia», pero «kubernetes» termina en cualquier página que diga «k». halladas son las
 * palabras que coincidieron en los resultados, con sus títulos; cada palabra pedida tiene que parecerse a alguna.
 */
export function encontroLoPedido(pedidas: string, halladas: string[]): boolean {
  const hay = halladas.flatMap(enPalabras);
  return enPalabras(pedidas).every((p) => hay.some((h) => parecida(p, h)));
}

export interface Trozo {
  texto: string;
  marcada: boolean;
}
/**
 * El pedazo del texto con más palabras encontradas. Se arma acá y no con el extracto de Pagefind, que viene en HTML y
 * confunde un «&lt;» escrito en una lectura con un «<». El texto empieza con la capacidad, que en el resultado ya se ve
 * arriba (yaDicho): el extracto sale de lo que sigue, donde se explica.
 */
export function extractoDe(content: string, locations: number[], yaDicho = "", largo = 24): Trozo[] {
  const palabras = content.split(/\s+/);
  const minimo = yaDicho && content.startsWith(yaDicho) ? yaDicho.split(/\s+/).length : 0;
  const marcadas = new Set(locations.filter((l) => l >= minimo));
  if (!marcadas.size) return [];
  const cuantas = (desde: number) => [...marcadas].filter((l) => l >= desde && l < desde + largo).length;
  const desde = [...marcadas].map((l) => Math.max(minimo, l - 4)).reduce((a, b) => (cuantas(b) > cuantas(a) ? b : a));
  const trozos = palabras.slice(desde, desde + largo).map((texto, i) => ({ texto: `${i ? " " : ""}${texto}`, marcada: marcadas.has(desde + i) }));
  if (desde > minimo) trozos.unshift({ texto: "…", marcada: false });
  if (desde + largo < palabras.length) trozos.push({ texto: "…", marcada: false });
  return trozos;
}
