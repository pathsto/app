// Lo guardado de una evaluación que decía cubrir el tramo entero y cubría las clases 1 a 7 (docs/evaluacion.md, «Una evaluación
// que decía cubrir de más»). Arma cuatro sitios ficticios, con la evaluación de las clases 1 a 7, de 1 a 10, de las 15 y de las 15 con versiones, y
// los da en la misma dirección: se cambia de uno a otro, como cuando se publica. Los datos son inventados.
// No es un .test.mjs porque arma el sitio, y dos armados a la vez se pisan. Uso: node tools/probar-alcance.mjs [motor]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createReadStream, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { chromium, webkit } from "playwright";
import { raiz } from "./carrera.mjs";
import { apiFalsa } from "./fixtures/api-falsa.mjs";
import { AMBITO, ampliarConVersiones, caminoConAgentes, HASTA_7, LAS_15, TRAMO } from "./fixtures/seguridad-agentes.mjs";
import { archivoServido } from "./servido.mjs";

const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const RUTA = `${AMBITO}/tramos/${TRAMO}/`, CLAVE = `gufa:${AMBITO}:${TRAMO}/evaluacion`, MARCA = `${CLAVE}:aprobada`, CASOS = `${CLAVE}:intentos`;
const AHORA = Date.now(), hace = (dias) => new Date(AHORA - dias * 86_400_000).toISOString();
const HASTA_10 = LAS_15.slice(0, 10);
const TEXTOS = {
  "": { nota: /^Esta evaluación cubre solo las clases 1 a (7|10): aprobarlas no aprueba el tramo entero\./, historica: "Aprobado para vos · Se evaluaron las clases 1 a 7", hasta10: "Aprobado para vos · Se evaluaron las clases 1 a 10", version: "Prueba aprobada\u00a0· clases 1 a 7. Lo que se sumó después no está evaluado. Si querés, podés hacer la prueba actual.", falta: "Prueba aprobada\u00a0· clases 1 a 7. Se conserva, pero lo que se sumó después no está evaluado: para aprobar el tramo, también tenés que aprobar la prueba actual.", explica: "Se corrigió un error: la página decía que esta evaluación cubría todo el tramo, pero cubría las clases 1 a 7. Tu aprobado sigue valiendo, y también lo que habilita. No tenés que volver a rendir nada para conservarlo. Las clases 8 a 15 no entraron en la evaluación.", clases: (r) => `Clases ${r}: aprobadas para vos.`, entero: "El tramo cuenta como aprobado para vos. No quedó registrado qué clases cubría la evaluación que hiciste, así que puede haber clases sin evaluar." },
  "/en": { nota: /^This assessment covers only classes 1 to (7|10):/, historica: "Passed for you · Classes 1 to 7 were assessed", hasta10: "Passed for you · Classes 1 to 10 were assessed", version: "Test passed\u00a0· classes 1 to 7. What was added later hasn’t been assessed. You can take the current test if you like.", falta: "Test passed\u00a0· classes 1 to 7. It’s kept, but what was added later hasn’t been assessed: to pass the stage, you also need to pass the current test.", explica: "A mistake was fixed: the page said this assessment covered the whole stage, but it covered classes 1 to 7. Your pass still counts, and so does everything it opens up. You don’t have to take anything again to keep it. Classes 8 to 15 weren’t part of the assessment.", clases: (r) => `Classes ${r.replace("a", "to")}: passed for you.`, entero: "The stage counts as passed for you. There’s no record of which classes your assessment covered, so some classes may not have been assessed." },
};

