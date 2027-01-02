// Contrato opcional de un atajo. No seguir enlaces ni siquiera al enumerar traducciones.
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function exigir(condicion, mensaje) {
  if (!condicion) throw new Error(mensaje);
}

export function archivoLocal(dir, ruta, opcional = false) {
  let archivo = dir;
  for (const parte of ruta.split("/")) {
    exigir(/^[\w-][\w.-]*$/.test(parte), `ruta fuera del atajo o inválida: ${ruta}`);
    archivo = join(archivo, parte);
    const estado = lstatSync(archivo, { throwIfNoEntry: false });
    if (!estado && opcional) return null;
    exigir(estado && !estado.isSymbolicLink(), `falta el archivo o hay un enlace simbólico: ${ruta}`);
    if (archivo === join(dir, ruta)) exigir(estado.isFile(), `se esperaba un archivo: ${ruta}`);
  }
  return archivo;
}

function entradas(objeto, lugar) {
  exigir(objeto && typeof objeto === "object" && !Array.isArray(objeto) && Object.keys(objeto).length, `${lugar}: se esperaba un objeto no vacío`);
  return Object.entries(objeto);
}

export const ingles = (ruta) => ruta.replace(/\.md$/, ".en.md");

export function manifiesto(dir, plan) {
  const archivo = archivoLocal(dir, "lecciones.json", true);
  const archivos = new Map();
  if (!archivo) return { unidades: {}, archivos };
  const unidades = JSON.parse(readFileSync(archivo, "utf8"));
  for (const [id, lecciones] of entradas(unidades, "lecciones.json")) {
    const unidad = plan.unidades.find((u) => u.id === id);
    exigir(unidad, `unidad desconocida: ${id}`);
    for (const [nn, partes] of entradas(lecciones, id)) {
      const lugar = `${id}/${nn}`;
      exigir(unidad.capsulas.some((k) => k.carpeta && String(k.numero).padStart(2, "0") === nn), `${lugar}: falta la cápsula escrita`);
      for (const [tipo, ruta] of entradas(partes, lugar)) {
        exigir(["lectura", "practica", "solucion"].includes(tipo), `${lugar}: campo desconocido ${tipo}`);
        exigir(typeof ruta === "string" && ruta.endsWith(".md") && !ruta.endsWith(".en.md"), `${lugar}: se esperaba un original .md completo`);
        archivoLocal(dir, ruta);
        archivoLocal(dir, ingles(ruta), true);
        exigir(!archivos.has(ruta), `${lugar}: archivo repetido ${ruta}`);
        archivos.set(ruta, { id, nn, tipo });
      }
      exigir(("practica" in partes) === ("solucion" in partes), `${lugar}: practica y solucion van juntas`);
    }
  }
  return { unidades, archivos };
}

// --- atajo.json (docs/atajos.md)

/** Los archivos de una lección, en el orden en que se leen. */
export const PARTES_LECCION = ["preparacion", "lectura", "practica", "solucion"];
/** El de una preparación va con sus otros datos. */
export const archivoDe = (leccion, parte) => (parte === "preparacion" ? leccion.preparacion?.texto : leccion[parte]);
const dosCifras = (n) => String(n).padStart(2, "0");

/**
 * El plan con la forma que usan las páginas (internal/modelo/cursos.go): una etapa ocupa el lugar de una unidad y una
 * lección, el de una parte. El número de la lección va en su ancla y en el avance; lo que se muestra es la posición.
 */
export const comoCurso = (plan) => ({
  ...plan,
  unidades: plan.etapas.map((e, i) => ({
    id: e.id,
    numero: i + 1,
    titulo: e.titulo,
    capsulas: e.lecciones.map((leccion, j) => ({ numero: leccion.numero, posicion: j + 1, titulo: leccion.titulo, carpeta: dosCifras(leccion.numero), optativa: leccion.optativa, grupo: leccion.grupo_eleccion, leccion })),
  })),
});

/** Los archivos de las lecciones, como los da lecciones.json (tools/manifiesto-lecciones.mjs). */
export function manifiestoDelAtajo(plan) {
  const archivos = new Map();
  const unidades = Object.fromEntries(
    plan.etapas.map(({ id, lecciones }) => [
      id,
      Object.fromEntries(
        lecciones.map((l) => {
          const partes = PARTES_LECCION.filter((tipo) => archivoDe(l, tipo)).map((tipo) => [tipo, archivoDe(l, tipo)]);
          for (const [tipo, ruta] of partes) archivos.set(ruta, { id, nn: dosCifras(l.numero), tipo });
          return [dosCifras(l.numero), Object.fromEntries(partes)];
        }),
      ),
    ]),
  );
  return { unidades, archivos };
}
