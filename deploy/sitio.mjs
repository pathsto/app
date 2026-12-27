// Lo que hace el Worker de pathsto.org (deploy/worker.mjs), aparte para probarlo sin el runtime de Workers
// (tools/worker.test.mjs): el módulo principal de un Worker solo puede exportar sus handlers.

/** Los encabezados con que se le pasa a la API la IP de quien pide, firmada (api/src/proteccion.ts). */
export const ENCABEZADO_IP = "x-pathsto-ip";
export const ENCABEZADO_SECRETO = "x-pathsto-proxy";

const json = (status, cuerpo) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

/** El origen del sitio (https://pathsto.org), de SITE_URL. */
const origenSitio = (env) => (env.SITE_URL ? new URL(env.SITE_URL).origin : null);

/**
 * Una cookie de la API como tiene que llegar al navegador en el sitio: sin Domain (queda del host del sitio, no del de la
 * API) y, si el sitio va por https, con Secure. Lo demás (HttpOnly, SameSite=Lax, Path, Max-Age) queda como lo puso la API.
 */
export function cookieParaElSitio(cookie, segura) {
  const partes = cookie.split(";").map((p) => p.trim()).filter((p) => p && !/^domain\s*=/i.test(p));
  if (segura && !partes.some((p) => /^secure$/i.test(p))) partes.push("Secure");
  return partes.join("; ");
}

/**
 * El pedido a /api/* reenviado a la API vieja de API_ORIGIN (momo), solo hasta el corte: así quien tenía cuenta baja lo
 * suyo con /api/exportar. Después del corte se va API_ORIGIN y con él esta función (docs/cloudflare.md, «El corte»).
 * Devuelve su respuesta con las cookies y las redirecciones del sitio.
 */
export async function aLaApi(req, env, buscar = fetch) {
  const api = (env.API_ORIGIN ?? "").trim().replace(/\/+$/, "");
  if (!api) return json(503, { error: "la API no está configurada (falta API_ORIGIN)" });
  const url = new URL(req.url);
  const destino = `${api}${url.pathname}${url.search}`;

  const encabezados = new Headers(req.headers);
  for (const h of ["host", "cf-connecting-ip", "x-forwarded-for", "x-real-ip", "cf-access-client-id", "cf-access-client-secret", ENCABEZADO_IP, ENCABEZADO_SECRETO]) encabezados.delete(h);
  encabezados.set("x-forwarded-host", url.host);
  encabezados.set("x-forwarded-proto", url.protocol.replace(":", ""));
  // Cloudflare le pone al pedido de un Worker a otra zona su propia IP en CF-Connecting-IP, la misma para todos. Con el
  // secreto compartido, la API usa esta (docs/cloudflare.md, «La IP de quien pide»).
  const ip = req.headers.get("cf-connecting-ip");
  if (env.API_PROXY_SECRET && ip) {
    encabezados.set(ENCABEZADO_IP, ip);
    encabezados.set(ENCABEZADO_SECRETO, env.API_PROXY_SECRET);
  }

  // Si la API de momo queda detrás de Cloudflare Access, el Worker entra con un token de servicio (docs/cloudflare.md).
  if (env.CF_ACCESS_CLIENT_ID && env.CF_ACCESS_CLIENT_SECRET) {
    encabezados.set("cf-access-client-id", env.CF_ACCESS_CLIENT_ID);
    encabezados.set("cf-access-client-secret", env.CF_ACCESS_CLIENT_SECRET);
  }

  let respuesta;
  try {
    const conCuerpo = req.method !== "GET" && req.method !== "HEAD";
    respuesta = await buscar(destino, { method: req.method, headers: encabezados, body: conCuerpo ? req.body : undefined, redirect: "manual" });
  } catch {
    return json(502, { error: "la API no responde" });
  }

  const salida = new Headers(respuesta.headers);
  const cookies = typeof respuesta.headers.getSetCookie === "function" ? respuesta.headers.getSetCookie() : [];
  salida.delete("set-cookie");
  for (const c of cookies) salida.append("set-cookie", cookieParaElSitio(c, url.protocol === "https:"));
  // Una redirección de la API a su propio origen vuelve al del sitio.
  const donde = salida.get("location");
  if (donde?.startsWith(api)) salida.set("location", url.origin + donde.slice(api.length));
  return new Response(respuesta.body, { status: respuesta.status, statusText: respuesta.statusText, headers: salida });
}

