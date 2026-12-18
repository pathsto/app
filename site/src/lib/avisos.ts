// El alias y el aviso para guardar el avance (docs/llevar-avance.md, «El alias y el aviso»).
//
// El alias es cómo quiere que la llamemos la persona que estudia: opcional, no hace falta el nombre real. Es parte del
// avance (gufa:alias): queda en este navegador y, con una llave, viaja cifrado en el bulto como lo demás; el servidor no
// lo ve. Guarda la fecha en que se escribió, así al juntar dos avances gana el más nuevo, también si se borró (alias
// vacío): borrarlo en un dispositivo lo borra en los otros.
//
// El aviso para guardar aparece sin llave y después del primer logro (el primer paso completo de una clase que no sea la
// pregunta previa, una clase terminada, un repaso, un intento), nunca antes de aprender nada. Si se descarta, vuelve recién con CADA logros más. Lo que hace falta para eso (los logros y si
// se descartó o se salteó la pregunta del alias) es de este dispositivo: gufa-avisos, sin «:», no viaja.
//
// Las funciones puras se prueban con node --test (tools/avisos.test.mjs). Los scripts en línea de PreguntaAlias.astro y
// AvisoGuardar.astro repiten tocaPreguntar y tocaGuardar para decidir antes de pintar (sin correr la página).

/** El alias, en el avance (viaja). */
export const CLAVE_ALIAS = "gufa:alias";
/** Lo de los avisos en este dispositivo (no viaja). */
export const CLAVE_AVISOS = "gufa-avisos";
/** El largo máximo de un alias, en caracteres. */
export const LARGO_ALIAS = 40;
/** Después de descartar el aviso, cuántos logros nuevos hacen falta para que vuelva. */
export const CADA = 3;
/** Cuántos logros recuerda (alcanza para contar; no es un historial). */
const LOGROS = 200;

export interface Alias {
  /** Vacío: se borró. */
  alias: string;
  /** ISO 8601: cuándo se escribió o se borró. */
  fecha: string;
}

export interface Avisos {
  /** Se salteó la pregunta del alias en este dispositivo. */
  alias?: "salteado";
  /** Los logros de este dispositivo, sin repetir: "clase:<clave>", "repaso:<…>", etc. */
  logros: string[];
  /** Cuántos logros había al descartar el aviso por última vez. */
  descartado?: number;
}

// Invisibles que no suman nada a un nombre: los de formato (\p{Cf}: ancho cero, dirección, guion blando, etiquetas) y los
// rellenos que se ven en blanco. El unidor de ancho cero (U+200D) se queda solo entre dos caracteres: arma emojis como 🧑‍💻.
const INVISIBLES = /(?!\u200D)[\p{Cf}\u034F\u115F\u1160\u2800\u3164\uFFA0]/gu;
const UNIDOR_SUELTO = /^\u200D+|\u200D+$|\u200D+(?=\s)|(?<=\s)\u200D+/g;

/** Un alias limpio: sin caracteres de control ni invisibles, espacios simples, hasta LARGO_ALIAS caracteres. */
export function limpiarAlias(x: unknown): string {
  if (typeof x !== "string") return "";
  const recortar = (y: string) => y.replace(/\s+/g, " ").trim().replace(UNIDOR_SUELTO, "").trim();
  const plano = recortar(x.normalize("NFC").replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, " ").replace(INVISIBLES, ""));
  return recortar([...plano].slice(0, LARGO_ALIAS).join(""));
}

/** El alias guardado (de localStorage o de un bulto). null si no hay o no se entiende. */
export function leerAlias(texto: string | null | undefined): Alias | null {
  if (typeof texto !== "string") return null;
  try {
    const o = JSON.parse(texto);
    if (!o || typeof o !== "object" || typeof o.fecha !== "string" || !Number.isFinite(Date.parse(o.fecha))) return null;
    return { alias: limpiarAlias(o.alias), fecha: o.fecha };
  } catch {
    return null;
  }
}

export const textoAlias = (alias: string, ahora = new Date()): string => JSON.stringify({ alias: limpiarAlias(alias), fecha: ahora.toISOString() });

export function leerAvisos(texto: string | null | undefined): Avisos {
  try {
    const o = JSON.parse(texto ?? "null");
    if (!o || typeof o !== "object") return { logros: [] };
    const a: Avisos = { logros: Array.isArray(o.logros) ? o.logros.filter((x: unknown) => typeof x === "string") : [] };
    if (o.alias === "salteado") a.alias = "salteado";
    if (Number.isInteger(o.descartado) && o.descartado >= 0) a.descartado = o.descartado;
    return a;
  } catch {
    return { logros: [] };
  }
}

/**
 * Si toca preguntar el alias: nunca se escribió (ni se borró), no se salteó en este dispositivo y todavía no hay logros.
 * Es una pregunta para el principio: si nadie la contestó hasta el primer paso completo, no vuelve a aparecer (se cambia
 * en Mi avance).
 */
export const tocaPreguntar = (alias: Alias | null, avisos: Avisos): boolean => alias === null && avisos.alias !== "salteado" && avisos.logros.length === 0;

/** Si toca el aviso para guardar: sin llave, con al menos un logro y, si se descartó, con CADA logros más desde entonces. */
export const tocaGuardar = (avisos: Avisos, conLlave: boolean): boolean =>
  !conLlave && avisos.logros.length >= 1 && (avisos.descartado === undefined || avisos.logros.length >= avisos.descartado + CADA);

/** Suma un logro (si es nuevo). */
export function conLogro(avisos: Avisos, id: string): Avisos {
  if (avisos.logros.includes(id)) return avisos;
  const logros = [...avisos.logros, id];
  // Si se llena, se olvidan los más viejos y el descarte se corre con ellos, así la cuenta sigue igual.
  const sobran = Math.max(0, logros.length - LOGROS);
  return { ...avisos, logros: logros.slice(sobran), ...(avisos.descartado !== undefined ? { descartado: Math.max(0, avisos.descartado - sobran) } : {}) };
}

export const descartar = (avisos: Avisos): Avisos => ({ ...avisos, descartado: avisos.logros.length });

// --- En el navegador.

const leer = (k: string): string | null => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const escribir = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    // Sin localStorage no queda guardado: sigue andando.
  }
};

export const aliasGuardado = (): Alias | null => leerAlias(leer(CLAVE_ALIAS));
/** El alias para mostrar: "" si no hay. */
export const aliasActual = (): string => aliasGuardado()?.alias ?? "";
export const avisosGuardados = (): Avisos => leerAvisos(leer(CLAVE_AVISOS));
const guardarAvisos = (a: Avisos) => escribir(CLAVE_AVISOS, JSON.stringify(a));

/** Escribe el alias (vacío lo borra, dejando la fecha para que el borrado viaje) y avisa a la página. */
export function guardarAlias(alias: string): string {
  const limpio = limpiarAlias(alias);
  escribir(CLAVE_ALIAS, textoAlias(limpio));
  dispatchEvent(new CustomEvent("gufa:alias", { detail: limpio }));
  return limpio;
}

export function saltearAlias() {
  guardarAvisos({ ...avisosGuardados(), alias: "salteado" });
}

/** Anota un logro de este dispositivo y avisa a la página (el aviso para guardar puede aparecer). */
export function logro(id: string) {
  const antes = avisosGuardados();
  const despues = conLogro(antes, id);
  if (despues !== antes) guardarAvisos(despues);
  dispatchEvent(new CustomEvent("gufa:logro", { detail: id }));
}

export function descartarAviso() {
  guardarAvisos(descartar(avisosGuardados()));
}
