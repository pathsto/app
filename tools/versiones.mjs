// Las versiones de la evaluación de un tramo (evaluacion.lista_posiciones en tramo.json; ver docs/evaluacion.md). Un intento
// guarda las casillas por su número y no dice qué pedía la evaluación ese día. Cada versión lo anota: el id de la casilla de
// cada posición, los criterios, los pares de casos, las clases y la prueba. Así, si la lista cambia, un intento viejo sigue
// apuntando a sus casillas, y se sabe qué cubría.
// Las entradas las escribe tools/versionar-evaluacion.mjs a partir del contenido: no se escriben a mano. Una entrada publicada
// no cambia más. Un retoque de texto no suma versión.
// Lo usan el validador, el comando, el build del sitio y los tests.
import { estructuraDeLista } from "./casos.mjs";
import { huellaMd } from "./idiomas.mjs";
import { criterioDe, reglas } from "./verdadero-falso.mjs";

/** La huella del texto de una casilla, sin su marca ni su id. */
export const huellaDeCasilla = (texto) => huellaMd(texto);

/**
 * Lo que dice hoy la evaluación, como una entrada de versiones, sin su número. ev es evaluacion de tramo.json, lista el
 * Markdown original y banco el verdadero o falso (null si no hay). ids: el de cada posición, si no son los de la lista. plan: los
 * números de las clases del tramo; si clases las nombra todas, la entrada lo dice (entero), porque el plan puede crecer después.
 */
export function entradaDe(ev, lista, banco, { ids, plan } = {}) {
  const estructura = estructuraDeLista(lista);
  const deId = ids ?? estructura.casillas.map((c) => c.id);
  const vf = ev.verdadero_falso && banco ? ev.verdadero_falso : null;
  const profundizar = (ev.lista_profundizar?.casillas ?? []).map((c) => c.id).sort();
  return {
    ids: deId,
    criterios: estructura.criterios.map((c) => ({ logrado: c.logrado.map((i) => deId[i]), destacado: c.destacado.map((i) => deId[i]) })),
    esenciales: ev.esenciales ? [...ev.esenciales].sort((a, b) => a - b) : estructura.criterios.map((_, i) => i + 1),
    pares: (ev.casos?.pares ?? []).map(({ caso, variante }) => ({ caso, variante })),
    ...(ev.clases ? { clases: [...ev.clases].sort((a, b) => a - b) } : {}),
    ...(ev.clases && plan?.length && plan.every((n) => ev.clases.includes(n)) ? { entero: true } : {}),
    ...(vf ? { prueba: pruebaDe(vf, banco.preguntas) } : {}),
    ...(profundizar.length ? { profundizar } : {}),
  };
}

/**
 * La prueba de una versión. criterios y clases dicen qué mide con sus preguntas esenciales: si un criterio se queda sin
 * ninguna, ya no lo mide, aunque el puntaje no cambie. sorteados: de cuántos criterios salen sus afirmaciones, si no son esos.
 */
function pruebaDe(vf, preguntas) {
  const { criterios, total, aprueba, minimoPorCriterio } = reglas(vf, preguntas);
  const medidos = new Set(preguntas.filter((q) => q.nivel !== "profundizar").map((q) => criterioDe(q.id)));
  const mide = criterios.filter((c) => medidos.has(c.prefijo));
  const clases = [...new Set(mide.flatMap((c) => c.clases))].sort((a, b) => a - b);
  return { total, aprueba, minimo_por_criterio: minimoPorCriterio, criterios: mide.map((c) => c.prefijo), ...(mide.length < criterios.length ? { sorteados: criterios.length } : {}), ...(clases.length ? { clases } : {}) };
}

const igual = (a, b) => JSON.stringify(ordenada(a)) === JSON.stringify(ordenada(b));
const ordenada = (x) => (Array.isArray(x) ? x.map(ordenada) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, ordenada(x[k])])) : x);

/** Si dos entradas dicen lo mismo, sin mirar su número. */
export const mismaEntrada = ({ version: _a, ...a }, { version: _b, ...b }) => igual(a, b);

