// Avance de Mi avance (site/src/lib/avance.ts): estado de cada materia, materias comunes y el cuerpo de la fusión.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { actividad, avanceDeCarrera, contar, diaLocal, DIAS_ACTIVIDAD, fechasDeEstados, leerEstadoLocal, nivel, textoDisponible } from "../site/src/lib/avance.ts";
import { rangosDeClases, textoTramo } from "../site/src/lib/aprobacion.ts";
import { crearTraductor } from "../site/src/lib/traductor.ts";

// Dos carreras que usan la misma materia común (logica, de la base "base") y tienen una materia propia que la pide.
const materia = (id, paso, requiere, extra = {}) => ({ id, titulo: id.toUpperCase(), paso, requiere, href: `/x/${id}/`, clasesEnPrograma: 0, clases: [], ...extra });
const logica = (carrera) => materia("logica", 1, [], { ambito: "base", clasesEnPrograma: 2, clases: [{ id: "logica/01", pasos: 3 }, { id: "logica/02", pasos: 2 }] });
const una = [
  logica("una"),
  materia("redes", 1, [], { ambito: "una", clasesEnPrograma: 3, clases: [{ id: "redes/01", pasos: 4 }] }),
  materia("cripto", 2, ["logica"], { ambito: "una", clasesEnPrograma: 1, clases: [{ id: "cripto/01", pasos: 2 }] }),
  materia("final", 3, ["logica", "redes", "cripto"]),
];
const otra = [logica("otra"), materia("datos", 2, ["logica"])];

const progreso = (filas) => {
  const m = new Map(Object.entries(filas));
  return (ambito, clase) => m.get(`${ambito} ${clase}`) ?? 0;
};

test("sin avance: lo que no pide nada se puede cursar y lo demás está bloqueado, con lo que falta", () => {
  const a = avanceDeCarrera(una, progreso({}));
  assert.equal(a.get("logica").estado, "disponible");
  assert.equal(a.get("redes").estado, "disponible");
  assert.equal(a.get("cripto").estado, "bloqueada");
  assert.deepEqual(a.get("cripto").faltan, ["logica"]);
  assert.deepEqual(a.get("final").faltan, ["logica", "redes", "cripto"]);
  assert.deepEqual(contar(a), { aprobada: 0, "en-curso": 0, disponible: 2, "sin-clases": 0, bloqueada: 2 });
});

test("una materia sin clases publicadas no se cuenta como para cursar: queda «sin-clases»; si le falta una correlativa, bloqueada", () => {
  const plan = [materia("con", 1, [], { ambito: "x", clasesEnPrograma: 1, clases: [{ id: "con/01", numero: 1, pasos: 2 }] }), materia("vacia", 1, [], { ambito: "x", clasesEnPrograma: 3 }), materia("despues", 2, ["con"], { ambito: "x", clasesEnPrograma: 1 })];
  const a = avanceDeCarrera(plan, progreso({}));
  assert.equal(a.get("con").estado, "disponible");
  assert.equal(a.get("vacia").estado, "sin-clases");
  assert.equal(a.get("despues").estado, "bloqueada");
  assert.deepEqual(contar(a), { aprobada: 0, "en-curso": 0, disponible: 1, "sin-clases": 1, bloqueada: 1 });
  // Con la correlativa aprobada, sigue sin clases.
  assert.equal(avanceDeCarrera(plan, progreso({ "x con/01": 2 })).get("despues").estado, "sin-clases");
});

test("en curso: cuenta las clases terminadas del programa; un paso suelto ya es en curso", () => {
  const a = avanceDeCarrera(una, progreso({ "base logica/01": 3, "una redes/01": 1 }));
  assert.equal(a.get("logica").estado, "en-curso");
  assert.equal(a.get("logica").clasesHechas, 1);
  assert.equal(a.get("logica").clasesTotal, 2);
  assert.equal(a.get("redes").estado, "en-curso");
  assert.equal(a.get("redes").clasesHechas, 0);
  assert.equal(a.get("cripto").estado, "bloqueada", "logica en curso no habilita");
});

test("aprobada: todas las clases del programa publicadas y terminadas; terminar lo publicado no alcanza", () => {
  const a = avanceDeCarrera(una, progreso({ "base logica/01": 3, "base logica/02": 9, "una redes/01": 4 }));
  assert.equal(a.get("logica").estado, "aprobada", "más pasos de los que hay (una versión vieja) no rompe");
  assert.equal(a.get("redes").estado, "en-curso", "redes tiene 1 de 3 clases publicadas");
  assert.equal(a.get("redes").clasesHechas, 1);
  assert.equal(a.get("cripto").estado, "disponible");
  assert.deepEqual(a.get("final").faltan, ["redes", "cripto"]);
});

test("una materia común aprobada en una carrera aparece aprobada en todas las que la usan", () => {
  // El avance se guardó con el ámbito de la base, desde cualquiera de las dos carreras.
  const hechos = progreso({ "base logica/01": 3, "base logica/02": 2 });
  const enUna = avanceDeCarrera(una, hechos);
  const enOtra = avanceDeCarrera(otra, hechos);
  assert.equal(enUna.get("logica").estado, "aprobada");
  assert.equal(enOtra.get("logica").estado, "aprobada");
  assert.equal(enUna.get("cripto").estado, "disponible");
  assert.equal(enOtra.get("datos").estado, "sin-clases", "aprobada la correlativa, datos se podría cursar, pero no tiene clases");
  // Lo guardado con el id de una carrera no cuenta para la común.
  const mal = avanceDeCarrera(otra, progreso({ "una logica/01": 3, "una logica/02": 2 }));
  assert.equal(mal.get("logica").estado, "disponible");
});

test("una materia en curso sin sus correlativas sigue en curso y dice qué le falta", () => {
  const a = avanceDeCarrera(una, progreso({ "una cripto/01": 1 }));
  assert.equal(a.get("cripto").estado, "en-curso");
  assert.deepEqual(a.get("cripto").faltan, ["logica"]);
});

