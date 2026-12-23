// Lo que se desplaza de costado: tablas, diagramas, código, fórmulas aparte y la vista ampliada de un diagrama.
//   · Si algo no entra, se alcanza con Tab (una sola vez) y tiene nombre; si entra, no suma una parada de teclado.
//   · De qué lado queda algo por ver. La sombra es CSS (gufa.css) y sigue a la posición con animation-timeline; acá está
//     el respaldo para los navegadores que todavía no la tienen y para quien pide menos movimiento, que deja al sitio sin
//     animaciones: anota los lados en data-mas.
import { REDONDEO, seDesplaza } from "./desplazar";

const CAJAS = ".gufa-tabla, .gufa-diagrama, .gufa-ampliado-area, .katex-display, pre";

export function iniciarDesplazar() {
  const quieto = matchMedia("(prefers-reduced-motion: reduce)");
  const haceFalta = () => quieto.matches || !CSS.supports("animation-timeline: scroll(self inline)");
  let conLados = haceFalta();
  const medir = (el: HTMLElement) => {
    const falta = el.scrollWidth - el.clientWidth;
    const desborda = seDesplaza(falta);
    // Lo que sobra de alto cuenta solo si se puede recorrer: en las fórmulas queda recortado.
    alcanzar(el, desborda || (seDesplaza(el.scrollHeight - el.clientHeight) && /auto|scroll/.test(getComputedStyle(el).overflowY)));
    // Si no llega a desplazarse, tampoco va la sombra que sigue a la posición (gufa.css).
    el.toggleAttribute("data-entra", !desborda);
    if (!conLados) return;
    const lados = [desborda && el.scrollLeft > REDONDEO && "izq", desborda && falta - el.scrollLeft > REDONDEO && "der"].filter(Boolean).join(" ");
    if (el.getAttribute("data-mas") !== lados) el.setAttribute("data-mas", lados);
  };
  // El tamaño de la caja y el de lo que tiene adentro: cambian al girar el celu, con la letra y al mostrarse un paso.
  const vistas = new Set<HTMLElement>();
  const tamanos = new ResizeObserver((cambios) => {
    new Set(cambios.map((c) => c.target.closest<HTMLElement>(CAJAS))).forEach((el) => el && medir(el));
    // Safari no avisa con loadingdone (abajo): si lo que se acaba de mostrar todavía espera su letra, se mide otra vez.
    if (document.fonts.status === "loading") document.fonts.ready.then(() => vistas.forEach(medir));
  });
  const buscar = () => {
    for (const el of vistas) if (!el.isConnected) vistas.delete(el);
    document.querySelectorAll<HTMLElement>(CAJAS).forEach((el) => {
      if (vistas.has(el)) return;
      vistas.add(el);
      tamanos.observe(el);
      if (el.firstElementChild) tamanos.observe(el.firstElementChild);
    });
  };
  document.addEventListener("scroll", (e) => conLados && e.target instanceof HTMLElement && e.target.matches(CAJAS) && medir(e.target), { capture: true, passive: true });
  new MutationObserver(buscar).observe(document.body, { childList: true, subtree: true });
  // Con la letra de las fórmulas ya cargada cambia el ancho de lo de adentro y no el de la caja: ResizeObserver no avisa.
  document.fonts.addEventListener("loadingdone", () => vistas.forEach(medir));
  quieto.addEventListener("change", () => {
    conLados = haceFalta();
    if (!conLados) vistas.forEach((el) => el.removeAttribute("data-mas"));
    vistas.forEach(medir);
  });
  buscar();
}

/** Una parada de teclado con nombre si se desplaza; ninguna si no. Un diagrama conserva su nombre: es una figura. */
function alcanzar(el: HTMLElement, desborda: boolean) {
  const estado = desborda ? "si" : "no";
  if (el.dataset.desborda === estado) return;
  el.dataset.desborda = estado;
  if (desborda) el.setAttribute("tabindex", "0");
  else el.removeAttribute("tabindex");
  if (el.matches(".gufa-diagrama, .gufa-ampliado-area, [role=img]")) return;
  // El nombre: el que trae una tabla del build o, en el código y las fórmulas, el que dice la página en su idioma.
  const { nombreCodigo = "", nombreFormula = "" } = document.body.dataset;
  el.dataset.nombre ??= el.getAttribute("aria-label") ?? (el.matches("pre") ? nombreCodigo : nombreFormula);
  if (desborda) {
    el.setAttribute("role", el.matches(".gufa-tabla") ? "region" : "group");
    el.setAttribute("aria-label", el.dataset.nombre);
  } else {
    el.removeAttribute("role");
    el.removeAttribute("aria-label");
  }
}
