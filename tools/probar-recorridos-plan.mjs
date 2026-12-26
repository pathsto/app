// Prueba en Chromium y WebKit de los dos recorridos de cualquier atajo con recorrido rápido (docs/atajos.md), con lo que dice su
// atajo.json: probar-recorridos.mjs mira cada detalle con el atajo de ejemplo; esta sirve también para uno de verdad. Las cuentas
// se hacen acá, sin site/src/lib/plan-atajo.ts, para no comparar el sitio con su propio cálculo.
// Uso: node tools/probar-recorridos-plan.mjs <carpeta del sitio armado> <carpeta del atajo> [motor] [idioma] [ancho]
import assert from "node:assert/strict";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { chromium, webkit } from "playwright";

const [DIST, ATAJO] = process.argv.slice(2, 4).map((p) => resolve(p));
const [soloMotor, soloIdioma, soloAncho] = process.argv.slice(4);
const leer = (archivo) => readFileSync(join(ATAJO, archivo), "utf8");
const plan = JSON.parse(leer("atajo.json"));
const enIngles = JSON.parse(leer("atajo.en.json"));

const lecciones = plan.etapas.flatMap((e) => e.lecciones.map((l) => {
  const nn = String(l.numero).padStart(2, "0");
  return { ...l, etapa: e.id, nn, id: `${e.id}/${nn}`, en: enIngles.etapas[e.id].lecciones[l.numero] };
}));
const ids = (lista) => lista.map((l) => l.id);
const de = {
  completo: lecciones.filter((l) => !l.optativa && !l.grupo_eleccion),
  rapido: lecciones.filter((l) => l.rapida && !l.grupo_eleccion),
};
const cierres = lecciones.filter((l) => l.grupo_eleccion);
const suCierre = cierres.filter((l) => l.rapida);
assert.equal(suCierre.length, 1, "esta prueba espera un solo cierre en el rápido");
const fuera = lecciones.filter((l) => !l.rapida);
const sumar = (xs) => xs.reduce((n, x) => n + x, 0);
const minutos = {
  completo: sumar(de.completo.map((l) => l.minutos)) + Math.max(...cierres.map((l) => l.minutos)),
  rapido: sumar([...de.rapido, ...suCierre].map((l) => l.minutos + (l.preparacion?.minutos ?? 0))),
};
const cuantas = { completo: de.completo.length + 1, rapido: de.rapido.length + 1 };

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

let fallas = 0;
let hechos = 0;
for (const motor of [chromium, webkit].filter((m) => !soloMotor || m.name() === soloMotor)) {
  const navegador = await motor.launch();
  for (const idioma of ["es", "en"].filter((x) => !soloIdioma || x === soloIdioma)) {
    for (const ancho of [390, 1440].filter((x) => !soloAncho || x === Number(soloAncho))) {
      for (const [nombre, punto] of Object.entries(PUNTOS())) {
        const contexto = await navegador.newContext({ viewport: { width: ancho, height: 800 } });
        const page = await contexto.newPage();
        page.setDefaultTimeout(20_000);
        hechos++;
        const errores = [];
        page.on("pageerror", (e) => errores.push(e.message));
        try {
          await punto(ayudas(page, idioma));
          assert.deepEqual(errores, []);
          console.log(`ok ${motor.name()} ${idioma} ${ancho}px: ${nombre}`);
        } catch (e) {
          fallas++;
          console.log(`FALLA ${motor.name()} ${idioma} ${ancho}px: ${nombre}\n${e.stack}`);
        }
        await contexto.close();
      }
    }
  }
  await navegador.close();
}
srv.close();
if (!hechos) console.log("FALLA: con esos filtros no se probó nada (chromium o webkit; es o en; 390 o 1440)");
process.exitCode = fallas || !hechos ? 1 : 0;