test("leerEstadoLocal tolera lo que no tiene forma y no devuelve estados vacíos", () => {
  assert.equal(leerEstadoLocal(null), null);
  assert.equal(leerEstadoLocal("{roto"), null);
  assert.equal(leerEstadoLocal('{"completos":[],"entregas":{},"autoev":{}}'), null);
  assert.deepEqual(leerEstadoLocal('{"completos":["previa","previa",3]}'), { completos: ["previa"], fechas: {}, entregas: {}, autoev: {} });
  // Las fechas: solo de pasos completos y que se puedan leer.
  const conFechas = leerEstadoLocal(JSON.stringify({ completos: ["a", "b", "c"], fechas: { a: "2026-12-01T10:00:00.000Z", b: "ayer", z: "2026-12-02T10:00:00.000Z" } }));
  assert.deepEqual(conFechas.fechas, { a: "2026-12-01T10:00:00.000Z" });
});

// --- Intensidad de los cuadrados

test("nivel: nada solo con 0, completa solo con 100 %, y los cortes del 40 % y el 70 %", () => {
  assert.equal(nivel(0), 0);
  assert.equal(nivel(-1), 0);
  assert.equal(nivel(NaN), 0);
  assert.equal(nivel(0.01), 1, "el primer paso ya pinta");
  assert.equal(nivel(0.399), 1);
  assert.equal(nivel(0.4), 2);
  assert.equal(nivel(0.699), 2);
  assert.equal(nivel(0.7), 3);
  assert.equal(nivel(0.999), 3, "el último paso que falta se nota");
  assert.equal(nivel(1), 4);
  assert.equal(nivel(1.5), 4);
});

test("el nivel de una materia sale de los pasos de sus clases publicadas; aprobada es siempre completa", () => {
  // logica: 3 + 2 = 5 pasos publicados.
  const nivelDe = (filas, id = "logica") => avanceDeCarrera(una, progreso(filas)).get(id);
  assert.equal(nivelDe({}).nivel, 0);
  assert.equal(nivelDe({ "base logica/01": 1 }).nivel, 1, "1 de 5 = 20 %");
  assert.equal(nivelDe({ "base logica/01": 2 }).nivel, 2, "2 de 5 = 40 %");
  assert.equal(nivelDe({ "base logica/01": 3, "base logica/02": 1 }).nivel, 3, "4 de 5 = 80 %");
  const aprobada = nivelDe({ "base logica/01": 3, "base logica/02": 9 });
  assert.equal(aprobada.nivel, 4);
  assert.equal(aprobada.pasosHechos, 5, "los pasos de más de una versión vieja no suman");
  assert.equal(aprobada.pasosPublicados, 5);
  // redes: su única clase publicada terminada (1 de 3 del programa): completa lo publicado, pero no está aprobada.
  const redes = nivelDe({ "una redes/01": 4 }, "redes");
  assert.equal(redes.nivel, 4);
  assert.equal(redes.estado, "en-curso");
  // Sin clases publicadas: nada.
  assert.equal(nivelDe({}, "final").nivel, 0);
});

// --- Actividad por día

// Las fechas se arman con la hora local, así las pruebas valen en la zona horaria que tenga la máquina.
const local = (a, m, d, h = 12) => new Date(a, m - 1, d, h).toISOString();
const HOY = new Date(2026, 11, 15, 18, 30); // martes 15 de diciembre de 2026

test("actividad: un año hasta hoy, en columnas de lunes a domingo", () => {
  const a = actividad([], HOY);
  const dias = a.semanas.flat().filter(Boolean);
  assert.equal(dias.length, DIAS_ACTIVIDAD);
  assert.equal(dias.at(-1).dia, "2026-12-15");
  assert.equal(dias[0].dia, "2025-12-16");
  assert.ok(a.semanas.every((s) => s.length === 7));
  assert.equal(a.semanas[0][0], null, "el 16/12/2025 fue martes: el lunes de esa semana queda vacío");
  assert.equal(a.semanas[0][1].dia, "2025-12-16");
  assert.equal(a.semanas.at(-1)[1].dia, "2026-12-15");
  assert.deepEqual(a.semanas.at(-1).slice(2), [null, null, null, null, null], "después de hoy no hay días");
  assert.equal(a.total, 0);
  assert.equal(a.maximo, 0);
  assert.ok(dias.every((d) => d.nivel === 0));
  // Los meses: el primero (diciembre de 2025) no entra, porque enero empieza en la tercera columna.
  assert.equal(a.meses[0].fecha.getMonth(), 0);
  assert.equal(a.meses.length, 12);
});

test("actividad: suma los pasos de cada día en la zona del navegador y no cuenta lo de fuera del año", () => {
  const fechas = [
    local(2026, 12, 15, 0), local(2026, 12, 15, 23), // hoy, a las 0 y a las 23 hora local: el mismo día
    local(2026, 12, 14), local(2026, 12, 13), local(2026, 12, 13), local(2026, 12, 13), local(2026, 12, 13),
    local(2026, 12, 10),
    local(2025, 12, 16, 0), // el primer día de la tira, a medianoche
    local(2025, 12, 15, 23), // el día anterior: afuera
    local(2026, 12, 16, 9), // mañana: afuera
    "no es una fecha",
  ];
  const a = actividad(fechas, HOY);
  const porDia = new Map(a.semanas.flat().filter(Boolean).map((d) => [d.dia, d]));
  assert.equal(porDia.get("2026-12-15").pasos, 2);
  assert.equal(porDia.get("2026-12-13").pasos, 4);
  assert.equal(porDia.get("2025-12-16").pasos, 1);
  assert.equal(a.total, 9);
  assert.equal(a.diasActivos, 5);
  assert.equal(a.maximo, 4);
  // Intensidad: los pasos del día sobre los del día con más pasos.
  assert.equal(porDia.get("2026-12-13").nivel, 4);
  assert.equal(porDia.get("2026-12-15").nivel, 2, "2 de 4 = 50 %");
  assert.equal(porDia.get("2026-12-10").nivel, 1, "1 de 4 = 25 %");
  assert.equal(porDia.get("2026-12-11").nivel, 0);
  // Racha: 13, 14 y 15 seguidos.
  assert.equal(a.rachaActual, 3);
  assert.equal(a.rachaMayor, 3);
});

