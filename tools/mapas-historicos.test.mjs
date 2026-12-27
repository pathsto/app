// Las dos formas de evaluación que ya se publicaron sin versiones y después llevaron un mapa (docs/evaluacion.md, «Versiones de la
// evaluación»): una que creció de 21 a 36 casillas y de 7 a 16 clases, y una que dijo cubrir el tramo entero y cubría 7 clases. El
// mapa conserva lo ya guardado, dice qué clases cubría la prueba vieja y no deja que esa prueba valga por la de hoy. Los datos son inventados.
import assert from "node:assert/strict";
import { test } from "node:test";
import { conAlcance, faltaParaAprobar } from "../site/src/lib/aprobacion.ts";
import { avanceDeCarrera } from "../site/src/lib/avance.ts";
import { avisoDePrueba, datosDeHoy, intentosDeHoy, marcasConVersiones, pasarCasillas, reglaDeVersion } from "../site/src/lib/versiones.ts";

const hasta = (n) => Array.from({ length: n }, (_, i) => i + 1), id = (n) => `c${String(n).padStart(2, "0")}`;
/** Una versión con esos criterios: cuántas casillas de logrado tiene cada uno; después va una de destacado. */
const version = (numero, logrados, pares, prueba, clases) => {
  let n = 0;
  const criterios = logrados.map((k) => ({ logrado: Array.from({ length: k }, () => id(++n)), destacado: [id(++n)] }));
  return { version: numero, ids: hasta(n).map(id), criterios, esenciales: hasta(criterios.length), pares: pares.map((caso) => ({ caso, variante: `${caso}2` })), prueba: { minimo_por_criterio: 2, ...prueba }, ...(clases ? { clases } : {}) };
};
const mide = (total, aprueba, clases) => ({ total, aprueba, criterios: hasta(total / 4).map((n) => `vf-${n}`), clases: hasta(clases) });
const DIA = (n) => `2026-12-${String(n).padStart(2, "0")}T15:00:00.000Z`;
const lista = (caso, dia, casillas, mas) => ({ id: `${caso}-${dia}`, caso, fecha: DIA(dia), casillas: Object.fromEntries(hasta(casillas).map((n) => [n - 1, `frase ${n}`])), confianza: [], ...mas });
const conMapa = (versiones, sin_version) => ({ ...reglaDeVersion(versiones.at(-1)), posiciones: { sin_version, versiones } });

const VIEJA = version("1", [3, 3, 3, 3, 4], ["A", "B"], mide(28, 23, 7), hasta(7)), HOY = version("2", [3, 3, 3, 3, 4, 4, 3, 5], ["A", "B", "C"], mide(60, 49, 16));
const CRECIO = conMapa([VIEJA, HOY], "2");
/** Lo que se guarda y lo que se ve en un tramo de 16 clases, con el mapa o sin él. terminadas: cuántas clases. */
function leer(regla, { vf = [], intentos = [], marcas = [], terminadas = 0 }) {
  const nuevas = marcasConVersiones(regla, vf, intentos, marcas), guardadas = nuevas ?? marcas;
  const datos = datosDeHoy(regla, vf, intentos, guardadas, avisoDePrueba(regla, vf, guardadas, intentos));
  const clases = hasta(16).map((numero) => ({ id: `t/${numero}`, numero, pasos: 1 }));
  const plan = [{ id: "t", titulo: "T", paso: 1, requiere: [], href: "/t/", ambito: "x", clasesEnPrograma: 16, clases, evaluacion: regla }];
  const { estado } = avanceDeCarrera(plan, (_, clase) => Number(Number(clase.split("/")[1]) <= terminadas), () => datos).get("t");
  return { falta: faltaParaAprobar(regla, datos), estado, nuevas, aviso: datos.avisoPrueba };
}
const V = { fecha: DIA(18), puntaje: 23, total: 28, aprueba: 23, aprobado: true }, { aprobado: _, ...LA_VIEJA } = V;
const H = { fecha: DIA(26), puntaje: 49, total: 60, aprueba: 49, criterios: 15, minimo: 2, cubre: "todo", aprobado: true };
const VIEJOS = [lista("A", 17, 21), lista("A2", 19, 21)], NUEVOS = [lista("A", 24, 36, { cubre: "todo" }), lista("A2", 25, 36, { cubre: "todo" })];
const DE_LAS_7 = { fecha: DIA(19), clases: hasta(7), prueba: LA_VIEJA }, SIETE = { tipo: "anterior", clases: hasta(7) };

