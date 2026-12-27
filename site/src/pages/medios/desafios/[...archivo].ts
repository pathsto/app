// Los archivos de trabajo de los desafíos con asistente, para bajar (docs/formato.md): solo los que nombra desafio.json y su par
// en cada idioma, con los mismos bytes. Nada se ejecuta: site/public/_headers los manda siempre como descarga.
import type { APIRoute, GetStaticPaths } from "astro";
import { readFileSync } from "node:fs";
import { descargasDeDesafios } from "../../../lib/contenido";

export const getStaticPaths: GetStaticPaths = () => [...descargasDeDesafios()].map(([href, ruta]) => ({ params: { archivo: href.slice("/medios/desafios/".length) }, props: { ruta } }));
export const GET: APIRoute = ({ props }) => new Response(new Uint8Array(readFileSync(props.ruta)), { headers: { "Content-Type": "application/octet-stream" } });
