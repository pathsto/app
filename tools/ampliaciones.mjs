// El control de las ampliaciones de una evaluación (docs/evaluacion.md, «Ampliar una evaluación»). Quien aprobó una evaluación
// que cubría algunas clases y terminó las demás conserva el tramo si después se amplía. Para saber si fue antes o después del
// cambio, la app tiene que tener la entrada de programas-historicos.json en cada camino antes de que el cambio salga.
// Lo usa el validador, que corre antes de cada armado y en el CI del contenido. No mira el historial de Git: qué es nuevo sale
// del mapa de versiones (lista_posiciones) y de lo que la app registró como publicado.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { exigeClases } from "./alcance-historico.mjs";
import { planDeCamino, normalizarPlan, dirTramo, rutaTramo, tieneTramo } from "./formato.mjs";

export const ARCHIVO_PROGRAMAS = join(dirname(dirname(fileURLToPath(import.meta.url))), "programas-historicos.json");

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

/** Las que habría si la próxima versión (`a`; sin decirla, la que sigue) cubriera más que todas: lo que se puede registrar antes de ampliar. */
export function proximas(versiones, plan, exige = false, a = String(Number(versiones.at(-1).version) + 1)) {
  // La clase -1 no es de nadie: así cuenta también la que ya nombraba todas las del plan, que puede crecer.
  return ampliaciones([...versiones, { version: a, clases: [...plan, -1] }], plan, exige).filter((t) => t.orden === versiones.length);
}

/** Lo que pide un tramo además de lo evaluado: número de clase → los ids de sus pasos. Una sin publicar va vacía: nadie la pudo terminar. */
export const loDemas = (dir, clases, evaluadas, conNiveles = false) =>
  Object.fromEntries(clases.filter((c) => !evaluadas.includes(c.numero) && !(conNiveles && c.nivel === "profundizar")).map((c) => [c.numero, c.carpeta ? leer(join(dir, "clases", c.carpeta, "clase.json")).pasos.map((p) => p.id) : []]));

const claseYPasos = (x) => JSON.stringify(Object.entries(x ?? {}).map(([n, pasos]) => [Number(n), [...pasos].sort()]).sort(([a], [b]) => a - b));

/**
 * Los errores y avisos de un tramo. sinRegistro: el error que, mientras se escribe, puede ser un aviso (--borrador). ruta: su tramo.json; clave: <ámbito>/<tramo>; ev: su evaluación; plan: los números de sus
 * clases; caminos: los que lo piden, o null si no se saben (al validar una base sola); pide(camino, evaluadas, alReves): lo que pide hoy ahí
 * además de lo evaluado (loDemas), con los niveles de ese camino o al revés; datos: programas-historicos.json.
 */
