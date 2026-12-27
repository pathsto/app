// El control de las ampliaciones de una evaluación (docs/evaluacion.md, «Ampliar una evaluación»). Quien aprobó una evaluación
// que cubría algunas clases y terminó las demás conserva el tramo si después se amplía. Para saber si fue antes o después del
// cambio, la app tiene que tener la entrada de programas-historicos.json en cada camino antes de que el cambio salga.
// Lo usa el validador, que corre antes de cada armado y en el CI del contenido. No mira el historial de Git: qué es nuevo sale
// del mapa de versiones (lista_posiciones) y de lo que la app registró como publicado.
import { existsSync, readFileSync } from "node:fs";
import { planDeCamino, normalizarPlan, dirTramo, rutaTramo, tieneTramo } from "./formato.mjs";
import { join } from "node:path";
import { exigeClases } from "./alcance-historico.mjs";
import { ARCHIVO_PROGRAMAS } from "./programa-historico.mjs";

const leer = (ruta) => JSON.parse(readFileSync(ruta, "utf8"));
const ordenadas = (xs) => [...new Set(xs)].sort((a, b) => a - b);
const mismas = (a, b) => ordenadas(a).join() === ordenadas(b).join();
const dice = (xs) => ordenadas(xs).join(", ");
/** Si una evaluación que cubre `hoy` (sin clases, el tramo entero) mide alguna que no está en `antes`. */
const cubreMas = (hoy, antes, plan) => (hoy?.length ? hoy : plan).some((n) => !antes.includes(n));

/**
 * Las ampliaciones que dice un mapa. Una versión que cubría algunas clases deja de alcanzar en la primera que cubre alguna otra.
 * De varias seguidas con las mismas clases cuenta la última. { de, a } son números de versión; orden, el lugar de `a`. Una que
 * nombraba todas las clases cubría el tramo entero: su aprobación no depende de esto, salvo donde se exige que las diga siempre.
 */
export function ampliaciones(versiones, plan, exige = false) {
  const lista = [];
  versiones.forEach((v, i) => {
    if (!v.clases?.length || (v.entero && !exige)) return;
    const orden = versiones.findIndex((x, k) => k > i && cubreMas(x.clases, v.clases, plan));
    if (orden < 0) return;
    const igual = lista.find((x) => x.orden === orden && mismas(x.evaluadas, v.clases));
    if (igual) igual.de = v.version;
    else lista.push({ de: v.version, a: versiones[orden].version, orden, evaluadas: ordenadas(v.clases) });
  });
  return lista;
}

/**
 * Los errores y avisos de un tramo. sinRegistro: el error que, mientras se escribe, puede ser un aviso (--borrador). ruta: su tramo.json; clave: <ámbito>/<tramo>; ev: su evaluación; plan: los números de sus
 * clases; caminos: los que lo piden, o null si no se saben (al validar una base sola); datos: programas-historicos.json.
 */
export function revisarTramo({ ruta, clave, ev, plan, caminos }, datos) {
  const errores = [], avisos = [], sinRegistro = [], registro = datos.publicadas?.[clave], tramo = clave.split("/")[1];
  const versiones = ev.lista_posiciones?.versiones ?? [], parcial = !!ev.clases?.length && plan.some((n) => !ev.clases.includes(n));
  const mapa = "el mapa de versiones (node tools/versionar-evaluacion.mjs)";
  if (!versiones.length) {
    if (registro && !(ev.clases?.length && mismas(ev.clases, registro))) errores.push(`${ruta}: la evaluación publicada cubre las clases ${dice(registro)} y esta, ${ev.clases?.length ? `las clases ${dice(ev.clases)}` : "el tramo entero"}; falta ${mapa}, que diga las dos`);
    else if (!registro && parcial) sinRegistro.push(`${ruta}: la evaluación cubre algunas clases (${dice(ev.clases)}) y no tiene ${mapa} ni está en «publicadas» de programas-historicos.json: si después se amplía, no se nota`);
    return { errores, avisos, sinRegistro };
  }
  // Lo registrado se publicó: nada de lo que el mapa pone después puede ser historial, diga lo que diga sin_version.
  const publicada = registro ? versiones.findIndex((v) => v.clases?.length && mismas(v.clases, registro)) : Infinity;
  if (publicada < 0) errores.push(`${ruta}: la evaluación publicada cubre las clases ${dice(registro)}, y ninguna versión del mapa dice esas`);
  const historial = Math.min(versiones.findIndex((v) => v.version === ev.lista_posiciones.sin_version), publicada < 0 ? 0 : publicada);
  const todas = ampliaciones(versiones, plan, exigeClases(...clave.split("/")));
  for (const [i, t] of todas.entries()) {
    const cual = `la ampliación de la versión ${t.de} (clases ${dice(t.evaluadas)}) a la ${t.a}`;
    if (t.orden <= historial) {
      avisos.push(`${ruta}: ${cual} se toma como historial, de antes de que hubiera versiones: no se le pide fecha. Si todavía no se publicó, sin_version está mal`);
      continue;
    }
    const anterior = todas.slice(0, i).find((x) => mismas(x.evaluadas, t.evaluadas));
    if (anterior) {
      errores.push(`${ruta}: ${cual} no se puede publicar: esas clases ya se habían ampliado en la versión ${anterior.a} y se volvió atrás. Con otra fecha, valdría una aprobación que llegó tarde a aquella (docs/evaluacion.md, «Ampliar una evaluación»)`);
      continue;
    }
    const suya = (camino) => (datos[`${camino}/${tramo}`] ?? []).find((e) => e.de === t.de && e.a === t.a && mismas(e.evaluadas, t.evaluadas));
    // Sin los caminos, alcanza con que la app conozca la ampliación: cada camino se mira al armar el sitio.
    const faltan = caminos ? caminos.filter((c) => !suya(c)) : Object.keys(datos).some((k) => k.endsWith(`/${tramo}`) && suya(k.slice(0, -tramo.length - 1))) ? [] : ["cada camino que lo pide"];
    if (faltan.length) errores.push(`${ruta}: falta en programas-historicos.json ${cual}, en ${faltan.join(" y en ")}. Va antes de publicarla, con una fecha provisoria: node tools/programa-historico.mjs`);
    for (const c of (caminos ?? []).filter((c) => suya(c)?.provisoria)) avisos.push(`${ruta}: ${cual} en ${c} tiene una fecha provisoria (${suya(c).hasta}). Quien terminó después queda en suspenso hasta que se ponga la efectiva`);
  }
  return { errores, avisos, sinRegistro };
}

