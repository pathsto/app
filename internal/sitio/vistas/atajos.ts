import { vista } from "../modelo";

import Pagina from "./Pagina";
import { idiomas, parametroIdioma } from "../../../site/src/lib/contenido";
import { cursos, textosDe, tieneLecciones, escritas, urlCurso } from "../../../site/src/lib/capsulas";
import { traductor } from "../traductor";

export function getStaticPaths() {
  return idiomas().map((idioma) => ({ params: { idioma: parametroIdioma(idioma) }, propiedades: { idioma } }));
}
export default function producir(contexto, propiedades, slots = {}) {
  const { idioma } = propiedades;
  const t = traductor(idioma);
  const atajos = cursos(idioma).filter((c) => c.coleccion === "atajos");
  return vista("atajos", {
    Pagina: Pagina(
      contexto,
      { titulo: t("atajos.titulo"), idioma: idioma, descripcion: t("atajos.descripcion"), cabecera: "hero" },
      {
        bajada: vista("atajos-1", { atajosDescripcion: t("atajos.descripcion") }),
        default: vista("atajos-2", {
          atajosLength:
            atajos.length === 0
              ? vista("atajos-3", { atajosVacio: t("atajos.vacio") })
              : vista("atajos-4", {
                  atajosMap: atajos.map((curso) =>
                    vista("atajos-5", {
                      href: urlCurso(idioma, curso),
                      cursoTitulo: curso.titulo,
                      cursoDescripcion: curso.descripcion && vista("atajos-6", { cursoDescripcion: curso.descripcion }),
                      cursoBorrador: curso.borrador && `${t("atajos.borrador")} · `,
                      textosDe: textosDe(curso, idioma)(tieneLecciones(curso) ? "atajos.partes" : "capsulas.cuenta", {
                        n: curso.unidades.flatMap(escritas).length,
                      }),
                    }),
                  ),
                }),
        }),
      },
    ),
  });
}
