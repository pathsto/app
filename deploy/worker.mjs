// El Worker de Cloudflare de pathsto.org (wrangler.toml en la raíz; docs/cloudflare.md).
//
// El sitio armado (site/dist) sale como archivos estáticos sin pasar por acá: wrangler.toml pide el Worker primero solo
// para /api/*, y las redirecciones de las direcciones viejas (site/dist/_redirects) y los encabezados (_headers) los
// aplica Cloudflare antes de servir los archivos. Este código hace tres cosas:
// - www.pathsto.org → https://pathsto.org, con un 301 (lo usa el Worker de deploy/www/wrangler.toml, que no tiene archivos);
// - /api/* → la API. Mientras la API corra en momo (sin cuentas de Neon ni de Resend todavía), es un proxy a API_ORIGIN;
// - lo demás (no debería llegar) → los archivos estáticos.

import { aLaApi, esDeLaApi, redireccionWww } from "./sitio.mjs";

export default {
  async fetch(req, env) {
    const www = redireccionWww(req, env);
    if (www) return www;
    const url = new URL(req.url);
    if (esDeLaApi(url.pathname)) return aLaApi(req, env);
    if (env.ASSETS) return env.ASSETS.fetch(req);
    return new Response("no encontrado", { status: 404 });
  },
};
