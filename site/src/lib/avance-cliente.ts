// En el navegador: leer el avance que quedó guardado sin cuenta y sumarlo a la cuenta al entrar.
// Lo usan la página de entrar (después de canjear el link) y Mi avance (por si entró antes de que esto existiera).
// También la evaluación de las materias: el verdadero o falso aprobado, los intentos de la lista y las pruebas de los
// desafíos que marcó como pasadas. Y las respuestas del verdadero o falso, para la cola de repaso.
import { api, claveLocal } from "./api";
import { cuerpoFusion, fechasDeEstados, leerEstadoLocal, type EstadoLocal } from "./avance";
import { intentosListaLocales, intentosLocales } from "./evaluarte-cliente";
import { pruebasLocales } from "./desafio-cliente";
import { respuestasVfLocales } from "./repaso-cliente";
import type { DatosEvaluacion } from "./aprobacion";

export type Catalogo = { ambito: string; clase: string; version: string; antes?: string }[];
/**
 * Las materias con evaluación o con desafíos escritos: con qué ámbito se guarda, su id y su versión (ver
 * catalogoEvaluaciones en contenido.ts).
 */
export type CatalogoEvaluaciones = { ambito: string; materia: string; version: string }[];

/** Lo de la evaluación de cada materia en este navegador: "<ámbito> <materia>" → verdadero o falso, intentos y desafíos. */
export function evaluacionesLocales(catalogo: CatalogoEvaluaciones): Map<string, DatosEvaluacion> {
  return new Map(
    catalogo.map(({ ambito, materia }) => [
      `${ambito} ${materia}`,
      { verdaderoFalso: intentosLocales(ambito, materia).some((i) => i.aprobado), intentos: intentosListaLocales(ambito, materia), desafios: pruebasLocales(ambito, materia) },
    ]),
  );
}

/**
 * El cuerpo de la fusión para la evaluación: el último verdadero o falso aprobado de cada materia, sus intentos de la lista
 * las pruebas de sus desafíos y las respuestas del verdadero o falso (intentos y repasos).
 */
function fusionEvaluaciones(catalogo: CatalogoEvaluaciones) {
  const clases = [];
  const intentos = [];
  const desafios = [];
  const respuestasVf = [];
  for (const { ambito, materia, version } of catalogo) {
    const aprobado = intentosLocales(ambito, materia).filter((i) => i.aprobado).at(-1);
    if (aprobado) clases.push({ carrera: ambito, clase: `${materia}/evaluacion`, version, autoev: { "verdadero-falso-aprobado": { respuesta: JSON.stringify(aprobado), correcta: true } } });
    for (const i of intentosListaLocales(ambito, materia)) intentos.push({ carrera: ambito, materia, version, ...i });
    for (const p of pruebasLocales(ambito, materia)) desafios.push({ carrera: ambito, materia, version, ...p });
    for (const r of respuestasVfLocales(ambito, materia)) respuestasVf.push({ carrera: ambito, materia, version, ...r });
  }
  // La API recibe hasta 1000 por vez: van las más nuevas (las viejas ya no cambian la cola de repaso).
  respuestasVf.sort((x, y) => x.fecha.localeCompare(y.fecha));
  return { clases, intentos, desafios, respuestasVf: respuestasVf.slice(-1_000) };
}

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
export async function fusionarConCuenta(catalogo: Catalogo, cuenta: string, evaluaciones: CatalogoEvaluaciones = []): Promise<number> {
  const deClases = cuerpoFusion(catalogo, (ambito, clase) => {
    const antes = catalogo.find((c) => c.ambito === ambito && c.clase === clase && c.antes)?.antes;
    return estadoLocal(ambito, clase, antes);
  });
  const ev = fusionEvaluaciones(evaluaciones);
  const cuerpo = {
    clases: [...deClases.clases, ...ev.clases],
    ...(ev.intentos.length ? { intentos: ev.intentos } : {}),
    ...(ev.desafios.length ? { desafios: ev.desafios } : {}),
    ...(ev.respuestasVf.length ? { respuestasVf: ev.respuestasVf } : {}),
  };
  if (!cuerpo.clases.length && !ev.intentos.length && !ev.desafios.length && !ev.respuestasVf.length) return 0;
  const firma = `${cuenta} ${JSON.stringify(cuerpo)}`;
  try {
    if (sessionStorage.getItem(ULTIMA) === firma) return 0;
  } catch {
    // Sin sessionStorage se manda igual.
  }
  const r = await api<{ agregados: { pasos: number; fechas?: number; entregas: number; autoevaluaciones: number; intentos?: number; desafios?: number; respuestasVf?: number } }>(
    "/progreso/fusionar",
    { body: cuerpo },
  );
  try {
    sessionStorage.setItem(ULTIMA, firma);
  } catch {
    // Nada que hacer.
  }
  return r.agregados.pasos + (r.agregados.fechas ?? 0) + r.agregados.entregas + r.agregados.autoevaluaciones + (r.agregados.intentos ?? 0) + (r.agregados.desafios ?? 0) + (r.agregados.respuestasVf ?? 0);
}
