// Prueba en WebKit y Chromium, en los dos idiomas, de cómo miden el encaje las otras pruebas (tools/desplazamiento.mjs): con el
// navegador en pausa a mitad de camino espera a que siga o dice que dejó de dibujar, y nunca que la tarjeta no encajó; con el
// encaje roto dice que no encajó; y ni una tarjeta alta, ni un scrollend que falta o se adelanta, ni una página que no se mueve
// la hacen fallar. Los relojes de acá corren en Node: si el que se paró fue Node, y no el navegador, lo dice.
// Uso: node tools/probar-desplazamiento.mjs <carpeta del sitio armado> [curso]   (sin curso, el de ejemplo)
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout as pausa } from "node:timers/promises";
import { chromium, webkit } from "playwright";
import { abrirPagina, alturaDe, cerrarPagina, comprobarEncaje, desplazar, dosCuadros, FalloDeEspera, llenarTarjeta, observar } from "./desplazamiento.mjs";
import { servidor } from "./servidor.mjs";

const DIST = resolve(process.argv[2] ?? "site/dist");
const CURSO = `capsulas/${process.argv[3] ?? "capsulas-ficticias"}/`;
const TOPE_CASO = 120_000; // ms: un caso colgado falla con su nombre, en vez de esperar al límite del CI
const TOPE_PS = 10_000; // ms para buscar los procesos del navegador, antes de pararlo
const HOLGURA = 1000; // ms que puede demorarse un diagnóstico, además de sus topes
const TAMANOS = [[360, 740], [390, 745], [430, 739]];
const unidad = readdirSync(join(DIST, CURSO), { withFileTypes: true }).find((d) => d.isDirectory() && d.name !== "repaso").name;
const srv = await servidor(DIST);
const base = `http://127.0.0.1:${srv.address().port}`;

// Un latido de Node. Si llega tarde, el hilo estuvo parado: ocupado, o sin que el sistema le diera tiempo.
const LATIDO = 50; // ms
const paradas = []; // [desde, hasta]
let latido = performance.now();
/** Anota la parada que haya hasta ahora. También la que sigue abierta: un reloj puede vencer antes que el latido. */
function latir() {
  const ahora = performance.now();
  if (ahora - latido > 2 * LATIDO) paradas.push([latido + LATIDO, ahora]);
  latido = ahora;
}
setInterval(latir, LATIDO).unref();

/** Cuántos ms estuvo parado Node desde ese momento, sumando todas las paradas. */
function nodeParado(desde) {
  latir();
  return Math.round(paradas.reduce((suma, [a, b]) => suma + Math.max(0, b - Math.max(a, desde)), 0));
}

/**
 * Cuándo vence, a más tardar, una cadena de relojes que empieza en ese momento: cada uno arranca cuando vence el anterior, y el
 * que vence con Node parado espera a que vuelva. Una parada que termina antes no demora nada.
 */
function venceria(desde, ...relojes) {
  latir();
  return relojes.reduce((antes, ms) => {
    const hora = antes + ms;
    return paradas.find(([a, b]) => hora >= a - LATIDO && hora < b)?.[1] ?? hora;
  }, desde);
}

/** La prueba no pudo medir, porque el que se paró fue el proceso donde corren sus relojes. */
class NodeParado extends Error {
  constructor(desde, motivo) {
    super(`no se pudo medir: Node, que lleva los relojes de la prueba, estuvo parado ${nodeParado(desde)} de los últimos ${Math.round(performance.now() - desde)} ms. El motivo que daba la prueba: ${motivo}`);
  }
}

const duraciones = []; // ms de cada ps

