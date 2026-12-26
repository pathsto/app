// Prueba en Chromium y WebKit: elegir el recorrido de un atajo (docs/atajos.md) cambia qué se ve y por dónde se sigue, sin tocar lo hecho.
// Uso: node tools/probar-recorridos.mjs <carpeta del sitio armado> <carpeta del atajo>
import assert from "node:assert/strict";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { chromium, webkit } from "playwright";
import { cuenta, enElRapido, partesDelPlan, seguirEnElPlan } from "../site/src/lib/plan-atajo.ts";

const [DIST, ATAJO] = process.argv.slice(2).map((p) => resolve(p));
const plan = JSON.parse(readFileSync(join(ATAJO, "atajo.json"), "utf8"));
const partes = partesDelPlan(plan);
const rapidas = partes.filter((p) => p.rapida).map((p) => p.id);
const cierre = partes.find((p) => p.rapida && p.grupo).id;
/** El completo, terminado con un cierre que no es el del rápido. */
const completo = partes.filter((p) => !p.optativa && !p.grupo).map((p) => p.id).concat(partes.find((p) => p.grupo && !p.rapida).id);
const faltan = (leidas) => { const { hechas, total } = cuenta(partes, new Set(leidas)); return total - hechas; };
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
await Promise.all([chromium, webkit].map(async (motor) => {
  const navegador = await motor.launch();
  await Promise.all(["", "/en"].flatMap((idioma) => [390, 1440].map((width) => probar(navegador, motor.name(), idioma, width))));
  await navegador.close();
}));
srv.close();