/** www.<sitio> → el sitio, con la misma ruta y la misma query. null si el pedido no es de www. */
export function redireccionWww(req, env) {
  const sitio = origenSitio(env);
  if (!sitio) return null;
  const url = new URL(req.url);
  if (url.hostname !== `www.${new URL(sitio).hostname}`) return null;
  return Response.redirect(`${sitio}${url.pathname}${url.search}`, 301);
}

/**
 * http://<sitio> → https://<sitio>, con un 301, misma ruta y misma query. null si ya es https o es otro host (como
 * 127.0.0.1 en wrangler dev). Así el sitio no se sirve por http aunque la zona tenga apagado «Always Use HTTPS».
 */
export function redireccionHttps(req, env) {
  const sitio = origenSitio(env);
  if (!sitio) return null;
  const url = new URL(req.url);
  const { hostname, protocol } = new URL(sitio);
  if (protocol !== "https:" || url.protocol !== "http:" || url.hostname !== hostname) return null;
  return Response.redirect(`${sitio}${url.pathname}${url.search}`, 301);
}

/**
 * La dirección de ahora de una página de tramo de antes de que «materia» pasara a «tramo» (docs/formato.md):
 * /<camino>/materias/<resto> → /<camino>/tramos/<resto>/, igual con el idioma adelante. null si no tiene esa forma.
 */
export function tramoDeAntes(pathname) {
  const m = pathname.match(/^(\/[^/]+(?:\/[^/]+)??)\/materias\/(.+?)\/?$/);
  return m && `${m[1]}/tramos/${m[2]}/`;
}

/**
 * El 301 de esas direcciones, con y sin barra final y con la misma query. Va acá y no en _redirects: son dos por página y
 * por idioma, y Workers acepta 2.000. Solo redirige si están la página de antes y la de ahora, así una dirección que nunca
 * existió sigue dando 404 (un comodín en _redirects también la mandaría a tramos/). null si no redirige.
 */
export async function redireccionDeTramo(req, buscar) {
  const url = new URL(req.url);
  const nueva = tramoDeAntes(url.pathname);
  if (!nueva) return null;
  // manual: «…/01/index» no es una página, aunque los archivos la redirijan a una que sí está.
  const pagina = (ruta) => buscar(new Request(new URL(ruta, url), { method: "HEAD", redirect: "manual" }));
  const vieja = await pagina(url.pathname.replace(/\/?$/, "/"));
  if (vieja.status !== 200 || (await pagina(nueva)).status !== 200) return null;
  // Los encabezados del sitio (_headers), sin los que hablan del archivo.
  const headers = new Headers(vieja.headers);
  for (const h of ["content-type", "content-length", "etag", "cache-control", "cf-cache-status"]) headers.delete(h);
  headers.set("location", `${nueva}${url.search}`);
  return new Response(null, { status: 301, headers });
}

export const esDeLaApi = (pathname) => pathname === "/api" || pathname.startsWith("/api/");

/** Lo que atiende la API de este Worker (api/src/worker.ts): los avances cifrados, el foro y la salud. */
export const esDeLaApiNueva = (pathname) =>
  pathname === "/api/salud" || pathname === "/api/avance" || pathname.startsWith("/api/avance/") || pathname === "/api/foro" || pathname.startsWith("/api/foro/");

/** El resto de /api sin la API vieja de momo (sin API_ORIGIN): ya no existe. */
export const sinApiVieja = () => json(404, { error: "no existe" });
