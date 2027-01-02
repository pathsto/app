// El recorrido de una clase en el navegador, como lectura continua: todos los pasos seguidos en una sola página, en el
// orden de la clase. Cada paso se completa con su acción: escribir y guardar en una pregunta previa, una práctica o una
// entrega; responder todas las preguntas de un chequeo; elegir la decisión antes de leer. Una lectura o un recurso se
// completan al llegar a ellos (scrollear hasta el paso equivale al «Seguir» de antes). La pregunta del alias y el aviso
// para guardar el avance no viven acá: están en Mi avance.
// El progreso se guarda en este navegador, por carrera (o base, en una materia común), id de clase, de paso y de
// pregunta, que son los mismos en todos los idiomas: cambiar de idioma no lo pierde. Con una llave de «Llevar mi avance»,
// viaja cifrado a los otros dispositivos (sesion-cliente.ts, que lo sincroniza solo).
import { claveLocal as claveDeClase } from "./local";
import { avisoDeClase, fechaAlCompletar, marcaAlCompletar, terminoAntes } from "./clase-terminada";
import { cambiosDe, confirmarPlan, guardarClaseTerminada, marcasDeClase, tramoSuyo } from "./clase-suya";
import { leerEstadoLocal } from "./avance";
import type { TramoConEvaluacion } from "./combinada";
import { guardarTerminado } from "./terminado";
import { logro } from "./avisos";
import { claseTerminada } from "./avisos-cliente";
import { quedan } from "./recorrido";
import { comparar, NO_SE } from "./decisiones";
import { iniciarLectura } from "./lectura-cliente";
import { tPagina } from "./textos";

interface Estado {
  completos: string[];
  /** Cuándo completó cada paso (ISO 8601), para la tira de actividad de Mi avance. Los pasos de antes no tienen. */
  fechas: Record<string, string>;
  entregas: Record<string, string>;
  /** Cuándo se guardó cada entrega (ISO 8601): al llevar el avance, de dos entregas distintas queda la más nueva. */
  entregadas?: Record<string, string>;
  autoev: Record<string, { respuesta: string; correcta: boolean | null }>;
}

const vacio = (): Estado => ({ completos: [], fechas: {}, entregas: {}, autoev: {} });

