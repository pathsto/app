// Recorrido de una clase en el navegador, de a un paso por pantalla. Un paso se abre cuando se completa el anterior.
// Cada pantalla (un paso o la decisión antes de leer) tiene su dirección (#paso-<id>, #decision), Anterior y Seguir.
// Seguir solo lleva hacia adelante y dice adónde («Seguir: <paso>»). La decisión se abre al terminar la pregunta previa y
// el repaso, que van antes. Un paso queda hecho con su botón (en una lectura o un recurso, también con Seguir: no hay
// nada que contestar), al guardar lo escrito o al responder todas las preguntas de un chequeo.
// «Ver todo junto» muestra todos los pasos seguidos, para imprimir o buscar; sin JS se ven así.
// El progreso se guarda en este navegador. Con una llave de «Llevar mi avance», viaja cifrado a los otros dispositivos
// (sesion-cliente.ts, que lo sincroniza solo).
// El progreso va por carrera (o base, en una materia común), id de clase, de paso y de pregunta, que son los mismos en todos los idiomas: cambiar de idioma no lo pierde.
import { claveLocal as claveDeClase } from "./local";
import { avisoDeClase, fechaAlCompletar, marcaAlCompletar, terminoAntes } from "./clase-terminada";
import { cambiosDe, confirmarPlan, guardarClaseTerminada, marcasDeClase, tramoSuyo } from "./clase-suya";
import { leerEstadoLocal } from "./avance";
import type { TramoConEvaluacion } from "./combinada";
import { guardarTerminado } from "./terminado";
import { logro } from "./avisos";
import { claseTerminada, pausaEntrePasos } from "./avisos-cliente";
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
  // Las pantallas en orden: los pasos y, entre ellos, la decisión antes de leer.
  const pantallas = [...raiz.querySelectorAll<HTMLElement>(".gufa-pantalla")];
  const minutos = (li: HTMLElement) => Number(li.dataset.min ?? 0);
  const CLAVE_VISTA = "gufa:vista";
  // Lo que completa o responde un paso: en un paso bloqueado no se puede usar.
  const PARA_RESPONDER = "[data-accion], .gufa-texto, .gufa-opciones input, .gufa-texto-pregunta, .gufa-responder, .gufa-autocorreccion button";
  let todo = localStorage.getItem(CLAVE_VISTA) === "todo";
  // La pantalla que se ve en la vista de a un paso. null: todavía no se eligió (la elige el primer dibujar()).
  let visible: HTMLElement | null = null;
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
  // Si en esta visita se completó un paso: entonces la pausa hasta la pantalla siguiente es el momento del aviso para
  // guardar (AvisoGuardar.astro), y terminar la clase lo muestra abajo. Abrir una clase ya terminada no muestra nada nuevo.
  let pasoEnEstaVisita = false;
  // Los pasos que se completaron en esta página, para la marca de clase terminada (clase-terminada.ts). Vive en la memoria de la página: no
  // entra lo que llega de otro dispositivo ni lo de antes de recargar.
  const aca = new Set<string>();
  // Los pasos que se le sumaron a la clase después de publicarla. A quien ya la había terminado se le ofrecen, sin quitársela.
  const cambios = cambiosDe(carrera, clase);
  let pruebaSinAprobar = false;
  const voz = iniciarLectura(raiz);
  // Se dibuja con lo que hay en este navegador. Si la dirección nombra un paso, ese.
  dibujar();
  desdeDireccion(false);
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
  // Un paso se completa una vez: con doble toque, o con su botón y Seguir a la vez, el segundo espera al primero.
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
      // no: contestar lo que uno cree antes de leer todavía no es aprender, y no saca la pregunta del alias.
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

  // --- Dibujo: los pasos completos y el actual se pueden ver; los siguientes, bloqueados. La decisión, cuando están hechos
  // todos los pasos que van antes (la pregunta previa y el repaso): si no, Seguir llevaría a una pantalla que no se puede
  // pasar y que vuelve atrás.
  // Declaradas como function para que existan desde el primer dibujar(), que corre antes de llegar a estas líneas.
  function actualIndice() {
    return pasos.findIndex((li) => !estado.completos.includes(li.dataset.paso!));
  }
  function abierta(el: HTMLElement) {
    return !el.classList.contains("bloqueado");
  }

  function dibujar() {
    const actual = actualIndice();
    pasos.forEach((li, i) => {
      const completo = estado.completos.includes(li.dataset.paso!);
      // Uno hecho no se bloquea, aunque antes haya uno que se sumó después.
      const bloqueado = actual !== -1 && i > actual && !completo;
      li.classList.toggle("completo", completo);
      li.classList.toggle("actual", i === actual);
      li.classList.toggle("bloqueado", bloqueado);
      // Bloqueado, se ve en «Ver todo junto» y se puede leer (letra, voz, fichas), pero no completar ni responder.
      for (const el of li.querySelectorAll<HTMLButtonElement | HTMLInputElement | HTMLTextAreaElement>(PARA_RESPONDER)) {
        if (bloqueado && !el.disabled) {
          el.disabled = true;
          el.dataset.bloqueo = "";
        } else if (!bloqueado && "bloqueo" in el.dataset) {
          el.disabled = false;
          delete el.dataset.bloqueo;
        }
      }
      const estadoPaso = li.querySelector<HTMLElement>(".gufa-paso-estado")!;
      estadoPaso.textContent = t(completo ? "paso.hecho" : i === actual ? "paso.ahora" : "paso.bloqueado");
      estadoPaso.title = bloqueado ? t("paso.seAbre") : "";
      const enIndice = raiz.querySelector<HTMLElement>(`.gufa-indice-pasos li[data-paso="${CSS.escape(li.dataset.paso!)}"]`);
      if (enIndice) {
        enIndice.className = completo ? "completo" : i === actual ? "actual" : bloqueado ? "bloqueado" : "";
        enIndice.querySelector(".gufa-indice-estado")!.textContent = completo ? `· ${t("paso.hecho")}` : i === actual ? `· ${t("paso.ahora")}` : "";
        const a = enIndice.querySelector("a")!;
        if (bloqueado) a.setAttribute("aria-disabled", "true");
        else a.removeAttribute("aria-disabled");
      }
    });

    // Resumen de arriba: pasos hechos y tiempo que queda.
    const hechos = pasos.filter((li) => estado.completos.includes(li.dataset.paso!)).length;
    const queda = pasos.filter((li) => !estado.completos.includes(li.dataset.paso!)).reduce((a, li) => a + minutos(li), 0);
    $("#progreso-hechos").textContent = t("progreso.hechos", { hechos, n: pasos.length });
    const conserva = cambios.length > 0 && terminoAntes(cambios, estado, marcasDeClase(carrera, clase, raiz.dataset.antes));
    $("#progreso-resta").textContent = actual === -1 || conserva ? t("progreso.terminaste") : quedan(queda, Number($("#progreso").dataset.total), t);
    raiz.querySelectorAll<HTMLElement>(".gufa-progreso-barra span").forEach((seg) => {
      const i = pasos.findIndex((li) => li.dataset.paso === seg.dataset.paso);
      seg.className = estado.completos.includes(seg.dataset.paso!) ? "hecho" : i === actual ? "actual" : "";
    });
    $("#fin").hidden = actual !== -1;
    // Terminar la clase es un logro: sin llave, debajo puede aparecer el aviso para guardar el avance (AvisoGuardar.astro).
    if (actual === -1) terminada();
    dibujarSumados();
    dibujarDecision();
    if (!visible || !abierta(visible)) visible = inicial();
    mostrar();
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
    const antes = pantallas.slice(0, pantallas.indexOf(caja)).filter((p) => p.classList.contains("gufa-paso"));
    const bloqueada = !antes.every((li) => estado.completos.includes(li.dataset.paso!));
    caja.classList.toggle("bloqueado", bloqueada);
    // Hasta responder su pregunta en el chequeo se puede cambiar; bloqueada, todavía no se puede elegir.
    const respondida = caja.dataset.pregunta! in estado.autoev;
    for (const r of caja.querySelectorAll<HTMLInputElement>("input[name=decision]")) r.disabled = bloqueada || respondida;
    const aviso = caja.querySelector<HTMLElement>(".gufa-decision-elegida")!;
    if (!(caja.dataset.decision! in estado.autoev)) aviso.textContent = bloqueada ? t("paso.seAbre") : "";
    const enIndice = raiz.querySelector<HTMLElement>(".gufa-indice-pasos li.gufa-indice-decision");
    if (enIndice) {
      enIndice.classList.toggle("bloqueado", bloqueada);
      const a = enIndice.querySelector("a")!;
      if (bloqueada) a.setAttribute("aria-disabled", "true");
      else a.removeAttribute("aria-disabled");
    }
  }

  // La decisión está tomada si se eligió (también «Todavía no sé») o si ya se respondió su pregunta en el chequeo.
  function decidida(caja: HTMLElement) {
    return caja.dataset.decision! in estado.autoev || caja.dataset.pregunta! in estado.autoev;
  }
  function escapar(x: string) {
    return x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  // Lo que se ve es el paso actual y no tiene nada que contestar (una lectura o un recurso): Seguir lo completa.
  function seguirCompleta() {
    const actual = pasos[actualIndice()];
    return !!actual && actual === visible && (actual.dataset.tipo === "lectura" || actual.dataset.tipo === "recurso");
  }

  // La pantalla con que arranca: la del paso actual o, si la decisión va justo antes y todavía no se eligió, la decisión.
  function inicial(): HTMLElement {
    const actual = actualIndice();
    const li = actual === -1 ? pasos.at(-1)! : pasos[actual];
    const k = pantallas.indexOf(li);
    const antes = pantallas[k - 1];
    const decision = raiz.querySelector<HTMLElement>("#decision");
    if (antes && antes === decision && !(decision.dataset.decision! in estado.autoev)) return antes;
    return li;
  }

  // Muestra la pantalla visible (o todas, en «Ver todo junto») y arma Anterior y Seguir.
  function mostrar() {
    raiz.dataset.vista = todo ? "todo" : "paso";
    const boton = $<HTMLButtonElement>("#ver-todo");
    boton.hidden = false;
    boton.setAttribute("aria-pressed", String(todo));
    boton.textContent = t(todo ? "recorrido.verDeAUno" : "recorrido.verTodo");
    for (const p of pantallas) {
      if (p !== visible) voz?.detenerSi(p);
      p.hidden = !todo && p !== visible;
    }
    // En «Ver todo junto», lo que viene después de la pregunta previa o de la decisión sin hacer se ve solo por su título:
    // así no se lee antes de pensar. Al imprimir y sin JS se ve todo (gufa.css lo aplica solo en pantalla).
    // La decisión cuenta como hecha si se eligió o si ya se respondió su pregunta en el chequeo (ahí queda cerrada).
    // Si lo que falta es la decisión pero todavía está cerrada (falta el repaso), el aviso nombra el tipo del paso que falta
    // («Falta: Repaso», no su título, que fuera de contexto no se entiende) y enlaza a él.
    const tope = pantallas.findIndex((p) =>
      p.id === "decision"
        ? !(p.dataset.decision! in estado.autoev) && !(p.dataset.pregunta! in estado.autoev)
        : p.dataset.tipo === "pregunta_previa" && !estado.completos.includes(p.dataset.paso!),
    );
    pantallas.forEach((p, k) => {
      const espera = tope !== -1 && k > tope;
      if (espera) p.dataset.espera = "";
      else delete p.dataset.espera;
      // El aviso, con un enlace a lo que falta. En la decisión va dentro de su tarjeta; en un paso, debajo del título.
      let aviso = p.querySelector<HTMLElement>(".gufa-espera");
      if (!espera) {
        if (aviso) aviso.hidden = true;
        return;
      }
      if (!aviso) {
        aviso = document.createElement("p");
        aviso.className = "gufa-espera";
        const texto = p.querySelector(".gufa-decision-texto");
        if (texto) texto.append(aviso);
        else p.querySelector(".gufa-paso-cabecera")!.after(aviso);
      }
      let falta = pantallas[tope];
      if (falta.id === "decision" && falta.classList.contains("bloqueado"))
        falta = pantallas.slice(0, tope).find((x) => x.classList.contains("gufa-paso") && !estado.completos.includes(x.dataset.paso!)) ?? falta;
      aviso.innerHTML =
        falta.id === "decision"
          ? t("recorrido.esperaDecision", { href: "#decision" })
          : t("recorrido.esperaPaso", { href: `#${falta.id}`, paso: escapar(falta.dataset.tipoNombre!) });
      aviso.hidden = false;
    });
    const nav = $("#paso-nav");
    nav.hidden = todo;
    if (todo || !visible) return;
    const k = pantallas.indexOf(visible);
    const anterior = pantallas[k - 1];
    const siguiente = pantallas[k + 1];
    const ant = $<HTMLAnchorElement>("#paso-anterior");
    ant.hidden = !anterior;
    if (anterior) ant.href = `#${anterior.id}`;
    // Seguir lleva a la pantalla siguiente si ya se abrió, o si lo que se ve es una lectura o un recurso por terminar (Seguir
    // lo completa). Si no, lleva hasta el paso actual: puede venir antes, si se sumó después de hacer lo que se ve. Si lo que se
    // ve es el paso actual y tiene algo que contestar, falta terminarlo, aunque lo que sigue ya esté hecho. La decisión es algo para contestar: sin elegir (o «Todavía
    // no sé»), Seguir no aparece.
    const seguir = $<HTMLAnchorElement>("#paso-seguir");
    const actual = pasos[actualIndice()];
    const sinDecidir = visible.id === "decision" && !decidida(visible);
    const destino = sinDecidir || (visible === actual && !seguirCompleta())
      ? null
      : siguiente && (abierta(siguiente) || seguirCompleta())
        ? siguiente
        : actual && actual !== visible
          ? actual
          : null;
    seguir.hidden = !destino;
    const falta = $("#paso-falta");
    falta.hidden = !!destino || !siguiente;
    falta.textContent = t(sinDecidir ? "recorrido.faltaDecision" : "recorrido.falta");
    if (destino) {
      seguir.href = `#${destino.id}`;
      const nombre = destino.id === "decision" ? t("decision.rotulo") : destino.dataset.titulo || destino.dataset.tipoNombre!;
      $("#paso-seguir-texto").textContent = t("recorrido.seguirA", { paso: nombre });
    }
    raiz.querySelectorAll<HTMLElement>(".gufa-indice-pasos li").forEach((li) => {
      const a = li.querySelector("a")!;
      if (a.getAttribute("href") === `#${visible!.id}`) a.setAttribute("aria-current", "step");
      else a.removeAttribute("aria-current");
    });
  }

  // Ir a una pantalla: la muestra, sube al principio de la clase y deja la dirección en la barra (con historia, para que
  // «atrás» del navegador vuelva al paso anterior).
  function ir(p: HTMLElement, { historia = true, foco = true } = {}) {
    if (!abierta(p)) p = inicial();
    const otra = p !== visible;
    visible = p;
    // La pausa entre dos pasos: antes de subir, así lo que aparece o se va arriba no corre la pantalla que viene.
    if (otra && pasoEnEstaVisita) pausaEntrePasos();
    if (todo) {
      p.scrollIntoView({ block: "start" });
    } else {
      mostrar();
      raiz.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
    if (historia && location.hash !== `#${p.id}`) history.pushState(null, "", `#${p.id}`);
    if (foco) p.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
  }
  // Al completar el paso visible, la pantalla siguiente.
  function avanzar() {
    const k = visible ? pantallas.indexOf(visible) : -1;
    const siguiente = pantallas[k + 1];
    if (siguiente && abierta(siguiente)) ir(siguiente);
  }

  // Una dirección de la página: un paso, la decisión o algo adentro (una sección de una lectura).
  function desdeDireccion(historia: boolean, foco = false) {
    const id = decodeURIComponent(location.hash.slice(1));
    const el = id ? document.getElementById(id) : null;
    const p = el?.closest<HTMLElement>(".gufa-pantalla");
    if (!p || !raiz.contains(p)) return false;
    if (p === visible && el !== p) return true; // una sección de la lectura que ya se ve: el navegador la busca
    visible = abierta(p) ? p : inicial();
    mostrar();
    if (!abierta(p) || !historia) history.replaceState(null, "", `#${visible.id}`);
    const seccion = el && el !== p && abierta(p);
    // En «Ver todo junto», hasta el paso; de a un paso, al principio de la clase.
    (seccion ? el : todo ? visible : raiz).scrollIntoView({ block: "start" });
    // Al cambiar de paso con atrás o adelante del navegador, el foco va al título del paso, como con Seguir.
    if (foco && !seccion) visible.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
    return true;
  }
  addEventListener("hashchange", () => desdeDireccion(false, true));
  pantallas.forEach((p) => p.querySelector("h2")?.setAttribute("tabindex", "-1"));

  // Anterior, Seguir y el índice de pasos: sin recargar, con historia. Seguir desde una lectura o un recurso por terminar
  // primero lo completa, como su botón; un segundo toque mientras guarda no hace nada. Guardar es al instante, así que el
  // segundo toque de un doble toque llega con la pantalla siguiente ya a la vista: si esa también es una lectura, Seguir
  // no la completa por un momento, así un doble toque cuenta un solo paso.
  let siguiendo = false;
  let completoHasta = 0;
  const CALMA_SEGUIR = 500;
  // Al pasar de pantalla, lo que queda bajo el dedo es otra cosa (Seguir hacia otro paso o, en una pantalla corta,
  // «Siguiente», el enlace a la clase que viene). Dentro de la calma, el toque que el navegador cuenta como doble, o uno
  // en el mismo lugar que cae en otra cosa que Seguir, es el segundo de un doble toque y no hace nada. Seguir otra vez
  // sí anda (completar dos veces ya no puede: CALMA_SEGUIR, abajo), y un toque en otro lugar también.
  let calma = { hasta: 0, x: 0, y: 0 };
  document.addEventListener(
    "click",
    (e) => {
      if (performance.now() >= calma.hasta) return;
      const enSeguir = e.target instanceof Element && !!e.target.closest("#paso-seguir");
      const mismoLugar = Math.hypot(e.clientX - calma.x, e.clientY - calma.y) <= 24;
      if (e.detail < 2 && (enSeguir || !mismoLugar)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    { capture: true },
  );
  for (const a of raiz.querySelectorAll<HTMLAnchorElement>("#paso-anterior, #paso-seguir, .gufa-indice-pasos a")) {
    a.addEventListener("click", async (e) => {
      const destino = document.getElementById(a.getAttribute("href")!.slice(1));
      if (!destino || !pantallas.includes(destino)) return;
      e.preventDefault();
      if (a.getAttribute("aria-disabled") === "true") return;
      a.closest("details")?.removeAttribute("open");
      // Con el teclado (detail 0) no hay dedo que se quede: sin calma.
      if (a.id === "paso-seguir" && e.detail > 0) calma = { hasta: performance.now() + CALMA_SEGUIR, x: e.clientX, y: e.clientY };
      if (a.id === "paso-seguir" && seguirCompleta()) {
        if (siguiendo || e.detail > 1 || performance.now() < completoHasta) return;
        siguiendo = true;
        completoHasta = performance.now() + CALMA_SEGUIR;
        const li = visible!;
        try {
          await completar(li.dataset.paso!);
        } catch (err) {
          mostrarError(li, err);
          return;
        } finally {
          siguiendo = false;
        }
        dibujar();
      }
      ir(destino);
    });
  }
  $("#ver-todo").addEventListener("click", () => {
    todo = !todo;
    if (todo) localStorage.setItem(CLAVE_VISTA, "todo");
    else localStorage.removeItem(CLAVE_VISTA);
    mostrar();
    visible?.scrollIntoView({ block: "start" });
  });
  // Al imprimir se ven todos los pasos (styles: @media print); los <details> de la lectura, abiertos.

  const mostrarError = (li: HTMLElement, e: unknown) => {
    const el = li.querySelector<HTMLElement>(".gufa-error")!;
    el.textContent = e instanceof Error ? t("guardar.error", { msg: e.message }) : t("guardar.errorSolo");
    el.hidden = false;
  };

  // --- Las soluciones, cada una en su propia página (lib/soluciones.ts). Se traen cuando el navegador está libre y quedan
  // dentro de la clase, ocultas hasta entregar: así se ven al momento, también si después se corta la señal. Si se entrega
  // antes de que lleguen, «Trayendo la solución…» ocupa el alto que van a tener (data-estado="cargando"); si no se pueden
  // traer (sin señal, por ejemplo), dice qué pasó, con «Probar de nuevo» y el enlace a su página, y vuelve a intentar
  // sola cuando vuelve la señal.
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
        el.innerHTML = traida.innerHTML;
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

    const solucion = li.querySelector<HTMLElement>(".gufa-solucion");
    if (solucion && estado.completos.includes(paso)) mostrarSolucion(solucion);

    li.querySelector<HTMLButtonElement>("[data-accion=completar]")?.addEventListener("click", async (e) => {
      const b = e.currentTarget as HTMLButtonElement;
      b.disabled = true;
      try {
        await completar(paso);
        dibujar();
        avanzar();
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
        dibujar();
        if (solucion) mostrarSolucion(solucion); // muestra la solución y se queda en el paso para leerla; Seguir ya se ve
        else avanzar();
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

  // --- La decisión antes de leer (lib/decision.ts): una pregunta de un chequeo, en su pantalla antes de la primera lectura. Se elige sin ver la
  // respuesta, se guarda como una respuesta más de la clase (antes-<pregunta>, con correcta en null: no es nota) y se puede
  // cambiar hasta responder esa pregunta en su chequeo; ahí el chequeo recuerda qué se había elegido.
  function iniciarDecision() {
    const caja = raiz.querySelector<HTMLElement>("#decision");
    if (!caja) return;
    const id = caja.dataset.decision!;
    const pregunta = caja.dataset.pregunta!;
    const liPaso = raiz.querySelector<HTMLElement>(`.gufa-paso[data-paso="${CSS.escape(caja.dataset.paso!)}"]`);
    const numero = liPaso ? Number(liPaso.dataset.i) + 1 : 0;
    const radios = [...caja.querySelectorAll<HTMLInputElement>("input[name=decision]")];
    const estadoTexto = caja.querySelector<HTMLElement>(".gufa-decision-elegida")!;
    // La opción como está en la tarjeta, con su formato: es HTML armado en el build (lib/en-linea.ts), sin nada del texto
    // crudo. Con textContent, una fórmula se leería dos veces: KaTeX la escribe para el lector de pantalla y para la vista.
    const opcion = (k: string) => radios.find((r) => r.value === k)?.parentElement?.querySelector("span")?.innerHTML ?? "";
    const pintar = () => {
      const elegida = estado.autoev[id]?.respuesta;
      const respondida = pregunta in estado.autoev;
      for (const r of radios) {
        r.checked = r.value === elegida;
        r.disabled = respondida || caja.classList.contains("bloqueado");
      }
      caja.classList.toggle("elegida", elegida !== undefined);
      // Cerrada hasta terminar lo de antes (se ve así en «Ver todo junto»): lo dice.
      estadoTexto.innerHTML =
        elegida === undefined
          ? caja.classList.contains("bloqueado") ? t("paso.seAbre") : ""
          : respondida
            ? t("decision.yaRespondiste", { opcion: opcion(elegida), href: `#${liPaso?.id ?? "clase"}`, n: numero })
            : elegida === NO_SE
              ? t("decision.elegisteNoSe", { n: numero })
              : t("decision.elegiste", { opcion: opcion(elegida), n: numero });
      // En el chequeo, junto a la devolución de esa pregunta: qué había elegido antes de leer.
      // Dice si lo elegido antes era la correcta: coincidir con la respuesta de después no es acertar.
      const q = raiz.querySelector<HTMLElement>(`.gufa-pregunta[data-pregunta="${CSS.escape(pregunta)}"]`);
      const antes = q?.querySelector<HTMLElement>(".gufa-antes");
      if (q && antes) {
        antes.hidden = elegida === undefined;
        if (elegida !== undefined) antes.innerHTML = t(`decision.${comparar(elegida, estado.autoev[pregunta]?.respuesta, q.dataset.correcta!)}`, { opcion: opcion(elegida) });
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
        mostrar(); // con la decisión tomada, aparece Seguir y «Ver todo junto» ya muestra lo que viene después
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
        dibujar(); // se queda en el paso para leer la devolución; Seguir ya se ve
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
  // Si la dirección nombraba un paso que se abrió con lo que trajo la cuenta, ahora sí.
  if (location.hash && location.hash !== `#${visible?.id}`) desdeDireccion(false);
  raiz.dataset.listo = ""; // ya juntó lo de este navegador con lo de la cuenta (lo esperan las pruebas)
}
