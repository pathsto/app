// La página «Llevar tu avance» (/avance/), en el navegador. La lógica de la llave está en sesion-cliente.ts; acá, lo que
// se ve: qué tarjetas mostrar con llave o sin ella, el link de una llave abierto en esta página, mostrar la llave (link y
// QR) solo si se pide, confirmar antes de salir o borrar, y los mensajes.
// Turnstile (la comprobación de que no es un robot) se carga solo si la API lo pide al crear una llave.
import { ErrorLlave, bajarArchivo, borrarDelServidor, configApi, crearLlave, llaveGuardada, recuperar, salir, sincronizar, subirArchivo } from "./sesion-cliente";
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

const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function iniciarLlevar(raiz: HTMLElement) {
  const datos = JSON.parse(raiz.querySelector("[data-llevar-datos]")!.textContent ?? "{}") as Datos;
  const tx = (k: string, vars: Record<string, string | number> = {}) => Object.entries(vars).reduce((s, [v, x]) => s.replaceAll(`{${v}}`, String(x)), datos.textos[k] ?? k);
  const plural = (p: { one: string; other: string }, n: number, vars: Record<string, string | number> = {}) =>
    Object.entries({ ...vars, n }).reduce((s, [v, x]) => s.replaceAll(`{${v}}`, String(x)), n === 1 ? p.one : p.other);
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => raiz.querySelector<T>(sel)!;
  const estado = $("[data-estado]");
  const idioma = document.documentElement.lang || "es";

  const avisar = (texto: string) => {
    estado.textContent = texto;
    estado.hidden = !texto;
    if (texto) estado.scrollIntoView({ block: "nearest" });
  };
  const textoError = (e: unknown) => (e instanceof ErrorLlave ? tx(`errores.${e.codigo}`) : tx("errores.servidor"));
  /** Corre una acción con el botón deshabilitado y el mensaje de error si falla. */
  const conBoton = async (boton: HTMLButtonElement | null, accion: () => Promise<void>) => {
    if (boton) boton.disabled = true;
    try {
      await accion();
    } catch (e) {
      avisar(textoError(e));
    } finally {
      if (boton) boton.disabled = false;
    }
  };

  // --- Qué se ve: con llave o sin ella.
  const dibujar = () => {
    const g = llaveGuardada();
    for (const el of raiz.querySelectorAll<HTMLElement>("[data-sin-llave]")) el.hidden = !!g || sinApi;
    for (const el of raiz.querySelectorAll<HTMLElement>("[data-con-llave]")) el.hidden = !g;
    if (g) {
      $("[data-llave-nombre]").innerHTML = tx("llave.nombre", { nombre: escapar(g.nombre) });
      $("[data-ultima]").textContent = g.cuando ? tx("sincro.ultima", { cuando: new Intl.DateTimeFormat(idioma, { dateStyle: "long", timeStyle: "short" }).format(new Date(g.cuando)) }) : "";
    } else ocultarLlave();
  };
  addEventListener("gufa:llave", dibujar);
  addEventListener("storage", (e) => {
    if (e.key === "gufa-llave" || e.key === null) dibujar();
  });

  // --- La API: si no está (sin base, por ejemplo), no se puede crear ni recuperar; el archivo sí anda.
  let sinApi = false;
  let turnstile: { sitekey: string; token: string | null } | null = null;
  const lista = configApi()
    .then((c) => {
      if (c.turnstile && !llaveGuardada()) cargarTurnstile(c.turnstile);
      return c;
    })
    .catch(() => {
      sinApi = true;
      if (!llaveGuardada()) avisar(tx("noDisponible"));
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

  // --- Crear.
  const botonCrear = $<HTMLButtonElement>("[data-crear]");
  botonCrear.addEventListener("click", () =>
    conBoton(botonCrear, async () => {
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
      mostrarLlave();
      $("#llave").scrollIntoView({ block: "start" });
    }),
  );

  // --- Recuperar: pegando el link o abriéndolo (también desde el QR).
  const campo = $<HTMLInputElement>("#recuperar-link");
  const recuperarCon = (clave: string, boton: HTMLButtonElement | null) =>
    conBoton(boton, async () => {
      const g = llaveGuardada();
      if (g && g.clave === clave) return avisar(tx("sincro.alDia"));
      if (g) return avisar(tx("recuperar.otraLlave", { nombre: g.nombre }));
      avisar(tx("recuperar.trayendo"));
      const { nombre, sumadas } = await recuperar(clave);
      campo.value = "";
      $("[data-desde-link]").hidden = true;
      dibujar();
      avisar(plural(datos.hecho, sumadas, { nombre }));
    });
  $<HTMLFormElement>("[data-recuperar]").addEventListener("submit", (e) => {
    e.preventDefault();
    const clave = claveDeTexto(campo.value);
    if (!clave) {
      avisar(tx("recuperar.invalido"));
      campo.focus();
      return;
    }
    void recuperarCon(clave, (e.submitter as HTMLButtonElement | null) ?? null);
  });

  // El link de una llave: la clave sale de la barra de direcciones enseguida (replaceState), para que no quede en el
  // historial ni a la vista, y se pregunta antes de sumarla.
  let desdeLink: string | null = null;
  $<HTMLButtonElement>("[data-desde-link-si]").addEventListener("click", (e) => {
    if (desdeLink) void recuperarCon(desdeLink, e.currentTarget as HTMLButtonElement);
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
    conBoton(botonSincro, async () => {
      const r = await sincronizar();
      dibujar();
      avisar(tx(r === "subido" ? "sincro.subido" : "sincro.alDia"));
    }),
  );

  // --- El archivo.
  $("[data-bajar]").addEventListener("click", () => bajarArchivo());
  const subir = $<HTMLInputElement>("[data-subir]");
  subir.addEventListener("change", () => {
    const archivo = subir.files?.[0];
    if (!archivo) return;
    void conBoton(null, async () => {
      const n = await subirArchivo(archivo);
      avisar(n === null ? tx("archivo.invalido") : n ? plural(datos.sumado, n) : tx("archivo.nada"));
    }).finally(() => (subir.value = ""));
  });

  // --- Salir y borrar, con confirmación.
  const confirmar = (cual: "salir" | "borrar", accion: () => Promise<void> | void, hecho: string) => {
    const caja = $(`[data-confirmar=${cual}]`);
    const pedir = $<HTMLButtonElement>(`[data-pedir=${cual}]`);
    const abrir = () => {
      const g = llaveGuardada();
      if (!g) return;
      caja.querySelector<HTMLElement>("[data-pregunta]")!.textContent = tx(`${cual}.pregunta`, { nombre: g.nombre });
      caja.hidden = false;
      caja.querySelector<HTMLButtonElement>("[data-no]")!.focus();
    };
    pedir.addEventListener("click", abrir);
    caja.querySelector("[data-no]")!.addEventListener("click", () => {
      caja.hidden = true;
      pedir.focus();
    });
    const si = caja.querySelector<HTMLButtonElement>("[data-si]")!;
    si.addEventListener("click", () =>
      conBoton(si, async () => {
        await accion();
        caja.hidden = true;
        dibujar();
        avisar(hecho);
      }),
    );
    return abrir;
  };
  const abrirSalir = confirmar("salir", salir, tx("salir.hecho"));
  const abrirBorrar = confirmar("borrar", borrarDelServidor, tx("borrar.hecho"));

  // --- Lo que viene después del #: una llave, o a qué parte ir (desde el menú de arriba).
  const segunHash = () => {
    const hash = location.hash.slice(1);
    if (!hash) return;
    const clave = claveDeTexto(`#${hash}`);
    if (clave) {
      history.replaceState(null, "", location.pathname + location.search);
      const g = llaveGuardada();
      if (g?.clave === clave) return avisar(tx("sincro.alDia"));
      if (g) return avisar(tx("recuperar.otraLlave", { nombre: g.nombre }));
      desdeLink = clave;
      $("[data-desde-link]").hidden = false;
      $<HTMLButtonElement>("[data-desde-link-si]").focus();
      return;
    }
    const destino = document.getElementById(hash);
    if (!destino || !raiz.contains(destino) || destino.hidden) return;
    destino.scrollIntoView({ block: "start" });
    if (hash === "recuperar") campo.focus();
    else if (hash === "salir") abrirSalir();
    else if (hash === "borrar") abrirBorrar();
    else destino.querySelector<HTMLElement>("button, input")?.focus();
  };

  dibujar();
  avisar("");
  segunHash();
  addEventListener("hashchange", segunHash);
}
