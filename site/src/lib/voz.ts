// Lectura en voz alta de una lectura de la clase, con la voz del sistema (Web Speech API): gratis y sin servidor.
// Lee oración por oración (Chrome corta los textos largos a los ~15 s) y resalta la oración y la palabra que lee
// con la API de resaltado de CSS, sin tocar el HTML. Lee con una voz del idioma de la lectura (el de la página, o el
// del original si la lectura todavía no está traducida); si el navegador no tiene voces de ese idioma, no se muestra.
// No importa textos.ts (usa import.meta.glob de Vite): recibe el traductor, así node --test la puede importar.
import type { T } from "./traductor.ts";

const idiomaDePagina = () => document.documentElement.lang || "es";

// Variantes preferidas por idioma, de la mejor a la peor. Un idioma que no está acá usa cualquier variante suya.
const PREFERIDAS: Record<string, string[]> = {
  es: ["es-ar", "es-419", "es-us", "es-mx", "es-uy", "es-cl", "es-co"],
  en: ["en-us", "en-gb", "en-ca", "en-au", "en-ie", "en-nz"],
};
// Variantes que van al final de las conocidas: el castellano de España para alguien de Argentina.
const LEJANAS: Record<string, string[]> = { es: ["es-es"], en: ["en-in", "en-za"] };

const deIdioma = (lang: string, idioma: string) => new RegExp(`^${idioma}([-_]|$)`, "i").test(lang);

/** Puntaje de una voz para leer en un idioma (castellano rioplatense por defecto): menor es mejor. Exportado para probarlo. */
export function puntaje(v: { lang: string; name: string; localService?: boolean }, idioma = "es"): number {
  const lang = v.lang.replace("_", "-").toLowerCase();
  const orden = PREFERIDAS[idioma] ?? [idioma];
  let p = orden.indexOf(lang);
  if (p === -1) p = LEJANAS[idioma]?.includes(lang) ? 9 : deIdioma(lang, idioma) ? 8 : 100;
  p *= 10;
  // Voces de mejor calidad primero; las de efectos de macOS al final.
  if (/google|natural|premium|enhanced|mejorada|neural|siri/i.test(v.name)) p -= 5;
  if (DE_EFECTOS.test(v.name)) p += 6;
  return p;
}

// Voces de efectos de macOS (abuela, rockero, burbujas…): sirven para jugar, no para estudiar.
const DE_EFECTOS =
  /\b(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|junior|ralph|fred|kathy)\b/i;

/** Voces de un idioma (castellano por defecto), de la mejor a la peor. Las de efectos quedan afuera si hay alguna otra. */
export function ordenarVoces<T extends { lang: string; name: string }>(voces: T[], idioma = "es"): T[] {
  const del = voces.filter((v) => deIdioma(v.lang, idioma)).sort((a, b) => puntaje(a, idioma) - puntaje(b, idioma) || a.name.localeCompare(b.name));
  const serias = del.filter((v) => !DE_EFECTOS.test(v.name));
  return serias.length ? serias : del;
}

/** Corta un texto en oraciones: [inicio, fin) de cada una, sin las que son solo espacios. */
export function oraciones(texto: string, idioma = "es"): [number, number][] {
  const cortes: [number, number][] = [];
  const Seg = (Intl as unknown as { Segmenter?: new (l: string, o: object) => { segment(t: string): Iterable<{ index: number; segment: string }> } }).Segmenter;
  if (Seg) {
    for (const s of new Seg(idioma, { granularity: "sentence" }).segment(texto)) cortes.push([s.index, s.index + s.segment.length]);
  } else {
    const re = /[^.!?…]+[.!?…]*\s*/g;
    for (let m; (m = re.exec(texto)); ) cortes.push([m.index, m.index + m[0].length]);
  }
  // Una oración muy larga se parte en comas o punto y coma: las voces en línea de Chrome se cortan a los ~15 s.
  const partidos = cortes.flatMap(([a, b]) => {
    const out: [number, number][] = [];
    while (b - a > LARGO_MAX) {
      const tramo = texto.slice(a, a + LARGO_MAX);
      const corte = Math.max(tramo.lastIndexOf(", "), tramo.lastIndexOf("; "), tramo.lastIndexOf(": "));
      const fin = corte > LARGO_MAX / 3 ? a + corte + 2 : a + (tramo.lastIndexOf(" ") > 0 ? tramo.lastIndexOf(" ") + 1 : LARGO_MAX);
      out.push([a, fin]);
      a = fin;
    }
    out.push([a, b]);
    return out;
  });
  return partidos.filter(([a, b]) => texto.slice(a, b).trim());
}

