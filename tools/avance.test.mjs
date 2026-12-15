// Avance de Mi avance (site/src/lib/avance.ts): estado de cada materia, materias comunes y el cuerpo de la fusión.
import { test } from "node:test";
import assert from "node:assert/strict";
import { avanceDeCarrera, contar, cuerpoFusion, leerEstadoLocal } from "../site/src/lib/avance.ts";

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
  assert.deepEqual(contar(a), { aprobada: 0, "en-curso": 0, disponible: 2, bloqueada: 2 });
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
  assert.equal(enOtra.get("datos").estado, "disponible");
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
  assert.deepEqual(leerEstadoLocal('{"completos":["previa","previa",3]}'), { completos: ["previa"], entregas: {}, autoev: {} });
});

test("cuerpoFusion: una vez por clase, con su versión y el ámbito como carrera, solo lo que tiene algo", () => {
  const catalogo = [
    { ambito: "base", clase: "logica/01", version: "0.2.0", antes: "una" },
    { ambito: "base", clase: "logica/01", version: "0.2.0", antes: "otra" },
    { ambito: "una", clase: "redes/01", version: "1.0.0" },
  ];
  const guardado = { "base logica/01": { completos: ["previa"], entregas: { previa: "hola" }, autoev: {} } };
  const cuerpo = cuerpoFusion(catalogo, (a, c) => guardado[`${a} ${c}`] ?? null);
  assert.deepEqual(cuerpo, { clases: [{ carrera: "base", clase: "logica/01", version: "0.2.0", completos: ["previa"], entregas: { previa: "hola" }, autoev: {} }] });
});
