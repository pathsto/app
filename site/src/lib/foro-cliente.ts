// El foro por tramo en el navegador (docs/foro.md, components/Foro.astro). Lo carga el plegable recién cuando alguien lo
// abre: hasta entonces la página no pide nada a la API ni baja este código.
//
// Leer no pide nada. Para escribir, reportar y borrar lo propio hace falta la llave de «Llevar mi avance»: con ella
// el navegador manda el id del bulto y su token (los mismos con que sincroniza), y la API saca de ahí el autor. El nombre
// que se muestra es el alias, si hay, o uno generado (foro.ts). Los mensajes se muestran como texto (textContent): sin
// HTML ni links que se puedan tocar. Cuáles son los propios lo dice la API (tuyo), porque el navegador lee con la llave:
// así se ofrece «Borrar» en lo propio también en otro navegador que recuperó la llave, y nunca en lo de otra llave.
//
// Cada pestaña usa siempre la llave de ahora: si cambia (salir, crear o recuperar otra, acá o en otra pestaña), la
// conversación se vuelve a cargar con la nueva, y antes de publicar, reportar o borrar se vuelve a mirar; si cambió, no se
// manda nada.
//
// El borrador de cada hilo queda en sessionStorage (gufa-foro-borrador/<hilo>) mientras se escribe: no se pierde si el
// foro se vuelve a cargar (porque la llave cambió en otra pestaña, o porque se salió y no hay con qué escribir hasta
// tener otra llave) ni si se recarga la página. Es de esta pestaña y se borra al publicar.
//
// El foco nunca se pierde en el body: al publicar va al mensaje nuevo; al reportar, al aviso que queda al lado del
// mensaje; con «Ver mensajes anteriores», al primero que llegó; con «Ver igual», al mensaje abierto.
import { derivar, type Llave } from "./llave";
import { aliasActual } from "./avisos";
import { CLAVE_FORO_MIOS, CLAVE_LLAVE } from "./local";
import { tPagina, prefijoPagina } from "./textos";
import { LARGO_MENSAJE, MOTIVOS, autorDe, largo, limpiarMensaje, nombreParaMostrar, problemaDelMensaje } from "./foro";

interface Mensaje {
  id: number;
  nombre: string;
  texto: string;
  creado: string;
  estado: "visible" | "plegado" | "borrado";
  /** Si lo escribió la llave con que se leyó (solo viene leyendo con llave). */
  tuyo?: boolean;
}

const t = tPagina();

/** La clave guardada en este navegador ahora, sin derivar nada (para ver si cambió). */
function claveGuardada(): string | null {
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE_LLAVE) ?? "null");
    return g && typeof g.clave === "string" ? g.clave : null;
  } catch {
    return null;
  }
}

/** Los foros abiertos en esta pestaña, para volver a cargarlos si la llave cambia. */
const abiertos = new Set<HTMLElement>();
let escuchando = false;

/** Vuelve a armar un foro abierto con la llave de ahora, sin perder lo que se estaba escribiendo. */
function rehacer(raiz: HTMLElement, aviso: string, enfocarAviso = false) {
  const campo = raiz.querySelector<HTMLTextAreaElement>(".gufa-foro-campo");
  if (campo) guardarBorrador(raiz.dataset.hilo!, campo.value);
  return abrirForo(raiz, { aviso, enfocarAviso });
}

const claveBorrador = (hilo: string) => `gufa-foro-borrador/${hilo}`;

/** El borrador de un hilo en esta pestaña, o "". */
function leerBorrador(hilo: string): string {
  try {
    return sessionStorage.getItem(claveBorrador(hilo)) ?? "";
  } catch {
    return "";
  }
}

/** Guarda el borrador de un hilo en esta pestaña; vacío (o solo blancos), lo borra. */
function guardarBorrador(hilo: string, texto: string) {
  try {
    if (texto.trim()) sessionStorage.setItem(claveBorrador(hilo), texto);
    else sessionStorage.removeItem(claveBorrador(hilo));
  } catch {
    // Sin sessionStorage, el borrador vive solo en el campo.
  }
}

