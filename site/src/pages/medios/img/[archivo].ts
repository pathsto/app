// Las imágenes de las clases y los desafíos, servidas por el sitio con un nombre que sale de su contenido
// (/medios/img/<huella>.webp o .svg). Las que no son SVG salen en WebP y, si son muy anchas, achicadas: ver tools/medios.mjs.
// Es un endpoint estático: el build escribe cada archivo en dist/medios/img/.
import type { APIRoute, GetStaticPaths } from "astro";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { imagenesDeContenido, riesgosDeSvg, ANCHO_MAXIMO } from "../../../../../tools/medios.mjs";

const carpetas = (): string[] => [...JSON.parse(process.env.GUFA_CARRERAS ?? "[]"), ...JSON.parse(process.env.GUFA_BASES ?? "[]")];

export const getStaticPaths: GetStaticPaths = () =>
  [...imagenesDeContenido(carpetas()).values()].map((img) => ({ params: { archivo: img.nombre }, props: { ruta: img.ruta, salida: img.salida } }));

export const GET: APIRoute = async ({ props }) => {
  const datos = readFileSync(props.ruta);
  if (props.salida === "svg") {
    // El validador ya lo controla; si igual llega un SVG con código, el build falla antes de publicarlo.
    const riesgos = riesgosDeSvg(datos.toString("utf8"));
    if (riesgos.length) throw new Error(`${props.ruta}: el SVG ${riesgos.join(", ")}`);
    return new Response(datos, { headers: { "Content-Type": "image/svg+xml" } });
  }
  // Un PNG suele ser una captura o un esquema: sin pérdida, para que el texto no se borronee. Una foto, con pérdida.
  const png = props.ruta.toLowerCase().endsWith(".png");
  const webp = await sharp(datos)
    .rotate()
    .resize({ width: ANCHO_MAXIMO, withoutEnlargement: true })
    .webp(png ? { lossless: true, effort: 6 } : { quality: 80, effort: 6 })
    .toBuffer();
  return new Response(new Uint8Array(webp), { headers: { "Content-Type": "image/webp" } });
};
