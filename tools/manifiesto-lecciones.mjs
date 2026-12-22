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
