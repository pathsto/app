import { vista, elemento } from "../modelo";

// El repaso de hoy de un curso en cápsulas (docs/capsulas.md): solo las preguntas de las cápsulas leídas que vuelven hoy,
// una por tarjeta, sin cápsulas nuevas. La página está vacía al armarse: el navegador (capsulas-cliente.ts, soloRepaso)
// sabe qué toca con lo guardado en el navegador y en la cuenta, y lo arma con preguntas.json. Sin JS dice que el repaso
// necesita JavaScript y lleva al curso. En un atajo, las migas y el recorrido van donde en una unidad, sin contenidos.
import Pagina from "./Pagina";
import Dibujos from "./CapsulasDibujos";
import Recorrido from "./RecorridoAtajo";
import Seguir from "./Seguir";

import { idiomas, parametroIdioma, prefijo } from "../../../site/src/lib/contenido";
import { textosDe, cursos, urlCurso, catalogoDelCurso, repasoDe, type Curso } from "../../../site/src/lib/capsulas";
import { MARCA } from "../../../site/src/lib/marca";

export function getStaticPaths() {
  return idiomas().flatMap((idioma) =>
    cursos(idioma).map((curso) => ({
      params: { idioma: parametroIdioma(idioma), coleccion: curso.coleccion, curso: curso.id },
      propiedades: { curso, idioma },
    })),
  );
}
export default function producir(contexto, propiedades, slots = {}) {
  const { curso, idioma } = propiedades as { curso: Curso; idioma: string };
  const t = textosDe(curso, idioma);
  const alCurso = urlCurso(idioma, curso);
  const atajo = curso.coleccion === "atajos";
  const migas = atajo
    ? [
        { texto: t("atajos.titulo"), href: `${prefijo(idioma)}/atajos/` },
        { texto: curso.titulo, href: alCurso },
        { texto: t("capsulas.repasoTitulo") },
      ]
    : undefined;
  const Cuerpo = elemento(atajo ? "div" : "");
  const datos = {
    curso: curso.id,
    repaso: repasoDe(curso),
    preguntas: `${alCurso}preguntas.json`,
    entrar: `${idioma === idiomas()[0] ? "" : `/${idioma}`}/mi-avance/#guardar`,
    catalogo: catalogoDelCurso(curso, idioma).map(({ id, version, sinPreguntas }) => ({ id, version, sinPreguntas })),
    soloRepaso: true,
    textos: Object.fromEntries(
      [
        "bien",
        "mal",
        "laRespuesta",
        "respuestaModelo",
        "elegi",
        "escribiAlgo",
        "anotado",
        "repaso",
        "repasoVolver",
        "progreso",
        "comprobar",
        "verRespuesta",
        "tuRespuesta",
        "comoTeFue",
        "laSabia",
        "noDelTodo",
      ].map((k) => [k, t(`capsulas.${k}`)]),
    ),
    repasoDe: {
      one: t("capsulas.repasoDe", { n: 1, titulo: "{titulo}" }),
      other: t("capsulas.repasoDe", { n: "{n}", titulo: "{titulo}" }),
    },
    progresoAca: {
      one: t("capsulas.progresoAca", { n: 1, aca: "{aca}", total: "{total}" }),
      other: t("capsulas.progresoAca", { n: "{n}", aca: "{aca}", total: "{total}" }),
    },
  };
  return vista("repaso", {
    Pagina: Pagina(
      contexto,
      {
        titulo: `${t("capsulas.repasoTitulo")} · ${curso.titulo}`,
        tituloPestana: `${t("capsulas.repasoTitulo")} · ${curso.titulo} · ${MARCA}`,
        idioma: idioma,
        descripcion: curso.descripcion,
        cabecera: false,
        ancho: atajo ? "sitio" : "lectura",
        migas: migas,
        sinVecinas: true,
      },
      {
        default: vista("repaso-1", {
          dataAtajo: atajo ? true : undefined,
          JSONStringify: JSON.stringify(datos),
          atajo: atajo
            ? vista("repaso-2", {
                Recorrido: Recorrido(
                  contexto,
                  { curso: curso, idioma: idioma, titulo: curso.titulo, plan: alCurso, aca: t("capsulas.repasoTitulo") },
                  {},
                ),
              })
            : vista("repaso-3", {
                ariaLabel: t("capsulas.repasoTitulo"),
                href: alCurso,
                cursoTitulo: curso.titulo,
                capsulasRepasoTitulo: t("capsulas.repasoTitulo"),
              }),
          Cuerpo: Cuerpo(
            contexto,
            { class: "cap-cuerpo" },
            {
              default: vista("repaso-4", {
                capsulasSesion: t("capsulas.sesion"),
                href: datos.entrar,
                capsulasEntrar: t("capsulas.entrar"),
                Dibujos: Dibujos(contexto, {}, {}),
                capsulasRepasoTitulo: t("capsulas.repasoTitulo"),
                capsulasRepasoBajada: t("capsulas.repasoBajada"),
                capsulasSinRepasos: t("capsulas.sinRepasos"),
                capsulasRepasoSinJs: t("capsulas.repasoSinJs"),
                atajo: atajo
                  ? vista("repaso-5", {
                      Seguir: Seguir(
                        contexto,
                        { idioma: idioma, href: alCurso, que: t("atajos.planDe", { titulo: curso.titulo }) },
                        {},
                      ),
                    })
                  : vista("repaso-6", { href: alCurso, capsulasSeguirLeyendo: t("capsulas.seguirLeyendo") }),
                capsulasConRepasos: t("capsulas.conRepasos"),
                capsulasFinBajada: t("capsulas.finBajada"),
                atajo11: atajo
                  ? vista("repaso-7", {
                      Seguir: Seguir(
                        contexto,
                        { idioma: idioma, href: alCurso, que: t("atajos.planDe", { titulo: curso.titulo }) },
                        {},
                      ),
                    })
                  : vista("repaso-8", { href: alCurso, capsulasSeguirLeyendo: t("capsulas.seguirLeyendo") }),
              }),
            },
          ),
          capsulasRepaso: t("capsulas.repaso"),
          capsulasRepasoVolver: t("capsulas.repasoVolver"),
        }),
      },
    ),
  });
}