test("al sumar el mapa, lo guardado se conserva y la prueba vieja dice que cubría 7 clases, sin valer por la de hoy", () => {
  const casos = {
    "con el tramo aprobado guardado": [{ vf: [V], intentos: VIEJOS, marcas: [{ fecha: DIA(19), sinCubre: true, prueba: LA_VIEJA }] }, "aprobada", SIETE],
    "con las clases 1 a 7 aprobadas": [{ vf: [V], intentos: VIEJOS, marcas: [DE_LAS_7] }, "en-curso", SIETE],
    "con las clases 1 a 7 aprobadas y las 16 terminadas": [{ vf: [V], intentos: VIEJOS, marcas: [DE_LAS_7], terminadas: 16 }, "en-curso", SIETE],
    "cumplió la lista vieja y no quedó guardado": [{ vf: [V], intentos: VIEJOS }, "en-curso", SIETE],
    "lo mismo, con las 16 clases terminadas": [{ vf: [V], intentos: VIEJOS, terminadas: 16 }, "en-curso", SIETE],
    "la prueba vieja y los casos de hoy": [{ vf: [V], intentos: NUEVOS }, "en-curso", SIETE],
    "la prueba vieja y los casos de hoy, con el tramo aprobado guardado": [{ vf: [V], intentos: NUEVOS, marcas: [{ fecha: DIA(19), sinCubre: true, prueba: LA_VIEJA }] }, "aprobada", SIETE],
    "solo la prueba vieja": [{ vf: [V] }, "en-curso", SIETE],
    "la prueba vieja y un caso": [{ vf: [V], intentos: VIEJOS.slice(0, 1) }, "en-curso", SIETE],
    "solo los casos viejos": [{ intentos: VIEJOS }, "en-curso", undefined],
    "la prueba vieja desaprobada": [{ vf: [{ ...V, puntaje: 20, aprobado: false }], intentos: VIEJOS }, "en-curso", undefined],
    "la prueba y los casos de hoy": [{ vf: [H], intentos: NUEVOS }, "aprobada", undefined],
    "la prueba de hoy y los casos viejos": [{ vf: [H], intentos: VIEJOS }, "en-curso", undefined],
    "aprobó la vieja y también la de hoy": [{ vf: [V, H], intentos: [...VIEJOS, ...NUEVOS], marcas: [DE_LAS_7] }, "aprobada", undefined],
  };
  for (const [que, [datos, estado, aviso]] of Object.entries(casos)) {
    const sin = leer(reglaDeVersion(HOY), datos), con = leer(CRECIO, datos);
    assert.equal(con.estado, estado, que);
    // Sin el mapa no se sabe que la prueba vieja cubría menos. Con el mapa falta también la de hoy, y no se guarda un aprobado nuevo.
    if (aviso && con.falta.length) assert.deepEqual([con.falta[0], con.nuevas], ["verdadero-falso", null], que);
    else assert.deepEqual([con.estado, con.falta, con.nuevas], [sin.estado, sin.falta, sin.nuevas], `${que}: igual que sin el mapa`);
    // Sin el mapa lo dice solo si una aprobación guardada nombra las clases y la prueba no cuenta para la de hoy.
    assert.deepEqual([sin.aviso, con.aviso], [datos.marcas?.[0].clases && estado === "en-curso" ? aviso : undefined, aviso], `${que}: el aviso`);
  }
});

test("las 21 casillas de antes son las primeras 21 de hoy, y ninguna frase cambia de lugar", () => {
  const frases = VIEJOS[0].casillas;
  assert.deepEqual(pasarCasillas(frases, VIEJA, HOY), { casillas: frases, sueltas: [] });
  assert.deepEqual(intentosDeHoy(CRECIO, VIEJOS), VIEJOS);
  // Leer con la 1 los intentos que no dicen la suya les sacaría las casillas 22 a 36 a los que se hicieron con la lista de hoy.
  assert.equal(Object.keys(intentosDeHoy(conMapa([VIEJA, HOY], "1"), NUEVOS)[0].casillas).length, 21);
  assert.equal(Object.keys(intentosDeHoy(CRECIO, NUEVOS)[0].casillas).length, 36);
});

test("con una sola versión de las clases 1 a 7, lo de antes y lo de después del arreglo dan lo mismo, sin avisos", () => {
  const regla = conMapa([version("1", [4, 3, 5, 4, 5, 2], ["A", "B"], mide(28, 23, 7), hasta(7))], "1");
  const historico = { clases: hasta(7), prueba: { total: 28, criterios: 7, aprueba: 23 } };
  const de = (prueba, uno, otro) => {
    const guardado = { vf: [{ fecha: DIA(26), puntaje: 28, total: 28, aprueba: 23, criterios: 7, minimo: 2, cubre: prueba, aprobado: true }], intentos: [lista("A", 25, 29, { cubre: uno }), lista("A2", 26, 29, { cubre: otro })], aprobadas: [] };
    const leido = conAlcance(historico, guardado), marcas = marcasConVersiones(regla, leido.vf, leido.intentos, [], [], true);
    return { falta: faltaParaAprobar(regla, datosDeHoy(regla, leido.vf, leido.intentos, marcas ?? [], undefined)), clases: marcas?.map((m) => m.clases), aviso: avisoDePrueba(regla, leido.vf, marcas ?? []) };
  };
  const antes = de("todo", "todo", "todo");
  assert.deepEqual(antes, { falta: [], clases: [hasta(7)], aviso: undefined });
  assert.deepEqual(de(hasta(7), hasta(7), hasta(7)), antes, "después del arreglo");
  assert.deepEqual(de(hasta(7), "todo", hasta(7)), antes, "un caso de antes y la variante de después");
});