const LARGO_MAX = 220;

interface Tramo {
  el: Element;
  nodos: Text[];
  inicio: number;
  fin: number;
}

const BLOQUES = "h1, h2, h3, h4, p, li, td, th, figcaption, dt, dd";
const VELOCIDADES = [0.75, 1, 1.25, 1.5, 1.75, 2];

function tramos(md: HTMLElement, idioma: string): Tramo[] {
  // Los elementos de texto más internos: un li con párrafos adentro se lee por sus párrafos.
  const els = [...md.querySelectorAll(BLOQUES)].filter((el) => !el.querySelector(BLOQUES) && !el.closest("pre, .gufa-sin-traducir, .gufa-ampliar"));
  return els.flatMap((el) => {
    const nodos: Text[] = [];
    // De una fórmula se lee su MathML, no el dibujo de KaTeX ni el LaTeX de la anotación (ver tools/medios.mjs). Lo que va
    // en un popover (la ficha de una palabra clave de Wikipedia) y el enlace que amplía un diagrama no son parte de la lectura.
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement?.closest(".katex-html, annotation, [popover], .gufa-ampliar") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    while (w.nextNode()) nodos.push(w.currentNode as Text);
    const texto = nodos.map((n) => n.data).join("");
    return oraciones(texto, idioma).map(([inicio, fin]) => ({ el, nodos, inicio, fin }));
  });
}

const textoDe = (t: Tramo) => t.nodos.map((n) => n.data).join("").slice(t.inicio, t.fin);

function rango(t: Tramo, desde: number, hasta: number): Range {
  const r = document.createRange();
  let acc = 0;
  let puesto = false;
  for (const n of t.nodos) {
    const largo = n.data.length;
    if (!puesto && desde <= acc + largo) {
      r.setStart(n, Math.max(0, desde - acc));
      puesto = true;
    }
    if (puesto && hasta <= acc + largo) {
      r.setEnd(n, Math.max(0, hasta - acc));
      return r;
    }
    acc += largo;
  }
  const ultimo = t.nodos.at(-1)!;
  r.setEnd(ultimo, ultimo.data.length);
  return r;
}

