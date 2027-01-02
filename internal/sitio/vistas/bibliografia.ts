import { vista } from "../modelo";

import Pagina from "./Pagina";
import { idiomas, parametroIdioma, recursos, todasLasMaterias, urlEn, type Materia } from "../../../site/src/lib/contenido";
import { fuentesDeTramo } from "../../../site/src/lib/bibliografia-tramo";
import { enLinea } from "../../../site/src/lib/en-linea";
import { traductor } from "../traductor";

export function getStaticPaths() {
  return idiomas().flatMap((idioma) =>
    todasLasMaterias(idioma)
      .filter((m) => recursos(m, idioma).size > 0)
      .map((m) => ({
        params: { idioma: parametroIdioma(idioma), carrera: m.carrera, materia: m.id },
        propiedades: { materia: m, idioma },
      })),
  );
}
export default function producir(contexto, propiedades, slots = {}) {
  const { materia, idioma } = propiedades as { materia: Materia; idioma: string };
  const t = traductor(idioma);
  const fuentes = fuentesDeTramo(materia, idioma);
  const titulos = new Map(materia.clases.map((c) => [c.numero, c.titulo]));
  const grupos = [true, false].map((base) => {
    const obras = fuentes.filter((f) => f.base === base);
    const unidades = Map.groupBy(obras, (f) => f.unidad);
    return {
      id: base ? "fuentes-base" : "para-profundizar",
      titulo: t(base ? "recorridoTramo.base" : "profundizar.etiqueta"),
      listas: [...unidades].sort(([a], [b]) => (a ?? 0) - (b ?? 0)),
    };
  });
  const ir = urlEn(idioma);
  const titulo = t("materia.bibliografia");
  return vista("bibliografia", {
    Pagina: Pagina(
      contexto,
      { titulo: titulo, tituloPestana: titulo + " · " + materia.titulo, idioma: idioma, ancho: "lectura", sinVecinas: true },
      {
        bajada: vista("bibliografia-1", {
          materiaTitulo: materia.titulo,
          recorridoTramoFuentes: t("recorridoTramo.fuentes", { n: fuentes.length }),
        }),
        default: vista("bibliografia-2", {
          fuentesSome:
            fuentes.some((f) => !f.base) && vista("bibliografia-3", { recorridoTramoSaltar: t("recorridoTramo.saltar") }),
          gruposMap: grupos.map(
            ({ id, titulo, listas }) =>
              listas.length > 0 &&
              vista("bibliografia-4", {
                id: id,
                titulo: titulo,
                listasMap: listas.map(([unidad, obras]) =>
                  vista("bibliografia-5", {
                    unidad:
                      unidad !== undefined && vista("bibliografia-6", { materiaUnidad: t("materia.unidad", { n: unidad }) }),
                    obrasMap: obras.map(({ recurso: r, creditos, motivos, clases }) =>
                      vista("bibliografia-7", {
                        href: r.url,
                        hreflang: r.idioma,
                        rTitulo: r.titulo ?? r.url,
                        rTipo: r.tipo === "video" && t("recorridoTramo.video") + " · ",
                        valor: [...creditos].join(" / "),
                        valor5: [...motivos].map((texto) => vista("bibliografia-8", { enLinea: enLinea(texto) })),
                        clasesLength:
                          clases.length > 0 &&
                          vista("bibliografia-9", {
                            materiaClases: t("materia.clases"),
                            clasesMap: clases.map((n) => {
                              const numero = String(n).padStart(2, "0");
                              const nombre = t("recorridoTramo.clase", { numero, titulo: titulos.get(n)! });
                              return vista("bibliografia-10", {
                                href: ir(materia.carrera, "tramos", materia.id, numero),
                                ariaLabel: nombre,
                                numero: numero,
                              });
                            }),
                          }),
                      }),
                    ),
                  }),
                ),
              }),
          ),
        }),
      },
    ),
  });
}
