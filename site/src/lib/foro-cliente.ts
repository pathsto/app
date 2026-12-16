// El foro de una materia en el navegador (docs/foro.md). Lo carga Foro.astro recién cuando alguien abre el <details>:
// hasta ahí la página no pide nada a la API ni baja este código. Todo lo que escribió alguien se pone con textContent
// (foro-texto.ts lo parte en párrafos, código y links): nada se interpreta como HTML.
import { bloques } from "./foro-texto";
import { tPagina, prefijoPagina } from "./textos";

const MAX_TITULO = 120;
const MAX_TEXTO = 4_000;
const MAX_LINKS = 2;
const MOTIVOS = ["spam", "agresion", "datos", "otro"];

type Hilo = { id: number; clase: number | null; titulo: string | null; estado: string; autor: string | null; resuelto: boolean; actividad: string; respuestas: number };
type Mensaje = { id: number; texto: string; estado: string; autor: string | null; creado: string; mio: boolean; reportado: boolean; motivo: string | null };
type HiloCompleto = { hilo: { id: number; titulo: string; clase: number | null; resuelto: number | null; mio: boolean }; mensajes: Mensaje[]; sesion: boolean };
type Respuesta<T> = { ok: boolean; estado: number; datos: T & { error?: string; codigo?: string; hasta?: string } };

async function pedir<T = Record<string, unknown>>(ruta: string, body?: unknown): Promise<Respuesta<T>> {
  const r = await fetch(`/api${ruta}`, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? {} : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "same-origin",
  });
  return { ok: r.ok, estado: r.status, datos: await r.json().catch(() => ({})) };
}

/** Un elemento con atributos y textos o hijos. Los textos van como nodos de texto: nunca como HTML. */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string | boolean | undefined> = {}, ...hijos: (Node | string | null | false)[]) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k === "class") e.className = String(v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const h of hijos) if (h) e.append(h);
  return e;
}

/** El texto de un mensaje: párrafos con sus saltos de línea, bloques de código y links que se ven como texto. */
export function cuerpoDe(texto: string): DocumentFragment {
  const f = document.createDocumentFragment();
  for (const b of bloques(texto)) {
    if (b.tipo === "codigo") {
      f.append(el("pre", { class: "gufa-foro-codigo" }, el("code", {}, b.texto)));
      continue;
    }
    const p = el("p", { class: "gufa-foro-parrafo" });
    for (const parte of b.partes) {
      if ("link" in parte) p.append(el("a", { href: parte.link, rel: "nofollow ugc noopener noreferrer", target: "_blank" }, parte.link));
      else p.append(parte.texto);
    }
    f.append(p);
  }
  return f;
}