/** Lo que dice ps de todos los procesos. No para a Node: ahí corren los relojes de los otros navegadores. */
async function ps() {
  const desde = performance.now();
  let hijo, reloj;
  const lista = new Promise((listo, no) => (hijo = execFile("ps", ["-A", "-o", "pid=,ppid=,stat=,args="], { encoding: "utf8" }, (e, salida) => (e ? no(e) : listo(salida)))));
  const tarde = new Promise((_, no) => (reloj = setTimeout(() => {
    // Sin esperar a que termine: trabado en el disco, ni SIGKILL lo saca enseguida.
    hijo.kill("SIGKILL");
    hijo.stdout.destroy();
    hijo.stderr.destroy();
    hijo.unref();
    const motivo = `ps no terminó en ${TOPE_PS} ms: no se pudieron buscar los procesos del navegador`;
    // Si Node casi no estuvo en marcha, ps pudo haber terminado sin que nadie lo leyera.
    const enMarcha = performance.now() - desde - nodeParado(desde);
    no(enMarcha < HOLGURA ? new NodeParado(desde, motivo) : new Error(motivo));
  }, TOPE_PS)));
  try {
    return await Promise.race([lista, tarde]);
  } finally {
    clearTimeout(reloj);
    duraciones.push(Math.round(performance.now() - desde));
  }
}

