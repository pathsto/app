// Agrupa los pasos de una clase en bloques con título y estima cuánto lleva cada paso.
// No lee archivos: recibe funciones para leerlos, así se prueba sin contenido real
// y el navegador puede importar duracion() sin arrastrar node:fs.
// Los nombres ("Para arrancar", "Lectura"…) salen del traductor del idioma de la página; por defecto, castellano.
import { crearTraductor, type T } from "./traductor.ts";
import es from "../textos/es.json" with { type: "json" };

const CASTELLANO = crearTraductor("es", es);

export interface PasoBase {
  id: string;
  tipo: string;
  titulo?: string;
  [k: string]: unknown;
}

export interface FichaBase {
  titulo?: string;
  tipo: string;
  minutos?: number;
}

export interface Lector {
  /** Texto de un archivo de la clase (Markdown). */
  texto(archivo: string): string;
  /** Tipos de las preguntas de una autoevaluación ("opcion" | "abierta"). */
  preguntas(archivo: string): { tipo: string }[];
  /** La ficha de recursos.json, si existe. */
  ficha(ref: string): FichaBase | undefined;
}

export interface PasoEnRecorrido {
  paso: PasoBase;
  /** Posición en la clase, desde 0. */
  i: number;
  /** Qué tipo de paso es, en palabras: "Lectura", "Chequeo", "Video"… */
  tipo: string;
  /** De qué trata: el título del paso o lo que se pueda sacar de su contenido. */
  titulo: string;
  /** Cuántas preguntas tiene, si el título no lo dice. */
  cantidad?: string;
  minutos: number;
}

export interface Bloque {
  /** "arranque", "bloque" (lectura + chequeo), "practica" o "cierre". */
  clase: "arranque" | "bloque" | "practica" | "cierre";
  titulo: string;
  pasos: PasoEnRecorrido[];
  minutos: number;
}

/** 7 → "7 min", 60 → "1 h", 160 → "2 h 40 min". */
export function duracion(min: number): string {
  const m = Math.max(1, Math.round(min));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const resto = m % 60;
  return resto ? `${h} h ${resto} min` : `${h} h`;
}

/** Un total de 5 en 5 minutos: "5 h", no "5 h 1 min". */
export const aprox = (min: number) => duracion(redondear(min));

/** "te quedan alrededor de 4 min". En singular con una sola unidad: "te queda alrededor de 1 h". */
const resta = (min: number, t: T) => t("progreso.resta", { n: [1, 60].includes(min) ? 1 : 2, t: duracion(min) });

/** El total de una clase, como se anuncia: desde una hora, a la media hora más cercana. */
const totalDeClase = (min: number) => (min < 60 ? min : Math.round(min / 30) * 30);

/**
 * Lo que queda de una clase, desde los 10 minutos de 5 en 5: "te quedan alrededor de 3 h 25 min". Nunca más que su total, ni
 * el que declara ni el que se anuncia: la suma de los pasos, cada uno redondeado, puede dar 63 en una clase de 60.
 */
export const quedan = (min: number, total: number, t: T = CASTELLANO) => resta(Math.min(redondear(min), total, totalDeClase(total)), t);

/** Lo que queda de una lectura, siempre al minuto: de 5 en 5, a una de 14 minutos le podrían quedar 15. */
export const quedanDeLectura = (min: number, t: T = CASTELLANO) => resta(Math.max(1, Math.round(min)), t);

/** El tiempo de un desafío, tal como se declara: "alrededor de 1 hora y 15 minutos". */
export function alrededor(min: number, t: T = CASTELLANO): string {
  const h = Math.floor(min / 60), m = min % 60, minutos = t("tiempo.minutos", { n: m }), horas = t("tiempo.horas", { n: h });
  return t("tiempo.alrededor", { t: !h ? minutos : !m ? horas : t(m === 30 ? "tiempo.yMedia" : "tiempo.yMinutos", { horas, minutos }) });
}

/** El de una clase: desde una hora, a la media hora más cercana. 207 → "alrededor de 3 horas y media". */
export const alrededorDeClase = (min: number, t: T = CASTELLANO) => alrededor(totalDeClase(min), t);

/** Redondea una estimación para no prometer precisión que no tiene: de 5 en 5 desde los 10 minutos. */
export function redondear(min: number): number {
  if (min < 10) return Math.max(1, Math.round(min));
  return Math.round(min / 5) * 5;
}

const TIPOS_PASO = ["pregunta_previa", "lectura", "recurso", "practica", "error_plantado", "autoevaluacion", "entrega"];
const TIPOS_FICHA = ["video", "articulo", "documento", "libro", "curso"];

