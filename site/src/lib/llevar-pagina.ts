// La parte de la llave en Mi avance (/mi-avance/, al final: «Guardar tu avance» o «Tu llave», y «Recuperar tu avance»),
// en el navegador. La lógica de la llave está en sesion-cliente.ts; acá, lo que se ve: qué mostrar con llave o sin ella,
// el link de una llave abierto en esta página, mostrar la llave (link y QR) solo si se pide, confirmar antes de salir o
// borrar, y los mensajes. Lo que cambia el avance de este navegador (recuperar, subir un archivo, salir) recarga la página
// al terminar, así lo de arriba se vuelve a dibujar, y el mensaje se muestra después de recargar.
// Turnstile (la comprobación de que no es un robot) se carga solo si la API lo pide al crear una llave.
import { ErrorLlave, SinSincronizar, bajarArchivo, borrarDelServidor, configApi, crearLlave, llaveGuardada, recuperar, salir, sincronizar, subirArchivo } from "./sesion-cliente";
import { claveDeTexto, linkDe } from "./llave";

interface Datos {
  textos: Record<string, string>;
  hecho: { one: string; other: string };
  sumado: { one: string; other: string };
  prefijo: string;
}

declare global {
  interface Window {
    turnstile?: { render: (el: HTMLElement, o: { sitekey: string; callback: (token: string) => void; "expired-callback"?: () => void; language?: string }) => string; reset: (id?: string) => void };
  }
}

/** Lo que queda después del # cuando un link de llave se cortó: un pedazo de base64url, ni la clave entera ni una parte de la página. */
const RE_PEDAZO = /^[A-Za-z0-9_-]{6,}$/;
/** El mensaje que espera a que la página recargue (sessionStorage: es de esta pestaña y no viaja). */
const CLAVE_MENSAJE = "gufa-mensaje-avance";

/** Dónde va cada mensaje: arriba (el link abierto), en la tarjeta de la llave o en la de recuperar. */
type Donde = "arriba" | "guardar" | "recuperar";

