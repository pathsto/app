// El verdadero o falso para evaluarse uno mismo: un banco de afirmaciones con el formato de autoevaluación, que la
// materia declara en materia.json (evaluacion.verdadero_falso). Cada intento sortea la misma cantidad de afirmaciones de
// cada criterio, suma +1 por acierto, −1 por error y 0 por «No sé». Aprueba con un puntaje total mínimo y, además, un
// mínimo en cada criterio, para que un tema flojo no quede escondido en el total. Así, adivinar suma 0 en promedio y
// decir «No sé» no resta. Este es el único lugar donde se define el requisito: lo usan las dos páginas y la corrección.
// El criterio de una afirmación es su id sin el número final: vf-rec-01 es del criterio vf-rec.
// Las opciones de cada afirmación son tres y en este orden: verdadero, falso y no sé. La correcta es verdadero o falso.
// Lo usan el validador, el build del sitio y el navegador (la página corrige ahí mismo, sin servicios externos). Sin dependencias.
import { clasesQueCuentan, preguntasSegun } from "./niveles.mjs";

/** Cuántas afirmaciones de cada criterio entran en un intento, si materia.json no dice otra cosa. */
export const POR_CRITERIO = 4;
/** Qué parte del intento hay que sumar para aprobar, si materia.json no dice el puntaje. */
export const PROPORCION_APRUEBA = 0.8;
/** Cuánto tiene que sumar cada criterio, si materia.json no dice otra cosa: que ninguno quede en 0 o menos. */
export const MINIMO_POR_CRITERIO = 1;
/** La opción «No sé»: la tercera. */
export const NO_SE = 2;

/** El criterio de una afirmación: su id sin el número final. vf-rec-01 → vf-rec. */
export const criterioDe = (id) => id.replace(/-[^-]+$/, "");

/** Los criterios del banco, en el orden en que aparecen por primera vez. */
export const criteriosDelBanco = (preguntas) => [...new Set(preguntas.map((q) => criterioDe(q.id)))];

/**
 * Las reglas de un intento: { porCriterio, criterios: [{ prefijo, nombre, clases }], total, aprueba, minimoPorCriterio }.
 * config es evaluacion.verdadero_falso de materia.json. Los criterios van en el orden de config.criterios si está, o en el
 * del banco; sin nombre, el nombre es el prefijo. clases: los números de las clases de la materia que repasar si el
 * criterio queda flojo (vacío si materia.json no lo dice).
 */
