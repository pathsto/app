// La barra de contenidos en el navegador (src/components/Contenidos.astro):
//   · Marca las clases hechas con el progreso guardado en este navegador.
//   · En la clase actual, copia el estado de cada paso (hecho, bloqueado, el que se ve) de la clase misma, que lo dibuja
//     src/lib/clase.ts; los enlaces #paso-<id> los atiende la clase, como los de «Elegir otro paso».
//   · En compu ancha (80rem o más) se esconde y vuelve, y lo recuerda (gufa:contenidos; un script en la cabeza lo aplica
//     antes de pintar). Más angosto es un panel: lo abre el botón «Contenidos» (un enlace a la barra, desde el HTML), lo
//     cierran Escape, tocar el fondo (que no toca lo de atrás) o elegir un enlace.
//   · No le pide nada a la API: el avance está en este navegador. Si llega avance de otro dispositivo (la llave de «Llevar
//     mi avance» sincroniza sola, sesion-cliente.ts), vuelve a marcar.
import { claseSuya } from "./clase-suya";
import { claveLocal } from "./local";

const CLAVE = "gufa:contenidos";

export function iniciarContenidos(nav: HTMLElement) {
  const caja = nav.closest<HTMLElement>(".con-contenidos");
  const abrir = document.querySelector<HTMLAnchorElement>(".gufa-contenidos-abrir");
  const cerrar = nav.querySelector<HTMLButtonElement>(".gufa-contenidos-cerrar");
  if (!caja || !abrir || !cerrar) return;
  const raiz = document.documentElement;
  const compu = matchMedia("(min-width: 80rem)");
  caja.dataset.listo = "";
  // Con JS, el enlace a la barra es un botón que la abre.
  abrir.setAttribute("role", "button");

  // --- Esconder en compu, panel en celu.
  const guardar = (oculta: boolean) => {
    try {
      if (oculta) localStorage.setItem(CLAVE, "oculta");
      else localStorage.removeItem(CLAVE);
    } catch {
      // Sin localStorage no se recuerda.
    }
  };
  const abierta = () => "abierta" in caja.dataset;
  const expandido = () => abrir.setAttribute("aria-expanded", String(compu.matches ? raiz.dataset.contenidos !== "oculta" : abierta()));
  // Mientras el panel está abierto, lo de atrás no se puede usar (ni con el teclado ni con el lector de pantalla).
  const atras = () => [...document.querySelectorAll<HTMLElement>("body > :not(.con-contenidos, script), .con-contenidos > main")];
  function abrirPanel() {
    caja!.dataset.abierta = "";
    for (const el of atras()) el.inert = true;
    expandido();
    cerrar!.focus();
  }
  function cerrarPanel(foco: boolean) {
    if (!abierta()) return;
    delete caja!.dataset.abierta;
    for (const el of atras()) el.inert = false;
    expandido();
    if (foco) abrir!.focus();
  }
  const actuar = () => {
    if (!compu.matches) return abrirPanel();
    delete raiz.dataset.contenidos;
    guardar(false);
    expandido();
    // El foco, a lo que se está viendo: el paso, la clase o el desafío.
    (nav.querySelector<HTMLElement>('a[aria-current="step"]') ?? nav.querySelector<HTMLElement>('a[aria-current="page"]') ?? nav.querySelector("a"))?.focus();
  };
  abrir.addEventListener("click", (e) => {
    e.preventDefault();
    actuar();
  });
  abrir.addEventListener("keydown", (e) => {
    if (e.key !== " ") return;
    e.preventDefault();
    actuar();
  });
  cerrar.addEventListener("click", () => {
    if (!compu.matches) return cerrarPanel(true);
    raiz.dataset.contenidos = "oculta";
    guardar(true);
    expandido();
    abrir.focus();
  });
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && abierta()) cerrarPanel(true);
  });
  // El fondo es la propia caja (su ::before tapa la página): tocarlo solo cierra. Se espera al click, no al primer
  // contacto, así el fondo sigue ahí cuando llega el click y no lo recibe lo de atrás.
  caja.addEventListener("click", (e) => {
    if (!abierta() || e.target !== caja) return;
    e.preventDefault();
    cerrarPanel(true);
  });
  nav.addEventListener("click", (e) => {
    if ((e.target as HTMLElement).closest("a")) cerrarPanel(false);
  });
  compu.addEventListener("change", () => {
    cerrarPanel(false);
    expandido();
  });
  expandido();

  // --- Las clases hechas: todos sus pasos completos, en este navegador.
  const ambito = nav.dataset.ambito!;
  const clases = [...nav.querySelectorAll<HTMLElement>("li[data-clase]")];
  const hechos = new Map<string, number>();
  // «, hecha» para el lector de pantalla, al final del enlace.
  const estado = (li: HTMLElement, texto: string) => {
    const a = li.querySelector(":scope > a")!;
    let el = a.querySelector(".sr-only");
    if (!el && texto) {
      el = document.createElement("span");
      el.className = "sr-only";
      a.append(el);
    }
    if (el) el.textContent = texto ? `, ${texto}` : "";
  };
  const marcar = () => {
    for (const li of clases) {
      const { pasos } = claseSuya(ambito, { id: li.dataset.clase!, pasos: Number(li.dataset.pasos) }, nav.dataset.antes);
      const hecha = pasos > 0 && (hechos.get(li.dataset.clase!) ?? 0) >= pasos;
      li.classList.toggle("hecha", hecha);
      estado(li, hecha ? nav.dataset.hecha! : "");
    }
  };
  const leerHechos = () => {
    for (const li of clases) {
      try {
        const e = JSON.parse(localStorage.getItem(claveLocal(ambito, li.dataset.clase!, nav.dataset.antes)) ?? "null");
        if (Array.isArray(e?.completos)) hechos.set(li.dataset.clase!, e.completos.length);
      } catch {
        // Lo que no tenga forma no cuenta.
      }
    }
    marcar();
  };
  leerHechos();
  addEventListener("gufa:avance", leerHechos);

  const clase = document.getElementById("clase");

  // --- Los pasos de la clase actual, como los dibuja la clase.
  const pasos = [...nav.querySelectorAll<HTMLElement>(".gufa-contenidos-pasos > li")];
  if (!clase || !pasos.length) return;
  const actual = nav.querySelector<HTMLElement>("li[data-clase].actual");
  let pendiente = false;
  const copiar = () => {
    pendiente = false;
    const deAUno = clase.dataset.vista === "paso";
    for (const li of pasos) {
      const pantalla = document.getElementById(li.querySelector("a")!.hash.slice(1));
      if (!pantalla) continue;
      const completo = pantalla.classList.contains("completo");
      li.classList.toggle("completo", completo);
      li.classList.toggle("bloqueado", pantalla.classList.contains("bloqueado"));
      const bloqueado = pantalla.classList.contains("bloqueado");
      estado(li, completo ? nav.dataset.hecho! : bloqueado ? nav.dataset.bloqueado! : "");
      const a = li.querySelector("a")!;
      if (deAUno && !pantalla.hidden) a.setAttribute("aria-current", "step");
      else a.removeAttribute("aria-current");
    }
    // La clase actual queda hecha apenas se completa su último paso.
    const todos = [...clase.querySelectorAll(".gufa-paso")];
    if (actual && todos.length && todos.every((p) => p.classList.contains("completo"))) {
      hechos.set(actual.dataset.clase!, Math.max(hechos.get(actual.dataset.clase!) ?? 0, todos.length));
      marcar();
    }
  };
  const observador = new MutationObserver(() => {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(copiar);
  });
  observador.observe(clase, { attributes: true, attributeFilter: ["data-vista"] });
  for (const p of clase.querySelectorAll(".gufa-pantalla")) observador.observe(p, { attributes: true, attributeFilter: ["class", "hidden"] });
  copiar();
}
