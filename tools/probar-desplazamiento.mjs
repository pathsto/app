// Prueba en WebKit y Chromium, en los dos idiomas, de cómo miden el encaje las otras pruebas (tools/desplazamiento.mjs): con el
// navegador en pausa a mitad de camino espera a que siga o dice que dejó de dibujar, y nunca que la tarjeta no encajó; con el
// encaje roto dice que no encajó; y ni una tarjeta alta, ni un scrollend que falta o se adelanta, ni una página que no se mueve
// la hacen fallar.
// Uso: node tools/probar-desplazamiento.mjs <carpeta del sitio armado> [curso]   (sin curso, el de ejemplo)
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout as pausa } from "node:timers/promises";
import { chromium, webkit } from "playwright";
import { comprobarEncaje, desplazar, FalloDeEspera, llenarTarjeta, observar } from "./desplazamiento.mjs";
import { servidor } from "./servidor.mjs";

const DIST = resolve(process.argv[2] ?? "site/dist");
const CURSO = `capsulas/${process.argv[3] ?? "capsulas-ficticias"}/`;
const TAMANOS = [[360, 740], [390, 745], [430, 739]];
const unidad = readdirSync(join(DIST, CURSO), { withFileTypes: true }).find((d) => d.isDirectory() && d.name !== "repaso").name;
const srv = await servidor(DIST);
const base = `http://127.0.0.1:${srv.address().port}`;

/** Los procesos de ese navegador que hacen falta para dibujar, sin el de la página: ahí los temporizadores siguen. */
function procesosDeDibujo(raiz) {
  const todos = execFileSync("ps", ["-A", "-o", "pid=,ppid=,args="], { encoding: "utf8" }).trim().split("\n").map((l) => l.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/)).map(([, pid, padre, orden]) => ({ pid: +pid, padre: +padre, orden }));
  const suyos = todos.filter((p) => p.pid === raiz);
  for (const p of suyos) suyos.push(...todos.filter((x) => x.padre === p.pid));
  return suyos.filter((p) => !/--type=(renderer|zygote|utility)|WebProcess|WebContent|NetworkProcess|Networking/.test(p.orden)).map((p) => p.pid);
}

