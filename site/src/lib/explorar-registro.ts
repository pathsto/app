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
  /** El texto para leer, ya en HTML. Nunca soluciones, preguntas ni errores plantados. */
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
  const meta = (nombre: string, valor?: string) => (valor ? `<i data-pagefind-meta="${nombre}[data-v]" data-v="${escapar(valor)}"></i>` : "");
  const lista = (textos: string[], peso: number) => textos.map((x) => `<p data-pagefind-weight="${peso}">${escapar(conPunto(plano(x)))}</p>`).join("");
  return (
    `<!doctype html><html lang="${escapar(idioma)}"><body data-pagefind-body>` +
    `<i data-pagefind-filter="tipo[data-v]" data-v="${r.tipo}"></i><i data-pagefind-sort="orden[data-v]" data-v="${orden}"></i>` +
    meta("tipo", r.tipo) +
    meta("lugar", r.lugar) +
    meta("capacidad", r.capacidades[0] && plano(r.capacidades[0])) +
    meta("lengua", r.sinTraducir) +
    meta("borrador", r.borrador ? "si" : undefined) +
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
const VACIAS: Record<string, string> = {
  es: "a al algo como con cual cuando de del donde el en entre es eso esta este esto la las lo los me mi mis para pero por porque que quien se si sin sobre su sus un una uno unas unos y o aprender aprendo entender estudiar hacer necesito poder puedo quiero querria saber",
  en: "a an and are at be by do does for from how i in into is it its me my of on or so that the this to what when where which who why with about can could learn learning know make need study understand want would",
};
const sinTildes = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Lo que se le pide a Pagefind: sin las palabras vacías, salvo que no quede nada o que la búsqueda vaya entre comillas. */
export function palabrasDe(q: string, idioma: string): string {
  if (/^\s*".+"\s*$/.test(q)) return q;
  const vacias = new Set((VACIAS[idioma] ?? "").split(" "));
  const quedan = q.split(/\s+/).filter((x) => x && !vacias.has(sinTildes(x).replace(/[^\p{L}\p{N}]/gu, "")));
  return quedan.join(" ") || q;
}

const parecida = (pedida: string, hallada: string) => {
  let igual = 0;
  while (igual < pedida.length && pedida[igual] === hallada[igual]) igual++;
  return igual >= Math.min(pedida.length, Math.max(3, Math.floor(pedida.length / 2)));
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
