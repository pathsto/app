// La hoja de estilos de KaTeX y sus fuentes, servidas por el sitio (/medios/katex/<versión>/…). Solo la pide una página
// con fórmulas: el middleware (src/middleware.ts) le suma el <link>. Las fórmulas ya vienen armadas del build; en el
// navegador no corre JavaScript de KaTeX.
import type { APIRoute, GetStaticPaths } from "astro";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { DIST_KATEX, VERSION_KATEX, cssKatex } from "../../../lib/medios.ts";

export const getStaticPaths: GetStaticPaths = () => [
  { params: { archivo: `${VERSION_KATEX}/katex.min.css` } },
  ...readdirSync(join(DIST_KATEX, "fonts"))
    .filter((f) => f.endsWith(".woff2"))
    .map((f) => ({ params: { archivo: `${VERSION_KATEX}/fonts/${f}` } })),
];

export const GET: APIRoute = ({ params }) => {
  const archivo = params.archivo!.slice(VERSION_KATEX.length + 1);
  if (archivo === "katex.min.css") return new Response(cssKatex(), { headers: { "Content-Type": "text/css; charset=utf-8" } });
  return new Response(new Uint8Array(readFileSync(join(DIST_KATEX, archivo))), { headers: { "Content-Type": "font/woff2" } });
};