export function reglas(config, preguntas) {
  const porCriterio = config.por_criterio ?? POR_CRITERIO;
  const delBanco = criteriosDelBanco(preguntas);
  const declarados = new Map((config.criterios ?? []).map((c) => [c.prefijo, c]));
  const orden = config.criterios?.length ? [...config.criterios.map((c) => c.prefijo), ...delBanco.filter((p) => !declarados.has(p))] : delBanco;
  const criterios = orden.map((prefijo) => ({ prefijo, nombre: declarados.get(prefijo)?.nombre ?? prefijo, clases: declarados.get(prefijo)?.clases ?? [] }));
  const total = porCriterio * criterios.length;
  return {
    porCriterio,
    criterios,
    total,
    aprueba: config.aprueba ?? Math.ceil(total * PROPORCION_APRUEBA),
    minimoPorCriterio: config.minimo_por_criterio ?? MINIMO_POR_CRITERIO,
  };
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

/**
 * Las n primeras de una lista ya mezclada, con una de cada clase antes que las demás: si las clases no son más de n, entran todas
 * en cualquier orden. Si ninguna dice su clase, son las n primeras.
 */
export function unaDeCadaClase(mezcladas, n) {
  const vistas = new Set(), primeras = [], resto = [];
  for (const q of mezcladas) {
    const primera = q.clase !== undefined && !vistas.has(q.clase);
    if (primera) vistas.add(q.clase);
    (primera ? primeras : resto).push(q);
  }
  return [...primeras, ...resto].slice(0, n);
}

/** Los ids de un intento: porCriterio de cada criterio, al azar y con todas las clases que dicen sus preguntas, en orden mezclado. */
export function sortear(preguntas, porCriterio = POR_CRITERIO, azar = Math.random) {
  const elegidas = criteriosDelBanco(preguntas).flatMap((c) => unaDeCadaClase(mezclar(preguntas.filter((q) => criterioDe(q.id) === c), azar), porCriterio));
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
 * Si un intento aprueba, con las reglas de reglas() y el puntaje de puntuar(). Pide las dos cosas: el total y el mínimo
 * en cada criterio de las reglas (un criterio sin afirmaciones en el intento suma 0).
 * → { aprobado, alcanzaTotal, flojos: [prefijos de los criterios por debajo del mínimo, en el orden de las reglas] }
 */
export function evaluar(r, puntaje) {
  const alcanzaTotal = puntaje.puntaje >= r.aprueba;
  const flojos = r.criterios.map((c) => c.prefijo).filter((p) => (puntaje.porCriterio[p] ?? 0) < r.minimoPorCriterio);
  return { aprobado: alcanzaTotal && flojos.length === 0, alcanzaTotal, flojos };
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
  const { porCriterio, criterios, total, aprueba, minimoPorCriterio } = reglas(config, preguntas);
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
  if (minimoPorCriterio > porCriterio) errores.push(`pide al menos ${minimoPorCriterio} en cada criterio, y cada intento sortea ${porCriterio} de cada uno`);
  if (minimoPorCriterio < -porCriterio) errores.push(`pide al menos ${minimoPorCriterio} en cada criterio, y con ${porCriterio} afirmaciones un criterio no puede sumar menos de −${porCriterio}`);
  return errores;
}

/**
 * Por qué no se puede armar la prueba de un tramo con los niveles prendidos. Cada criterio necesita tantas preguntas esenciales como
 * sortea, y todo intento tiene que preguntar por cada clase esencial, salga lo que salga. preguntas: las del banco, con su nivel y su
 * clase. materia: tramo.json. Devuelve los errores como textos.
 */
export function erroresDeCobertura(preguntas, config, { clases, evaluacion }) {
  const errores = [], { porCriterio, criterios } = reglas(config, preguntas);
  const lista = (xs) => [...new Set(xs)].sort((a, b) => a - b).join(", ");
  const cuentan = clasesQueCuentan(clases), delPlan = new Set(clases.map((c) => c.numero)), quedan = preguntasSegun(preguntas, true, clases);
  for (const { prefijo, clases: suyas } of criterios) {
    const todas = preguntas.filter((q) => criterioDe(q.id) === prefijo), esenciales = quedan.filter((q) => criterioDe(q.id) === prefijo);
    const ajenas = todas.filter((q) => q.clase !== undefined && !(suyas.length ? suyas.includes(q.clase) : delPlan.has(q.clase)));
    for (const q of ajenas) errores.push(`la afirmación ${q.id} dice que es de la clase ${q.clase}, que ${suyas.length ? `el criterio ${prefijo} no nombra` : "no está en el plan del tramo"}`);
    const dudosas = todas.filter((q) => q.nivel === "esencial" && delPlan.has(q.clase) && !cuentan.has(q.clase));
    if (dudosas.length) errores.push(`${dudosas.map((q) => q.id).join(", ")} dice(n) "nivel": "esencial" y son de clases para profundizar (${lista(dudosas.map((q) => q.clase))}): cambiá la clase o el nivel`);
    // Sin la clase no se sabe si es esencial: hasta que esté, contar las que hay no dice nada.
    const sinClase = todas.filter((q) => q.clase === undefined && q.nivel !== "profundizar");
    if (sinClase.length) {
      errores.push(`en el criterio ${prefijo} falta "clase", el número de la clase que pregunta, en ${sinClase.map((q) => q.id).join(", ")}`);
      continue;
    }
    if (esenciales.length < porCriterio) errores.push(`el criterio ${prefijo} tiene ${esenciales.length} pregunta(s) esencial(es), y cada intento sortea ${porCriterio}. No cuentan las de clases para profundizar`);
    const entran = new Set(esenciales.map((q) => q.clase));
    if (entran.size > porCriterio) errores.push(`el criterio ${prefijo} pregunta por ${entran.size} clases esenciales (${lista(entran)}), y cada intento sortea ${porCriterio}: alguna queda afuera`);
  }
  // Lo que dice cubrir y lo que pregunta tienen que coincidir: si no, aprobar pediría algo que la evaluación declara afuera.
  const fuera = evaluacion?.clases ? quedan.filter((q) => delPlan.has(q.clase) && !evaluacion.clases.includes(q.clase)) : [];
  if (fuera.length) errores.push(`la evaluación dice en "clases" que cubre ${lista(evaluacion.clases)}, y la prueba puede preguntar por ${lista(fuera.map((q) => q.clase))} (${fuera.map((q) => q.id).join(", ")}): sumá la clase a "clases", o sacá esas preguntas`);
  // Las que evalúa: las que dice o, si no, las publicadas, y siempre las que nombra un criterio.
  const evalua = new Set([...(evaluacion?.clases ?? clases.filter((c) => c.carpeta).map((c) => c.numero)), ...criterios.flatMap((c) => c.clases)]), conPregunta = new Set(preguntas.filter((q) => q.nivel !== "profundizar").map((q) => q.clase));
  const sinPregunta = [...cuentan].filter((c) => evalua.has(c) && !conPregunta.has(c));
  if (sinPregunta.length && preguntas.every((q) => q.clase !== undefined || q.nivel === "profundizar")) errores.push(`ninguna pregunta es de estas clases esenciales: ${lista(sinPregunta)}`);
  return errores;
}

/**
 * Las clases que la evaluación diría cubrir sin que nada lo respalde: sin evaluacion.clases cubre todo el plan, pero sus
 * criterios ya tienen todas sus clases publicadas y quedan clases por publicar que ninguno nombra. Lo más probable es que
 * cubra solo lo publicado, y quien la aprueba tendría por aprobado el tramo entero. No cuentan las de profundizar. Vacío si
 * dice qué clases cubre, si a un criterio le faltan sus clases (no se sabe) o si alguno espera una clase sin publicar: ahí la
 * página ofrece una práctica con lo que ya se enseñó. Una clase publicada sin criterio, como un repaso, tampoco cuenta.
 */
export function alcanceSinDecir(materia) {
  const { clases, verdadero_falso: vf } = materia.evaluacion ?? {};
  if (clases || !vf?.criterios?.length || vf.criterios.some((c) => !c.clases?.length)) return [];
  const nombradas = new Set(vf.criterios.flatMap((c) => c.clases)), publicadas = new Set(materia.clases.filter((c) => c.carpeta).map((c) => c.numero));
  if ([...nombradas].some((n) => !publicadas.has(n))) return [];
  return materia.clases.filter((c) => !c.carpeta && c.nivel !== "profundizar").map((c) => c.numero);
}
