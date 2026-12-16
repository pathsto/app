// Middleware de rutas de Starlight: pone en cada página su barra lateral liviana y los enlaces de página anterior y
// siguiente (ver src/lib/barra.ts), o ninguna barra fuera de una carrera. La de la configuración (astro.config.mjs) tiene
// solo los enlaces del sitio y no se muestra en ninguna página.
import { defineRouteMiddleware } from "@astrojs/starlight/route-data";
import { barraDePagina, anteriorYSiguiente } from "./lib/barra.ts";
import { planesDeCarreras } from "./lib/indice.ts";
import { traductor } from "./lib/textos.ts";

export const onRequest = defineRouteMiddleware((context) => {
  const ruta = context.locals.starlightRoute;
  const idioma = ruta.lang;
  const { barra, recorrido } = barraDePagina(context.url.pathname, idioma, planesDeCarreras(idioma), traductor(idioma));
  ruta.sidebar = barra;
  // Fuera de una carrera (Entrar, Mi avance, Mi cuenta, Cómo funciona) la página va sin barra lateral.
  if (!barra.length) ruta.hasSidebar = false;
  const { prev, next } = anteriorYSiguiente(recorrido);
  const { prev: pedirPrev, next: pedirNext } = ruta.entry.data;
  ruta.pagination = { prev: pedirPrev === false ? undefined : prev, next: pedirNext === false ? undefined : next };
});