test("actividad: el día lo decide la zona horaria del navegador, no UTC", () => {
  // 02:00 UTC del 15 es el 14 a la noche en Buenos Aires (UTC-3) y el 15 en Madrid. Node toma el cambio de TZ en el acto.
  const antes = process.env.TZ;
  const pasos = [new Date(Date.UTC(2026, 11, 15, 2)).toISOString()];
  const deHoy = (a) => a.semanas.flat().filter(Boolean).find((d) => d.pasos)?.dia;
  try {
    process.env.TZ = "America/Argentina/Buenos_Aires";
    assert.equal(diaLocal(new Date(pasos[0])), "2026-12-14");
    assert.equal(deHoy(actividad(pasos, new Date(2026, 11, 15, 12))), "2026-12-14");
    process.env.TZ = "Europe/Madrid";
    assert.equal(deHoy(actividad(pasos, new Date(2026, 11, 15, 12))), "2026-12-15");
  } finally {
    if (antes === undefined) delete process.env.TZ;
    else process.env.TZ = antes;
  }
});

test("actividad: si hoy no hizo nada, la racha de ayer sigue; un día sin nada antes la corta", () => {
  const a = actividad([local(2026, 12, 14), local(2026, 12, 13), local(2026, 12, 11), local(2026, 12, 10), local(2026, 12, 9)], HOY);
  assert.equal(a.rachaActual, 2);
  assert.equal(a.rachaMayor, 3);
  const b = actividad([local(2026, 12, 13)], HOY);
  assert.equal(b.rachaActual, 0, "ayer no hizo nada");
});

test("fechasDeEstados: una fecha por paso completo con fecha, y cuenta los que no tienen", () => {
  const r = fechasDeEstados([
    { completos: ["a", "b"], fechas: { a: "2026-12-01T10:00:00.000Z" }, entregas: {}, autoev: {} },
    { completos: ["c"], fechas: { c: "2026-12-02T10:00:00.000Z" }, entregas: {}, autoev: {} },
  ]);
  assert.deepEqual(r, { fechas: ["2026-12-01T10:00:00.000Z", "2026-12-02T10:00:00.000Z"], sinFecha: 1 });
});

// Una materia con evaluación se aprueba con la regla de aprobacion.ts («aprobada para vos»), no terminando las clases,
// y esa aprobación desbloquea sus correlativas. Las demás siguen con la de terminar las clases.
test("materia con evaluación: aprobada para vos con verdadero o falso, caso y variante; desbloquea sus correlativas", () => {
  const regla = { verdaderoFalso: true, pares: [{ caso: "A", variante: "A2" }], criterios: [{ logrado: [0], destacado: [] }], esenciales: [0] };
  const plan = [
    materia("pc", 1, [], { ambito: "base", clasesEnPrograma: 2, clases: [{ id: "pc/01", pasos: 2 }], evaluacion: regla }),
    materia("redes", 1, [], { ambito: "una", clasesEnPrograma: 1, clases: [{ id: "redes/01", pasos: 1 }] }),
    materia("cripto", 2, ["pc"], { ambito: "una", clasesEnPrograma: 1, clases: [{ id: "cripto/01", pasos: 1 }] }),
  ];
  const intento = (caso, fecha) => ({ id: `${caso}-${fecha}`, caso, fecha, casillas: { 0: "mi frase" }, confianza: [] });
  const par = [intento("A", "2026-12-01T10:00:00"), intento("A2", "2026-12-02T10:00:00")];
  const sinPasos = progreso({ "una redes/01": 1 });

  // Nada de la evaluación: no empezó. Con terminar las clases tampoco alcanzaría (no están todas publicadas).
  let a = avanceDeCarrera(plan, sinPasos, () => undefined);
  assert.equal(a.get("pc").estado, "disponible");
  assert.deepEqual(a.get("pc").faltaEvaluacion, ["verdadero-falso", "casos"]);
  assert.equal(a.get("cripto").estado, "bloqueada");
  assert.equal(a.get("redes").estado, "aprobada", "sin evaluación, sigue la regla de terminar las clases");
  assert.equal(a.get("redes").faltaEvaluacion, undefined);

  // Solo el verdadero o falso: en curso, le faltan los casos.
  a = avanceDeCarrera(plan, sinPasos, () => ({ verdaderoFalso: true, intentos: [], desafios: [] }));
  assert.equal(a.get("pc").estado, "en-curso", "hacer algo de la evaluación la empieza");
  assert.deepEqual(a.get("pc").faltaEvaluacion, ["casos"]);
  assert.equal(a.get("pc").nivel, 0, "el cuadrado mide los pasos recorridos, no lo demostrado en la evaluación");

  // Todo: aprobada para vos, nivel 4, y cripto se puede cursar.
  a = avanceDeCarrera(plan, sinPasos, (ambito, m) => (ambito === "base" && m === "pc" ? { verdaderoFalso: true, intentos: par, desafios: [] } : undefined));
  assert.equal(a.get("pc").estado, "aprobada");
  assert.equal(a.get("pc").nivel, 4);
  assert.deepEqual(a.get("pc").faltaEvaluacion, []);
  assert.equal(a.get("cripto").estado, "disponible");

  // Terminar las clases no alcanza en una materia con evaluación.
  const todas = { ...plan[0], clasesEnPrograma: 1 };
  a = avanceDeCarrera([todas], progreso({ "base pc/01": 2 }), () => undefined);
  assert.equal(a.get("pc").estado, "en-curso");
});

