// Un atajo con más de un grupo de elección y con más de un cierre en el recorrido rápido (docs/atajos.md): qué se ofrece en cada
// recorrido. El atajo de ejemplo tiene un grupo y un solo cierre rápido, así que se arman aparte copias con dos grupos: en una,
// el primero tiene un solo cierre rápido; en la otra, dos de tres. Al final, en Chromium, a dónde lleva «Siguiente» según lo hecho.
// No es un .test.mjs porque arma el sitio, y dos armados a la vez se pisan. Uso: node tools/probar-varios-cierres.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, createReadStream, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { chromium } from "playwright";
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
  // La otra copia: un primer grupo de tres, con dos rápidas.
  const DOS = "dos-rapidos";
  const dir2 = join(coleccion, "atajos", DOS);
  cpSync(dir, dir2, { recursive: true });
  writeFileSync(join(dir, "atajo.json"), JSON.stringify(plan));
  leccion("entrega/01").rapida = true;
  leccion("entrega/04").grupo_eleccion = "demo";
  delete leccion("entrega/04").optativa;
  writeFileSync(join(dir2, "atajo.json"), JSON.stringify({ ...plan, id: DOS }));
  // Y la misma con nombres de número: el orden es el del plan, no el de los nombres.
  const NUMEROS = "con-numeros";
  const dir3 = join(coleccion, "atajos", NUMEROS);
  cpSync(dir2, dir3, { recursive: true });
  writeFileSync(join(dir3, "atajo.json"), JSON.stringify({ ...plan, id: NUMEROS }).replaceAll('"grupo_eleccion":"demo"', '"grupo_eleccion":"2"').replaceAll('"grupo_eleccion":"cierre"', '"grupo_eleccion":"1"'));
  const lista = JSON.parse(readFileSync(join(coleccion, "atajos.json"), "utf8"));
  for (const id of [DOS, NUMEROS]) lista.atajos.push({ ...lista.atajos[0], id, carpeta: id });
  writeFileSync(join(coleccion, "atajos.json"), JSON.stringify(lista));
  for (const d of [dir, dir2, dir3]) assert.deepEqual(validarContenido(d).errores, []);

  const dist = join(tmp, "dist");
  const env = { ...process.env, CONTENT_DIR: "tools/ejemplo", BASES: "tools/ejemplo-base", CAPSULAS: "", ATAJOS: coleccion };
  for (const v of ["CAMINOS", "CARRERAS"]) delete env[v];
  execFileSync("npm", ["run", "build", "-w", "site", "--", "--outDir", dist], { cwd: raiz, env, stdio: ["ignore", "pipe", "pipe"] });
  for (const pre of ["", "/en"]) {
    const inicio = `${pre}/atajos/entregas-a-tiempo/`;
    const leer = (ruta) => readFileSync(join(dist, inicio, ruta, "index.html"), "utf8");
    /** Los elementos de un recorrido: los suyos y los que valen para los dos. */
    const de = (html, etiqueta, cual) => [...html.matchAll(new RegExp(`<${etiqueta}\\b([^>]*)>([^]*?)</${etiqueta}>`, "g"))].filter(([, atributos]) => !atributos.includes(cual === "rapido" ? "solo-completo" : "solo-rapido")).map(([, atributos, dentro]) => ({ href: /href="([^"]*)"/.exec(atributos)?.[1], clase: /class="([^"]*)"/.exec(atributos)?.[1] ?? "", texto: dentro.split(/<[^>]*>/).join("").replace(/\s+/g, " ").trim() }));
    const fin = (html, cual) => de(html.split('id="cap-fin"')[1], "a", cual).filter((a) => /\bseguir\b/.test(a.clase)).map((a) => a.href);
    // Al terminar la última etapa: en el rápido, al único cierre del primer grupo; en el completo, a elegir.
    assert.deepEqual(fin(leer("entrega"), "rapido"), [`${inicio}pedido/03/`]);
    assert.deepEqual(fin(leer("entrega"), "completo"), [`${inicio}#eleccion-demo`]);
    // En la página de un cierre se ofrecen otros solo si ese recorrido los tiene.
    const otros = (ruta, cual) => de(leer(ruta).split('id="cap-fin"')[1], "a", cual).filter((a) => a.href?.includes("#eleccion-")).map((a) => a.href);
    assert.deepEqual(otros("pedido/03", "rapido"), []);
    assert.deepEqual(otros("pedido/03", "completo"), [`${inicio}#eleccion-demo`]);
    for (const cual of ["rapido", "completo"]) assert.deepEqual(otros("informe/01", cual), [`${inicio}#eleccion-cierre`]);
    // Con dos rápidos en el primer grupo, también en el rápido se elige; y «Ver los otros cierres» cuenta los de cada recorrido.
    const inicio2 = `${pre}/atajos/${DOS}/`;
    const leer2 = (ruta) => readFileSync(join(dist, inicio2, ruta, "index.html"), "utf8");
    for (const cual of ["rapido", "completo"]) assert.deepEqual(fin(leer2("entrega"), cual), [`${inicio2}#eleccion-demo`]);
    const boton = leer2("").split('data-otras="demo"')[1].split("</a>")[0];
    assert.deepEqual(["rapido", "completo"].map((cual) => de(boton, "span", cual).map((x) => x.texto)), pre ? [["See the other final project"], ["See the other final projects"]] : [["Ver el otro cierre"], ["Ver los otros cierres"]]);
    if (pre) continue;
    // Y ahí se dice entre cuáles alcanza con uno.
    const nota = (ruta, cual) => de(leer(ruta).split('id="cap-inicio"')[1].split("</header>")[0], "p", cual).map((p) => /alcanza con completar este o «([^»]+)»/.exec(p.texto)?.[1]).filter(Boolean);
    assert.deepEqual(nota("informe/01", "rapido"), [leccion("entrega/05").titulo]);
    assert.deepEqual(nota("pedido/03", "rapido"), []);
    assert.deepEqual(nota("pedido/03", "completo"), [leccion("entrega/01").titulo]);
  }
  await siguienteSegunLoHecho(dist, "entregas-a-tiempo", [
    ["rapido", [], "pedido/03/"],
    ["rapido", ["pedido/03"], "#eleccion-cierre"],
    ["rapido", ["pedido/03", "informe/01"], ""],
    ["rapido", ["informe/01"], "pedido/03/"],
    ["completo", [], "#eleccion-demo"],
    ["completo", ["entrega/01"], "#eleccion-cierre"],
    ["completo", ["entrega/01", "entrega/05"], ""],
  ]);
  await siguienteSegunLoHecho(dist, DOS, [
    ["rapido", [], "#eleccion-demo"],
    ["rapido", ["entrega/01"], "#eleccion-cierre"],
    ["rapido", ["entrega/04"], "#eleccion-demo"],
    ["rapido", ["entrega/01", "entrega/05"], ""],
    ["completo", ["entrega/04"], "#eleccion-cierre"],
  ]);
  await siguienteSegunLoHecho(dist, NUMEROS, [["rapido", [], "#eleccion-2"], ["rapido", ["entrega/01"], "#eleccion-1"]]);
  console.log("ok varios cierres en el rápido (es, en)");
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

