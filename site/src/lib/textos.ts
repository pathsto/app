// Los textos de la interfaz del sitio: viven en src/textos/<idioma>.json, no en las páginas, para traducirlos sin tocar código.
// Sumar un idioma a la interfaz es sumar su archivo; lo que le falte se muestra en castellano.
// Las claves se piden con puntos ("portada.titulo") y {nombre} se reemplaza por vars.nombre. Ver traductor.ts.
// Sirve para el build y para los <script> del navegador (import.meta.glob lo resuelve Vite).
import { crearTraductor, type Arbol, type T } from "./traductor.ts";

const archivos = import.meta.glob<{ default: Arbol }>("../textos/*.json", { eager: true });
const diccionarios: Record<string, Arbol> = Object.fromEntries(
  Object.entries(archivos).map(([ruta, m]) => [ruta.match(/([\w-]+)\.json$/)![1], m.default]),
);

export const RESPALDO = "es";

/** El traductor de un idioma: t(clave, vars), t.lista(clave) y t.idioma. */
export const traductor = (idioma: string = RESPALDO): T => crearTraductor(idioma, diccionarios[idioma] ?? {}, diccionarios[RESPALDO]);

/** En el navegador: el idioma de la página (la plantilla lo pone en <html lang>) y su traductor. */
export const idiomaDePagina = () => document.documentElement.lang || RESPALDO;
export const tPagina = () => traductor(idiomaDePagina());

/** El prefijo de las rutas de la página: "" en el idioma original, "/en" en inglés. */
export const prefijoPagina = () => {
  const idioma = idiomaDePagina();
  return location.pathname === `/${idioma}` || location.pathname.startsWith(`/${idioma}/`) ? `/${idioma}` : "";
};