// Los desafíos son para practicar: Mi avance muestra cuántos tienen las pruebas pasadas, y marcar uno pone la materia en
// curso, pero ninguno hace falta para aprobar, ni con evaluación ni sin ella.
test("desafíos: se muestran, pero no cuentan para aprobar", () => {
  const regla = { verdaderoFalso: true, pares: [{ caso: "A", variante: "A2" }], criterios: [{ logrado: [0], destacado: [] }], esenciales: [0] };
  const plan = [
    materia("pc", 1, [], { ambito: "base", clasesEnPrograma: 1, clases: [{ id: "pc/01", pasos: 1 }], evaluacion: regla, desafios: [1, 2] }),
    materia("cripto", 2, ["pc"], { ambito: "una", clasesEnPrograma: 1, clases: [{ id: "cripto/01", pasos: 1 }] }),
    materia("redes", 1, [], { ambito: "una", clasesEnPrograma: 1, clases: [{ id: "redes/01", pasos: 1 }], desafios: [1] }),
    materia("sin", 1, [], { ambito: "una", clasesEnPrograma: 1, clases: [{ id: "sin/01", pasos: 1 }] }),
  ];
  const pasada = (desafio) => ({ desafio, fecha: "2026-12-03T10:00:00", salida: "" });
  const intento = (caso, fecha) => ({ id: caso, caso, fecha, casillas: { 0: "mi frase" }, confianza: [] });
  const par = [intento("A", "2026-12-01T10:00:00"), intento("A2", "2026-12-02T10:00:00")];
  const con = (pc, redes, pasos = {}) => avanceDeCarrera(plan, progreso(pasos), (_, m) => (m === "pc" ? pc : m === "redes" ? redes : undefined));

  // Aprobada con los dos, uno o ningún desafío marcado: quien ya la tenía la conserva, y a quien le faltaba uno ya no.
  for (const marcados of [[1, 2], [1], []]) {
    const a = con({ verdaderoFalso: true, intentos: par, desafios: marcados.map(pasada) });
    assert.equal(a.get("pc").estado, "aprobada", `con ${marcados.length} de 2`);
    assert.deepEqual(a.get("pc").faltaEvaluacion, []);
    assert.deepEqual(a.get("pc").desafios, { pasados: marcados.length, total: 2 });
    assert.equal(a.get("cripto").estado, "disponible", "y desbloquea la que la pide");
  }

  // La prueba y los casos siguen contando, y los desafíos no los compensan.
  let a = con({ verdaderoFalso: false, intentos: par, desafios: [pasada(1), pasada(2)] });
  assert.equal(a.get("pc").estado, "en-curso");
  assert.deepEqual(a.get("pc").faltaEvaluacion, ["verdadero-falso"]);
  a = con({ verdaderoFalso: true, intentos: [par[0]], desafios: [pasada(1), pasada(2)] });
  assert.deepEqual(a.get("pc").faltaEvaluacion, ["casos"]);
  assert.equal(a.get("cripto").estado, "bloqueada");
  assert.equal(a.get("pc").nivel, 0, "sin pasos recorridos, el cuadrado no se pinta aunque haya evidencia");

  // Sin evaluación, aprobar es terminar las clases.
  a = con(undefined, { verdaderoFalso: false, intentos: [], desafios: [pasada(1)] });
  assert.equal(a.get("redes").estado, "en-curso", "pasar un desafío la empieza");
  assert.deepEqual(a.get("redes").desafios, { pasados: 1, total: 1 });
  a = con(undefined, undefined, { "una redes/01": 1 });
  assert.equal(a.get("redes").estado, "aprobada", "con el desafío pendiente");
  assert.equal(a.get("redes").faltaEvaluacion, undefined);
  assert.equal(a.get("sin").desafios, undefined, "sin desafíos escritos no muestra nada");
});

