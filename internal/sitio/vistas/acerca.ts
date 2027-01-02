import { vista } from "../modelo";

// Cómo funciona el sitio: qué es, cómo se estudia, qué datos guarda (la privacidad) e idiomas. El texto está en
// src/textos/acerca/<idioma>.md; si un idioma no lo tiene, va el del original.
import Pagina from "./Pagina";
import { idiomas, parametroIdioma, original } from "../../../site/src/lib/contenido";

export function getStaticPaths() {
  return idiomas().map((idioma) => ({ params: { idioma: parametroIdioma(idioma) }, propiedades: { idioma } }));
}
export default function producir(contexto, propiedades, slots = {}) {
  const { idioma } = propiedades as { idioma: string };
  const frontmatter = contexto.acerca[idioma];
  return vista("acerca", {
    Pagina: Pagina(
      contexto,
      {
        titulo: frontmatter.title,
        idioma: idioma,
        descripcion: frontmatter.description,
        cabecera: "hero",
        ancho: "lectura",
      },
      {
        bajada: vista("acerca-1", { frontmatterDescription: frontmatter.description }),
        default: vista("acerca-2", { frontmatterBody: frontmatter.body }),
      },
    ),
  });
}
