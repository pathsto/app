// Lo que dice Mi avance de un tramo con la evaluación de algunas clases aprobada (site/src/lib/estado-tramo.ts): el estado del tramo, la
// evaluación y las clases terminadas, por separado. Los textos van escritos enteros: son los aprobados, no los que salen del código.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { avanceDeCarrera } from "../site/src/lib/avance.ts";
import { textoEstadoTramo } from "../site/src/lib/estado-tramo.ts";
import { crearTraductor } from "../site/src/lib/traductor.ts";

const [es, en] = ["es", "en"].map((i) => crearTraductor(i, JSON.parse(readFileSync(new URL(`../site/src/textos/${i}.json`, import.meta.url), "utf8"))));
const rango = (desde, hasta) => Array.from({ length: hasta - desde + 1 }, (_, i) => desde + i);

/**
 * El avance de un tramo de «total» clases, de 12 pasos cada una, con la evaluación de «cubre» aprobada. publicadas y hechas: los números de las
 * clases; profundizar: las que no cuentan; ocultas: si no se ven. pasos: los que lleva de una clase sin terminar.
 */
function avance({ total, cubre, publicadas = rango(1, total), hechas = [], profundizar = [], ocultas = false, pasos = {}, aprobo = true, requiere = [] }) {
  const m = {
    id: "a", titulo: "A", paso: 1, requiere, href: "/x/a/", ambito: "x", clasesEnPrograma: total, ...(profundizar.length ? { profundizar } : {}),
    clases: publicadas.map((n) => ({ id: `a/${n}`, numero: n, pasos: 12 })),
    evaluacion: { verdaderoFalso: true, pares: [], criterios: [], esenciales: [], clases: cubre },
  };
  const otras = requiere.map((id) => ({ id, titulo: id, paso: 1, requiere: [], href: `/x/${id}/`, clasesEnPrograma: 1, clases: [] }));
  const hechos = (_, clase) => { const n = Number(clase.split("/")[1]); return hechas.includes(n) ? 12 : (pasos[n] ?? 0); };
  return avanceDeCarrera([...otras, m], hechos, () => (aprobo ? { verdaderoFalso: true, intentos: [], desafios: [] } : undefined), ocultas).get("a");
}
const dice = (caso, enEs, enEn, estado) => {
  const a = avance(caso);
  if (estado) assert.equal(a.estado, estado);
  assert.equal(textoEstadoTramo(es, a), enEs);
  assert.equal(textoEstadoTramo(en, a), enEn);
  return a;
};

test("aprobado: la evaluación que aprobó y, si hubo que terminar otras clases, que las terminó", () => {
  dice({ total: 10, cubre: rango(1, 8), profundizar: [9, 10] }, "Aprobado para vos · Aprobaste la evaluación de las clases 1 a 8.", "Passed for you · You passed the assessment for classes 1 to 8.", "aprobada");
  dice(
    { total: 10, cubre: rango(1, 8), hechas: [9, 10] },
    "Aprobado para vos · Aprobaste la evaluación de las clases 1 a 8. Terminaste las demás clases que pide el tramo.",
    "Passed for you · You passed the assessment for classes 1 to 8. You finished the other classes the stage asks for.",
    "aprobada",
  );
  dice({ total: 4, cubre: [3], profundizar: [1, 2, 4] }, "Aprobado para vos · Aprobaste la evaluación de la clase 3.", "Passed for you · You passed the assessment for class 3.", "aprobada");
  dice(
    { total: 4, cubre: [3], hechas: [1, 2, 4] },
    "Aprobado para vos · Aprobaste la evaluación de la clase 3. Terminaste las demás clases que pide el tramo.",
    "Passed for you · You passed the assessment for class 3. You finished the other classes the stage asks for.",
    "aprobada",
  );
});

