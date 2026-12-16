// Los íconos de la interfaz (los de Starlight: el triángulo de cada grupo de la barra, los selectores de tema y de idioma,
// el menú de celu, las flechas de página anterior y siguiente) en un solo archivo compartido, /medios/iconos/<huella>.svg,
// en vez de repetir su dibujo en cada página: el navegador lo baja una vez y lo guarda en caché.
// Cada <svg> de un ícono conocido queda con sus atributos (tamaño, color, clase) y un <use> que apunta a su símbolo en ese
// archivo. Lo hace el middleware (src/middleware.ts) al armar cada página; un ícono que no está en la lista queda en línea.
// astro.config.mjs lee los dibujos de Starlight y los deja en GUFA_ICONOS ({ nombre: "<path …/>" }).
import { createHash } from "node:crypto";

/** Los íconos de Starlight que aparecen en todas o casi todas las páginas. */
export const ICONOS_COMPARTIDOS = ["right-caret", "down-caret", "moon", "sun", "laptop", "translate", "bars", "close", "left-arrow", "right-arrow"];

export type Iconos = Record<string, string>;

export const iconosDelSitio = (): Iconos => JSON.parse(process.env.GUFA_ICONOS ?? "{}");

/** El archivo con los símbolos. */
export function sprite(iconos: Iconos): string {
  const simbolos = Object.entries(iconos).map(([nombre, dibujo]) => `<symbol id="${nombre}" viewBox="0 0 24 24">${dibujo}</symbol>`);
  return `<svg xmlns="http://www.w3.org/2000/svg">${simbolos.join("")}</svg>\n`;
}

/** La dirección del archivo: cambia si cambia algún dibujo, así se puede guardar en caché para siempre. */
export const rutaSprite = (iconos: Iconos) => `/medios/iconos/${createHash("sha256").update(sprite(iconos)).digest("hex").slice(0, 12)}.svg`;

/** El HTML con cada ícono conocido como <use> del archivo compartido. Lo demás (los SVG del contenido, otros íconos) queda igual. */
export function conIconosCompartidos(html: string, iconos: Iconos): string {
  const porDibujo = new Map(Object.entries(iconos).map(([nombre, dibujo]) => [dibujo, nombre]));
  if (!porDibujo.size) return html;
  const ruta = rutaSprite(iconos);
  return html.replace(/<svg\b([^>]*)>([\s\S]*?)<\/svg>/g, (todo, atributos: string, dibujo: string) => {
    const nombre = porDibujo.get(dibujo);
    return nombre ? `<svg${atributos}><use href="${ruta}#${nombre}"></use></svg>` : todo;
  });
}
