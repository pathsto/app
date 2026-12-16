// La decisión antes de leer: una pregunta de opción que la clase ya trae, que el sitio muestra arriba de todo para que
// quien estudia elija una respuesta antes de leer, y que vuelve a ver en su chequeo después de la lectura (práctica de
// recuperación y efecto del pretest). Nunca la inventa la app: sale del contenido.
//   · Si clase.json dice "decision": { "paso", "pregunta" }, es esa pregunta de ese paso de autoevaluación.
//   · Si dice "decision": false, la clase arranca sin decisión.
//   · Si no dice nada, es la primera pregunta de opción del primer paso de autoevaluación que viene después de una lectura.
//   · Si no hay ninguna, la clase arranca normal, sin decisión.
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
  if (decision === false) return null;
  if (decision && typeof decision === "object") {
    const i = pasos.findIndex((p) => p.id === decision.paso);
    if (i < 0 || pasos[i].tipo !== "autoevaluacion") return null;
    const pregunta = (preguntasDe(pasos[i].archivo) ?? []).find((q) => q.id === decision.pregunta);
    return pregunta?.tipo === "opcion" ? { paso: pasos[i], pregunta, i } : null;
  }
  const lectura = pasos.findIndex((p) => p.tipo === "lectura");
  if (lectura < 0) return null;
  const i = pasos.findIndex((p, k) => k > lectura && p.tipo === "autoevaluacion");
  if (i < 0) return null;
  const pregunta = (preguntasDe(pasos[i].archivo) ?? []).find((q) => q.tipo === "opcion" && Array.isArray(q.opciones));
  return pregunta ? { paso: pasos[i], pregunta, i } : null;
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