// Un tramo: la evaluación cubre solo algunas clases (evaluacion.clases). Cumplir la regla aprueba esas clases, no la
// materia: la materia cuenta como aprobada cuando además terminó las demás clases del programa. Su desafío, sin marcar, no pide nada.
test("tramo: la regla aprueba sus clases, y la materia pide además terminar las demás", () => {
  const regla = { verdaderoFalso: true, pares: [], criterios: [], esenciales: [], clases: [1, 2] };
  const clases = [{ id: "seg/01", numero: 1, pasos: 2 }, { id: "seg/02", numero: 2, pasos: 2 }, { id: "seg/03", numero: 3, pasos: 1 }];
  const plan = [
    materia("seg", 1, [], { ambito: "una", clasesEnPrograma: 4, clases, evaluacion: regla, desafios: [1] }),
    materia("cripto", 2, ["seg"], { ambito: "una", clasesEnPrograma: 1, clases: [{ id: "cripto/01", numero: 1, pasos: 1 }] }),
  ];
  const vf = (ambito, m) => (m === "seg" ? { verdaderoFalso: true, intentos: [], desafios: [] } : undefined);

  // Sin el verdadero o falso: el tramo no está aprobado.
  let a = avanceDeCarrera(plan, progreso({ "una seg/01": 1 }), () => undefined);
  assert.equal(a.get("seg").estado, "en-curso");
  assert.deepEqual(a.get("seg").tramo, { clases: [1, 2], aprobado: false, restoTerminado: false });
  assert.deepEqual(a.get("seg").faltaEvaluacion, ["verdadero-falso"]);

  // El tramo aprobado, pero la clase 3 sin terminar y la 4 sin publicar: la materia sigue en curso y no desbloquea.
  a = avanceDeCarrera(plan, progreso({}), vf);
  assert.equal(a.get("seg").estado, "en-curso");
  assert.deepEqual(a.get("seg").tramo, { clases: [1, 2], aprobado: true, restoTerminado: false });
  assert.equal(a.get("cripto").estado, "bloqueada");

  // Con la 3 terminada sigue faltando la 4, que no está publicada.
  a = avanceDeCarrera(plan, progreso({ "una seg/03": 1 }), vf);
  assert.equal(a.get("seg").tramo.restoTerminado, false);
  assert.equal(a.get("seg").estado, "en-curso");

  // Publicada y terminada la 4: la materia entera está aprobada, sin hacer los pasos de las clases del tramo.
  const completo = [{ ...plan[0], clases: [...clases, { id: "seg/04", numero: 4, pasos: 1 }] }, plan[1]];
  a = avanceDeCarrera(completo, progreso({ "una seg/03": 1, "una seg/04": 1 }), vf);
  assert.equal(a.get("seg").estado, "aprobada");
  assert.deepEqual(a.get("seg").tramo, { clases: [1, 2], aprobado: true, restoTerminado: true });
  assert.equal(a.get("seg").nivel, 4);
  assert.equal(a.get("cripto").estado, "disponible");

  // Terminar las demás sin aprobar el tramo no alcanza.
  a = avanceDeCarrera(completo, progreso({ "una seg/03": 1, "una seg/04": 1 }), () => undefined);
  assert.equal(a.get("seg").estado, "en-curso");
  assert.equal(a.get("seg").tramo.restoTerminado, true);

  // Con la aprobación guardada de esas clases: igual, y dice desde cuándo.
  const fecha = "2026-05-03T10:00:00.000Z", marca = (m) => () => ({ verdaderoFalso: false, intentos: [], desafios: [], aprobadas: [m] });
  a = avanceDeCarrera(plan, progreso({}), marca({ fecha, clases: [1, 2] }));
  assert.deepEqual([a.get("seg").estado, a.get("seg").aprobadaAntes, a.get("seg").tramo.aprobado], ["en-curso", fecha, true], "la marca sola ya es haber empezado");
  assert.equal(a.get("cripto").estado, "bloqueada");
  // Si lo que se aprobó era el tramo entero, sigue aprobado aunque la evaluación ahora cubra solo algunas clases.
  a = avanceDeCarrera(plan, progreso({}), marca({ fecha }));
  assert.deepEqual([a.get("seg").estado, a.get("seg").aprobadaAntes, a.get("seg").tramo], ["aprobada", fecha, undefined]);
  assert.equal(a.get("cripto").estado, "disponible");
  // También si hoy cumple la regla de esas clases: dice desde cuándo está aprobado el tramo entero.
  a = avanceDeCarrera(plan, progreso({}), () => ({ ...marca({ fecha })(), verdaderoFalso: true }));
  assert.deepEqual([a.get("seg").estado, a.get("seg").aprobadaAntes], ["aprobada", fecha]);

  // Sin tramo, la materia no lleva tramo.
  assert.equal(avanceDeCarrera([materia("x", 1, [], { ambito: "una", clasesEnPrograma: 1, clases: [], evaluacion: { ...regla, clases: undefined } })], progreso({})).get("x").tramo, undefined);
});

test("rangosDeClases y textoTramo: «Clases 1 a 7», «Clase 4», «Clases 1 a 3 y 5»", () => {
  assert.deepEqual(rangosDeClases([5, 1, 2, 3, 3]), [[1, 3], [5, 5]]);
  assert.deepEqual(rangosDeClases([]), []);
  const es = crearTraductor("es", JSON.parse(readFileSync(new URL("../site/src/textos/es.json", import.meta.url), "utf8")));
  const en = crearTraductor("en", JSON.parse(readFileSync(new URL("../site/src/textos/en.json", import.meta.url), "utf8")));
  assert.equal(textoTramo(es, "evaluarte.tramo.aprobada", [1, 2, 3, 4, 5, 6, 7]), "Clases 1 a 7: aprobadas para vos.");
  assert.equal(textoTramo(es, "evaluarte.tramo.aprobada", [4]), "Clase 4: aprobada para vos.");
  assert.equal(textoTramo(es, "evaluarte.tramo.aprobada", [1, 2, 3, 5]), "Clases 1 a 3 y 5: aprobadas para vos.");
  assert.equal(textoTramo(es, "avance.largo.faltaTramo", [1, 2], { lista: es("evaluarte.regla.faltaVf") }), "Para aprobar las clases 1 y 2 te falta: aprobar la prueba del tramo.");
  assert.equal(textoTramo(es, "evaluarte.tramo.falta", [1, 2, 3]), "Para aprobar las clases 1 a 3 te falta:");
  assert.equal(textoTramo(en, "evaluarte.tramo.falta", [4]), "To pass class 4 you still need to:");
  assert.equal(textoTramo(en, "evaluarte.tramo.aprobada", [1, 2, 3, 4, 5, 6, 7]), "Classes 1 to 7: passed for you.");
});

// Las clases para profundizar (docs/formato.md) no cuentan para aprobar ni habilitar, y ocultarlas no cambia ningún estado.
const conClases = (id, requiere, n, profundizar, extra = {}) =>
  materia(id, 1, requiere, { ambito: "x", clasesEnPrograma: n, clases: Array.from({ length: n }, (_, i) => ({ id: `${id}/0${i + 1}`, numero: i + 1, pasos: 2 })), ...(profundizar.length ? { profundizar } : {}), ...extra });
const hechas = (...ids) => Object.fromEntries(ids.map((id) => [`x ${id}`, 2]));
const conVf = (...ids) => (_, m) => (ids.includes(m) ? { verdaderoFalso: true, intentos: [], desafios: [] } : undefined);
const REGLA = { verdaderoFalso: true, pares: [], criterios: [], esenciales: [] };
/** Los estados de un plan, comprobando que sean los mismos con las de profundizar a la vista y ocultas. */
const estados = (plan, filas, vf) => {
  const [con, sin] = [false, true].map((x) => Object.fromEntries([...avanceDeCarrera(plan, progreso(filas), vf, x)].map(([id, a]) => [id, a.estado])));
  assert.deepEqual(sin, con, "ocultarlas no cambia ningún estado");
  return con;
};