const LOGRO = ["En curso · Aprobaste la evaluación de las clases 1 a 8. ", "In progress · You passed the assessment for classes 1 to 8. "];
const FALTA = ["Para aprobar el tramo entero te falta terminar ", "To pass the whole stage, you still need to finish "];
const CERO = ["Terminaste 0 de 8 clases (0 de 96 pasos): no hace falta terminarlas para aprobar el tramo.", "You finished 0 of 8 classes (0 of 96 steps): you don't need to finish them to pass the stage."];
const enCurso = (caso, enEs, enEn, cuenta) => dice(caso, LOGRO[0] + FALTA[0] + enEs + cuenta[0], LOGRO[1] + FALTA[1] + enEn + cuenta[1], "en-curso");

test("en curso, ninguna de las que faltan publicada: lo dice, y que por ahora no hay nada pendiente", () => {
  // El caso de Análisis de malware: 13 clases, 8 publicadas y la evaluación, de esas 8.
  dice(
    { total: 13, cubre: rango(1, 8), publicadas: rango(1, 8) },
    "En curso · Aprobaste la evaluación de las clases 1 a 8. Para aprobar el tramo entero te falta terminar 5 clases más, que todavía no se publicaron. Por ahora no tenés nada pendiente en este tramo. Terminaste 0 de 8 clases (0 de 96 pasos): no hace falta terminarlas para aprobar el tramo.",
    "In progress · You passed the assessment for classes 1 to 8. To pass the whole stage, you still need to finish 5 more classes, which aren't published yet. You have nothing pending in this stage for now. You finished 0 of 8 classes (0 of 96 steps): you don't need to finish them to pass the stage.",
    "en-curso",
  );
  enCurso({ total: 9, cubre: rango(1, 8), publicadas: rango(1, 8) }, "1 clase más, que todavía no se publicó. Por ahora no tenés nada pendiente en este tramo. ", "1 more class, which isn't published yet. You have nothing pending in this stage for now. ", CERO);
  // La 9 ya está terminada: resta de las que faltan, y no quedan publicadas pendientes.
  enCurso(
    { total: 11, cubre: rango(1, 8), publicadas: rango(1, 9), hechas: [9] },
    "2 clases más, que todavía no se publicaron. Por ahora no tenés nada pendiente en este tramo. ",
    "2 more classes, which aren't published yet. You have nothing pending in this stage for now. ",
    ["Terminaste 1 de 9 clases (12 de 108 pasos).", "You finished 1 of 9 classes (12 of 108 steps)."],
  );
});

test("en curso, algunas de las que faltan publicadas: cuántas son y cuántas ya se publicaron", () => {
  enCurso({ total: 13, cubre: rango(1, 8), publicadas: rango(1, 10) }, "5 clases más. Ya se publicaron 2. ", "5 more classes. 2 are already published. ", ["Terminaste 0 de 10 clases (0 de 120 pasos).", "You finished 0 of 10 classes (0 of 120 steps)."]);
  enCurso({ total: 10, cubre: rango(1, 8), publicadas: rango(1, 9) }, "2 clases más. Ya se publicó 1. ", "2 more classes. 1 is already published. ", ["Terminaste 0 de 9 clases (0 de 108 pasos).", "You finished 0 of 9 classes (0 of 108 steps)."]);
  // Una ya terminada, entre las publicadas, resta de las dos cuentas: de 5 y 3 a 4 y 2.
  enCurso(
    { total: 13, cubre: rango(1, 8), publicadas: rango(1, 11), hechas: [9], pasos: { 10: 11 } },
    "4 clases más. Ya se publicaron 2. ",
    "4 more classes. 2 are already published. ",
    ["Terminaste 1 de 11 clases (23 de 132 pasos).", "You finished 1 of 11 classes (23 of 132 steps)."],
  );
});

