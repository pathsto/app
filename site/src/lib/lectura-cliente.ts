// Ayudas de lectura de la clase: el índice lateral de escritorio («En esta clase») marca la sección que se está
// leyendo, y al imprimir se abren los <details> (un details cerrado no se imprime) y después vuelven como estaban.
import { iniciarVoz } from "./voz";
import { tPagina } from "./textos";

export function iniciarLectura(raiz: HTMLElement) {
  const t = tPagina();

  // --- El índice lateral (solo escritorio ancho): marca la sección visible.
  const indice = raiz.querySelector<HTMLElement>(".gufa-indice-clase");
  if (indice && "IntersectionObserver" in window) {
    const enlaces = new Map([...indice.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')].map((a) => [a.getAttribute("href")!.slice(1), a]));
    const marcar = (id: string) => {
      for (const [sec, a] of enlaces) {
        if (sec === id) a.setAttribute("aria-current", "true");
        else a.removeAttribute("aria-current");
      }
    };
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) marcar(e.target.id);
      },
      { rootMargin: "-10% 0px -75% 0px" },
    );
    for (const id of enlaces.keys()) {
      const sec = document.getElementById(id);
      if (sec) observer.observe(sec);
    }
  }

  // --- Al imprimir, los <details> de la clase se abren (la pista, la alternativa de un video); después vuelven.
  let cerrados: HTMLDetailsElement[] = [];
  addEventListener("beforeprint", () => {
    cerrados = [...raiz.querySelectorAll<HTMLDetailsElement>("details:not([open])")];
    cerrados.forEach((d) => (d.open = true));
  });
  addEventListener("afterprint", () => cerrados.forEach((d) => (d.open = false)));

  iniciarVoz(raiz, t);
}
