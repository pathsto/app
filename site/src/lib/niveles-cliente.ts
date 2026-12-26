// «Mostrar para profundizar» en el navegador (components/FiltroProfundizar.astro y el aviso de una clase oculta). Cambia lo que
// se ve en el momento; las páginas que cuentan avance se vuelven a dibujar con el evento CAMBIO.
import { CAMBIO, PREFIJO_PROFUNDIZAR, ocultas } from "./niveles";

const raiz = document.documentElement;
const casillas = () => document.querySelectorAll<HTMLInputElement>("[data-mostrar-profundizar]");

function dibujar(mostrar: boolean) {
  if (mostrar) delete raiz.dataset.profundizar;
  else raiz.dataset.profundizar = "no";
  for (const c of casillas()) c.checked = mostrar;
  dispatchEvent(new Event(CAMBIO));
}

function elegir(camino: string, mostrar: boolean) {
  try {
    if (mostrar) localStorage.removeItem(PREFIJO_PROFUNDIZAR + camino);
    else localStorage.setItem(PREFIJO_PROFUNDIZAR + camino, "no");
  } catch {
    // Sin localStorage vale para esta página y no se recuerda.
  }
  dibujar(mostrar);
}

export function iniciarFiltro(caja: HTMLElement) {
  const camino = caja.dataset.camino!;
  const casilla = caja.querySelector<HTMLInputElement>("[data-mostrar-profundizar]")!;
  const aviso = caja.querySelector<HTMLElement>("[role=status]")!;
  casilla.checked = raiz.dataset.profundizar !== "no";
  casilla.addEventListener("change", () => {
    elegir(camino, casilla.checked);
    aviso.textContent = casilla.checked ? caja.dataset.seVen! : caja.dataset.noSeVen!;
  });
  // En otra pestaña.
  addEventListener("storage", (e) => {
    if (e.key === PREFIJO_PROFUNDIZAR + camino || e.key === null) dibujar(!ocultas(camino));
  });
}

/** El botón que las vuelve a mostrar, donde hay algo oculto. Al apretarlo desaparece: el foco va a donde se diga. */
export function iniciarMostrar(boton: HTMLButtonElement) {
  boton.addEventListener("click", () => {
    elegir(boton.dataset.mostrar!, true);
    const destino = document.querySelector<HTMLElement>(boton.dataset.foco!);
    if (destino && !destino.matches("a, button, input")) destino.tabIndex = -1;
    destino?.focus({ preventScroll: true });
  });
}