export function iniciarForo(raiz: HTMLDetailsElement) {
  const t = tPagina();
  const { ambito, materia, todos, conducta } = raiz.dataset as Record<string, string>;
  const clase = raiz.dataset.clase ? Number(raiz.dataset.clase) : null;
  const caja = raiz.querySelector<HTMLElement>(".gufa-foro-cuerpo")!;
  const resumen = raiz.querySelector<HTMLElement>(".gufa-foro-resumen")!;
  const fecha = (iso: string) => new Date(iso).toLocaleDateString(t.idioma === "es" ? "es-AR" : t.idioma, { day: "numeric", month: "short", year: "numeric" });
  let sesion: { nombre: string } | null = null;

  const entrar = () => {
    const p = el("p", { class: "gufa-nota" });
    p.innerHTML = t("foro.entrar", { href: `${prefijoPagina()}/entrar/?volver=${encodeURIComponent(location.pathname + "#foro")}` });
    return p;
  };
  const linkConducta = () => el("p", { class: "gufa-nota" }, `${t("foro.conducta")} `, el("a", { href: conducta }, t("foro.conductaLink")), ".");

  const mensajeDeError = (r: Respuesta<unknown>) => {
    const codigo = r.estado === 401 ? "sesion" : r.datos.codigo ?? "otro";
    const vars = { titulo: MAX_TITULO, texto: MAX_TEXTO, n: MAX_LINKS, fecha: r.datos.hasta ? fecha(r.datos.hasta) : "" };
    return t.hay(`foro.errores.${codigo}`) ? t(`foro.errores.${codigo}`, vars) : t("foro.errores.otro");
  };

  /**
   * Un formulario para escribir. Al mostrarse pide a la API la hora firmada (el tiempo mínimo para mandar, como en la
   * entrada) y al publicar manda eso junto con lo escrito.
   */
  function formulario(conTitulo: boolean, alPublicar: (datos: { titulo?: string; texto: string; formulario: string }) => Promise<Respuesta<{ id: number }>>, listo: (id: number) => void) {
    const form = el("form", { class: "gufa-foro-form" });
    const id = `foro-${Math.random().toString(36).slice(2, 8)}`;
    const titulo = el("input", { id: `${id}-t`, class: "gufa-texto gufa-foro-titulo", maxlength: String(MAX_TITULO), required: true, autocomplete: "off" });
    const texto = el("textarea", { id: `${id}-x`, class: "gufa-texto", rows: "6", maxlength: String(MAX_TEXTO), required: true });
    const error = el("p", { class: "gufa-error", role: "alert", hidden: true });
    const boton = el("button", { type: "submit", class: "gufa-boton" }, t("foro.publicar"));
    if (conTitulo) form.append(el("label", { class: "gufa-label", for: `${id}-t` }, t("foro.tituloPregunta")), titulo);
    form.append(
      el("label", { class: "gufa-label", for: `${id}-x` }, t(conTitulo ? "foro.textoPregunta" : "foro.tuRespuesta")),
      texto,
      el("p", { class: "gufa-nota" }, t("foro.ayudaTexto", { n: MAX_TEXTO })),
      linkConducta(),
      boton,
      error,
    );
    let firmado = pedir<{ formulario: string }>("/auth/formulario").then((r) => r.datos.formulario ?? "");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      error.hidden = true;
      boton.disabled = true;
      try {
        const r = await alPublicar({ ...(conTitulo ? { titulo: titulo.value } : {}), texto: texto.value, formulario: await firmado });
        if (r.ok) return listo(r.datos.id);
        error.textContent = mensajeDeError(r);
        error.hidden = false;
        if (r.datos.codigo === "formulario") firmado = pedir<{ formulario: string }>("/auth/formulario").then((x) => x.datos.formulario ?? "");
      } catch {
        error.textContent = t("foro.errores.otro");
        error.hidden = false;
      } finally {
        boton.disabled = false;
      }
    });
    return form;
  }

  const metaDe = (h: Hilo) => {
    const partes = [h.autor ?? null, h.clase && !clase ? t("foro.clase", { n: h.clase }) : null, h.respuestas ? t("foro.respuestas", { n: h.respuestas }) : t("foro.sinRespuestas"), fecha(h.actividad)];
    return partes.filter(Boolean).join(" · ");
  };

  const listaDe = (hilos: Hilo[]) =>
    el(
      "ul",
      { class: "gufa-foro-hilos" },
      ...hilos.map((h) => {
        const boton = el("button", { type: "button", class: "gufa-foro-hilo" }, el("span", { class: "gufa-foro-hilo-titulo" }, h.titulo ?? t(h.estado === "borrado" ? "foro.borrado" : "foro.oculto")));
        if (h.resuelto) boton.append(" ", el("span", { class: "gufa-etiqueta gufa-foro-resuelto" }, t("foro.resuelto")));
        boton.append(el("span", { class: "gufa-foro-meta" }, metaDe(h)));
        boton.addEventListener("click", () => verHilo(h.id));
        return el("li", {}, boton);
      }),
    );

  async function verLista() {
    caja.replaceChildren(el("p", { class: "gufa-nota" }, t("foro.cargando")));
    let datos: { hilos: Hilo[]; total: number };
    try {
      const q = new URLSearchParams({ carrera: ambito, materia, ...(clase ? { clase: String(clase) } : {}) });
      const [r, yo] = await Promise.all([pedir<{ hilos: Hilo[]; total: number }>(`/foro?${q}`), pedir<{ nombre: string }>("/yo")]);
      if (!r.ok) throw new Error(String(r.estado));
      datos = r.datos;
      sesion = yo.ok ? yo.datos : null;
    } catch {
      const otra = el("button", { type: "button", class: "gufa-boton" }, t("foro.reintentar"));
      otra.addEventListener("click", verLista);
      caja.replaceChildren(el("p", { class: "gufa-error" }, t("foro.noCarga")), otra);
      return;
    }
    resumen.textContent = t("foro.resumenCuenta", { n: datos.total });
    const hijos: Node[] = [el("p", {}, t("foro.intro"))];
    if (clase) {
      hijos.push(el("h3", { class: "gufa-foro-subtitulo" }, t("foro.deLaClase")));
      hijos.push(datos.hilos.length ? listaDe(datos.hilos) : el("p", { class: "gufa-nota" }, t("foro.sinHilosClase")));
      if (datos.total > datos.hilos.length) hijos.push(el("p", {}, el("a", { href: todos }, t("foro.verTodos", { n: datos.total }))));
    } else {
      hijos.push(datos.hilos.length ? listaDe(datos.hilos) : el("p", { class: "gufa-nota" }, t("foro.sinHilos")));
    }
    if (sesion) {
      const abrir = el("button", { type: "button", class: "gufa-boton", "aria-expanded": "false" }, t("foro.nuevaPregunta"));
      const lugar = el("div");
      abrir.addEventListener("click", () => {
        abrir.hidden = true;
        const form = formulario(true, (d) => pedir("/foro/hilos", { carrera: ambito, materia, ...(clase ? { clase } : {}), ...d }), (id) => verHilo(id));
        lugar.replaceChildren(form);
        form.querySelector("input")?.focus();
      });
      hijos.push(abrir, lugar);
    } else hijos.push(entrar(), linkConducta());
    caja.replaceChildren(...hijos);
  }

  async function verHilo(id: number) {
    caja.replaceChildren(el("p", { class: "gufa-nota" }, t("foro.cargando")));
    const r = await pedir<HiloCompleto>(`/foro/hilos/${id}`).catch(() => null);
    if (!r?.ok) {
      const volver = el("button", { type: "button", class: "gufa-boton" }, t("foro.volver"));
      volver.addEventListener("click", verLista);
      caja.replaceChildren(el("p", { class: "gufa-error" }, t("foro.noCarga")), volver);
      return;
    }
    const { hilo, mensajes } = r.datos;
    const volver = el("button", { type: "button", class: "gufa-foro-volver" }, t("foro.volver"));
    volver.addEventListener("click", verLista);
    const titulo = el("h3", { class: "gufa-foro-subtitulo", tabindex: "-1" }, hilo.titulo || t(mensajes[0]?.estado === "borrado" ? "foro.borrado" : "foro.oculto"));
    const lista = el("ol", { class: "gufa-foro-mensajes" });
    mensajes.forEach((m, i) => lista.append(mensajeDe(m, i === 0, hilo, id)));
    const hijos: Node[] = [volver, titulo, lista];
    if (r.datos.sesion) hijos.push(formulario(false, (d) => pedir(`/foro/hilos/${id}/mensajes`, d), () => verHilo(id)));
    else hijos.push(entrar(), linkConducta());
    caja.replaceChildren(...hijos);
    titulo.focus();
  }

  function mensajeDe(m: Mensaje, primero: boolean, hilo: HiloCompleto["hilo"], hiloId: number) {
    const elegido = hilo.resuelto === m.id;
    const li = el("li", { class: `gufa-foro-mensaje${elegido ? " elegido" : ""}${m.estado !== "visible" ? ` ${m.estado}` : ""}` });
    // Sin autor a la vista: o lo ocultó la moderación (y no es tuyo), o quien lo escribió borró su cuenta.
    const quien = m.autor ? (m.mio ? `${m.autor} (${t("foro.tu")})` : m.autor) : t(m.estado === "oculto" ? "foro.ocultoPor" : "foro.cuentaBorrada");
    const cabecera = el("p", { class: "gufa-foro-meta" }, quien, ` · ${fecha(m.creado)}`);
    li.append(cabecera);
    if (elegido) li.append(el("p", { class: "gufa-etiqueta gufa-foro-resuelto" }, t("foro.teSirvio")));
    if (m.estado === "borrado") return li.append(el("p", { class: "gufa-nota" }, t("foro.borrado"))), li;
    if (m.estado === "oculto" && !m.mio) return li; // la cabecera ya dice «Oculto por moderación»
    if (m.estado === "oculto") li.append(el("p", { class: "gufa-aviso" }, t("foro.tuyoOculto", { motivo: m.motivo === "reportes" || !m.motivo ? t("foro.motivoReportes") : m.motivo })));
    li.append(el("div", { class: "gufa-foro-texto" }, cuerpoDe(m.texto)));

    const acciones = el("p", { class: "gufa-foro-acciones" });
    if (hilo.mio && !primero && m.estado === "visible") {
      const b = el("button", { type: "button", class: "gufa-foro-accion" }, t(elegido ? "foro.quitarMeSirvio" : "foro.meSirvio"));
      b.addEventListener("click", async () => {
        b.disabled = true;
        await pedir(`/foro/hilos/${hiloId}/resuelto`, { mensaje: elegido ? null : m.id });
        verHilo(hiloId);
      });
      acciones.append(b);
    }
    if (sesion && !m.mio && m.estado === "visible") {
      if (m.reportado) acciones.append(el("span", { class: "gufa-nota" }, t("foro.reportado")));
      else {
        const b = el("button", { type: "button", class: "gufa-foro-accion" }, t("foro.reportar"));
        b.addEventListener("click", () => {
          b.hidden = true;
          acciones.append(reporte(m.id, acciones, () => (b.hidden = false)));
        });
        acciones.append(b);
      }
    }
    if (acciones.childNodes.length) li.append(acciones);
    return li;
  }

  function reporte(mensaje: number, acciones: HTMLElement, cancelar: () => void) {
    const form = el("form", { class: "gufa-foro-reporte" });
    const id = `reporte-${mensaje}`;
    const select = el("select", { id, class: "gufa-select" }, ...MOTIVOS.map((m) => el("option", { value: m }, t(`foro.motivos.${m}`))));
    const no = el("button", { type: "button", class: "gufa-foro-accion" }, t("foro.cancelar"));
    const error = el("span", { class: "gufa-error", role: "alert" });
    no.addEventListener("click", () => {
      form.remove();
      cancelar();
    });
    form.append(el("label", { for: id }, t("foro.motivo")), " ", select, " ", el("button", { type: "submit", class: "gufa-foro-accion" }, t("foro.enviarReporte")), " ", no, error);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const r = await pedir(`/foro/mensajes/${mensaje}/reportes`, { motivo: select.value }).catch(() => null);
      if (r?.ok) {
        form.remove();
        acciones.append(el("span", { class: "gufa-nota", role: "status" }, t("foro.reportado")));
      } else error.textContent = r ? mensajeDeError(r) : t("foro.errores.otro");
    });
    return form;
  }

  verLista();
}
