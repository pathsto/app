// En el navegador: leer el avance guardado en este navegador, para Mi avance. Las clases y, de la evaluación de las
// materias, el verdadero o falso aprobado, los intentos de la lista y las pruebas de los desafíos.
import { conSusVersiones } from "./clase-suya";
import { claveLocal } from "./local";
import { fechasDeEstados, leerEstadoLocal, type EstadoLocal } from "./avance";
import { evaluacionLocal } from "./evaluarte-cliente";
import { pruebasLocales } from "./desafio-cliente";
import type { DatosEvaluacion, ReglaEvaluacion } from "./aprobacion";
import { juntarDatos, type DatosAvance, type Trozo } from "./datos-avance";

export type Catalogo = { ambito: string; clase: string; antes?: string }[];
/**
 * Las materias con evaluación o con desafíos escritos: con qué ámbito se guarda y su id (ver catalogoEvaluaciones en
 * contenido.ts). soloLeer: qué pide, para leer sin guardar nada (ver evaluacionLocal).
 */
export type CatalogoEvaluaciones = { ambito: string; materia: string; soloLeer?: ReglaEvaluacion }[];

/**
 * Lo de la evaluación de cada materia en este navegador: "<ámbito> <materia>" → verdadero o falso, intentos, desafíos y
 * aprobaciones. reglas, con la misma clave: qué pide cada una, para guardar las que se cumplen (evaluacionLocal).
 */
export function evaluacionesLocales(catalogo: CatalogoEvaluaciones, reglas?: Map<string, ReglaEvaluacion>): Map<string, DatosEvaluacion> {
  return new Map(
    catalogo.map(({ ambito, materia, soloLeer }) => [
      `${ambito} ${materia}`,
      { ...evaluacionLocal(ambito, materia, reglas?.get(`${ambito} ${materia}`), soloLeer), desafios: pruebasLocales(ambito, materia) },
    ]),
  );
}

/** Lo guardado en este navegador de una clase, y si la conserva terminada de antes de un cambio (conSusVersiones). Pasa antes las claves viejas a la nueva (claveLocal). */
export function estadoLocal(ambito: string, clase: string, antes?: string): EstadoLocal | null {
  try {
    return conSusVersiones(ambito, clase, leerEstadoLocal(localStorage.getItem(claveLocal(ambito, clase, antes))), antes);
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

/**
 * Los datos de Mi avance, de todos sus trozos (datos-avance.ts). null si alguno no llegó o no es lo que tiene que ser: con
 * una parte, lo que falta se vería como sin empezar. "viejos" si alguno ya no existe (404): el sitio se volvió a
 * armar y esta página es la de antes. Son archivos del sitio, iguales para todos; no manda nada.
 */
export async function traerDatos(trozos: string[], cache: RequestCache = "default"): Promise<DatosAvance | "viejos" | null> {
  let viejos = false;
  try {
    const llegaron = await Promise.all(
      trozos.map(async (url) => {
        const r = await fetch(url, { cache, signal: AbortSignal.timeout(20_000) });
        if (r.status === 404) viejos = true;
        if (!r.ok) throw new Error(`${url}: ${r.status}`);
        const trozo = (await r.json()) as Trozo;
        if (!Object.values(trozo).length || !Object.values(trozo).every(Array.isArray)) throw new Error(`${url}: no son datos de Mi avance`);
        return trozo;
      }),
    );
    return juntarDatos(llegaron);
  } catch {
    return viejos ? "viejos" : null;
  }
}
