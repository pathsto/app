// «Ver diagrama completo» (lib/lectura.ts, conAmpliar): abre el diagrama a tamaño natural en un diálogo nativo, que cierra
// con Escape y con su botón y devuelve el foco al enlace. Se escucha en el documento porque la solución de un paso llega
// después de cargar la página. Mientras está abierto, lo de atrás queda inerte: el texto alternativo se lee una sola vez.
export function iniciarAmpliar() {
  document.addEventListener("click", (e) => {
    const enlace = (e.target as Element).closest<HTMLAnchorElement>(".gufa-ampliar > a:not(.gufa-ampliar-cerrar)");
    if (!enlace || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const caja = enlace.parentElement!;
    const antes = caja.previousElementSibling;
    const original = antes?.matches("img") ? antes : antes?.querySelector(":scope > img, :scope > svg");
    if (!original) return;
    e.preventDefault();
    abrir(enlace, original, Number(caja.dataset.desde));
  });
}

function abrir(enlace: HTMLAnchorElement, original: Element, legible: number) {
  const { nombre = "", cerrar = "" } = enlace.dataset;
  const dialogo = document.createElement("dialog");
  dialogo.className = "gufa-ampliado";
  dialogo.lang = enlace.closest<HTMLElement>("[lang]")!.lang;
  dialogo.setAttribute("aria-label", nombre);
  dialogo.innerHTML = '<div class="gufa-ampliado-cabeza"><h2></h2><button type="button"></button></div><div class="gufa-ampliado-area" role="region" tabindex="0"></div>';
  dialogo.querySelector("h2")!.textContent = nombre;
  const area = dialogo.querySelector<HTMLElement>(".gufa-ampliado-area")!;
  area.setAttribute("aria-label", nombre);
  const copia = original.cloneNode(true) as HTMLElement | SVGElement;
  const idioma = original.closest<HTMLElement>("[lang]")!.lang;
  if (idioma !== dialogo.lang) copia.setAttribute("lang", idioma);
  // A tamaño natural o, si así su letra quedara chica, al ancho con que se lee.
  if (copia instanceof HTMLImageElement) copia.style.width = `${Math.max(Number(copia.getAttribute("width")), legible)}px`;
  area.append(copia);
  const boton = dialogo.querySelector("button")!;
  boton.textContent = cerrar;
  boton.addEventListener("click", () => dialogo.close());
  dialogo.addEventListener("close", () => {
    dialogo.remove();
    enlace.focus({ preventScroll: true });
  });
  document.body.append(dialogo);
  dialogo.showModal();
}