async function probar(navegador, motor, idioma, width) {
  const inicio = `${idioma}/atajos/${plan.id}/`;
  const textos = JSON.parse(readFileSync(new URL(`../site/src/textos/${idioma ? "en" : "es"}.json`, import.meta.url), "utf8")).recorridos;
  const page = await (await navegador.newContext({ viewport: { width, height: 800 } })).newPage();
  page.setDefaultTimeout(6000);
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  const guardado = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k.startsWith("gufa:")).sort()));
  const con = async (leidas) => {
    await page.goto(base + inicio);
    await page.evaluate(([curso, leidas]) => {
      localStorage.clear();
      for (const id of leidas) localStorage.setItem(`gufa:${curso}:${id}`, JSON.stringify({ completos: ["leida"], fechas: { leida: new Date().toISOString() } }));
    }, [plan.id, leidas]);
    await page.reload();
  };
  const radio = (cual) => page.locator(`[name=recorrido][value=${cual}]`);
  const visibles = (selector) => page.locator(`${selector}:visible`);
  const filas = () => visibles(".fila").evaluateAll((lis) => lis.map((li) => li.dataset.id).sort());
  const ids = (lista) => lista.map((p) => p.id ?? p).sort();
  const sigueEn = async (suyas, leidas) => {
    const paso = seguirEnElPlan(suyas, { leidas: new Set(leidas), empezadas: new Set(), apartadas: new Set() }, null);
    if (!paso) return assert.equal(await page.locator("[data-seguir]").isVisible(), false);
    const [etapa, nn] = (paso.lugar?.id ?? "").split("/");
    const href = await page.locator("[data-seguir]").getAttribute("href");
    assert.ok(paso.elegir ? href.startsWith("#eleccion-") : new URL(href, base).pathname + new URL(href, base).hash === (partes.find((p) => p.id === paso.lugar.id).grupo ? `${inicio}${etapa}/${nn}/` : `${inicio}${etapa}/#c-${nn}`), href);
  };

  // Al entrar es el completo. Con el teclado se pasa al rápido: en el momento, con el foco en la opción y un aviso.
  await con([]);
  assert.ok(await radio("completo").isChecked());
  assert.deepEqual(await filas(), ids(partes));
  await sigueEn(partes, []);
  await radio("completo").focus();
  await page.keyboard.press("ArrowDown");
  assert.ok(await radio("rapido").evaluate((x) => x.checked && x === document.activeElement));
  assert.equal(await page.locator("[data-aviso]").textContent(), textos.ahoraRapido);
  assert.deepEqual(await filas(), ids(rapidas));
  await sigueEn(enElRapido(partes), []);
  // Una etapa entera afuera no deja el título solo. Al ver todas están en su lugar, y dicen que son de afuera.
  for (const s of await page.locator(".atajo-unidad").all()) assert.equal(await s.isVisible(), (await s.locator(".fila:visible").count()) > 0);
  const boton = page.locator("[data-ver-todas]");
  const contadores = async () => (await page.locator(".atajo-unidad [data-unidad-leidas]").allInnerTexts()).filter(Boolean);
  const soloElRapido = await contadores();
  assert.ok(soloElRapido.length);
  assert.equal(await boton.innerText(), textos.verTodas.replace("{n}", partes.length));
  await boton.click();
  assert.deepEqual(await filas(), ids(partes));
  assert.equal(await page.getByText(textos.fuera, { exact: true }).locator("visible=true").count(), partes.length - rapidas.length);
  assert.equal(await boton.innerText(), textos.soloRapido);
  // Con todas a la vista, el contador de la etapa aclara que cuenta las del rápido. Al volver, y en el completo, queda como estaba.
  const delRapido = (x) => { const [n, total] = x.match(/\d+/g); return textos.hechas.replace("{n}", n).replace("{total}", total); };
  assert.deepEqual(await contadores(), soloElRapido.map(delRapido));
  await boton.click();
  assert.deepEqual(await filas(), ids(rapidas));
  assert.deepEqual(await contadores(), soloElRapido);
  await boton.click();
  await radio("completo").check();
  assert.ok((await contadores()).every((x) => !x.includes(delRapido("0 0").slice(-9))));
  await radio("rapido").check();
  assert.deepEqual(await contadores(), soloElRapido);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "desborde");
  // Se recuerda al volver, y no viaja con el avance.
  await page.reload();
  assert.ok(await radio("rapido").isChecked());
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes("recorrido"))), [`gufa-recorrido-${plan.id}`]);

  // Al volver con «atrás», la opción marcada y las lecciones a la vista son las del recorrido guardado, y se puede elegir el otro.
  // Se vuelve a una página donde estaba elegido el rápido, después de salir desde Mi avance o de pasar al completo.
  const esta = async (cual) => {
    await page.waitForFunction((cual) => document.querySelector(`[name=recorrido][value=${cual}]`)?.checked, cual);
    assert.deepEqual(await filas(), ids(cual === "rapido" ? rapidas : partes));
  };
  const clave = `gufa-recorrido-${plan.id}`;
  const vuelve = async (veces) => {
    for (let i = 0; i < veces; i++) await page.goBack();
    await esta("completo");
    await radio("rapido").check();
    await esta("rapido");
  };
  await con([]);
  await radio("rapido").check();
  await page.goto(`${base}${idioma}/mi-avance/`);
  // Lo que hace «salir» con esta preferencia (la prueba de salir está en probar-navegador.mjs).
  await page.evaluate((k) => localStorage.removeItem(k), clave);
  await vuelve(1);
  await page.goto(`${base}${idioma}/mi-avance/`);
  await page.goto(base + inicio);
  await radio("completo").check();
  await vuelve(2);
  // Lo mismo si el navegador muestra la página tal como estaba, sin cargarla.
  for (const ahora of ["completo", "rapido"]) {
    const nueva = page.waitForEvent("load");
    await page.evaluate(([k, ahora]) => {
      if (ahora === "rapido") localStorage.setItem(k, ahora);
      else localStorage.removeItem(k);
      dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
      // Antes de cargarse de nuevo ya está al día.
      if (!document.querySelector(`[name=recorrido][value=${ahora}]`).checked) throw new Error(`no quedó marcado ${ahora}`);
      if ((document.documentElement.dataset.recorrido ?? "completo") !== ahora) throw new Error(`no se ve ${ahora}`);
    }, [clave, ahora]);
    await nueva;
    await esta(ahora);
  }

  // Con el completo terminado y el otro cierre, al rápido le falta el suyo. Ir y volver no cambia lo hecho.
  await con(completo);
  const antes = await guardado();
  assert.ok(await page.locator("[data-terminado]").isVisible());
  await radio("rapido").check();
  await sigueEn(enElRapido(partes), completo);
  assert.equal(await page.locator("[data-terminado]").isVisible(), false);
  assert.ok(await page.locator("[data-ya-completo]").isVisible());
  await radio("completo").check();
  assert.ok(await page.locator("[data-terminado]").isVisible());
  await sigueEn(partes, completo);
  assert.equal(await guardado(), antes);

  // Con una del rápido y dos de afuera leídas, cada etapa cuenta solo las que muestra. En el completo cuentan todas.
  await con(["entrega/03", "entrega/04", "pedido/01"]);
  const cuentan = () => page.locator(".atajo-unidad [data-unidad-leidas]").evaluateAll((xs) => xs.map((x) => x.textContent.match(/\d+/g)?.join("/")).filter(Boolean));
  for (const [cual, dice] of [["rapido", ["1/2"]], ["completo", ["1/2", "2/3"]]]) {
    await radio(cual).check();
    assert.deepEqual(await cuentan(), dice);
    // Junto al botón de ver todas se dice que lo de afuera sigue hecho, aunque falte terminar el rápido.
    const mas = page.locator("[data-ver-todas] + [data-mas-hechas]");
    assert.equal(await mas.isVisible(), cual === "rapido");
    if (cual !== "rapido") continue;
    assert.equal(await mas.innerText(), textos.masHechas.other.replace("{n}", 2));
    await boton.click();
    assert.equal(await mas.isVisible(), false);
    await boton.click();
    assert.ok(await mas.isVisible());
  }
  // El final del rápido: qué falta para el completo, lo hecho de más, y pasar sin perder el foco.
  const fuera = completo.find((id) => !rapidas.includes(id));
  for (const leidas of [rapidas, [...rapidas, fuera]]) {
    await con(leidas);
    await radio("rapido").check();
    assert.equal(await page.locator("[data-terminado] strong").innerText(), textos.terminaste);
    const n = faltan(leidas);
    assert.equal(await page.locator("[data-faltan]").innerText(), (n === 1 ? textos.faltan.one : textos.faltan.other).replace("{n}", n));
    assert.equal(await page.locator("[data-mas-hechas]").isVisible(), leidas.includes(fuera));
    assert.equal(await page.locator("[data-ya-completo]").isVisible(), n === 0);
    await sigueEn(enElRapido(partes), leidas);
    // Las hechas de afuera no cuentan como del rápido.
    await boton.click();
    const cuentas = (await contadores()).map((x) => x.match(/\d+/g).map(Number));
    assert.deepEqual(cuentas, soloElRapido.map((x) => Number(x.match(/\d+/g)[1])).map((n) => [n, n]));
    await boton.click();
    // Con cosas nuevas arriba, la opción que se toca no se corre.
    await radio("rapido").evaluate((x) => x.closest("fieldset").scrollIntoView({ block: "center", behavior: "instant" }));
    for (const cual of ["completo", "rapido"]) {
      const top = () => radio(cual).evaluate((x) => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok(x.getBoundingClientRect().top)))));
      const estaba = await top();
      await radio(cual).check();
      assert.ok(Math.abs((await top()) - estaba) <= 2, `la opción ${cual} se corrió de ${estaba} a ${await top()}`);
    }
  }
  await page.locator("[data-al-completo]").click();
  assert.ok(await radio("completo").evaluate((x) => x.checked && x === document.activeElement));
  await sigueEn(partes, [...rapidas, fuera]);
  assert.equal(await page.locator("[data-despues-del-rapido]").isVisible(), false);
  assert.ok(rapidas.includes(cierre));
  assert.deepEqual(errores, []);

  // Con «Siguiente» y «Seguir» se pasa por las del rápido, en su orden, y se llega a su cierre sin elegir.
  await con([]);
  await radio("rapido").check();
  await page.locator("[data-seguir]").click();
  const obligatorias = rapidas.filter((id) => id !== cierre);
  const pasos = [];
  const aca = () => new URL(page.url()).pathname.slice(inicio.length).replace(/\/$/, "");
  while (pasos.length < partes.length && aca() !== cierre) {
    if (new URL(page.url()).hash === "#cap-fin") {
      await visibles("#cap-fin .seguir").click();
      continue;
    }
    const li = page.locator(`#${new URL(page.url()).hash.slice(1) || "sin-ancla"}`);
    pasos.push(await li.getAttribute("data-id"));
    assert.equal(await li.getByText(textos.afuera).count(), 0);
    await li.locator(".cap-siguiente:visible").click();
  }
  assert.deepEqual([pasos, aca()], [obligatorias, cierre]);
  assert.equal(await page.locator("#cap-inicio").getByRole("link", { name: textos.cambiar, exact: true }).getAttribute("href"), `${inicio}#recorridos`);
  // «Anterior» también saltea las etapas sin lecciones del rápido, y si antes no hay ninguna, no está. En el completo está siempre.
  const suyas = (e) => obligatorias.filter((id) => id.startsWith(`${e.id}/`));
  for (const cual of ["completo", "rapido"]) {
    await page.goto(base + inicio);
    await radio(cual).check();
    for (const [i, e] of plan.etapas.entries()) {
      await page.goto(`${base}${inicio}${e.id}/`);
      const antes = cual === "completo" ? plan.etapas[i - 1] : plan.etapas.slice(0, i).findLast((x) => suyas(x).length);
      const va = antes && `${inicio}${antes.id}/${cual === "rapido" ? `#c-${suyas(antes)[0].split("/")[1]}` : ""}`;
      assert.deepEqual(await visibles("#cap-fin .acciones a").filter({ hasText: "←" }).evaluateAll((as) => as.map((a) => a.getAttribute("href"))), va ? [va] : [], `${cual}, ${e.id}`);
    }
  }

  // La preparación está abierta, dice de dónde viene y no marca esa lección. Con esa lección hecha queda plegada, y se abre.
  const { de } = plan.etapas.flatMap((e) => e.lecciones).find((l) => l.preparacion).preparacion;
  const preparada = partes.find((p) => p.preparacion).id;
  const irA = ([etapa, nn]) => page.goto(`${base}${inicio}${etapa}/#c-${nn}`);
  const antesDe = page.locator(".cap-preparacion");
  await irA(preparada.split("/"));
  assert.ok(await antesDe.evaluate((d) => d.open));
  assert.ok((await antesDe.locator("a").first().getAttribute("href")).includes(`/${de.split("/")[0]}/`));
  assert.equal(await page.evaluate((k) => localStorage.getItem(k), `gufa:${plan.id}:${de}`), null);
  await con([de]);
  await radio("rapido").check();
  await irA(preparada.split("/"));
  assert.equal(await antesDe.evaluate((d) => d.open), false);
  await antesDe.locator("summary").press("Enter");
  assert.ok(await antesDe.locator(".gufa-md").isVisible());
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "desborde en la etapa");

  // Una lección de afuera lo dice y vuelve a la que sigue del rápido. En el completo no se ve nada de esto.
  await irA(de.split("/"));
  const afuera = page.locator(`[data-id="${de}"]`).getByText(textos.afuera);
  assert.equal(await afuera.isVisible(), true);
  // «Volver al recorrido» y el paso a la etapa que sigue van a su próxima lección, y no al plan ni al comienzo de la etapa.
  const proxima = `${inicio}${preparada.replace("/", "/#c-")}`;
  assert.equal(await afuera.getByRole("link").getAttribute("href"), proxima);
  assert.equal(await visibles("#cap-fin .seguir").getAttribute("href"), proxima);
  // Ahí la barra cuenta solo lo leído: ninguna de esa etapa es del rápido, así que no se debe nada ni se propone otra.
  assert.deepEqual(await page.locator("[data-progreso]").evaluate((b) => [b.value, b.max]), [1, 1]);
  await page.goto(`${base}${inicio}${de.split("/")[0]}/`);
  assert.equal(await page.evaluate(() => scrollY), 0);
  // El cierre que no es el suyo lo dice, en la etapa y en su página.
  const otro = completo.at(-1).split("/");
  await page.goto(`${base}${inicio}${otro[0]}/`);
  assert.ok(await page.locator(`#c-${otro[1]}`).getByText(textos.fuera, { exact: true }).isVisible());
  await page.goto(`${base}${inicio}${otro.join("/")}/`);
  assert.ok(await page.locator("#cap-inicio").getByText(textos.afuera).isVisible());
  // Con todo el rápido hecho, lo que sigue es el plan.
  await con(rapidas);
  await radio("rapido").check();
  await irA(rapidas.filter((id) => id !== cierre).at(-1).split("/"));
  assert.equal(await visibles("#cap-fin .seguir").evaluate((a) => new URL(a.href).pathname + new URL(a.href).hash), inicio);
  // Si se cambió de recorrido y se vuelve con «atrás» a una página guardada, muestra el de ahora.
  for (const ahora of [null, "rapido"]) {
    const nueva = page.waitForEvent("load");
    await page.evaluate(([clave, ahora]) => {
      if (ahora) localStorage.setItem(clave, ahora);
      else localStorage.removeItem(clave);
      dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    }, [`gufa-recorrido-${plan.id}`, ahora]);
    await nueva;
    assert.equal(await page.evaluate(() => document.documentElement.dataset.recorrido ?? null), ahora);
  }
  await con([]);
  await irA(preparada.split("/"));
  assert.equal(await visibles(".solo-rapido").count(), 0);
  assert.deepEqual(errores, []);

  // Sin JavaScript es el completo, sin nada del rápido.
  const sinJs = await (await navegador.newContext({ javaScriptEnabled: false, viewport: { width, height: 800 } })).newPage();
  await sinJs.goto(base + inicio);
  assert.equal(await sinJs.locator(".atajo-recorridos:visible, .solo-rapido:visible").count(), 0);
  assert.equal(await sinJs.locator(".fila:visible").count(), partes.length);
  for (const ruta of [`${preparada.split("/")[0]}/`, `${de.split("/")[0]}/`, `${cierre}/`, `${otro.join("/")}/`]) {
    await sinJs.goto(base + inicio + ruta);
    assert.ok(await sinJs.locator("#cap-fin .solo-completo:visible").count(), `sin JavaScript, ${ruta} es la del completo`);
    assert.equal(await sinJs.locator(".solo-rapido:visible").count(), 0, `sin JavaScript, ${ruta} no muestra nada del rápido`);
  }
  console.log(`ok ${motor} ${inicio} (recorridos, ${width}px)`);
}
