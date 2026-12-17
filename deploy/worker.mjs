// El Worker de Cloudflare de pathsto.org (wrangler.toml en la raíz; docs/cloudflare.md).
//
// wrangler.toml pide el Worker primero para las páginas y /api/*; los archivos de /_astro, /medios, /ilustraciones y los
// íconos de la marca (los que piden las páginas, ya por https) salen directo, sin gastar pedidos del Worker. Este código hace:
// - www.pathsto.org → https://pathsto.org, con un 301 (lo usa el Worker de deploy/www/wrangler.toml, que no tiene archivos);
// - http://pathsto.org → https://pathsto.org, con un 301, sin depender de «Always Use HTTPS» en la zona;
// - /api/* → la API. Mientras la API corra en momo (sin cuentas de Neon ni de Resend todavía), es un proxy a API_ORIGIN;
// - lo demás → los archivos estáticos por env.ASSETS, que aplica igual las redirecciones de las direcciones viejas
//   (site/dist/_redirects), los encabezados (_headers), las barras finales y la página 404.

import { aLaApi, esDeLaApi, redireccionHttps, redireccionWww } from "./sitio.mjs";

export default {
  async fetch(req, env) {
    const www = redireccionWww(req, env);
    if (www) return www;
    const https = redireccionHttps(req, env);
    if (https) return https;
    const url = new URL(req.url);
    if (esDeLaApi(url.pathname)) return aLaApi(req, env);
    if (env.ASSETS) return env.ASSETS.fetch(req);
    return new Response("no encontrado", { status: 404 });
  },
};