function ayudas(page, idioma) {
  const inicio = `${idioma === "en" ? "/en" : ""}/atajos/${plan.id}/`;
  const textos = JSON.parse(readFileSync(new URL(`../site/src/textos/${idioma}.json`, import.meta.url), "utf8"));
  /** Un texto de la interfaz, con su singular o plural y sus datos. */
  const t = (clave, datos = {}) => {
    let x = clave.split(".").reduce((o, k) => o[k], textos);
    if (typeof x === "object") x = datos.n === 1 ? x.one : x.other;
    return Object.entries(datos).reduce((s, [k, v]) => s.replaceAll(`{${k}}`, v), x);
  };
  const titulo = (l) => (idioma === "en" ? l.en.titulo : l.titulo);
  /** La dirección de una lección: un cierre tiene su página; las demás, su lugar en la de la etapa. */
  const url = (l) => (l.grupo_eleccion ? `${inicio}${l.id}/` : `${inicio}${l.etapa}/#c-${l.nn}`);
  const avance = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => !k.startsWith("gufa-recorrido-")).sort()));
  /** Empieza de cero con estas lecciones hechas, y con un recorrido elegido en el plan, como lo hace una persona. */
  const con = async (hechas, cual = "completo", mas = {}) => {
    await page.goto(base + inicio);
    await page.evaluate(([curso, hechas, mas]) => {
      localStorage.clear();
      for (const id of hechas) localStorage.setItem(`gufa:${curso}:${id}`, JSON.stringify({ completos: ["leida"], fechas: { leida: new Date().toISOString() } }));
      for (const [k, v] of Object.entries(mas)) localStorage.setItem(k, v);
    }, [plan.id, hechas, mas]);
    await page.reload();
    if (cual === "rapido") await page.locator("[name=recorrido][value=rapido]").check();
  };
  const elegir = (cual) => page.locator(`[name=recorrido][value=${cual}]`).check();
  const elegido = () => page.locator("[name=recorrido]:checked").getAttribute("value");
  const visibles = (selector) => page.locator(`${selector}:visible`);
  const filas = () => visibles(".fila").evaluateAll((lis) => lis.map((li) => li.dataset.id).sort());
  const relativa = (a) => a.evaluate((x) => { const u = new URL(x.href); return u.pathname + u.hash; });
  const horas = (min) => Math.round(min / 60);
  const tiempo = (min) => (min < 60 ? t("recorridos.minutos", { n: min < 10 ? min : Math.round(min / 5) * 5 }) : t("recorridos.horas", { n: horas(min) }));
  return { page, idioma, inicio, t, titulo, url, avance, con, elegir, elegido, visibles, filas, relativa, tiempo };
}

