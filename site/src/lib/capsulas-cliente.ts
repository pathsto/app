// La página de una unidad de un curso en cápsulas, en el navegador (docs/capsulas.md). Poco JS sobre un HTML que ya se
// lee entero sin él:
//   · cada tarjeta muestra primero el texto y el botón «Ya leí, preguntame», que lo pliega y muestra las preguntas: se
//     contestan de memoria, sin el texto a la vista, con la devolución enseguida; al contestarlas todas, el texto vuelve
//     y aparece «Siguiente» (sin JS se lee todo, y la respuesta de cada pregunta está en un plegable);
//   · al contestar todas las preguntas de una cápsula, queda leída: se guarda en este navegador, como el avance de una
//     clase (gufa:<curso>:<unidad>/<NN>, paso «leida»), y viaja con la llave de «Llevar mi avance» si hay una;
//   · en un atajo, una parte sin preguntas queda leída con «Marcar como leída», y no vuelve en los repasos;
//   · se ve cuántas leíste en la unidad, y al entrar la página lleva a la primera sin leer;
//   · los repasos que tocan hoy (capsulas-repaso.ts) aparecen intercalados con las cápsulas nuevas, a partir de ahí; en la
//     página de repaso del curso (soloRepaso), solos.
import { claveLocal, hayLlave } from "./local";
import { logro } from "./avisos";
import { iniciarRecorrido } from "./atajo-cliente";
import { enRapido, apartadas, apartar, guardarLugar } from "./lugar";
import { LEIDA, claveRepaso, empezada, esRepaso, intercalar, leerEstado, leida, pendientes, todasRespondidas, type EstadoCapsula, type Pendiente } from "./capsulas-repaso";

interface PreguntaHtml {
  id: string;
  tipo: "opcion" | "abierta";
  enunciado: string;
  opciones?: string[];
  correcta?: number;
  respuesta: string;
  explicacion: string;
}
interface Datos {
  curso: string;
  repaso: number[];
  preguntas: string;
  entrar: string;
  catalogo: { id: string; version: string; sinPreguntas?: true }[];
  textos: Record<string, string>;
  repasoDe: { one: string; other: string };
  /** «3 de 8 · 1 leída» / «… 2 leídas»: con {aca}, {total} y {n}. */
  progresoAca: { one: string; other: string };
  /** La página de repaso del curso: sin cápsulas nuevas, solo los repasos de hoy. */
  soloRepaso?: boolean;
}
type DelCurso = { capsulas: Record<string, { titulo: string; href: string; version: string; preguntas: PreguntaHtml[] }> };