const MIN_TITULO = /\s*\((\d+)\s*min(?:utos)?\)\s*$/i;
/** "Sin mirar · 3 min", "Dos usos · sin apuntes, 3 min" o "Sin mirar (3 min)": los minutos al final del título de un paso. */
const MIN_PASO = /\s*(?:[·,]\s*(\d+)\s*min(?:utos)?\.?|\((\d+)\s*min(?:utos)?\))\s*$/i;

/** El título de un paso sin los minutos del final, y esos minutos si los declara. */
export function minutosTitulo(titulo: string): { titulo: string; minutos: number | null } {
  const m = titulo.match(MIN_PASO);
  if (!m) return { titulo: titulo.trim(), minutos: null };
  return { titulo: titulo.slice(0, m.index).trim(), minutos: Number(m[1] ?? m[2]) };
}

/** El primer encabezado # del Markdown, sin el "(7 min)" del final. */
export function tituloMd(md: string): string | null {
  const h1 = md.match(/^#\s+(.+?)\s*$/m);
  return h1 ? h1[1].replace(MIN_TITULO, "").trim() : null;
}

/** Minutos que declara el Markdown: el "(N min)" del título, o la suma de los "(N min)" de sus secciones. */
export function minutosMd(md: string): number | null {
  const encabezados = md.match(/^#{1,6}\s+.+$/gm) ?? [];
  const h1 = encabezados.find((e) => /^#\s/.test(e));
  const delTitulo = h1?.match(MIN_TITULO);
  if (delTitulo) return Number(delTitulo[1]);
  const secciones = encabezados.map((e) => e.match(MIN_TITULO)).filter((m) => m !== null);
  return secciones.length ? secciones.reduce((a, m) => a + Number(m![1]), 0) : null;
}

const segundos = (m?: unknown) => (typeof m === "string" ? m.split(":").reduce((a, b) => a * 60 + Number(b), 0) : 0);
const palabras = (md: string) => md.split(/\s+/).filter(Boolean).length;
/** "Caso ficticio: dejaste el celular en un colectivo." de un texto más largo. */
const primeraOracion = (t: string) => {
  const o = t.match(/^.+?[.?!](?=\s|$)/)?.[0] ?? t;
  return o.length > 80 ? `${o.slice(0, 77).trimEnd()}…` : o;
};

/**
 * Arma los bloques de la clase:
 * - "Para arrancar": lo que va antes de la primera lectura (pregunta previa, repaso, apertura).
 * - "Bloque N · <tema>": cada lectura con lo que le sigue hasta su chequeo. El tema sale del título de la lectura.
 * - "Para practicar": recursos sueltos, práctica y error plantado.
 * - "Para cerrar": la autoevaluación final y la entrega.
 *
 * Los minutos que declara el título del paso ("Sin mirar · 3 min" o "(3 min)") y los que declara el contenido
 * (título "(7 min)" de un Markdown, minutos de la ficha, tramo desde–hasta)
 * se respetan; el resto se estima y se ajusta para que la suma dé los minutos de la clase.
 */
export function armarRecorrido(pasos: PasoBase[], minutosClase: number, leer: Lector, t: T = CASTELLANO): Bloque[] {
  const nombre = (tipo: string) => (TIPOS_PASO.includes(tipo) ? t(`tipo.${tipo}`) : tipo);
  const ARRANCAR = t("bloque.arrancar");
  const PRACTICAR = t("bloque.practicar");
  const CERRAR = t("bloque.cerrar");
  const bloques: Bloque[] = [];
  let abierto: Bloque | null = null; // el bloque de lectura que todavía espera su chequeo
  let lecturas = 0;
  const estimados: PasoEnRecorrido[] = [];

  const grupo = (clase: Bloque["clase"], titulo: string) => {
    const ultimo = bloques.at(-1);
    if (ultimo && ultimo.clase === clase && clase !== "bloque") return ultimo;
    const nuevo: Bloque = { clase, titulo, pasos: [], minutos: 0 };
    bloques.push(nuevo);
    return nuevo;
  };

  pasos.forEach((paso, i) => {
    const s = (k: string) => (typeof paso[k] === "string" ? (paso[k] as string) : "");
    const delPaso = minutosTitulo(paso.titulo ?? "");
    const propio = delPaso.titulo && delPaso.titulo.toLowerCase() !== nombre(paso.tipo).toLowerCase() ? delPaso.titulo : null;
    let tipo = nombre(paso.tipo);
    let titulo = propio;
    let cantidad: string | undefined;
    let minutos: number | null = null;
    let estimado = 0;
    let destino: Bloque;

    switch (paso.tipo) {
      case "pregunta_previa": {
        titulo ??= primeraOracion(s("texto"));
        estimado = 5;
        destino = abierto ?? grupo(lecturas ? "practica" : "arranque", lecturas ? PRACTICAR : ARRANCAR);
        break;
      }
      case "lectura": {
        const md = leer.texto(s("archivo"));
        lecturas++;
        titulo ??= tituloMd(md) ?? t("recorrido.lecturaN", { n: lecturas });
        minutos = minutosMd(md);
        estimado = Math.ceil(palabras(md) / 200);
        abierto = { clase: "bloque", titulo: t("bloque.lectura", { n: lecturas, titulo }), pasos: [], minutos: 0 };
        bloques.push(abierto);
        destino = abierto;
        break;
      }
      case "recurso": {
        const f = leer.ficha(s("ref"));
        tipo = f && TIPOS_FICHA.includes(f.tipo) ? t(`ficha.${f.tipo}`) : t("tipo.recurso");
        titulo ??= f?.titulo ?? t("tipo.recurso");
        const tramo = segundos(paso.hasta) - segundos(paso.desde);
        minutos = tramo > 0 ? Math.ceil(tramo / 60) : (f?.minutos ?? null);
        estimado = 10;
        destino = abierto ?? grupo(lecturas ? "practica" : "arranque", lecturas ? PRACTICAR : ARRANCAR);
        break;
      }
      case "autoevaluacion": {
        const qs = leer.preguntas(s("archivo"));
        estimado = qs.reduce((a, q) => a + (q.tipo === "abierta" ? 2 : 1), 0);
        const n = t("recorrido.preguntas", { n: qs.length });
        // Un chequeo que se sumó después lleva su título, que es como lo nombra el aviso de la clase, y al lado cuántas preguntas tiene.
        if (paso.agregado && propio) cantidad = n;
        if (abierto) {
          tipo = t("tipo.chequeo");
          if (!cantidad) titulo = t("recorrido.sobreBloque", { preguntas: n });
          destino = abierto;
          abierto = null;
        } else if (!lecturas) {
          tipo = paso.id === "repaso" ? t("tipo.repaso") : tipo;
          titulo ??= t("recorrido.anteriores", { preguntas: n });
          destino = grupo("arranque", ARRANCAR);
        } else {
          titulo ??= n;
          destino = grupo("cierre", CERRAR);
        }
        break;
      }
      case "practica":
      case "error_plantado": {
        const md = leer.texto(s("archivo"));
        titulo ??= tituloMd(md) ?? tipo;
        minutos = minutosMd(md);
        estimado = paso.tipo === "practica" ? 30 : 15;
        abierto = null;
        destino = grupo("practica", PRACTICAR);
        break;
      }
      case "entrega": {
        titulo ??= tituloMd(leer.texto(s("plantilla"))) ?? tipo;
        estimado = 20;
        abierto = null;
        destino = grupo("cierre", CERRAR);
        break;
      }
      default: {
        titulo ??= tipo;
        estimado = 5;
        destino = abierto ?? grupo("practica", PRACTICAR);
      }
    }

    // Los minutos del título del paso ("Sin mirar · 3 min") mandan sobre los del contenido y sobre la estimación.
    if (delPaso.minutos !== null) minutos = delPaso.minutos;
    const p: PasoEnRecorrido = { paso, i, tipo, titulo: titulo ?? tipo, minutos: minutos ?? estimado, ...(cantidad ? { cantidad } : {}) };
    if (minutos === null) estimados.push(p);
    destino.pasos.push(p);
  });

  // Lo estimado se estira o se achica para que el total coincida con los minutos que declara la clase.
  const declarados = bloques.flatMap((b) => b.pasos).reduce((a, p) => a + p.minutos, 0) - estimados.reduce((a, p) => a + p.minutos, 0);
  const sobran = minutosClase - declarados;
  const sumaEstimados = estimados.reduce((a, p) => a + p.minutos, 0);
  if (sobran > 0 && sumaEstimados > 0 && sobran !== sumaEstimados) {
    const factor = sobran / sumaEstimados;
    for (const p of estimados) p.minutos = redondear(p.minutos * factor);
  }
  for (const b of bloques) b.minutos = b.pasos.reduce((a, p) => a + p.minutos, 0);
  return bloques;
}
