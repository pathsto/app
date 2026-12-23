// Los archivos para bajar de un atajo con lecciones (docs/atajos.md): solo los que declara, con los mismos bytes. Van una
// sola vez, sin idioma en la dirección. Nada se ejecuta: site/public/_headers los manda como texto y como descarga.
import { readFileSync } from "node:fs";
import type { APIRoute } from "astro";
import { cursos } from "../../../../lib/capsulas";
import { descargasDe } from "../../../../../../tools/lecciones.mjs";

export function getStaticPaths() {
  return cursos().filter((c) => c.etapas).flatMap((c) => descargasDe(c).map(({ ruta, archivo }) => ({ params: { curso: c.id, ruta }, props: { archivo } })));
}
export const GET: APIRoute = ({ props }) => new Response(readFileSync(props.archivo), { headers: { "content-type": "text/plain; charset=utf-8" } });
