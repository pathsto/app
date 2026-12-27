// Prueba en navegador de las lecciones optativas y a elección de un atajo (docs/atajos.md): qué ofrece el plan según lo hecho.
// Uso: node tools/probar-eleccion.mjs <carpeta del sitio armado> <carpeta del atajo>
import assert from "node:assert/strict";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { partesDelPlan } from "../site/src/lib/plan-atajo.ts";

const [DIST, ATAJO] = process.argv.slice(2).map((p) => resolve(p));
const plan = JSON.parse(readFileSync(join(ATAJO, "atajo.json"), "utf8"));
const partes = partesDelPlan(plan);
const lecciones = new Map(plan.etapas.flatMap((e) => e.lecciones.map((l) => [`${e.id}/${String(l.numero).padStart(2, "0")}`, l])));
const ids = (filtro) => partes.filter(filtro).map((p) => p.id);
const obligatorias = ids((p) => !p.optativa && !p.grupo);
const optativas = ids((p) => p.optativa);
const cierres = ids((p) => p.grupo);
const larga = optativas.find((id) => lecciones.get(id).preguntas?.length > 1);
// Cada cierre tiene su propia página; las demás lecciones, su ancla en la de la etapa.
const ancla = (id) => (cierres.includes(id) ? `${id}/` : id.replace("/", "/#c-"));
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".json": "application/json" };

