// Métricas sin mirar personas (docs/metricas.md). Lo que pasa en una página se junta en memoria y se manda al esconderse
// o salir de ella, normalmente en un solo pedido, sin cookies (credentials: "omit"): la API no sabe quién es ni si tiene
// cuenta. No guarda nada en el navegador ni arma ningún id. Sin librerías: la velocidad la mide el navegador (PerformanceObserver).
//
// La cola vive en globalThis y no en este módulo: Astro puede meter este archivo en más de un script de la página, y
// todos tienen que sumar a la misma cola.
import { franjaInp, franjaLcp, claveDeVista } from "./metricas";

type Evento = [tipo: string, clave: string, valor?: string];
const g = globalThis as typeof globalThis & { __gufaMetricas?: { cola: Evento[]; lcp: number; inp: number; iniciado?: boolean } };
const estado = () => (g.__gufaMetricas ??= { cola: [], lcp: 0, inp: 0 });

/** Suma un evento a lo que se manda al salir de la página. Como mucho 40, así entran la vista y la velocidad. */
export function contar(tipo: "paso" | "pregunta", clave: string, valor?: string) {
  const { cola } = estado();
  if (cola.length < 40) cola.push(valor === undefined ? [tipo, clave] : [tipo, clave, valor]);
}

/** Una vez por página (lo pone el pie): cuenta la vista, mide la velocidad y manda todo al salir. */
export function iniciarMetricas() {
  const e = estado();
  if (e.iniciado) return;
  e.iniciado = true;
  const vista = claveDeVista(location.pathname);
  const observar = (type: string, cada: (x: PerformanceEntry & { duration: number; interactionId?: number; startTime: number }) => void, extra = {}) => {
    try {
      new PerformanceObserver((l) => l.getEntries().forEach((x) => cada(x as never))).observe({ type, buffered: true, ...extra });
    } catch {
      // El navegador no mide esto: no se cuenta.
    }
  };
  // LCP: el último candidato antes de que la persona haga algo. INP: la interacción más lenta de la página.
  observar("largest-contentful-paint", (x) => (e.lcp = x.startTime));
  observar("event", (x) => x.interactionId && (e.inp = Math.max(e.inp, x.duration)), { durationThreshold: 40 });

  // Se manda al esconderse la página (cambiar de pestaña, bloquear el teléfono: en celu a veces no hay pagehide) o al
  // salir de ella. Cada cosa viaja una sola vez: la vista y la velocidad en el primer envío, y después solo lo nuevo.
  // Si la página vuelve desde la caché del navegador (atrás/adelante), es otra vista.
  let vistaPendiente = vista;
  let velocidadEnviada = false;
  const enviar = () => {
    const eventos: Evento[] = vistaPendiente ? [["vista", vistaPendiente], ...e.cola] : [...e.cola];
    vistaPendiente = null;
    e.cola = [];
    if (!velocidadEnviada && (e.lcp || e.inp)) {
      const pantalla = matchMedia("(pointer: coarse)").matches ? "tactil" : "puntero";
      if (e.lcp) eventos.push(["lcp", pantalla, franjaLcp(e.lcp)]);
      if (e.inp) eventos.push(["inp", pantalla, franjaInp(e.inp)]);
      velocidadEnviada = true;
    }
    if (!eventos.length) return;
    fetch("/api/metricas", {
      method: "POST",
      keepalive: true,
      credentials: "omit",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ eventos }),
    }).catch(() => {});
  };
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && enviar());
  addEventListener("pagehide", enviar);
  addEventListener("pageshow", (ev) => {
    if (ev.persisted) vistaPendiente = vista;
  });
}
