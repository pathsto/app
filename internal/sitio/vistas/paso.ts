import { vista } from "../modelo";

// La solución de un paso de una clase, en su propia página (ver lib/soluciones.ts). La clase la precarga y la muestra al
// entregar; esta página es la que abre el enlace sin JS o si no se pudo traer. Fuera de los buscadores: alguien que
// busca el tema tiene que llegar a la clase, no a la respuesta.
import Pagina from "./Pagina";
import Md from "./Md";
import {
  idiomas,
  parametroIdioma,
  urlEn,
  todasLasMaterias,
  numero,
  html,
  clase as leerClase,
  type Clase,
  type Materia,
  type Paso,
} from "../../../site/src/lib/contenido";
import { pasosConSolucion } from "../../../site/src/lib/soluciones";
import { traductor } from "../traductor";

export function getStaticPaths() {
  return idiomas().flatMap((idioma) =>
    todasLasMaterias(idioma).flatMap((m) =>
      m.clases
        .filter((c) => c.carpeta)
        .flatMap((c) => {
          const clase = leerClase(m, c, idioma);
          return pasosConSolucion(clase).map((paso) => ({
            params: { idioma: parametroIdioma(idioma), carrera: m.carrera, materia: m.id, clase: numero(c), paso: paso.id },
            propiedades: { materia: m, clase, paso },
          }));
        }),
    ),
  );
}
export default function producir(contexto, propiedades, slots = {}) {
  const { materia, clase, paso } = propiedades as { materia: Materia; clase: Clase; paso: Paso };
  const idioma = clase.idioma;
  const t = traductor(idioma);
  const volver = `${urlEn(idioma)(materia.carrera, "tramos", materia.id, clase.id.split("/")[1])}#paso-${paso.id}`;
  const escapar = (x: string) =>
    x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const rotulo = `<a href="${escapar(volver)}">${escapar(clase.titulo)}</a>`;
  return vista("paso", {
    Pagina: Pagina(
      contexto,
      {
        titulo: t("clase.solucion"),
        tituloPestana: `${t("clase.solucion")} · ${clase.titulo}`,
        idioma: idioma,
        rotulo: rotulo,
        ancho: "lectura",
        avisos: false,
        sinVecinas: true,
        sinIndexar: true,
      },
      {
        default: vista("paso-1", {
          Md: Md(
            contexto,
            { ...contexto.documento(clase, paso.solucion as string, materia), pagina: idioma, class: "gufa-solucion" },
            {},
          ),
          href: volver,
          claseSolucionVolver: t("clase.solucionVolver"),
        }),
      },
    ),
  });
}
