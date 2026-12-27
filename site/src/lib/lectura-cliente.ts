// Ayudas para leer mucho texto en la clase: tamaño de letra que se recuerda, avance de la lectura abierta,
// índice plegado en celu y lectura en voz alta.
import { iniciarVoz } from "./voz";
import { tPagina } from "./textos";
import { quedanDeLectura } from "./recorrido";

const LETRAS = [0.9, 1, 1.1, 1.2, 1.35, 1.5];
const CLAVE_LETRA = "gufa:letra";

export function iniciarLectura(raiz: HTMLElement) {
  const t = tPagina();
  // --- Tamaño de letra: en rem, así suma al zoom del navegador en lugar de pisarlo.
  let k = LETRAS.indexOf(Number(localStorage.getItem(CLAVE_LETRA)));
  if (k === -1) k = 1;
  const aplicarLetra = () => {
    raiz.style.setProperty("--gufa-letra", String(LETRAS[k]));
    const pct = new Intl.NumberFormat(t.idioma, { style: "percent" }).format(LETRAS[k]);
    raiz.querySelectorAll<HTMLButtonElement>(".gufa-letra").forEach((b) => {
      b.disabled = b.dataset.letra === "-1" ? k === 0 : k === LETRAS.length - 1;
    });
    raiz.querySelectorAll<HTMLElement>(".gufa-letra-valor").forEach((s) => (s.textContent = pct));
  };
  raiz.querySelectorAll<HTMLButtonElement>(".gufa-letra").forEach((b) =>
    b.addEventListener("click", () => {
      k = Math.min(LETRAS.length - 1, Math.max(0, k + Number(b.dataset.letra)));
      localStorage.setItem(CLAVE_LETRA, String(LETRAS[k]));
      aplicarLetra();
    }),
  );
  aplicarLetra();

  // --- Índice: abierto en compu, plegado en celu.
  if (matchMedia("(max-width: 50rem)").matches) raiz.querySelectorAll<HTMLDetailsElement>(".gufa-indice").forEach((d) => (d.open = false));

  // --- Avance de la lectura abierta: cuánto del texto ya pasó por la pantalla y cuánto falta.
  const lecturas = [...raiz.querySelectorAll<HTMLElement>(".gufa-lectura")];
  let pendiente = false;
  const medir = () => {
    pendiente = false;
    for (const l of lecturas) {
      if (!l.offsetParent) continue; // paso cerrado
      const md = l.querySelector<HTMLElement>(".gufa-md")!.getBoundingClientRect();
      const visto = Math.min(1, Math.max(0, (innerHeight - md.top) / md.height));
      const min = Number(l.dataset.min ?? 0);
      l.querySelector<HTMLElement>(".gufa-lectura-avance span")!.style.transform = `scaleX(${visto})`;
      const resta = Math.round(min * (1 - visto));
      l.querySelector<HTMLElement>(".gufa-lectura-resta")!.textContent = visto >= 0.98 ? t("lectura.llegaste") : resta >= 1 && visto > 0.05 ? ` · ${quedanDeLectura(resta, t)}` : "";
    }
  };
  const pedir = () => {
    if (!pendiente) requestAnimationFrame(medir);
    pendiente = true;
  };
  addEventListener("scroll", pedir, { passive: true });
  addEventListener("resize", pedir);
  new MutationObserver(pedir).observe(raiz, { attributes: true, subtree: true, attributeFilter: ["hidden"] });
  pedir();

  // --- Al imprimir, objetivos y bibliografía abiertos (un <details> cerrado no se imprime); después vuelven como estaban.
  let cerrados: HTMLDetailsElement[] = [];
  addEventListener("beforeprint", () => {
    cerrados = [...raiz.querySelectorAll<HTMLDetailsElement>("details.gufa-objetivos:not([open]), details.gufa-bibliografia:not([open])")];
    cerrados.forEach((d) => (d.open = true));
  });
  addEventListener("afterprint", () => cerrados.forEach((d) => (d.open = false)));

  return iniciarVoz(raiz, t);
}