function escucharLaLlave() {
  if (escuchando) return;
  escuchando = true;
  const siCambio = () => {
    for (const raiz of abiertos) if (raiz.dataset.foroClave !== (claveGuardada() ?? "")) rehacer(raiz, t("foro.otraLlave"));
  };
  // En otra pestaña (storage) o en esta (gufa:llave, de sesion-cliente.ts).
  addEventListener("storage", (e) => {
    if (e.key === CLAVE_LLAVE || e.key === null) siCambio();
  });
  addEventListener("gufa:llave", siCambio);
}

async function llaveDeEsteNavegador(): Promise<Llave | null> {
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE_LLAVE) ?? "null");
    return g && typeof g.clave === "string" ? await derivar(g.clave) : null;
  } catch {
    return null;
  }
}

/** Un elemento con clase y texto. */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, clase?: string, texto?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto !== undefined) e.textContent = texto;
  return e;
}
function boton(texto: string, clase = "btn secundario"): HTMLButtonElement {
  const b = el("button", clase, texto);
  b.type = "button";
  return b;
}

/** El mensaje de error de la API en el idioma de la página. */
function textoDeError(codigo: string | undefined, estado: number): string {
  const conocidos = ["corto", "largo", "links", "repetido", "limite", "dia", "sin-llave", "propio"];
  if (codigo && conocidos.includes(codigo)) return t(`foro.error.${codigo}`, { n: LARGO_MENSAJE });
  return estado === 0 ? t("foro.error.red") : t("foro.error.servidor");
}

class ErrorForo extends Error {
  constructor(public estado: number, public codigo?: string) {
    super(textoDeError(codigo, estado));
  }
}

async function api(ruta: string, opciones: { metodo?: string; cuerpo?: unknown; llave?: Llave | null } = {}): Promise<any> {
  const headers: Record<string, string> = {};
  if (opciones.cuerpo !== undefined) headers["content-type"] = "application/json";
  if (opciones.llave) {
    headers.authorization = `Bearer ${opciones.llave.token}`;
    headers["x-avance"] = opciones.llave.id;
  }
  let r: Response;
  try {
    r = await fetch(`/api/foro${ruta}`, { method: opciones.metodo ?? "GET", headers, body: opciones.cuerpo === undefined ? undefined : JSON.stringify(opciones.cuerpo), cache: "no-store" });
  } catch {
    throw new ErrorForo(0);
  }
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) throw new ErrorForo(r.status, datos.codigo);
  return datos;
}

/**
 * Arma el foro dentro del plegable. Lo llama Foro.astro la primera vez que se abre, y este archivo otra vez si cambia la
 * llave (con lo que se estaba escribiendo y un aviso).
 */
