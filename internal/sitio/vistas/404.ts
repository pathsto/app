import { vista } from "../modelo";

// La página de error: una dirección que no existe. Va en el idioma original, con el enlace a la portada de cada idioma.
import Pagina from "./Pagina";
import { idiomas, original, prefijo } from "../../../site/src/lib/contenido";
import { traductor } from "../traductor";
export default function producir(contexto, propiedades, slots = {}) {
  const idioma = original();
  const t = traductor(idioma);
  const otros = idiomas().filter((i) => i !== idioma);
  return vista("404", {
    Pagina: Pagina(
      contexto,
      {
        titulo: t("error404.titulo"),
        idioma: idioma,
        rotulo: t("error404.rotulo"),
        descripcion: t("error404.texto"),
        avisos: false,
      },
      {
        bajada: vista("404-1", { error404Texto: t("error404.texto") }),
        default: vista("404-2", {
          error404Portada: t("error404.portada"),
          encabezadoAvance: t("encabezado.avance"),
          otrosMap: otros.map((i) =>
            vista("404-3", {
              lang: i,
              traductor: traductor(i)("error404.texto"),
              href: `${prefijo(i)}/`,
              traductor3: traductor(i)("error404.portada"),
            }),
          ),
        }),
      },
    ),
  });
}