async function probar(motor, idioma) {
  // Un navegador para cada idioma: la pausa lo para entero.
  const suServidor = await motor.launchServer();
  const navegador = await motor.connect(suServidor.wsEndpoint());
  /** Lo que para y suelta el navegador. Se arma antes del gesto: buscar los procesos tarda más que el desplazamiento. */
  const freno = () => {
    const pids = procesosDeDibujo(suServidor.process().pid);
    assert.ok(pids.length > 0, "no encontré los procesos del navegador");
    const mandar = (orden) => () => pids.forEach((pid) => process.kill(pid, orden));
    return { frenar: mandar("SIGSTOP"), soltar: mandar("SIGCONT") };
  };
  /** Una página nueva, parada en la primera tarjeta. */
  const conPagina = async ([ancho, alto], hacer, antes) => {
    const contexto = await navegador.newContext({ viewport: { width: ancho, height: alto }, hasTouch: true, isMobile: true });
    await contexto.route("**/api/**", (r) => r.fulfill({ status: 401, contentType: "application/json", body: "{}" }));
    if (antes) await contexto.addInitScript(antes);
    const page = await contexto.newPage();
    await page.goto(`${base}${idioma}/${CURSO}${unidad}/`);
    await page.locator(".cap-hilo-avance").waitFor();
    await desplazar(page, () => page.evaluate(() => document.querySelector(".cap-mazo .cap-tarjeta").scrollIntoView({ block: "start", behavior: "instant" })));
    await hacer(page);
    await contexto.close();
  };
  const bajar = (page) => page.evaluate(() => scrollBy({ top: 335, behavior: "smooth" }));
  const bajarEnUnRato = (page) => page.evaluate(() => void setTimeout(() => scrollBy({ top: 335, behavior: "smooth" }), 100));
  const falla = (promesa, motivo) => assert.rejects(promesa, (e) => (assert.ok(e instanceof FalloDeEspera, e.stack), assert.equal(e.motivo, motivo, e.message), assert.doesNotMatch(e.message, /encajó/), true));
  let caso;
  try {
    for (const tamano of TAMANOS) {
      caso = `${tamano.join(" × ")}: el encaje`;
      await conPagina(tamano, async (page) => {
        const r = await desplazar(page, () => bajar(page));
        assert.ok(r.movio && r.aviso, JSON.stringify(r));
        await comprobarEncaje(page);
      });

      caso = `${tamano.join(" × ")}: una pausa a mitad de camino`;
      // La página avisa cuando va por la mitad. Si el freno llega con el desplazamiento terminado, no probó nada y se repite.
      let r;
      for (let vez = 0; vez < 5 && !(r?.pausa > 500); vez++)
        await conPagina(tamano, async (page) => {
          const { frenar, soltar } = freno();
          let frenado;
          await page.exposeFunction("aMitad", () => {
            frenar();
            frenado = pausa(900).finally(soltar);
          });
          const mirada = await observar(page);
          await page.evaluate(() => {
            const desde = scrollY;
            addEventListener("scroll", function aviso() {
              if (scrollY - desde < 50) return;
              removeEventListener("scroll", aviso);
              window.aMitad();
            });
            setTimeout(() => scrollBy({ top: 335, behavior: "smooth" }), 200); // con la espera ya empezada
          });
          r = await mirada.quieta();
          await frenado;
          assert.ok(r.movio, JSON.stringify(r));
          await comprobarEncaje(page);
          // Con el navegador frenado, la respuesta de la página llega recién cuando vuelve. Lo que delata a una espera que se
          // dejó engañar por la pausa es dónde estaba la página cuando la dio por quieta.
          assert.equal(r.y, await page.evaluate(() => scrollY), `dio por quieta la página a mitad de camino: ${JSON.stringify(r)}`);
        });
      assert.ok(r.pausa > 500, `el navegador no llegó a parar: ${JSON.stringify(r)}`);

      caso = `${tamano.join(" × ")}: el encaje roto`;
      await conPagina(tamano, async (page) => {
        await page.addStyleTag({ content: "html:has(.cap-mazo) { scroll-snap-type: y proximity !important }" });
        await desplazar(page, () => bajar(page));
        await assert.rejects(comprobarEncaje(page), /^Error: no encajó: /);
      });

      caso = `${tamano.join(" × ")}: una tarjeta alta`;
      await conPagina(tamano, async (page) => {
        assert.deepEqual(await llenarTarjeta(page, 40), { alto: 40, suave: true });
        const r = await desplazar(page, () => bajar(page));
        assert.ok(r.movio, JSON.stringify(r));
        // Con el encaje suave la página puede quedar entre dos tarjetas: se lee deslizando.
        assert.notEqual(await page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType), "y mandatory");
      });
    }

    const [, comun] = TAMANOS;
    caso = "el navegador no vuelve a dibujar antes del tope";
    await conPagina(comun, async (page) => {
      const { frenar, soltar } = freno();
      const mirada = await observar(page, { tope: 1500 });
      const espera = falla(mirada.quieta(), "sin-dibujar");
      await bajarEnUnRato(page);
      frenar();
      await pausa(2500).finally(soltar);
      await espera;
    });

    caso = "el navegador no vuelve a dibujar ni responde";
    await conPagina(comun, async (page) => {
      const { frenar, soltar } = freno();
      const mirada = await observar(page, { tope: 1000, margen: 500 });
      const espera = falla(mirada.quieta(), "sin-dibujar");
      await bajarEnUnRato(page);
      frenar();
      await espera.finally(soltar);
    });

    caso = "sin scrollend";
    await conPagina(comun, async (page) => {
      const r = await desplazar(page, () => bajar(page));
      assert.ok(r.movio && !r.aviso, JSON.stringify(r));
      await comprobarEncaje(page);
    }, () => addEventListener("scrollend", (e) => e.stopImmediatePropagation(), true));

    caso = "un scrollend a mitad de camino";
    await conPagina(comun, async (page) => {
      const r = await desplazar(page, () => page.evaluate(() => new Promise((listo) => {
        const desde = scrollY;
        addEventListener("scroll", function aviso() {
          if (scrollY - desde < 50) return;
          removeEventListener("scroll", aviso);
          document.dispatchEvent(new Event("scrollend"));
          listo();
        });
        scrollBy({ top: 335, behavior: "smooth" });
      })));
      assert.ok(r.movio, JSON.stringify(r));
      await comprobarEncaje(page);
    });

    caso = "la página ya estaba en su lugar";
    await conPagina(comun, async (page) => {
      const r = await desplazar(page, () => page.evaluate(() => scrollTo({ top: scrollY, behavior: "smooth" })));
      assert.ok(!r.movio && !r.aviso, JSON.stringify(r));
      await comprobarEncaje(page);
      assert.equal(await (await observar(page)).corrio(200), false);
    });

    caso = "la página no se queda quieta";
    await conPagina(comun, async (page) => {
      await page.addStyleTag({ content: "html:has(.cap-mazo) { scroll-snap-type: none !important }" });
      const mirada = await observar(page, { tope: 1500 });
      await page.evaluate(() => { let n = 0; setInterval(() => scrollTo({ top: 200 + (n++ % 50), behavior: "instant" }), 30); });
      await falla(mirada.quieta(), "sin-parar");
    });
    console.log(`ok ${motor.name()} ${idioma || "/es"}`);
  } catch (e) {
    throw new Error(`${motor.name()} ${idioma || "/es"}, ${caso}: ${e.message}`, { cause: e });
  } finally {
    await navegador.close();
    await suServidor.close();
  }
}

try {
  await Promise.all([webkit, chromium].flatMap((motor) => ["", "/en"].map((idioma) => probar(motor, idioma))));
} finally {
  srv.close();
}
