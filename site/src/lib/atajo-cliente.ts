// El recorrido de un atajo en el navegador (components/RecorridoAtajo.astro): marca la parte y la sección que se están
// leyendo, las nombra en el hilo de las pantallas angostas y recuerda la sección, para que el plan ofrezca seguir desde
// ahí (lib/lugar.ts). No abre la solución ni cambia lo leído.
import { guardarLugar, type Seccion } from "./lugar";

/** noGuardar: en qué partes no se recuerda la sección. Devuelve cómo volver a mirar dónde se está, para cuando cambia lo que hay en la página. */
export function iniciarRecorrido(raiz: HTMLElement, curso: string, noGuardar: (id: string) => boolean): (() => void) | undefined {
  const nav = raiz.querySelector<HTMLElement>("[data-recorrido]");
  const panel = nav?.querySelector<HTMLElement>(".recorrido-panel");
  const mazo = raiz.querySelector<HTMLElement>("[data-mazo], [data-continua]");
  if (!nav || !panel || !mazo) return;
  const aca = nav.querySelector<HTMLElement>("[data-aca]")!;
  const ancho = matchMedia("(min-width: 80rem)");

  // Las paradas de la página, en orden: cada sección con su enlace; un repaso intercalado, una parte con su propia página y el final, sin ninguno.
  interface Parada {
    el: HTMLElement;
    enlace?: HTMLAnchorElement;
  }
  const enlaces = new Map<HTMLElement, HTMLAnchorElement>();
  for (const a of nav.querySelectorAll<HTMLAnchorElement>("[data-seccion]")) {
    const el = document.getElementById(a.hash.slice(1));
    if (el) enlaces.set(el, a);
  }
  const paradas = (): Parada[] =>
    [...mazo.querySelectorAll<HTMLElement>("[id], .cap-repaso")]
      .filter((el) => enlaces.has(el) || el.matches(".cap-repaso, .cap-aparte, #cap-fin"))
      .map((el) => ({ el, enlace: enlaces.get(el) }));

  let actual: HTMLElement | null | undefined;
  let verificacion: ReturnType<typeof setTimeout> | undefined;
  // Un resize pone el desplazamiento en flujo (el navegador lo reacomoda en pasos): una medición a mitad de ese
  // reacomodamiento puede quedar una sección atrás y, si se guarda, pisa el lugar bueno con uno malo. Mientras el
  // viewport está en flujo no se guarda nada: el re-medir de cuando se asienta guarda lo que corresponde.
  let enFlujo = false;
  let alarmaFlujo: ReturnType<typeof setTimeout> | undefined;
  addEventListener("resize", () => {
    enFlujo = true;
    clearTimeout(alarmaFlujo);
    alarmaFlujo = setTimeout(() => (enFlujo = false), 150);
  });
  function medir(forzar = false) {
    const alto = ancho.matches ? 0 : nav!.offsetHeight;
    const lista = paradas().filter(({ el }) => el.getClientRects().length > 0);
    let parada: Parada | undefined;
    for (const p of lista) if (p.el.getBoundingClientRect().top <= alto + 96) parada = p;
    // Al fondo de la página, lo último puede no llegar arriba: vale el destino elegido (la dirección trae su #sección)
    // si su comienzo se ve y no quedó atrás de lo que se está leyendo.
    if (scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 2) {
      const elegida = lista.findIndex(({ el }) => el.id && el.id === location.hash.slice(1));
      const vale = elegida >= 0 && elegida >= (parada ? lista.indexOf(parada) : 0) && lista[elegida].el.getBoundingClientRect().top < innerHeight;
      if (vale) parada = lista[elegida];
    }
    // Cuando la caminata de arriba quedó atrás de lo que se ve — el último tramo, cerca del fondo, puede no llegar a
    // verse entero: un resize deja el desplazamiento a menos de una pantalla del fondo, y el margen de 96 px se queda
    // corto al bajar de a pasos— vale lo último que empezó a verse: si es el final (#cap-fin), que no tiene sección,
    // la lectura quedó en la última sección empezada. No aplica sobre la sección de la dirección (quien saltó a una
    // sección está leyendo esa, aunque el final de una página corta esté a la vista) ni sobre una sección visible a
    // mitad de recorrido.
    const enLaDireccion = parada?.el.id !== undefined && parada!.el.id === location.hash.slice(1);
    if (!enLaDireccion) {
      const alFondo = scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
      const r = parada?.el.getBoundingClientRect();
      const visible = !!r && r.bottom > 0 && r.top < innerHeight;
      if (!visible || alFondo) {
        const ultimoEmpezado = lista.filter(({ el }) => el.getBoundingClientRect().top < innerHeight).at(-1);
        if (ultimoEmpezado && !ultimoEmpezado.enlace) {
          const anterior = lista.slice(0, lista.indexOf(ultimoEmpezado)).reverse().find((p) => p.enlace);
          if (anterior && (!parada || lista.indexOf(parada) < lista.indexOf(anterior))) parada = anterior;
        }
      }
    }
    if (actual === (parada?.el ?? null) && !forzar) return;
    actual = parada?.el ?? null;
    marcar(parada, forzar);
  }

  function marcar(parada?: Parada, forzar = false) {
    const enlace = parada?.enlace;
    const parte = enlace?.closest<HTMLElement>("[data-parte]") ?? null;
    for (const a of nav!.querySelectorAll("[data-seccion][aria-current]")) if (a !== enlace) a.removeAttribute("aria-current");
    for (const li of nav!.querySelectorAll<HTMLElement>("[data-parte]")) li.toggleAttribute("data-actual", li === parte);
    enlace?.setAttribute("aria-current", "step");
    if (!enlace || !parte) {
      // El título de lo que se ve (un repaso, un cierre, el final) o, arriba de todo, la unidad.
      aca.textContent = parada?.el.querySelector("h2")?.textContent?.trim() || aca.dataset.comienzo!;
      return;
    }
    // Primero la sección: si no entra, se corta el nombre de la parte.
    aca.textContent = `${enlace.textContent} · ${parte.querySelector(".recorrido-parte")!.lastElementChild!.firstChild!.textContent}`;
    // Releer una parte ya leída, o solo abrir una optativa, no borra por dónde iba en la que falta.
    if (!enFlujo && !noGuardar(parte.dataset.parte!)) {
      guardarLugar(curso, { id: parte.dataset.parte!, seccion: enlace.dataset.seccion as Seccion });
      // Un resize (o una imagen que termina de cargar) puede correr esta medición con el desplazamiento a mitad de
      // reacomodarse y guardar la sección equivocada: se vuelve a medir, forzado, cuando se asienta, y se corrige.
      // El re-medir no programa otra verificación: la cadena termina acá.
      if (!forzar) {
        clearTimeout(verificacion);
        verificacion = setTimeout(() => medir(true), 250);
      }
    }
    // En el riel, que la actual quede a la vista sin mover la página.
    if (!ancho.matches) return;
    const caja = nav!.getBoundingClientRect();
    const fila = enlace.getBoundingClientRect();
    if (fila.top < caja.top || fila.bottom > caja.bottom) nav!.scrollTop += fila.top - caja.top - caja.height / 3;
  }

  let pedido = 0;
  const pedir = () => {
    pedido ||= requestAnimationFrame(() => {
      pedido = 0;
      medir();
    });
  };
  addEventListener("scroll", pedir, { passive: true });
  addEventListener("resize", pedir);
  addEventListener("hashchange", pedir);
  medir();
  // El salto al ancla de la dirección no siempre dispara un evento de desplazamiento (según la carga): se vuelve a
  // medir, forzado, cuando la página se asienta, para que el hilo marque la sección de la dirección.
  setTimeout(() => medir(true), 400);
  setTimeout(() => medir(true), 1500);

  // Al elegir un destino, el panel se cierra. Si la ventana se ensancha con él abierto, vuelve a ser parte del riel.
  const cerrar = () => {
    if (panel.matches(":popover-open")) panel.hidePopover();
  };
  if ("popover" in HTMLElement.prototype) {
    panel.addEventListener("click", (e) => (e.target as HTMLElement).closest("a") && cerrar());
    ancho.addEventListener("change", cerrar);
  }
  return pedir;
}

