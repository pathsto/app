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
// El borrador queda en sessionStorage mientras se escribe, por llave y por hilo: gufa-foro-borrador/<quién>/<hilo>, donde
// quién son los primeros 16 caracteres del autor (sha256 de «foro:<id del bulto>», no la llave) o «sin-llave». Vale 24
// horas desde la última vez que se tocó, se puede descartar con un botón y se borra al publicar. En cada pestaña solo
// vive el de la llave de ahora: al abrir el foro, o si la llave cambia (salir, en esta pestaña o en otra), se borran los
// de otras llaves y los vencidos, así lo que escribió A nunca aparece en el campo de B. salir() (sesion-cliente.ts)
// también los borra en su pestaña. Una llave guardada que no se puede leer no es «sin llave»: con ella no se borra
// ningún borrador ni se ofrece el campo. Cuando la llave cambia, el campo de la anterior se quita antes de esperar nada.
//
// El foco nunca se pierde en el body: al publicar va al mensaje nuevo; al reportar, al aviso que queda al lado del
// mensaje; con «Ver mensajes anteriores», al primero que llegó; con «Ver igual», al mensaje abierto.
import { derivar, type Llave } from "./llave";
import { aliasActual } from "./avisos";
import { CLAVE_FORO_MIOS, CLAVE_LLAVE, PREFIJO_BORRADOR } from "./local";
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

/**
 * Lo que hay guardado como llave en este navegador ahora, sin derivar nada. Solo «no hay llave» si de verdad no hay nada
 * guardado: si no se puede leer, o lo guardado no es una llave (JSON roto, clave vacía o que no es texto), es ilegible, y
 * eso no autoriza a borrar nada. La huella sirve para ver si cambió (y no se guarda en la página, porque lleva la clave).
 */
interface Guardada {
  clave: string | null;
  ilegible: boolean;
  huella: string;
}
function guardada(): Guardada {
  let crudo: string | null;
  try {
    crudo = localStorage.getItem(CLAVE_LLAVE);
  } catch {
    return { clave: null, ilegible: true, huella: "?" };
  }
  if (crudo === null) return { clave: null, ilegible: false, huella: "" };
  try {
    const g = JSON.parse(crudo);
    if (g && typeof g.clave === "string" && g.clave) return { clave: g.clave, ilegible: false, huella: `=${g.clave}` };
  } catch {
    // JSON roto: ilegible.
  }
  return { clave: null, ilegible: true, huella: `!${crudo}` };
}

/** Con qué llave (su huella) se armó cada foro abierto. */
const huellaDe = new WeakMap<HTMLElement, string>();

/** Los foros abiertos en esta pestaña, para volver a cargarlos si la llave cambia. */
const abiertos = new Set<HTMLElement>();
let escuchando = false;

/**
 * Vuelve a armar un foro abierto con la llave de ahora (el borrador de la anterior no pasa: abrirForo lo borra). porque:
 * si se mandó algo o no; antes: lo que pasó antes (publicado, o un error), para decirlo junto.
 */
function rehacer(raiz: HTMLElement, porque: Porque, antes?: string, enfocarAviso = false) {
  return abrirForo(raiz, { porque, antes, enfocarAviso });
}

/** Cuánto vale un borrador desde la última vez que se tocó. */
export const VIDA_BORRADOR = 24 * 3_600_000;

/** De quién es un borrador: un pedazo del autor (que ya es un hash del id, no la llave) o «sin-llave». */
const quienDe = (autor: string | null) => (autor ? autor.slice(0, 16) : "sin-llave");
const claveBorrador = (quien: string, hilo: string) => `${PREFIJO_BORRADOR}${quien}/${hilo}`;

/** El borrador de quien en un hilo, en esta pestaña, o "" (si no hay, o venció). */
function leerBorrador(quien: string, hilo: string): string {
  try {
    const b = JSON.parse(sessionStorage.getItem(claveBorrador(quien, hilo)) ?? "null");
    return b && typeof b.texto === "string" && typeof b.hasta === "number" && b.hasta > Date.now() ? b.texto : "";
  } catch {
    return "";
  }
}

