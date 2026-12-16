// Recorrido de una clase en el navegador. Un paso se abre cuando se completa el anterior.
// Con sesión, el progreso se guarda en la API; sin sesión, solo en este navegador.
// El progreso va por carrera (o base, en una materia común), id de clase, de paso y de pregunta, que son los mismos en todos los idiomas: cambiar de idioma no lo pierde.
import { api, claveLocal as claveDeClase, ErrorApi, yo } from "./api";
import { duracion, unos } from "./recorrido";
import { iniciarLectura } from "./lectura-cliente";
import { tPagina, prefijoPagina } from "./textos";

interface Estado {
  completos: string[];
  /** Cuándo completó cada paso (ISO 8601), para la tira de actividad de Mi avance. Los pasos de antes no tienen. */
  fechas: Record<string, string>;
  entregas: Record<string, string>;
  autoev: Record<string, { respuesta: string; correcta: boolean | null }>;
}

const vacio = (): Estado => ({ completos: [], fechas: {}, entregas: {}, autoev: {} });

export async function iniciarClase(raiz: HTMLElement) {
  // data-carrera es el ámbito del avance: la carrera o, en una materia común, su base (la API lo guarda como carrera).
  const carrera = raiz.dataset.carrera!;
  const clase = raiz.dataset.clase!;
  const version = raiz.dataset.version!;
  const claveLocal = claveDeClase(carrera, clase, raiz.dataset.antes);
  const pasos = [...raiz.querySelectorAll<HTMLLIElement>(".gufa-paso")];
  const bloques = [...raiz.querySelectorAll<HTMLElement>(".gufa-bloque")];
  const minutos = (li: HTMLElement) => Number(li.dataset.min ?? 0);
  // Qué bloques abrió o cerró a mano el alumno: dibujar() respeta esa elección.
  const elegidos = new Map<HTMLElement, boolean>();
  let verResto = false;
  let ultimoBloque = -2;
  let observador: IntersectionObserver | null = null;
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => raiz.querySelector<T>(sel)!;
  const t = tPagina();
  const entrar = () => `${prefijoPagina()}/entrar/?volver=${encodeURIComponent(location.pathname)}`;

  const local = (): Estado => {
    try {
      const e = { ...vacio(), ...JSON.parse(localStorage.getItem(claveLocal) ?? "{}") };
      if (!e.fechas || typeof e.fechas !== "object") e.fechas = {};
      return e;
    } catch {
      return vacio();
    }
  };
  const guardarLocal = () => localStorage.setItem(claveLocal, JSON.stringify(estado));

  let estado: Estado = local();
  const voz = iniciarLectura(raiz);
  // Primero se dibuja con lo que hay en este navegador, para no mostrar la lista entera mientras responde la API.
  dibujar(false);
  const alumno = await yo();

  if (!alumno) {
    raiz.querySelector<HTMLElement>("#aviso-sesion")!.hidden = false;
    raiz.querySelector<HTMLAnchorElement>("#link-entrar")!.href = entrar();
  } else {
    const p = await api<{
      pasos: { paso: string; completado: string | null }[];
      entregas: { paso: string; contenido: string }[];
      autoevaluaciones: { pregunta: string; respuesta: string; correcta: boolean | null }[];
    }>(`/progreso?carrera=${encodeURIComponent(carrera)}&clase=${encodeURIComponent(clase)}`);
    const remoto: Estado = {
      completos: p.pasos.map((x) => x.paso),
      fechas: Object.fromEntries(p.pasos.filter((x) => x.completado).map((x) => [x.paso, x.completado!])),
      entregas: Object.fromEntries(p.entregas.map((e) => [e.paso, e.contenido])),
      autoev: Object.fromEntries(p.autoevaluaciones.map((a) => [a.pregunta, { respuesta: a.respuesta, correcta: a.correcta }])),
    };
    // Si estudió sin sesión en este navegador, sube lo que la cuenta todavía no tiene.
    for (const [id, contenido] of Object.entries(estado.entregas)) {
      if (!(id in remoto.entregas)) {
        await api("/entregas", { body: { carrera, clase, paso: id, version, contenido } }).catch(() => {});
        remoto.entregas[id] = contenido;
      }
    }
    for (const [id, a] of Object.entries(estado.autoev)) {
      if (!(id in remoto.autoev)) {
        await api("/autoevaluaciones", { body: { carrera, clase, pregunta: id, version, ...a } }).catch(() => {});
        remoto.autoev[id] = a;
      }
    }
    // Con la fecha en que lo completó en este navegador; sin fecha (null) si es de antes de que se guardara.
    for (const id of estado.completos) {
      const fecha = estado.fechas[id] ?? null;
      if (!remoto.completos.includes(id)) {
        await api("/pasos", { body: { carrera, clase, paso: id, version, completado: fecha } }).catch(() => {});
        remoto.completos.push(id);
        if (fecha) remoto.fechas[id] = fecha;
      } else if (fecha && !remoto.fechas[id]) {
        // La cuenta lo tiene sin fecha y este navegador sabe cuándo fue: la completa (la API no pisa una fecha que ya tenga).
        await api("/pasos", { body: { carrera, clase, paso: id, version, completado: fecha } }).catch(() => {});
        remoto.fechas[id] = fecha;
      }
    }
    estado = remoto;
    guardarLocal();
  }

  // --- Guardado: primero la API (si hay sesión), después el espejo local.
  async function guardarEntrega(paso: string, contenido: string) {
    if (alumno) await api("/entregas", { body: { carrera, clase, paso, version, contenido } });
    estado.entregas[paso] = contenido;
    guardarLocal();
  }
  async function completar(paso: string) {
    if (alumno) await api("/pasos", { body: { carrera, clase, paso, version } });
    if (!estado.completos.includes(paso)) estado.completos.push(paso);
    estado.fechas[paso] ??= new Date().toISOString();
    guardarLocal();
  }
  async function guardarRespuesta(pregunta: string, respuesta: string, correcta: boolean | null) {
    if (alumno) await api("/autoevaluaciones", { body: { carrera, clase, pregunta, version, respuesta, correcta } });
    estado.autoev[pregunta] = { respuesta, correcta };
    guardarLocal();
    raiz.dispatchEvent(new CustomEvent("gufa:respuesta", { detail: pregunta }));
  }

  // --- Dibujo: completos plegados, el actual abierto, los siguientes bloqueados.
  // Por bloque: los terminados se pliegan, el actual y el próximo se ven, los lejanos se resumen en una línea.
  function abrir(li: HTMLLIElement, abierto: boolean) {
    if (!abierto) voz?.detenerSi(li); // al cerrar o completar el paso, deja de leer en voz alta
    li.querySelector<HTMLElement>(".gufa-paso-cuerpo")!.hidden = !abierto;
    li.querySelector(".gufa-paso-cabecera")!.setAttribute("aria-expanded", String(abierto));
  }

  function desplegar(b: HTMLElement, abierto: boolean) {
    b.querySelector<HTMLElement>(".gufa-pasos")!.hidden = !abierto;
    b.querySelector(".gufa-bloque-boton")!.setAttribute("aria-expanded", String(abierto));
  }

  function dibujar(enfocar = false) {
    const actual = pasos.findIndex((li) => !estado.completos.includes(li.dataset.paso!));
    pasos.forEach((li, i) => {
      const completo = estado.completos.includes(li.dataset.paso!);
      const bloqueado = actual !== -1 && i > actual;
      li.classList.toggle("completo", completo);
      li.classList.toggle("actual", i === actual);
      li.classList.toggle("bloqueado", bloqueado);
      const cabecera = li.querySelector(".gufa-paso-cabecera")!;
      if (bloqueado) cabecera.setAttribute("aria-disabled", "true");
      else cabecera.removeAttribute("aria-disabled");
      const estadoPaso = li.querySelector<HTMLElement>(".gufa-paso-estado")!;
      estadoPaso.textContent = t(completo ? "paso.hecho" : i === actual ? "paso.ahora" : "paso.bloqueado");
      estadoPaso.title = bloqueado ? t("paso.seAbre") : "";
      if (bloqueado) abrir(li, false);
      else if (i === actual) abrir(li, true);
    });

    // Bloques
    const enBloque = (b: HTMLElement) => [...b.querySelectorAll<HTMLLIElement>(".gufa-paso")];
    const bloqueActual = actual === -1 ? -1 : bloques.findIndex((b) => enBloque(b).includes(pasos[actual]));
    if (bloqueActual !== ultimoBloque) elegidos.clear(); // al pasar de bloque, vuelve al plegado por defecto
    ultimoBloque = bloqueActual;
    const lejanos: HTMLElement[] = [];
    bloques.forEach((b, n) => {
      const completo = actual === -1 || n < bloqueActual;
      const lejano = bloqueActual !== -1 && n > bloqueActual + 1;
      b.classList.toggle("completo", completo);
      b.classList.toggle("actual", n === bloqueActual);
      b.classList.toggle("lejano", lejano);
      b.querySelector(".gufa-bloque-estado")!.textContent = completo ? t("bloque.hecho") : n === bloqueActual ? t("bloque.enCurso") : "";
      if (lejano) lejanos.push(b);
      b.hidden = lejano && !verResto;
      desplegar(b, elegidos.get(b) ?? !completo);
    });

    // Lo lejano, en una línea
    const resto = $("#resto");
    resto.hidden = lejanos.length === 0;
    if (lejanos.length) {
      const pasosLejanos = lejanos.flatMap(enBloque);
      const min = pasosLejanos.reduce((a, li) => a + minutos(li), 0);
      $("#resto-cuanto").textContent = t("resto.despues", { pasos: t("resto.pasos", { n: pasosLejanos.length }), t: unos(min, t) });
      $("#resto-cuales").textContent = ` ${lejanos.map((b) => b.querySelector(".gufa-bloque-nombre")!.textContent).join(" · ")}`;
      const boton = $("#resto-boton");
      boton.textContent = t(verResto ? "resto.ocultar" : "resto.ver");
      boton.setAttribute("aria-expanded", String(verResto));
      boton.setAttribute("aria-controls", lejanos.map((b) => b.id || (b.id = `bloque-${b.dataset.bloque}-seccion`)).join(" "));
    }

    // Resumen de arriba: pasos hechos, tiempo que queda y paso actual
    const hechos = pasos.filter((li) => estado.completos.includes(li.dataset.paso!)).length;
    const queda = pasos.filter((li) => !estado.completos.includes(li.dataset.paso!)).reduce((a, li) => a + minutos(li), 0);
    $("#progreso-hechos").textContent = t("progreso.hechos", { hechos, n: pasos.length });
    $("#progreso-resta").textContent = actual === -1 ? t("progreso.terminaste") : t("progreso.resta", { t: unos(queda, t) });
    raiz.querySelectorAll<HTMLElement>(".gufa-progreso-barra span").forEach((seg) => {
      const i = pasos.findIndex((li) => li.dataset.paso === seg.dataset.paso);
      seg.className = estado.completos.includes(seg.dataset.paso!) ? "hecho" : i === actual ? "actual" : "";
    });
    $("#progreso-ahora").hidden = actual === -1;
    $("#seguir-fijo").hidden = true;
    if (actual !== -1) {
      const li = pasos[actual];
      const min = duracion(minutos(li));
      const bloque = li.closest(".gufa-bloque")!.querySelector(".gufa-bloque-nombre")!.textContent!;
      $("#ahora-rotulo").textContent = t("progreso.ahoraPaso", { i: actual + 1, n: pasos.length, min });
      $("#ahora-titulo").textContent = `${li.dataset.tipoNombre}: ${li.dataset.titulo}`;
      $("#ahora-bloque").textContent = bloque;
      const texto = `${li.dataset.tipoNombre} · ${min}`;
      const seguir = $<HTMLAnchorElement>("#seguir");
      seguir.textContent = t(hechos === 0 ? "progreso.empezar" : "progreso.seguir");
      seguir.href = `#${li.id}`;
      $<HTMLAnchorElement>("#seguir-fijo a").href = `#${li.id}`;
      $("#seguir-fijo-titulo").textContent = texto;
      observarActual(li);
    } else {
      observarActual(null);
    }

    pintarEscuchar();
    raiz.querySelector<HTMLElement>("#fin")!.hidden = actual !== -1;
    if (enfocar && actual !== -1) pasos[actual].scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // --- Aviso de que las lecturas se pueden escuchar, para que no haga falta encontrar el botón dentro de cada una.
  // Solo si el navegador tiene voz en el idioma de esa lectura. Si la próxima lectura es el paso actual, la abre y empieza a leer;
  // si todavía está bloqueada, dice en qué paso está.
  // Declarada como function para que exista desde el primer dibujar(), que corre antes de llegar a esta línea.
  function proximaLectura() {
    return pasos.find((li) => li.dataset.tipo === "lectura" && !estado.completos.includes(li.dataset.paso!));
  }
  function pintarEscuchar() {
    const aviso = $("#escuchar");
    const proxima = proximaLectura();
    const li = proxima && voz?.hay(proxima) ? proxima : undefined;
    aviso.hidden = !li;
    if (!li) return;
    const esActual = li.classList.contains("actual");
    $("#escuchar-texto").textContent = esActual ? t("escuchar.esta") : t("escuchar.proxima", { n: Number(li.dataset.i) + 1 });
    $("#escuchar-ir").hidden = !esActual;
  }
  voz?.alCambiar(pintarEscuchar);
  $("#escuchar-ir").addEventListener("click", (e) => {
    const li = proximaLectura();
    if (!li?.classList.contains("actual")) return;
    e.preventDefault();
    const b = li.closest<HTMLElement>(".gufa-bloque")!;
    b.hidden = false;
    desplegar(b, true);
    abrir(li, true);
    li.scrollIntoView({ block: "start" });
    const play = li.querySelector<HTMLButtonElement>(".gufa-voz-play")!;
    play.focus({ preventScroll: true });
    play.click(); // dentro del clic del alumno: el navegador deja hablar
    history.replaceState(null, "", `#${li.id}`);
  });

  // --- Botón fijo de seguir (celu): aparece solo cuando el paso actual quedó fuera de la pantalla.
  function observarActual(li: HTMLLIElement | null) {
    observador?.disconnect();
    if (!li || !("IntersectionObserver" in window)) return;
    const fijo = $("#seguir-fijo");
    const ahora = $("#progreso-ahora");
    const visibles = new Set<Element>();
    observador = new IntersectionObserver((entradas) => {
      for (const e of entradas) e.isIntersecting ? visibles.add(e.target) : visibles.delete(e.target);
      fijo.hidden = visibles.size > 0;
    });
    observador.observe(li);
    observador.observe(ahora);
  }

  // Ir al paso actual: lleva el foco a su cabecera para seguir con teclado o lector de pantalla.
  const irAlActual = (e: Event) => {
    const destino = raiz.querySelector<HTMLLIElement>(".gufa-paso.actual");
    if (!destino) return;
    e.preventDefault();
    const b = destino.closest<HTMLElement>(".gufa-bloque")!;
    b.hidden = false;
    desplegar(b, true);
    abrir(destino, true);
    destino.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    destino.querySelector<HTMLElement>(".gufa-paso-cabecera")!.focus({ preventScroll: true });
    history.replaceState(null, "", `#${destino.id}`);
  };
  $("#seguir").addEventListener("click", irAlActual);
  $("#seguir-fijo a").addEventListener("click", irAlActual);

  for (const b of bloques) {
    b.querySelector(".gufa-bloque-boton")!.addEventListener("click", () => {
      const abierto = b.querySelector<HTMLElement>(".gufa-pasos")!.hidden;
      elegidos.set(b, abierto);
      desplegar(b, abierto);
    });
  }
  $("#resto-boton").addEventListener("click", () => {
    verResto = !verResto;
    dibujar(false);
  });

  const mostrarError = (li: HTMLElement, e: unknown) => {
    const el = li.querySelector<HTMLElement>(".gufa-error")!;
    if (e instanceof ErrorApi && e.estado === 401) {
      el.innerHTML = t("guardar.sesion", { href: entrar() });
    } else {
      el.textContent = e instanceof Error ? t("guardar.error", { msg: e.message }) : t("guardar.errorSolo");
    }
    el.hidden = false;
  };

  // --- Cada paso
  for (const li of pasos) {
    const paso = li.dataset.paso!;
    const tipo = li.dataset.tipo!;
    const cabecera = li.querySelector<HTMLButtonElement>(".gufa-paso-cabecera")!;
    cabecera.addEventListener("click", () => {
      if (li.classList.contains("bloqueado")) return;
      abrir(li, li.querySelector<HTMLElement>(".gufa-paso-cuerpo")!.hidden);
    });

    // Textos: recuperar lo guardado o el borrador, y guardar borrador mientras escribe.
    const area = li.querySelector<HTMLTextAreaElement>(".gufa-texto");
    if (area) {
      const claveBorrador = `gufa:borrador:${carrera}:${clase}:${paso}`;
      area.value = estado.entregas[paso] ?? localStorage.getItem(claveBorrador) ?? localStorage.getItem(`gufa:borrador:${clase}:${paso}`) ?? area.value;
      area.addEventListener("input", () => localStorage.setItem(claveBorrador, area.value));
    }

    const solucion = li.querySelector<HTMLElement>(".gufa-solucion");
    if (solucion && estado.completos.includes(paso)) solucion.hidden = false;

    li.querySelector<HTMLButtonElement>("[data-accion=completar]")?.addEventListener("click", async (e) => {
      const b = e.currentTarget as HTMLButtonElement;
      b.disabled = true;
      try {
        await completar(paso);
        abrir(li, false);
        dibujar(true);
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
        if (solucion) {
          solucion.hidden = false; // muestra la solución y el paso queda abierto para leerla
          dibujar(false);
        } else {
          abrir(li, false);
          dibujar(true);
        }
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

  // --- La decisión antes de leer (lib/decision.ts): una pregunta de un chequeo, arriba de todo. Se elige sin ver la
  // respuesta, se guarda como una respuesta más de la clase (antes-<pregunta>, con correcta en null: no es nota) y se puede
  // cambiar hasta responder esa pregunta en su chequeo; ahí el chequeo recuerda qué se había elegido.
  function iniciarDecision() {
    const caja = raiz.querySelector<HTMLElement>("#decision");
    if (!caja) return;
    const id = caja.dataset.decision!;
    const pregunta = caja.dataset.pregunta!;
    const liPaso = raiz.querySelector<HTMLLIElement>(`.gufa-paso[data-paso="${CSS.escape(caja.dataset.paso!)}"]`);
    const numero = liPaso ? Number(liPaso.dataset.i) + 1 : 0;
    const radios = [...caja.querySelectorAll<HTMLInputElement>("input[name=decision]")];
    const estadoTexto = caja.querySelector<HTMLElement>(".gufa-decision-elegida")!;
    const texto = (k: string) => radios.find((r) => r.value === k)?.parentElement?.textContent?.trim() ?? "";
    const pintar = () => {
      const elegida = estado.autoev[id]?.respuesta;
      const respondida = pregunta in estado.autoev;
      for (const r of radios) {
        r.checked = r.value === elegida;
        r.disabled = respondida;
      }
      caja.classList.toggle("elegida", elegida !== undefined);
      estadoTexto.innerHTML =
        elegida === undefined
          ? ""
          : respondida
            ? t("decision.yaRespondiste", { opcion: texto(elegida), href: `#${liPaso?.id ?? "clase"}`, n: numero })
            : t("decision.elegiste", { opcion: texto(elegida), n: numero });
      // En el chequeo, junto a la devolución de esa pregunta: qué había elegido antes de leer.
      const antes = raiz.querySelector<HTMLElement>(`.gufa-pregunta[data-pregunta="${CSS.escape(pregunta)}"] .gufa-antes`);
      if (antes) {
        antes.hidden = elegida === undefined;
        if (elegida !== undefined) antes.textContent = t(elegida === estado.autoev[pregunta]?.respuesta ? "decision.antesIgual" : "decision.antesOtra", { opcion: texto(elegida) });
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
      });
    // Al responder la pregunta en su chequeo, la decisión se cierra y el chequeo la recuerda.
    raiz.addEventListener("gufa:respuesta", pintar);
    pintar();
  }

  function iniciarAutoevaluacion(li: HTMLLIElement, paso: string) {
    const items = [...li.querySelectorAll<HTMLLIElement>(".gufa-pregunta")];

    const revisarFin = async () => {
      if (items.every((q) => q.dataset.pregunta! in estado.autoev) && !estado.completos.includes(paso)) {
        await completar(paso);
        dibujar(true);
      }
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
            await revisarFin();
          } else {
            const t = q.querySelector<HTMLTextAreaElement>("textarea")!.value.trim();
            if (t.length < 5) return;
            // Primero muestra la respuesta modelo; se guarda cuando el alumno se autocorrige.
            mostrarDevolucion(q, t, null, false);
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
            await revisarFin();
          } catch (e) {
            mostrarError(li, e);
          }
        }),
      );
    }
  }

  dibujar(false);
}