function PUNTOS() {
  return {
    async "1. pasar de un recorrido al otro sin perder avance, y recordarlo"({ page, avance, con, elegir, elegido, filas }) {
      // Con avance de las dos clases, una respuesta a medio hacer y el lugar donde quedó.
      const hechas = [de.rapido[0].id, fuera[0].id, cierres.find((l) => !l.rapida).id];
      const amedias = de.rapido[1].id;
      await con(hechas, "completo", {
        [`gufa:${plan.id}:${amedias}`]: JSON.stringify({ completos: [], respuestas: { x: { texto: "a medias" } } }),
        [`gufa-lugar-${plan.id}`]: JSON.stringify({ id: amedias, seccion: "lectura" }),
      });
      const antes = await avance();
      assert.equal(await elegido(), "completo");
      for (const cual of ["rapido", "completo", "rapido"]) {
        await elegir(cual);
        const esperadas = cual === "rapido" ? ids(lecciones.filter((l) => l.rapida)) : ids(lecciones);
        assert.deepEqual(await filas(), esperadas.sort());
        assert.equal(await avance(), antes, `al pasar al ${cual}`);
        await page.reload();
        assert.equal(await elegido(), cual, "sigue al recargar");
        assert.deepEqual(await filas(), esperadas.sort());
        assert.equal(await avance(), antes, `al recargar en el ${cual}`);
        // Lo hecho se sigue viendo como hecho.
        for (const id of hechas.filter((id) => esperadas.includes(id))) assert.ok(await page.locator(`.fila[data-id="${id}"] .num.ok`).isVisible(), id);
      }
    },

    async "2. enlaces directos a cada lección y a los cierres"({ page, t, url, avance, con, titulo, visibles }) {
      const destinos = [de.rapido.at(-1), de.rapido.find((l) => l.preparacion), de.completo.find((l) => !l.rapida), lecciones.find((l) => l.optativa), ...cierres].filter(Boolean);
      for (const cual of ["completo", "rapido"]) {
        await con([], cual);
        const antes = await avance();
        for (const l of destinos) {
          const caso = `${cual}, ${l.id}`;
          await page.goto("about:blank");
          await page.goto(base + url(l));
          const cabeza = l.grupo_eleccion ? page.locator("h1") : page.locator(`#c-${l.nn}-titulo`);
          assert.ok((await cabeza.innerText()).replaceAll("\u00a0", " ").includes(titulo(l)), caso);
          await page.waitForFunction((x) => { const { top } = x.getBoundingClientRect(); return top >= 0 && top < innerHeight; }, await cabeza.elementHandle());
          const aviso = visibles(l.grupo_eleccion ? "#cap-inicio" : `#c-${l.nn}`).getByText(t("recorridos.afuera"));
          assert.equal(await aviso.isVisible(), cual === "rapido" && !l.rapida, `${caso}: el aviso de que es de afuera`);
          assert.equal(await page.evaluate(() => document.documentElement.dataset.recorrido ?? "completo"), cual, caso);
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${caso}: desborde`);
        }
        // El enlace de antes a un cierre, dentro de su etapa, lleva a su página.
        for (const l of cierres) {
          await page.goto("about:blank");
          await page.goto(`${base}${url(l).replace(/\/\d+\/$/, "/")}#c-${l.nn}`);
          await page.waitForURL(base + url(l));
        }
        assert.equal((await avance()).includes("leida"), antes.includes("leida"), "abrir una lección no la da por hecha");
      }
    },

    async "3. «Siguiente», «Anterior» y «Seguir»"({ page, inicio, url, con, visibles, relativa }) {
      for (const cual of ["rapido", "completo"]) {
        const suyas = de[cual];
        const alFinal = cual === "rapido" ? url(suCierre[0]) : `${inicio}#eleccion-${cierres[0].grupo_eleccion}`;
        // «Seguir», con cada tramo del recorrido hecho.
        await con([], cual);
        for (let i = 0; i <= suyas.length; i++) {
          await page.evaluate(([curso, ids]) => { for (const id of ids) localStorage.setItem(`gufa:${curso}:${id}`, JSON.stringify({ completos: ["leida"], fechas: { leida: new Date().toISOString() } })); }, [plan.id, ids(suyas.slice(0, i))]);
          await page.reload();
          assert.equal(await relativa(page.locator("[data-seguir]")), i < suyas.length ? url(suyas[i]) : alFinal, `${cual}: «Seguir» con ${i} hechas`);
        }
        await con([], cual);
        for (const e of plan.etapas) {
          await page.goto(`${base}${inicio}${e.id}/`);
          const deLaEtapa = suyas.filter((l) => l.etapa === e.id);
          // Lo que sigue a la última de la etapa: la primera de la próxima etapa con lecciones, o el cierre.
          const despues = suyas.find((l) => plan.etapas.findIndex((x) => x.id === l.etapa) > plan.etapas.indexOf(e));
          const alSalir = !despues ? alFinal : cual === "rapido" ? url(despues) : `${inicio}${despues.etapa}/`;
          for (const [i, l] of deLaEtapa.entries()) {
            const sig = visibles(`#c-${l.nn} .cap-siguiente`);
            assert.equal(await sig.count(), 1, `${cual}, ${l.id}: un solo «Siguiente»`);
            assert.equal(await relativa(sig), deLaEtapa[i + 1] ? url(deLaEtapa[i + 1]) : despues ? `${inicio}${e.id}/#cap-fin` : alFinal, `${cual}: después de ${l.id}`);
          }
          assert.deepEqual(await visibles("#cap-fin .seguir").evaluateAll((as) => as.map((a) => { const u = new URL(a.href); return u.pathname + u.hash; })), [alSalir], `${cual}: al terminar ${e.id}`);
          const previas = plan.etapas.slice(0, plan.etapas.indexOf(e)).filter((x) => cual === "completo" || suyas.some((l) => l.etapa === x.id));
          const antes = previas.at(-1);
          const va = !antes ? [] : [cual === "completo" ? `${inicio}${antes.id}/` : url(suyas.find((l) => l.etapa === antes.id))];
          assert.deepEqual(await visibles("#cap-fin .acciones a").filter({ hasText: "←" }).evaluateAll((as) => as.map((a) => { const u = new URL(a.href); return u.pathname + u.hash; })), va, `${cual}: «Anterior» de ${e.id}`);
        }
      }
      // De punta a punta por el rápido, tocando: cada toque lleva a la próxima suya y, al terminar una etapa, a su final.
      await con([], "rapido");
      await page.locator("[data-seguir]").click();
      for (const [i, l] of de.rapido.entries()) {
        await page.waitForURL(base + url(l));
        await visibles(`#c-${l.nn} .cap-siguiente`).click();
        const sigue = de.rapido[i + 1];
        if (!sigue || sigue.etapa === l.etapa) continue;
        await page.waitForURL(`${base}${inicio}${l.etapa}/#cap-fin`);
        await visibles("#cap-fin .seguir").click();
      }
      await page.waitForURL(base + url(suCierre[0]));
    },

    async "4. las preparaciones, en su idioma y con su tiempo"({ page, idioma, t, titulo, url, con, elegido, inicio }) {
      const conPreparacion = lecciones.filter((l) => l.preparacion);
      assert.ok(conPreparacion.length);
      const plano = (x) => x.replace(/`|\*\*|\s+/g, (y) => (/\s/.test(y) ? " " : "")).trim();
      for (const l of conPreparacion) {
        const viene = lecciones.find((x) => x.id === l.preparacion.de);
        const preparacion = page.locator(`#c-${l.nn} .cap-preparacion`);
        await con([], "rapido");
        await page.goto(base + url(l));
        assert.equal(await preparacion.locator("summary").innerText(), t("recorridos.antes", { min: `${l.preparacion.minutos} min` }));
        const enlace = preparacion.locator("p").first().getByRole("link");
        assert.equal(await enlace.innerText(), titulo(viene));
        assert.equal(await enlace.getAttribute("href"), url(viene));
        // Los párrafos, tal como están en el archivo de ese idioma.
        const markdown = leer(idioma === "en" ? l.preparacion.texto.replace(/\.md$/, ".en.md") : l.preparacion.texto).replace(/^---\n[^]*?\n---\n/, "").replace(/```[^]*?```/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
        const parrafos = markdown.split(/\n\n+/).map((x) => plano(x)).filter((x) => x && !/^(-|>|\d+\.|#)/.test(x));
        assert.ok(parrafos.length, `${l.id}: hay texto para comparar`);
        // WebKit saca de innerText el espacio donde corta el renglón.
        const dice = plano(await preparacion.textContent());
        for (const x of parrafos) assert.ok(dice.includes(x), `${l.id}: falta «${x}» en ${idioma}`);
        assert.equal(await preparacion.locator(".gufa-md").evaluate((x) => (x.closest("[lang]").lang)), idioma);
        // En el completo no está.
        await page.goto(base + inicio);
        await page.locator("[name=recorrido][value=completo]").check();
        assert.equal(await elegido(), "completo");
        await page.goto(base + url(l));
        assert.equal(await preparacion.isVisible(), false);
      }
    },

    async "5. los tiempos y la cantidad de lecciones"({ page, t, con, elegir, tiempo }) {
      await con([]);
      const opcion = (cual) => page.locator("[data-recorridos] label").filter({ has: page.locator(`[value=${cual}]`) }).innerText();
      const arriba = page.locator(".atajo-resumen");
      for (const cual of ["completo", "rapido"]) {
        assert.ok((await opcion(cual)).includes(t(`recorridos.${cual}`, { tiempo: tiempo(minutos[cual]) })), `${cual}: ${await opcion(cual)}`);
        assert.ok((await opcion(cual)).includes(t("recorridos.lecciones", { n: cuantas[cual] })), `${cual}: ${await opcion(cual)}`);
        await elegir(cual);
        const n = String(tiempo(minutos[cual]).match(/\d+/)[0]);
        assert.equal((await arriba.innerText()).match(/\d+/)[0], n, `arriba, en el ${cual}`);
      }
    },

    async "6. los cierres de cada recorrido"({ page, t, con, elegir, visibles, titulo, url, relativa }) {
      await con(ids(de.completo));
      const eleccion = page.locator(`[data-eleccion="${cierres[0].grupo_eleccion}"]`);
      const suyos = () => eleccion.locator(".fila:visible").evaluateAll((lis) => lis.map((li) => li.dataset.id));
      assert.deepEqual(await suyos(), ids(cierres));
      assert.equal(await eleccion.locator("h3").innerText(), t("lecciones.elegir"));
      assert.ok(await eleccion.getByText(t("lecciones.elegirNota")).isVisible());
      assert.ok(await relativa(page.locator("[data-seguir]")).then((x) => x.endsWith(`#eleccion-${cierres[0].grupo_eleccion}`)));
      await elegir("rapido");
      assert.deepEqual(await suyos(), ids(suCierre));
      assert.equal(await eleccion.locator("h3").innerText(), t("recorridos.cierre"));
      assert.equal(await eleccion.getByText(t("lecciones.elegirNota")).isVisible(), false);
      assert.equal(await eleccion.locator(".fila:visible").getByText(t("lecciones.eleccion")).locator("visible=true").count(), 0);
      assert.equal(await relativa(page.locator("[data-seguir]")), url(suCierre[0]));
      // En la página del cierre del rápido no se ofrece otro; en el completo, sí.
      const otros = () => visibles("#cap-fin .acciones a[href*='#eleccion-']").count();
      await page.goto(base + url(suCierre[0]));
      assert.ok((await page.locator("h1").innerText()).replaceAll("\u00a0", " ").includes(titulo(suCierre[0])));
      assert.equal(await otros(), 0);
      await con([]);
      await page.goto(base + url(suCierre[0]));
      assert.equal(await otros(), 1);
    },

    async "7. los contadores, lo hecho de más y el final del rápido"({ page, t, con, elegir }) {
      // Una etapa que solo tiene cierres no está en la lista de etapas, así que no tiene contador.
      const contador = async (e) => (await page.locator(`[data-unidad-leidas="${e.id}"]`).allTextContents()).join();
      // Una del rápido hecha en cada etapa, y una, dos y todas las de afuera.
      const primeras = plan.etapas.flatMap((e) => de.rapido.find((l) => l.etapa === e.id) ?? []);
      const mas = page.locator("[data-ver-todas] + [data-mas-hechas]");
      for (const n of [0, 1, 2, fuera.length].filter((n) => n <= fuera.length)) {
        const hechas = new Set([...ids(primeras), ...ids(fuera.slice(0, n))]);
        await con([...hechas], "rapido");
        for (const e of plan.etapas) {
          const suyas = de.rapido.filter((l) => l.etapa === e.id);
          const dice = suyas.length ? t("capsulas.leidas", { n: suyas.filter((l) => hechas.has(l.id)).length, total: suyas.length }) : "";
          assert.equal(await contador(e), dice, `rápido, ${e.id}, con ${n} de afuera`);
        }
        assert.equal(await mas.isVisible(), n > 0);
        if (n) assert.equal(await mas.innerText(), t("recorridos.masHechas", { n }));
        await elegir("completo");
        for (const e of plan.etapas) {
          const cuentan = lecciones.filter((l) => l.etapa === e.id && ((!l.optativa && !l.grupo_eleccion) || hechas.has(l.id)));
          assert.equal(await contador(e), cuentan.length ? t("capsulas.leidas", { n: cuentan.filter((l) => hechas.has(l.id)).length, total: cuentan.length }) : "", `completo, ${e.id}, con ${n} de afuera`);
        }
        assert.equal(await mas.isVisible(), false);
      }
      // Falta el cierre: todavía no está terminado. Con el cierre, sí, y dice cuánto le falta al completo.
      const despues = page.locator("[data-despues-del-rapido]");
      for (const hechas of [[], ids(de.rapido)]) {
        await con(hechas, "rapido");
        assert.equal(await page.locator("[data-terminado]").isVisible(), false);
        assert.equal(await despues.isVisible(), false);
      }
      await con(ids([...de.rapido, ...suCierre]), "rapido");
      assert.equal(await page.locator("[data-terminado] strong").innerText(), t("recorridos.terminaste"));
      const faltan = de.completo.filter((l) => !l.rapida).length;
      assert.ok(await page.locator("[data-faltan]").isVisible());
      assert.equal(await page.locator("[data-faltan]").innerText(), t("recorridos.faltan", { n: faltan }));
      assert.equal(await page.locator("[data-ya-completo]").isVisible(), false);
      assert.equal(await page.locator("[data-seguir]").isVisible(), false);
      await page.locator("[data-al-completo]").click();
      assert.equal(await page.locator("[data-terminado]").isVisible(), false);
      assert.ok((await page.locator("[data-seguir]").getAttribute("href")).endsWith(de.completo.find((l) => !l.rapida).id.replace("/", "/#c-")));
      // Con los dos terminados no falta nada.
      await con(ids([...de.completo, ...de.rapido, ...suCierre]), "rapido");
      assert.ok(await page.locator("[data-terminado]").isVisible());
      assert.ok(await page.locator("[data-ya-completo]").isVisible());
      assert.equal(await page.locator("[data-faltan]").isVisible(), false);
    },
  };
}