/** Los procesos de ese navegador que hacen falta para dibujar, sin el de la página: ahí los temporizadores siguen. */
async function procesosDeDibujo(raiz, cuales = /./) {
  const todos = (await ps()).trim().split("\n").map((l) => l.trim().match(/^(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/)).map(([, pid, padre, estado, orden]) => ({ pid: +pid, padre: +padre, estado, orden }));
  const suyos = todos.filter((p) => p.pid === raiz);
  for (const p of suyos) suyos.push(...todos.filter((x) => x.padre === p.pid));
  // Al cerrar una página, su proceso queda un momento muerto («<defunct>», estado Z), ya sin los argumentos que dicen de qué era.
  return suyos.filter((p) => !p.estado.startsWith("Z") && !/--type=(renderer|zygote|utility)|WebProcess|WebContent|NetworkProcess|Networking/.test(p.orden) && cuales.test(p.orden)).map((p) => p.pid);
}

async function probar(motor, idioma) {
  // Un navegador para cada idioma: la pausa lo para entero.
  const suServidor = await motor.launchServer();
  const navegador = await motor.connect(suServidor.wsEndpoint());
  /** Lo que para y suelta el navegador. Se arma antes del gesto: buscar los procesos tarda más que el desplazamiento. */
  const freno = async (cuales) => {
    const pids = await procesosDeDibujo(suServidor.process().pid, cuales);
    assert.ok(pids.length > 0, "no encontré los procesos del navegador");
    const mandar = (orden) => () => {
      for (const pid of pids) {
        try {
          process.kill(pid, orden);
        } catch (e) {
          if (e.code !== "ESRCH") throw e; // terminó recién: faltan los demás
        }
      }
    };
    return { frenar: mandar("SIGSTOP"), soltar: mandar("SIGCONT") };
  };
  /** Una página nueva, parada en la primera tarjeta. */
  const conPagina = async ([ancho, alto], hacer, antes) => {
    const page = await abrirPagina(navegador, { viewport: { width: ancho, height: alto }, hasTouch: true, isMobile: true });
    const contexto = page.context();
    await contexto.route("**/api/**", (r) => r.fulfill({ status: 401, contentType: "application/json", body: "{}" }));
    if (antes) await contexto.addInitScript(antes);
    await page.goto(`${base}${idioma}/${CURSO}${unidad}/`);
    await page.locator(".cap-hilo-avance").waitFor();
    await desplazar(page, () => page.evaluate(() => document.querySelector(".cap-mazo .cap-tarjeta").scrollIntoView({ block: "start", behavior: "instant" })));
    await hacer(page);
    await cerrarPagina(page);
  };
  const bajar = (page) => page.evaluate(() => scrollBy({ top: 335, behavior: "smooth" }));
  const bajarEnUnRato = (page) => page.evaluate(() => void setTimeout(() => scrollBy({ top: 335, behavior: "smooth" }), 100));
  const falla = (promesa, motivo) => assert.rejects(promesa, (e) => (assert.ok(e instanceof FalloDeEspera, e.stack), assert.equal(e.motivo, motivo, e.message), assert.doesNotMatch(e.message, /encajó/), true));
  const quien = `${motor.name()} ${idioma || "/es"}`;
  /** Anuncia el caso y lo hace con un reloj. Si falla o no termina, lo nombra. */
  const caso = async (nombre, hacer) => {
    console.log(`${(performance.now() / 1000).toFixed(1).padStart(6)} s  ${quien}, ${nombre}`);
    const desde = performance.now();
    let reloj;
    const colgado = new Promise((_, no) => (reloj = setTimeout(() => no(new Error(`el caso no terminó en ${TOPE_CASO} ms`)), TOPE_CASO)));
    try {
      return await Promise.race([hacer(), colgado]);
    } catch (e) {
      // El motivo queda como está: que Node se haya parado no dice que el navegador ande bien.
      const parado = nodeParado(desde);
      const nota = parado > HOLGURA && !(e instanceof NodeParado) ? ` (en este caso, Node estuvo parado ${parado} ms)` : "";
      throw new Error(`${quien}, ${nombre}: ${e.message}${nota}`, { cause: e });
    } finally {
      clearTimeout(reloj);
    }
  };
  let bien = false;
  try {
    for (const tamano of TAMANOS) {
      await caso(`${tamano.join(" × ")}: el encaje`, () => conPagina(tamano, async (page) => {
        const r = await desplazar(page, () => bajar(page));
        assert.ok(r.movio && r.aviso, JSON.stringify(r));
        await comprobarEncaje(page);
      }));

      const pausada = `${tamano.join(" × ")}: una pausa a mitad de camino`;
      // La página avisa cuando va por la mitad. Si el freno llega con el desplazamiento terminado, no probó nada y se repite.
      let r;
      for (let vez = 0; vez < 5 && !(r?.pausa > 500); vez++)
        await caso(pausada, () => conPagina(tamano, async (page) => {
          const { frenar, soltar } = await freno();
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
        }));
      assert.ok(r.pausa > 500, `${quien}, ${pausada}: el navegador no llegó a parar: ${JSON.stringify(r)}`);

      await caso(`${tamano.join(" × ")}: el encaje roto`, () => conPagina(tamano, async (page) => {
        await page.addStyleTag({ content: "html:has(.cap-mazo) { scroll-snap-type: y proximity !important }" });
        await desplazar(page, () => bajar(page));
        await assert.rejects(comprobarEncaje(page), /^Error: no encajó: /);
      }));

      await caso(`${tamano.join(" × ")}: una tarjeta alta`, () => conPagina(tamano, async (page) => {
        assert.deepEqual(await llenarTarjeta(page, 40), { alto: 40, suave: true });
        const r = await desplazar(page, () => bajar(page));
        assert.ok(r.movio, JSON.stringify(r));
        // Con el encaje suave la página puede quedar entre dos tarjetas: se lee deslizando.
        assert.notEqual(await page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType), "y mandatory");
      }));
    }

    const [, comun] = TAMANOS;
    await caso("el navegador no vuelve a dibujar antes del tope", () => conPagina(comun, async (page) => {
      const { frenar, soltar } = await freno();
      const mirada = await observar(page, { tope: 3000 });
      const espera = falla(mirada.quieta(), "sin-dibujar");
      espera.catch(() => {}); // si falla antes lo que sigue, se informa eso
      await bajarEnUnRato(page);
      frenar();
      await pausa(4500).finally(soltar);
      await espera;
    }));

    await caso("el navegador no vuelve a dibujar ni responde", () => conPagina(comun, async (page) => {
      const { frenar, soltar } = await freno();
      const mirada = await observar(page, { tope: 2000, margen: 1000 });
      const espera = falla(mirada.quieta(), "sin-dibujar");
      espera.catch(() => {}); // si falla antes lo que sigue, se informa eso
      await bajarEnUnRato(page);
      frenar();
      await espera.finally(soltar);
    }));

    // Si el navegador se para antes de la espera, los pedidos y los gestos no terminan ni fallan solos: el tope es lo único que
    // los corta. Sin él, estos casos se cuelgan; el reloj de acá lo dice en vez de esperar al límite del CI.
    const corto = { tope: 2000, margen: 1000 };
    const limite = corto.tope + corto.margen + HOLGURA;
    /** Frena donde diga hacer, y exige el diagnóstico dentro del tope. El reloj de acá corre desde que se para el navegador. */
    const conFreno = async (hacer, motivo, cuales) => {
      const { frenar, soltar } = await freno(cuales);
      let desde, reloj, colgarse, fallo;
      const colgada = new Promise((_, no) => (colgarse = no));
      /** El error de un diagnóstico que no llegó a tiempo. Es de Node solo si lo que estuvo parado alcanza para explicar la demora. */
      const tarde = (motivo) => {
        const demorado = venceria(desde, corto.tope, corto.margen);
        const explicada = demorado > desde + corto.tope + corto.margen && performance.now() < demorado + HOLGURA;
        return explicada ? new NodeParado(desde, motivo) : new Error(motivo);
      };
      const parar = () => {
        frenar();
        desde = performance.now();
        reloj = setTimeout(() => colgarse(tarde("la prueba quedó colgada, sin diagnóstico")), 8000);
      };
      try {
        const intento = hacer(parar);
        intento.catch((e) => (fallo = e));
        await Promise.race([falla(intento, motivo), colgada]);
        if (desde === undefined) throw new Error(`falló antes de que la prueba parara el navegador: ${fallo.message}`);
        const tardo = performance.now() - desde;
        if (tardo >= limite) throw tarde(`el diagnóstico tardó ${Math.round(tardo)} ms`);
      } finally {
        clearTimeout(reloj);
        soltar();
      }
    };
    const parado = (nombre, hacer, cuales) =>
      caso(`el navegador se para ${nombre}`, () => conPagina(comun, (page) => conFreno((parar) => hacer(page, parar), "sin-dibujar", cuales)));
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

    await caso("el navegador se para antes de abrir una página", () => conFreno((parar) => {
      parar();
      return abrirPagina(navegador, {}, corto);
    }, "sin-responder"));

    await caso("un gesto que no termina, con el navegador dibujando", () => conPagina(comun, (page) => falla(desplazar(page, () => new Promise(() => {}), corto), "sin-terminar")));

    await caso("sin scrollend", () => conPagina(comun, async (page) => {
      const r = await desplazar(page, () => bajar(page));
      assert.ok(r.movio && !r.aviso, JSON.stringify(r));
      await comprobarEncaje(page);
    }, () => addEventListener("scrollend", (e) => e.stopImmediatePropagation(), true)));

    await caso("un scrollend a mitad de camino", () => conPagina(comun, async (page) => {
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
    }));

    await caso("la página ya estaba en su lugar", () => conPagina(comun, async (page) => {
      const r = await desplazar(page, () => page.evaluate(() => scrollTo({ top: scrollY, behavior: "smooth" })));
      assert.ok(!r.movio && !r.aviso, JSON.stringify(r));
      await comprobarEncaje(page);
      assert.equal(await (await observar(page)).corrio(200), false);
    }));

    await caso("la página no se queda quieta", () => conPagina(comun, async (page) => {
      await page.addStyleTag({ content: "html:has(.cap-mazo) { scroll-snap-type: none !important }" });
      const mirada = await observar(page, { tope: 3000 });
      await page.evaluate(() => { let n = 0; setInterval(() => scrollTo({ top: 200 + (n++ % 50), behavior: "instant" }), 30); });
      await falla(mirada.quieta(), "sin-parar");
    }));
    await caso("cerrar el navegador", async () => {
      await navegador.close();
      await suServidor.close();
    });
    bien = true;
    console.log(`ok ${quien}`);
  } finally {
    // Si falló, el navegador puede estar parado, y cerrarlo por las buenas tarda 30 segundos.
    if (!bien) await suServidor.kill();
  }
}

const resultados = await Promise.allSettled([webkit, chromium].flatMap((motor) => ["", "/en"].map((idioma) => probar(motor, idioma))));
srv.close();
nodeParado(0);
console.log(`Node: ${paradas.length} paradas, la más larga de ${Math.round(Math.max(0, ...paradas.map(([a, b]) => b - a)))} ms. ps: ${duraciones.length} veces, la más larga de ${Math.max(0, ...duraciones)} ms.`);
const fallas = resultados.filter((r) => r.status === "rejected");
for (const { reason } of fallas) console.error("\nFALLA", reason);
process.exit(fallas.length ? 1 : 0);