/** Lo que le falta o le sobra a programas-historicos.json. */
export function erroresDeProgramas(datos) {
  const errores = [], donde = "programas-historicos.json", numeros = (x) => Array.isArray(x) && x.length > 0 && x.every(Number.isInteger);
  for (const [clave, x] of Object.entries(datos)) {
    if (clave === "$comentario") continue;
    if (clave === "publicadas") {
      for (const [k, clases] of Object.entries(x)) if (!numeros(clases)) errores.push(`${donde}: publicadas, ${k}: van los números de las clases`);
      continue;
    }
    for (const e of x) {
      if (!e.de || !e.a || !numeros(e.evaluadas) || !Number.isFinite(Date.parse(e.hasta))) errores.push(`${donde}: ${clave}: a una entrada le falta de, a, evaluadas o hasta`);
      if (x.some((y) => y !== e && y.de === e.de && y.a === e.a)) errores.push(`${donde}: ${clave}: la ampliación de la ${e.de} a la ${e.a} está dos veces`);
    }
  }
  return errores;
}

/** Los tramos de un camino o de una base que tienen evaluación. bases: las de leerBases(). */
function tramosDe(dir, bases) {
  const archivo = planDeCamino(dir) ?? "base.json", plan = normalizarPlan(leer(join(dir, archivo)));
  return plan.materias.flatMap((m) => {
    const base = m.desde ? bases.find((b) => b.repo === m.desde) : null, suya = dirTramo(base?.dir ?? dir, m.id);
    if ((m.desde && !base) || !existsSync(suya) || !tieneTramo(suya)) return [];
    const { evaluacion: ev, clases } = leer(rutaTramo(suya));
    return ev ? [{ ruta: rutaTramo(suya), clave: `${base ? base.base.id : plan.id}/${m.id}`, ev, plan: clases.map((c) => c.numero), camino: archivo === "base.json" ? null : plan.id }] : [];
  });
}

/** El control entero, sobre las carpetas que se validan: las de los caminos y las de las bases. borrador: para trabajar en una computadora, nunca para publicar. */
export function revisarAmpliaciones(caminos, bases, soloBases = [], borrador = false, datos = leer(process.env.PROGRAMAS_HISTORICOS || ARCHIVO_PROGRAMAS)) {
  const tramos = new Map(), errores = erroresDeProgramas(datos), avisos = [];
  for (const { camino, ...t } of [...caminos.flatMap((dir) => tramosDe(dir, bases)), ...soloBases.flatMap((dir) => tramosDe(dir, bases))]) {
    const ya = tramos.get(t.clave) ?? { ...t, caminos: null };
    if (camino) ya.caminos = [...(ya.caminos ?? []), camino];
    tramos.set(t.clave, ya);
  }
  for (const t of tramos.values()) {
    const r = revisarTramo(t, datos);
    errores.push(...r.errores, ...(borrador ? [] : r.sinRegistro));
    avisos.push(...r.avisos, ...(borrador ? r.sinRegistro.map((x) => `${x}. Así no se puede publicar`) : []));
  }
  return { errores, avisos };
}
