// Los datos de Mi avance en trozos (site/src/lib/datos-avance.ts): se juntan iguales, ninguno pasa el tope y, con más
// contenido, hay más trozos, no trozos más grandes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { juntarDatos, partirDatos, TOPE_TROZO_KB } from "../site/src/lib/datos-avance.ts";

/** Un catálogo inventado: caminos de 10 tramos, con 5 clases cada uno. */
function datosDe(caminos) {
  const datos = { catalogo: [], evaluaciones: [], clases: {}, decisiones: [], repasos: [], planes: {} };
  for (let c = 0; c < caminos; c++) {
    const plan = (datos.planes[`camino-${c}`] = []);
    for (let m = 0; m < 10; m++) {
      const materia = `tramo-${m}`;
      const clases = Array.from({ length: 5 }, (_, i) => ({ id: `${materia}/0${i + 1}`, numero: i + 1, pasos: 9 }));
      plan.push({ id: materia, titulo: `Tramo ${m}, «qué» y cuándo`, paso: 1 + (m % 3), requiere: [], href: `/camino-${c}/tramos/${materia}/`, ambito: `camino-${c}`, clasesEnPrograma: 5, clases });
      for (const { id } of clases) {
        const href = `/camino-${c}/tramos/${id}/`;
        datos.catalogo.push({ ambito: `camino-${c}`, clase: id, ...(m === 0 ? { antes: "otro" } : {}) });
        datos.clases[`camino-${c} ${id}`] = { titulo: `La clase ${id} </script> ñ 🧪`, materia, href };
        datos.decisiones.push({ ambito: `camino-${c}`, clase: id, id: `antes-${id}`, pregunta: id, enunciado: "¿<code>rm -rf</code>? ".repeat(12), opciones: ["sí, á".repeat(20), "no".repeat(40), "depende"], correcta: 1, paso: 4, materia, href });
      }
      if (m < 2) datos.evaluaciones.push({ ambito: `camino-${c}`, materia });
      if (m < 2) datos.repasos.push({ ambito: `camino-${c}`, materia, titulo: materia, href: "/", evaluarte: "/", desafios: [] });
    }
  }
  return datos;
}
const peso = (trozo) => Buffer.byteLength(JSON.stringify(trozo));

test("partidos y juntados son los mismos datos, en el mismo orden, también después de viajar como JSON", () => {
  for (const [caminos, tope] of [[0, 32], [1, 32], [3, 32], [3, 2]]) {
    const datos = datosDe(caminos);
    const vuelta = juntarDatos(JSON.parse(JSON.stringify(partirDatos(datos, tope))));
    assert.deepEqual(vuelta, datos);
    assert.deepEqual(Object.keys(vuelta.clases), Object.keys(datos.clases));
    assert.deepEqual(Object.keys(vuelta.planes), Object.keys(datos.planes));
  }
});

test("un camino sin tramos no se pierde", () => {
  const datos = datosDe(1);
  datos.planes.vacio = [];
  assert.deepEqual(juntarDatos(partirDatos(datos)), datos);
});

test("ningún trozo pasa el tope, con cualquier cantidad de contenido: crece cuántos son, no cuánto pesan", () => {
  const cuantos = [1, 2, 4, 8, 32].map((caminos) => {
    const trozos = partirDatos(datosDe(caminos));
    for (const x of trozos) assert.ok(peso(x) <= TOPE_TROZO_KB * 1024, `${caminos} caminos: un trozo de ${peso(x)} bytes`);
    // Van llenos: lo que falta para el tope es, como mucho, un elemento.
    for (const x of trozos.slice(0, -1)) assert.ok(peso(x) > (TOPE_TROZO_KB - 4) * 1024, `${caminos} caminos: un trozo casi vacío, de ${peso(x)} bytes`);
    return trozos.length;
  });
  assert.ok(cuantos.every((n, i) => i === 0 || n > cuantos[i - 1]), cuantos.join(", "));
});

test("el mismo contenido da siempre los mismos trozos", () => {
  assert.equal(JSON.stringify(partirDatos(datosDe(3))), JSON.stringify(partirDatos(datosDe(3))));
});

test("un elemento más grande que el tope frena el armado, no pasa callado", () => {
  const datos = datosDe(1);
  datos.decisiones[7].enunciado = "x".repeat(33 * 1024);
  assert.throws(() => partirDatos(datos), /decisiones.*32 KB/);
});
