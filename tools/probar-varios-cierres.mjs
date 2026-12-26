// Un atajo con más de un grupo de elección y con más de un cierre en el recorrido rápido (docs/atajos.md): qué se ofrece en cada
// recorrido. El atajo de ejemplo tiene un grupo y un solo cierre rápido, así que se arma aparte una copia con dos de cada uno.
// No es un .test.mjs porque arma el sitio, y dos armados a la vez se pisan. Uso: node tools/probar-varios-cierres.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { raiz } from "./carrera.mjs";
import { validarContenido } from "./validar.mjs";

const tmp = mkdtempSync(join(raiz, "site", "dist-prueba-"));
try {
  const coleccion = join(tmp, "coleccion");
  cpSync(join(raiz, "tools/fixtures/atajo-lecciones"), coleccion, { recursive: true });
  const dir = join(coleccion, "atajos/entregas-a-tiempo");
  const plan = JSON.parse(readFileSync(join(dir, "atajo.json"), "utf8"));
  const leccion = (id) => { const [e, n] = id.split("/"); return plan.etapas.find((x) => x.id === e).lecciones.find((l) => l.numero === Number(n)); };
  // Primer grupo: dos, y una sola rápida. Segundo grupo: dos, las dos rápidas.
  Object.assign(leccion("pedido/03"), { grupo_eleccion: "demo", rapida: true });
  delete leccion("pedido/03").optativa;
  delete leccion("entrega/01").rapida;
  leccion("entrega/01").grupo_eleccion = "demo";
  leccion("entrega/05").rapida = true;
  writeFileSync(join(dir, "atajo.json"), JSON.stringify(plan));
  assert.deepEqual(validarContenido(dir).errores, []);

  const dist = join(tmp, "dist");
  const env = { ...process.env, CONTENT_DIR: "tools/ejemplo", BASES: "tools/ejemplo-base", CAPSULAS: "", ATAJOS: coleccion };
  for (const v of ["CAMINOS", "CARRERAS"]) delete env[v];
  execFileSync("npm", ["run", "build", "-w", "site", "--", "--outDir", dist], { cwd: raiz, env, stdio: ["ignore", "pipe", "pipe"] });
  for (const pre of ["", "/en"]) {
    const inicio = `${pre}/atajos/entregas-a-tiempo/`;
    const leer = (ruta) => readFileSync(join(dist, inicio, ruta, "index.html"), "utf8");
    /** Los elementos de un recorrido: los suyos y los que valen para los dos. */
    const de = (html, etiqueta, cual) => [...html.matchAll(new RegExp(`<${etiqueta}\\b([^>]*)>([^]*?)</${etiqueta}>`, "g"))].filter(([, atributos]) => !atributos.includes(cual === "rapido" ? "solo-completo" : "solo-rapido")).map(([, atributos, dentro]) => ({ href: /href="([^"]*)"/.exec(atributos)?.[1], clase: /class="([^"]*)"/.exec(atributos)?.[1] ?? "", texto: dentro.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim() }));
    const fin = (html, cual) => de(html.split('id="cap-fin"')[1], "a", cual).filter((a) => /\bseguir\b/.test(a.clase)).map((a) => a.href);
    // Al terminar la última etapa: en el rápido, al único cierre del primer grupo; en el completo, a elegir.
    assert.deepEqual(fin(leer("entrega"), "rapido"), [`${inicio}pedido/03/`]);
    assert.deepEqual(fin(leer("entrega"), "completo"), [`${inicio}#eleccion-demo`]);
    // En la página de un cierre se ofrecen otros solo si ese recorrido los tiene.
    const otros = (ruta, cual) => de(leer(ruta).split('id="cap-fin"')[1], "a", cual).filter((a) => a.href?.includes("#eleccion-")).map((a) => a.href);
    assert.deepEqual(otros("pedido/03", "rapido"), []);
    assert.deepEqual(otros("pedido/03", "completo"), [`${inicio}#eleccion-demo`]);
    for (const cual of ["rapido", "completo"]) assert.deepEqual(otros("informe/01", cual), [`${inicio}#eleccion-cierre`]);
    if (pre) continue;
    // Y ahí se dice entre cuáles alcanza con uno.
    const nota = (ruta, cual) => de(leer(ruta).split('id="cap-inicio"')[1].split("</header>")[0], "p", cual).map((p) => /alcanza con completar este o «([^»]+)»/.exec(p.texto)?.[1]).filter(Boolean);
    assert.deepEqual(nota("informe/01", "rapido"), [leccion("entrega/05").titulo]);
    assert.deepEqual(nota("pedido/03", "rapido"), []);
    assert.deepEqual(nota("pedido/03", "completo"), [leccion("entrega/01").titulo]);
  }
  console.log("ok varios cierres en el rápido (es, en)");
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
