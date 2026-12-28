// Cómo esperan las pruebas de navegador a que la página termine de desplazarse, y cómo miden si una tarjeta de cápsulas encajó.
//
// Un temporizador no alcanza: con la máquina cargada, el navegador puede dejar de dibujar en medio del desplazamiento. Mientras
// tanto scrollY no cambia, los temporizadores siguen, y una página a mitad de camino parece quieta. Por eso se cuentan los
// cuadros dibujados, y si no llegan, la prueba falla diciendo eso y no que la tarjeta no encajó.
//
// Cada paso (empezar a mirar, el gesto, la espera y la medición) tiene su tope: con el navegador parado, los pedidos a la
// página y los gestos no fallan solos, y la prueba quedaría colgada.

const TOPE = 15_000; // ms de reloj para cada paso, lleguen o no cuadros
const ABRIR = 30_000; // ms para abrir o cerrar una página, como page.goto: sin memoria libre, solo abrirla llegó a tardar 20 s
const MARGEN = 5_000; // ms más, por si el navegador tampoco responde
const CUADROS = 10; // seguidos y sin que cambie scrollY, después de scrollend
const SIN_AVISO = 1000; // ms dibujando sin que cambie scrollY, si se movió y scrollend no llega
const SIN_MOVERSE = 2000; // ms dibujando sin que cambie scrollY, si no se movió: ya estaba en su lugar

/**
 * El fallo de una espera. motivo: "sin-dibujar" (no se sabe dónde quedó la página), "sin-parar" (dibuja y no se queda quieta),
 * "sin-terminar" (el paso no terminó, pero el navegador dibuja) o "sin-responder" (ni siquiera abrió una página).
 */
export class FalloDeEspera extends Error {
  constructor(motivo, mensaje) {
    super(mensaje);
    this.motivo = motivo;
  }
}

/** Lo que tarda la promesa, o "tarde" si pasan esos ms. El reloj es el de Node: corre aunque el navegador esté parado. */
async function antesDe(ms, promesa) {
  promesa.catch(() => {}); // si gana el reloj, puede fallar después, cuando se cierra la página
  let reloj;
  const tarde = new Promise((listo) => (reloj = setTimeout(listo, ms, "tarde")));
  return Promise.race([promesa.then((valor) => ({ valor })), tarde]).finally(() => clearTimeout(reloj));
}

/**
 * Hace un paso con tope. Si no termina, falla, y mira si el navegador dibuja para decir por qué: en total, tope + margen ms.
 * paso: cómo se llama en el mensaje («el gesto»).
 */
export async function conTope(page, paso, hacer, { tope = TOPE, margen = MARGEN } = {}) {
  const r = await antesDe(tope, (async () => hacer())());
  if (r !== "tarde") return r.valor;
  const cuadros = page.evaluate((n) => new Promise((listo) => requestAnimationFrame(function otro() { n-- > 0 ? requestAnimationFrame(otro) : listo(); })), CUADROS);
  const dibuja = await antesDe(margen, cuadros).catch(() => "tarde");
  if (dibuja === "tarde") throw new FalloDeEspera("sin-dibujar", `el navegador dejó de dibujar: ${paso} no terminó en ${tope} ms y no se sabe dónde quedó la página`);
  throw new FalloDeEspera("sin-terminar", `${paso} no terminó en ${tope} ms, aunque ahora el navegador dibuja`);
}

/** Mide algo en la página, con tope. */
export const medir = (page, funcion, dato, opciones) => conTope(page, "la medición", () => page.evaluate(funcion, dato), opciones);

/** A cuántos px del borde de arriba de la pantalla está el elemento con ese id. */
export const alturaDe = (page, id, opciones) => medir(page, (id) => Math.round(document.getElementById(id).getBoundingClientRect().top), id, opciones);

/** Espera a que el navegador dibuje dos cuadros. */
export const dosCuadros = (page, opciones) => medir(page, () => new Promise((listo) => requestAnimationFrame(() => requestAnimationFrame(() => listo()))), undefined, opciones);

