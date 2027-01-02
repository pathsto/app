import { vista } from "../modelo";

// La página de una parte de un grupo de elección, como un cierre (docs/atajos.md): la de su etapa, con esa parte sola.
import Unidad from "./unidad";
import { idiomas, parametroIdioma } from "../../../site/src/lib/contenido";
import { cursos, conMaterial, escritas } from "../../../site/src/lib/capsulas";

export function getStaticPaths() {
  return idiomas().flatMap((idioma) =>
    cursos(idioma).flatMap((curso) =>
      conMaterial(curso).flatMap((unidad) =>
        escritas(unidad)
          .filter((k) => k.grupo)
          .map((k) => ({
            params: {
              idioma: parametroIdioma(idioma),
              coleccion: curso.coleccion,
              curso: curso.id,
              unidad: unidad.id,
              parte: String(k.numero).padStart(2, "0"),
            },
            propiedades: { curso, unidad, idioma, sola: k.numero },
          })),
      ),
    ),
  );
}
export default function producir(contexto, propiedades, slots = {}) {
  return vista("parte", { Unidad: Unidad(contexto, { ...propiedades }, {}) });
}
