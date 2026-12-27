// El recorrido de navegador del CI, en partes (docs/ci.md): cómo se reparten las pruebas y el control de que entre todas
// las hicieron todas. La lista de pruebas la arma tools/probar-navegador.mjs, siempre en el mismo orden.
//
// Uso (el último trabajo del CI, «Tests y sitio»):
//   NEEDS='<toJSON(needs)>' node tools/partes.mjs trabajos       falla si un trabajo no terminó bien
//   node tools/partes.mjs completo <plan.json> <carpeta>         falla si las partes no cubren el plan justo una vez
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** Los trabajos de los que depende «Tests y sitio» en .github/workflows/ci.yml. */
export const TRABAJOS = ["ejemplo", "niveles", "armar", "combinaciones", "recorrido"];

/** Las pruebas de una parte (1 a de): una de cada «de», en orden. La misma lista da siempre el mismo reparto. */
export function repartir(pruebas, parte, de) {
  if (!Number.isInteger(parte) || !Number.isInteger(de) || parte < 1 || parte > de) throw new Error(`parte ${parte} de ${de}: no es válida`);
  return pruebas.filter((_, i) => i % de === parte - 1);
}

/** Identifica una lista de pruebas: si cambia una o su orden, cambia. */
export const huella = (pruebas) => createHash("sha256").update(JSON.stringify(pruebas)).digest("hex");

/** Los que se repiten en una lista. */
export const repetidas = (lista) => [...new Set(lista.filter((x, i) => lista.indexOf(x) !== i))];

/** Los problemas de los trabajos (el contexto needs de GitHub): el que falta, falló, se canceló o se salteó. */
export function problemasDeTrabajos(needs) {
  const nombres = [...new Set([...TRABAJOS, ...Object.keys(needs)])];
  return nombres.filter((n) => needs[n]?.result !== "success").map((n) => `el trabajo «${n}» no terminó bien: ${needs[n]?.result ?? "no está"}`);
}

/**
 * Los problemas de cobertura. plan: { pruebas }, lo que hay que probar; registros: lo que anotó cada parte,
 * { parte, de, huella, hechas, fallas }. Vacío si entre todas hicieron cada prueba del plan justo una vez, sin fallas.
 */
export function problemasDeCobertura(plan, registros) {
  const pruebas = plan?.pruebas ?? [];
  if (!pruebas.length) return ["el plan no tiene pruebas"];
  if (!registros.length) return ["no hay ninguna parte"];
  const problemas = [];
  const de = registros[0].de;
  if (!Number.isInteger(de) || registros.length !== de) problemas.push(`hay ${registros.length} partes y tendría que haber ${de}`);
  for (const r of registros) {
    if (r.de !== de) problemas.push(`la parte ${r.parte} es de ${r.de} y no de ${de}`);
    if (r.huella !== huella(pruebas)) problemas.push(`la parte ${r.parte} salió de otra lista de pruebas`);
    if (r.fallas.length) problemas.push(`la parte ${r.parte} tiene ${r.fallas.length} falla(s)`);
  }
  const partes = registros.map((r) => r.parte);
  for (let i = 1; i <= de; i++) if (!partes.includes(i)) problemas.push(`falta la parte ${i} de ${de}`);
  for (const p of repetidas(partes)) problemas.push(`la parte ${p} está más de una vez`);
  const hechas = registros.flatMap((r) => r.hechas);
  const enPlan = new Set(pruebas);
  const enPartes = new Set(hechas);
  for (const x of pruebas) if (!enPartes.has(x)) problemas.push(`no se hizo: ${x}`);
  for (const x of enPartes) if (!enPlan.has(x)) problemas.push(`no está en el plan: ${x}`);
  for (const x of repetidas(hechas)) problemas.push(`se hizo más de una vez: ${x}`);
  for (const x of repetidas(pruebas)) problemas.push(`está más de una vez en el plan: ${x}`);
  if (hechas.length !== pruebas.length) problemas.push(`se hicieron ${hechas.length} pruebas y el plan tiene ${pruebas.length}`);
  return problemas;
}

// realpathSync: por un enlace simbólico, sin él no correría nada y saldría bien.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [orden, archivo, carpeta] = process.argv.slice(2);
  const leer = (ruta) => JSON.parse(readFileSync(ruta, "utf8"));
  let problemas;
  let bien;
  if (orden === "trabajos") {
    problemas = problemasDeTrabajos(JSON.parse(process.env.NEEDS ?? "{}"));
    bien = `Terminaron bien: ${TRABAJOS.join(", ")}.`;
  } else if (orden === "completo" && archivo && carpeta) {
    const plan = leer(archivo);
    const registros = readdirSync(carpeta).filter((f) => f.endsWith(".json")).sort().map((f) => leer(join(carpeta, f)));
    for (const r of registros) console.log(`Parte ${r.parte} de ${r.de}: ${r.hechas.length} pruebas en ${r.segundos} s.`);
    problemas = problemasDeCobertura(plan, registros);
    bien = `Completo: las ${plan.pruebas.length} pruebas del recorrido, cada una una vez, en ${registros.length} partes (${plan.clases} clases).`;
  } else {
    console.error("Uso: node tools/partes.mjs trabajos | completo <plan.json> <carpeta>");
    process.exit(2);
  }
  for (const p of problemas) console.error(`error: ${p}`);
  if (problemas.length) process.exit(1);
  console.log(bien);
}