test("profundizar, mezcladas con esenciales y sin nivel: aprueba y habilita terminar las que no son de profundizar", () => {
  const plan = [conClases("a", [], 3, [2]), conClases("b", ["a"], 1, [])];
  assert.deepEqual(estados(plan, {}), { a: "disponible", b: "bloqueada" });
  assert.deepEqual(estados(plan, hechas("a/01")), { a: "en-curso", b: "bloqueada" });
  assert.deepEqual(estados(plan, hechas("a/01", "a/02")), { a: "en-curso", b: "bloqueada" }, "la de profundizar no reemplaza a otra");
  assert.deepEqual(estados(plan, hechas("a/02")), { a: "en-curso", b: "bloqueada" });
  assert.deepEqual(estados(plan, hechas("a/01", "a/03")), { a: "aprobada", b: "disponible" });
  assert.deepEqual(estados(plan, hechas("a/01", "a/02", "a/03")), { a: "aprobada", b: "disponible" });
  // Una de profundizar sin publicar no frena; una de las otras, sí.
  const sinPublicar = (n) => [{ ...plan[0], clases: plan[0].clases.filter((c) => c.numero !== n) }, plan[1]];
  assert.equal(estados(sinPublicar(2), hechas("a/01", "a/03")).a, "aprobada");
  assert.equal(estados(sinPublicar(3), hechas("a/01", "a/02")).a, "en-curso");
});

test("profundizar: ocultarlas cambia lo que se cuenta", () => {
  const plan = [conClases("a", [], 3, [2]), conClases("b", [], 1, [1])];
  const cuenta = (sin, id) => { const a = avanceDeCarrera(plan, progreso(hechas("a/01", "a/02")), undefined, sin).get(id); return [a.clasesHechas, a.clasesPublicadas, a.clasesTotal, a.pasosHechos, a.pasosPublicados, a.nivel, !!a.todoOculto]; };
  assert.deepEqual(cuenta(false, "a"), [2, 3, 3, 4, 6, 2, false]);
  assert.deepEqual(cuenta(true, "a"), [1, 2, 2, 2, 4, 2, false]);
  assert.deepEqual(cuenta(true, "b"), [0, 0, 0, 0, 0, 0, true]);
});

test("un tramo que es todo para profundizar no frena, y se aprueba recién al terminar todas sus clases", () => {
  const plan = [conClases("a", [], 2, [1, 2]), conClases("b", ["a"], 1, [])];
  assert.deepEqual(estados(plan, {}), { a: "disponible", b: "disponible" }, "no se aprueba por no tener nada que contar");
  assert.deepEqual(estados(plan, hechas("a/01")), { a: "en-curso", b: "disponible" });
  assert.deepEqual(estados(plan, hechas("a/01", "a/02")), { a: "aprobada", b: "disponible" });
  const b = (filas) => avanceDeCarrera(plan, progreso(filas)).get("b");
  assert.deepEqual([b({}).faltan, b({}).sinOptativas, b(hechas("a/01", "a/02")).sinOptativas], [[], true, undefined]);
  // En una cadena de dos, cuenta la que pide ella: si esa está aprobada, no falta nada de lo que pide.
  const cadena = [plan[0], conClases("b", ["a"], 1, [1]), conClases("c", ["b"], 1, [])];
  const c = (filas) => { const x = avanceDeCarrera(cadena, progreso(filas)).get("c"); return [x.estado, x.sinOptativas]; };
  assert.deepEqual([c({}), c(hechas("a/01", "a/02")), c(hechas("b/01"))], [["disponible", true], ["disponible", true], ["disponible", undefined]]);
  // Con una sin publicar, todavía no se terminan todas.
  assert.equal(estados([{ ...plan[0], clases: plan[0].clases.slice(0, 1) }, plan[1]], hechas("a/01")).a, "en-curso");
  // Un tramo sin clases en su programa no es eso: frena como siempre.
  assert.deepEqual(estados([materia("a", 1, []), plan[1]], {}), { a: "sin-clases", b: "bloqueada" });
});

test("todo para profundizar y con evaluación: la aprueba su evaluación, y tampoco frena", () => {
  const plan = [conClases("a", [], 2, [1, 2], { evaluacion: REGLA }), conClases("b", ["a"], 1, [])];
  assert.deepEqual(estados(plan, {}), { a: "disponible", b: "disponible" });
  assert.deepEqual(estados(plan, hechas("a/01", "a/02")), { a: "en-curso", b: "disponible" }, "terminar las clases no alcanza");
  assert.deepEqual(estados(plan, {}, conVf("a")), { a: "aprobada", b: "disponible" });
  // Con clases de las otras, la evaluación sigue siendo la que aprueba y la que habilita.
  const mezcla = [conClases("a", [], 2, [2], { evaluacion: REGLA }), plan[1]];
  assert.deepEqual(estados(mezcla, hechas("a/01")), { a: "en-curso", b: "bloqueada" });
  assert.deepEqual(estados(mezcla, {}, conVf("a")), { a: "aprobada", b: "disponible" });
});

test("la evaluación cubre algunas clases: las de profundizar que quedan afuera no cuentan", () => {
  const plan = (profundizar) => [conClases("a", [], 4, profundizar, { evaluacion: { ...REGLA, clases: [1, 2] } }), conClases("b", ["a"], 1, [])];
  assert.deepEqual(estados(plan([4]), {}, conVf("a")), { a: "en-curso", b: "bloqueada" });
  assert.deepEqual(estados(plan([4]), hechas("a/03"), conVf("a")), { a: "aprobada", b: "disponible" });
  assert.deepEqual(estados(plan([4]), hechas("a/03")), { a: "en-curso", b: "bloqueada" }, "la evaluación sigue haciendo falta");
  // Afuera quedan solo de profundizar: alcanza con la evaluación.
  const a = avanceDeCarrera(plan([3, 4]), progreso({}), conVf("a")).get("a");
  assert.deepEqual([a.estado, a.tramo], ["aprobada", { clases: [1, 2], aprobado: true, restoTerminado: true, sinResto: true }]);
});

