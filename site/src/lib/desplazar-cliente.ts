// De qué lado queda algo por ver en lo que se desplaza de costado. La sombra es CSS (gufa.css) y sigue a la posición con
// animation-timeline; esto es el respaldo para los navegadores que todavía no la tienen y para quien pide menos
// movimiento, que deja al sitio sin animaciones: anota los lados en data-mas.
const CAJAS = ".gufa-tabla, .gufa-diagrama, .gufa-ampliado-area";

export function iniciarDesplazar() {
  const quieto = matchMedia("(prefers-reduced-motion: reduce)");
  if (quieto.matches || !CSS.supports("animation-timeline: scroll(self inline)")) marcar();
  else quieto.addEventListener("change", marcar, { once: true });
}

function marcar() {
  const medir = (el: Element) => {
    const falta = el.scrollWidth - el.clientWidth;
    const lados = [el.scrollLeft > 1 && "izq", el.scrollLeft < falta - 1 && "der"].filter(Boolean).join(" ");
    if (el.getAttribute("data-mas") !== lados) el.setAttribute("data-mas", lados);
  };
  // El tamaño de la caja y el de lo que tiene adentro: cambian al girar el celu, con la letra y al mostrarse un paso.
  const tamanos = new ResizeObserver((cambios) => new Set(cambios.map((c) => c.target.closest(CAJAS))).forEach((el) => el && medir(el)));
  const vistas = new WeakSet<Element>();
  const buscar = () =>
    document.querySelectorAll(CAJAS).forEach((el) => {
      if (vistas.has(el)) return;
      vistas.add(el);
      tamanos.observe(el);
      if (el.firstElementChild) tamanos.observe(el.firstElementChild);
    });
  document.addEventListener("scroll", (e) => e.target instanceof Element && e.target.matches(CAJAS) && medir(e.target), { capture: true, passive: true });
  new MutationObserver(buscar).observe(document.body, { childList: true, subtree: true });
  buscar();
}
