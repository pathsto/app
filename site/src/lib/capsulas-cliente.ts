// La página de una unidad de un curso en cápsulas, en el navegador (docs/capsulas.md). Poco JS sobre un HTML que ya se
// lee entero sin él:
//   · cada tarjeta muestra primero el texto y el botón «Ya leí, preguntame», que lo pliega y muestra las preguntas: se
//     contestan de memoria, sin el texto a la vista, con la devolución enseguida; al contestarlas todas, el texto vuelve
//     y aparece «Siguiente» (sin JS se lee todo, y la respuesta de cada pregunta está en un plegable);
//   · al contestar todas las preguntas de una cápsula, queda leída: se guarda en este navegador y, con sesión, en la
//     cuenta, con la misma API que el avance de una clase (carrera = el curso, clase = <unidad>/<NN>, paso «leida»);
//   · se ve cuántas leíste en la unidad, y al entrar la página lleva a la primera sin leer;
//   · los repasos que tocan hoy (capsulas-repaso.ts) aparecen intercalados con las cápsulas nuevas, a partir de ahí; en la
//     página de repaso del curso (soloRepaso), solos.
import { api, claveLocal, yo } from "./api";
import { LEIDA, claveRepaso, esRepaso, intercalar, juntar, leerEstado, leida, pendientes, todasRespondidas, type EstadoCapsula, type Pendiente } from "./capsulas-repaso";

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
  catalogo: { id: string; version: string }[];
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
  const mazo = raiz.querySelector<HTMLOListElement>("[data-mazo]")!;
  const tarjetas = [...mazo.querySelectorAll<HTMLLIElement>("li[data-id]")];
  const versiones = new Map(datos.catalogo.map((c) => [c.id, c.version]));
  raiz.dataset.listo = "";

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

  let alumno: { nombre: string } | null = null;
  let avisoError = false;
  const enCuenta = async (ruta: string, body: Record<string, unknown>) => {
    if (!alumno) return;
    try {
      await api(ruta, { body: { carrera: curso, ...body } });
    } catch {
      if (avisoError) return;
      avisoError = true;
      const aviso = raiz.querySelector<HTMLElement>("[data-sesion]")!;
      aviso.textContent = textos.error;
      aviso.hidden = false;
    }
  };

  async function responder(id: string, pregunta: string, respuesta: string, correcta: boolean | null) {
    const e = estado(id);
    e.autoev[pregunta] = { respuesta, correcta };
    if (esRepaso(pregunta)) e.repasos[pregunta] = new Date().toISOString();
    guardarLocal(id);
    await enCuenta("/autoevaluaciones", { clase: id, pregunta, version: versiones.get(id) ?? "0.0.0", respuesta, correcta });
  }

  async function completar(id: string) {
    const e = estado(id);
    if (leida(e)) return;
    e.completos.push(LEIDA);
    e.fechas[LEIDA] ??= new Date().toISOString();
    guardarLocal(id);
    dibujarAvance();
    await enCuenta("/pasos", { clase: id, paso: LEIDA, version: versiones.get(id) ?? "0.0.0" });
  }

  // --- Una pregunta en su tarjeta. El HTML ya está (lo arma la página o, en un repaso, armarPregunta).
  function prepararPregunta(form: HTMLFormElement, id: string, clavePregunta: string, alTerminar: () => void) {
    const tipo = form.dataset.tipo;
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
  for (const x of mazo.querySelectorAll<HTMLElement>("li[data-id] .cap-tarjeta")) enPantalla.observe(x);
  function dibujarAvance() {
    const leidas = tarjetas.filter((li) => leida(estado(li.dataset.id!))).length;
    for (const li of tarjetas) li.querySelector<HTMLElement>("[data-leida]")!.hidden = !leida(estado(li.dataset.id!));
    const avance = raiz.querySelector<HTMLElement>(".cap-hilo-avance");
    if (!avance) return;
    avance.hidden = false;
    raiz.querySelector<HTMLProgressElement>("[data-progreso]")!.value = leidas;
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
  addEventListener("wheel", empiezaGesto, { passive: true });
  addEventListener("touchstart", empiezaGesto, { passive: true });
  const visibles = () => [...mazo.querySelectorAll<HTMLElement>(".cap-tarjeta")].filter((x) => x.offsetParent !== null);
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
  }
  // El texto se pliega solo con «Ya leí» o al quedarse en la primera pregunta después de haber parado en la última tarjeta
  // de texto: un desplazamiento que cruza tarjetas (un gesto fuerte, la tecla Fin) no pliega nada ni saltea texto sin leer.
  function llegoA(tarjeta: HTMLElement) {
    const li = tarjeta.closest<HTMLLIElement>("li[data-id]");
    if (!li || li.dataset.fase !== "leyendo") return;
    if (tarjeta.querySelector("[data-ya]")) li.dataset.visto = "";
    else if (tarjeta === li.querySelector("[data-pregunta-tarjeta]") && "visto" in li.dataset) fase(li, "preguntas");
  }
  if ("onscrollend" in window) addEventListener("scrollend", alParar);
  else {
    let quieto = 0;
    addEventListener("scroll", () => {
      clearTimeout(quieto);
      quieto = window.setTimeout(alParar, 150);
    }, { passive: true });
  }
  // Si alguna tarjeta a la vista no entra en la pantalla (letra al doble, zoom), el snap deja de ser obligatorio.
  function medirSnap() {
    const alto = innerHeight - (raiz.querySelector<HTMLElement>(".cap-hilo")?.offsetHeight ?? 0);
    const noEntra = visibles().some((x) => x.scrollHeight > alto + 2);
    if (noEntra) document.documentElement.dataset.snapLibre = "";
    else delete document.documentElement.dataset.snapLibre;
  }
  addEventListener("resize", medirSnap);
  // La letra que cambia (ajustes del sistema, zoom de texto) cambia el alto del mazo sin cambiar la ventana.
  if ("ResizeObserver" in window) new ResizeObserver(() => medirSnap()).observe(mazo);
  /** La tarjeta que ocupa la pantalla ahora: la primera cuyo borde de abajo está por debajo del hilo. */
  function tarjetaALaVista(): HTMLElement | null {
    const alto = raiz.querySelector<HTMLElement>(".cap-hilo")?.offsetHeight ?? 0;
    return [...mazo.querySelectorAll<HTMLElement>(".cap-tarjeta")].find((x) => !x.hidden && x.getBoundingClientRect().bottom > alto + 40) ?? null;
  }
  const faseSegunEstado = (li: HTMLLIElement) => fase(li, todasRespondidas(estado(li.dataset.id!), preguntasDe(li)) ? "lista" : "leyendo");
  for (const li of tarjetas) {
    const id = li.dataset.id!;
    const preguntas = preguntasDe(li);
    faseSegunEstado(li);
    const primeraPregunta = li.querySelector<HTMLElement>("[data-pregunta-tarjeta]")!;
    li.querySelector<HTMLButtonElement>("[data-preguntame]")!.addEventListener("click", () => {
      primeraPregunta.scrollIntoView({ block: "start" });
      fase(li, "preguntas");
      primeraPregunta.querySelector<HTMLElement>("h3")!.focus({ preventScroll: true });
    });
    for (const form of li.querySelectorAll<HTMLFormElement>("form.cap-pregunta")) prepararPregunta(form, id, form.dataset.pregunta!, () => terminar(li));
  }
  function terminar(li: HTMLLIElement) {
    if (!todasRespondidas(estado(li.dataset.id!), preguntasDe(li))) return;
    void completar(li.dataset.id!);
    fase(li, "lista");
    // Si la tarjeta no entra (pantalla baja, letra grande), Seguir queda a la vista igual.
    const seguir = li.querySelector<HTMLElement>(".cap-siguiente")!;
    if (seguir.getBoundingClientRect().bottom > innerHeight) seguir.scrollIntoView({ block: "nearest" });
  }
  dibujarAvance();
  medirSnap();
  const primera = tarjetaALaVista();
  if (primera) llegoA(primera);

  // --- La cuenta: si hay sesión, se junta lo de los dos lados (ver juntarConCuenta).
  alumno = await yo();
  if (!alumno) {
    const aviso = raiz.querySelector<HTMLElement>("[data-sesion]")!;
    aviso.querySelector<HTMLAnchorElement>("a")!.href = `${datos.entrar}?volver=${encodeURIComponent(location.pathname)}`;
    aviso.hidden = false;
  } else {
    await juntarConCuenta().catch(() => {});
    for (const li of tarjetas) {
      for (const form of li.querySelectorAll<HTMLFormElement>("form.cap-pregunta")) {
        // Lo que trajo la cuenta y esta página todavía no mostraba.
        const previa = estado(li.dataset.id!).autoev[form.dataset.pregunta!];
        if (previa && !form.querySelector("[type=submit]:disabled")) {
          const nuevo = form.cloneNode(true) as HTMLFormElement;
          form.replaceWith(nuevo);
          prepararPregunta(nuevo, li.dataset.id!, nuevo.dataset.pregunta!, () => terminar(li));
        }
      }
      if (li.dataset.fase === "leyendo") faseSegunEstado(li);
    }
    dibujarAvance();
  }

  // --- Retomar: sin dirección de una tarjeta, a la primera sin leer de la unidad (si ya leyó alguna).
  const primeraSinLeer = tarjetas.find((li) => !leida(estado(li.dataset.id!))) ?? null;
  const huboLectura = tarjetas.some((li) => leida(estado(li.dataset.id!)));

  // --- Los repasos de hoy, intercalados desde ahí.
  const entradas = datos.catalogo.map(({ id }) => ({ id, estado: estado(id), preguntas: ["?"] }));
  if (pendientes(entradas, datos.repaso, new Date()).length) {
    try {
      const delCurso = (await fetch(datos.preguntas).then((r) => r.json())) as DelCurso;
      const lista = pendientes(
        entradas.map((x) => ({ ...x, preguntas: delCurso.capsulas[x.id]?.preguntas.map((q) => q.id) ?? [] })),
        datos.repaso,
        new Date(),
      );
      // Si ya leyó toda la unidad, los repasos van desde arriba, entre las cápsulas, y no juntos al fondo.
      intercalarRepasos(lista, delCurso, primeraSinLeer ?? tarjetas[0] ?? null);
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
    const fin = raiz.querySelector<HTMLElement>("[data-con-repasos]");
    if (!fin) return;
    const forms = [...mazo.querySelectorAll<HTMLFormElement>(".cap-repaso form.cap-pregunta")];
    const contestada = (f: HTMLFormElement) => !!f.querySelector("[data-devolucion].cap-bien, [data-devolucion].cap-mal");
    fin.hidden = !forms.length || !forms.every(contestada);
    medirSnap();
  }
  if (!location.hash && huboLectura && primeraSinLeer && window.scrollY < 40) {
    const destino = primeraSinLeer.previousElementSibling?.classList.contains("cap-repaso") ? primeraSinLeer.previousElementSibling : primeraSinLeer;
    destino.scrollIntoView({ block: "start" });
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
    // Un repaso antes de cada cápsula nueva; los que sobran, antes del final de la unidad.
    let siguiente: HTMLLIElement = fin;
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
    const autoevaluo =
      q.tipo === "abierta"
        ? `<div class="cap-autoevaluo" hidden data-autoevaluo><p>${textos.comoTeFue}</p><button type="button" class="btn secundario" data-sabia="si">${textos.laSabia}</button> <button type="button" class="btn secundario" data-sabia="no">${textos.noDelTodo}</button></div>`
        : "";
    form.innerHTML =
      `<fieldset><legend>${q.enunciado}</legend>${opciones}</fieldset>` +
      `<div class="cap-acciones" hidden data-acciones><button type="submit" class="btn">${q.tipo === "opcion" ? textos.comprobar : textos.verRespuesta}</button></div>` +
      `<p class="cap-devolucion" role="status" aria-live="polite" tabindex="-1" data-devolucion></p>` +
      `<details class="cap-respuesta"><summary>${textos.verRespuesta}</summary><p><strong>${q.tipo === "opcion" ? textos.laRespuesta : textos.respuestaModelo}</strong></p><div>${q.respuesta}</div><div class="cap-explicacion">${q.explicacion}</div>${autoevaluo}</details>`;
    return form;
  }

  /**
   * Con sesión: lo que este navegador tiene y la cuenta no, sube (la API no duplica nada), y lo que la cuenta tiene y este
   * navegador no, baja. El resumen del curso es un solo pedido; las respuestas se piden por cápsula solo donde hacen
   * falta: las de esta unidad que la cuenta tiene leídas, y las que podrían tener un repaso hoy.
   */
  async function juntarConCuenta() {
    const r = await api<{ clases: { clase: string; ultimo: string | null }[] }>(`/progreso?carrera=${encodeURIComponent(curso)}`);
    const enLaCuenta = new Map((r.clases ?? []).map((c) => [c.clase, c.ultimo]));
    const subir: Promise<unknown>[] = [];
    for (const { id, version } of datos.catalogo) {
      const e = estado(id);
      if (leida(e) && !enLaCuenta.has(id)) {
        subir.push(enCuenta("/pasos", { clase: id, paso: LEIDA, version, completado: e.fechas[LEIDA] ?? null }));
        for (const [pregunta, a] of Object.entries(e.autoev)) subir.push(enCuenta("/autoevaluaciones", { clase: id, pregunta, version, ...a }));
      } else if (!leida(e) && enLaCuenta.has(id)) {
        estados.set(id, juntar(e, { completos: [LEIDA], fechas: enLaCuenta.get(id) ? { [LEIDA]: enLaCuenta.get(id)! } : {} }));
        guardarLocal(id);
      }
    }
    await Promise.all(subir);
    const deEstaUnidad = new Set(tarjetas.map((li) => li.dataset.id!));
    const posibles = new Set(pendientes(datos.catalogo.map(({ id }) => ({ id, estado: estado(id), preguntas: ["?"] })), datos.repaso, new Date()).map((p) => p.id));
    const pedir = datos.catalogo.filter(({ id }) => enLaCuenta.has(id) && ((deEstaUnidad.has(id) && !todasLasDeLaTarjeta(id)) || posibles.has(id)));
    await Promise.all(
      pedir.map(async ({ id }) => {
        const p = await api<{ autoevaluaciones: { pregunta: string; respuesta: string; correcta: boolean | null; creada: string }[] }>(
          `/progreso?carrera=${encodeURIComponent(curso)}&clase=${encodeURIComponent(id)}`,
        );
        const autoev = Object.fromEntries((p.autoevaluaciones ?? []).map((a) => [a.pregunta, { respuesta: a.respuesta, correcta: a.correcta }]));
        const repasos = Object.fromEntries((p.autoevaluaciones ?? []).filter((a) => esRepaso(a.pregunta)).map((a) => [a.pregunta, a.creada]));
        estados.set(id, juntar(estado(id), { autoev, repasos }));
        guardarLocal(id);
      }),
    );
  }
  function todasLasDeLaTarjeta(id: string) {
    const li = tarjetas.find((x) => x.dataset.id === id);
    return todasRespondidas(estado(id), (li?.dataset.preguntas ?? "").split(" ").filter(Boolean));
  }
}
