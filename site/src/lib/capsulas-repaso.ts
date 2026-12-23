// El avance en un curso en cápsulas y el repaso espaciado, sin DOM: lo usa la página de cada unidad en el navegador
// (capsulas-cliente.ts) y lo prueba tools/capsulas.test.mjs.
//
// Cada cápsula guarda su avance como una clase, con la misma forma y la misma API (docs/capsulas.md): carrera = el id
// del curso, clase = <unidad>/<NN>, un solo paso («leida», que se completa al contestar todas sus preguntas) y las
// respuestas como autoevaluaciones. Las de repaso se guardan como la pregunta repaso-<días>-<intento>-<id>.
//
// El repaso: a los días que dice el curso (por defecto 1, 3, 7 y 21) de haber leído una cápsula, vuelve una de sus
// preguntas de repaso (o, si no tiene, de las suyas), intercalada con las cápsulas nuevas. Si pasaron varios de esos días
// sin repasar, vuelve una sola vez, la del último que pasó. Si la respuesta estuvo mal, la misma pregunta vuelve al día
// siguiente, hasta acertarla. Nunca más de un repaso por cápsula en el mismo día.

export const LEIDA = "leida";
export const PREFIJO_REPASO = "repaso-";

export interface Respuesta {
  respuesta: string;
  correcta: boolean | null;
}
export interface EstadoCapsula {
  completos: string[];
  /** Cuándo se completó cada paso (ISO 8601): acá, cuándo se leyó. */
  fechas: Record<string, string>;
  entregas: Record<string, string>;
  autoev: Record<string, Respuesta>;
  /** Cuándo se contestó cada repaso (ISO 8601), por su clave repaso-<días>-<pregunta>. */
  repasos: Record<string, string>;
}

export const vacio = (): EstadoCapsula => ({ completos: [], fechas: {}, entregas: {}, autoev: {}, repasos: {} });

/** Lo guardado en el navegador, con la forma de siempre aunque falten partes o venga roto. */
export function leerEstado(texto: string | null): EstadoCapsula {
  try {
    const e = JSON.parse(texto ?? "null");
    if (!e || typeof e !== "object") return vacio();
    const objeto = (x: unknown) => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, never>) : {});
    return {
      completos: Array.isArray(e.completos) ? e.completos.filter((x: unknown) => typeof x === "string") : [],
      fechas: objeto(e.fechas),
      entregas: objeto(e.entregas),
      autoev: objeto(e.autoev),
      repasos: objeto(e.repasos),
    };
  } catch {
    return vacio();
  }
}

export const claveRepaso = (dias: number, intento: number, pregunta: string) => `${PREFIJO_REPASO}${dias}-${intento}-${pregunta}`;
export const esRepaso = (clave: string) => clave.startsWith(PREFIJO_REPASO);
/** Lo que dice una clave de repaso: { dias, intento, pregunta }, o null si no es una. */
export function leerClaveRepaso(clave: string): { dias: number; intento: number; pregunta: string } | null {
  const m = /^repaso-(\d+)-(\d+)-(.+)$/.exec(clave);
  return m ? { dias: Number(m[1]), intento: Number(m[2]), pregunta: m[3] } : null;
}

