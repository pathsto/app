// Prueba en WebKit y Chromium: con un repaso pendiente, un enlace directo a una lección lleva a esa lección. El repaso entra
// arriba cuando la página ya saltó al ancla; WebKit no compensa ese cambio y Chromium, a veces.
// También que, al recargar, la persona siga donde estaba: el navegador vuelve a una altura que contaba el repaso, que todavía no entró.
// Uso: node tools/probar-repaso-enlace.mjs <carpeta del sitio armado>
import assert from "node:assert/strict";
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { chromium, webkit } from "playwright";
import { abrirPagina, alturaDe, conTope, desplazar, dosCuadros, medir } from "./desplazamiento.mjs";

const DIST = resolve(process.argv[2]);
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".json": "application/json" };
const srv = createServer((req, res) => {
  let ruta = join(DIST, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (ruta.startsWith(DIST) && existsSync(ruta) && statSync(ruta).isDirectory()) ruta = join(ruta, "index.html");
  if (!ruta.startsWith(DIST) || !existsSync(ruta)) return res.writeHead(404).end();
  res.writeHead(200, { "content-type": TIPOS[extname(ruta)] ?? "application/octet-stream" });
  // Las preguntas del repaso llegan cuando la página ya está en el ancla.
  setTimeout(() => createReadStream(ruta).pipe(res), ruta.endsWith("preguntas.json") ? 400 : 0);
});
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${srv.address().port}`;
const CONTINUA = "/atajos/entregas-a-tiempo/";
// En el mazo, cada tarjeta ocupa la pantalla y se acomoda sola.
const CAPSULAS = "/capsulas/capsulas-ficticias/";
const TALLER = "/atajos/taller-ficticio/";
try {
  await Promise.all([webkit, chromium].map(async (motor) => {
    const navegador = await motor.launch();
    // En Mac, WebKit recorre los enlaces y botones con Opción+Tab.
    const tecla = motor === webkit && process.platform === "darwin" ? "Alt+" : "";
    try {
      await Promise.all([390, 1280].map(async (width) => {
        const page = await abrirPagina(navegador, { viewport: { width, height: 800 } });
        const top = (id) => alturaDe(page, id);
        // Con el navegador parado, estos pedidos no fallan solos: cada uno tiene su tope.
        const apretar = (tecla) => conTope(page, "apretar una tecla", () => page.keyboard.press(tecla));
        const repasos = () => conTope(page, "contar los repasos", () => page.locator(".cap-repaso").count());
        const medida = (width, height) => conTope(page, "cambiar el tamaño de la pantalla", () => page.setViewportSize({ width, height }));
        /** Abre una dirección con esas lecciones leídas hace dos días. mover: lo que hace la persona antes de que llegue el repaso. */
        const abrir = async (inicio, leidas, resto, mover, letra) => {
          await page.goto(base + inicio);
          await medir(page, ([curso, leidas, leida]) => {
            localStorage.clear();
            for (const id of leidas) localStorage.setItem(`gufa:${curso}:${id}`, JSON.stringify({ completos: ["leida"], fechas: { leida } }));
          }, [inicio.split("/").at(-2), leidas, new Date(Date.now() - 2 * 86_400_000).toISOString()]);
          await page.goto(base + inicio + resto);
          // Quien se mueve lo hace con la página ya en el enlace: en Linux, WebKit puede saltar después y deshacer el movimiento.
          const ancla = resto.split("#")[1];
          if (mover && ancla) await page.waitForFunction((id) => scrollY > 0 && Math.abs(document.getElementById(id).getBoundingClientRect().top) < 100, ancla);
          if (letra) {
            await conTope(page, "agrandar la letra", () => page.addStyleTag({ content: `html { font-size: ${letra} }` }));
            await medir(page, () => dispatchEvent(new Event("resize")));
            await page.waitForFunction(() => "snapLibre" in document.documentElement.dataset);
          }
          if (mover) {
            await mover();
            const y = await medir(page, () => scrollY);
            await page.waitForTimeout(100); // WebKit acomoda la página un momento después de moverla, con repaso o sin él
            assert.ok(Math.abs((await medir(page, () => scrollY)) - y) <= 40, `${motor.name()} ${width} ${resto}: se perdió el movimiento de la persona`);
          }
          const antes = mover && (await Promise.all(["c-01", "c-02"].map(top)));
          if (mover) assert.equal(await repasos(), 0, "se mide antes del repaso");
          if (leidas.length) await page.waitForSelector(".cap-repaso", { state: "attached" });
          else await page.waitForTimeout(500);
          await dosCuadros(page); // por si el navegador también compensa
          return antes;
        };
        // Con el repaso arriba (en la página de un cierre, abajo y con un aviso arriba), cada enlace deja su destino donde queda sin repaso.
        for (const [inicio, leidas, resto, height = 800] of [
          [CONTINUA, ["pedido/01"], "informe/01/#c-01"],
          [CONTINUA, ["pedido/01"], "pedido/#c-02"],
          [CONTINUA, ["pedido/01", "entrega/03", "entrega/01"], "entrega/#c-04"],
          [CONTINUA, ["pedido/01"], "entrega/#c-03-practica"],
          [CAPSULAS, ["mirar/01"], "mirar/#c-02"],
          [CAPSULAS, ["mirar/01"], "mirar/#c-02-pregunta-1"],
          [CAPSULAS, ["mirar/01"], "mirar/#cap-fin"],
          [TALLER, ["entrada/01"], "cierre/#c-01"],
          [TALLER, ["entrada/01"], "cierre/#cap-fin", 860],
        ]) {
          const id = resto.split("#")[1];
          await medida(width, height);
          const caso = `${motor.name()} ${width} ${inicio}${resto}`;
          const cierre = resto.startsWith("informe/01/");
          await abrir(inicio, [], resto);
          const donde = await top(id);
          await abrir(inicio, leidas, resto);
          assert.ok(await medir(page, (id) => document.querySelector(".cap-repaso").compareDocumentPosition(document.getElementById(id)) & Node.DOCUMENT_POSITION_FOLLOWING, id) === (cierre ? 0 : 4), `${caso}: el repaso entra ${cierre ? "abajo" : "arriba"}`);
          assert.ok(Math.abs((await top(id)) - donde) <= 2, `${caso}: a ${await top(id)} px, sin repaso queda a ${donde}`);
          if (cierre || inicio !== CONTINUA || !/^c-\d+$/.test(id)) continue;
          // La lección tiene el foco, nombrada por su título, que se ve. Hacia atrás se llega al repaso, y hacia adelante se vuelve.
          const aca = () => medir(page, () => [!!document.activeElement.closest(".cap-repaso"), location.hash]);
          assert.equal(await medir(page, () => document.activeElement.id), id, `${caso}: foco`);
          assert.ok(await medir(page, (id) => {
            const titulo = document.getElementById(id).querySelector("h2");
            const { x, y, height } = titulo.getBoundingClientRect();
            return titulo.contains(document.elementFromPoint(x + 5, y + height / 2));
          }, id), `${caso}: el título se ve`);
          await apretar(`${tecla}Shift+Tab`);
          assert.deepEqual(await aca(), [true, `#${id}`], `${caso}: al repaso, sin perder el destino`);
          await apretar(`${tecla}Tab`);
          assert.ok(await medir(page, (id) => document.getElementById(id).contains(document.activeElement), id), `${caso}: de vuelta en la lección`);
        }
        await medida(width, 800);
        // Si la persona ya se movió, manda lo que está leyendo: subió a releer la anterior, o bajó sin un enlace.
        const llevar = (id, y) => () => medir(page, ([id, y]) => scrollBy({ top: document.getElementById(id).getBoundingClientRect().top - y, behavior: "instant" }), [id, y]);
        for (const [resto, mover, i] of [["pedido/#c-02", llevar("c-02", 500), 0], ["pedido/", llevar("c-02", 300), 1], ["pedido/", llevar("c-02", 20), 1]]) {
          const antes = await abrir(CONTINUA, ["pedido/01"], resto, mover);
          const ahora = await top(["c-01", "c-02"][i]);
          assert.ok(Math.abs(ahora - antes[i]) <= 2, `${motor.name()} ${width} ${resto}, ya se movió: de ${antes[i]} a ${ahora}`);
        }
        // Al recargar, sigue donde eligió, con el repaso o la lección que tenía a la vista. Medido desde `id`, en px.
        const recargar = async (gesto, hay = true) => {
          await page.reload();
          await gesto?.();
          if (hay) await page.waitForSelector(".cap-repaso", { state: "attached" });
          await page.waitForTimeout(hay ? 400 : 900); // el salto de WebKit al enlace puede llegar después
        };
        for (const [inicio, leidas, resto, id, y] of [
          ...["", "/en"].flatMap((idioma) => [
            [idioma + CONTINUA, ["pedido/01"], "pedido/#c-02", "c-02", 54],
            [idioma + CONTINUA, ["pedido/01"], "pedido/#c-02", "c-02", -300],
            [idioma + CONTINUA, ["pedido/01"], "pedido/", "c-02", 54],
            [idioma + CONTINUA, ["pedido/01"], "pedido/", "c-02", -300],
            [idioma + CONTINUA, ["pedido/01"], "pedido/#c-02", "c-01", -100],
            [idioma + CONTINUA, ["pedido/01"], "pedido/#c-02", "repaso-pedido-01", 100],
          ]),
          [CAPSULAS, ["mirar/01"], "mirar/#c-02", "cap-fin", 0],
          [CAPSULAS, ["mirar/01"], "mirar/", "c-02", 0],
          [CAPSULAS, ["mirar/01"], "mirar/", "cap-fin", 0],
          [CAPSULAS, ["mirar/01"], "mirar/", "repaso-mirar-01", 73],
          [CAPSULAS, ["mirar/01"], "mirar/#c-02", "repaso-mirar-01", 73],
          [CONTINUA, [], "pedido/#c-02", "c-02", -300],
        ]) {
          await abrir(inicio, leidas, resto);
          await desplazar(page, llevar(id, y)); // en el mazo, la tarjeta termina de acomodarse
          const antes = await top(id);
          await recargar(undefined, leidas.length > 0);
          const ahora = await top(id);
          assert.ok(Math.abs(ahora - antes) <= 2, `${motor.name()} ${width} ${inicio}${resto}, recarga: ${id} de ${antes} a ${ahora}`);
        }
        // Si contestó el repaso y al recargar ya no está, la lección que le seguía queda donde se veía.
        await abrir(CONTINUA, ["pedido/01"], "pedido/");
        await page.locator(".cap-repaso input").first().check();
        await page.locator(".cap-repaso form button[type=submit]").first().click();
        await page.waitForSelector(".cap-repaso .cap-bien, .cap-repaso .cap-mal");
        await llevar("c-02", 700)();
        const seguia = await top("c-02");
        await recargar(undefined, false);
        assert.equal(await repasos(), 0, "el repaso contestado ya no entra");
        assert.ok(Math.abs((await top("c-02")) - seguia) <= 2, `${motor.name()} ${width}, repaso contestado: c-02 de ${seguia} a ${await top("c-02")}`);
        // Arriba de todo, sigue arriba aunque la dirección tenga un enlace.
        await abrir(CONTINUA, ["pedido/01"], "pedido/#c-02");
        await medir(page, () => scrollTo({ top: 0, behavior: "instant" }));
        await recargar();
        assert.equal(await medir(page, () => scrollY), 0, `${motor.name()} ${width}: recargar arriba de todo, con un enlace`);
        // Quien se mueve apenas recarga ya eligió otro lugar: con una tecla, o sin ningún gesto, como un lector de pantalla cuando ya cargó.
        for (const tecla of ["Shift", null]) {
          await abrir(CONTINUA, ["pedido/01"], "pedido/#c-02");
          await llevar("c-02", -300)();
          let elegido;
          if (!tecla) await page.route("**/preguntas.json", (ruta) => setTimeout(() => ruta.continue(), 1000));
          await recargar(async () => {
            if (tecla) await apretar(tecla);
            else await page.waitForTimeout(700);
            await llevar("c-02", 300)();
            elegido = await top("c-02");
            assert.equal(await repasos(), 0, "se mueve antes del repaso");
          });
          assert.ok(Math.abs((await top("c-02")) - elegido) <= 2, `${motor.name()} ${width}, ${tecla ?? "sin gesto"}: se movió al recargar, c-02 de ${elegido} a ${await top("c-02")}`);
          await page.unroute("**/preguntas.json");
        }
        // En el celular, con letra grande una tarjeta del mazo no entra en la pantalla: quien va por la mitad no vuelve al comienzo.
        if (width === 390) {
          const [, antes] = await abrir(CAPSULAS, ["mirar/01"], "mirar/#c-02", llevar("c-02", -900), "200%");
          assert.ok(antes < -600, `la tarjeta es más alta que la pantalla: ${antes}`);
          assert.ok(Math.abs((await top("c-02")) - antes) <= 2, `${motor.name()} ${width}, tarjeta alta: de ${antes} a ${await top("c-02")}`);
        }
        console.log(`ok ${motor.name()} ${width}px`);
      }));
    } finally {
      await navegador.close();
    }
  }));
} finally {
  srv.close();
}