export function revisarTramo({ ruta, clave, ev, plan, caminos, pide }, datos) {
  const errores = [], avisos = [], sinRegistro = [], registro = datos.publicadas?.[clave], tramo = clave.split("/")[1];
  const versiones = ev.lista_posiciones?.versiones ?? [], parcial = !!ev.clases?.length && plan.some((n) => !ev.clases.includes(n));
  const mapa = "el mapa de versiones (node tools/versionar-evaluacion.mjs)", exige = exigeClases(...clave.split("/"));
  const todas = ampliaciones(versiones, plan, exige), es = (e, t) => e.de === t.de && e.a === t.a && mismas(e.evaluadas, t.evaluadas);
  const deCamino = (c) => datos[`${c}/${tramo}`] ?? [];
  // Una entrada es de una ampliación del mapa o espera a la próxima. Otra no la cierra nadie, y dejaría gente en suspenso para siempre.
  // La base sola mira las que dicen ser de un tramo suyo, y no sabe si el camino tiene los niveles prendidos: vale de cualquiera de las dos formas.
  const ambito = clave.split("/")[0], sola = !caminos;
  const suyas = sola ? Object.entries(datos).filter(([k]) => k.endsWith(`/${tramo}`)).flatMap(([k, suyo]) => suyo.filter((e) => e.ambito === ambito || todas.some((t) => es(e, t))).map((e) => [k.slice(0, -tramo.length - 1), e])) : caminos.flatMap((c) => deCamino(c).map((e) => [c, e]));
  for (const [c, e] of suyas) {
    const cual = `${ruta}: programas-historicos.json tiene en ${c}/${tramo} la ampliación de la versión ${e.de} a la ${e.a} (clases ${dice(e.evaluadas)})`;
    if (todas.some((t) => es(e, t))) {
      // El tramo se mudó, o se está por mudar. La fecha es la de cuando se amplió: borrarla y registrarla hoy daría por aprobado a quien terminó tarde.
      if (e.ambito !== ambito) avisos.push(`${cual} de un tramo de ${e.ambito}, y este es de ${ambito}. Si es el mismo tramo, que se mudó, ahí va "ambito": "${ambito}", sin tocar la fecha ni lo demás`);
      continue;
    }
    const antes = sola ? ". Va en la app, antes de publicar esto" : "";
    if (e.ambito !== ambito) errores.push(`${cual} de un tramo de ${e.ambito}, y es de ${ambito}: hay que borrarla y registrarla de nuevo con node tools/programa-historico.mjs`);
    else if (!versiones.length || versiones.some((v) => v.version === e.a) || !proximas(versiones, plan, exige).some((t) => es(e, t))) errores.push(`${cual}, y no es ninguna de su mapa ni la que sigue: hay que borrarla y, si todavía se va a ampliar, registrarla de nuevo con node tools/programa-historico.mjs${antes}`);
    else if (pide && claseYPasos(e.clases) !== claseYPasos(pide(c, e.evaluadas))) {
      // Después de ampliar ya no se nota, y quien no tiene la marca no recuperaría el tramo. Los niveles, al validar un camino solo, no se saben.
      const alReves = claseYPasos(e.clases) === claseYPasos(pide(c, e.evaluadas, true));
      if (alReves && !sola) avisos.push(`${cual} con los niveles al revés que hoy en ese camino: si es así, antes de ampliar hay que borrarla y registrarla de nuevo, ${Object.keys(e.clases).length > Object.keys(pide(c, e.evaluadas)).length ? "con" : "sin"} --con-niveles`);
      else if (!alReves) errores.push(`${cual}, y lo que pide hoy el tramo ya no es lo que dice: hay que borrarla y, si todavía se va a ampliar, registrarla de nuevo con node tools/programa-historico.mjs${antes}`);
    }
  }
  if (!versiones.length) {
    if (registro && !(ev.clases?.length && mismas(ev.clases, registro))) errores.push(`${ruta}: la evaluación publicada cubre las clases ${dice(registro)} y esta, ${ev.clases?.length ? `las clases ${dice(ev.clases)}` : "el tramo entero"}; falta ${mapa}, que diga las dos`);
    else if (!registro && parcial) sinRegistro.push(`${ruta}: la evaluación cubre algunas clases (${dice(ev.clases)}) y no tiene ${mapa} ni está en «publicadas» de programas-historicos.json: si después se amplía, no se nota${ev.lista ? "" : ". Sin lista no puede tener mapa: va en «publicadas»"}`);
    return { errores, avisos, sinRegistro };
  }
  // Lo registrado se publicó: nada de lo que el mapa pone después puede ser historial, diga lo que diga sin_version.
  const publicada = registro ? versiones.findIndex((v) => v.clases?.length && mismas(v.clases, registro)) : Infinity;
  if (publicada < 0) errores.push(`${ruta}: la evaluación publicada cubre las clases ${dice(registro)}, y ninguna versión del mapa dice esas`);
  const historial = Math.min(versiones.findIndex((v) => v.version === ev.lista_posiciones.sin_version), publicada < 0 ? 0 : publicada);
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
    const suya = (camino) => deCamino(camino).find((e) => es(e, t)), con = Object.keys(datos).filter((k) => k.endsWith(`/${tramo}`)).map((k) => k.slice(0, -tramo.length - 1)).filter(suya);
    // Sin los caminos, alcanza con que la app conozca la ampliación: cada camino se mira al armar el sitio.
    const faltan = caminos ? caminos.filter((c) => !suya(c)) : con.length ? [] : ["cada camino que lo pide"];
    if (faltan.length) errores.push(`${ruta}: falta en programas-historicos.json ${cual}, en ${faltan.join(" y en ")}. Va antes de publicarla, con una fecha provisoria y con la carpeta todavía sin ampliar, como está en el sitio: node tools/programa-historico.mjs${caminos && con.length ? `. Si es un camino nuevo, va la misma entrada que tiene ${con[0]}, con su fecha` : ""}`);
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
      if (!e.de || !e.a || !e.ambito || !numeros(e.evaluadas) || !Number.isFinite(Date.parse(e.hasta))) errores.push(`${donde}: ${clave}: a una entrada le falta de, a, ambito, evaluadas o hasta`);
      const { clases } = e;
      if (!clases || typeof clases !== "object" || Array.isArray(clases) || !Object.entries(clases).every(([n, pasos]) => /^[1-9]\d*$/.test(n) && Array.isArray(pasos) && pasos.every((x) => typeof x === "string"))) errores.push(`${donde}: ${clave}: a una entrada le falta clases, lo demás que pedía el tramo: número de clase → los ids de sus pasos`);
      if (x.some((y) => y !== e && y.de === e.de && y.a === e.a)) errores.push(`${donde}: ${clave}: la ampliación de la ${e.de} a la ${e.a} está dos veces`);
    }
  }
  return errores;
}

