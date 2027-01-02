// El aprobado combinado (docs/evaluacion.md): aprobar una evaluación que cubre las clases 1 a 7 y terminar las 8 a 15 aprueba el
// tramo, y lo sigue aprobando cuando la evaluación se amplía. Arma cinco sitios ficticios: el de antes («siete»), el ampliado a 10
// y a 15 con la fecha efectiva del cambio en programas-historicos.json, y el ampliado a 15 recién publicado, con la provisoria, también en otro camino. Cada navegador
// elige cuál ve con la cookie «version», como cuando se publica. Los datos son inventados.
// No es un .test.mjs porque arma el sitio, y dos armados a la vez se pisan. Uso: node tools/probar-combinada.mjs [motor] [carpeta]
// carpeta: dónde armar los sitios, dentro del repo, y dejarlos; si ya están, los usa. Sirve para repetir la prueba.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { chromium, webkit } from "playwright";
import { raiz } from "./carrera.mjs";
import { apiFalsa } from "./fixtures/api-falsa.mjs";
import { jsonEnScript } from "../site/src/lib/json-en-script.ts";
import { AMBITO, ampliarConVersiones, caminoConAgentes, HASTA_7, LAS_15, TRAMO } from "./fixtures/seguridad-agentes.mjs";
import { conProvisoria, programaDe } from "./programa-historico.mjs";
import { archivoServido } from "./servido.mjs";

const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const CAMINO = AMBITO, RUTA = `${CAMINO}/tramos/${TRAMO}/`, CLAVE = `gufa:${CAMINO}:${TRAMO}/evaluacion`, APROBADA = `${CLAVE}:aprobada`, CASOS = `${CLAVE}:intentos`, COMBINADA = `gufa:${CAMINO}:${TRAMO}/combinada`;
const AHORA = Date.now(), hace = (dias) => new Date(AHORA - dias * 86_400_000).toISOString(), SEGURA = hace(3), CAMBIO = hace(2);
const HASTA_10 = LAS_15.slice(0, 10), RESTO = LAS_15.slice(7), dos = (n) => String(n).padStart(2, "0");
const TEXTOS = {
  "": { suspenso: "Terminaste lo que pedía este tramo mientras cambiaba su evaluación. Falta confirmar la fecha: si fue antes del cambio, el tramo queda aprobado; si fue después, te falta lo que se sumó. Lo que hiciste quedó guardado. No tenés que hacer nada para que se confirme.", prueba: /Prueba aprobada/, sinSaber: /^El tramo cuenta como aprobado para vos\. No quedó registrado qué clases cubría la evaluación que hiciste, así que puede haber clases sin evaluar\.$/, combinada: (n) => `Aprobado para vos · Se evaluaron las clases 1 a 7. Terminaste las clases 8 a 15, que esa evaluación no incluía. Después se amplió y ahora cubre las clases 1 a ${n}: hacer la nueva es opcional para vos, y si no la aprobás no perdés lo que ya tenés.`, clases: "Clases 1 a 15: aprobadas para vos.", falta: /^Para aprobar las clases 1 a (10|15)/, opcional: "Para aprobarla, tenés que cumplir todo esto:" },
  "/en": { suspenso: "You finished what this stage asked for while its assessment was changing. The date still has to be confirmed: if it was before the change, the stage counts as passed; if it was after, you still have to do what was added. What you did is saved. You don’t need to do anything for it to be confirmed.", prueba: /Test passed/, sinSaber: /^The stage counts as passed for you\. There’s no record of which classes your assessment covered, so some classes may not have been assessed\.$/, combinada: (n) => `Passed for you · Classes 1 to 7 were assessed. You finished classes 8 to 15, which that assessment did not include. It was expanded later and now covers classes 1 to ${n}: taking the new one is optional for you, and if you don’t pass it, you keep what you already have.`, clases: "Classes 1 to 15: passed for you.", falta: /^To pass classes 1 to (10|15)/, opcional: "To pass it, you need all of this:" },
};

