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
import { abrirPagina, alturaDe, comprobarEncaje, desplazar, dosCuadros, FalloDeEspera, llenarTarjeta, observar } from "./desplazamiento.mjs";
import { servidor } from "./servidor.mjs";

const DIST = resolve(process.argv[2] ?? "site/dist");
const CURSO = `capsulas/${process.argv[3] ?? "capsulas-ficticias"}/`;
const TAMANOS = [[360, 740], [390, 745], [430, 739]];
const unidad = readdirSync(join(DIST, CURSO), { withFileTypes: true }).find((d) => d.isDirectory() && d.name !== "repaso").name;
const srv = await servidor(DIST);
const base = `http://127.0.0.1:${srv.address().port}`;

/** Los procesos de ese navegador que hacen falta para dibujar, sin el de la página: ahí los temporizadores siguen. */
function procesosDeDibujo(raiz, cuales = /./) {
  const todos = execFileSync("ps", ["-A", "-o", "pid=,ppid=,args="], { encoding: "utf8" }).trim().split("\n").map((l) => l.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/)).map(([, pid, padre, orden]) => ({ pid: +pid, padre: +padre, orden }));
  const suyos = todos.filter((p) => p.pid === raiz);
  for (const p of suyos) suyos.push(...todos.filter((x) => x.padre === p.pid));
  return suyos.filter((p) => !/--type=(renderer|zygote|utility)|WebProcess|WebContent|NetworkProcess|Networking/.test(p.orden) && cuales.test(p.orden)).map((p) => p.pid);
}

async function probar(motor, idioma) {
  // Un navegador para cada idioma: la pausa lo para entero.
  const suServidor = await motor.launchServer();
  const navegador = await motor.connect(suServidor.wsEndpoint());
  /** Lo que para y suelta el navegador. Se arma antes del gesto: buscar los procesos tarda más que el desplazamiento. */
  const freno = (cuales) => {
    const pids = procesosDeDibujo(suServidor.process().pid, cuales);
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

    // Si el navegador se para antes de la espera, los pedidos y los gestos no terminan ni fallan solos: el tope es lo único que
    // los corta. Sin él, estos casos se cuelgan; el reloj de acá lo dice en vez de esperar al límite del CI.
    const corto = { tope: 2000, margen: 1000 };
    /** Frena donde diga hacer, y exige el diagnóstico dentro del tope. */
    const parado = (nombre, hacer, cuales) => {
      caso = `el navegador se para ${nombre}`;
      return conPagina(comun, async (page) => {
        const { frenar, soltar } = freno(cuales);
        let desde;
        const parar = () => {
          frenar();
          desde = performance.now();
        };
        const reloj = new AbortController();
        const colgada = pausa(8000, undefined, { signal: reloj.signal }).then(() => assert.fail("la prueba quedó colgada, sin diagnóstico"));
        colgada.catch(() => {});
        try {
          await Promise.race([falla(hacer(page, parar), "sin-dibujar"), colgada]);
          const tardo = performance.now() - desde;
          assert.ok(tardo < corto.tope + corto.margen + 1000, `el diagnóstico tardó ${Math.round(tardo)} ms`);
        } finally {
          reloj.abort();
          soltar();
        }
      });
    };
    const antesDeMirar = (page, parar) => {
      parar();
      return observar(page, corto);
    };
    // La primera mitad del gesto va aparte: con la máquina cargada, no le tiene que gastar el tope a la que se para.
    const enElGesto = async (page, parar) => {
      const mirada = await observar(page, corto);
      const mover = async () => {
        for (let i = 0; i < 10; i++) await page.evaluate(() => scrollBy({ top: 17, behavior: "instant" }));
      };
      await mover();
      parar();
      await mirada.hacer(mover);
    };
    const antesDeMedir = async (page, parar) => {
      await desplazar(page, () => bajar(page));
      parar();
      await comprobarEncaje(page, corto);
    };
    await parado("antes de empezar a mirar", antesDeMirar);
    await parado("durante el gesto", enElGesto);
    await parado("antes de medir", antesDeMedir);
    // Lo que mide probar-repaso-enlace.mjs después del gesto.
    const despues = (medicion) => async (page, parar) => {
      await desplazar(page, () => bajar(page));
      parar();
      await medicion(page);
    };
    await parado("antes de medir dónde quedó una lección", despues((page) => alturaDe(page, "cap-fin", corto)));
    await parado("antes de esperar dos cuadros", despues((page) => dosCuadros(page, corto)));
    if (motor === chromium) {
      // Con los gestos de probar-navegador.mjs, y parando solo el proceso que dibuja.
      const soloDibujo = /--type=gpu-process/;
      await parado("con el dedo en la pantalla", async (page, parar) => {
        const cdp = await page.context().newCDPSession(page);
        const dedo = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: 195, y }] });
        const mirada = await observar(page, corto);
        const mover = async (desde, hasta) => {
          for (let i = desde; i <= hasta; i++) await dedo("touchMove", 633 - (i * 335) / 20);
        };
        await dedo("touchStart", 633);
        await mover(1, 9);
        parar();
        await mirada.hacer(() => mover(10, 20));
      }, soloDibujo);
      await parado("antes de esperar dos cuadros, con el proceso principal en marcha", despues((page) => dosCuadros(page, corto)), soloDibujo);
      await parado("antes de girar la rueda", async (page, parar) => {
        const cdp = await page.context().newCDPSession(page);
        await desplazar(page, () => {
          parar();
          return cdp.send("Input.synthesizeScrollGesture", { x: 195, y: 600, yDistance: -3 * 844, speed: 6000, gestureSourceType: "mouse" });
        }, corto);
      }, soloDibujo);
    }

    caso = "el navegador se para antes de abrir una página";
    const { frenar: pararTodo, soltar: seguir } = freno();
    pararTodo();
    await falla(abrirPagina(navegador, {}, corto), "sin-responder").finally(seguir);

    caso = "un gesto que no termina, con el navegador dibujando";
    await conPagina(comun, (page) => falla(desplazar(page, () => new Promise(() => {}), corto), "sin-terminar"));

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