test("en curso, todas las que faltan publicadas: solo cuántas son", () => {
  enCurso({ total: 10, cubre: rango(1, 8), hechas: [1, 2, 3], pasos: { 4: 0 } }, "2 clases más. ", "2 more classes. ", ["Terminaste 3 de 10 clases (36 de 120 pasos).", "You finished 3 of 10 classes (36 of 120 steps)."]);
  enCurso({ total: 9, cubre: rango(1, 8) }, "1 clase más. ", "1 more class. ", ["Terminaste 0 de 9 clases (0 de 108 pasos).", "You finished 0 of 9 classes (0 of 108 steps)."]);
  enCurso({ total: 10, cubre: rango(1, 8), hechas: [10] }, "1 clase más. ", "1 more class. ", ["Terminaste 1 de 10 clases (12 de 120 pasos).", "You finished 1 of 10 classes (12 of 120 steps)."]);
});

test("las clases para profundizar no se cuentan entre las que faltan; en la cuenta, solo si se ven", () => {
  const caso = { total: 13, cubre: rango(1, 8), publicadas: rango(1, 9), profundizar: [9, 13] };
  const falta = ["3 clases más, que todavía no se publicaron. Por ahora no tenés nada pendiente en este tramo. ", "3 more classes, which aren't published yet. You have nothing pending in this stage for now. "];
  // La 9 se ve, está en la cuenta y no entra en la evaluación: sin la aclaración.
  enCurso(caso, ...falta, ["Terminaste 0 de 9 clases (0 de 108 pasos).", "You finished 0 of 9 classes (0 of 108 steps)."]);
  enCurso({ ...caso, ocultas: true }, ...falta, CERO);
  enCurso({ ...caso, hechas: [9], ocultas: true }, ...falta, CERO);
});

test("la cuenta con una sola clase, y sin ninguna a la vista", () => {
  const texto = (t, caso) => textoEstadoTramo(t, avance(caso));
  const una = { total: 2, cubre: [1], publicadas: [1] };
  assert.ok(texto(es, una).endsWith(" Terminaste 0 de 1 clase (0 de 12 pasos): no hace falta terminarla para aprobar el tramo."));
  assert.ok(texto(en, una).endsWith(" You finished 0 of 1 class (0 of 12 steps): you don't need to finish it to pass the stage."));
  const oculta = { ...una, profundizar: [1], ocultas: true };
  assert.ok(texto(es, oculta).endsWith(" Sus clases son para profundizar y las tenés ocultas."));
  assert.doesNotMatch(texto(es, { ...una, publicadas: [] }), /0 de 0/);
});

test("lo que se agrega: desde cuándo va con la evaluación; lo demás, en su lugar", () => {
  const mas = { antes: "ANTES.", correlativas: "CORRELATIVAS.", desafios: " DESAFÍOS." };
  assert.equal(
    textoEstadoTramo(es, avance({ total: 9, cubre: rango(1, 8), publicadas: rango(1, 8) }), mas),
    `${LOGRO[0]}ANTES. ${FALTA[0]}1 clase más, que todavía no se publicó. Por ahora no tenés nada pendiente en este tramo. CORRELATIVAS. ${CERO[0]} DESAFÍOS.`,
  );
  assert.equal(textoEstadoTramo(es, avance({ total: 9, cubre: rango(1, 8), hechas: [9] }), mas), "Aprobado para vos · Aprobaste la evaluación de las clases 1 a 8. ANTES. Terminaste las demás clases que pide el tramo. DESAFÍOS.");
});

test("sin esa evaluación aprobada, o aprobado por lo que pedía antes, no dice nada de esto", () => {
  const a = avance({ total: 9, cubre: rango(1, 8), hechas: [9], aprobo: false });
  assert.deepEqual([a.estado, a.restan, textoEstadoTramo(es, a)], ["en-curso", undefined, null]);
  assert.equal(textoEstadoTramo(es, { ...avance({ total: 9, cubre: rango(1, 8), hechas: [9] }), programaAnterior: {} }), null);
});