/**
 * Guarda el borrador de quien en un hilo, por VIDA_BORRADOR; vacío (o solo blancos), lo borra. Cada vez con un id nuevo:
 * así, al terminar de publicar, se sabe si lo guardado es todavía lo que se mandó (aunque después se escriba lo mismo).
 */
function guardarBorrador(quien: string, hilo: string, texto: string): string | null {
  const id = texto.trim() ? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}` : null;
  try {
    if (id) sessionStorage.setItem(claveBorrador(quien, hilo), JSON.stringify({ texto, hasta: Date.now() + VIDA_BORRADOR, id }));
    else sessionStorage.removeItem(claveBorrador(quien, hilo));
  } catch {
    // Sin sessionStorage, el borrador vive solo en el campo (con su id, en memoria).
  }
  return id;
}

/** El id del borrador guardado de quien en un hilo (null si no hay o no se puede leer). */
function idBorrador(quien: string, hilo: string): string | null {
  try {
    const b = JSON.parse(sessionStorage.getItem(claveBorrador(quien, hilo)) ?? "null");
    return b && typeof b.id === "string" ? b.id : null;
  } catch {
    return null;
  }
}

/**
 * Acciones en curso (publicar, ver anteriores) en cada foro. El botón se desactiva y suelta el foco: si mientras tanto
 * el foro se vuelve a armar (la llave cambió, acá o en otra pestaña), el foco va al aviso y no se pierde en el body.
 */
const enCurso = new WeakMap<HTMLElement, number>();
const sumarEnCurso = (raiz: HTMLElement, n: number) => enCurso.set(raiz, (enCurso.get(raiz) ?? 0) + n);

/**
 * El campo que se ve ahora en cada foro: de qué llave (quién) y de qué hilo es, y qué versión del borrador muestra (su
 * id: el restaurado al armarlo o el de la última edición; null si está vacío). Al confirmarse una publicación, se vacía
 * el campo de ahora solo si es de la misma llave y del mismo hilo y muestra exactamente la versión que se mandó, aunque
 * lo haya armado otra vuelta (por ejemplo, después de salir a una llave ilegible y volver a la misma).
 */
interface Campo {
  quien: string;
  hilo: string;
  version: () => string | null;
  vaciar: () => void;
}
const campoDe = new WeakMap<HTMLElement, Campo>();

/**
 * Lo que la API ya confirmó (se publicó) y todavía no se dijo, en cada foro. Si el foro se vuelve a armar antes de que
 * la vuelta que publicó lo diga, lo dice la vuelta nueva (o se agrega a su aviso, si ya terminó): no se pierde.
 */
interface Confirmado {
  texto: string;
}
const sinDecir = new WeakMap<HTMLElement, Confirmado[]>();
function confirmar(raiz: HTMLElement, texto: string): Confirmado {
  const c = { texto };
  sinDecir.set(raiz, [...(sinDecir.get(raiz) ?? []), c]);
  return c;
}
/** Lo marca como dicho; true si todavía no se había dicho. */
function decir(raiz: HTMLElement, c: Confirmado): boolean {
  const pendientes = sinDecir.get(raiz) ?? [];
  if (!pendientes.includes(c)) return false;
  sinDecir.set(raiz, pendientes.filter((x) => x !== c));
  return true;
}
/** Todo lo confirmado que falta decir, ya marcado como dicho. */
function tomarConfirmados(raiz: HTMLElement): string[] {
  const pendientes = sinDecir.get(raiz) ?? [];
  sinDecir.set(raiz, []);
  return pendientes.map((c) => c.texto);
}

/**
 * Borra de esta pestaña los borradores que no son de quien (de otras llaves) y los vencidos. Devuelve si borró alguno
 * de otra llave que todavía valía (para avisar).
 */
function limpiarBorradores(quien: string): boolean {
  let ajeno = false;
  try {
    for (const k of Object.keys(sessionStorage)) {
      if (!k.startsWith(PREFIJO_BORRADOR)) continue;
      const suyo = k.slice(PREFIJO_BORRADOR.length).split("/")[0] === quien;
      let crudo: string | null;
      try {
        crudo = sessionStorage.getItem(k);
      } catch {
        // No se pudo leer (no es que esté mal): se deja como está, para no perder un borrador que vale.
        continue;
      }
      let vale = false;
      try {
        const b = JSON.parse(crudo ?? "null");
        vale = !!b && typeof b.hasta === "number" && b.hasta > Date.now() && typeof b.texto === "string" && !!b.texto.trim();
      } catch {
        // JSON que no se entiende (o un borrador viejo, en texto, sin dueño): no se le asigna a nadie; se borra.
      }
      if (suyo && vale) continue;
      if (!suyo && vale) ajeno = true;
      sessionStorage.removeItem(k);
    }
  } catch {
    // Sin sessionStorage no hay borradores.
  }
  return ajeno;
}

function escucharLaLlave() {
  if (escuchando) return;
  escuchando = true;
  const siCambio = () => {
    for (const raiz of abiertos) if (huellaDe.get(raiz) !== guardada().huella) rehacer(raiz, "otra");
  };
  // En otra pestaña (storage) o en esta (gufa:llave, de sesion-cliente.ts).
  addEventListener("storage", (e) => {
    if (e.key === CLAVE_LLAVE || e.key === null) siCambio();
  });
  addEventListener("gufa:llave", siCambio);
}

/** La llave de este navegador, derivada; null si no hay o si la guardada no se puede usar (está rota). */
async function llaveDeEsteNavegador(clave: string): Promise<Llave | null> {
  if (!clave) return null;
  try {
    return await derivar(clave);
  } catch {
    return null;
  }
}

/**
 * Cuántas veces seguidas el foro vuelve a empezar porque la llave cambió mientras se derivaba. Se cuenta en el foro (no en
 * cada cadena de vueltas), así un evento nuevo no lo pone en cero; vuelve a cero cuando una vuelta encuentra la llave quieta.
 */
const MAX_REEMPEZAR = 3;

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
export async function abrirForo(raiz: HTMLElement, previo: Previo = {}) {
  try {
    await armarForo(raiz, previo);
  } finally {
    // Cuántas vueltas terminaron (las pruebas esperan a que termine la que les interesa).
    raiz.dataset.foroHechas = String(Number(raiz.dataset.foroHechas ?? 0) + 1);
  }
}

/** Por qué se vuelve a armar el foro: la llave cambió («otra»), o cambió justo antes de mandar algo y no se mandó («nada»). */
type Porque = "otra" | "nada";

interface Previo {
  porque?: Porque;
  /** Lo que pasó antes de volver a armarlo (se publicó, o un error), para decirlo junto con el porqué. */
  antes?: string;
  enfocarAviso?: boolean;
}

async function armarForo(raiz: HTMLElement, previo: Previo) {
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
  // El foco: si estaba en algo del foro que se va a reemplazar, o lo soltó un botón de una acción en curso, va al aviso
  // cuando termine de armarse. Si mientras tanto se fue a otro control fuera del foro, no se lo saca de ahí.
  let pedirFoco = !!previo.enfocarAviso;
  const focoLibre = () => {
    const f = document.activeElement;
    return !f || f === document.body || cuerpo.contains(f);
  };
  const cuidarFoco = () => {
    if (cuerpo.contains(document.activeElement) || ((enCurso.get(raiz) ?? 0) > 0 && focoLibre())) pedirFoco = true;
  };
  const enfocarAviso = (e: HTMLElement) => {
    if (pedirFoco && focoLibre()) enfocar(e);
  };
  // Lo que se estaba escribiendo con la llave anterior se va ya, antes de esperar nada: mientras se deriva la de ahora
  // no se puede ver, tocar ni publicar (sigue en sessionStorage, por si la llave vuelve a ser la misma).
  const quitarCampo = () => {
    cuidarFoco();
    cuerpo.querySelector(".gufa-foro-escribir")?.remove();
  };
  quitarCampo();
  const alEmpezar = guardada();
  huellaDe.set(raiz, alEmpezar.huella);
  /** Si otra vuelta (por un cambio de llave) ya reemplazó a esta. */
  const vieja = () => raiz.dataset.foroVuelta !== vuelta;
  const llave = alEmpezar.clave ? await llaveDeEsteNavegador(alEmpezar.clave) : null;
  const autor = llave ? await autorDe(llave.id) : null;
  /**
   * Después de cada espera (derivar, leer la conversación): si otra vuelta ya tomó el foro, o la llave guardada cambió de
   * verdad (salir, o pasar de A a B sin evento), esta no toca nada más: ni los borradores (borraría el de la llave de
   * ahora) ni la página (mostraría el campo y el borrador de la anterior). Vuelve a empezar con la de ahora, pocas veces:
   * si la llave no para de cambiar, ofrece probar de nuevo. true si esta vuelta puede seguir.
   */
  const sigue = (): boolean => {
    if (vieja()) return false;
    if (guardada().huella === alEmpezar.huella) return true;
    quitarCampo();
    const reempezadas = Number(raiz.dataset.foroReempezadas ?? 0) + 1;
    raiz.dataset.foroReempezadas = String(reempezadas);
    if (reempezadas <= MAX_REEMPEZAR) {
      abrirForo(raiz, { ...previo, enfocarAviso: pedirFoco });
      return false;
    }
    const otra = boton(t("foro.reintentar"));
    otra.addEventListener("click", () => {
      raiz.dataset.foroReempezadas = "0";
      abrirForo(raiz);
    });
    cuidarFoco();
    const inquieta = el("p", "gufa-nota gufa-foro-estado", t("foro.llaveInquieta"));
    cuerpo.replaceChildren(inquieta, otra);
    raiz.dataset.foroListo = vuelta;
    enfocarAviso(inquieta);
    return false;
  };
  if (!sigue()) return;
  // Una llave guardada que no se puede leer o usar (rota) no cambia sola: no se reintenta ni se borran borradores (ni
  // siquiera los «sin llave»: no se sabe de quién es este navegador); se lee sin llave, sin campo, y se dice qué pasa.
  const rota = alEmpezar.ilegible || (!!alEmpezar.clave && !llave);
  const quien = quienDe(autor);
  // Solo el borrador de esta llave: los de otra (la que salió) y los vencidos se van.
  const seBorroAjeno = rota ? false : limpiarBorradores(quien);
  /**
   * Antes de mandar algo con la llave, y al volver de cada espera de publicar o leer: si en este navegador ya hay otra
   * (o ninguna, o una que no se puede leer), no se manda nada más ni se toca este formulario (ni el foco); el foro se
   * vuelve a cargar con la de ahora, con el aviso (y el foco en él). true si cambió.
   */
  const cambioLaLlave = (porque: Porque = "nada", antes?: string): boolean => {
    if (guardada().huella === alEmpezar.huella) return false;
    rehacer(raiz, porque, antes, true);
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
    // El foco se mueve al terminar solo si sigue en el botón o quedó suelto (no si se fue a otro control).
    const focoAntes = document.activeElement;
    anteriores.disabled = true;
    sumarEnCurso(raiz, 1);
    try {
      const nuevos = await traer(primero ?? undefined);
      if (vieja() || cambioLaLlave("otra")) return;
      anteriores.disabled = false;
      // El botón puede desaparecer (no hay más): el foco va al primer mensaje que llegó, no al body.
      const f = document.activeElement;
      if (nuevos.length && (!f || f === document.body || f === focoAntes)) enfocar(nuevos[0]);
    } catch (err) {
      if (vieja() || cambioLaLlave("otra", (err as Error).message)) return;
      anteriores.disabled = false;
      estado.textContent = (err as Error).message;
    } finally {
      sumarEnCurso(raiz, -1);
    }
  });

  /**
   * Lo que pasó antes, por qué se volvió a armar y si se borró un borrador, y el error si la lectura falló: sin repetir
   * lo mismo dos veces y, si falló, sin decir que se volvió a cargar.
   */
  const avisos = (error?: string) => {
    const porque = previo.porque && t(`foro.${previo.porque === "nada" ? "otraLlaveNada" : "otraLlave"}${error === undefined ? "" : "SinCargar"}`);
    const partes = [...tomarConfirmados(raiz), previo.antes, porque, seBorroAjeno ? t("foro.borradorAjeno") : "", error].filter((x): x is string => !!x);
    return [...new Set(partes)].join(" ");
  };
  cuidarFoco();
  cuerpo.replaceChildren(estado);
  estado.textContent = t("foro.cargando");
  try {
    await traer();
    if (!sigue()) return;
    estado.textContent = avisos();
  } catch (err) {
    if (!sigue()) return;
    raiz.dataset.foroReempezadas = "0";
    estado.textContent = avisos((err as Error).message);
    const otra = boton(t("foro.reintentar"));
    otra.addEventListener("click", () => abrirForo(raiz));
    cuerpo.append(otra);
    // Sin llave, o con una que no se puede leer, se dice igual (sin campo).
    if (!llave) cuerpo.append(formulario());
    raiz.dataset.foroListo = vuelta;
    enfocarAviso(estado);
    return;
  }
  // El campo (con el borrador de esta llave) se arma y se muestra recién con la llave confirmada después de leer, sin
  // otra espera en el medio.
  raiz.dataset.foroReempezadas = "0";
  cuidarFoco();
  cuerpo.replaceChildren(anteriores, lista, vacio, formulario(), estado);
  raiz.dataset.foroListo = vuelta;
  enfocarAviso(estado);

  function formulario(): HTMLElement {
    const caja = el("div", "gufa-foro-escribir");
    campoDe.delete(raiz);
    if (!llave) {
      // Sin llave: decirlo una vez, en el lugar del formulario, con el camino para tenerla.
      const p = el("p", "gufa-nota", t(rota ? "foro.llaveRota" : "foro.sinLlave") + " ");
      const a = el("a", undefined, t("foro.sinLlaveEnlace"));
      a.href = `${prefijoPagina()}/mi-avance/#guardar`;
      p.append(a);
      caja.append(p);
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
    area.value = leerBorrador(quien, hilo);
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
    // Descartar el borrador: vacía el campo y lo borra de esta pestaña. Solo se ve si hay algo escrito.
    const descartar = boton(t("foro.descartar"), "gufa-foro-accion");
    const fila = el("p", "gufa-foro-botones");
    fila.append(publicar, descartar, cuenta);
    const actualizar = () => {
      const n = largo(limpiarMensaje(area.value));
      cuenta.textContent = n > LARGO_MENSAJE - 200 ? t("foro.cuenta", { n, max: LARGO_MENSAJE }) : "";
      descartar.hidden = !area.value.trim();
    };
    // La versión que muestra el campo: la del borrador restaurado (si no tenía id, se le da uno) y después la de cada
    // edición (escribir o descartar). Al terminar de publicar, el campo se vacía solo si sigue mostrando la versión que se
    // mandó, aunque se haya vuelto a escribir el mismo texto.
    let version = area.value ? (idBorrador(quien, hilo) ?? guardarBorrador(quien, hilo, area.value)) : null;
    campoDe.set(raiz, {
      quien,
      hilo,
      version: () => (area.isConnected ? version : null),
      vaciar: () => {
        area.value = "";
        version = null;
        actualizar();
      },
    });
    area.addEventListener("input", () => {
      version = guardarBorrador(quien, hilo, area.value);
      actualizar();
    });
    descartar.addEventListener("click", () => {
      version = guardarBorrador(quien, hilo, "");
      area.value = "";
      actualizar();
      estado.textContent = t("foro.descartado");
      area.focus();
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
      // Dónde estaba el foco (el botón Publicar): al terminar se mueve solo si sigue ahí o quedó suelto, no si se fue a
      // otro control.
      const focoAntes = document.activeElement;
      const focoQuieto = () => !document.activeElement || document.activeElement === document.body || document.activeElement === focoAntes;
      publicar.disabled = true;
      estado.textContent = t("foro.publicando");
      // La versión del campo que se mandó: si mientras se publica se descarta o se escribe (aunque sea lo mismo), eso queda.
      const enviada = version;
      sumarEnCurso(raiz, 1);
      /** Si el foro ya se volvió a armar y terminó, lo confirmado se agrega a su aviso (si no, lo toma la vuelta nueva). */
      const decirTarde = (c: Confirmado) => {
        if (raiz.dataset.foroListo !== raiz.dataset.foroVuelta) return;
        const aviso = cuerpo.querySelector<HTMLElement>(".gufa-foro-estado");
        if (!aviso || !decir(raiz, c)) return;
        const libre = document.activeElement === document.body || !document.activeElement;
        aviso.textContent = [c.texto, aviso.textContent].filter(Boolean).join(" ");
        if (libre) enfocar(aviso);
      };
      try {
        const r = await api("", { metodo: "POST", cuerpo: { hilo, texto, alias: aliasActual() }, llave });
        const publicado = confirmar(raiz, t("foro.publicado"));
        // Lo publicado ya no es borrador, por llave, hilo y versión (no por texto): si lo guardado es todavía la versión
        // que se mandó, se borra, aunque esta vuelta ya no esté (con una llave ilegible se habría conservado); y si el campo
        // de ahora (este, u otro armado después con la misma llave) la sigue mostrando, se vacía. Lo escrito después,
        // aunque sea igual, es otra versión y queda; lo de otra llave no se toca.
        if (enviada) {
          if (idBorrador(quien, hilo) === enviada) guardarBorrador(quien, hilo, "");
          const ahora = campoDe.get(raiz);
          if (ahora && ahora.quien === quien && ahora.hilo === hilo && ahora.version() === enviada) ahora.vaciar();
        }
        // Si mientras tanto el foro se volvió a armar (cambió la llave), este formulario ya no está: no se toca, y lo
        // confirmado lo dice el foro de ahora.
        if (vieja()) return decirTarde(publicado);
        // Si mientras se publicaba la llave cambió sin evento, este campo ya no es de la llave de ahora: se publicó (con la
        // anterior) y el foro se vuelve a armar con la de ahora, que lo dice.
        if (cambioLaLlave("otra")) return;
        actualizar();
        // Con lo que escribieron otros mientras tanto.
        await traer().catch(() => {
          lista.append(dibujar(r.mensaje));
          lista.hidden = false;
          vacio.hidden = true;
        });
        // Lo mismo si cambió mientras se leía (lo escrito entretanto queda como borrador de la anterior).
        if (vieja()) return decirTarde(publicado);
        if (cambioLaLlave("otra")) return;
        decir(raiz, publicado);
        estado.textContent = t("foro.publicado");
        publicar.disabled = false;
        // El foco, al mensaje recién publicado (si no, se va al body cuando la lista se vuelve a dibujar).
        const nuevo = lista.querySelector<HTMLLIElement>(`[data-id="${r.mensaje.id}"]`);
        if (nuevo && !area.value.trim() && focoQuieto()) enfocar(nuevo);
      } catch (err) {
        // Si además la llave cambió, el error se dice en el foro vuelto a cargar, no en este campo. Límite (docs/foro.md):
        // si el foro ya se había vuelto a armar (vieja), este error no se avisa.
        if (vieja() || cambioLaLlave("otra", (err as Error).message)) return;
        publicar.disabled = false;
        estado.textContent = (err as Error).message;
        if (focoQuieto()) area.focus();
      } finally {
        sumarEnCurso(raiz, -1);
      }
    });
    caja.append(form);
    return caja;
  }
}