export async function iniciarCapsulas(raiz: HTMLElement) {
  const datos = JSON.parse(raiz.querySelector("[data-capsulas-datos]")!.textContent ?? "{}") as Datos;
  const { curso, textos } = datos;
  const mazo = raiz.querySelector<HTMLOListElement>("[data-mazo], [data-continua]")!;
  const continua = mazo.hasAttribute("data-continua");
  const tarjetas = [...mazo.querySelectorAll<HTMLLIElement>("li[data-id]")];
  /** Una optativa o una a elección. */
  // En el recorrido rápido, también las que no son suyas (lib/lugar.ts).
  const esLibre = (li?: HTMLLIElement) => !!li && (enRapido() ? !("rapida" in li.dataset) : "libre" in li.dataset);
  const tarjetaDe = (id: string) => tarjetas.find((li) => li.dataset.id === id);
  raiz.dataset.listo = "";
  if (raiz.hasAttribute("data-atajo")) {
    const idiomas = document.querySelectorAll<HTMLAnchorElement>(".encabezado a.idioma");
    for (const enlace of idiomas) enlace.referrerPolicy = "no-referrer";
    const conservarAncla = () => {
      // Solo destinos públicos de esta unidad. Al salir de uno, limpiá el anterior.
      const id = location.hash.slice(1);
      const destino = /^(?:c-\d{2}(?:-pregunta-\d+|-practica|-solucion)?|cap-fin)$/.test(id) && document.getElementById(id);
      const ancla = destino && mazo.contains(destino) ? destino.id : "";
      for (const enlace of idiomas) enlace.hash = ancla;
    };
    conservarAncla();
    addEventListener("hashchange", conservarAncla);
  }

  // --- El avance, en este navegador: gufa:<curso>:<unidad>/<NN>, como el de una clase.
  const estados = new Map<string, EstadoCapsula>();
  const clave = (id: string) => claveLocal(curso, id);
  const estado = (id: string): EstadoCapsula => {
    if (!estados.has(id)) {
      let texto: string | null = null;
      try {
        texto = localStorage.getItem(clave(id));
      } catch {
        // Sin localStorage, el avance dura lo que dura la página.
      }
      estados.set(id, leerEstado(texto));
    }
    return estados.get(id)!;
  };
  const guardarLocal = (id: string) => {
    try {
      localStorage.setItem(clave(id), JSON.stringify(estado(id)));
    } catch {
      // Nada que hacer: sigue en memoria.
    }
  };

  async function responder(id: string, pregunta: string, respuesta: string, correcta: boolean | null) {
    const e = estado(id);
    e.autoev[pregunta] = { respuesta, correcta };
    if (esRepaso(pregunta)) e.repasos[pregunta] = new Date().toISOString();
    guardarLocal(id);
    // Al contestar en una optativa o en una a elección, la persona la empezó: desde ahora el plan la propone.
    if (!esRepaso(pregunta) && esLibre(tarjetaDe(id))) {
      guardarLugar(curso, { id, seccion: "memoria" });
      apartar(curso, id, false);
    }
    // Un repaso hecho es un logro (avisos.ts): sin llave, puede aparecer el aviso para guardar.
    if (esRepaso(pregunta)) logro(`repaso:${clave(id)}:${pregunta}:${e.repasos[pregunta].slice(0, 10)}`);
  }

  async function completar(id: string) {
    const e = estado(id);
    if (leida(e)) return;
    e.completos.push(LEIDA);
    e.fechas[LEIDA] ??= new Date().toISOString();
    guardarLocal(id);
    logro(`capsula:${clave(id)}`);
    dibujarAvance();
  }

  // --- Una pregunta en su tarjeta. El HTML ya está (lo arma la página o, en un repaso, armarPregunta).
  function prepararPregunta(form: HTMLFormElement, id: string, clavePregunta: string, alTerminar: () => void) {
    const tipo = form.dataset.tipo;
    armarControles(form);
    const devolucion = form.querySelector<HTMLElement>("[data-devolucion]")!;
    const respuesta = form.querySelector<HTMLDetailsElement>(".cap-respuesta")!;
    const autoevaluo = form.querySelector<HTMLElement>("[data-autoevaluo]");
    form.querySelector<HTMLElement>("[data-acciones]")!.hidden = false;
    const cerrar = () => {
      for (const x of form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLButtonElement>("input, textarea, [type=submit]")) x.disabled = true;
    };
    const mostrarOpcion = (elegida: number) => {
      const correcta = Number(form.dataset.correcta);
      const bien = elegida === correcta;
      const radios = form.querySelectorAll<HTMLInputElement>("input[type=radio]");
      radios.forEach((r, i) => {
        r.checked = i === elegida;
        r.closest("label")!.classList.toggle("cap-correcta", i === correcta);
        r.closest("label")!.classList.toggle("cap-incorrecta", i === elegida && !bien);
      });
      devolucion.textContent = bien ? textos.bien : textos.mal;
      devolucion.className = `cap-devolucion ${bien ? "cap-bien" : "cap-mal"}`;
      respuesta.open = true;
      cerrar();
    };
    // Al comprobar, el botón queda deshabilitado: el foco va a la devolución y no se pierde en la página.
    const enfocarDevolucion = () => devolucion.focus({ preventScroll: true });
    const mostrarAbierta = (texto: string, sabia: boolean | null) => {
      const area = form.querySelector<HTMLTextAreaElement>("textarea")!;
      area.value = texto;
      respuesta.open = true;
      cerrar();
      if (sabia === null) {
        autoevaluo!.hidden = false;
        return;
      }
      autoevaluo!.hidden = true;
      devolucion.textContent = `${textos.anotado} ${sabia ? textos.laSabia : textos.noDelTodo}.`;
      devolucion.className = `cap-devolucion ${sabia ? "cap-bien" : "cap-mal"}`;
    };
    // Lo que ya contestó antes, en este navegador o en la cuenta.
    const previa = estado(id).autoev[clavePregunta];
    if (previa && tipo === "opcion") mostrarOpcion(Number(previa.respuesta));
    else if (previa && tipo === "abierta") mostrarAbierta(previa.respuesta, previa.correcta);

    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (tipo === "opcion") {
        const elegida = form.querySelector<HTMLInputElement>("input[type=radio]:checked");
        if (!elegida) {
          devolucion.textContent = textos.elegi;
          devolucion.className = "cap-devolucion";
          return;
        }
        const n = Number(elegida.value);
        mostrarOpcion(n);
        enfocarDevolucion();
        await responder(id, clavePregunta, String(n), n === Number(form.dataset.correcta));
        alTerminar();
      } else {
        const texto = form.querySelector<HTMLTextAreaElement>("textarea")!.value.trim();
        if (!texto) {
          devolucion.textContent = textos.escribiAlgo;
          devolucion.className = "cap-devolucion";
          return;
        }
        mostrarAbierta(texto, null);
        devolucion.textContent = "";
        autoevaluo!.querySelector<HTMLButtonElement>("button")!.focus();
      }
    });
    autoevaluo?.addEventListener("click", async (ev) => {
      const boton = (ev.target as HTMLElement).closest<HTMLButtonElement>("[data-sabia]");
      if (!boton) return;
      const sabia = boton.dataset.sabia === "si";
      const texto = form.querySelector<HTMLTextAreaElement>("textarea")!.value.trim();
      mostrarAbierta(texto, sabia);
      enfocarDevolucion();
      await responder(id, clavePregunta, texto, sabia);
      alTerminar();
    });
  }

  // --- Las tarjetas de esta unidad.
  // La cápsula que se está leyendo, para el hilo: «3 de 8 · 2 leídas».
  let capsulaALaVista: HTMLLIElement | null = null;
  const enPantalla = new IntersectionObserver(
    (entradas) => {
      for (const e of entradas) if (e.isIntersecting) capsulaALaVista = (e.target as HTMLElement).closest<HTMLLIElement>("li[data-id]");
      dibujarAvance();
    },
    { rootMargin: "-45% 0px -45% 0px" },
  );
  for (const x of mazo.querySelectorAll<HTMLElement>(continua ? "li[data-id]" : "li[data-id] .cap-tarjeta")) enPantalla.observe(x);
  function dibujarAvance() {
    const leidas = tarjetas.filter((li) => leida(estado(li.dataset.id!))).length;
    // En la página de una sola parte, la marca va con el título, arriba.
    for (const li of tarjetas) (li.querySelector<HTMLElement>("[data-leida]") ?? raiz.querySelector<HTMLElement>(".cap-cabeza [data-leida]"))!.hidden = !leida(estado(li.dataset.id!));
    // Y en los contenidos de un atajo.
    for (const li of raiz.querySelectorAll<HTMLElement>("[data-parte]")) {
      const hecha = leida(estado(li.dataset.parte!));
      li.toggleAttribute("data-hecha", hecha);
      li.querySelector<HTMLElement>("[data-parte-leida]")!.hidden = !hecha;
    }
    // Al cierre del primer grupo sin ninguno hecho. Con uno de cada grupo no hay nada que elegir: lo que sigue es el plan.
    for (const a of raiz.querySelectorAll<HTMLAnchorElement>("[data-cierres]")) {
      const grupos = JSON.parse(a.dataset.cierres!) as { ids: string[]; href: string; que: string }[];
      const falta = grupos.find(({ ids }) => !ids.some((id) => leida(estado(id))));
      a.href = falta?.href ?? "../";
      // «Volver al recorrido» también va por ahí, pero dice siempre lo mismo.
      if (!a.dataset.hecho) continue;
      a.querySelector<HTMLElement>(".seguir-k")!.hidden = !falta;
      a.querySelector(".seguir-que")!.textContent = falta?.que ?? a.dataset.hecho;
    }
    const avance = raiz.querySelector<HTMLElement>(".cap-hilo-avance");
    if (!avance) return;
    avance.hidden = false;
    // Una optativa o una a elección cuenta en la barra recién cuando se leyó: saltearla no es una deuda.
    const barra = raiz.querySelector<HTMLProgressElement>("[data-progreso]")!;
    const total = tarjetas.filter((li) => !esLibre(li) || leida(estado(li.dataset.id!))).length;
    barra.hidden = !total;
    barra.max = total || 1;
    barra.value = leidas;
    const aca = tarjetas.indexOf(capsulaALaVista ?? tarjetas[0]) + 1;
    raiz.querySelector<HTMLElement>("[data-progreso-texto]")!.textContent = (leidas === 1 ? datos.progresoAca.one : datos.progresoAca.other)
      .replace("{aca}", String(aca))
      .replace("{n}", String(leidas))
      .replace("{total}", String(tarjetas.length));
  }
  // Las fases de una tarjeta: «leyendo» (el texto y el botón para pasar a las preguntas), «preguntas» (el texto plegado,
  // las preguntas a la vista) y «lista» (todo contestado: el texto vuelve y aparece «Siguiente»).
  const preguntasDe = (li: HTMLLIElement) => (li.dataset.preguntas ?? "").split(" ").filter(Boolean);
  // Cada cápsula son varias tarjetas de una pantalla: las de texto y una por pregunta. Al llegar a las preguntas (con el
  // botón o deslizando), las de texto se pliegan hasta contestar todo; así se contesta de memoria.
  function fase(li: HTMLLIElement, cual: "leyendo" | "preguntas" | "lista") {
    const antes = li.dataset.fase;
    li.dataset.fase = cual;
    if (antes === cual) return;
    // Lo que está a la vista se queda a la vista aunque arriba se plieguen o se abran tarjetas.
    const ancla = cual === "leyendo" ? null : tarjetaALaVista();
    for (const x of li.querySelectorAll<HTMLElement>("[data-texto]")) x.hidden = cual === "preguntas";
    // En un atajo, tampoco se ofrece volver a la lectura mientras está plegada.
    raiz.querySelector(`[data-parte="${li.dataset.id}"] [data-seccion="lectura"]`)?.parentElement?.toggleAttribute("hidden", cual === "preguntas");
    li.querySelector<HTMLElement>("[data-plegado]")!.hidden = cual !== "preguntas";
    li.querySelector<HTMLElement>("[data-ya]")!.hidden = cual !== "leyendo";
    li.querySelector<HTMLElement>(".cap-siguiente")!.hidden = cual !== "lista";
    if (ancla && li.contains(ancla)) ancla.scrollIntoView({ block: "start" });
    medirSnap();
  }
  // Un gesto (rueda, trackpad o dedo) avanza una tarjeta como mucho. scroll-snap-stop: always lo pide en el CSS, pero no
  // todos los navegadores lo cumplen con un gesto fuerte: al terminar el desplazamiento, si saltó más de una, vuelve a la
  // que seguía. Los saltos propios (Siguiente, retomar, el teclado) no son gestos y no se tocan. Con letra grande o zoom,
  // donde una tarjeta no entra en la pantalla, el snap pasa a ser suave (data-snap-libre) y no se corrige nada.
  let desdeGesto: HTMLElement | null = null;
  const empiezaGesto = () => {
    desdeGesto ??= tarjetaALaVista();
  };
  const visibles = () => [...mazo.querySelectorAll<HTMLElement>(".cap-tarjeta, #cap-fin")].filter((x) => x.offsetParent !== null);
  function alParar() {
    const desde = desdeGesto;
    desdeGesto = null;
    let aca = tarjetaALaVista();
    if (desde && aca && !("snapLibre" in document.documentElement.dataset)) {
      const lista = visibles();
      const i = lista.indexOf(desde);
      const j = lista.indexOf(aca);
      if (i >= 0 && j >= 0 && Math.abs(j - i) > 1) {
        aca = lista[i + Math.sign(j - i)];
        aca.scrollIntoView({ block: "start" });
        return; // Ese salto termina en otro alParar, que decide qué pasa con la tarjeta.
      }
    }
    if (aca) llegoA(aca);
    medirSnap();
  }
  // El texto se pliega solo con «Ya leí» o al quedarse en la primera pregunta después de haber parado en la última tarjeta
  // de texto: un desplazamiento que cruza tarjetas (un gesto fuerte, la tecla Fin) no pliega nada ni saltea texto sin leer.
  function llegoA(tarjeta: HTMLElement) {
    const li = tarjeta.closest<HTMLLIElement>("li[data-id]");
    if (!li || li.dataset.fase !== "leyendo") return;
    if (tarjeta.querySelector("[data-ya]")) li.dataset.visto = "";
    else if (tarjeta === li.querySelector("[data-pregunta-tarjeta]") && "visto" in li.dataset) fase(li, "preguntas");
  }
  /** Lo que tapa arriba la línea fija. En un atajo en compu no hay: el recorrido va al costado. */
  function altoHilo() {
    const hilo = raiz.querySelector<HTMLElement>(".cap-hilo, .recorrido");
    return !hilo || (hilo.matches(".recorrido") && matchMedia("(min-width: 80rem)").matches) ? 0 : hilo.offsetHeight;
  }
  function medirSnap() {
    const hilo = altoHilo();
    const alto = innerHeight - hilo;
    const fin = mazo.querySelector<HTMLElement>("#cap-fin");
    // Solo al llegar a #cap-fin (cuando supera la pantalla) se afloja el encaje, sin afectar las tarjetas anteriores.
    const enFinLargo = !desdeGesto && !!fin && !fin.hidden && fin.offsetHeight > alto + 2 && fin.getBoundingClientRect().top <= hilo + 40;
    // offsetHeight y no scrollHeight, que suma lo que la animación de entrada (cap-entra) corre hacia abajo en las que no se ven.
    const noEntra = enFinLargo || visibles().some((x) => x !== fin && x.offsetHeight > alto + 2);
    if (noEntra) document.documentElement.dataset.snapLibre = "";
    else delete document.documentElement.dataset.snapLibre;
  }
  if (!continua) {
    addEventListener("wheel", empiezaGesto, { passive: true });
    addEventListener("touchstart", empiezaGesto, { passive: true });
    if ("onscrollend" in window) addEventListener("scrollend", alParar);
    else {
      let quieto = 0;
      addEventListener("scroll", () => {
        clearTimeout(quieto);
        quieto = window.setTimeout(alParar, 150);
      }, { passive: true });
    }
    // Cuando #cap-fin con fuentes abiertas supera la pantalla, soltar el encaje al llegar ahí para deslizar sin trabas.
    const fin = mazo.querySelector<HTMLElement>("#cap-fin");
    if (fin && "IntersectionObserver" in window) new IntersectionObserver(() => medirSnap(), { threshold: [0, 0.25, 0.5] }).observe(fin);
    addEventListener("hashchange", medirSnap);
    // Si alguna tarjeta a la vista no entra en la pantalla (letra al doble, zoom), el snap deja de ser obligatorio.
    addEventListener("resize", medirSnap);
    // La letra que cambia (ajustes del sistema, zoom de texto) cambia el alto del mazo sin cambiar la ventana.
    if ("ResizeObserver" in window) new ResizeObserver(() => medirSnap()).observe(mazo);
    // Al abrir o cerrar un desplegable, recalcular el encaje enseguida para no trabar el scroll en celular.
    mazo.addEventListener("toggle", () => medirSnap(), true);
  }
  /** La tarjeta que ocupa la pantalla ahora: la primera cuyo borde de abajo está por debajo del hilo. */
  function tarjetaALaVista(): HTMLElement | null {
    const alto = altoHilo();
    return [...mazo.querySelectorAll<HTMLElement>(".cap-tarjeta, #cap-fin")].find((x) => !x.hidden && x.getBoundingClientRect().bottom > alto + 40) ?? null;
  }
  const faseSegunEstado = (li: HTMLLIElement) => fase(li, todasRespondidas(estado(li.dataset.id!), preguntasDe(li)) ? "lista" : "leyendo");
  for (const li of tarjetas) {
    const id = li.dataset.id!;
    if (!continua) {
      faseSegunEstado(li);
      const primeraPregunta = li.querySelector<HTMLElement>("[data-pregunta-tarjeta]")!;
      li.querySelector<HTMLButtonElement>("[data-preguntame]")!.addEventListener("click", () => {
        primeraPregunta.scrollIntoView({ block: "start" });
        fase(li, "preguntas");
        primeraPregunta.querySelector<HTMLElement>("h2, h3")!.focus({ preventScroll: true });
      });
    }
    for (const form of li.querySelectorAll<HTMLFormElement>("form.cap-pregunta")) prepararPregunta(form, id, form.dataset.pregunta!, () => terminar(li));
    const marcar = li.querySelector<HTMLElement>("[data-marcar]");
    if (marcar) prepararMarcar(marcar, id);
  }
  /** «Marcar como leída», en una parte sin preguntas: al tocarlo, en su lugar queda el aviso, que recibe el foco. */
  function prepararMarcar(caja: HTMLElement, id: string) {
    const boton = caja.querySelector("button")!;
    const aviso = caja.querySelector<HTMLElement>("[data-texto-marcada]")!;
    const marcada = () => {
      boton.hidden = true;
      aviso.textContent = aviso.dataset.textoMarcada!;
    };
    caja.hidden = false;
    if (leida(estado(id))) marcada();
    boton.addEventListener("click", () => {
      void completar(id);
      marcada();
      aviso.focus({ preventScroll: true });
    });
  }
  function terminar(li: HTMLLIElement) {
    if (!todasRespondidas(estado(li.dataset.id!), preguntasDe(li))) return;
    void completar(li.dataset.id!);
    if (continua) return;
    fase(li, "lista");
    // Si la tarjeta no entra (pantalla baja, letra grande), Seguir queda a la vista igual.
    const seguir = li.querySelector<HTMLElement>(".cap-siguiente")!;
    if (seguir.getBoundingClientRect().bottom > innerHeight) seguir.scrollIntoView({ block: "nearest" });
  }
  addEventListener("pageshow", (e) => e.persisted && (estados.clear(), dibujarAvance())); // con «atrás», lo hecho en otra página
  dibujarAvance();
  if (!continua) {
    medirSnap();
    const primera = tarjetaALaVista();
    if (primera) llegoA(primera);
  }

  // --- Sin llave, el aviso de que se guarda en este navegador, con el enlace a guardarlo en Mi avance.
  if (!hayLlave()) {
    const aviso = raiz.querySelector<HTMLElement>("[data-sesion]")!;
    aviso.querySelector<HTMLAnchorElement>("a")!.href = datos.entrar;
    aviso.hidden = false;
  }

  // --- Retomar: sin dirección de una tarjeta, a la primera sin leer de la unidad (si ya leyó alguna). Una optativa no se propone.
  const primeraSinLeer = tarjetas.find((li) => !esLibre(li) && !leida(estado(li.dataset.id!))) ?? null;
  const huboLectura = tarjetas.some((li) => leida(estado(li.dataset.id!)));

  // --- Dónde está la persona en el atajo. Antes de pedir los repasos, que pueden tardar; con ellos puestos, mira otra vez.
  const mirarRecorrido = raiz.hasAttribute("data-atajo") ? iniciarRecorrido(raiz, curso, (id) => leida(estado(id)) || (esLibre(tarjetaDe(id)) && (!empezada(estado(id)) || apartadas(curso).has(id)))) : undefined;

  // --- Al recargar, sigue donde estaba. El navegador vuelve a una altura que contaba el repaso, que todavía no entró, y WebKit salta al enlace.
  const volver = prepararVuelta();
  volver();

  // --- Los repasos de hoy, intercalados desde ahí. En la página de un cierre van después de su final, con un aviso arriba.
  const hayRepaso = raiz.querySelector<HTMLElement>("[data-hay-repaso]");
  const entradas = datos.catalogo.map(({ id, sinPreguntas }) => ({ id, estado: estado(id), preguntas: sinPreguntas ? [] : ["?"] }));
  if (pendientes(entradas, datos.repaso, new Date()).length) {
    try {
      const delCurso = (await fetch(datos.preguntas).then((r) => r.json())) as DelCurso;
      const lista = pendientes(
        entradas.map((x) => ({ ...x, preguntas: delCurso.capsulas[x.id]?.preguntas.map((q) => q.id) ?? [] })),
        datos.repaso,
        new Date(),
      );
      // Lo que se está leyendo queda donde estaba: no todos los navegadores compensan lo que entra arriba.
      const leyendo = loQueSeLee();
      const antes = leyendo?.getBoundingClientRect().top ?? 0;
      // Si ya leyó toda la unidad, los repasos van desde arriba, entre las cápsulas, y no juntos al fondo.
      intercalarRepasos(lista, delCurso, hayRepaso ? null : primeraSinLeer ?? tarjetas.find((li) => !leida(estado(li.dataset.id!))) ?? tarjetas[0] ?? null);
      // En el mazo, cada tarjeta se acomoda sola en la pantalla (scroll-snap) y sumarle un desplazamiento la correría de más,
      // salvo que haya una más alta que la pantalla: ahí no se acomodan, y volver al comienzo perdería el renglón.
      // Va dos veces: en Linux, WebKit suma a la primera su propio encaje, que tenía pendiente, y se pasa una tarjeta. La segunda
      // sale de la posición ya quieta; donde no hizo falta, no mueve nada. Son seguidas, así que no se llega a ver.
      for (let vez = 0; leyendo && vez < 2; vez++) {
        if (continua || "snapLibre" in document.documentElement.dataset) scrollBy({ top: leyendo.getBoundingClientRect().top - antes, behavior: "instant" });
        else leyendo.scrollIntoView({ block: "start", behavior: "instant" });
      }
      volver();
    } catch {
      // Sin el archivo de preguntas no hay repaso hoy; la unidad se lee igual.
    }
  }
  if (datos.soloRepaso) {
    // La página de repaso: dice si hoy no había nada.
    const hay = mazo.querySelectorAll(".cap-repaso").length > 0;
    raiz.querySelector<HTMLElement>("[data-sin-repasos]")!.hidden = hay;
    repasoListo();
  }
  /** «Listo el repaso de hoy», recién cuando se contestaron todos. */
  function repasoListo() {
    const forms = [...mazo.querySelectorAll<HTMLFormElement>(".cap-repaso form.cap-pregunta")];
    const contestada = (f: HTMLFormElement) => !!f.querySelector("[data-devolucion].cap-bien, [data-devolucion].cap-mal");
    if (hayRepaso) avisarRepaso(forms.filter((f) => !contestada(f)));
    const fin = raiz.querySelector<HTMLElement>("[data-con-repasos]");
    if (!fin) return;
    fin.hidden = !forms.length || !forms.every(contestada);
    medirSnap();
  }
  /** El aviso de arriba de un cierre: cuántas preguntas quedan y el enlace a la primera. Sin ninguna, se va, y lo que se lee no se mueve. */
  function avisarRepaso(faltan: HTMLFormElement[]) {
    const { uno, varios } = hayRepaso!.dataset;
    const quieto = mazo.querySelector("#cap-fin")!;
    const antes = quieto.getBoundingClientRect().top;
    hayRepaso!.hidden = !faltan.length;
    if (!faltan.length) return scrollBy({ top: quieto.getBoundingClientRect().top - antes, behavior: "instant" });
    hayRepaso!.querySelector("span")!.textContent = faltan.length === 1 ? uno! : varios!.replace("{n}", String(faltan.length));
    hayRepaso!.querySelector("a")!.hash = faltan[0].closest("li")!.id;
  }
  if (!location.hash && huboLectura && primeraSinLeer && window.scrollY < 40) {
    const destino = primeraSinLeer.previousElementSibling?.classList.contains("cap-repaso") ? primeraSinLeer.previousElementSibling : primeraSinLeer;
    destino.scrollIntoView({ block: "start" });
  }
  mirarRecorrido?.();

  /**
   * Guarda qué se estaba leyendo al irse y devuelve cómo volver ahí, que solo hace algo si la página se recargó y la persona no se movió.
   * Van dos lugares: lo que cruza el medio de la pantalla y la tarjeta que le sigue, por si aquello era un repaso que ya no está.
   * Antes de la primera tarjeta, el lugar es el comienzo de la página (id vacío). Arriba de todo y sin enlace no se guarda: ahí se retoma.
   */
  function prepararVuelta(): () => void {
    const CLAVE = "gufa-recarga";
    type Lugar = { id: string; top: number };
    let lugares: Lugar[] = [];
    const donde = (id: string) => (id ? document.getElementById(id) : document.body);
    try {
      const { ruta, lugares: guardados } = JSON.parse(sessionStorage.getItem(CLAVE) ?? "{}");
      const [entrada] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
      if (entrada?.type === "reload" && ruta === location.pathname) lugares = guardados;
    } catch {
      // Sin sessionStorage, queda donde lo deje el navegador.
    }
    addEventListener("pagehide", () => {
      const conId = [...mazo.querySelectorAll<HTMLElement>("[id]")].filter((el) => el.getClientRects().length);
      const top = (el: HTMLElement) => el.getBoundingClientRect().top;
      const leyendo = conId.findLast((el) => top(el) <= innerHeight / 2);
      const sigue = tarjetas.find((li) => top(li) > innerHeight / 2);
      const aca = scrollY > 0 && leyendo ? [leyendo, sigue].flatMap((el) => (el ? [{ id: el.id, top: top(el) }] : [])) : scrollY > 0 || location.hash ? [{ id: "", top: top(document.body) }] : [];
      try {
        sessionStorage.setItem(CLAVE, JSON.stringify({ ruta: location.pathname, lugares: aca }));
      } catch {
        // Lo mismo: sin sessionStorage no se guarda.
      }
    });
    if (!lugares.length) return () => {};
    const soltar = () => (lugares = []);
    for (const gesto of ["wheel", "touchstart", "pointerdown", "keydown"]) addEventListener(gesto, soltar, { once: true, passive: true });
    const volver = () => {
      const lugar = lugares.find(({ id }) => donde(id));
      // Dos veces, por lo mismo que al intercalar los repasos.
      for (let vez = 0; lugar && vez < 2; vez++) scrollBy({ top: donde(lugar.id)!.getBoundingClientRect().top - lugar.top, behavior: "instant" });
    };
    // WebKit salta al enlace cuando termina de cargar, a veces más de una vez: mientras eso puede pasar, cada salto se deshace.
    // Después se espera a que la página quede quieta, porque el mazo termina de acomodar la tarjeta. Desde ahí, si se mueve es
    // porque la movió la persona, aunque no haya un gesto: un lector de pantalla no da ninguno.
    const alCargar = () => {
      volver();
      addEventListener("scroll", volver, { passive: true });
      setTimeout(() => {
        removeEventListener("scroll", volver);
        let quieta = 0;
        const esperar = () => {
          clearTimeout(quieta);
          quieta = window.setTimeout(() => {
            removeEventListener("scroll", esperar);
            addEventListener("scroll", soltar, { once: true, passive: true });
          }, 150);
        };
        addEventListener("scroll", esperar, { passive: true });
        esperar();
      }, 300);
    };
    if (document.readyState === "complete") alCargar();
    else addEventListener("load", alCargar, { once: true });
    return volver;
  }

  /** El destino del enlace, si sigue arriba, donde lo dejó el salto; si no, lo que cruza el medio de la pantalla. */
  function loQueSeLee(): HTMLElement | null | undefined {
    if (scrollY <= 0) return null;
    const destino = document.getElementById(location.hash.slice(1));
    const arriba = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    if (continua && destino && mazo.contains(destino) && Math.abs(destino.getBoundingClientRect().top - arriba) < 100) return destino;
    return [...mazo.querySelectorAll<HTMLElement>(continua ? ":scope > li" : ".cap-tarjeta, #cap-fin")].find((el) => {
      const { top, bottom } = el.getBoundingClientRect();
      return top <= innerHeight / 2 && bottom > innerHeight / 2;
    });
  }
  function intercalarRepasos(lista: Pendiente[], delCurso: DelCurso, desde: HTMLLIElement | null) {
    const plantilla = raiz.querySelector<HTMLTemplateElement>("[data-repaso-plantilla]")!;
    const fin = mazo.querySelector<HTMLLIElement>("#cap-fin")!;
    const nuevas = desde ? tarjetas.slice(tarjetas.indexOf(desde)) : [];
    const repasos = lista.flatMap((p) => {
      const capsula = delCurso.capsulas[p.id];
      const q = capsula?.preguntas.find((x) => x.id === p.pregunta);
      return capsula && q ? [{ p, capsula, q }] : [];
    });
    // Un repaso antes de cada cápsula nueva; los que sobran, antes del final de la unidad (en un cierre, después).
    let siguiente: HTMLLIElement | null = hayRepaso ? null : fin;
    const orden = intercalar(nuevas, repasos);
    for (let i = orden.length - 1; i >= 0; i--) {
      const x = orden[i];
      if (x instanceof HTMLLIElement) {
        siguiente = x;
        continue;
      }
      const li = plantilla.content.firstElementChild!.cloneNode(true) as HTMLLIElement;
      const dias = Math.round((Date.now() - new Date(x.p.leidaEl).getTime()) / 86_400_000) || x.p.dias;
      li.id = `repaso-${x.p.id.replace("/", "-")}`;
      li.setAttribute("aria-label", `${textos.repaso}: ${x.capsula.titulo}`);
      const titulo = li.querySelector<HTMLElement>("[data-repaso-titulo]")!;
      titulo.textContent = (dias === 1 ? datos.repasoDe.one : datos.repasoDe.other).replace("{titulo}", x.capsula.titulo).replace("{n}", String(dias));
      li.querySelector<HTMLAnchorElement>("[data-repaso-volver]")!.href = x.capsula.href;
      const form = armarPregunta(x.q, `${li.id}-${x.q.id}`);
      li.querySelector("[data-repaso-pregunta]")!.append(form);
      mazo.insertBefore(li, siguiente);
      siguiente = li;
      prepararPregunta(form, x.p.id, claveRepaso(x.p.dias, x.p.intento, x.q.id), repasoListo);
    }
    if (hayRepaso) {
      repasoListo();
      raiz.querySelector<HTMLElement>("[data-al-comienzo]")!.hidden = !repasos.length;
    }
  }

  /** Los controles de una pregunta: solo sirven con JS, así que no viajan en el HTML. */
  function armarControles(form: HTMLFormElement) {
    const respuesta = form.querySelector(".cap-respuesta")!;
    const resumen = respuesta.querySelector("summary");
    if (resumen) {
      // Con JS, el botón del formulario revela la respuesta tras responder: se retira el rótulo duplicado del plegable.
      resumen.hidden = true;
      resumen.setAttribute("aria-hidden", "true");
      resumen.textContent = "";
    }
    const opcion = form.dataset.tipo === "opcion";
    respuesta.insertAdjacentHTML("beforebegin", `<div class="cap-acciones" hidden data-acciones><button type="submit" class="btn"></button></div><p class="cap-devolucion" role="status" aria-live="polite" tabindex="-1" data-devolucion></p>`);
    form.querySelector("[type=submit]")!.textContent = opcion ? textos.comprobar : textos.verRespuesta;
    if (opcion) return;
    respuesta.insertAdjacentHTML("beforeend", `<div class="cap-autoevaluo" hidden data-autoevaluo><p></p><button type="button" class="btn secundario" data-sabia="si"></button> <button type="button" class="btn secundario" data-sabia="no"></button></div>`);
    respuesta.querySelector("[data-autoevaluo] p")!.textContent = textos.comoTeFue;
    respuesta.querySelector("[data-sabia=si]")!.textContent = textos.laSabia;
    respuesta.querySelector("[data-sabia=no]")!.textContent = textos.noDelTodo;
  }

  /** El formulario de una pregunta, igual al que arma la página, para una tarjeta de repaso. */
  function armarPregunta(q: PreguntaHtml, nombre: string): HTMLFormElement {
    const form = document.createElement("form");
    form.className = "cap-pregunta";
    form.dataset.tipo = q.tipo;
    if (q.tipo === "opcion") form.dataset.correcta = String(q.correcta);
    const opciones =
      q.tipo === "opcion"
        ? `<div class="cap-opciones">${q.opciones!.map((o, j) => `<label><input type="radio" name="${nombre}" value="${j}"><span>${o}</span></label>`).join("")}</div>`
        : `<label class="cap-abierta"><span class="gufa-nota">${textos.tuRespuesta}</span><textarea rows="3" name="${nombre}"></textarea></label>`;
    form.innerHTML =
      `<fieldset><legend>${q.enunciado}</legend>${opciones}</fieldset>` +
      `<details class="cap-respuesta"><summary hidden aria-hidden="true"></summary><p><strong>${q.tipo === "opcion" ? textos.laRespuesta : textos.respuestaModelo}</strong></p><div>${q.respuesta}</div><div class="cap-explicacion">${q.explicacion}</div></details>`;
    return form;
  }

}
