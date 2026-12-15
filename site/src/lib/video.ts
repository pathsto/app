// Videos que no son de YouTube: Vimeo y archivos. YouTube sigue en contenido.ts (embedYoutube).
// Sin dependencias, para poder probarlo con node --test.

const segundos = (m?: string) => (m ? m.split(":").reduce((a, b) => a * 60 + Number(b), 0) : 0);

/** Embed de Vimeo sin seguimiento (dnt), arrancando en desde si hay. */
export function embedVimeo(url: string, desde?: string): string | null {
  const m = url.match(/^https:\/\/(?:www\.|player\.)?vimeo\.com\/(?:video\/)?(\d{6,})/);
  if (!m) return null;
  const t = segundos(desde);
  return `https://player.vimeo.com/video/${m[1]}?dnt=1${t ? `#t=${t}s` : ""}`;
}

/** Un archivo de video que el navegador reproduce solo, con el tramo como fragmento de medios (#t=desde,hasta). */
export function archivoVideo(url: string, desde?: string, hasta?: string): string | null {
  if (!/^https:\/\/[^?#]+\.(mp4|webm|ogv|ogg)(\?[^#]*)?$/i.test(url)) return null;
  const d = segundos(desde);
  const h = segundos(hasta);
  return d || h ? `${url}#t=${d}${h ? `,${h}` : ""}` : url;
}

/** Segundos como reloj, sin ceros de más: 152 → "2:32", 45 → "0:45", 3725 → "1:02:05". */
export function reloj(s: number): string {
  const t = Math.max(0, Math.round(s));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const ss = String(t % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

export interface Tramo {
  /** "dura 2:32", "mirá de 1:10 a 2:32", "mirá desde 1:10", "mirá los primeros 2:32". */
  texto: string;
  /** El video entero: el texto dice cuánto dura, no qué parte mirar. */
  entero: boolean;
}

/**
 * El tramo de un video, dicho como importa: desde el principio es lo que dura ("dura 2:32");
 * si es una parte, qué mirar ("mirá de 1:10 a 2:32"). Con los minutos de la ficha distingue
 * el video entero de sus primeros minutos. Sin tramo, null.
 */
const TRAMOS = {
  es: { de: (a: string, b: string) => `mirá de ${a} a ${b}`, desde: (a: string) => `mirá desde ${a}`, primeros: (b: string) => `mirá los primeros ${b}`, dura: (b: string) => `dura ${b}` },
  en: { de: (a: string, b: string) => `watch from ${a} to ${b}`, desde: (a: string) => `watch from ${a}`, primeros: (b: string) => `watch the first ${b}`, dura: (b: string) => `lasts ${b}` },
};

export function tramoVideo(desde?: string, hasta?: string, minutos?: number, idioma = "es"): Tramo | null {
  const x = TRAMOS[idioma as keyof typeof TRAMOS] ?? TRAMOS.es;
  const d = segundos(desde);
  const h = segundos(hasta);
  const mirar = (texto: string): Tramo => ({ texto, entero: false });
  if (d && h > d) return mirar(x.de(reloj(d), reloj(h)));
  if (d) return mirar(x.desde(reloj(d)));
  if (!h) return null;
  // Desde el principio: si la ficha dice que el video sigue bastante más, es solo el comienzo.
  if (minutos && minutos * 60 - h > 60) return mirar(x.primeros(reloj(h)));
  return { texto: x.dura(reloj(h)), entero: true };
}