test("un tramo común en dos caminos, con las de profundizar ocultas en uno solo: el mismo estado en los dos", () => {
  const comun = conClases("c", [], 2, [2], { ambito: "base" });
  const filas = { "base c/01": 2, "x propia/01": 0 };
  const [uno, otro] = [true, false].map((sin) => avanceDeCarrera([comun, conClases("d", ["c"], 1, [])], progreso(filas), undefined, sin));
  assert.deepEqual([uno.get("c").estado, otro.get("c").estado, uno.get("d").estado, otro.get("d").estado], ["aprobada", "aprobada", "disponible", "disponible"]);
  assert.deepEqual([uno.get("c").clasesPublicadas, otro.get("c").clasesPublicadas], [1, 2]);
});

test("lo que pide un tramo que es todo para profundizar lo hereda el que lo pide a él, también en cadena", () => {
  const cadena = [conClases("a", [], 1, []), conClases("c", ["a"], 1, [1]), conClases("b", ["c"], 1, [])];
  assert.deepEqual(estados(cadena, {}), { a: "disponible", c: "bloqueada", b: "bloqueada" });
  assert.deepEqual(avanceDeCarrera(cadena, progreso({})).get("b").faltan, ["a"], "dice lo que hay que aprobar, no el optativo");
  assert.deepEqual(estados(cadena, hechas("c/01")), { a: "disponible", c: "aprobada", b: "bloqueada" }, "aprobar el optativo no habilita");
  assert.deepEqual(estados(cadena, hechas("a/01")), { a: "aprobada", c: "disponible", b: "disponible" });
  // Dos optativos seguidos, uno con evaluación, y otro requisito propio repetido.
  const dos = [conClases("a", [], 1, []), conClases("c", ["a"], 1, [1]), conClases("d", ["c"], 2, [1, 2], { evaluacion: REGLA }), conClases("b", ["d", "a"], 1, [])];
  assert.deepEqual(estados(dos, {}), { a: "disponible", c: "bloqueada", d: "bloqueada", b: "bloqueada" });
  assert.deepEqual(avanceDeCarrera(dos, progreso({})).get("b").faltan, ["a"]);
  assert.deepEqual(estados(dos, hechas("a/01")), { a: "aprobada", c: "disponible", d: "disponible", b: "disponible" });
  // Un plan mal armado, con una vuelta entre optativos, no se cuelga.
  assert.deepEqual(estados([conClases("c", ["d"], 1, [1]), conClases("d", ["c"], 1, [1]), conClases("b", ["d"], 1, [])], {}).b, "disponible");
});

test("un tramo optativo o recomendado no frena, tampoco por medio de otro, y su propio aprobado no cambia", () => {
  // r tiene clases esenciales y evaluación; o es todo para profundizar. m, que se exige, pide a o; z pide a m.
  const plan = (declara) => {
    const no = declara ? { noFrena: true } : {};
    return [conClases("a", [], 1, []), conClases("r", [], 2, [2], { evaluacion: REGLA, ...no }), conClases("o", ["r", "a"], 1, [1], no), conClases("m", ["o"], 1, []), conClases("z", ["m", "r"], 1, [])];
  };
  const con = (filas, vf) => estados(plan(true), filas, vf);
  assert.deepEqual(con({}), { a: "disponible", r: "disponible", o: "bloqueada", m: "bloqueada", z: "bloqueada" });
  assert.deepEqual(avanceDeCarrera(plan(true), progreso({})).get("m").faltan, ["a"], "pide lo que pide el optativo, sin el recomendado");
  assert.deepEqual(avanceDeCarrera(plan(true), progreso({})).get("z").faltan, ["m"]);
  assert.deepEqual(avanceDeCarrera(plan(false), progreso({})).get("m").faltan, ["a", "r"], "sin declararlo, el recomendado frenaba por medio del optativo");
  assert.deepEqual(con(hechas("a/01", "m/01")), { a: "aprobada", r: "disponible", o: "disponible", m: "aprobada", z: "disponible" });
  // El recomendado se aprueba con su evaluación; el optativo, con todas sus clases. Ninguno cambia lo que habilitan los demás.
  assert.deepEqual([con(hechas("r/01", "r/02")).r, con({}, conVf("r")).r, con(hechas("o/01")).o], ["en-curso", "aprobada", "aprobada"]);
  assert.deepEqual([con(hechas("o/01"), conVf("r")).m, con(hechas("o/01"), conVf("r")).z], ["bloqueada", "bloqueada"]);
  for (const id of ["r", "o"]) for (const [filas, vf] of [[{}], [hechas("r/01", "o/01"), conVf("r")]]) assert.equal(con(filas, vf)[id], estados(plan(false), filas, vf)[id], id);
});

