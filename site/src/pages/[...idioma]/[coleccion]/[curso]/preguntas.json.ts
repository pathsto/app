// Las preguntas de todas las cápsulas escritas de un curso, en un idioma, para las tarjetas de repaso: la página de una
// unidad lo baja solo si hoy le toca repasar algo (docs/capsulas.md). Se arma con el sitio, como todo.
import type { APIRoute } from "astro";
import { idiomas, parametroIdioma } from "../../../../lib/contenido";
import { cursos, preguntasDelCurso, type Curso } from "../../../../lib/capsulas";

export function getStaticPaths() {
  return idiomas().flatMap((idioma) => cursos(idioma).map((curso) => ({ params: { idioma: parametroIdioma(idioma), coleccion: curso.coleccion, curso: curso.id }, props: { curso, idioma } })));
}

export const GET: APIRoute = ({ props }) => {
  const { curso, idioma } = props as { curso: Curso; idioma: string };
  return new Response(JSON.stringify(preguntasDelCurso(curso, idioma)), { headers: { "content-type": "application/json; charset=utf-8" } });
};