const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function iniciarLlevar(raiz: HTMLElement, dibujada: Promise<void>) {
  const datos = JSON.parse(raiz.querySelector("[data-llevar-datos]")!.textContent ?? "{}") as Datos;
  const tx = (k: string, vars: Record<string, string | number> = {}) => Object.entries(vars).reduce((s, [v, x]) => s.replaceAll(`{${v}}`, String(x)), datos.textos[k] ?? k);
  const plural = (p: { one: string; other: string }, n: number, vars: Record<string, string | number> = {}) =>
    Object.entries({ ...vars, n }).reduce((s, [v, x]) => s.replaceAll(`{${v}}`, String(x)), n === 1 ? p.one : p.other);
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => raiz.querySelector<T>(sel)!;
  const regiones: Record<Donde, HTMLElement> = { arriba: $("[data-estado-arriba]"), guardar: $("[data-estado-guardar]"), recuperar: $("[data-estado-recuperar]") };
  const idioma = document.documentElement.lang || "es";

  // Las regiones vivas están desde el principio (vacías no ocupan lugar), así un lector de pantalla anuncia cada aviso.
  // Se muestra uno a la vez: el último.
  let ultimo: { texto: string; donde: Donde } | null = null;
  const avisar = (texto: string, donde: Donde = "guardar", desplazar = true) => {
    for (const r of Object.values(regiones)) r.textContent = "";
    regiones[donde].textContent = texto;
    ultimo = texto ? { texto, donde } : null;
    if (texto && desplazar) regiones[donde].scrollIntoView({ block: "nearest" });
  };
  const textoError = (e: unknown) => (e instanceof ErrorLlave ? tx(`errores.${e.codigo}`) : tx("errores.servidor"));

  // Mientras corre una acción, Mi avance no recarga por cada cambio (data-ocupado); si el avance cambió, se recarga al
  // terminar, con el último mensaje guardado para mostrarlo después.
  let ocupadas = 0;
  let cambio = false;
  addEventListener("gufa:avance", () => {
    if (ocupadas) cambio = true;
  });
  /** Corre una acción con el botón deshabilitado y el mensaje de error si falla. */
  const conBoton = async (boton: HTMLButtonElement | null, donde: Donde, accion: () => Promise<void>) => {
    if (boton) boton.disabled = true;
    ocupadas++;
    raiz.dataset.ocupado = "";
    try {
      await accion();
    } catch (e) {
      if (donde === "guardar" && e instanceof ErrorLlave && e.codigo === "no-existe" && llaveGuardada()?.sinCopia) {
        // El botón que se tocó ya no se ve: el foco pasa al aviso, que dice qué pasó y qué hacer.
        avisar("");
        dibujar();
        $("[data-aviso-sin-copia]").focus();
      } else avisar(textoError(e), donde);
    } finally {
      if (boton) {
        boton.disabled = false;
        // Al deshabilitarlo, el foco se pudo perder: si nada lo tomó, vuelve al botón.
        if (document.activeElement === document.body) boton.focus({ preventScroll: true });
      }
      if (!--ocupadas) {
        delete raiz.dataset.ocupado;
        if (cambio) {
          try {
            if (ultimo) sessionStorage.setItem(CLAVE_MENSAJE, JSON.stringify(ultimo));
          } catch {
            // Sin sessionStorage, recarga sin el mensaje.
          }
          location.reload();
        }
      }
    }
  };

  // --- Qué se ve: con llave o sin ella. Antes de pintar, un script en línea (mi-avance.astro) ya puso data-llave en la
  // raíz; esto lo mantiene al día. Mientras se ofrece recuperar con el link que se abrió, crear y pegar un link no se ven.
  let conLink = false;
  let sinApi = false;
  const dibujar = () => {
    const g = llaveGuardada();
    raiz.dataset.llave = g && !(conLink && g.sinCopia) ? "si" : conLink ? "link" : "no";
    raiz.toggleAttribute("data-sin-copia", !!g?.sinCopia);
    if (g?.sinCopia) {
      ocultarLlave();
      void lista.then((c) => c?.turnstile && !turnstile && cargarTurnstile(c.turnstile));
    }
    if (sinApi && !g) raiz.dataset.sinApi = "";
    else delete raiz.dataset.sinApi;
    if (g) {
      $("[data-llave-nombre]").innerHTML = tx("llave.nombre", { nombre: escapar(g.nombre) });
      $("[data-ultima]").textContent = g.cuando ? tx("sincro.ultima", { cuando: new Intl.DateTimeFormat(idioma, { dateStyle: "long", timeStyle: "short" }).format(new Date(g.cuando)) }) : "";
    } else ocultarLlave();
  };
  addEventListener("gufa:llave", dibujar);
  addEventListener("storage", (e) => {
    if (e.key === "gufa-llave" || e.key === null) dibujar();
  });

  // --- La API: si no está (sin base, por ejemplo), no se puede crear ni recuperar con el link; el archivo sí anda.
  let turnstile: { sitekey: string; token: string | null } | null = null;
  const lista = configApi()
    .then((c) => {
      if (c.turnstile && !llaveGuardada()) cargarTurnstile(c.turnstile);
      return c;
    })
    .catch(() => {
      sinApi = true;
      // Sin llevar la vista hasta acá: la página recién carga.
      if (!llaveGuardada()) avisar(tx("noDisponible"), "guardar", false);
      dibujar();
      return null;
    });

  function cargarTurnstile(sitekey: string) {
    turnstile = { sitekey, token: null };
    const caja = $("[data-turnstile]");
    caja.hidden = false;
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = () =>
      window.turnstile?.render(caja, {
        sitekey,
        language: idioma,
        callback: (token) => (turnstile!.token = token),
        "expired-callback": () => (turnstile!.token = null),
      });
    document.head.append(s);
  }

  // --- Crear, o crear otra si la copia de la que había ya no está.
  const crear = (boton: HTMLButtonElement) =>
    conBoton(boton, "guardar", async () => {
      if (!(await lista)) return avisar(tx("noDisponible"));
      if (turnstile && !turnstile.token) return avisar(tx("crear.robot"));
      avisar(tx("crear.creando"));
      try {
        await crearLlave(turnstile?.token ?? undefined);
      } finally {
        // Un token de Turnstile sirve una sola vez.
        if (turnstile) {
          turnstile.token = null;
          window.turnstile?.reset();
        }
      }
      dibujar();
      avisar(tx("crear.lista"));
      await mostrarLlave();
      // El botón se fue: el foco pasa al título de la tarjeta («Tu llave»), que es lo que sigue.
      $("#guardar-titulo").focus({ preventScroll: true });
    });
  for (const boton of raiz.querySelectorAll<HTMLButtonElement>("[data-crear], [data-renovar]")) boton.addEventListener("click", () => void crear(boton));

  /** La llave de este navegador, salvo que su copia ya no esté: con otro link se puede recuperar igual, sin perder nada. */
  const llaveVigente = () => {
    const g = llaveGuardada();
    return g?.sinCopia ? null : g;
  };

  // --- Recuperar: pegando el link o abriéndolo (también desde el QR).
  const campo = $<HTMLInputElement>("#recuperar-link");
  const recuperarCon = (clave: string, boton: HTMLButtonElement | null, donde: Donde) =>
    conBoton(boton, donde, async () => {
      const g = llaveVigente();
      if (g && g.clave === clave) return avisar(tx("sincro.alDia"), donde);
      if (g) return avisar(tx("recuperar.otraLlave", { nombre: g.nombre }), donde);
      avisar(tx("recuperar.trayendo"), donde);
      try {
        const { nombre, sumadas } = await recuperar(clave);
        campo.value = "";
        $("[data-desde-link]").hidden = true;
        conLink = false;
        dibujar();
        avisar(plural(datos.hecho, sumadas, { nombre }), donde);
      } catch (e) {
        // Vuelven crear y pegar un link. Si lo que falló puede andar después (la red), el link se puede probar otra vez,
        // arriba; si no abre nada, queda solo el aviso, con el foco.
        conLink = false;
        dibujar();
        if (donde !== "arriba") throw e;
        const nada = e instanceof ErrorLlave && ["no-existe", "llave"].includes(e.codigo);
        $("[data-desde-link]").hidden = nada;
        boton!.textContent = tx("recuperar.deNuevo");
        avisar(textoError(e), donde);
        if (nada) regiones.arriba.focus();
      }
    });
  $<HTMLFormElement>("[data-recuperar]").addEventListener("submit", (e) => {
    e.preventDefault();
    const clave = claveDeTexto(campo.value);
    if (!clave) {
      avisar(tx("recuperar.invalido"), "recuperar");
      campo.focus();
      return;
    }
    void recuperarCon(clave, (e.submitter as HTMLButtonElement | null) ?? null, "recuperar");
  });

  // El link de una llave: la clave sale de la barra de direcciones enseguida (replaceState), para que no quede en el
  // historial ni a la vista, y se pregunta antes de sumarla, arriba de todo.
  let desdeLink: string | null = null;
  $<HTMLButtonElement>("[data-desde-link-si]").addEventListener("click", (e) => {
    if (desdeLink) void recuperarCon(desdeLink, e.currentTarget as HTMLButtonElement, "arriba");
  });

  // --- Tu llave: el link y el QR, solo si se pide.
  const botonMostrar = $<HTMLButtonElement>("[data-mostrar]");
  const aLaVista = $("[data-a-la-vista]");
  const campoLink = $<HTMLInputElement>("[data-link]");
  const qr = $("[data-qr]");
  function ocultarLlave() {
    aLaVista.hidden = true;
    campoLink.value = "";
    qr.replaceChildren();
    botonMostrar.textContent = tx("llave.mostrar");
    botonMostrar.setAttribute("aria-expanded", "false");
  }
  async function mostrarLlave() {
    const g = llaveGuardada();
    if (!g) return;
    const link = linkDe(location.origin, datos.prefijo, g.clave);
    campoLink.value = link;
    aLaVista.hidden = false;
    botonMostrar.textContent = tx("llave.ocultar");
    botonMostrar.setAttribute("aria-expanded", "true");
    const { renderSVG } = await import("uqr");
    qr.innerHTML = renderSVG(link, { ecc: "M", border: 2, pixelSize: 6 });
  }
  botonMostrar.addEventListener("click", () => (aLaVista.hidden ? void mostrarLlave() : ocultarLlave()));
  $<HTMLButtonElement>("[data-copiar]").addEventListener("click", async () => {
    const copiado = $("[data-copiado]");
    try {
      await navigator.clipboard.writeText(campoLink.value);
    } catch {
      campoLink.select();
      document.execCommand?.("copy");
    }
    copiado.textContent = tx("llave.copiado");
    setTimeout(() => (copiado.textContent = ""), 3000);
  });

  // --- Sincronizar.
  const botonSincro = $<HTMLButtonElement>("[data-sincronizar]");
  botonSincro.addEventListener("click", () =>
    conBoton(botonSincro, "guardar", async () => {
      const r = await sincronizar();
      dibujar();
      avisar(tx(r === "subido" ? "sincro.subido" : "sincro.alDia"));
    }),
  );

  // --- El archivo: se baja desde la llave (o sin ella) y se sube desde recuperar.
  $("[data-bajar]").addEventListener("click", () => bajarArchivo());
  const subir = $<HTMLInputElement>("[data-subir]");
  subir.addEventListener("change", () => {
    const archivo = subir.files?.[0];
    if (!archivo) return;
    void conBoton(null, "recuperar", async () => {
      const n = await subirArchivo(archivo);
      avisar(n === null ? tx("archivo.invalido") : n ? plural(datos.sumado, n) : tx("archivo.nada"), "recuperar");
    }).finally(() => (subir.value = ""));
  });

  // --- Salir y borrar, con confirmación. Salir sincroniza antes; si no puede y acá hay algo sin subir, vuelve a preguntar.
  const confirmar = (cual: "salir" | "borrar", accion: (igual: boolean) => Promise<void>, hecho: string) => {
    const caja = $(`[data-confirmar=${cual}]`);
    const pedir = $<HTMLButtonElement>(`[data-pedir=${cual}]`);
    const otra = $(`[data-confirmar=${cual === "salir" ? "borrar" : "salir"}]`);
    const pregunta = caja.querySelector<HTMLElement>("[data-pregunta]")!;
    const si = caja.querySelector<HTMLButtonElement>("[data-si]")!;
    const textoSi = si.textContent;
    let igual = false;
    pedir.addEventListener("click", () => {
      const g = llaveGuardada();
      if (!g) return;
      igual = !!g.sinCopia;
      otra.hidden = true;
      si.textContent = igual ? tx("salir.igual") : textoSi;
      pregunta.textContent = igual ? tx("salir.sinCopia") : tx(`${cual}.pregunta`, { nombre: g.nombre });
      caja.hidden = false;
      caja.querySelector<HTMLButtonElement>("[data-no]")!.focus();
    });
    const cancelar = () => {
      caja.hidden = true;
      pedir.focus();
    };
    caja.querySelector("[data-no]")!.addEventListener("click", cancelar);
    caja.addEventListener("keydown", (e) => e.key === "Escape" && !si.disabled && cancelar());
    si.addEventListener("click", () =>
      conBoton(si, "guardar", async () => {
        try {
          await accion(igual);
        } catch (e) {
          if (!(e instanceof SinSincronizar)) throw e;
          igual = true;
          dibujar();
          pregunta.textContent = llaveGuardada()?.sinCopia ? tx("salir.sinCopia") : tx(e.pudoVencer ? "salir.pudoVencer" : "salir.sinSincronizar", { error: textoError(e.causa) });
          si.textContent = tx("salir.igual");
          caja.querySelector<HTMLButtonElement>("[data-no]")!.focus();
          return;
        }
        caja.hidden = true;
        dibujar();
        avisar(hecho);
        $("#guardar-titulo").focus({ preventScroll: true });
      }),
    );
  };
  confirmar("salir", salir, tx("salir.hecho"));
  confirmar("borrar", () => borrarDelServidor(), tx("borrar.hecho"));

  // --- Lo que viene después del #: una llave, o una tarjeta (#alias, #guardar, #recuperar: desde el aviso para guardar,
  // la tarjeta del alias o las cápsulas).
  const segunHash = () => {
    // Al llegar con #alias, #guardar o #recuperar, el script en línea de mi-avance.astro lo sacó de la dirección (para que
    // el navegador no saltara antes de tiempo) y lo dejó en data-ir.
    const diferido = raiz.dataset.ir;
    delete raiz.dataset.ir;
    const hash = location.hash.slice(1) || diferido || "";
    if (!hash) return;
    const clave = claveDeTexto(`#${hash}`);
    if (clave) {
      history.replaceState(null, "", location.pathname + location.search);
      const g = llaveVigente();
      if (g?.clave === clave) return avisar(tx("sincro.alDia"), "arriba");
      if (g) return avisar(tx("recuperar.otraLlave", { nombre: g.nombre }), "arriba");
      desdeLink = clave;
      conLink = true;
      $("[data-desde-link-si]").textContent = tx("recuperar.si");
      dibujar();
      $("[data-desde-link]").hidden = false;
      $<HTMLButtonElement>("[data-desde-link-si]").focus();
      return;
    }
    const destino = document.getElementById(hash);
    if (!destino && RE_PEDAZO.test(hash)) {
      // Un link de llave cortado (el pedazo de clave no alcanza): se saca de la barra igual y se avisa.
      history.replaceState(null, "", location.pathname + location.search);
      avisar(tx("recuperar.cortado"), "arriba");
      return;
    }
    if (!destino || !["alias", "guardar", "recuperar"].includes(hash)) return;
    // El foco va al título de la tarjeta, no a un botón: un Enter de más no crea la llave. En recuperar, sin llave, al
    // campo del link. Se hace cuando la página ya no se mueve (asentada()): si se fuera a la tarjeta antes, lo que cambia
    // arriba o en la tarjeta en ese momento (la fuente que llega, el aviso de que la API no está) la correría a la vista.
    void asentada().then(() => {
      if (diferido) history.replaceState(history.state, "", `${location.pathname}${location.search}#${hash}`);
      destino.scrollIntoView({ block: "start" });
      const objetivo = hash === "recuperar" && !llaveGuardada() && !conLink ? campo : destino.querySelector<HTMLElement>("h2");
      objetivo?.focus({ preventScroll: true });
    });
  };

  /**
   * Cuando la página terminó de moverse: cargó (load), llegó la fuente (que cambia el ancho de las letras y, con eso, el
   * alto de todo), la API contestó si está o no (sin API, la tarjeta de la llave cambia) y se dibujó lo de arriba. A la
   * API y al dibujo se los espera hasta 1,5 s. Después, dos cuadros: lo último que cambió ya se dibujó y el
   * desplazamiento cae en un cuadro propio.
   */
  async function asentada() {
    if (document.readyState !== "complete") await new Promise((ok) => addEventListener("load", ok, { once: true }));
    // Recién después de load: antes, la fuente puede no haber empezado a cargar y fonts.ready ya estaría resuelto.
    await document.fonts?.ready;
    await Promise.race([Promise.all([lista, dibujada]), new Promise((ok) => setTimeout(ok, 1500))]);
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
  }

  $("[data-desde-link]").hidden = true;
  raiz.dataset.listo = "";
  dibujar();
  segunHash();
  addEventListener("hashchange", segunHash);

  // El mensaje de lo que se hizo antes de recargar.
  try {
    const guardado = sessionStorage.getItem(CLAVE_MENSAJE);
    sessionStorage.removeItem(CLAVE_MENSAJE);
    const m = guardado ? (JSON.parse(guardado) as { texto: string; donde: Donde }) : null;
    if (m && typeof m.texto === "string" && m.donde in regiones) {
      const mostrar = () => avisar(m.texto, m.donde);
      if (document.readyState === "complete") mostrar();
      else addEventListener("load", () => setTimeout(mostrar), { once: true });
    }
  } catch {
    // Sin sessionStorage no hay mensaje guardado.
  }
}
