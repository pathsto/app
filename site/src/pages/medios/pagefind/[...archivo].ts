// El índice del explorador (/explorar/), armado con el sitio: ver lib/explorar.ts. Son archivos estáticos.
import type { APIRoute, GetStaticPaths } from "astro";
import { archivosDelIndice } from "../../../lib/explorar.ts";

export const getStaticPaths: GetStaticPaths = async () => [...(await archivosDelIndice()).keys()].map((archivo) => ({ params: { archivo } }));

const TIPOS: Record<string, string> = { js: "text/javascript; charset=utf-8", json: "application/json; charset=utf-8" };
export const GET: APIRoute = async ({ params }) => {
  const datos = (await archivosDelIndice()).get(params.archivo!)!;
  return new Response(new Uint8Array(datos), { headers: { "Content-Type": TIPOS[params.archivo!.split(".").at(-1)!] ?? "application/octet-stream" } });
};
