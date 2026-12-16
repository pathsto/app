// La decisión antes de leer: una pregunta de opción que la clase ya trae, que el sitio muestra antes de la primera lectura
// para que quien estudia elija una respuesta antes de leer, y que vuelve a ver en su chequeo después de la lectura (efecto
// del pretest). Nunca la inventa la app ni la elige sola: la declara quien escribe la clase.
//   · Si clase.json dice "decision": { "paso", "pregunta" }, es esa pregunta de ese paso de autoevaluación.
//   · Si dice "decision": false, la clase no tiene decisión (quien la escribió lo pensó y no hay una pregunta que sirva).
//   · Si no dice nada, tampoco tiene. No hay regla automática: no toda pregunta de un chequeo se entiende sin haber leído.
// La usan el validador (tools/validar.mjs) y el sitio (la clase, la materia, la portada y Mi avance). Ver docs/decision.md.

/** El prefijo con que se guarda la elección, como una respuesta más de la clase: antes-<id de la pregunta>. */
export const PREFIJO = "antes-";
/** Lo más largo que puede ser el id de una pregunta para que antes-<id> entre en los 64 caracteres de un id de la API. */
export const LARGO_MAXIMO = 64 - PREFIJO.length;

/**
 * La decisión de una clase, o null. pasos y decision son los de clase.json; preguntasDe(archivo) da las preguntas de un
 * archivo de autoevaluación de la clase (o null si no se puede leer). Devuelve { paso, pregunta, i } con i, la posición
 * del paso en la clase (desde 0), y la pregunta entera.
 */
export function elegirDecision(clase, preguntasDe) {
  const { pasos = [], decision } = clase;
  if (!decision || typeof decision !== "object") return null;
  const i = pasos.findIndex((p) => p.id === decision.paso);
  if (i < 0 || pasos[i].tipo !== "autoevaluacion") return null;
  const pregunta = (preguntasDe(pasos[i].archivo) ?? []).find((q) => q.id === decision.pregunta);
  return pregunta?.tipo === "opcion" ? { paso: pasos[i], pregunta, i } : null;
}

/**
 * Los errores de una decisión declarada en clase.json (la que no está declarada no puede estar mal). Mensajes para quien
 * escribe la clase.
 */
export function erroresDeDecision(clase, preguntasDe) {
  const d = clase.decision;
  if (d === undefined || d === false) return [];
  const pasos = clase.pasos ?? [];
  const i = pasos.findIndex((p) => p.id === d.paso);
  if (i < 0) return [`la decisión apunta al paso ${d.paso}, que no está en la clase`];
  if (pasos[i].tipo !== "autoevaluacion") return [`la decisión apunta al paso ${d.paso}, que es ${pasos[i].tipo}: tiene que ser una autoevaluación`];
  const preguntas = preguntasDe(pasos[i].archivo);
  if (!preguntas) return [];
  const q = preguntas.find((x) => x.id === d.pregunta);
  if (!q) return [`la decisión apunta a la pregunta ${d.pregunta}, que no está en ${pasos[i].archivo}`];
  const errores = [];
  if (q.tipo !== "opcion") errores.push(`la decisión apunta a la pregunta ${d.pregunta}, que es abierta: tiene que ser de opción, para elegir antes de leer`);
  if (q.id.length > LARGO_MAXIMO) errores.push(`la decisión apunta a la pregunta ${d.pregunta}: su id pasa de ${LARGO_MAXIMO} caracteres y la elección no se podría guardar`);
  if (!pasos.slice(0, i).some((p) => p.tipo === "lectura")) errores.push(`la decisión apunta al paso ${d.paso}, que no viene después de ninguna lectura: no se vuelve a ver después de leer`);
  return errores;
}

// Para comparar textos: sin Markdown, sin el rótulo «Caso ficticio.», sin signos ni mayúsculas, con espacios simples.
const normalizar = (texto) =>
  quitarRotulo(String(texto ?? ""))
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[`*_[\]()¿?¡!.,;:«»"“”'’-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Las afirmaciones de la Prueba de la materia (el banco de verdadero o falso) que repiten la pregunta de una decisión:
 * el mismo id, el mismo texto o un texto que contiene al otro. La prueba tiene que medir lo aprendido con preguntas que
 * quien estudia no vio antes de leer; si repite la de la decisión, mide si se acuerda de esa respuesta.
 */
export function reusosEnPrueba(pregunta, banco) {
  const texto = normalizar(pregunta.enunciado);
  return (banco ?? []).filter((q) => {
    if (q.id === pregunta.id) return true;
    const otro = normalizar(q.enunciado);
    if (!otro || !texto) return false;
    return otro === texto || (Math.min(otro.length, texto.length) >= 40 && (otro.includes(texto) || texto.includes(otro)));
  });
}

/**
 * El enunciado sin el rótulo «Caso ficticio.» (o «Fictional case.») del principio, para mostrarlo como titular: el rótulo
 * está para la clase, donde se lee como parte de la pregunta, no para una tarjeta.
 */
export function quitarRotulo(enunciado) {
  return enunciado.replace(/^\s*(?:\*\*|_)?\s*(?:caso ficticio|caso inventado|fictional case|fictitious case|made-up case)\s*[.:]\s*(?:\*\*|_)?\s*/i, "");
}

/**
 * Dónde va la decisión en el recorrido de la clase: la posición del primer paso que no es la pregunta previa ni el repaso
 * (una autoevaluación antes de toda lectura), es decir, antes de la apertura o de la primera lectura. La tarjeta va
 * delante de ese paso. Si todos los pasos son previa o repaso, va al final.
 */
export function posicionDeDecision(pasos = []) {
  const i = pasos.findIndex((p) => p.tipo !== "pregunta_previa" && p.tipo !== "autoevaluacion");
  return i < 0 ? pasos.length : i;
}