/** «Siguiente», al terminar la última etapa, va al primer grupo sin un cierre hecho: nunca a uno que ya está. */
async function siguienteSegunLoHecho(dist, id, casos) {
  const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json" };
  const srv = createServer((req, res) => {
    let ruta = join(dist, decodeURIComponent(new URL(req.url, "http://x").pathname));
    if (existsSync(ruta) && statSync(ruta).isDirectory()) ruta = join(ruta, "index.html");
    if (!ruta.startsWith(dist) || !existsSync(ruta)) return res.writeHead(404).end();
    res.writeHead(200, { "content-type": TIPOS[extname(ruta)] ?? "application/octet-stream" });
    createReadStream(ruta).pipe(res);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const navegador = await chromium.launch();
  try {
    for (const [cual, hechas, destino] of casos) {
      const contexto = await navegador.newContext();
      await contexto.addInitScript(([id, cual, hechas]) => {
        localStorage.setItem(`gufa-recorrido-${id}`, cual);
        for (const x of hechas) localStorage.setItem(`gufa:${id}:${x}`, JSON.stringify({ completos: ["leida"], fechas: { leida: new Date().toISOString() } }));
      }, [id, cual, hechas]);
      const page = await contexto.newPage();
      await page.goto(`${base}/atajos/${id}/entrega/`);
      const enlace = page.locator("#cap-fin a.seguir:visible");
      const caso = `${id}, ${cual}, con ${hechas.join(" y ") || "ninguno"}`;
      await page.waitForFunction(([href]) => [...document.querySelectorAll("#cap-fin a.seguir")].find((a) => a.checkVisibility())?.href === href, [`${base}/atajos/${id}/${destino}`], { timeout: 10_000 }).catch(async () => assert.fail(`${caso}: lleva a ${await enlace.evaluate((a) => a.href)} y no a ${destino || "el plan"}`));
      assert.equal(await enlace.count(), 1, caso);
      assert.equal(await enlace.locator(".seguir-k").isVisible(), destino !== "", `${caso}: «Siguiente», salvo al volver al plan`);
      // Y «Volver al recorrido», en la última lección que el rápido saltea.
      const vuelta = page.locator("#c-04 a[data-cierres]:not(.seguir)");
      // El recorrido rápido de entregas-a-tiempo la saltea siempre; en las copias puede no haber.
      if (cual === "rapido" && id === "entregas-a-tiempo") assert.equal(await vuelta.count(), 1, `${caso}: falta «Volver al recorrido»`);
      if (cual === "rapido" && (await vuelta.count())) assert.equal(await vuelta.evaluate((a) => a.href), `${base}/atajos/${id}/${destino}`, `${caso}: volver al recorrido`);
      await contexto.close();
    }
  } finally {
    await navegador.close();
    srv.close();
  }
}
