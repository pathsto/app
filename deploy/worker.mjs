// El Worker de Cloudflare de pathsto.org (wrangler.toml en la raíz; docs/cloudflare.md).
//
// wrangler.toml pide el Worker primero para las páginas y /api/*; los archivos de /_astro, /medios, /ilustraciones y los
// íconos de la marca (los que piden las páginas, ya por https) salen directo, sin gastar pedidos del Worker. Este código hace:
// - www.pathsto.org → https://pathsto.org, con un 301 (lo usa el Worker de deploy/www/wrangler.toml, que no tiene archivos);
// - http://pathsto.org → https://pathsto.org, con un 301, sin depender de «Always Use HTTPS» en la zona;
// - /api/avance, /api/foro y /api/salud → la API (api/src/worker.ts), con la base en D1: los blobs cifrados de «Llevar mi
//   avance» y el foro por tramo;
// - el resto de /api/* → la API vieja de momo (proxy a API_ORIGIN) mientras API_ORIGIN esté en wrangler.toml, para que
//   quien tenía cuenta baje lo suyo con /api/exportar hasta el corte. Sin API_ORIGIN, 404;
// - /<camino>/materias/<tramo>/… → /<camino>/tramos/<tramo>/…, con un 301, si esa página existía;
// - lo demás → los archivos estáticos por env.ASSETS, que aplica igual las redirecciones de las otras direcciones viejas
//   (site/dist/_redirects), los encabezados (_headers), las barras finales y la página 404.

import { aLaApi, esDeLaApi, esDeLaApiNueva, redireccionDeTramo, redireccionHttps, redireccionWww, sinApiVieja } from "./sitio.mjs";
import { apiDelWorker } from "../api/src/worker.ts";

export default {
  async fetch(req, env, ctx) {
    const www = redireccionWww(req, env);
    if (www) return www;
    const https = redireccionHttps(req, env);
    if (https) return https;
    const url = new URL(req.url);
    if (esDeLaApiNueva(url.pathname)) return apiDelWorker(req, env, ctx);
    if (esDeLaApi(url.pathname)) return env.API_ORIGIN ? aLaApi(req, env) : sinApiVieja();
    if (env.ASSETS) return (await redireccionDeTramo(req, (r) => env.ASSETS.fetch(r))) ?? env.ASSETS.fetch(req);
    return new Response("no encontrado", { status: 404 });
  },
};