/** Las versiones con la de hoy al final, si cambió algo. Sin versiones todavía, empieza en la 1 y es la de los intentos que no dicen la suya. */
export function sumarVersion(posiciones, entrada) {
  const versiones = posiciones?.versiones ?? [];
  if (versiones.length && mismaEntrada(versiones.at(-1), entrada)) return posiciones;
  const version = String(versiones.length + 1);
  return { sin_version: posiciones?.sin_version ?? version, versiones: [...versiones, { version, ...entrada }] };
}

/**
 * Los ids de una lista de antes de que los tuviera, según los textos de hoy. Una casilla con el mismo texto es la misma. Una
 * que cambió de texto y está en la misma posición solo se toma si está en confirmadas: que siga siendo la misma lo decide quien
 * la escribió. sacadas: las posiciones (desde 1) de las que ya no están en la lista; llevan un id nuevo, que no usa nadie más.
 * dudas: las que faltan confirmar.
 */
export function idsDeAntes(lista, hoy, confirmadas = [], sacadas = []) {
  const actuales = estructuraDeLista(hoy).casillas, usados = new Set(), dudas = [];
  const viejas = estructuraDeLista(lista).casillas;
  const ids = viejas.map((c) => {
    if (c.id) return c.id;
    const mismas = actuales.filter((a) => a.texto === c.texto);
    return mismas.length === 1 ? mismas[0].id : null;
  });
  for (const id of ids) if (id) usados.add(id);
  let ultimo = Math.max(0, ...[...actuales, ...viejas].map((c) => Number(c.id?.slice(1) ?? 0)));
  viejas.forEach((c, i) => {
    if (ids[i]) return;
    if (sacadas.includes(i + 1)) return void (ids[i] = `c${String(++ultimo).padStart(2, "0")}`);
    const enSuLugar = actuales[i] && !usados.has(actuales[i].id) ? actuales[i] : null;
    if (enSuLugar && confirmadas.includes(enSuLugar.id)) {
      ids[i] = enSuLugar.id;
      usados.add(enSuLugar.id);
    } else dudas.push({ posicion: i + 1, antes: c.texto, hoy: enSuLugar?.texto ?? null, id: enSuLugar?.id ?? null });
  });
  return { ids, dudas };
}

/**
 * Los errores y avisos de los ids y las versiones de una lista. ev, lista y banco, como en entradaDe. traducciones:
 * [{ ruta, texto }] de la lista. Los ids son optativos hasta que estén en todas; si hay alguno, tienen que estar todos.
 */
