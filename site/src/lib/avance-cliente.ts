// En el navegador: leer el avance que quedó guardado sin cuenta y sumarlo a la cuenta al entrar.
// Lo usan la página de entrar (después de canjear el link) y Mi avance (por si entró antes de que esto existiera).
import { api, claveLocal } from "./api";
import { cuerpoFusion, fechasDeEstados, leerEstadoLocal, type EstadoLocal } from "./avance";

export type Catalogo = { ambito: string; clase: string; version: string; antes?: string }[];

/** Lo guardado en este navegador de una clase. Pasa antes las claves viejas a la nueva (claveLocal). */
export function estadoLocal(ambito: string, clase: string, antes?: string): EstadoLocal | null {
  try {
    return leerEstadoLocal(localStorage.getItem(claveLocal(ambito, clase, antes)));
  } catch {
    return null;
  }
}

/** Pasos completos de cada clase en este navegador: "<ámbito> <clase>" → cuántos. */
export function pasosLocales(catalogo: Catalogo): Map<string, number> {
  const n = new Map<string, number>();
  for (const { ambito, clase, antes } of catalogo) {
    const e = estadoLocal(ambito, clase, antes);
    if (e) n.set(`${ambito} ${clase}`, Math.max(n.get(`${ambito} ${clase}`) ?? 0, e.completos.length));
  }
  return n;
}

/** Las fechas de los pasos completados en este navegador (una por paso) y cuántos pasos no tienen fecha. */
export function fechasLocales(catalogo: Catalogo): { fechas: string[]; sinFecha: number } {
  const vistas = new Set<string>();
  const estados: EstadoLocal[] = [];
  for (const { ambito, clase, antes } of catalogo) {
    if (vistas.has(`${ambito} ${clase}`)) continue;
    vistas.add(`${ambito} ${clase}`);
    const e = estadoLocal(ambito, clase, antes);
    if (e) estados.push(e);
  }
  return fechasDeEstados(estados);
}

const ULTIMA = "gufa-fusion";

/**
 * Sube a la cuenta lo que este navegador tiene y la cuenta no (la API no pisa nada y se puede repetir).
 * Si lo que hay es igual a lo último que se subió desde este navegador, no manda nada.
 * Devuelve cuánto agregó la cuenta (0 si no había nada nuevo).
 */
export async function fusionarConCuenta(catalogo: Catalogo, email: string): Promise<number> {
  const cuerpo = cuerpoFusion(catalogo, (ambito, clase) => {
    const antes = catalogo.find((c) => c.ambito === ambito && c.clase === clase && c.antes)?.antes;
    return estadoLocal(ambito, clase, antes);
  });
  if (!cuerpo.clases.length) return 0;
  const firma = `${email} ${JSON.stringify(cuerpo)}`;
  try {
    if (sessionStorage.getItem(ULTIMA) === firma) return 0;
  } catch {
    // Sin sessionStorage se manda igual.
  }
  const r = await api<{ agregados: { pasos: number; fechas?: number; entregas: number; autoevaluaciones: number } }>("/progreso/fusionar", { body: cuerpo });
  try {
    sessionStorage.setItem(ULTIMA, firma);
  } catch {
    // Nada que hacer.
  }
  return r.agregados.pasos + (r.agregados.fechas ?? 0) + r.agregados.entregas + r.agregados.autoevaluaciones;
}