export async function iniciarClase(raiz: HTMLElement) {
  // data-carrera es el ámbito del avance: la carrera o, en una materia común, su base (la API lo guarda como carrera).
  const carrera = raiz.dataset.carrera!;
  const clase = raiz.dataset.clase!;
  const claveLocal = claveDeClase(carrera, clase, raiz.dataset.antes);
  const pasos = [...raiz.querySelectorAll<HTMLElement>(".gufa-paso")];
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => raiz.querySelector<T>(sel)!;
  const t = tPagina();

  const local = (): Estado => {
    try {
      const e = { ...vacio(), ...JSON.parse(localStorage.getItem(claveLocal) ?? "{}") };
      if (!e.fechas || typeof e.fechas !== "object") e.fechas = {};
      return e;
    } catch {
      return vacio();
    }
  };
  // Los caminos que aprueban este tramo al terminar las clases que piden: se guarda apenas se completa la última (terminado.ts).
  const terminados: (TramoConEvaluacion & { camino: string })[] = JSON.parse(raiz.dataset.terminado ?? "[]");
  // Si además piden una evaluación que cubre solo algunas clases, lo guarda combinada.ts. Ese código se baja solo si hace falta.
  const conEvaluacion = terminados.filter((m) => m.evaluacion);
  const guardarTramo = () => {
    if (conEvaluacion.length) void import("./combinada-cliente").then((x) => x.guardarCombinadas(conEvaluacion, raiz.dataset.antes)).catch(() => {});
    for (const m of terminados)
      guardarTerminado(m.camino, tramoSuyo(m, raiz.dataset.antes), (ambito, c) => {
        const e = leerEstadoLocal(localStorage.getItem(claveDeClase(ambito, c, raiz.dataset.antes)));
        return e ? { pasos: e.completos.length, fecha: Object.values(e.fechas).sort().at(-1) } : undefined;
      });
  };
  const guardarLocal = () => localStorage.setItem(claveLocal, JSON.stringify(estado));

  let estado: Estado = local();
  // Si en esta visita se completó un paso, terminar la clase en esta visita puede mostrar abajo el aviso para guardar
  // el avance (AvisoGuardar.html, que vive en Mi avance). Abrir una clase ya terminada no muestra nada nuevo.
  let pasoEnEstaVisita = false;
  // Los pasos que se completaron en esta página, para la marca de clase terminada (clase-terminada.ts). Vive en la memoria de la página: no
  // entra lo que llega de otro dispositivo ni lo de antes de recargar.
  const aca = new Set<string>();
  // Los pasos que se le sumaron a la clase después de publicarla. A quien ya la había terminado se le ofrecen, sin quitársela.
  const cambios = cambiosDe(carrera, clase);
  let pruebaSinAprobar = false;
  iniciarLectura(raiz);
  // Se dibuja al final de este arranque, cuando ya están todas las piezas (las soluciones, el índice de pasos…).
  // Si llega avance de otro dispositivo (la llave sincroniza sola), se suma a lo que se ve.
  guardarTramo();
  // Si la prueba del tramo pregunta por lo que enseñan los pasos nuevos y no la aprobó, el aviso lo dice.
  // Se mira de nuevo cuando llega avance: la puede haber aprobado en otro dispositivo.
  function mirarPrueba() {
    if (!cambios.some((c) => c.prueba)) return;
    void import("./evaluarte-cliente").then((x) => {
      pruebaSinAprobar = !x.evaluacionLocal(carrera, clase.split("/")[0]).verdaderoFalso;
      dibujarSumados();
    }).catch(() => {});
  }
  mirarPrueba();
  addEventListener("gufa:avance", () => {
    estado = local();
    guardarTramo();
    mirarPrueba();
    dibujar();
  });

  // --- Guardado, en este navegador.
  async function guardarEntrega(paso: string, contenido: string) {
    estado.entregas[paso] = contenido;
    estado.entregadas = { ...estado.entregadas, [paso]: new Date().toISOString() };
    guardarLocal();
  }
  // Un paso se completa una vez: con doble toque, o con su botón dos veces, el segundo espera al primero.
  const completando = new Map<string, Promise<void>>();
  function completar(paso: string): Promise<void> {
    if (estado.completos.includes(paso)) return Promise.resolve();
    const enCurso = completando.get(paso);
    if (enCurso) return enCurso;
    const p = (async () => {
      const antes = [...estado.completos];
      if (!antes.includes(paso)) estado.completos.push(paso), aca.add(paso);
      estado.fechas[paso] ??= fechaAlCompletar(cambios, new Date(), raiz.dataset.piso);
      guardarLocal();
      const marca = marcaAlCompletar(pasos.map((li) => li.dataset.paso!), raiz.dataset.version!, paso, antes, aca, new Date().toISOString());
      if (marca) {
        guardarClaseTerminada(carrera, clase, marca, raiz.dataset.antes);
        void confirmarPlan(carrera, clase, marca, raiz.dataset.antes);
      }
      guardarTramo();
      // El primer paso completo de una clase ya es un logro (avisos.ts): una clase puede llevar días. La pregunta previa
      // no: contestar lo que uno cree antes de leer todavía no es aprender.
      if (pasos.find((li) => li.dataset.paso === paso)?.dataset.tipo === "pregunta_previa") return;
      pasoEnEstaVisita = true;
      logro(`empezada:${claveLocal}`);
    })().finally(() => completando.delete(paso));
    completando.set(paso, p);
    return p;
  }
  async function guardarRespuesta(pregunta: string, respuesta: string, correcta: boolean | null) {
    estado.autoev[pregunta] = { respuesta, correcta };
    guardarLocal();
    raiz.dispatchEvent(new CustomEvent("gufa:respuesta", { detail: pregunta }));
  }

  // --- Dibujo: los pasos completos y el que falta se marcan en el encabezado de cada paso y en la barra de progreso.
  function actualIndice() {
    return pasos.findIndex((li) => !estado.completos.includes(li.dataset.paso!));
  }

  function dibujar() {
    const actual = actualIndice();
    pasos.forEach((li, i) => {
      const completo = estado.completos.includes(li.dataset.paso!);
      li.classList.toggle("completo", completo);
      li.classList.toggle("actual", i === actual);
      const estadoPaso = li.querySelector<HTMLElement>(".gufa-paso-estado")!;
      estadoPaso.textContent = completo ? t("paso.hecho") : i === actual ? t("paso.ahora") : "";
    });

    // Resumen de arriba: pasos hechos y tiempo que queda.
    const hechos = pasos.filter((li) => estado.completos.includes(li.dataset.paso!)).length;
    const queda = pasos.filter((li) => !estado.completos.includes(li.dataset.paso!)).reduce((a, li) => a + Number(li.dataset.min ?? 0), 0);
    $("#progreso-hechos").textContent = t("progreso.hechos", { hechos, n: pasos.length });
    const conserva = cambios.length > 0 && terminoAntes(cambios, estado, marcasDeClase(carrera, clase, raiz.dataset.antes));
    $("#progreso-resta").textContent = actual === -1 || conserva ? t("progreso.terminaste") : quedan(queda, Number($("#progreso").dataset.total), t);
    raiz.querySelectorAll<HTMLElement>(".gufa-progreso-barra span").forEach((seg) => {
      const i = pasos.findIndex((li) => li.dataset.paso === seg.dataset.paso);
      seg.className = estado.completos.includes(seg.dataset.paso!) ? "hecho" : i === actual ? "actual" : "";
    });
    $("#fin").hidden = actual !== -1;
    // Terminar la clase es un logro: sin llave, debajo puede aparecer el aviso para guardar el avance (AvisoGuardar.html).
    if (actual === -1) terminada();
    dibujarSumados();
    dibujarDecision();
    dibujarSoluciones();
  }

  // Qué pasa con los pasos que se sumaron: si sigue terminada o si hace falta hacerlos.
  function dibujarSumados() {
    const caja = raiz.querySelector<HTMLElement>("#sumados");
    if (!caja) return;
    const texto = avisoDeClase(t, cambios, estado, marcasDeClase(carrera, clase, raiz.dataset.antes), (id) => pasos.find((li) => li.dataset.paso === id)?.dataset.titulo ?? id, pruebaSinAprobar, pasos.map((li) => li.dataset.paso!));
    if (caja.textContent !== texto) caja.textContent = texto;
    caja.hidden = !texto;
  }

  function terminada() {
    logro(`clase:${claveLocal}`);
    // Solo si se terminó en esta visita: al abrir una clase ya terminada, el aviso no aparece abajo (correría la página).
    if (pasoEnEstaVisita) claseTerminada(raiz);
  }

  function dibujarDecision() {
    const caja = raiz.querySelector<HTMLElement>("#decision");
    if (!caja) return;
    // Hasta responder su pregunta en el chequeo se puede cambiar; después queda cerrada.
    const respondida = caja.dataset.pregunta! in estado.autoev;
    for (const r of caja.querySelectorAll<HTMLInputElement>("input[name=decision]")) r.disabled = respondida;
  }

  // La decisión está tomada si se eligió (también «Todavía no sé») o si ya se respondió su pregunta en el chequeo.

  const mostrarError = (li: HTMLElement, e: unknown) => {
    const el = li.querySelector<HTMLElement>(".gufa-error")!;
    el.textContent = e instanceof Error ? t("guardar.error", { msg: e.message }) : t("guardar.errorSolo");
    el.hidden = false;
  };

  // --- Las soluciones, cada una en su propia página (internal/sitio/clase_solucion.go). Se traen cuando el navegador está libre y quedan
  // dentro de la clase, ocultas hasta entregar (o hasta anotar el intento): así se ven al momento, también si después se
  // corta la señal. Si se entrega antes de que lleguen, «Trayendo la solución…» ocupa el alto que van a tener (data-estado=
  // "cargando"); si no se pueden traer (sin señal, por ejemplo), dice qué pasó, con «Probar de nuevo» y el enlace a su página,
  // y vuelve a intentar sola cuando vuelve la señal.
  const cargas = new Map<HTMLElement, Promise<void>>();
  const traerSolucion = (el: HTMLElement): Promise<void> => {
    if (!el.dataset.solucion || el.dataset.cargada !== undefined) return Promise.resolve();
    if (!cargas.has(el)) {
      const carga = (async () => {
        const r = await fetch(el.dataset.solucion!);
        if (!r.ok) throw new Error(String(r.status));
        const doc = new DOMParser().parseFromString(await r.text(), "text/html");
        const traida = doc.querySelector<HTMLElement>("main .gufa-solucion");
        if (!traida) throw new Error("sin solución");
        // La hoja de KaTeX, si la solución tiene fórmulas y la clase no la pedía.
        const hoja = doc.querySelector<HTMLLinkElement>('link[rel="stylesheet"][href*="/medios/katex/"]');
        if (hoja && !document.querySelector(`link[href="${hoja.getAttribute("href")}"]`)) document.head.append(hoja.cloneNode());
        if (traida.lang) el.lang = traida.lang;
        el.replaceChildren(...traida.childNodes);
        el.dataset.cargada = "";
        delete el.dataset.estado;
      })();
      carga.catch(() => cargas.delete(el));
      cargas.set(el, carga);
    }
    return cargas.get(el)!;
  };
  const mostrarSolucion = (el: HTMLElement) => {
    el.hidden = false;
    if (el.dataset.cargada !== undefined) return;
    el.dataset.estado = "cargando";
    traerSolucion(el).catch(() => {
      if (el.dataset.cargada !== undefined) return;
      el.dataset.estado = "error";
      el.querySelector(".gufa-solucion-motivo")!.textContent = t(navigator.onLine ? "clase.solucionFalla" : "clase.solucionSinSenal");
    });
  };
  const soluciones = [...raiz.querySelectorAll<HTMLElement>(".gufa-solucion[data-solucion]")];
  for (const el of soluciones) {
    el.addEventListener("click", (e) => {
      if ((e.target as Element).closest("[data-accion=reintentar]")) mostrarSolucion(el);
    });
  }
  const precargar = () => soluciones.forEach((el) => traerSolucion(el).catch(() => {}));
  if ("requestIdleCallback" in window) requestIdleCallback(precargar, { timeout: 4000 });
  else setTimeout(precargar, 1500);
  // Al volver la señal: lo que no llegó, de nuevo (la que está a la vista, con su «Trayendo…»).
  addEventListener("online", () => soluciones.forEach((el) => (el.hidden ? traerSolucion(el).catch(() => {}) : mostrarSolucion(el))));

  // --- Soluciones bloqueadas hasta anotar el intento (práctica y error planteado). Se abren al guardar la entrega o al
  // pulsar «Ya anoté mi intento» (para quien trabaja en papel); el estado persiste en este navegador.
  const claveIntento = (paso: string) => `gufa:intento:${carrera}:${clase}:${paso}`;
  // El intento cuenta cuando está guardado (la entrega superó su mínimo al pulsar «Guardar»), cuando la persona
  // confirmó «Ya anoté mi intento» en ese paso, o cuando el paso ya está completo. Un borrador corto que «Guardar»
  // rechazó no habilita la solución.
  const intentoPuesto = (paso: string) =>
    estado.completos.includes(paso) || !!localStorage.getItem(claveIntento(paso)) || (estado.entregas[paso] ?? "").trim().length > 0;
  // El ocultamiento inicial de las soluciones sin intento se aplica una sola vez (al arrancar); después, cada dibujar()
  // solo las abre cuando corresponde, sin pelearse con quien las abrió a mano (una prueba, una vista de impresión).
  let solucionesIniciadas = false;
  const dibujarSoluciones = () => {
    for (const el of soluciones) {
      const paso = (el.closest(".gufa-paso") as HTMLElement | null)?.dataset.paso;
      if (!paso) continue;
      const boton = raiz.querySelector<HTMLElement>(`.gufa-paso[data-paso="${CSS.escape(paso)}"] [data-accion=intento]`);
      const nota = raiz.querySelector<HTMLElement>(`.gufa-paso[data-paso="${CSS.escape(paso)}"] .gufa-intento-nota`);
      if (intentoPuesto(paso)) {
        mostrarSolucion(el);
        if (boton) boton.hidden = true;
        if (nota) nota.textContent = t("intento.listo");
      } else if (!solucionesIniciadas) {
        el.hidden = true;
        if (boton) boton.hidden = false;
        if (nota) nota.textContent = t("intento.nota");
      }
    }
    solucionesIniciadas = true;
  };
  for (const b of raiz.querySelectorAll<HTMLButtonElement>("[data-accion=intento]")) {
    b.addEventListener("click", () => {
      const paso = (b.closest(".gufa-paso") as HTMLElement | null)?.dataset.paso;
      if (!paso) return;
      localStorage.setItem(claveIntento(paso), new Date().toISOString());
      dibujarSoluciones();
    });
  }

  // --- Las lecturas y los recursos se completan al llegar a ellos (llegar = desplazarse hasta tenerlos a la vista,
  // como el «Seguir» de antes). El observador dispara cuando el paso entra en la mitad de arriba de la pantalla, y
  // recién después del primer desplazamiento: al abrir, nadie «llegó» a ningún paso todavía.
  let llegando = false;
  addEventListener("scroll", () => (llegando = true), { passive: true, once: true });
  const vistos = new IntersectionObserver(
    (entries) => {
      if (!llegando) return;
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const li = e.target as HTMLElement;
        vistos.unobserve(li);
        void completar(li.dataset.paso!).then(dibujar).catch((err) => mostrarError(li, err));
      }
    },
    { rootMargin: "0px 0px -50% 0px" },
  );
  for (const li of pasos) {
    if (li.dataset.tipo === "lectura" || li.dataset.tipo === "recurso") vistos.observe(li);
  }

  // --- Cada paso
  for (const li of pasos) {
    const paso = li.dataset.paso!;
    const tipo = li.dataset.tipo!;

    // Textos: recuperar lo guardado o el borrador, y guardar borrador mientras escribe.
    const area = li.querySelector<HTMLTextAreaElement>(".gufa-texto");
    if (area) {
      const claveBorrador = `gufa:borrador:${carrera}:${clase}:${paso}`;
      area.value = estado.entregas[paso] ?? localStorage.getItem(claveBorrador) ?? localStorage.getItem(`gufa:borrador:${clase}:${paso}`) ?? area.value;
      area.addEventListener("input", () => localStorage.setItem(claveBorrador, area.value));
    }

    li.querySelector<HTMLButtonElement>("[data-accion=completar]")?.addEventListener("click", async (e) => {
      const b = e.currentTarget as HTMLButtonElement;
      b.disabled = true;
      try {
        await completar(paso);
        dibujar();
      } catch (err) {
        mostrarError(li, err);
      } finally {
        b.disabled = false;
      }
    });

    li.querySelector<HTMLButtonElement>("[data-accion=entregar]")?.addEventListener("click", async (e) => {
      const b = e.currentTarget as HTMLButtonElement;
      const valor = area!.value.trim();
      const min = Number(area!.dataset.min ?? 1);
      const err = li.querySelector<HTMLElement>(".gufa-error")!;
      if (valor.length < min) {
        err.textContent = t("guardar.masTexto", { n: min });
        err.hidden = false;
        return;
      }
      err.hidden = true;
      b.disabled = true;
      try {
        await guardarEntrega(paso, valor);
        await completar(paso);
        localStorage.removeItem(`gufa:borrador:${carrera}:${clase}:${paso}`);
        localStorage.removeItem(`gufa:borrador:${clase}:${paso}`);
        dibujar(); // muestra la solución (si la hay) y se queda en el paso para leerla
        if (tipo === "entrega") li.querySelector(".gufa-paso-estado")!.textContent = t("paso.entregada");
      } catch (er) {
        mostrarError(li, er);
      } finally {
        b.disabled = false;
      }
    });

    if (tipo === "autoevaluacion") iniciarAutoevaluacion(li, paso);
  }
  iniciarDecision();

  // --- La decisión antes de leer (lib/decision.ts): una pregunta de un chequeo, en su tarjeta antes de la primera
  // lectura. Se elige sin ver la respuesta, se guarda como una respuesta más de la clase (antes-<pregunta>, con correcta
  // en null: no es nota) y se puede cambiar hasta responder esa pregunta en su chequeo; ahí el chequeo recuerda qué se
  // había elegido.
  function iniciarDecision() {
    const caja = raiz.querySelector<HTMLElement>("#decision");
    if (!caja) return;
    const id = caja.dataset.decision!;
    const pregunta = caja.dataset.pregunta!;
    const liPaso = raiz.querySelector<HTMLElement>(`.gufa-paso[data-paso="${CSS.escape(caja.dataset.paso!)}"]`);
    const numero = liPaso ? Number(liPaso.dataset.i) + 1 : 0;
    const radios = [...caja.querySelectorAll<HTMLInputElement>("input[name=decision]")];
    const estadoTexto = caja.querySelector<HTMLElement>(".gufa-decision-elegida")!;
    // Clonar el formato de la opción sin volver a interpretar el DOM como HTML.
    // El traductor necesita el final del texto para decidir la puntuación.
    const mostrarDecision = (destino: HTMLElement, clave: string, elegida: string) => {
      const opcion = radios.find((r) => r.value === elegida)?.parentElement?.querySelector("span");
      const marca = "\uFFFC";
      const valor = marca + (opcion?.textContent ?? "");
      const mensaje = t(clave, { opcion: valor, href: "#paso", n: numero });
      const [inicio, resto] = mensaje.split(valor);
      destino.replaceChildren(inicio);
      if (resto === undefined) return;
      if (opcion) destino.append(...Array.from(opcion.childNodes, (n) => n.cloneNode(true)));
      const enlace = /<a href="#paso">([^<]+)<\/a>/.exec(resto);
      if (!enlace) {
        destino.append(resto);
        return;
      }
      const a = document.createElement("a");
      a.setAttribute("href", `#${liPaso?.id ?? "clase"}`);
      a.textContent = enlace[1];
      destino.append(resto.slice(0, enlace.index), a, resto.slice(enlace.index + enlace[0].length));
    };
    const pintar = () => {
      const elegida = estado.autoev[id]?.respuesta;
      const respondida = pregunta in estado.autoev;
      for (const r of radios) {
        r.checked = r.value === elegida;
        r.disabled = respondida;
      }
      caja.classList.toggle("elegida", elegida !== undefined);
      if (elegida === undefined) estadoTexto.replaceChildren();
      else mostrarDecision(estadoTexto, respondida ? "decision.yaRespondiste" : elegida === NO_SE ? "decision.elegisteNoSe" : "decision.elegiste", elegida);
      // En el chequeo, junto a la devolución de esa pregunta: qué había elegido antes de leer.
      // Dice si lo elegido antes era la correcta: coincidir con la respuesta de después no es acertar.
      const q = raiz.querySelector<HTMLElement>(`.gufa-pregunta[data-pregunta="${CSS.escape(pregunta)}"]`);
      const antes = q?.querySelector<HTMLElement>(".gufa-antes");
      if (q && antes) {
        antes.hidden = elegida === undefined;
        if (elegida !== undefined) mostrarDecision(antes, `decision.${comparar(elegida, estado.autoev[pregunta]?.respuesta, q.dataset.correcta!)}`, elegida);
      }
    };
    for (const r of radios)
      r.addEventListener("change", async () => {
        try {
          await guardarRespuesta(id, r.value, null);
        } catch (e) {
          estadoTexto.textContent = e instanceof Error ? t("guardar.error", { msg: e.message }) : t("guardar.errorSolo");
          return;
        }
        pintar();
        dibujar();
      });
    // Al responder la pregunta en su chequeo, la decisión se cierra y el chequeo la recuerda.
    raiz.addEventListener("gufa:respuesta", pintar);
    pintar();
  }

  function iniciarAutoevaluacion(li: HTMLElement, paso: string) {
    const items = [...li.querySelectorAll<HTMLLIElement>(".gufa-pregunta")];

    const revisarFin = async () => {
      if (items.every((q) => q.dataset.pregunta! in estado.autoev) && !estado.completos.includes(paso)) {
        await completar(paso);
        dibujar(); // se queda en el paso para leer la devolución
      }
    };

    // Después de Responder (o de autocorregirse), el foco va a la devolución: el botón queda deshabilitado u oculto y, si
    // no, el foco caería en la página.
    const enfocar = (q: HTMLLIElement) => {
      const dev = q.querySelector<HTMLElement>(".gufa-devolucion")!;
      dev.tabIndex = -1;
      dev.focus();
    };
    const mostrarDevolucion = (q: HTMLLIElement, respuesta: string, correcta: boolean | null, autocorregida: boolean) => {
      q.classList.add("respondida");
      q.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLButtonElement>("input, textarea, .gufa-responder").forEach((el) => (el.disabled = true));
      const dev = q.querySelector<HTMLElement>(".gufa-devolucion")!;
      dev.hidden = false;
      const res = q.querySelector<HTMLElement>(".gufa-resultado")!;
      if (q.dataset.tipo === "opcion") {
        const radio = q.querySelector<HTMLInputElement>(`input[value="${CSS.escape(respuesta)}"]`);
        if (radio) radio.checked = true;
        q.querySelector<HTMLInputElement>(`input[value="${q.dataset.correcta}"]`)?.parentElement?.classList.add("correcta");
        res.textContent = t(correcta ? "autoev.correcta" : "autoev.incorrecta");
        res.lang = t.idioma;
        res.className = `gufa-resultado ${correcta ? "ok" : "mal"}`;
      } else {
        q.querySelector<HTMLTextAreaElement>("textarea")!.value = respuesta;
        const auto = q.querySelector<HTMLElement>(".gufa-autocorreccion")!;
        auto.hidden = autocorregida;
        res.textContent = autocorregida ? t("autoev.tePusiste", { nota: t(correcta === true ? "autoev.bien" : correcta === false ? "autoev.mal" : "autoev.aMedias") }) : "";
        res.lang = t.idioma;
      }
    };

    for (const q of items) {
      const id = q.dataset.pregunta!;
      const guardada = estado.autoev[id];
      if (guardada) mostrarDevolucion(q, guardada.respuesta, guardada.correcta, true);

      q.querySelector<HTMLButtonElement>(".gufa-responder")!.addEventListener("click", async () => {
        try {
          if (q.dataset.tipo === "opcion") {
            const elegida = q.querySelector<HTMLInputElement>("input:checked");
            if (!elegida) return;
            const correcta = elegida.value === q.dataset.correcta;
            await guardarRespuesta(id, elegida.value, correcta);
            mostrarDevolucion(q, elegida.value, correcta, true);
            enfocar(q);
            await revisarFin();
          } else {
            const t = q.querySelector<HTMLTextAreaElement>("textarea")!.value.trim();
            if (t.length < 5) return;
            // Primero muestra la respuesta modelo; se guarda cuando el alumno se autocorrige.
            mostrarDevolucion(q, t, null, false);
            enfocar(q);
          }
        } catch (e) {
          mostrarError(li, e);
        }
      });

      q.querySelectorAll<HTMLButtonElement>(".gufa-autocorreccion button").forEach((b) =>
        b.addEventListener("click", async () => {
          const correcta = b.dataset.correcta === "true" ? true : b.dataset.correcta === "false" ? false : null;
          const t = q.querySelector<HTMLTextAreaElement>("textarea")!.value.trim();
          try {
            await guardarRespuesta(id, t, correcta);
            mostrarDevolucion(q, t, correcta, true);
            enfocar(q);
            await revisarFin();
          } catch (e) {
            mostrarError(li, e);
          }
        }),
      );
    }
  }

  dibujar();
  raiz.dataset.listo = ""; // ya juntó lo de este navegador con lo de la cuenta (lo esperan las pruebas)
}