/** Abre una página en un contexto nuevo, con tope. Todavía no hay página donde mirar si el navegador dibuja: solo se sabe que no respondió. */
export async function abrirPagina(navegador, contexto, { tope = ABRIR } = {}) {
  const r = await antesDe(tope, navegador.newContext(contexto).then((nuevo) => nuevo.newPage()));
  if (r === "tarde") throw new FalloDeEspera("sin-responder", `el navegador no respondió: abrir una página no terminó en ${tope} ms`);
  return r.valor;
}

/** Cierra la página y su contexto, con tope. */
export const cerrarPagina = (page) => conTope(page, "cerrar la página", () => page.context().close(), { tope: ABRIR });

/**
 * Empieza a mirar el desplazamiento de la página. Va antes del gesto, para no perderse ni el movimiento ni scrollend.
 * Devuelve:
 * - hacer(gesto): hace el gesto, con tope.
 * - quieta(): espera a que termine y dice { y, movio, aviso, cuadros, pausa }. Terminó cuando, después del último cambio de
 *   scrollY, llegó scrollend y hubo varios cuadros seguidos sin cambios; sin scrollend, cuando pasó más tiempo dibujando así.
 *   Un scrollend a mitad de camino no alcanza: si la página se vuelve a mover, se empieza de nuevo.
 * - corrio(px): espera a que se haya corrido más de px desde que se empezó a mirar. false si dibuja y no se corre.
 * Todas tiran FalloDeEspera si se cumple el tope.
 */
export async function observar(page, { tope = TOPE, margen = MARGEN } = {}) {
  const empezar = () => page.evaluate(() => {
    window.__desplazamiento?.dejar();
    const d = { desde: scrollY, y: scrollY, movio: false, aviso: false, estables: 0, quieto: 0, cuadros: 0, dibujado: 0, pausa: 0, ultimo: performance.now(), alDibujar: null };
    const deNuevo = () => Object.assign(d, { aviso: false, estables: 0, quieto: 0 });
    const mirar = () => {
      if (scrollY === d.y) return false;
      d.y = scrollY;
      d.movio = true;
      deNuevo();
      return true;
    };
    const alTerminar = (e) => {
      if (e.target !== document) return;
      mirar();
      d.aviso = true;
    };
    let cuadro = requestAnimationFrame(function dibujar() {
      cuadro = requestAnimationFrame(dibujar);
      const ahora = performance.now();
      const paso = ahora - d.ultimo;
      d.ultimo = ahora;
      d.pausa = Math.max(d.pausa, paso);
      d.cuadros++;
      // Una pausa larga cuenta como un cuadro lento: no es tiempo que la página haya pasado quieta.
      d.dibujado += Math.min(paso, 100);
      if (!mirar()) {
        d.estables++;
        d.quieto += Math.min(paso, 100);
      }
      d.alDibujar?.();
    });
    d.deNuevo = deNuevo;
    d.dejar = () => {
      cancelAnimationFrame(cuadro);
      document.removeEventListener("scroll", mirar, true);
      document.removeEventListener("scrollend", alTerminar, true);
      removeEventListener("touchend", deNuevo, true);
    };
    document.addEventListener("scroll", mirar, true);
    document.addEventListener("scrollend", alTerminar, true);
    // Al soltar el dedo, la página se acomoda: lo de antes no cuenta.
    addEventListener("touchend", deNuevo, { capture: true, passive: true });
    window.__desplazamiento = d;
  });
  await conTope(page, "empezar a mirar la página", empezar, { tope, margen });

  const esperar = async (pedido) => {
    const enLaPagina = page.evaluate(
      ({ px, tope, CUADROS, SIN_AVISO, SIN_MOVERSE }) =>
        new Promise((listo) => {
          const d = window.__desplazamiento;
          // Los cuadros de antes de esperar no cuentan. El scrollend sí: puede haber llegado entre el gesto y esta espera.
          Object.assign(d, { estables: 0, quieto: 0, cuadros: 0, dibujado: 0, pausa: 0 });
          const responder = (como) => {
            clearTimeout(reloj);
            d.alDibujar = null;
            const pausa = Math.round(Math.max(d.pausa, performance.now() - d.ultimo));
            listo({ como, y: scrollY, movio: d.movio, aviso: d.aviso, cuadros: d.cuadros, dibujado: Math.round(d.dibujado), pausa });
          };
          const reloj = setTimeout(() => responder("tope"), tope);
          d.alDibujar = () => {
            if (px !== undefined) {
              if (Math.abs(scrollY - d.desde) > px) responder("corrida");
              else if (d.estables >= CUADROS && d.quieto >= SIN_MOVERSE) responder("en su lugar");
            } else if (d.estables >= CUADROS && (d.movio ? d.aviso || d.quieto >= SIN_AVISO : d.quieto >= SIN_MOVERSE)) responder("quieta");
          };
        }),
      { ...pedido, tope, CUADROS, SIN_AVISO, SIN_MOVERSE },
    );
    const respuesta = await antesDe(tope + margen, enLaPagina);
    if (respuesta === "tarde") throw new FalloDeEspera("sin-dibujar", `el navegador dejó de dibujar y tampoco respondió en ${tope + margen} ms: no se sabe dónde quedó la página`);
    const r = respuesta.valor;
    if (r.como !== "tope") return r;
    const datos = `scrollY ${r.y}, ${r.cuadros} cuadros en ${tope} ms, la pausa más larga de ${r.pausa} ms`;
    if (r.dibujado < tope / 2) throw new FalloDeEspera("sin-dibujar", `el navegador dejó de dibujar: no se sabe dónde quedó la página (${datos})`);
    throw new FalloDeEspera("sin-parar", `la página no terminó de desplazarse (${datos})`);
  };
  return {
    hacer: (gesto) => conTope(page, "el gesto", gesto, { tope, margen }),
    quieta: () => esperar({}),
    corrio: async (px) => (await esperar({ px })).como === "corrida",
  };
}