export async function abrirForo(raiz: HTMLElement, previo: { aviso?: string; enfocarAviso?: boolean } = {}) {
  const vuelta = String(Number(raiz.dataset.foroVuelta ?? 0) + 1);
  raiz.dataset.foroVuelta = vuelta;
  abiertos.add(raiz);
  escucharLaLlave();
  try {
    localStorage.removeItem(CLAVE_FORO_MIOS); // lo de antes de que la API dijera cuáles son los propios
  } catch {
    // Sin localStorage, nada que borrar.
  }
  const hilo = raiz.dataset.hilo!;
  const cuerpo = raiz.querySelector<HTMLElement>("[data-foro-cuerpo]")!;
  const idioma = document.documentElement.lang || "es";
  const fecha = new Intl.DateTimeFormat(idioma, { dateStyle: "medium", timeStyle: "short" });
  raiz.dataset.foroClave = claveGuardada() ?? "";
  const llave = await llaveDeEsteNavegador();
  const autor = llave ? await autorDe(llave.id) : null;
  /** Si otra vuelta (por un cambio de llave) ya reemplazó a esta. */
  const vieja = () => raiz.dataset.foroVuelta !== vuelta;
  /**
   * Antes de mandar algo con la llave: si en este navegador ya hay otra (o ninguna), no se manda y se vuelve a cargar
   * con la de ahora. true si cambió.
   */
  const cambioLaLlave = (): boolean => {
    if ((claveGuardada() ?? "") === (llave?.clave ?? "")) return false;
    rehacer(raiz, t("foro.otraLlaveNada"), true);
    return true;
  };

  const estado = el("p", "gufa-nota gufa-foro-estado");
  estado.setAttribute("role", "status");
  const lista = el("ol", "gufa-foro-lista");
  const anteriores = boton(t("foro.anteriores"));
  anteriores.hidden = true;
  let primero: number | null = null;

  /** El mensaje como se ve. Lo plegado, cerrado con «Ver igual», salvo que se haya pedido verlo (abierto). */
  function dibujar(m: Mensaje, abierto = false): HTMLLIElement {
    const cerrado = m.estado === "borrado" || (m.estado === "plegado" && !abierto);
    const li = el("li", `gufa-foro-mensaje${cerrado ? " gufa-foro-quieto" : ""}`);
    li.dataset.id = String(m.id);
    const meta = el("p", "gufa-foro-meta");
    if (!cerrado) {
      meta.append(el("strong", "gufa-foro-nombre", m.nombre));
      if (m.tuyo) meta.append(" ", el("span", "gufa-foro-vos", t("foro.vos")));
      meta.append(" · ");
    }
    const cuando = el("time", undefined, fecha.format(new Date(m.creado)));
    cuando.dateTime = m.creado;
    meta.append(cuando);
    li.append(meta);
    if (m.estado === "borrado") {
      li.append(el("p", "gufa-foro-texto gufa-nota", t("foro.borrado")));
      return li;
    }
    if (cerrado) {
      li.append(el("p", "gufa-foro-texto gufa-nota", t("foro.plegado")));
      const ver = boton(t("foro.verIgual"), "gufa-foro-accion");
      ver.addEventListener("click", () => enfocar(reemplazar(li, m, true)));
      const acciones = el("p", "gufa-foro-acciones");
      acciones.append(ver);
      li.append(acciones);
      return li;
    }
    if (m.estado === "plegado") li.append(el("p", "gufa-foro-texto gufa-nota", t("foro.plegado")));
    li.append(el("p", "gufa-foro-texto", m.texto));
    if (llave) {
      const acciones = el("p", "gufa-foro-acciones");
      if (m.tuyo) acciones.append(botonBorrar(m, li));
      else acciones.append(botonReportar(m, li));
      li.append(acciones);
    }
    return li;
  }

  function reemplazar(li: HTMLLIElement, m: Mensaje, abierto = false) {
    const nuevo = dibujar(m, abierto);
    li.replaceWith(nuevo);
    return nuevo;
  }

  /** Lleva el foco a algo que no es un control (un mensaje, un aviso): lo hace enfocable sin sumarlo al tabulador. */
  function enfocar(e: HTMLElement) {
    e.tabIndex = -1;
    e.focus();
  }

  /** Un aviso al lado de un mensaje (que se reportó, o un error): reemplaza al anterior y se lleva el foco. */
  function avisarEn(li: HTMLLIElement, texto: string) {
    li.querySelector(".gufa-foro-aviso")?.remove();
    const aviso = el("p", "gufa-nota gufa-foro-aviso", texto);
    aviso.setAttribute("role", "status");
    li.append(aviso);
    enfocar(aviso);
  }

  // Reportar: en el lugar, sin ventanas. Un motivo de la lista y «Enviar».
  function botonReportar(m: Mensaje, li: HTMLLIElement): HTMLButtonElement {
    const b = boton(t("foro.reportar"), "gufa-foro-accion");
    b.addEventListener("click", () => {
      b.hidden = true;
      const form = el("form", "gufa-foro-reporte");
      const grupo = el("fieldset");
      grupo.append(el("legend", undefined, t("foro.porQue")));
      for (const motivo of MOTIVOS) {
        const label = el("label");
        const radio = el("input");
        radio.type = "radio";
        radio.name = `motivo-${m.id}`;
        radio.value = motivo;
        radio.required = true;
        label.append(radio, " ", t(`foro.motivo.${motivo}`));
        grupo.append(label);
      }
      const enviar = el("button", "btn", t("foro.enviarReporte"));
      enviar.type = "submit";
      const cancelar = boton(t("foro.cancelar"));
      const fila = el("p", "gufa-foro-botones");
      fila.append(enviar, cancelar);
      form.append(grupo, fila);
      b.after(form);
      grupo.querySelector("input")!.focus();
      cancelar.addEventListener("click", () => {
        form.remove();
        b.hidden = false;
        b.focus();
      });
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const motivo = new FormData(form).get(`motivo-${m.id}`);
        if (cambioLaLlave()) return;
        enviar.disabled = true;
        try {
          const r = await api(`/${m.id}/reportes`, { metodo: "POST", cuerpo: { motivo }, llave });
          if (r.plegado) avisarEn(reemplazar(li, { ...m, estado: "plegado" }), t("foro.reportadoPlegado"));
          else {
            form.remove();
            b.remove();
            avisarEn(li, t("foro.reportado"));
          }
        } catch (err) {
          enviar.disabled = false;
          avisarEn(li, (err as Error).message);
        }
      });
    });
    return b;
  }

  // Borrar lo propio: un segundo botón confirma, en el lugar.
  function botonBorrar(m: Mensaje, li: HTMLLIElement): HTMLButtonElement {
    const b = boton(t("foro.borrar"), "gufa-foro-accion");
    b.addEventListener("click", async () => {
      if (b.dataset.seguro !== "si") {
        b.dataset.seguro = "si";
        b.textContent = t("foro.borrarSeguro");
        return;
      }
      if (cambioLaLlave()) return;
      b.disabled = true;
      try {
        await api(`/${m.id}`, { metodo: "DELETE", llave });
        avisarEn(reemplazar(li, { ...m, estado: "borrado", nombre: "", texto: "" }), t("foro.borradoListo"));
      } catch (err) {
        b.disabled = false;
        avisarEn(li, (err as Error).message);
      }
    });
    b.addEventListener("blur", () => {
      if (b.dataset.seguro === "si" && !b.disabled) {
        delete b.dataset.seguro;
        b.textContent = t("foro.borrar");
      }
    });
    return b;
  }

  /** Trae los últimos mensajes (o, con antes, los anteriores a ese id). Devuelve los elementos que dibujó. */
  async function traer(antes?: number): Promise<HTMLLIElement[]> {
    // Con la llave, si hay: la API dice cuáles son de quien lee.
    const r = await api(`?hilo=${encodeURIComponent(hilo)}${antes ? `&antes=${antes}` : ""}`, { llave });
    const mensajes = r.mensajes as Mensaje[];
    const nuevos = mensajes.map((m) => dibujar(m));
    if (antes) lista.prepend(...nuevos);
    else lista.replaceChildren(...nuevos);
    if (mensajes.length) primero = mensajes[0].id;
    anteriores.hidden = !r.mas;
    lista.hidden = lista.children.length === 0;
    vacio.hidden = lista.children.length > 0;
    return nuevos;
  }

  const vacio = el("p", "gufa-nota", t("foro.vacio"));
  vacio.hidden = true;
  anteriores.addEventListener("click", async () => {
    anteriores.disabled = true;
    try {
      const nuevos = await traer(primero ?? undefined);
      anteriores.disabled = false;
      // El botón puede desaparecer (no hay más): el foco va al primer mensaje que llegó, no al body.
      if (nuevos.length) enfocar(nuevos[0]);
    } catch (err) {
      anteriores.disabled = false;
      estado.textContent = (err as Error).message;
    }
  });

  cuerpo.replaceChildren(estado);
  estado.textContent = t("foro.cargando");
  try {
    await traer();
    if (vieja()) return;
    estado.textContent = previo.aviso ?? "";
  } catch (err) {
    if (vieja()) return;
    estado.textContent = (err as Error).message;
    const otra = boton(t("foro.reintentar"));
    otra.addEventListener("click", () => abrirForo(raiz));
    cuerpo.append(otra);
    return;
  }
  const escribir = await formulario();
  if (vieja()) return;
  cuerpo.replaceChildren(anteriores, lista, vacio, escribir, estado);
  if (previo.enfocarAviso) {
    estado.tabIndex = -1;
    estado.focus();
  }

  async function formulario(): Promise<HTMLElement> {
    const caja = el("div", "gufa-foro-escribir");
    if (!llave) {
      // Sin llave: decirlo una vez, en el lugar del formulario, con el camino para tenerla.
      const p = el("p", "gufa-nota", t("foro.sinLlave") + " ");
      const a = el("a", undefined, t("foro.sinLlaveEnlace"));
      a.href = `${prefijoPagina()}/mi-avance/#guardar`;
      p.append(a);
      caja.append(p);
      // Si quedó algo escrito (por ejemplo, se salió en otra pestaña mientras se escribía), decir que no se perdió.
      if (leerBorrador(hilo)) caja.append(el("p", "gufa-nota gufa-foro-borrador", t("foro.borradorGuardado")));
      return caja;
    }
    const form = el("form");
    const id = `foro-texto-${hilo.replace(/\W/g, "-")}`;
    const label = el("label", "gufa-label", t("foro.campo"));
    label.htmlFor = id;
    const area = el("textarea", "gufa-texto gufa-foro-campo");
    area.id = id;
    area.rows = 4;
    area.maxLength = LARGO_MENSAJE * 2; // en UTF-16; el tope de verdad lo cuenta en caracteres
    area.value = leerBorrador(hilo);
    area.setAttribute("aria-describedby", `${id}-como ${id}-normas`);
    const como = el("p", "gufa-nota");
    como.id = `${id}-como`;
    const dibujarComo = () => {
      const alias = aliasActual();
      const nombre = nombreParaMostrar(alias, autor!);
      como.replaceChildren(t(alias && nombre === alias ? "foro.comoAlias" : "foro.comoGenerado", { nombre }) + " ");
      const cambiar = el("a", undefined, t(alias ? "foro.cambiarAlias" : "foro.elegirAlias"));
      cambiar.href = `${prefijoPagina()}/mi-avance/#alias`;
      como.append(cambiar);
    };
    dibujarComo();
    // El alias puede cambiar en otra parte de la página o llegar al sincronizar.
    addEventListener("gufa:alias", dibujarComo);
    addEventListener("gufa:avance", dibujarComo);
    const normas = el("p", "gufa-nota", t("foro.normas"));
    normas.id = `${id}-normas`;
    const cuenta = el("span", "gufa-nota gufa-foro-cuenta");
    const publicar = el("button", "btn", t("foro.publicar"));
    publicar.type = "submit";
    const fila = el("p", "gufa-foro-botones");
    fila.append(publicar, cuenta);
    const actualizar = () => {
      const n = largo(limpiarMensaje(area.value));
      cuenta.textContent = n > LARGO_MENSAJE - 200 ? t("foro.cuenta", { n, max: LARGO_MENSAJE }) : "";
    };
    area.addEventListener("input", () => {
      actualizar();
      guardarBorrador(hilo, area.value);
    });
    actualizar();
    form.append(label, area, como, normas, fila);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const texto = limpiarMensaje(area.value);
      const problema = problemaDelMensaje(texto);
      if (problema) {
        estado.textContent = textoDeError(problema, 400);
        area.focus();
        return;
      }
      if (cambioLaLlave()) return;
      publicar.disabled = true;
      estado.textContent = t("foro.publicando");
      try {
        const r = await api("", { metodo: "POST", cuerpo: { hilo, texto, alias: aliasActual() }, llave });
        area.value = "";
        guardarBorrador(hilo, "");
        actualizar();
        // Con lo que escribieron otros mientras tanto.
        await traer().catch(() => {
          lista.append(dibujar(r.mensaje));
          lista.hidden = false;
          vacio.hidden = true;
        });
        estado.textContent = t("foro.publicado");
        publicar.disabled = false;
        // El foco, al mensaje recién publicado (si no, se va al body cuando la lista se vuelve a dibujar).
        const nuevo = lista.querySelector<HTMLLIElement>(`[data-id="${r.mensaje.id}"]`);
        if (nuevo) enfocar(nuevo);
      } catch (err) {
        publicar.disabled = false;
        estado.textContent = (err as Error).message;
        area.focus();
      }
    });
    caja.append(form);
    return caja;
  }
}
