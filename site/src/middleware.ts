// Corre al armar cada página (y en desarrollo, en cada pedido). Suma la hoja de estilos de KaTeX a las páginas que
// tienen fórmulas (ver src/lib/medios.ts): las demás no la piden. Y cambia los íconos de la interfaz por un <use> del
// archivo compartido de íconos (ver src/lib/iconos.ts), así su dibujo no se repite en cada página.
import { defineMiddleware } from "astro:middleware";
import { conHojaDeFormulas } from "./lib/medios.ts";
import { conIconosCompartidos, iconosDelSitio } from "./lib/iconos.ts";

export const onRequest = defineMiddleware(async (_, next) => {
  const respuesta = await next();
  if (!respuesta.headers.get("content-type")?.startsWith("text/html")) return respuesta;
  const html = await respuesta.text();
  const headers = new Headers(respuesta.headers);
  headers.delete("content-length");
  return new Response(conIconosCompartidos(conHojaDeFormulas(html), iconosDelSitio()), { status: respuesta.status, statusText: respuesta.statusText, headers });
});
