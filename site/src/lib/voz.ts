// Lectura en voz alta de una lectura de la clase, con la voz del sistema (Web Speech API): gratis y sin servidor.
// Lee oración por oración (Chrome corta los textos largos a los ~15 s) y resalta la oración y la palabra que lee
// con la API de resaltado de CSS, sin tocar el HTML. Si el navegador no tiene voces en castellano, no se muestra.

/** Puntaje de una voz para leer en castellano rioplatense: menor es mejor. Exportado para probarlo. */
export function puntaje(v: { lang: string; name: string; localService?: boolean }): number {
  const lang = v.lang.replace("_", "-").toLowerCase();
  const orden = ["es-ar", "es-419", "es-us", "es-mx", "es-uy", "es-cl", "es-co"];
  let p = orden.indexOf(lang);
  if (p === -1) p = lang === "es-es" ? 9 : lang.startsWith("es") ? 8 : 100;
  p *= 10;
  // Voces de mejor calidad primero; las de efectos de macOS al final.
  if (/google|natural|premium|enhanced|mejorada|neural|siri/i.test(v.name)) p -= 5;
  if (DE_EFECTOS.test(v.name)) p += 6;
  return p;
}

// Voces de efectos de macOS (abuela, rockero…): sirven para jugar, no para estudiar.
const DE_EFECTOS = /\b(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i;

/** Voces en castellano, de la mejor a la peor. Las de efectos quedan afuera si hay alguna otra. */
export function ordenarVoces<T extends { lang: string; name: string }>(voces: T[]): T[] {
  const es = voces.filter((v) => /^es([-_]|$)/i.test(v.lang)).sort((a, b) => puntaje(a) - puntaje(b) || a.name.localeCompare(b.name));
  const serias = es.filter((v) => !DE_EFECTOS.test(v.name));
  return serias.length ? serias : es;
}

/** Corta un texto en oraciones: [inicio, fin) de cada una, sin las que son solo espacios. */
export function oraciones(texto: string): [number, number][] {
  const cortes: [number, number][] = [];
  const Seg = (Intl as unknown as { Segmenter?: new (l: string, o: object) => { segment(t: string): Iterable<{ index: number; segment: string }> } }).Segmenter;
  if (Seg) {
    for (const s of new Seg("es", { granularity: "sentence" }).segment(texto)) cortes.push([s.index, s.index + s.segment.length]);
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

function tramos(md: HTMLElement): Tramo[] {
  // Los elementos de texto más internos: un li con párrafos adentro se lee por sus párrafos.
  const els = [...md.querySelectorAll(BLOQUES)].filter((el) => !el.querySelector(BLOQUES) && !el.closest("pre"));
  return els.flatMap((el) => {
    const nodos: Text[] = [];
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) nodos.push(w.currentNode as Text);
    const texto = nodos.map((n) => n.data).join("");
    return oraciones(texto).map(([inicio, fin]) => ({ el, nodos, inicio, fin }));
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
  /** Si el navegador tiene alguna voz en castellano: si no, el botón Escuchar no se muestra. */
  hay(): boolean;
  /** Avisa cada vez que cambian las voces (el navegador las carga tarde). */
  alCambiar(fn: () => void): void;
}

/** Prepara los controles de voz de cada .gufa-lectura dentro de raiz. */
export function iniciarVoz(raiz: HTMLElement): Voz {
  const nada: Voz = { detenerSi() {}, hay: () => false, alCambiar() {} };
  if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") return nada;
  const synth = window.speechSynthesis;
  const lecturas = [...raiz.querySelectorAll<HTMLElement>(".gufa-lectura")];
  let voces: SpeechSynthesisVoice[] = [];
  let velocidad = Number(localStorage.getItem("gufa:voz:velocidad")) || 1;
  if (!VELOCIDADES.includes(velocidad)) velocidad = 1;

  // Estado de la lectura en curso
  let activa: HTMLElement | null = null;
  let lista: Tramo[] = [];
  let actual = 0;
  let estado: "parado" | "leyendo" | "pausa" = "parado";
  let turno = 0; // invalida los eventos de un enunciado que ya se canceló
  const avisos: (() => void)[] = [];

  const voz = () => voces.find((v) => v.voiceURI === localStorage.getItem("gufa:voz:voz")) ?? voces[0];

  function pintar() {
    for (const l of lecturas) {
      const esta = l === activa ? estado : "parado";
      const play = l.querySelector<HTMLButtonElement>(".gufa-voz-play")!;
      play.textContent = esta === "leyendo" ? "Pausar" : esta === "pausa" ? "Seguir escuchando" : "Escuchar";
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
    const arriba = 160; // header de Starlight y barra de lectura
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
    const v = voz();
    if (v) u.voice = v;
    u.lang = v?.lang ?? "es-AR";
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
    voces = ordenarVoces(synth.getVoices());
    for (const l of lecturas) {
      l.querySelector<HTMLButtonElement>(".gufa-voz-play")!.hidden = voces.length === 0;
      const sel = l.querySelector<HTMLSelectElement>(".gufa-voz-voz")!;
      sel.replaceChildren(...voces.map((v) => new Option(`${v.name} (${v.lang})`, v.voiceURI, false, v === voz())));
      sel.closest<HTMLElement>("label")!.hidden = voces.length < 2;
    }
    avisos.forEach((fn) => fn());
  }

  for (const l of lecturas) {
    const md = l.querySelector<HTMLElement>(".gufa-md")!;
    const vel = l.querySelector<HTMLSelectElement>(".gufa-voz-vel")!;
    vel.replaceChildren(...VELOCIDADES.map((x) => new Option(`${String(x).replace(".", ",")}×`, String(x), false, x === velocidad)));

    l.querySelector(".gufa-voz-play")!.addEventListener("click", () => {
      if (activa === l && estado === "leyendo") return pausar();
      if (activa === l && estado === "pausa") return decir(actual);
      detener();
      activa = l;
      lista = tramos(md);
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
      localStorage.setItem("gufa:voz:voz", (e.target as HTMLSelectElement).value);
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
    hay: () => voces.length > 0,
    alCambiar(fn) {
      avisos.push(fn);
    },
  };
}
