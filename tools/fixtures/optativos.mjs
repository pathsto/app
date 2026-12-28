// Un camino ficticio con un tramo recomendado y uno optativo (con_niveles, docs/formato.md), y lo que se prueba con él en el navegador:
// con los niveles prendidos, al apagarlos y al prenderlos otra vez. Lo usa tools/probar-activacion.mjs.
import assert from "node:assert/strict";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { extraer, huellaJson } from "../idiomas.mjs";

const tools = join(import.meta.dirname, "..");
const leerJson = (ruta) => JSON.parse(readFileSync(ruta, "utf8"));
const E = "esencial", P = "profundizar", ID = "opciones", TODOS = ["inicio", "sugerido", "aparte", "suelto", "libre", "junto", "medio", "solo", "despues"];
const CLASES = { inicio: [E], sugerido: [E, P], aparte: [P, P], suelto: [P], libre: [P], junto: [E], medio: [E], solo: [E], despues: [E], cierre: [E] };
/** «medio», que se exige, pide a «aparte», que es optativo. Ese pide a «inicio» y a «sugerido» o, con los niveles, a «suelto», que también es
 *  optativo y pide a «inicio»: ninguno puede frenar por ahí. «solo» pide nada más que a «libre», que es optativo y no pide nada; que se
 *  pueden cursar juntos lo dice solo «libre». */
const PLAN = [
  ["inicio", 1, []],
  ["sugerido", 1, [], { con_niveles: "recomendado" }],
  ["aparte", 2, ["inicio", "sugerido"], { requiere_con_niveles: ["suelto"], junto_con: "junto", con_niveles: "optativo" }],
  ["suelto", 2, ["inicio"], { con_niveles: "optativo" }],
  ["libre", 2, [], { junto_con: "solo", con_niveles: "optativo" }],
  ["junto", 2, ["inicio"], { junto_con: "aparte" }],
  ["medio", 3, ["aparte"]],
  ["solo", 3, ["libre"]],
  ["despues", 4, ["medio", "sugerido"], { requiere_con_niveles: ["medio"] }],
  ["cierre", 5, TODOS, { requiere_con_niveles: ["inicio", "junto", "medio", "solo", "despues"] }],
];
const titulo = (id) => `Tramo ${id} (ficticio)`;

/** Escribe el camino en dir. declara: si el plan dice con_niveles. */
export function caminoConOptativos(dir, declara = true) {
  mkdirSync(dir, { recursive: true });
  for (const [id, niveles] of Object.entries(CLASES)) {
    const tramo = join(dir, "tramos", id), clases = niveles.map((nivel, i) => {
      const carpeta = `0${i + 1}-leer`, ruta = join(tramo, "clases", carpeta, "clase.json"), nombre = `Clase ${i + 1} de ${id} (ficticia)`;
      cpSync(join(tools, "ejemplo-base/materias/leer/clases/01-leer-un-aviso"), join(tramo, "clases", carpeta), { recursive: true });
      writeFileSync(ruta, JSON.stringify({ ...leerJson(ruta), id: `${id}/0${i + 1}`, titulo: nombre }));
      return { numero: i + 1, titulo: nombre, carpeta, nivel };
    });
    cpSync(join(tools, "ejemplo-base/materias/leer/recursos.json"), join(tramo, "recursos.json"));
    const datos = { id, titulo: titulo(id), version: "0.1.0", objetivo: "Probar los niveles.", niveles: "marcados", clases };
    writeFileSync(join(tramo, "tramo.json"), JSON.stringify(datos));
    writeFileSync(join(tramo, "tramo.en.json"), JSON.stringify({ original: huellaJson("materia", datos), ...extraer("materia", datos) }));
  }
  const tramos = PLAN.map(([id, paso, requiere, { con_niveles, ...mas } = {}]) => ({ id, titulo: titulo(id), paso, requiere, ...mas, ...(declara && con_niveles ? { con_niveles } : {}) }));
  writeFileSync(join(dir, "camino.json"), JSON.stringify({ ...leerJson(join(tools, "ejemplo/camino.json")), id: ID, titulo: "Camino opciones (ficticio)", repo: "ejemplo/opciones-ficticio", tramos }));
  rmSync(join(dir, "camino.en.json"), { force: true });
  return dir;
}

