// La parte de tools/probar-activacion.mjs de quien cumplió con los niveles prendidos entre dos dispositivos y los juntó, con la llave, cuando ya
// estaban apagados (docs/formato.md, «Apagar los niveles de un camino»). Las fechas son inventadas: se ponen en lo guardado.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { huellaDe } from "../reversion.mjs";

/** Cuándo se armó el primer sitio con los niveles apagados. */
export const CORTE = "2026-12-22T15:00:00.000Z";
const JUSTO_ANTES = "2026-12-22T14:59:59.999Z", DESPUES = "2026-12-24T15:00:00.000Z", dia = (n) => `2026-12-${n}T15:00:00.000Z`;

/**
 * Escribe en una carpeta nueva el registro con lo que se pedía en «comun» de «prendido», y sus dos version.json: sin evaluación, o con una de la 1 y la 2. que: cuál, o
 * ninguna. pasos: los ids de los de cualquier clase. → el archivo del registro.
 */
export function escribirRegistro(dir, que, pasos) {
  const archivo = join(dir, "reversiones.json"), pruebas = join(dir, "reversiones", "prendido", "2026-12-22");
  mkdirSync(que ? pruebas : dir, { recursive: true });
  writeFileSync(archivo, JSON.stringify(que ? registroDeReversion(que, pasos) : {}));
  if (que) {
    const { desde, armado, app, repos } = registroDeReversion(que, pasos).prendido[0];
    writeFileSync(join(pruebas, "prendido.json"), JSON.stringify({ app: app.de, repos, armado: desde }));
    writeFileSync(join(pruebas, "apagado.json"), JSON.stringify({ app: app.a, repos, armado }));
  }
  return archivo;
}

function registroDeReversion(que, pasos) {
  const tramos = { sinEvaluacion: { clases: { 1: pasos, 2: pasos }, programa: [1, 2, 3], optativas: [3] }, parcial: { clases: { 4: pasos }, programa: [1, 2, 3, 4, 5], optativas: [3, 5], evaluacion: { clases: [1, 2] } } };
  const entrada = { desde: "2026-12-01T15:00:00.000Z", armado: CORTE, app: { de: "a".repeat(40), a: "b".repeat(40) }, repos: { "ejemplo/base": "c".repeat(40) }, tramos: { comun: tramos[que] } };
  return { prendido: [{ ...entrada, huella: huellaDe(entrada) }] };
}