const tmp = mkdtempSync(join(raiz, "site", "dist-prueba-"));
try {
  const sitios = {};
  for (const [nombre, clases] of [["corregida", HASTA_7], ["intermedia", HASTA_10], ["ampliada", LAS_15], ["versiones", HASTA_7]]) {
    const camino = join(tmp, nombre);
    caminoConAgentes(camino, clases);
    if (nombre === "versiones") assert.deepEqual(ampliarConVersiones(camino).versiones.map((v) => v.clases), [HASTA_7, LAS_15]);
    // Lo que la app sabe de cada una: la de 1 a 10 ya publicada sin versiones, y la ampliación de la que las tiene.
    const programas = join(tmp, `${nombre}.json`);
    writeFileSync(programas, JSON.stringify(nombre === "versiones" ? { [`${AMBITO}/${TRAMO}`]: [{ de: "1", a: "2", ambito: AMBITO, hasta: "2000-01-01T00:00:00Z", evaluadas: HASTA_7, clases: {} }] } : { publicadas: { [`${AMBITO}/${TRAMO}`]: nombre === "ampliada" ? LAS_15 : clases } }));
    const env = { ...process.env, CONTENT_DIR: camino, BASES: "tools/ejemplo-base", CAPSULAS: "", ATAJOS: "", PROGRAMAS_HISTORICOS: programas };
    for (const v of ["CAMINOS", "CARRERAS"]) delete env[v];
    execFileSync("npm", ["run", "build", "-w", "site", "--", "--outDir", (sitios[nombre] = join(tmp, `dist-${nombre}`))], { cwd: raiz, env, stdio: ["ignore", "pipe", "pipe"] });
  }
  let sitio = sitios.corregida;
  const srv = createServer((req, res) => {
    const archivo = archivoServido(sitio, req.url.replace(/^([^?#]*\/)(?=[?#]|$)/, "$1index.html"));
    if (!archivo) return res.writeHead(404).end();
    res.writeHead(200, { "content-type": TIPOS[extname(archivo)] ?? "application/octet-stream", "cache-control": "no-store" });
    createReadStream(archivo).pipe(res);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    for (const motor of process.argv[2] ? [{ chromium, webkit }[process.argv[2]]] : [chromium, webkit]) {
      const navegador = await motor.launch();
      try {
        for (const pre of ["", "/en"]) await probar(navegador, base, pre, (nombre) => (nombre ? (sitio = sitios[nombre]) : sitio !== sitios.ampliada && sitio !== sitios.versiones), `${motor.name()} ${pre || "/es"}`);
      } finally {
        await navegador.close();
      }
    }
  } finally {
    srv.close();
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

async function probar(navegador, base, pre, publicar, donde) {
  const t = TEXTOS[pre], errores = [], atender = apiFalsa(base);
  const leer = (page) => page.evaluate((c) => Object.fromEntries(Object.keys(localStorage).filter((k) => k.startsWith(c)).sort().map((k) => [k, JSON.parse(localStorage.getItem(k))])), CLAVE);
  const poner = (page, datos) => page.evaluate((datos) => { for (const [k, v] of Object.entries(datos)) localStorage.setItem(k, JSON.stringify(v)); }, datos);
  const abrir = async (datos = {}) => {
    const contexto = await navegador.newContext({ viewport: { width: 390, height: 800 }, acceptDownloads: true });
    await contexto.route("**/*", atender);
    const page = await contexto.newPage();
    page.setDefaultTimeout(20_000);
    page.on("pageerror", (e) => errores.push(`${donde}: ${e.message}`));
    await page.goto(`${base}${pre}/`);
    await poner(page, datos);
    return page;
  };
  const cerrar = (...paginas) => Promise.all(paginas.map((p) => p.context().close()));
  /** Lo que se ve en la evaluación, la página del camino y Mi avance. La del camino va primero y no escribe nada. */
  const ver = async (page, caso, { evaluacion, ok, estado, explica = false, cerrado = !ok, conservaElTramo = explica }) => {
    const que = `${donde}, ${caso}`, antes = await leer(page);
    await page.goto(`${base}${pre}/${AMBITO}/`);
    const enElCamino = page.locator(`.gufa-camino-tramo[data-tramo="${TRAMO}"] .gufa-camino-tramo-hecho`);
    await enElCamino.waitFor({ state: "attached" });
    assert.equal(await enElCamino.isVisible(), estado === "aprobada", `${que}: la página del camino`);
    assert.deepEqual(await leer(page), antes, `${que}: la página del camino no guarda nada`);
    await page.goto(`${base}${pre}/${RUTA}evaluarte/`);
    const caja = page.locator("#evaluarte-estado");
    await caja.waitFor({ state: "visible" });
    const dice = await caja.textContent();
    if (evaluacion instanceof RegExp) assert.match(dice, evaluacion, que);
    else assert.equal(dice, evaluacion, que);
    assert.equal(await caja.evaluate((x) => x.classList.contains("ok")), ok, `${que}: ${dice}`);
    // La nota de que aprobar esas clases no aprueba el tramo: está si la evaluación no cubre todas, y no la ve quien ya lo tiene aprobado.
    const nota = page.locator("#regla .gufa-tramo"), hay = await nota.count();
    if (hay) assert.match(await nota.textContent(), t.nota, que);
    assert.equal(hay === 1 && (await nota.isVisible()), publicar() && !conservaElTramo, `${que}: la nota`);
    await page.goto(`${base}${pre}/mi-avance/`);
    await page.waitForFunction(() => !document.querySelector(".gufa-cuadro.cargando"));
    const cuadro = page.locator(`.gufa-cuadro[data-id="${TRAMO}"]`).first(), etiqueta = await cuadro.getAttribute("aria-label");
    assert.ok(await cuadro.evaluate((x, e) => x.classList.contains(e), estado), `${que}: ${estado}: ${etiqueta}`);
    const lista = await page.locator(`.gufa-avance-lista li[data-id="${TRAMO}"] [data-estado]`).first().textContent();
    for (const texto of [etiqueta, lista]) {
      assert.equal(texto.includes(`${t.historica}. ${t.explica}`), explica, `${que}: ${texto}`);
      assert.ok(!/\.\./.test(texto), `${que}: ${texto}`);
    }
    // Lo que habilita, y que ninguna clase queda como hecha.
    assert.equal(await page.locator('.gufa-cuadro[data-id="contar"]').first().evaluate((x) => x.classList.contains("bloqueada")), cerrado, `${que}: lo que habilita`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${que}: Mi avance se desborda`);
    assert.deepEqual(await page.evaluate(() => Object.keys(localStorage).filter((k) => /seguridad-agentes\/\d\d$/.test(k))), [], `${que}: marcó clases como hechas`);
    return lista;
  };

  // Lo que guardó la versión que decía cubrir todo.
  publicar("corregida");
  const page = await abrir();
  await page.goto(`${base}${pre}/${RUTA}evaluarte/`);
  const regla = JSON.parse(await page.locator("[data-evaluacion-datos]").textContent()).regla;
  assert.deepEqual(regla.clases, HASTA_7);
  const casillas = Object.fromEntries(regla.criterios.flatMap((c) => c.logrado).map((n) => [n, "porque sí"])), [{ caso, variante }] = regla.pares;
  const vf = (dias, aprobado, cubre = "todo") => ({ fecha: hace(dias), puntaje: aprobado ? 28 : 0, total: 28, aprueba: 23, criterios: 7, minimo: 2, aprobado, ...(cubre ? { cubre } : {}) });
  const casos = (a, b, cubre = "todo") => ({ intentos: [[caso, a], [variante, b]].map(([c, dias]) => ({ id: `${c}-${dias}`, caso: c, fecha: hace(dias), casillas, confianza: [], ...(cubre ? { cubre } : {}) })) });
  const marcaDe = ({ aprobado: _, ...prueba }, dias) => ({ marcas: [{ fecha: hace(dias), prueba }] });
  const falta = pre ? /^To pass classes 1 to (7|10|15)/ : /^Para aprobar las clases 1 a (7|10|15)/;

  const A = { [CLAVE]: { intentos: [vf(9, false)] } }, B = { [CLAVE]: { intentos: [vf(9, true)] } };
  const D = { [CLAVE]: { intentos: [vf(9, true)] }, [CASOS]: casos(9, 8) }, C = { ...D, [MARCA]: marcaDe(D[CLAVE].intentos[0], 8) };
  const historica = { evaluacion: t.historica, ok: true, estado: "aprobada", explica: true };
  const sinAprobar = { evaluacion: falta, ok: false };

  // c. Con la aprobación del tramo guardada. Se lee dos veces, y después con la evaluación ampliada: dice lo mismo y no escribe nada.
  const c = await abrir(C);
  for (const cual of ["corregida", "corregida", "ampliada", "ampliada"]) {
    publicar(cual);
    await ver(c, `c, ${cual}`, historica);
    assert.deepEqual(await leer(c), C, `${donde}, c, ${cual}: lo guardado cambió`);
  }
  // La primera lectura con la ampliada. Y aunque ya no estén los intentos.
  for (const [caso, datos] of [["c, primera lectura con la ampliada", C], ["c, solo la aprobación", { [MARCA]: C[MARCA] }]]) {
    const p = await abrir(datos);
    await ver(p, caso, historica);
    await cerrar(p);
  }

  // d. Con todo hecho y sin esa aprobación: las clases 1 a 7, y el tramo en curso. No se guarda una aprobación del tramo entero.
  publicar("corregida");
  const d = await abrir(D), deLas7 = { [MARCA]: { marcas: [{ ...C[MARCA].marcas[0], clases: HASTA_7 }] } };
  const parcial = { evaluacion: t.clases("1 a 7"), ok: true, estado: "en-curso", cerrado: true };
  for (const vez of ["", ", otra vez"]) {
    await ver(d, `d${vez}`, parcial);
    assert.deepEqual(await leer(d), { ...D, ...deLas7 }, `${donde}, d${vez}: solo se suma la aprobación de las clases 1 a 7`);
  }
  // Con la ampliada, lo de antes no la aprueba: ni con la aprobación de 1 a 7, ni en la primera lectura, ni en una pestaña vieja
  // que guarda después, ni con casos que no dicen qué cubrían.
  publicar("ampliada");
  const tarde = { [CLAVE]: { intentos: [vf(9, true), vf(0.02, true)] }, [CASOS]: { intentos: [...casos(9, 8).intentos, ...casos(3, 0.01, null).intentos] } };
  for (const [caso, datos] of [["d, ampliada", { ...D, ...deLas7 }], ["d, primera lectura con la ampliada", D], ["una pestaña vieja", { ...tarde, ...deLas7 }], ["una pestaña vieja, sin aprobación", tarde]]) {
    const p = await abrir(datos);
    for (const vez of ["", ", otra vez"]) {
      await ver(p, caso + vez, { ...sinAprobar, estado: "en-curso" });
      assert.deepEqual(await leer(p), datos, `${donde}, ${caso}${vez}: no se guarda nada`);
    }
    await cerrar(p);
  }

  // a y b. Lo que hizo sigue contando para las clases 1 a 7, y con la ampliada sigue en curso.
  const a = await abrir(A), b = await abrir(B);
  publicar("corregida");
  await ver(a, "a", { ...sinAprobar, estado: "disponible" });
  await ver(b, "b", { ...sinAprobar, estado: "en-curso" });
  const pide = async (p) => (await p.goto(`${base}${pre}/${RUTA}evaluarte/`), p.locator("#evaluarte-estado li").count());
  assert.deepEqual([await pide(a), await pide(b)], [2, 1], `${donde}: a debe la prueba y los casos; b, solo los casos`);
  publicar("ampliada");
  await ver(b, "b, ampliada", { ...sinAprobar, estado: "en-curso" });
  assert.equal(await pide(b), 2, `${donde}: la prueba de 1 a 7 no aprueba la de las 15`);
  assert.deepEqual([await leer(a), await leer(b)], [A, B], `${donde}: a y b: lo guardado cambió`);

  // Una aprobación genuina de la ampliada, con la prueba rendida en la página. También con la histórica, que queda guardada al lado.
  const rendir = async (p) => {
    await p.goto(`${base}${pre}/${RUTA}evaluacion/`);
    await p.locator("#vf.listo").waitFor({ state: "attached" });
    for (const li of await p.locator(".gufa-vf-afirmacion:visible").all()) await li.locator(`input[value="${await li.getAttribute("data-correcta")}"]`).check();
    await p.locator("#vf-corregir").click();
    await p.locator("#vf-resultado").waitFor({ state: "visible" });
  };
  const nuevos = casos(2, 1, LAS_15), genuina = { evaluacion: t.clases("1 a 15"), ok: true, estado: "aprobada" };
  const g = await abrir({ [CASOS]: nuevos }), h = await abrir({ ...C, [CASOS]: { intentos: [...C[CASOS].intentos, ...nuevos.intentos] } });
  for (const [p, caso, viejas] of [[g, "genuina", []], [h, "genuina, con la histórica", C[MARCA].marcas]]) {
    await rendir(p);
    await ver(p, caso, genuina);
    const { marcas } = (await leer(p))[MARCA], nueva = marcas.filter((m) => m.clases);
    assert.deepEqual(marcas.filter((m) => !m.clases), viejas, `${donde}, ${caso}: la histórica no cambia`);
    assert.deepEqual(nueva.map((m) => [m.clases, m.prueba.cubre]), [[LAS_15, LAS_15]], `${donde}, ${caso}: una sola nueva, con sus clases`);
  }
  // Rindió solo la prueba nueva, con los casos de antes: no alcanza.
  const mezcla = await abrir({ [CASOS]: casos(9, 8) });
  await rendir(mezcla);
  await ver(mezcla, "la prueba nueva con los casos de antes", { ...sinAprobar, estado: "en-curso" });
  assert.equal((await leer(mezcla))[MARCA], undefined);
  await cerrar(page, a, b, d, h, mezcla);

  // La histórica y una aprobación de las clases 1 a 10: las páginas dicen 1 a 10, con esa evaluación y después de ampliarla.
  const de10 = { [MARCA]: { marcas: [...C[MARCA].marcas, { ...C[MARCA].marcas[0], clases: HASTA_10, prueba: { ...C[MARCA].marcas[0].prueba, cubre: HASTA_10 } }] } }, i = await abrir(de10);
  const deLas10 = t.version.replace("7", "10");
  for (const [cual, evaluacion] of [["intermedia", new RegExp(`^${t.clases("1 a 10")}`)], ["ampliada", t.hasta10]]) {
    publicar(cual);
    const lista = await ver(i, `con una de 1 a 10, ${cual}`, { evaluacion, ok: true, estado: "aprobada", conservaElTramo: true });
    // Ampliada, el aviso de la prueba dice las mismas clases, y no las de la histórica.
    if (cual === "intermedia") assert.equal(lista.trim(), `${t.hasta10}.`, donde);
    else assert.ok(lista.trim().startsWith(`${t.hasta10}. ${deLas10}`), `${donde}: ${lista}`);
    assert.deepEqual(await leer(i), de10);
  }
  // d con la intermedia: no la aprueba. Un intento que no dice qué cubría se guarda en la aprobación sin decirlo.
  const s = await abrir({ [CLAVE]: { intentos: [vf(9, true, null)] }, [CASOS]: casos(9, 8) });
  publicar("intermedia");
  await ver(s, "d, intermedia", { ...sinAprobar, estado: "en-curso" });
  publicar("corregida");
  await ver(s, "un intento que no dice qué cubría", parcial);
  const suya = (await leer(s))[MARCA].marcas;
  assert.deepEqual([suya.length, suya[0].clases, "cubre" in suya[0].prueba], [1, HASTA_7, false], donde);
  await cerrar(i, s);

  // Una aprobación del tramo que no trae aquella prueba, o que salió de intentos que no cubrían lo mismo: se conserva, sin decir qué clases se evaluaron, y no vale para la ampliada.
  for (const [caso, prueba, mas, clases] of [["sin prueba", undefined], ["con otra prueba", { ...C[MARCA].marcas[0].prueba, total: 40 }], ["sin comprobar", C[MARCA].marcas[0].prueba, { sinCubre: true }], ["sin comprobar, y otra que nombra clases", C[MARCA].marcas[0].prueba, { sinCubre: true }, HASTA_7]]) {
    const una = { fecha: hace(8), ...(prueba ? { prueba } : {}), ...mas }, datos = { [MARCA]: { marcas: [una, ...(clases ? [{ ...una, clases }] : [])] } }, p = await abrir(datos);
    for (const cual of ["corregida", "intermedia", "ampliada"]) {
      publicar(cual);
      const lista = await ver(p, `${caso}, ${cual}`, { evaluacion: t.entero, ok: true, estado: "aprobada", conservaElTramo: true });
      assert.ok(!/1 (a|to) (7|10|15)/.test(lista), `${donde}, ${caso}: ${lista}`);
      assert.deepEqual(await leer(p), datos);
    }
    await cerrar(p);
  }

  // La ampliada, con versiones. Lo de antes cuenta como de la primera: las clases 1 a 7, y las páginas dicen qué cubría la prueba. No
  // aprueba las 15. En d se guarda la aprobación de las clases 1 a 7, que es lo que esa versión pedía.
  publicar("versiones");
  for (const [caso, datos, espera, queda] of [["c", C, historica, C], ["d", D, { ...sinAprobar, estado: "en-curso" }, { ...D, ...deLas7 }], ["d, ya leída", { ...D, ...deLas7 }, { ...sinAprobar, estado: "en-curso" }, { ...D, ...deLas7 }], ["d, sin los intentos", deLas7, { ...sinAprobar, estado: "en-curso" }, deLas7]]) {
    const p = await abrir(datos);
    for (const vez of ["", ", otra vez"]) {
      const lista = await ver(p, `versiones, ${caso}${vez}`, espera);
      const aviso = caso === "c" ? t.version : t.falta;
      assert.ok(lista.includes(aviso), `${donde}, versiones, ${caso}: ${lista}`);
      assert.deepEqual(await leer(p), queda, `${donde}, versiones, ${caso}${vez}`);
    }
    await p.goto(`${base}${pre}/${RUTA}evaluarte/`);
    assert.ok((await p.locator("#vf-version").textContent()).startsWith(caso === "c" ? t.version : t.falta), `${donde}, versiones, ${caso}: la evaluación`);
    await cerrar(p);
  }

  // El respaldo de c, en otro navegador con la ampliada: llega igual y se lee igual. La llave, en uno que ya aprobó la ampliada:
  // quedan las dos aprobaciones y se ve la genuina.
  publicar("ampliada");
  await c.goto(`${base}${pre}/mi-avance/`);
  const bajada = c.waitForEvent("download");
  await c.locator("[data-bajar]").click();
  const buffer = readFileSync(await (await bajada).path()), r = await abrir();
  await r.goto(`${base}${pre}/mi-avance/`);
  await Promise.all([r.waitForEvent("load"), r.locator("[data-subir]").setInputFiles({ name: "avance.json", mimeType: "application/json", buffer })]);
  assert.deepEqual(await leer(r), C, `${donde}: el respaldo lleva lo guardado sin cambios`);
  await ver(r, "respaldo", historica);
  assert.deepEqual(await leer(r), C, `${donde}: el respaldo, después de leerlo`);
  await c.locator("[data-crear]").click();
  await c.locator("[data-a-la-vista]").waitFor({ state: "visible" });
  const link = await c.locator("[data-link]").inputValue();
  await g.goto(`${base}${pre}/mi-avance/`);
  await g.locator("#recuperar-link").fill(link);
  await Promise.all([g.waitForEvent("load"), g.locator("#recuperar-link").press("Enter")]);
  await ver(g, "sincronización tardía", genuina);
  const juntas = (await leer(g))[MARCA].marcas;
  assert.deepEqual(juntas.map((m) => m.clases ?? null), [null, LAS_15], `${donde}: las dos aprobaciones`);
  assert.deepEqual(juntas[0], C[MARCA].marcas[0], `${donde}: la histórica llega como estaba`);

  assert.deepEqual(errores, [], donde);
  await cerrar(c, g, r);
  console.log(`ok lo que cubría la evaluación de antes (${donde})`);
}
