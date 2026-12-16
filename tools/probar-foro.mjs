// Prueba en navegador del foro, contra el sitio ya compilado con la carrera de ejemplo
// (CONTENT_DIR=tools/ejemplo BASES=tools/ejemplo-base npm run build) y la API de verdad sobre un Postgres de prueba
// (TEST_DATABASE_URL, que se vacía). En cada idioma: la clase no pide nada a la API ni baja el código del foro hasta que
// se abre; sin sesión se lee y se invita a entrar; con sesión se pregunta y se responde, y lo escrito (HTML, links y
// código) se ve como texto, con los links rel="nofollow ugc". Un mensaje oculto por moderación lo dice, y todo lo que se
// toca mide al menos 44 px de alto. La página de la materia abre el foro con #foro y muestra el hilo. Falla si hay
// errores en la consola.
// Uso: TEST_DATABASE_URL=postgres://…/gufa_test node tools/probar-foro.mjs [carpeta del sitio] [carpeta para capturas]
import assert from "node:assert/strict";
import { createReadStream, existsSync, mkdirSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import pg from "pg";
import { chromium } from "playwright";
import { raiz } from "./carrera.mjs";
import { crearApp, COOKIE } from "../api/src/app.ts";
import { migrar } from "../api/src/migrar.ts";
import { leerConfig } from "../api/src/tipos.ts";
import { sha256 } from "../api/src/cripto.ts";

const url = process.env.TEST_DATABASE_URL;
if (!url) {
  console.error("Falta TEST_DATABASE_URL (se vacía)");
  process.exit(1);
}
const DIST = resolve(process.argv[2] ?? join(raiz, "site/dist"));
const CAPTURAS = process.argv[3] ? resolve(process.argv[3]) : null;
if (CAPTURAS) mkdirSync(CAPTURAS, { recursive: true });
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };

const limpio = new pg.Client({ connectionString: url });
await limpio.connect();
await limpio.query("drop schema public cascade; create schema public;");
await limpio.end();
await migrar(url, () => {}, { secretoMail: "x" });
const pool = new pg.Pool({ connectionString: url });
const db = { query: async (sql, params) => (await pool.query(sql, params)).rows };

