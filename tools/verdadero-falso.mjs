// El verdadero o falso para evaluarse uno mismo: un banco de afirmaciones con el formato de autoevaluación, que la
// materia declara en materia.json (evaluacion.verdadero_falso). Cada intento sortea la misma cantidad de afirmaciones de
// cada criterio, suma +1 por acierto, −1 por error y 0 por «No sé», y aprueba con un puntaje mínimo. Así, adivinar suma
// 0 en promedio y decir «No sé» no resta.
// El criterio de una afirmación es su id sin el número final: vf-rec-01 es del criterio vf-rec.
// Las opciones de cada afirmación son tres y en este orden: verdadero, falso y no sé. La correcta es verdadero o falso.
// Lo usan el validador, el build del sitio y el navegador (la página corrige ahí mismo, sin servicios externos). Sin dependencias.

/** Cuántas afirmaciones de cada criterio entran en un intento, si materia.json no dice otra cosa. */
export const POR_CRITERIO = 4;
/** Qué parte del intento hay que sumar para aprobar, si materia.json no dice el puntaje. */
export const PROPORCION_APRUEBA = 0.8;
/** La opción «No sé»: la tercera. */
export const NO_SE = 2;

/** El criterio de una afirmación: su id sin el número final. vf-rec-01 → vf-rec. */
export const criterioDe = (id) => id.replace(/-[^-]+$/, "");

/** Los criterios del banco, en el orden en que aparecen por primera vez. */
export const criteriosDelBanco = (preguntas) => [...new Set(preguntas.map((q) => criterioDe(q.id)))];

/**
 * Las reglas de un intento: { porCriterio, criterios: [{ prefijo, nombre }], total, aprueba }.
 * config es evaluacion.verdadero_falso de materia.json. Los criterios van en el orden de config.criterios si está, o en el
 * del banco; sin nombre, el nombre es el prefijo.
 */
export function reglas(config, preguntas) {
  const porCriterio = config.por_criterio ?? POR_CRITERIO;
  const delBanco = criteriosDelBanco(preguntas);
  const nombres = new Map((config.criterios ?? []).map((c) => [c.prefijo, c.nombre]));
  const orden = config.criterios?.length ? [...config.criterios.map((c) => c.prefijo), ...delBanco.filter((p) => !nombres.has(p))] : delBanco;
  const criterios = orden.map((prefijo) => ({ prefijo, nombre: nombres.get(prefijo) ?? prefijo }));
  const total = porCriterio * criterios.length;
  return { porCriterio, criterios, total, aprueba: config.aprueba ?? Math.ceil(total * PROPORCION_APRUEBA) };
}

/** Mezcla una lista (Fisher-Yates). azar devuelve un número en [0, 1), como Math.random. */
export function mezclar(lista, azar = Math.random) {
  const out = [...lista];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Los ids de un intento: porCriterio de cada criterio, al azar, en orden mezclado. */
export function sortear(preguntas, porCriterio = POR_CRITERIO, azar = Math.random) {
  const elegidas = criteriosDelBanco(preguntas).flatMap((c) => mezclar(preguntas.filter((q) => criterioDe(q.id) === c), azar).slice(0, porCriterio));
  return mezclar(elegidas, azar).map((q) => q.id);
}

/**
 * El puntaje de un intento. preguntas: [{ id, correcta }]; respuestas: { id: índice de la opción elegida }.
 * Una afirmación sin respuesta cuenta como «No sé».
 * → { puntaje, aciertos, errores, noSe, porCriterio: { prefijo: puntaje } }
 */
export function puntuar(preguntas, respuestas) {
  const r = { puntaje: 0, aciertos: 0, errores: 0, noSe: 0, porCriterio: {} };
  for (const q of preguntas) {
    const c = criterioDe(q.id);
    r.porCriterio[c] ??= 0;
    const elegida = respuestas[q.id];
    if (elegida === undefined || elegida === null || Number(elegida) === NO_SE) {
      r.noSe++;
      continue;
    }
    const punto = Number(elegida) === q.correcta ? 1 : -1;
    if (punto > 0) r.aciertos++;
    else r.errores++;
    r.puntaje += punto;
    r.porCriterio[c] += punto;
  }
  return r;
}

/**
 * Lo que un esquema no puede chequear de un banco que ya cumple el de autoevaluación. config es
 * evaluacion.verdadero_falso. Devuelve los errores como textos, sin la ruta del archivo.
 */
export function erroresDeBanco(banco, config) {
  const errores = [];
  const preguntas = banco.preguntas;
  for (const q of preguntas) {
    if (q.tipo !== "opcion") {
      errores.push(`la afirmación ${q.id} es de tipo ${q.tipo}, y en un verdadero o falso todas son de opción`);
      continue;
    }
    if (q.opciones.length !== 3) errores.push(`la afirmación ${q.id} tiene ${q.opciones.length} opciones, y van tres: verdadero, falso y no sé, en ese orden`);
    if (q.correcta !== 0 && q.correcta !== 1) errores.push(`la afirmación ${q.id} marca como correcta la opción ${q.correcta}, y la correcta es verdadero (0) o falso (1)`);
    if (criterioDe(q.id) === q.id) errores.push(`el id ${q.id} no dice su criterio: va el criterio y un número, como vf-rec-01`);
  }
  const { porCriterio, criterios, total, aprueba } = reglas(config, preguntas);
  const delBanco = new Set(criteriosDelBanco(preguntas));
  if (config.criterios?.length) {
    const declarados = new Set();
    for (const c of config.criterios) {
      if (declarados.has(c.prefijo)) errores.push(`materia.json nombra dos veces el criterio ${c.prefijo}`);
      declarados.add(c.prefijo);
      if (!delBanco.has(c.prefijo)) errores.push(`materia.json nombra el criterio ${c.prefijo}, y el banco no tiene afirmaciones de ese criterio`);
    }
    for (const p of delBanco) if (!declarados.has(p)) errores.push(`el banco tiene afirmaciones del criterio ${p}, que materia.json no nombra en criterios`);
  }
  for (const { prefijo } of criterios) {
    const n = preguntas.filter((q) => criterioDe(q.id) === prefijo).length;
    if (delBanco.has(prefijo) && n < porCriterio) errores.push(`el criterio ${prefijo} tiene ${n} afirmación(es), y cada intento sortea ${porCriterio} de cada criterio`);
  }
  if (aprueba > total) errores.push(`para aprobar pide ${aprueba}, y un intento tiene ${total} afirmaciones`);
  return errores;
}
