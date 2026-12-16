// Corre al armar cada página (y en desarrollo, en cada pedido). Solo suma la hoja de estilos de KaTeX a las páginas que
// tienen fórmulas (ver src/lib/medios.ts): las demás no la piden.
import { defineMiddleware } from "astro:middleware";
import { conHojaDeFormulas } from "./lib/medios.ts";

export const onRequest = defineMiddleware(async (_, next) => {
  const respuesta = await next();
  if (!respuesta.headers.get("content-type")?.startsWith("text/html")) return respuesta;
  const html = await respuesta.text();
  const headers = new Headers(respuesta.headers);
  headers.delete("content-length");
  return new Response(conHojaDeFormulas(html), { status: respuesta.status, statusText: respuesta.statusText, headers });
});