/** Los tramos de un camino o de una base que tienen evaluación. bases: las de leerBases(). niveles: si el camino los tiene prendidos. */
function tramosDe({ dir, niveles }, bases) {
  const archivo = planDeCamino(dir) ?? "base.json", plan = normalizarPlan(leer(join(dir, archivo)));
  return plan.materias.flatMap((m) => {
    const base = m.desde ? bases.find((b) => b.repo === m.desde) : null, suya = dirTramo(base?.dir ?? dir, m.id);
    if ((m.desde && !base) || !existsSync(suya) || !tieneTramo(suya)) return [];
    const { evaluacion: ev, clases } = leer(rutaTramo(suya));
    return ev ? [{ ruta: rutaTramo(suya), clave: `${base ? base.base.id : plan.id}/${m.id}`, ev, plan: clases.map((c) => c.numero), camino: archivo === "base.json" ? null : plan.id, loDemas: (evaluadas, alReves) => loDemas(suya, clases, evaluadas, alReves ? !niveles : niveles) }] : [];
  });
}

const idDe = (dir) => leer(join(dir, planDeCamino(dir) ?? "base.json")).id;

/**
 * El control entero, sobre lo que se valida: los caminos y las bases, como { dir, niveles? }. borrador: para trabajar en una
 * computadora, nunca para publicar.
 */
export function revisarAmpliaciones(caminos, bases, soloBases = [], borrador = false, datos = leer(process.env.PROGRAMAS_HISTORICOS || ARCHIVO_PROGRAMAS)) {
  const tramos = new Map(), errores = erroresDeProgramas(datos), avisos = [];
  if (errores.length) return { errores, avisos };
  for (const { camino, loDemas: suyo, ...t } of [...caminos, ...soloBases].flatMap((x) => tramosDe(x, bases))) {
    // Con los caminos a la vista, un tramo de la base que ninguno pide no necesita entradas. Con la base sola no se sabe.
    const ya = tramos.get(t.clave) ?? { ...t, caminos: caminos.length ? [] : null, por: {}, pide: (c, ...x) => (ya.por[c] ?? suyo)(...x) };
    if (camino) {
      ya.caminos.push(camino);
      ya.por[camino] = suyo;
    }
    tramos.set(t.clave, ya);
  }
  for (const t of tramos.values()) {
    const r = revisarTramo(t, datos);
    errores.push(...r.errores, ...(borrador ? [] : r.sinRegistro));
    avisos.push(...r.avisos, ...(borrador ? r.sinRegistro.map((x) => `${x}. Así no se puede publicar`) : []));
  }
  // Un tramo que se mudó, por ejemplo a la base, deja su registro atrás, y ahí nadie notaría una ampliación.
  const ambitos = new Set([...caminos, ...soloBases].map((x) => idDe(x.dir)));
  for (const clave of Object.keys(datos.publicadas ?? {}).filter((k) => !tramos.has(k))) {
    const [ambito, tramo] = clave.split("/"), otra = [...tramos.keys()].find((k) => k.endsWith(`/${tramo}`));
    if (ambitos.has(ambito)) errores.push(`programas-historicos.json: «publicadas» nombra ${clave}, y ese tramo ya no está ahí o no tiene evaluación. Si se mudó, va con su clave nueva${otra ? ` (${otra})` : ""}`);
    else if (otra) avisos.push(`programas-historicos.json: «publicadas» nombra ${clave}, y acá está ${otra}. Si es el mismo tramo, que se mudó, va con su clave nueva antes de publicarlo`);
  }
  return { errores, avisos };
}
