// Los íconos de la interfaz en un solo archivo (ver src/lib/iconos.ts): /medios/iconos/<huella>.svg.
import type { APIRoute, GetStaticPaths } from "astro";
import { iconosDelSitio, rutaSprite, sprite } from "../../../lib/iconos.ts";

export const getStaticPaths: GetStaticPaths = () => [{ params: { archivo: rutaSprite(iconosDelSitio()).split("/").at(-1) } }];

export const GET: APIRoute = () => new Response(sprite(iconosDelSitio()), { headers: { "Content-Type": "image/svg+xml; charset=utf-8" } });