test("por qué se puede cursar: si le queda uno que no frena, dice que no le falta ninguno de los que necesita y que ayuda, en los dos idiomas", () => {
  const FRASES = {
    es: { ayuda: "no te falta ningún tramo de los que necesita. Ayuda haber hecho alguno más, pero podés saltearlo.", todos: "ya aprobaste sus correlativas.", ninguno: "no tiene correlativas." },
    en: { ayuda: "you're not missing any stage it needs. It also helps to have done another one, but you can skip it.", todos: "you already passed its prerequisites.", ninguno: "it has no prerequisites." },
  };
  // b pide a «a», que se exige, y a «x», que no frena por una de las tres razones; c pide solo a «x», y d, a ninguno.
  const plan = (x) => [conClases("a", [], 1, []), x, conClases("b", ["a", "x"], 1, []), conClases("c", ["x"], 1, []), conClases("d", [], 1, [])];
  const CASOS = {
    "todo para profundizar": conClases("x", [], 1, [1]),
    optativo: conClases("x", [], 1, [1], { noFrena: true }),
    recomendado: conClases("x", [], 2, [2], { noFrena: true }),
  };
  for (const [idioma, F] of Object.entries(FRASES)) {
    const t = crearTraductor(idioma, JSON.parse(readFileSync(new URL(`../site/src/textos/${idioma}.json`, import.meta.url), "utf8")));
    const dice = (p, id, filas) => { const a = avanceDeCarrera(p, progreso(filas)).get(id); return a.estado === "disponible" ? t(textoDisponible(a, p.find((m) => m.id === id))) : a.estado; };
    for (const [caso, x] of Object.entries(CASOS)) {
      const p = plan(x), con = (...filas) => ["b", "c", "d"].map((id) => dice(p, id, hechas(...filas)));
      assert.deepEqual(con(), ["bloqueada", F.ayuda, F.ninguno], `${idioma}, ${caso}: le falta «a»`);
      assert.deepEqual(con("a/01"), [F.ayuda, F.ayuda, F.ninguno], `${idioma}, ${caso}: le queda solo «x»`);
      assert.deepEqual(con("a/01", "x/01", "x/02"), [F.todos, F.todos, F.ninguno], `${idioma}, ${caso}: con los dos`);
    }
    // Si «x» se exige, frena, y la frase no sale.
    const exigido = plan(conClases("x", [], 2, [2]));
    assert.deepEqual(["b", "c"].map((id) => dice(exigido, id, hechas("a/01"))), ["bloqueada", "bloqueada"], idioma);
  }
});

test("por dónde seguir no depende de las clases para profundizar ni de si se ven", () => {
  const quedan = (plan, filas, vf) => {
    const [con, sin] = [false, true].map((x) => [...avanceDeCarrera(plan, progreso(filas), vf, x)].filter(([, a]) => a.quedanClases).map(([id]) => id));
    assert.deepEqual(con, sin);
    return con;
  };
  const plan = [conClases("a", [], 2, [], { evaluacion: REGLA }), conClases("mixto", [], 3, [2], { evaluacion: REGLA }), conClases("optativo", [], 1, [1]), conClases("z", [], 1, [])];
  assert.deepEqual(quedan(plan, {}), ["a", "mixto", "z"], "uno todo para profundizar, nunca");
  assert.deepEqual(quedan(plan, hechas("a/01", "a/02")), ["mixto", "z"], "a espera su evaluación, pero no le quedan clases");
  assert.deepEqual(quedan(plan, hechas("a/01", "a/02", "mixto/01", "mixto/03")), ["z"], "a mixto solo le queda la de profundizar");
  assert.deepEqual(quedan(plan, hechas("a/01", "a/02", "mixto/01", "mixto/03", "z/01")), []);
  assert.deepEqual(quedan(plan, {}, conVf("a")), ["mixto", "z"], "aprobado, aunque no haya hecho las clases");
});

test("con las clases publicadas terminadas y sin aprobar, dice qué falta", () => {
  const alDia = (m, filas, vf) => {
    const [con, sin] = [false, true].map((x) => avanceDeCarrera([m], progreso(filas), vf, x).get("a").alDia);
    assert.deepEqual(con, sin);
    return con;
  };
  const sinPublicar = (m) => ({ ...m, clases: m.clases.slice(0, 1) });
  const conEv = conClases("a", [], 2, [], { evaluacion: REGLA });
  assert.equal(alDia(conEv, hechas("a/01")), undefined, "falta una clase");
  assert.deepEqual(alDia(conEv, hechas("a/01", "a/02")), { sinPublicar: false, evaluacion: true });
  assert.equal(alDia(conEv, hechas("a/01", "a/02"), conVf("a")), undefined, "aprobado");
  assert.deepEqual(alDia(sinPublicar(conEv), hechas("a/01")), { sinPublicar: true, evaluacion: true });
  assert.deepEqual(alDia(sinPublicar(conClases("a", [], 2, [])), hechas("a/01")), { sinPublicar: true, evaluacion: false });
  // La de profundizar pendiente no cuenta, y se dice que lo terminado es lo esencial; con esa terminada también, no.
  const mixto = conClases("a", [], 3, [2], { evaluacion: REGLA });
  assert.equal(alDia(mixto, hechas("a/01")), undefined, "falta una sin nivel");
  assert.deepEqual(alDia(mixto, hechas("a/01", "a/03")), { sinPublicar: false, evaluacion: true, quedanProfundizar: true });
  assert.deepEqual(alDia(mixto, hechas("a/01", "a/02", "a/03")), { sinPublicar: false, evaluacion: true });
  assert.equal(alDia(mixto, hechas("a/01", "a/03"), conVf("a")), undefined, "aprobado");
  assert.deepEqual(alDia({ ...mixto, clases: mixto.clases.slice(0, 2) }, hechas("a/01")), { sinPublicar: true, evaluacion: true, quedanProfundizar: true });
  // Una de profundizar sin publicar también queda pendiente.
  assert.deepEqual(alDia(sinPublicar(conClases("a", [], 2, [2], { evaluacion: REGLA })), hechas("a/01")), { sinPublicar: false, evaluacion: true, quedanProfundizar: true });
  // Todo para profundizar: hay que terminarlas todas, y sigue la señal de siempre.
  const optativo = conClases("a", [], 2, [1, 2], { evaluacion: REGLA });
  assert.equal(alDia(optativo, hechas("a/01")), undefined);
  assert.deepEqual(alDia(optativo, hechas("a/01", "a/02")), { sinPublicar: false, evaluacion: true });
  // Sin nada publicado, no dice nada.
  assert.equal(alDia({ ...conEv, clases: [] }, {}), undefined);
});