let app;
const srv = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://x");
  if (pathname.startsWith("/api/")) {
    const trozos = [];
    for await (const t of req) trozos.push(t);
    const r = await app.fetch(
      new Request(`http://${req.headers.host}${req.url}`, {
        method: req.method,
        headers: Object.entries(req.headers).filter(([, v]) => typeof v === "string"),
        body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(trozos),
      }),
    );
    res.writeHead(r.status, Object.fromEntries(r.headers));
    return res.end(Buffer.from(await r.arrayBuffer()));
  }
  let ruta = join(DIST, decodeURIComponent(pathname));
  if (!ruta.startsWith(DIST)) return res.writeHead(403).end();
  if (existsSync(ruta) && statSync(ruta).isDirectory()) ruta = join(ruta, "index.html");
  if (!existsSync(ruta)) return res.writeHead(404).end();
  res.writeHead(200, { "content-type": TIPOS[extname(ruta)] ?? "application/octet-stream" });
  createReadStream(ruta).pipe(res);
});
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${srv.address().port}`;
app = crearApp({ db, mailer: { enviar: async () => {} }, config: leerConfig({ SITE_URL: base, EMAIL_HASH_SECRET: "x", FORO_FORM_MIN_SECONDS: "1" }), log: () => {} });

// Una cuenta con sesión, como si hubiera entrado, con su alta de hace dos días (así puede poner links).
const token = "token-de-prueba-del-foro";
const [{ id }] = await db.query("insert into alumnos (huella, nombre, alta) values ('h', 'condor-prueba', now() - interval '2 days') returning id");
await db.query("insert into sesiones (token_hash, alumno_id, expira) values ($1, $2, now() + interval '1 day')", [await sha256(token), id]);
// Otra cuenta, que escribe un mensaje que la moderación oculta.
const [{ id: otra }] = await db.query("insert into alumnos (huella, nombre) values ('h2', 'otra-cuenta') returning id");

/** Lo que se toca dentro de un elemento: todo mide al menos 44 px de alto. */
async function tactiles(zona, que) {
  for (const caja of await zona.locator("summary, button:visible, input:visible, textarea:visible, select:visible, .gufa-foro-cuerpo > p a").all()) {
    const { height } = await caja.boundingBox();
    assert.ok(height >= 44, `${que}: ${await caja.evaluate((e) => e.outerHTML.slice(0, 80))} mide ${height} px de alto`);
  }
}

const navegador = await chromium.launch();
const TEXTOS = {
  es: { oculto: "Oculto por moderación", prefijo: "", resumen: "Preguntas sobre esta materia", vacio: "Todavía no hay preguntas sobre esta clase.", entrar: "Entrá con tu mail", nueva: "Hacer una pregunta", publicar: "Publicar", volver: "← Todas las preguntas" },
  en: { oculto: "Hidden by moderation", prefijo: "/en", resumen: "Questions about this subject", vacio: "No questions about this class yet.", entrar: "Sign in with your email", nueva: "Ask a question", publicar: "Post", volver: "← All questions" },
};
const MALICIOSO = '<img src=x onerror="window.__xss=1"> mirá https://ejemplo.org/a.\n\n```\n<b>nc -l 80</b>\n```';
let fallas = 0;

for (const [idioma, x] of Object.entries(TEXTOS)) {
  for (const conSesion of [false, true]) {
    const contexto = await navegador.newContext();
    if (conSesion) await contexto.addCookies([{ name: COOKIE, value: token, url: base }]);
    const page = await contexto.newPage();
    const errores = [];
    // El 401 de /api/yo sin sesión es esperado y el navegador lo anota como error de recurso: no cuenta.
    page.on("console", (m) => m.type() === "error" && !(!conSesion && /status of 401/.test(m.text())) && errores.push(m.text()));
    page.on("pageerror", (e) => errores.push(e.message));
    const pedidos = [];
    page.on("request", (r) => pedidos.push(new URL(r.url()).pathname));
    const clase = `${x.prefijo}/ejemplo/materias/contar/01/`;
    await page.goto(base + clase);
    await page.waitForLoadState("networkidle");
    const foro = page.locator("details.gufa-foro");
    assert.equal(await foro.getAttribute("open"), null, "cerrado por defecto");
    assert.equal((await foro.locator("summary").textContent()).trim(), x.resumen);
    assert.ok(!pedidos.some((p) => p.startsWith("/api/foro")), "no pide nada al foro hasta abrirlo");
    assert.ok(!pedidos.some((p) => /foro-cliente/.test(p)), "no baja el código del foro hasta abrirlo");

    await foro.locator("summary").click();
    if (!conSesion) {
      await foro.getByText(x.vacio).or(foro.locator(".gufa-foro-hilo")).first().waitFor();
      assert.ok(pedidos.some((p) => p === "/api/foro"), "al abrirlo pide los hilos");
      await foro.getByRole("link", { name: x.entrar }).waitFor();
      assert.equal(await foro.getByRole("button", { name: x.nueva }).count(), 0, "sin sesión no se escribe");
      await tactiles(foro, "sin sesión");
    } else {
      await foro.getByRole("button", { name: x.nueva }).click();
      await foro.locator("input.gufa-foro-titulo").fill(`Pregunta en ${idioma} <i>sin</i> HTML`);
      await foro.locator("textarea").fill(MALICIOSO);
      await page.waitForTimeout(1200); // el tiempo mínimo del formulario
      await foro.getByRole("button", { name: x.publicar }).click();
      const mensaje = foro.locator(".gufa-foro-mensaje").first();
      await mensaje.waitFor();
      assert.equal(await foro.locator("h3").first().textContent(), `Pregunta en ${idioma} <i>sin</i> HTML`);
      assert.equal(await mensaje.locator("img, b, i").count(), 0, "el HTML no se interpreta");
      assert.match(await mensaje.locator(".gufa-foro-parrafo").first().textContent(), /<img src=x onerror=/);
      assert.equal(await mensaje.locator("pre code").textContent(), "<b>nc -l 80</b>");
      const link = mensaje.locator("a");
      assert.equal(await link.getAttribute("href"), "https://ejemplo.org/a");
      assert.equal(await link.getAttribute("rel"), "nofollow ugc noopener noreferrer");
      assert.equal(await page.evaluate(() => window.__xss), undefined);
      assert.match(await mensaje.locator(".gufa-foro-meta").textContent(), /condor-prueba/);

      await foro.locator("form textarea").fill(`Una respuesta en ${idioma}`);
      await page.waitForTimeout(1200);
      await foro.getByRole("button", { name: x.publicar }).click();
      await foro.locator(".gufa-foro-mensaje").nth(1).waitFor();
      await tactiles(foro, "el hilo");

      // Un mensaje de otra cuenta, oculto por moderación: dice eso, no «cuenta borrada», y no muestra el texto.
      const [{ hilo }] = await db.query("select max(id) as hilo from foro_hilos");
      await db.query("insert into foro_mensajes (hilo_id, autor_id, texto, estado) values ($1, $2, 'texto ofensivo', 'oculto')", [hilo, otra]);
      await foro.getByRole("button", { name: x.volver }).click();
      await foro.locator(".gufa-foro-hilo").filter({ hasText: `Pregunta en ${idioma}` }).click();
      const oculto = foro.locator(".gufa-foro-mensaje.oculto");
      await oculto.waitFor();
      assert.match(await oculto.locator(".gufa-foro-meta").textContent(), new RegExp(`^${x.oculto} · `));
      assert.ok(!(await oculto.textContent()).includes("texto ofensivo"));
      if (CAPTURAS) await foro.screenshot({ path: join(CAPTURAS, `hilo-${idioma}.png`) });

      await foro.getByRole("button", { name: x.volver }).click();
      await foro.locator(".gufa-foro-hilo").filter({ hasText: `Pregunta en ${idioma}` }).waitFor();
      await tactiles(foro, "la lista");

      // La página de la materia, con #foro, lo abre sola y muestra el hilo.
      await page.goto(`${base}${x.prefijo}/ejemplo/materias/contar/#foro`);
      await page.locator("details.gufa-foro[open] .gufa-foro-hilo").filter({ hasText: `Pregunta en ${idioma}` }).waitFor();
      if (CAPTURAS) await page.locator("details.gufa-foro").screenshot({ path: join(CAPTURAS, `materia-${idioma}.png`) });
    }
    if (errores.length) {
      fallas++;
      console.error(`✗ ${clase} ${conSesion ? "con" : "sin"} sesión: errores en la consola:\n  ${errores.join("\n  ")}`);
    } else console.log(`✓ ${clase} ${conSesion ? "con" : "sin"} sesión`);
    await contexto.close();
  }
}

await navegador.close();
srv.close();
await pool.end();
if (fallas) process.exit(1);
