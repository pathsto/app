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