const srv = createServer((req, res) => {
  let ruta = join(DIST, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (ruta.startsWith(DIST) && existsSync(ruta) && statSync(ruta).isDirectory()) ruta = join(ruta, "index.html");
  if (!ruta.startsWith(DIST) || !existsSync(ruta)) return res.writeHead(404).end();
  res.writeHead(200, { "content-type": TIPOS[extname(ruta)] ?? "application/octet-stream" });
  createReadStream(ruta).pipe(res);
});
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${srv.address().port}`;
const navegador = await chromium.launch();
try {
  await Promise.all(["", "/en"].flatMap((idioma) => [1280, 320].map((width) => probar(idioma, width))));
} finally {
  await navegador.close();
  srv.close();
}

async function probar(idioma, width) {
  const inicio = `${idioma}/atajos/${plan.id}/`;
  const contexto = await navegador.newContext({ viewport: { width, height: 800 }, colorScheme: width === 320 ? "dark" : "light" });
  await contexto.route("**/*", (r) => (new URL(r.request().url()).origin === base ? r.continue() : r.abort()));
  const page = await contexto.newPage();
  page.setDefaultTimeout(6000);
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  const seguir = page.locator("[data-seguir]");
  const volver = page.locator("[data-volver]");
  const otras = page.locator("[data-otras]");
  const visibles = (s) => page.locator(`${s}:visible`).count();
  const tiempo = [];
  /** Lo que vale siempre en el plan. */
  const revisar = async (leidas) => {
    assert.equal(await visibles(".fila .num.ok"), leidas.length);
    tiempo.push(await page.locator(".atajo-resumen").innerText());
    // Lo que se salteó no se muestra como deuda: cada etapa cuenta sus obligatorias y lo leído.
    for (const s of await page.locator("[data-unidad-leidas]").all()) {
      const id = await s.getAttribute("data-unidad-leidas");
      const deLaEtapa = partes.filter((p) => p.id.startsWith(`${id}/`));
      const total = deLaEtapa.filter((p) => obligatorias.includes(p.id) || leidas.includes(p.id)).length;
      assert.deepEqual((await s.innerText()).match(/\d+/g) ?? [], total ? [String(deLaEtapa.filter((p) => leidas.includes(p.id)).length), String(total)] : [], id);
    }
    const interfaz = await page.locator(".atajo-resumen, .acciones, .atajo-terminado, [data-unidad-leidas], .atajo-tipo").allInnerTexts();
    assert.doesNotMatch(interfaz.join("\n"), /pendiente|pending|cápsula|capsule|recomend/i);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "desborde");
    for (const a of await page.locator("[data-curso-acciones] a:visible, .atajo-terminado a:visible").all()) assert.ok((await a.boundingBox()).height >= 43.5);
    // Los cierres, juntos después de las etapas, se ven y se pueden abrir siempre.
    assert.deepEqual(await page.locator("[data-eleccion] .fila-titulo:visible").evaluateAll((as) => as.map((a) => a.pathname + a.hash)), cierres.map((id) => inicio + ancla(id)));
    assert.equal(await page.locator("[data-eleccion] ~ .atajo-unidad:not([data-eleccion])").count(), 0);
  };
  /** Abre el plan con esas partes leídas hace dos días, salvo que se diga otra cosa, y otras empezadas. */
  const con = async (leidas, { lugar, empezadas = lugar ? [lugar] : [], dias = 2 } = {}) => {
    await page.goto(base + inicio);
    await page.evaluate(([curso, leidas, empezadas, lugar, cuando]) => {
      localStorage.clear();
      const guardar = (id, estado) => localStorage.setItem(`gufa:${curso}:${id}`, JSON.stringify(estado));
      for (const id of leidas) guardar(id, { completos: ["leida"], fechas: { leida: cuando } });
      for (const id of empezadas) guardar(id, { autoev: { x: { respuesta: "x", correcta: true } } });
      if (lugar) localStorage.setItem(`gufa-lugar-${curso}`, JSON.stringify({ id: lugar, seccion: "lectura" }));
    }, [plan.id, leidas, empezadas.filter((id) => !leidas.includes(id)), lugar, new Date(Date.now() - dias * 86_400_000).toISOString()]);
    await page.reload();
    await revisar(leidas);
  };
  const termino = async (si) => assert.equal(await visibles("[data-terminado]"), si ? 1 : 0, si ? "tendría que decir que terminó" : "todavía no terminó");
  const sigueEn = async (id) => {
    assert.ok((await seguir.getAttribute("href")).includes(ancla(id)), `seguir en ${id}: ${await seguir.getAttribute("href")}`);
    const titulo = await page.locator(`.fila[data-id="${id}"] .fila-titulo`).innerText();
    if (await visibles(".fila[aria-current=step]")) assert.match(await seguir.innerText(), new RegExp(`: ${titulo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} →$`));
  };
  const eligeCierre = async () => assert.match(await seguir.getAttribute("href"), /^#eleccion-/);

  await con([]);
  await sigueEn(obligatorias[0]);
  await termino(false);
  // Cada una dice qué es y muestra su ficha, si tiene; sin ficha no queda un hueco.
  for (const [id, { ficha }] of lecciones) {
    const fila = page.locator(`.fila[data-id="${id}"]`);
    assert.equal(await fila.locator(".atajo-tipo").count(), 1, id);
    assert.equal(await fila.locator(".atajo-ficha dd").count(), Object.keys(ficha ?? {}).length, `ficha de ${id}`);
    if (!ficha) assert.equal(await fila.locator(".atajo-ficha").count(), 0);
  }

  // Desde INICIO, #etapas lleva al título de la lista, a la vista y con el foco, en los dos idiomas.
  const enTitulo = async (id) => {
    await page.waitForFunction((id) => document.activeElement.id === id && document.activeElement.matches("h2, h3"), id);
    assert.ok(await page.evaluate(() => {
      const { x, y, width, height } = document.activeElement.getBoundingClientRect();
      return y >= 0 && y < innerHeight / 2 && document.activeElement.contains(document.elementFromPoint(x + width / 2, y + height / 2));
    }), `${id} queda a la vista`);
  };
  const aEtapas = page.locator(".lectura a[href='#etapas']");
  await (await aEtapas.count() ? aEtapas.press("Enter") : page.goto(`${base}${inicio}#etapas`));
  await enTitulo("etapas");

  // «Seguir» recorre las obligatorias y saltea las optativas y los cierres, también en el final de cada lección y de cada etapa.
  for (let i = 1; i < obligatorias.length; i++) {
    await con(obligatorias.slice(0, i));
    await sigueEn(obligatorias[i]);
  }
  await page.goto(base + inicio + ancla(obligatorias[0]));
  for (const [i, id] of obligatorias.entries()) {
    const siguiente = obligatorias[i + 1];
    const [etapa, nn] = id.split("/");
    const enlace = page.locator(`#c-${nn} .cap-siguiente:not(.solo-rapido)`);
    const [deEtapa, deParte] = siguiente?.split("/") ?? [];
    assert.equal(await enlace.getAttribute("href"), !siguiente ? `${inicio}#eleccion-${partes.find((p) => p.grupo).grupo}` : deEtapa === etapa ? `#c-${deParte}` : "#cap-fin", id);
    if (!siguiente || deEtapa === etapa) continue;
    assert.equal(await page.locator("#cap-fin .seguir:not(.solo-rapido)").getAttribute("href"), `${inicio}${deEtapa}/`);
    await page.goto(`${base}${inicio}${deEtapa}/`);
  }
  // El final de la última etapa lleva a elegir, no a un cierre.
  if (await page.locator("#cap-fin .seguir:not(.solo-rapido)").count()) assert.match(await page.locator("#cap-fin .seguir:not(.solo-rapido)").getAttribute("href"), /#eleccion-/);

  // Un repaso de hoy puede entrar arriba y correr la lección: se baja hasta ella, como haría la persona.
  const leer = async (id) => {
    await page.goto(base + inicio + ancla(id));
    await page.waitForFunction(([id, ancla]) => { document.getElementById(ancla).scrollIntoView(); return document.querySelector("[data-seccion][aria-current=step]")?.closest("[data-parte]").dataset.parte === id; }, [id, `c-${id.split("/")[1]}`]);
  };
  // Abrir una optativa o un cierre, sin hacer nada, no cambia por dónde se sigue.
  for (const id of [larga, cierres[0]]) {
    await con(obligatorias.slice(0, 1));
    await leer(id);
    await page.goto(base + inicio);
    await sigueEn(obligatorias[1]);
    assert.equal(await volver.isVisible(), false);
  }
  // Al contestar una pregunta, empieza: «Seguir» vuelve ahí y al lado está «Volver al recorrido», que la aparta sin borrar nada.
  const contestar = async (id, i) => {
    await page.goto(base + inicio + ancla(id));
    const form = page.locator(`#c-${id.split("/")[1]} form.cap-pregunta`).nth(i);
    if ((await form.getAttribute("data-tipo")) === "opcion") {
      await form.locator("input").first().check();
      return form.locator("[type=submit]").click();
    }
    await form.locator("textarea").fill("Una respuesta");
    await form.locator("[type=submit]").click();
    await form.locator("[data-sabia=si]").click();
  };
  const guardado = () => page.evaluate(([c, id]) => localStorage.getItem(`gufa:${c}:${id}`), [plan.id, larga]);
  await con(obligatorias.slice(0, 1));
  await contestar(larga, 0);
  await page.goto(base + inicio);
  await sigueEn(larga);
  const antes = await guardado();
  assert.ok(antes);
  await volver.click();
  await page.waitForURL(`**${inicio}${ancla(obligatorias[1])}`);
  assert.equal(await guardado(), antes, "apartar no borra lo hecho");
  await page.goto(base + inicio);
  await sigueEn(obligatorias[1]);
  // Volver a abrirla no la retoma ni cambia dónde quedó.
  const lugar = () => page.evaluate((c) => localStorage.getItem(`gufa-lugar-${c}`), plan.id);
  const quedo = await lugar();
  await leer(larga);
  assert.equal(await lugar(), quedo);
  // Si la retoma, se vuelve a proponer.
  await contestar(larga, 1);
  const falta = lecciones.get(larga).preguntas.length > 2;
  await page.goto(base + inicio);
  await sigueEn(falta ? larga : obligatorias[1]);

  // Un cierre empezado: se vuelve a ese y se ofrece el otro. Con obligatorias pendientes, también volver a ellas.
  await con(obligatorias, { lugar: cierres[0] });
  await sigueEn(cierres[0]);
  assert.equal(await volver.isVisible(), false);
  assert.equal(await otras.isVisible(), true);
  await otras.click();
  await page.waitForURL("**/#eleccion-*");
  await con(obligatorias.slice(0, 1), { lugar: cierres[0] });
  assert.equal(await volver.isVisible(), true);
  assert.equal(await otras.isVisible(), true);
  await volver.click();
  await page.waitForURL(`**${inicio}${ancla(obligatorias[1])}`);
  // Una optativa empezada con todas las obligatorias hechas: volver lleva a elegir el cierre, en la misma página.
  await con(obligatorias, { lugar: larga });
  await volver.focus();
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelector("[data-seguir]").getAttribute("href").startsWith("#eleccion-"));
  assert.equal(await volver.isVisible(), false);
  assert.equal(await visibles(".fila[aria-current], [data-aca]"), 0);
  // El foco queda en «Elegí un cierre», marcado, y con Tab sigue en el primero.
  const titulo = (await seguir.getAttribute("href")).slice(1);
  await enTitulo(titulo);
  assert.notEqual(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), "none", "el foco se ve");
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement.closest(".fila")?.dataset.id), cierres[0]);
  // También con «Seguir» y desde el final de la última etapa.
  await seguir.press("Enter");
  await enTitulo(titulo);
  await page.goto(`${base}${inicio}${obligatorias.at(-1).split("/")[0]}/`);
  await page.locator(`#c-${obligatorias.at(-1).split("/")[1]} .cap-siguiente:not(.solo-rapido)`).press("Enter");
  await enTitulo(titulo);
  // Con el botón atrás, el navegador puede mostrar la página guardada: se rearma con lo de ahora.
  await con(obligatorias.slice(0, 1), { lugar: larga });
  await page.evaluate(([c, id]) => {
    localStorage.setItem(`gufa-lugar-${c}/apartadas`, JSON.stringify([id]));
    dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
  }, [plan.id, larga]);
  await page.waitForFunction((a) => document.querySelector("[data-seguir]").getAttribute("href").includes(a), ancla(obligatorias[1]));
  assert.equal(await volver.isVisible(), false);

  // Un cierre hecho antes de tiempo cuenta, y «Seguir» va a las obligatorias que faltan.
  await con([obligatorias[0], cierres[0]]);
  await sigueEn(obligatorias[1]);
  await termino(false);
  // Sin ningún cierre, ofrece elegir; todavía no terminó.
  await con(obligatorias);
  await eligeCierre();
  await termino(false);
  // Con uno alcanza; el segundo no cambia nada. Con todo hecho, no ofrece lo que ya hizo.
  for (const lista of [[cierres[0]], [cierres.at(-1)], cierres, [...cierres, ...optativas]]) {
    await con([...obligatorias, ...lista]);
    await termino(true);
    assert.equal(await seguir.isVisible(), false, "terminado, no ofrece empezar");
    assert.equal(await visibles("[data-quedan]:not([data-quedan=''])"), cierres.every((id) => lista.includes(id)) ? 0 : 1);
    assert.equal(await visibles("[data-quedan='']"), optativas.every((id) => lista.includes(id)) ? 0 : 1);
    // Primero dice que terminó; el repaso va después y una sola vez. «Si querés» aparece solo si queda algo.
    const repasos = page.locator("a[href$='/repaso/']:visible");
    assert.equal(await repasos.count(), 1);
    assert.ok((await page.locator("[data-terminado] strong").boundingBox()).y < (await repasos.boundingBox()).y, "el mensaje va antes del repaso");
    assert.equal(await visibles("[data-si-queres]"), (await visibles("[data-quedan]")) ? 1 : 0);
  }
  // Con una optativa empezada, «Seguir» va después del mensaje. Sin nada para repasar hoy, no se ofrece el repaso.
  await con([...obligatorias, cierres[0]], { lugar: larga, dias: 0 });
  await termino(true);
  await sigueEn(larga);
  assert.ok((await page.locator("[data-terminado] strong").boundingBox()).y < (await seguir.boundingBox()).y);
  assert.equal(await visibles("a[href$='/repaso/']"), 0);
  // Después de la última obligatoria se elige un cierre; con uno hecho, se vuelve al plan. También al volver con «atrás».
  const textos = JSON.parse(readFileSync(new URL(`../site/src/textos/${idioma ? "en" : "es"}.json`, import.meta.url), "utf8")).lecciones;
  const ultima = page.locator(".seguir[data-cierres]:not(.solo-rapido)");
  const lleva = async (que, href) => {
    assert.ok(await ultima.count());
    for (const a of await ultima.all()) assert.deepEqual([await a.locator(".seguir-que").innerText(), await a.locator(".seguir-k").isVisible(), await a.evaluate((x) => x.href)], [que, que === textos.elegir, href]);
  };
  await con(obligatorias);
  await page.goto(`${base}${inicio}${obligatorias.at(-1).split("/")[0]}/`);
  await lleva(textos.elegir, `${base}${inicio}#eleccion-${partes.find((p) => p.grupo).grupo}`);
  await page.evaluate(([c, id]) => {
    localStorage.setItem(`gufa:${c}:${id}`, JSON.stringify({ completos: ["leida"], fechas: {} }));
    dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
  }, [plan.id, cierres[0]]);
  await lleva(textos.alPlan, `${base}${inicio}`);
  // El tiempo no cambia con lo hecho.
  assert.equal(new Set(tiempo).size, 1);
  const { nota_tiempo } = JSON.parse(readFileSync(join(ATAJO, idioma ? "atajo.en.json" : "atajo.json"), "utf8"));
  if (nota_tiempo) assert.ok(tiempo[0].endsWith(nota_tiempo));

  // El repaso trae una optativa solo si se leyó.
  await con([]);
  assert.equal(await page.locator("[data-repasar]").isVisible(), false);
  await con([larga]);
  assert.match(await page.locator("[data-repasar]").innerText(), /\b1\b/);

  // En su etapa: saltearla no deja la barra a medias ni lleva a ella al entrar.
  const [etapa] = larga.split("/");
  await con(obligatorias);
  await page.goto(`${base}${inicio}${etapa}/`);
  await page.waitForFunction(() => { const b = document.querySelector("[data-progreso]"); return b?.value > 0 && b.value === b.max; });
  assert.equal(await page.evaluate(() => scrollY), 0, "al entrar no lleva a una optativa");
  assert.equal(await visibles("[data-libre] h2 + .gufa-nota"), partes.filter((p) => p.id.startsWith(`${etapa}/`) && !obligatorias.includes(p.id)).length);
  assert.deepEqual(errores, []);
  await contexto.close();
  console.log(`ok ${inicio} (optativas y a elección, ${width}px)`);
}