/** deG: lo guardado por quien aprobó con los niveles prendidos, con la prueba y los dos casos. queda: mira el tramo y el que lo pide en las páginas. */
export async function probarReversion({ caso, abrir, ir, version, guardado, queda, pasosIds, ambito, deG }) {
  const PRUEBA = `gufa:${ambito}:comun/evaluacion`, CASOS = `${PRUEBA}:intentos`, ESENCIAL = "gufa:prendido:comun/esencial", TERMINADO = "gufa:prendido:comun/terminado";
  const clase = (n, fecha) => ({ [`gufa:${ambito}:comun/0${n}`]: JSON.stringify({ completos: pasosIds, fechas: fecha ? Object.fromEntries(pasosIds.map((p) => [p, fecha])) : {}, entregas: {}, autoev: {} }) });
  const sinDato = (i) => { const { midio: _, ...resto } = i; return typeof i.id === "string" ? { ...resto, id: i.id.replace(/~m[^~]*/, "") } : resto; };
  const intentos = (k, fechas, conDato) => { const x = JSON.parse(deG[k]).intentos; assert.equal(x.length, fechas.length); return { [k]: JSON.stringify({ intentos: x.map((i, n) => ({ ...(conDato ? i : sinDato(i)), fecha: fechas[n] })) }) }; };
  /** Un dispositivo con eso guardado, que recién ahora ve el sitio con los niveles apagados. */
  const dispositivo = async (cual, datos) => {
    const p = await abrir();
    await version(p, cual);
    await ir(p, "acerca/");
    await p.evaluate((xs) => { for (const [k, v] of Object.entries(xs)) localStorage.setItem(k, v); }, datos);
    return p;
  };
  const marcas = async (p, k) => JSON.parse((await guardado(p))[k] ?? "null")?.marcas ?? null;
  /** Uno crea la llave y el otro la recupera. Devuelve el segundo. */
  const juntar = async (cual, a, b) => {
    const A = await dispositivo(cual, a), B = await dispositivo(cual, b);
    await ir(A, "mi-avance/");
    await A.locator("[data-crear]").click();
    await A.locator("[data-a-la-vista]").waitFor({ state: "visible" });
    const link = await A.locator("[data-link]").inputValue();
    for (const k of [ESENCIAL, TERMINADO]) assert.equal(await marcas(A, k), null, `${caso}: uno solo no alcanza`);
    await ir(B, "mi-avance/");
    await B.locator("#recuperar-link").fill(link);
    await Promise.all([B.waitForEvent("load"), B.locator("#recuperar-link").press("Enter")]);
    await A.context().close();
    return B;
  };

  // La evaluación en un dispositivo y los casos con la clase en el otro, en los dos órdenes, con el dato de qué midió y sin él.
  for (const [orden, conDato] of [[0, true], [1, false]]) {
    const partes = [intentos(PRUEBA, [dia(19)], conDato), { ...intentos(CASOS, [dia(18), dia(20)], conDato), ...clase(4, dia(21)) }];
    const B = await juntar("parcial-revertida", partes[orden], partes[1 - orden]), textos = await queda(B, `apagado y junto después, ${orden}`, "aprobada", "disponible");
    for (const texto of textos) assert.doesNotMatch(texto, /\b[35]\b|1 (a|to) [45]/, `${caso}: ${texto}`);
    assert.deepEqual(await marcas(B, ESENCIAL), [{ fecha: dia(21), evaluadas: [1, 2], terminadas: [4], optativas: [3, 5] }], `${caso}: la marca recuperada`);
    // Con el mismo avance, sin el registro no hay nada que recuperar.
    if (!orden) {
      await B.evaluate((k) => localStorage.removeItem(k), ESENCIAL);
      await version(B, "parcial-sin");
      await queda(B, "sin registro", "en-curso", "bloqueada", 1);
      assert.equal(await marcas(B, ESENCIAL), null);
    }
    await B.context().close();
  }
  // Justo antes del corte y justo en el corte, y con otro intento de después.
  for (const [ultimo, vale] of [[JUSTO_ANTES, true], [CORTE, false]]) {
    const p = await dispositivo("parcial-revertida", { ...intentos(PRUEBA, [dia(19)], true), ...intentos(CASOS, [dia(18), ultimo], true), ...clase(4, dia(21)) });
    if (vale) await p.evaluate(([k, fecha]) => { const x = JSON.parse(localStorage.getItem(k)); x.intentos.push({ ...x.intentos[0], fecha, puntaje: 0, aprobado: false }); localStorage.setItem(k, JSON.stringify(x)); }, [PRUEBA, DESPUES]);
    await queda(p, ultimo, vale ? "aprobada" : "en-curso", vale ? "disponible" : "bloqueada", vale ? 0 : 1);
    assert.equal((await marcas(p, ESENCIAL))?.[0].fecha, vale ? JUSTO_ANTES : undefined);
    await p.context().close();
  }

  // Lo recupera la primera página que se abra, sin pasar por Mi avance: el camino, una clase o Evaluarte.
  for (const ruta of ["prendido/", "prendido/tramos/comun/01/", "prendido/tramos/comun/evaluarte/"]) {
    const p = await dispositivo("parcial-revertida", { ...intentos(PRUEBA, [dia(19)], true), ...intentos(CASOS, [dia(18), dia(20)], true), ...clase(4, dia(21)) });
    assert.equal(await marcas(p, ESENCIAL), null);
    await ir(p, ruta);
    await p.waitForFunction((k) => localStorage.getItem(k) !== null, ESENCIAL, { timeout: 15000 }).catch(() => assert.fail(`${caso}: ${ruta} no lo recupera`));
    assert.equal((await marcas(p, ESENCIAL))[0].fecha, dia(21), `${caso}: ${ruta}`);
    await p.context().close();
  }

  // Sin evaluación: una clase esencial en cada uno.
  const estados = async (p) => {
    await ir(p, "mi-avance/");
    await p.waitForFunction(() => !document.querySelector(".gufa-cuadro.cargando"));
    return p.evaluate(() => [["prendido", "comun"], ["prendido", "sigue"], ["apagado", "comun"]].map(([c, id]) => ["aprobada", "en-curso", "disponible", "bloqueada"].find((e) => document.querySelector(`#carrera-${c} .gufa-cuadro[data-id="${id}"]`).classList.contains(e))));
  };
  for (const [a, b, vale] of [[clase(1, dia(19)), clase(2, dia(20)), true], [clase(2, CORTE), clase(1, dia(19)), false]]) {
    const B = await juntar("revertida", a, b);
    assert.deepEqual(await estados(B), vale ? ["aprobada", "disponible", "en-curso"] : ["en-curso", "bloqueada", "en-curso"], `${caso}: sin evaluación`);
    assert.deepEqual(await marcas(B, TERMINADO), vale ? [{ fecha: dia(20), clases: [1, 2], programa: [1, 2, 3] }] : null, `${caso}: sin evaluación`);
    await B.context().close();
  }
}