const dosCifras = (n: number) => String(n).padStart(2, "0");
/** El día de una fecha en la zona horaria de quien lee: "2026-12-16". */
export function dia(fecha: string | Date): string {
  const d = typeof fecha === "string" ? new Date(fecha) : fecha;
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${dosCifras(d.getMonth() + 1)}-${dosCifras(d.getDate())}`;
}
/** Días de un día a otro: "2026-12-15" → "2026-12-22" es 7. */
export function diasEntre(desde: string, hasta: string): number {
  const ms = (x: string) => {
    const [a, m, d] = x.split("-").map(Number);
    return Date.UTC(a, m - 1, d);
  };
  return Math.round((ms(hasta) - ms(desde)) / 86_400_000);
}

/** ¿Está leída? Una cápsula se da por leída al contestar todas sus preguntas; una parte de un atajo sin preguntas, al marcarla. */
export const leida = (e: EstadoCapsula) => e.completos.includes(LEIDA);
/** Completó un paso o guardó una respuesta. Abrirla no la empieza. */
export const empezada = (e: EstadoCapsula) => [e.completos, Object.keys(e.entregas), Object.keys(e.autoev)].some((x) => x.length > 0);
/** Contestó todas las preguntas de la cápsula (no las de repaso). */
export const todasRespondidas = (e: EstadoCapsula, preguntas: string[]) => preguntas.length > 0 && preguntas.every((q) => q in e.autoev);

/** El día de repaso que toca hoy para una cápsula leída tal día: el último de la lista que ya pasó, o null. */
export function etapa(leidaEl: string, dias: number[], hoy: Date): number | null {
  const desde = dia(leidaEl);
  if (!desde) return null;
  const pasaron = diasEntre(desde, dia(hoy));
  const debidas = dias.filter((d) => d <= pasaron);
  return debidas.length ? Math.max(...debidas) : null;
}

export interface Pendiente {
  id: string;
  dias: number;
  /** 1 la primera vez; 2, 3… si las anteriores estuvieron mal. */
  intento: number;
  pregunta: string;
  leidaEl: string;
}

/**
 * Los repasos que tocan hoy, de las cápsulas leídas más antes a las más recientes. Por cápsula, a lo sumo uno: el del
 * último día de repaso que ya pasó, si todavía no lo contestó bien y no repasó esa cápsula hoy. La pregunta va rotando
 * entre las de repaso de la cápsula (la primera el primer día, la segunda el segundo, y así); si la contestó mal, vuelve
 * la misma al día siguiente.
 */
export function pendientes(entradas: { id: string; estado: EstadoCapsula; preguntas: string[] }[], dias: number[], hoy: Date): Pendiente[] {
  const orden = [...dias].sort((a, b) => a - b);
  const lista: Pendiente[] = [];
  for (const { id, estado, preguntas } of entradas) {
    const leidaEl = estado.fechas[LEIDA];
    if (!leida(estado) || !leidaEl || !preguntas.length) continue;
    const d = etapa(leidaEl, orden, hoy);
    if (d === null) continue;
    if (Object.values(estado.repasos).some((f) => dia(f) === dia(hoy))) continue;
    const intentos = Object.keys(estado.autoev)
      .map((k) => ({ k, c: leerClaveRepaso(k) }))
      .filter((x) => x.c?.dias === d)
      .sort((a, b) => b.c!.intento - a.c!.intento);
    const ultimo = intentos[0];
    if (!ultimo) lista.push({ id, dias: d, intento: 1, pregunta: preguntas[orden.indexOf(d) % preguntas.length], leidaEl });
    else if (estado.autoev[ultimo.k].correcta === false) lista.push({ id, dias: d, intento: ultimo.c!.intento + 1, pregunta: ultimo.c!.pregunta, leidaEl });
  }
  return lista.sort((a, b) => a.leidaEl.localeCompare(b.leidaEl));
}

/**
 * Las tarjetas en el orden del mazo a partir de donde se retoma: un repaso antes de cada cápsula nueva, y los que sobran
 * al final. Así lo viejo vuelve mezclado con lo nuevo y no todo junto.
 */
export function intercalar<N, R>(nuevas: N[], repasos: R[]): (N | R)[] {
  const out: (N | R)[] = [];
  const n = Math.max(nuevas.length, repasos.length);
  for (let i = 0; i < n; i++) {
    if (i < repasos.length) out.push(repasos[i]);
    if (i < nuevas.length) out.push(nuevas[i]);
  }
  return out;
}

/** Por dónde seguir: la primera cápsula sin leer, en el orden del curso. null si leyó todas. */
export function retomar<T extends { id: string }>(orden: T[], estaLeida: (id: string) => boolean): T | null {
  return orden.find((x) => !estaLeida(x.id)) ?? null;
}

/**
 * Junta lo de la cuenta y lo de este navegador: los pasos de los dos, la primera fecha de cada uno y las respuestas (si
 * una pregunta está en los dos, la de la cuenta).
 */
export function juntar(local: EstadoCapsula, remoto: Partial<EstadoCapsula>): EstadoCapsula {
  const fechas = { ...local.fechas };
  for (const [k, v] of Object.entries(remoto.fechas ?? {})) if (!fechas[k] || v < fechas[k]) fechas[k] = v;
  return {
    completos: [...new Set([...local.completos, ...(remoto.completos ?? [])])],
    fechas,
    entregas: { ...local.entregas, ...(remoto.entregas ?? {}) },
    autoev: { ...local.autoev, ...(remoto.autoev ?? {}) },
    repasos: { ...local.repasos, ...(remoto.repasos ?? {}) },
  };
}
