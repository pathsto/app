// Los datos de Mi avance, en trozos (lib/datos-avance.ts). Son archivos estáticos, iguales para todas las personas.
import type { APIRoute } from "astro";
import { idiomas } from "../../../lib/contenido";
import { datosAvance, trozosDeAvance } from "../../../lib/datos-avance-sitio";

export function getStaticPaths() {
  // Dos idiomas pueden compartir un trozo (lo que no está traducido): va una vez.
  const trozos = new Map(idiomas().flatMap((idioma) => trozosDeAvance(datosAvance(idioma)).map((x) => [x.huella, x.json] as const)));
  return [...trozos].map(([trozo, json]) => ({ params: { trozo }, props: { json } }));
}

export const GET: APIRoute = ({ props }) => new Response((props as { json: string }).json, { headers: { "content-type": "application/json; charset=utf-8" } });