const deAntes = process.argv[3] && resolve(process.argv[3]), tmp = deAntes ?? mkdtempSync(join(raiz, "site", "dist-prueba-"));
try {
  mkdirSync(tmp, { recursive: true });
  const contenido = (nombre) => join(tmp, `contenido-${nombre}`), historia = join(tmp, "historia.json"), deAhora = join(tmp, "de-ahora.json"), provisoria = join(tmp, "provisoria.json");
  const armado = existsSync(historia);
  for (const [nombre, clases] of armado ? [] : [["siete"], ["diez", HASTA_10], ["quince", LAS_15]]) {
    caminoConAgentes(contenido(nombre), HASTA_7);
    if (clases) assert.deepEqual(ampliarConVersiones(contenido(nombre), clases).versiones.map((v) => v.clases), [HASTA_7, clases]);
  }
  if (!armado) {
    caminoConAgentes(contenido("otro"), HASTA_7, "otro");
    ampliarConVersiones(contenido("otro"), LAS_15, true);
  }
  // La entrada sale del contenido de antes, con el mismo comando que se usa de verdad.
  if (!armado) {
    const clave = `${CAMINO}/${TRAMO}`, conMapa = join(contenido("mapa"), "tramos", TRAMO), publicadas = { [clave]: HASTA_7 };
    caminoConAgentes(contenido("mapa"), HASTA_7);
    ampliarConVersiones(contenido("mapa"), HASTA_7);
    writeFileSync(deAhora, JSON.stringify({ publicadas }));
    writeFileSync(provisoria, JSON.stringify(conProvisoria(conProvisoria({ publicadas }, clave, conMapa, SEGURA), `otro/${TRAMO}`, conMapa, SEGURA)));
    writeFileSync(historia, JSON.stringify({ publicadas, [clave]: [programaDe(conMapa, CAMBIO)] }));
  }
  const sitios = {};
  for (const [sitio, nombre, programas] of [["siete", "siete", deAhora], ["recien", "quince", provisoria], ["diez", "diez", historia], ["quince", "quince", historia], ["otro", "otro", provisoria]]) {
    sitios[sitio] = join(tmp, `dist-${sitio}`);
    if (existsSync(sitios[sitio])) continue;
    const env = { ...process.env, CONTENT_DIR: contenido(nombre), BASES: "tools/ejemplo-base", CAPSULAS: "", ATAJOS: "", PROGRAMAS_HISTORICOS: programas };
    for (const v of ["CAMINOS", "CARRERAS"]) delete env[v];
    execFileSync("npm", ["run", "build", "-w", "site", "--", "--outDir", sitios[sitio]], { cwd: raiz, env, stdio: ["ignore", "pipe", "pipe"] });
  }
  const srv = createServer((req, res) => {
    const sitio = sitios[/version=([a-z]+)/.exec(req.headers.cookie ?? "")?.[1] ?? "siete"];
    const archivo = archivoServido(sitio, req.url.replace(/^([^?#]*\/)(?=[?#]|$)/, "$1index.html"));
    if (!archivo) return res.writeHead(404).end();
    res.writeHead(200, { "content-type": TIPOS[extname(archivo)] ?? "application/octet-stream", "cache-control": "no-store" });
    createReadStream(archivo).pipe(res);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  try {
    for (const motor of process.argv[2] ? [{ chromium, webkit }[process.argv[2]]] : [chromium, webkit]) {
      const navegador = await motor.launch();
      try {
        await Promise.all(["", "/en"].map((pre) => probar(navegador, `http://127.0.0.1:${srv.address().port}`, pre, `${motor.name()} ${pre || "/es"}`)));
      } finally {
        await navegador.close();
      }
    }
  } finally {
    srv.close();
  }
} finally {
  if (!deAntes) rmSync(tmp, { recursive: true, force: true });
}

async function probar(navegador, base, pre, donde) {
  const t = TEXTOS[pre], errores = [], atender = apiFalsa(base);
  const ir = (page, ruta) => page.goto(`${base}${pre}/${ruta}`);
  const version = (page, cual) => page.context().addCookies([{ name: "version", value: cual, url: base }]);
  const leer = (page, clave) => page.evaluate((c) => JSON.parse(localStorage.getItem(c) ?? "null"), clave);
  const todo = (page) => page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith("gufa:")).sort()));
  const abrir = async (cual, datos = {}) => {
    const contexto = await navegador.newContext({ viewport: { width: 390, height: 800 }, acceptDownloads: true });
    await contexto.route("**/*", atender);
    const page = await contexto.newPage();
    page.setDefaultTimeout(20_000);
    page.on("pageerror", (e) => errores.push(`${donde}: ${e.message}`));
    await version(page, cual);
    await page.goto(`${base}${pre}/privacidad/`);
    await page.evaluate((datos) => { for (const [k, v] of Object.entries(datos)) localStorage.setItem(k, JSON.stringify(v)); }, datos);
    return page;
  };
  const miAvance = async (page) => {
    await ir(page, "mi-avance/");
    await page.waitForFunction(() => !document.querySelector(".gufa-cuadro.cargando"));
  };
  const entra = (page, ancho, que) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth).then((si) => assert.ok(si, `${que}: se desborda a ${ancho} px`));
  /** Lo que dicen el camino, la evaluación y Mi avance. n: hasta qué clase cubre la evaluación nueva; null si el tramo no quedó aprobado. suspenso: si falta saber la fecha del cambio. */
  const ver = async (page, caso, n, suspenso = false) => {
    const que = `${donde}, ${caso}`, si = n !== null;
    await ir(page, `${CAMINO}/`);
    const hecho = page.locator(`.gufa-camino-tramo[data-tramo="${TRAMO}"] .gufa-camino-tramo-hecho`);
    await hecho.waitFor({ state: "attached" });
    assert.equal(await hecho.isVisible(), si, `${que}: el camino`);
    if (suspenso) assert.equal(await page.locator(`.gufa-camino-tramo[data-tramo="${TRAMO}"] .gufa-camino-tramo-al-dia`).isVisible(), false, `${que}: el camino no dice que falta la evaluación`);
    await ir(page, `${RUTA}evaluarte/`);
    const caja = page.locator("#evaluarte-estado");
    await caja.waitFor({ state: "visible" });
    const dice = await caja.textContent();
    if (si) assert.equal(dice, t.combinada(n), que);
    else if (suspenso) assert.equal(dice, t.suspenso, que);
    else assert.match(dice, t.falta, que);
    assert.equal(await caja.evaluate((x) => x.classList.contains("ok")), si, `${que}: ${dice}`);
    assert.equal((await page.locator("#regla-intro").textContent()) === t.opcional, si, `${que}: si es opcional`);
    if (si) for (const sel of ["#vf-version", "#regla .gufa-tramo"]) assert.equal(await page.locator(`${sel}:visible`).count(), 0, `${que}: ${sel} contradice el aprobado`);
    for (const ancho of [320, 390]) {
      await page.setViewportSize({ width: ancho, height: 800 });
      await entra(page, ancho, `${que}, la evaluación`);
    }
    await miAvance(page);
    const cuadro = page.locator(`.gufa-cuadro[data-id="${TRAMO}"]`).first(), etiqueta = await cuadro.getAttribute("aria-label");
    const lista = await page.locator(`.gufa-avance-lista li[data-id="${TRAMO}"] [data-estado]`).first().textContent();
    assert.ok(await cuadro.evaluate((x, e) => x.classList.contains(e), si ? "aprobada" : "en-curso"), `${que}: ${etiqueta}`);
    for (const texto of [etiqueta, lista]) assert.deepEqual([texto.includes(t.combinada(n)), texto.includes(t.suspenso)], [si, suspenso], `${que}: ${texto}`);
    if (suspenso) assert.equal(await page.locator(`.gufa-avance-lista li[data-id="${TRAMO}"] .gufa-avance-falta`).count(), 0, `${que}: no lista lo que falta`);
    if (si) for (const texto of [etiqueta, lista]) assert.doesNotMatch(texto, t.prueba, `${que}: dice dos veces qué se evaluó`);
    assert.equal(await page.locator('.gufa-cuadro[data-id="contar"]').first().evaluate((x) => x.classList.contains("bloqueada")), !si, `${que}: lo que habilita`);
    await page.locator(".gufa-avance-lista").first().evaluate((x) => { x.open = true; });
    await entra(page, 390, `${que}, Mi avance`);
  };

  // Lo que guarda quien aprueba la evaluación de 1 a 7 y termina clases.
  const page = await abrir("siete");
  await ir(page, `${RUTA}evaluarte/`);
  const regla = JSON.parse(await page.locator("[data-evaluacion-datos]").textContent()).regla, [{ caso, variante }] = regla.pares;
  assert.deepEqual(regla.clases, HASTA_7);
  const ids = await page.evaluate(async (url) => [...new DOMParser().parseFromString(await (await fetch(url)).text(), "text/html").querySelectorAll(".gufa-paso")].map((x) => x.dataset.paso), `${base}/${RUTA}15/`);
  const casillas = Object.fromEntries(regla.criterios.flatMap((c) => c.logrado).map((n) => [n, "porque sí"]));
  const casos = (dias) => ({ [CASOS]: { intentos: [caso, variante].map((c, i) => ({ id: `${c}-${dias}`, caso: c, fecha: hace(dias - i), casillas, confianza: [], cubre: HASTA_7 })) } });
  const prueba = { fecha: hace(9), puntaje: 28, total: 28, aprueba: 23, criterios: 7, minimo: 2, cubre: HASTA_7 };
  const evaluacion = { [CLAVE]: { intentos: [{ ...prueba, aprobado: true }] }, ...casos(9) };
  const clases = (ns, dias, menos = 0) => Object.fromEntries(ns.map((n) => [`gufa:${CAMINO}:${TRAMO}/${dos(n)}`, { completos: ids.slice(0, ids.length - menos), fechas: Object.fromEntries(ids.slice(0, ids.length - menos).map((p) => [p, hace(dias)])), entregas: {}, autoev: {} }]));
  const completo = { ...evaluacion, ...clases(RESTO, 5) }, marca = { marcas: [{ fecha: hace(5), evaluadas: HASTA_7, terminadas: RESTO }] };
  await page.context().close();
  const cerrar = (...ps) => Promise.all(ps.map((p) => p.context().close()));
  const rendir = async (p, bien) => {
    await ir(p, `${RUTA}evaluacion/?completa`);
    await p.locator("#vf.listo").waitFor({ state: "attached" });
    for (const li of await p.locator(".gufa-vf-afirmacion:visible").all()) await li.locator(`input[value="${bien ? await li.getAttribute("data-correcta") : 2}"]`).check();
    await p.locator("#vf-corregir").click();
    await p.locator("#vf-resultado").waitFor({ state: "visible" });
  };
  const terminar = async (p) => {
    const paso = p.locator(".gufa-paso.actual"), area = paso.locator("textarea.gufa-texto");
    if (await area.count()) await area.fill("Respuesta de prueba, larga como la que pide la entrega. ".repeat(12));
    const boton = paso.locator("[data-accion=entregar], [data-accion=completar]");
    if (await boton.count()) await boton.first().click();
    // Una lectura o un recurso no llevan botón: se completan al llegar a ellos.
    else await paso.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await p.waitForFunction((k) => localStorage.getItem(k) !== null, COMBINADA);
  };

  // Antes del cambio, la guarda cada página, con la fecha de lo último que hizo. La de la clase, al completar el último paso.
  const abiertas = {};
  for (const [donde2, ruta] of [["el camino", `${CAMINO}/`], ["Evaluarte", `${RUTA}evaluarte/`], ["Mi avance", "mi-avance/"]]) {
    const p = (abiertas[donde2] = await abrir("siete", completo));
    await ir(p, ruta);
    await p.waitForFunction((k) => localStorage.getItem(k) !== null, COMBINADA);
    assert.deepEqual(await leer(p, COMBINADA), marca, `${donde}: la guarda ${donde2}`);
  }
  const rinde = await abrir("siete", { ...casos(9), ...clases(RESTO, 5) }), termina = await abrir("siete", { ...evaluacion, ...clases(RESTO.slice(0, -1), 5), ...clases([15], 5, 1) });
  await rendir(rinde, true);
  await ir(termina, `${RUTA}15/`);
  assert.equal(await leer(termina, COMBINADA), null, `${donde}: todavía le falta un paso`);
  // «termina» ya tenía la página abierta cuando salió el cambio: es también la pestaña vieja.
  await version(termina, "recien");
  await terminar(termina);
  for (const [p, que] of [[rinde, "la evaluación"], [termina, "la clase"]]) {
    const { marcas } = await leer(p, COMBINADA);
    assert.deepEqual(marcas.map(({ fecha: _, ...m }) => m), [{ evaluadas: HASTA_7, terminadas: RESTO }], `${donde}: la guarda ${que}`);
    assert.ok(Date.parse(marcas[0].fecha) >= AHORA, `${donde}: ${que}: con la fecha de hoy`);
  }

  // De 7 a 10 y de 7 a 15, también recién publicado: sigue aprobado con lo que habilita, y mirar no guarda nada más.
  const p = abiertas["Mi avance"];
  for (const [cual, n] of [["recien", 15], ["diez", 10], ["quince", 15]]) {
    await version(p, cual);
    await ver(p, `con la marca, ${cual}`, n);
    assert.deepEqual(await leer(p, COMBINADA), marca, `${donde}, ${cual}: la marca no cambia`);
    const antes = await todo(p);
    await ver(p, `con la marca, ${cual}, otra vez`, n);
    assert.deepEqual(await todo(p), antes, `${donde}, ${cual}: mirar no guarda nada`);
  }
  // Hace la nueva y no la aprueba: no pierde nada. La aprueba: cuenta esa.
  await rendir(p, false);
  await ver(p, "no aprueba la nueva", 15);
  await p.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [CASOS, { intentos: [...evaluacion[CASOS].intentos, ...casos(2)[CASOS].intentos.map((x) => ({ ...x, cubre: LAS_15, version: "2" }))] }]);
  await rendir(p, true);
  await ir(p, `${RUTA}evaluarte/`);
  await p.locator("#evaluarte-estado.ok").waitFor();
  assert.equal((await p.locator("#evaluarte-estado").textContent()).startsWith(t.clases), true, `${donde}: aprobó la nueva`);
  assert.deepEqual((await leer(p, COMBINADA)).marcas.filter((m) => m.terminadas.length), marca.marcas, `${donde}: y la marca queda`);

  // Aprobó la ampliada a 10 y después le falta la 15, que se sumó o cambió: lo que conservaba no se pierde por aprobar.
  const nota = "#regla .gufa-tramo:visible", deHoy = { [APROBADA]: { marcas: [{ fecha: hace(1), clases: HASTA_10, prueba: { ...prueba, fecha: hace(1), cubre: HASTA_10, version: "2" } }] } };
  const { [`gufa:${CAMINO}:${TRAMO}/15`]: _15, ...sinLa15 } = completo;
  for (const [que, datos, estado] of [["con la marca", { ...sinLa15, ...deHoy, [COMBINADA]: marca }, "aprobada"], ["sin la marca", { ...sinLa15, ...deHoy }, "en-curso"]]) {
    const q = await abrir("diez", datos);
    await ir(q, `${RUTA}evaluarte/`);
    await q.locator("#evaluarte-estado.ok").waitFor();
    assert.equal(await q.locator(nota).count(), estado === "aprobada" ? 0 : 1, `${donde}, aprobó la de 1 a 10, ${que}: la nota de que no aprueba el tramo`);
    await miAvance(q);
    assert.ok(await q.locator(`.gufa-cuadro[data-id="${TRAMO}"]`).first().evaluate((x, e) => x.classList.contains(e), estado), `${donde}, aprobó la de 1 a 10, ${que}`);
    await cerrar(q);
  }

  // En otro camino la evaluación que cubre todo no dice sus clases: las tres páginas dicen lo mismo, también antes de que esté la fecha.
  const otra = await abrir("otro", Object.fromEntries(Object.entries({ ...completo, [COMBINADA]: marca }).map(([k, v]) => [k.replace(`gufa:${CAMINO}:`, "gufa:otro:"), v])));
  await ir(otra, "otro/");
  assert.ok(await otra.locator(`.gufa-camino-tramo[data-tramo="${TRAMO}"] .gufa-camino-tramo-hecho`).isVisible(), `${donde}, otro camino`);
  await ir(otra, `otro/tramos/${TRAMO}/evaluarte/`);
  await otra.locator("#evaluarte-estado").waitFor();
  assert.equal(await otra.locator("#evaluarte-estado").textContent(), t.combinada(15), `${donde}, otro camino: Evaluarte`);
  await miAvance(otra);
  assert.ok((await otra.locator(`.gufa-cuadro[data-id="${TRAMO}"]`).first().getAttribute("aria-label")).includes(t.combinada(15)), `${donde}, otro camino: Mi avance`);
  // La regla de hoy se cumple, pero no está comprobado que se hayan evaluado todas las clases: no se nombran.
  await otra.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [APROBADA.replace(`gufa:${CAMINO}:`, "gufa:otro:"), { marcas: [{ fecha: hace(8), sinCubre: true, prueba }] }]);
  await ir(otra, `otro/tramos/${TRAMO}/evaluarte/`);
  await otra.locator("#evaluarte-estado.ok").waitFor();
  assert.equal(await otra.locator("#evaluarte-estado").textContent(), t.combinada(15), `${donde}, otro camino, sin comprobar: Evaluarte`);
  await miAvance(otra);
  const dudosa = await otra.locator(`.gufa-cuadro[data-id="${TRAMO}"]`).first().getAttribute("aria-label");
  assert.ok(dudosa.includes(t.combinada(15)) && !t.prueba.test(dudosa), `${donde}, otro camino, sin comprobar: Mi avance: ${dudosa}`);
  await cerrar(otra);
  // Una marca que no dice qué se evaluó: el tramo queda aprobado, y dice que no se sabe.
  const sinSaber = await abrir("quince", { ...clases(RESTO, 5), [COMBINADA]: { marcas: [{ ...marca.marcas[0], sinCubre: true }] } });
  await ir(sinSaber, `${RUTA}evaluarte/`);
  await sinSaber.locator("#evaluarte-estado.ok").waitFor();
  assert.match(await sinSaber.locator("#evaluarte-estado").textContent(), t.sinSaber, `${donde}: no se sabe qué se evaluó`);
  await cerrar(sinSaber);
  // Si otro camino pide el mismo tramo, Evaluarte mira la marca del suyo.
  const dosCaminos = await abrir("quince", { ...evaluacion, [COMBINADA]: marca });
  await dosCaminos.route(`**/${RUTA}evaluarte/`, async (ruta) => {
    const r = await ruta.fetch(), html = await r.text();
    await ruta.fulfill({ response: r, body: html.replace(/(?<=<script[^>]* data-evaluacion-datos[^>]*>)[^<]*/, (x) => {
      const datos = JSON.parse(x);
      return jsonEnScript({ ...datos, tramos: [{ ...datos.tramos[0], camino: "primero" }, ...datos.tramos] });
    }) });
  });
  await ir(dosCaminos, `${RUTA}evaluarte/`);
  await dosCaminos.locator("#evaluarte-estado.ok").waitFor();
  assert.deepEqual(JSON.parse(await dosCaminos.locator("[data-evaluacion-datos]").textContent()).tramos.map((m) => m.camino), ["primero", CAMINO], `${donde}: los dos caminos`);
  assert.equal(await dosCaminos.locator("#evaluarte-estado").textContent(), t.combinada(15), `${donde}: la marca de su camino`);
  await cerrar(dosCaminos);

  // Una primera visita después del cambio, entrando por cada página: se recupera con lo guardado.
  for (const [cual, n, ruta] of [["recien", 15, "mi-avance/"], ["diez", 10, `${CAMINO}/`], ["quince", 15, `${RUTA}evaluarte/`], ["quince", 15, "mi-avance/"]]) {
    const tarde = await abrir(cual, completo);
    await ir(tarde, ruta);
    await tarde.waitForFunction((k) => localStorage.getItem(k) !== null, COMBINADA);
    assert.deepEqual(await leer(tarde, COMBINADA), marca, `${donde}: primera visita tardía a ${ruta}`);
    await ver(tarde, `primera visita tardía, ${cual}`, n);
    await cerrar(tarde);
  }
  // No se recupera si faltaba una clase o la terminó después. La pestaña vieja tampoco vale.
  const no = [
    ["faltaba una clase, recién publicada", "recien", { ...completo, ...clases([15], 5, 1) }],
    ["faltaba una clase", "quince", { ...completo, ...clases([15], 5, 1) }],
    ["terminó una después", "diez", { ...completo, ...clases([15], 1) }],
    ["aprobó la evaluación después", "quince", { ...completo, [CLAVE]: { intentos: [{ ...prueba, fecha: hace(1), aprobado: true }] } }],
  ];
  for (const [que, cual, datos] of no) {
    const q = await abrir(cual, datos);
    await ver(q, que, null);
    assert.equal(await leer(q, COMBINADA), null, `${donde}, ${que}: no guarda nada`);
    await cerrar(q);
  }
  // Con la fecha provisoria, lo de después queda en suspenso. La efectiva lo resuelve, para un lado o para el otro, y nada de lo hecho se toca.
  const antesDelCambio = await abrir("recien", { ...completo, ...clases([15], 2.5) });
  for (const [q, que, n] of [[termina, "la pestaña vieja", null], [antesDelCambio, "terminó entre la provisoria y el cambio", 15]]) {
    await version(q, "recien");
    await ver(q, `${que}, en suspenso`, null, true);
    const hecho = await todo(q);
    await version(q, "quince");
    await ver(q, `${que}, con la fecha efectiva`, n);
    const { [COMBINADA]: _, ...despues } = await todo(q);
    assert.deepEqual(Object.entries(despues).filter(([k]) => k !== APROBADA), Object.entries(hecho).filter(([k]) => ![COMBINADA, APROBADA].includes(k)), `${donde}, ${que}: no se borra nada`);
  }
  await cerrar(antesDelCambio);

  // Dos dispositivos: en uno aprobó la evaluación y en el otro terminó las clases, y se juntan después del cambio. Con el respaldo y con la llave.
  const uno = await abrir("quince", evaluacion), otro = await abrir("quince", clases(RESTO, 5));
  await miAvance(otro);
  await otro.locator("[data-crear]").click();
  await otro.locator("[data-a-la-vista]").waitFor({ state: "visible" });
  const link = await otro.locator("[data-link]").inputValue();
  await ver(uno, "un dispositivo solo", null);
  await uno.locator("#recuperar-link").fill(link);
  await Promise.all([uno.waitForEvent("load"), uno.locator("#recuperar-link").press("Enter")]);
  await ver(uno, "los dos dispositivos, con la llave", 15);
  assert.deepEqual(await leer(uno, COMBINADA), marca, donde);
  // La marca viaja en el respaldo, y gana la más vieja: la pestaña vieja la recibe y vuelve a valer.
  const bajada = abiertas.Evaluarte.waitForEvent("download");
  await miAvance(abiertas.Evaluarte);
  await abiertas.Evaluarte.locator("[data-bajar]").click();
  const buffer = readFileSync(await (await bajada).path());
  await miAvance(termina);
  await Promise.all([termina.waitForEvent("load"), termina.locator("[data-subir]").setInputFiles({ name: "avance.json", mimeType: "application/json", buffer })]);
  await ver(termina, "la pestaña vieja, con el respaldo de quien ya había cumplido", 15);
  assert.deepEqual(await leer(termina, COMBINADA), marca, `${donde}: gana la más vieja`);

  assert.deepEqual(errores, [], donde);
  await cerrar(...Object.values(abiertas), rinde, termina, uno, otro);
  console.log(`ok el aprobado combinado se conserva al ampliar la evaluación (${donde})`);
}