/** Hace el gesto y espera a que la página termine de desplazarse. */
export async function desplazar(page, gesto, opciones) {
  const mirada = await observar(page, opciones);
  await mirada.hacer(gesto);
  return mirada.quieta();
}

/**
 * Llena la última tarjeta de texto del mazo, que está fuera de la pantalla y con la animación de entrada sin empezar, hasta el
 * borde y deMas px más. Dice cuánto pasa del borde y si el encaje quedó suave.
 */
export const llenarTarjeta = (page, deMas) =>
  medir(page, (deMas) => {
    const tarjeta = [...document.querySelectorAll(".cap-mazo .cap-tarjeta[data-texto]")].at(-1);
    const relleno = tarjeta.querySelector("[data-relleno]") ?? tarjeta.querySelector(".cap-texto").appendChild(Object.assign(document.createElement("div"), { style: "margin: 0" }));
    relleno.dataset.relleno = "";
    relleno.style.height = "0";
    const disponible = tarjeta.offsetHeight;
    tarjeta.style.minHeight = "0";
    const falta = disponible - tarjeta.offsetHeight;
    tarjeta.style.minHeight = "";
    relleno.style.height = `${falta + deMas}px`;
    dispatchEvent(new Event("resize"));
    return { alto: tarjeta.offsetHeight - disponible, suave: "snapLibre" in document.documentElement.dataset };
  }, deMas);

/** Falla si, con la página ya quieta, ninguna tarjeta quedó en su lugar: justo debajo de la línea fija. */
export async function comprobarEncaje(page, opciones) {
  const { corrida, suave } = await medir(page, () => {
    const hilo = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);
    return {
      corrida: Math.min(...[...document.querySelectorAll(".cap-mazo .cap-tarjeta")].filter((t) => t.offsetParent !== null).map((t) => Math.abs(Math.round(t.getBoundingClientRect().top - hilo)))),
      suave: "snapLibre" in document.documentElement.dataset,
    };
  }, undefined, opciones);
  if (!(corrida < 4)) throw new Error(`no encajó: la pantalla quedó entre dos tarjetas, a ${corrida}px de la más cercana${suave ? ", con el encaje suave" : ""}`);
}