type Highlights = { set(n: string, h: unknown): void; delete(n: string): void };
const resaltados = (): Highlights | null => (typeof CSS !== "undefined" && "highlights" in CSS ? (CSS as unknown as { highlights: Highlights }).highlights : null);
const Resaltado = (globalThis as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight;

export interface Voz {
  /** Corta la lectura si está leyendo dentro de este elemento (al cerrar o completar un paso). */
  detenerSi(dentro: Element): void;
  /** Si el navegador tiene voz para leer esa lectura (en su idioma), o alguna de la página: si no, Escuchar no se muestra. */
  hay(lectura?: Element): boolean;
  /** Avisa cada vez que cambian las voces (el navegador las carga tarde). */
  alCambiar(fn: () => void): void;
}

/** Prepara los controles de voz de cada .gufa-lectura dentro de raiz. */
export function iniciarVoz(raiz: HTMLElement, t: T): Voz {
  const nada: Voz = { detenerSi() {}, hay: () => false, alCambiar() {} };
  if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") return nada;
  const synth = window.speechSynthesis;
  const lecturas = [...raiz.querySelectorAll<HTMLElement>(".gufa-lectura")];
  const idiomaDe = (l: HTMLElement) => l.dataset.lang || idiomaDePagina();
  // Las voces de cada idioma que hay en la página, ya ordenadas.
  let voces = new Map<string, SpeechSynthesisVoice[]>();
  const clave = (idioma: string) => (idioma === "es" ? "gufa:voz:voz" : `gufa:voz:voz:${idioma}`);
  let velocidad = Number(localStorage.getItem("gufa:voz:velocidad")) || 1;
  if (!VELOCIDADES.includes(velocidad)) velocidad = 1;

  // Estado de la lectura en curso
  let activa: HTMLElement | null = null;
  let lista: Tramo[] = [];
  let actual = 0;
  let estado: "parado" | "leyendo" | "pausa" = "parado";
  let turno = 0; // invalida los eventos de un enunciado que ya se canceló
  const avisos: (() => void)[] = [];

  const voz = (idioma: string) => {
    const lista = voces.get(idioma) ?? [];
    return lista.find((v) => v.voiceURI === localStorage.getItem(clave(idioma))) ?? lista[0];
  };

  function pintar() {
    for (const l of lecturas) {
      const esta = l === activa ? estado : "parado";
      const play = l.querySelector<HTMLButtonElement>(".gufa-voz-play")!;
      play.textContent = t(esta === "leyendo" ? "voz.pausar" : esta === "pausa" ? "voz.seguir" : "voz.escuchar");
      play.setAttribute("aria-pressed", String(esta === "leyendo"));
      l.querySelector<HTMLElement>(".gufa-voz-panel")!.hidden = esta === "parado";
      l.classList.toggle("escuchando", esta !== "parado");
    }
  }

  function limpiar() {
    const h = resaltados();
    h?.delete("gufa-oracion");
    h?.delete("gufa-palabra");
    raiz.querySelectorAll(".gufa-voz-actual").forEach((e) => e.classList.remove("gufa-voz-actual"));
  }

  function resaltar(t: Tramo, desde: number, hasta: number, nombre: string) {
    const h = resaltados();
    if (h && Resaltado) h.set(nombre, new Resaltado(rango(t, desde, hasta)));
    else if (nombre === "gufa-oracion") {
      raiz.querySelectorAll(".gufa-voz-actual").forEach((e) => e.classList.remove("gufa-voz-actual"));
      t.el.classList.add("gufa-voz-actual");
    }
  }

  function aLaVista(t: Tramo) {
    const r = rango(t, t.inicio, t.fin).getBoundingClientRect();
    const arriba = 160; // encabezado y barra de lectura
    if (r.top < arriba || r.bottom > innerHeight - 80) {
      const suave = !matchMedia("(prefers-reduced-motion: reduce)").matches;
      scrollBy({ top: r.top - innerHeight / 3, behavior: suave ? "smooth" : "auto" });
    }
  }

  function decir(i: number) {
    const mio = ++turno;
    synth.cancel();
    if (i >= lista.length) return detener();
    actual = i;
    estado = "leyendo";
    pintar();
    const t = lista[i];
    const crudo = textoDe(t);
    const margen = crudo.length - crudo.trimStart().length;
    const u = new SpeechSynthesisUtterance(crudo.trim());
    const idioma = activa ? idiomaDe(activa) : idiomaDePagina();
    const v = voz(idioma);
    if (v) u.voice = v;
    u.lang = v?.lang ?? idioma;
    u.rate = velocidad;
    limpiar();
    resaltar(t, t.inicio, t.fin, "gufa-oracion");
    aLaVista(t);
    u.onboundary = (e) => {
      if (mio !== turno || e.name !== "word") return;
      const desde = t.inicio + margen + e.charIndex;
      const largo = e.charLength || (crudo.slice(margen + e.charIndex).match(/^\S+/)?.[0].length ?? 0);
      if (largo) resaltar(t, desde, Math.min(desde + largo, t.fin), "gufa-palabra");
    };
    u.onend = () => {
      if (mio === turno && estado === "leyendo") decir(i + 1);
    };
    u.onerror = (e) => {
      if (mio === turno && e.error !== "interrupted" && e.error !== "canceled") detener();
    };
    synth.resume(); // Chrome a veces queda en pausa y no arranca
    synth.speak(u);
  }

  function detener() {
    turno++;
    synth.cancel();
    estado = "parado";
    actual = 0;
    activa = null;
    limpiar();
    pintar();
  }

  function pausar() {
    // Cancelar y retomar desde la oración es más confiable que pause()/resume() (en Android pause corta).
    turno++;
    synth.cancel();
    estado = "pausa";
    pintar();
  }

  function cargarVoces() {
    const todas = synth.getVoices();
    voces = new Map([...new Set(lecturas.map(idiomaDe))].map((i) => [i, ordenarVoces(todas, i)]));
    for (const l of lecturas) {
      const idioma = idiomaDe(l);
      const lista = voces.get(idioma) ?? [];
      l.querySelector<HTMLButtonElement>(".gufa-voz-play")!.hidden = lista.length === 0;
      const sel = l.querySelector<HTMLSelectElement>(".gufa-voz-voz")!;
      sel.replaceChildren(...lista.map((v) => new Option(`${v.name} (${v.lang})`, v.voiceURI, false, v === voz(idioma))));
      sel.closest<HTMLElement>("label")!.hidden = lista.length < 2;
    }
    avisos.forEach((fn) => fn());
  }

  for (const l of lecturas) {
    const md = l.querySelector<HTMLElement>(".gufa-md")!;
    const vel = l.querySelector<HTMLSelectElement>(".gufa-voz-vel")!;
    const numero = new Intl.NumberFormat(idiomaDePagina());
    vel.replaceChildren(...VELOCIDADES.map((x) => new Option(`${numero.format(x)}×`, String(x), false, x === velocidad)));

    l.querySelector(".gufa-voz-play")!.addEventListener("click", () => {
      if (activa === l && estado === "leyendo") return pausar();
      if (activa === l && estado === "pausa") return decir(actual);
      detener();
      activa = l;
      lista = tramos(md, idiomaDe(l));
      decir(0);
    });
    l.querySelector(".gufa-voz-parar")!.addEventListener("click", detener);
    vel.addEventListener("change", () => {
      velocidad = Number(vel.value);
      localStorage.setItem("gufa:voz:velocidad", vel.value);
      lecturas.forEach((o) => (o.querySelector<HTMLSelectElement>(".gufa-voz-vel")!.value = vel.value));
      if (activa === l && estado === "leyendo") decir(actual);
    });
    l.querySelector<HTMLSelectElement>(".gufa-voz-voz")!.addEventListener("change", (e) => {
      localStorage.setItem(clave(idiomaDe(l)), (e.target as HTMLSelectElement).value);
      cargarVoces();
      if (activa === l && estado === "leyendo") decir(actual);
    });
  }

  cargarVoces();
  synth.addEventListener?.("voiceschanged", cargarVoces);
  // Al salir de la página o dejarla en segundo plano en el celu, que no siga hablando sola.
  addEventListener("pagehide", detener);

  return {
    detenerSi(dentro: Element) {
      if (activa && dentro.contains(activa)) detener();
    },
    hay(lectura?: Element) {
      const l = lectura?.querySelector<HTMLElement>(".gufa-lectura") ?? (lectura as HTMLElement | undefined);
      if (l?.classList.contains("gufa-lectura")) return (voces.get(idiomaDe(l))?.length ?? 0) > 0;
      return [...voces.values()].some((v) => v.length > 0);
    },
    alCambiar(fn) {
      avisos.push(fn);
    },
  };
}