export function revisarVersiones(ev, lista, banco, { ruta, rutaLista, traducciones = [], plan }) {
  const errores = [], avisos = [];
  const { casillas, criterios } = estructuraDeLista(lista);
  const ids = casillas.map((c) => c.id), con = ids.filter(Boolean);
  if (!con.length) {
    if (ev.lista_posiciones) errores.push(`${rutaLista}: sus casillas no tienen id, y ${ruta} tiene lista_posiciones`);
    else if (ev.lista_profundizar) errores.push(`${rutaLista}: sus casillas no tienen id, y ${ruta} nombra algunas en lista_profundizar`);
    else avisos.push(`${rutaLista}: sus casillas no tienen id; sin eso, un cambio en la lista mezcla los intentos guardados (docs/evaluacion.md)`);
    return { errores, avisos };
  }
  const faltan = ids.flatMap((id, i) => (id ? [] : [i + 1]));
  if (faltan.length) errores.push(`${rutaLista}: le falta el id a la casilla ${faltan.join(", ")}; va al final de su renglón, como <!-- c01 -->`);
  const repetidos = [...new Set(con.filter((id, i) => con.indexOf(id) !== i))];
  if (repetidos.length) errores.push(`${rutaLista}: repite el id ${repetidos.join(", ")}`);
  for (const t of traducciones) {
    const suyos = estructuraDeLista(t.texto).casillas.map((c) => c.id);
    if (!igual(suyos, ids)) errores.push(`${t.ruta}: sus casillas no tienen los mismos ids que ${rutaLista}, en el mismo orden`);
  }

  // Las casillas para profundizar: solo el id y la huella de lo que se marcó, así un cambio de texto se vuelve a mirar.
  const profundizar = ev.lista_profundizar?.casillas ?? [], marcadas = new Set();
  for (const { id, huella } of profundizar) {
    if (marcadas.has(id)) errores.push(`${ruta}: lista_profundizar repite la casilla ${id}`);
    marcadas.add(id);
    const casilla = casillas.find((c) => c.id === id);
    if (!casilla) errores.push(`${ruta}: lista_profundizar nombra la casilla ${id}, que no está en la lista`);
    else if (huellaDeCasilla(casilla.texto) !== huella) errores.push(`${ruta}: la casilla ${id} cambió desde que se marcó para profundizar (hoy su huella es ${huellaDeCasilla(casilla.texto)}); fijate si sigue siendo para profundizar y actualizala`);
  }
  criterios.forEach((c, i) => {
    if (c.logrado.length && c.logrado.every((n) => marcadas.has(ids[n]))) errores.push(`${ruta}: el criterio ${i + 1} se queda sin casillas esenciales de «Logrado»`);
  });
  if (errores.length) return { errores, avisos };

  const posiciones = ev.lista_posiciones;
  const comando = "node tools/versionar-evaluacion.mjs";
  if (!posiciones) {
    avisos.push(`${ruta}: la lista tiene ids y falta lista_posiciones; la escribe ${comando}`);
    return { errores, avisos };
  }
  const { versiones, sin_version } = posiciones;
  versiones.forEach((v, i) => {
    if (v.version !== String(i + 1)) errores.push(`${ruta}: lista_posiciones tiene la versión ${v.version} en el lugar de la ${i + 1}`);
    const suyos = new Set(v.ids);
    if (suyos.size !== v.ids.length) errores.push(`${ruta}: la versión ${v.version} repite un id`);
    for (const id of [...v.criterios.flatMap((c) => [...c.logrado, ...c.destacado]), ...(v.profundizar ?? [])]) if (!suyos.has(id)) errores.push(`${ruta}: la versión ${v.version} usa la casilla ${id}, que no está en sus ids`);
    for (const n of v.esenciales) if (n > v.criterios.length) errores.push(`${ruta}: la versión ${v.version} marca como esencial el criterio ${n}, que no tiene`);
    // Un id retirado que vuelve sería otra casilla con el mismo nombre.
    const vuelven = v.ids.filter((id) => i > 0 && !versiones[i - 1].ids.includes(id) && versiones.slice(0, i - 1).some((x) => x.ids.includes(id)));
    if (vuelven.length) errores.push(`${ruta}: la versión ${v.version} reutiliza ${vuelven.join(", ")}, que se había retirado; va un id nuevo`);
  });
  if (!versiones.some((v) => v.version === sin_version)) errores.push(`${ruta}: sin_version nombra la versión ${sin_version}, que no existe`);
  if (!errores.length && !mismaEntrada(versiones.at(-1), entradaDe(ev, lista, banco, { plan }))) errores.push(`${ruta}: la última versión de lista_posiciones no dice cómo es la evaluación de hoy (cambió la evaluación, o las clases del plan si las nombra todas); suma la versión ${comando}`);
  return { errores, avisos };
}

/** Los errores de cambiar lo ya publicado: antes y ahora son lista_posiciones (antes, undefined si no había). */
export function erroresDeHistoria(antes, ahora, ruta) {
  if (!antes) return [];
  if (!ahora) return [`${ruta}: se borró lista_posiciones, y los intentos guardados la necesitan`];
  const errores = [];
  if (antes.sin_version !== ahora.sin_version) errores.push(`${ruta}: sin_version pasó de ${antes.sin_version} a ${ahora.sin_version}, y no puede cambiar`);
  antes.versiones.forEach((v, i) => {
    if (!igual(v, ahora.versiones[i])) errores.push(`${ruta}: la versión ${v.version} ya está publicada y ${ahora.versiones[i] ? "cambió" : "se borró"}; un cambio va en una versión nueva`);
  });
  return errores;
}