/** version(page, "opciones-con" | "opciones-sin"): el mismo camino con los niveles prendidos o apagados. */
export async function probarOptativos({ abrir, ir, version, en, caso }) {
  const page = await abrir(), PASOS = leerJson(join(tools, "ejemplo-base/materias/leer/clases/01-leer-un-aviso/clase.json")).pasos.map((p) => p.id);
  const hacer = (...clases) => page.evaluate(([clases, pasos]) => { for (const c of clases) localStorage.setItem(`gufa:opciones:${c}`, JSON.stringify({ completos: pasos, fechas: Object.fromEntries(pasos.map((p) => [p, "2026-12-20T15:00:00.000Z"])), entregas: {}, autoev: {} })); }, [clases, PASOS]);
  /** El estado de cada tramo en Mi avance. */
  const estados = async () => {
    await ir(page, "mi-avance/");
    await page.waitForFunction(() => !document.querySelector(".gufa-cuadro.cargando"));
    return Object.fromEntries(await page.locator("#carrera-opciones .gufa-cuadro[data-id]").evaluateAll((as) => as.map((a) => [a.dataset.id, ["aprobada", "en-curso", "disponible", "bloqueada"].find((e) => a.classList.contains(e))])));
  };
  /** Lo que dice Mi avance de esos tramos, después de estados(). */
  const dicen = async (...ids) => Promise.all(ids.map(async (id) => (await page.locator(`#carrera-opciones .gufa-avance-lista li[data-id="${id}"] [data-estado]`).first().textContent()).replace(/\s+/g, " ").trim()));
  const mapa = async () => {
    await ir(page, `${ID}/correlatividades/`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${caso}: el mapa se desborda`);
    return page.evaluate((textos) => {
      const limpio = (x) => x?.textContent.replace(/\s+/g, " ").trim(), uno = (id) => document.querySelector(`#materia-${id}`), enlaces = (id) => [...uno(id).querySelectorAll(".rel")].map((x) => [...x.querySelectorAll("a")].map((a) => a.getAttribute("href").match(/tramos\/([^/]+)\/$/)?.[1]));
      return {
        final: [...document.querySelectorAll(".gufa-grafo .final")].map((x) => [x.dataset.id, limpio(x.querySelector(".estado")), x.getAttribute("aria-label")]),
        etiquetas: Object.fromEntries([...document.querySelectorAll(".gufa-grafo .nodo")].flatMap((n) => { const x = n.querySelector(".con-niveles"); return x ? [[n.dataset.id, [limpio(x), limpio(uno(n.dataset.id).querySelector(".gufa-etiqueta:not(.estado-avance)")), n.getAttribute("aria-label")]]] : []; })),
        rel: Object.fromEntries([...document.querySelectorAll(".gufa-correl-materia")].map((x) => [x.dataset.id, [...x.querySelectorAll(".rel")].map(limpio)])),
        enlaces: enlaces("cierre"),
        enlacesDe: Object.fromEntries(["medio", "solo"].map((id) => [id, enlaces(id)])),
        juntas: document.querySelectorAll(".gufa-grafo path.junta").length,
        // Las flechas de cada tramo en el mapa, las de lo que necesita y las de lo que ayuda, y lo mismo según la lista.
        flechas: ["", ".ayuda"].map((x) => Object.fromEntries([...document.querySelectorAll(".gufa-correl-materia")].map(({ dataset: { id } }) => [id, [...document.querySelectorAll(`.gufa-grafo path.flecha${x || ":not(.ayuda)"}[data-a="${id}"]`)].map((f) => f.dataset.de).sort()]))),
        segunLista: textos.map((texto) => Object.fromEntries([...document.querySelectorAll(".gufa-correl-materia")].map((x) => [x.dataset.id, [...x.querySelectorAll(".rel")].filter((r) => limpio(r).startsWith(texto)).flatMap((r) => [...r.querySelectorAll("a")].map((a) => a.getAttribute("href").match(/tramos\/([^/]+)\/$/)?.[1])).sort()]))),
        leyenda: [...document.querySelectorAll(".gufa-leyenda li")].map(limpio),
        // Al señalar «medio»: lo que necesita, lo que habilita y lo que ayuda.
        senalado: (() => { const grafo = document.querySelector(".gufa-grafo"), n = grafo.querySelector('[data-id="medio"]'); n.dispatchEvent(new Event("mouseenter")); const x = ["previa", "siguiente", "sugerida"].map((c) => [...grafo.querySelectorAll(`.nodo.${c}`)].map((y) => y.dataset.id)); grafo.dispatchEvent(new Event("mouseleave")); return x; })(),
      };
    }, [X.necesita, X.ayuda]);
  };
  const T = (id) => titulo(id), lista = (...ids) => ids.map(T).join(", ");
  const X = en
    ? { necesita: "Needs:", ayuda: "It helps to have done:", habilita: "Unlocks:", todas: "all previous stages.", corto: "Requires all previous stages", con: "Requires 5 stages", menos: `Requires all stages except ${lista("sugerido", "aparte", "suelto")}, and ${T("libre")}. The required ones are named in the Stage by stage list.`, si: "If you like, take at the same time:", junto: "Taken together with:", optativo: "optional", recomendado: "recommended", paso: "Step", ninguna: "none, you can start right away.", noHacen: "Not required:", saltea: "You can skip it: no other stage requires it.", conviene: "Worth taking, but you can skip it: no other stage requires it." }
    : { necesita: "Necesita:", ayuda: "Ayuda haber hecho:", habilita: "Habilita:", todas: "todos los tramos anteriores.", corto: "Requiere todos los tramos anteriores", con: "Requiere 5 tramos", menos: `Requiere todos los tramos menos ${lista("sugerido", "aparte", "suelto")}, y ${T("libre")}. Los que hacen falta están nombrados en la lista Tramo por tramo.`, si: "Si querés, sumá al mismo tiempo:", junto: "Se cursa junto con:", optativo: "optativo", recomendado: "recomendado", paso: "Paso", ninguna: "ninguno, se puede empezar ya.", noHacen: "No hacen falta:", saltea: "Podés saltearlo: ningún otro tramo lo exige.", conviene: "Conviene hacerlo, pero podés saltearlo: ningún otro tramo lo exige." };

  await version(page, "opciones-con");
  const con = await mapa(), exigidos = ["inicio", "junto", "medio", "solo", "despues"], opt = (id) => `${T(id)} (${X.optativo})`;
  assert.deepEqual(con.final, [["cierre", X.con, `${T("cierre")}. ${X.menos}`]], `${caso}: el final no dice «todos»`);
  assert.deepEqual(con.rel.cierre, [`${X.noHacen} ${T("sugerido")} (${X.recomendado}), ${["aparte", "suelto", "libre"].map(opt).join(", ")}.`, `${X.necesita} ${lista(...exigidos)}`], `${caso}: la lista dice primero lo que no hace falta`);
  assert.deepEqual(con.enlaces, [["sugerido", "aparte", "suelto", "libre"], exigidos], `${caso}: con enlaces`);
  assert.deepEqual(Object.fromEntries(Object.entries(con.etiquetas).map(([id, [a, b]]) => [id, [a, b]])), { sugerido: [X.recomendado, X.recomendado], aparte: [X.optativo, X.optativo], suelto: [X.optativo, X.optativo], libre: [X.optativo, X.optativo] }, `${caso}: las etiquetas`);
  assert.ok(con.etiquetas.aparte[2].startsWith(`${T("aparte")} (${X.optativo}). ${X.paso} 2.`), con.etiquetas.aparte[2]);
  assert.deepEqual(con.rel.sugerido, [`${X.necesita} ${X.ninguna}`, X.conviene], `${caso}: no habilita nada`);
  assert.deepEqual(con.rel.suelto, [`${X.necesita} ${T("inicio")}`, X.saltea], `${caso}: tampoco uno que pide a otro`);
  assert.deepEqual(con.rel.junto, [`${X.necesita} ${T("inicio")}`, `${X.habilita} ${T("cierre")}`, `${X.si} ${T("aparte")} (${X.optativo})`]);
  // «medio» pide a «aparte», y «solo», a «libre»: no los esperan. Necesitan lo que piden esos dos, y el optativo va aparte.
  assert.deepEqual([con.rel.aparte, con.rel.libre], [[`${X.necesita} ${T("inicio")}`, `${X.ayuda} ${opt("suelto")}`, X.saltea], [`${X.necesita} ${X.ninguna}`, X.saltea]], `${caso}: el optativo que pide otro, igual que los demás`);
  assert.deepEqual(con.rel.medio, [`${X.necesita} ${T("inicio")}`, `${X.ayuda} ${opt("aparte")}`, `${X.habilita} ${T("despues")}`], `${caso}: lo que pide el optativo, en su lugar`);
  assert.deepEqual(con.rel.solo, [`${X.necesita} ${X.ninguna}`, `${X.ayuda} ${opt("libre")}`, `${X.habilita} ${T("cierre")}`, `${X.si} ${opt("libre")}`], `${caso}: el optativo no pide nada`);
  assert.deepEqual([con.enlacesDe.medio, con.enlacesDe.solo], [[["inicio"], ["aparte"], ["despues"]], [[], ["libre"], ["cierre"], ["libre"]]], `${caso}: con enlaces`);
  assert.equal(con.rel.inicio[1], `${X.habilita} ${lista("aparte", "suelto", "junto", "medio")}`, `${caso}: y lo habilita el que se necesita`);
  assert.equal(con.juntas, 0);
  // El mapa dice lo mismo que la lista. El final va sin flechas, en los dos casos.
  const sinFinal = (xs) => xs.map(({ cierre: _, ...x }) => x);
  assert.deepEqual(sinFinal(con.flechas), sinFinal(con.segunLista), `${caso}: las flechas y la lista`);
  assert.deepEqual([con.flechas[0].medio, con.flechas[1].medio, con.flechas[0].cierre, con.senalado], [["inicio"], ["aparte"], [], [["inicio"], ["despues"], ["aparte"]]], `${caso}: «medio» en el mapa`);
  assert.ok(con.leyenda.includes(X.ayuda.slice(0, -1)), `${caso}: la referencia de esa flecha`);

  const D = "disponible", B = "bloqueada", A = "aprobada";
  assert.deepEqual(await estados(), { inicio: D, sugerido: D, aparte: B, suelto: B, libre: D, junto: B, medio: B, solo: D, despues: B, cierre: B }, `${caso}: al empezar`);
  // Con lo que se exige alcanza, también donde el optativo está en el medio.
  await hacer("inicio/01");
  assert.deepEqual(await estados(), { inicio: A, sugerido: D, aparte: D, suelto: D, libre: D, junto: D, medio: D, solo: D, despues: B, cierre: B }, `${caso}: «medio» no espera al optativo ni al recomendado`);
  const AYUDA = en ? "You can take it: you're not missing any stage it needs. It also helps to have done another one, but you can skip it." : "Podés cursarlo: no te falta ningún tramo de los que necesita. Ayuda haber hecho alguno más, pero podés saltearlo.";
  const YA = en ? "You can take it: you already passed its prerequisites." : "Podés cursarlo: ya aprobaste sus correlativas.";
  assert.deepEqual(await dicen("medio", "solo", "junto"), [AYUDA, AYUDA, YA], `${caso}: qué dice de los que piden a uno optativo sin aprobar`);
  await hacer("junto/01", "medio/01", "solo/01", "despues/01");
  assert.deepEqual(await estados(), { inicio: A, sugerido: D, aparte: D, suelto: D, libre: D, junto: A, medio: A, solo: A, despues: A, cierre: D }, `${caso}: el final, sin los que no se exigen`);

  // Apagado, todo como siempre: el final pide a todos y el campo no se ve.
  await version(page, "opciones-sin");
  const sin = await mapa();
  assert.deepEqual([sin.final, sin.rel.cierre, sin.etiquetas, sin.juntas], [[["cierre", X.corto, `${T("cierre")}. ${X.corto}.`]], [`${X.necesita} ${X.todas}`], {}, 2], `${caso}: apagado`);
  assert.deepEqual(sinFinal(sin.flechas), sinFinal(sin.segunLista), `${caso}: apagado, las flechas y la lista`);
  assert.deepEqual([sin.flechas[0].medio, sin.senalado, sin.leyenda.includes(X.ayuda.slice(0, -1))], [["aparte"], [["aparte"], ["despues"], []], false], `${caso}: apagado, «medio» en el mapa`);
  assert.equal(sin.rel.junto[2], `${X.junto} ${T("aparte")}`);
  assert.deepEqual([sin.rel.suelto, sin.rel.aparte.slice(0, 2)], [[`${X.necesita} ${T("inicio")}`, `${X.habilita} ${T("cierre")}`], [`${X.necesita} ${lista("inicio", "sugerido")}`, `${X.habilita} ${T("medio")}`]], `${caso}: apagado, sin las frases`);
  assert.deepEqual([sin.rel.medio, sin.rel.solo], [[`${X.necesita} ${T("aparte")}`, `${X.habilita} ${T("despues")}`], [`${X.necesita} ${T("libre")}`, `${X.habilita} ${T("cierre")}`]], `${caso}: apagado, los dos se piden`);
  assert.deepEqual(await estados(), { inicio: A, sugerido: D, aparte: B, suelto: D, libre: D, junto: A, medio: A, solo: A, despues: A, cierre: B }, `${caso}: apagado, el final vuelve a esperarlos`);
  assert.ok(!(await dicen(...TODOS, "cierre")).includes(AYUDA), `${caso}: apagado, no dice que se puede saltear`);

  // El aprobado propio de los dos: el recomendado, con su clase esencial; el optativo, recién con todas. Quedan al apagar y al prender.
  await version(page, "opciones-con");
  await hacer("sugerido/01", "aparte/01");
  assert.deepEqual(Object.entries(await estados()).filter(([id]) => ["sugerido", "aparte"].includes(id)), [["sugerido", A], ["aparte", "en-curso"]], `${caso}: el optativo, a medias`);
  await hacer("aparte/02", "suelto/01", "libre/01");
  const aprobado = Object.fromEntries([...TODOS.map((id) => [id, A]), ["cierre", D]]);
  for (const cual of ["opciones-con", "opciones-sin", "opciones-con"]) {
    await version(page, cual);
    assert.deepEqual(await estados(), aprobado, `${caso}: cada uno conserva su aprobado, ${cual}`);
  }
  await page.context().close();
}
