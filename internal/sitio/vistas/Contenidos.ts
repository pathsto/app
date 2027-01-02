import { vista } from "../modelo";

// La barra de contenidos de una clase o un desafío: solo su materia. Arriba, el enlace para volver a la materia; después
// sus clases en orden (la actual marcada y, debajo, sus pasos con enlace a cada uno), sus desafíos y su evaluación. Las
// hechas las marca el navegador con el progreso guardado (src/lib/contenidos-cliente.ts). La arma src/lib/barra.ts al
// armar el sitio. En compu es una columna angosta a la izquierda que se puede esconder (y lo recuerda); en celu, un
// panel que abre el botón «Contenidos» de la navegación. Sin JS se ve la lista entera; al imprimir no sale.
import { enLinea } from "../../../site/src/lib/en-linea";
import { traductor } from "../traductor";
import type { Contenidos } from "../../../site/src/lib/barra";

/** Un paso de la clase actual: a qué pantalla lleva (#paso-<id> o #decision), su número y su título. */
export interface PasoContenidos {
  id: string;
  numero?: number;
  titulo: string;
}

interface Props {
  idioma: string;
  contenidos: Contenidos;
  pasos?: PasoContenidos[];
}
export default function producir(contexto, propiedades, slots = {}) {
  const { idioma, contenidos: c, pasos = [] } = propiedades;
  const t = traductor(idioma);
  const otros = [...c.desafios, ...(c.evaluacion ? [c.evaluacion] : [])];
  const rotuloOtros =
    c.desafios.length && c.evaluacion
      ? t("contenidos.desafiosYEvaluacion")
      : c.desafios.length
        ? t("contenidos.desafios")
        : t("barra.evaluacion");
  return vista("Contenidos", {
    ariaLabel: t("contenidos.nombre"),
    dataAmbito: c.ambito,
    dataAntes: c.antes,
    dataHecha: t("contenidos.hecha"),
    dataHecho: t("contenidos.hecho"),
    dataBloqueado: t("contenidos.bloqueado"),
    href: c.materia.href,
    contenidosVolver: t("contenidos.volver"),
    cMateriaTitulo: c.materia.titulo,
    contenidosEsconder: t("contenidos.esconder"),
    contenidosCerrar: t("contenidos.cerrar"),
    cClasesLength:
      c.clases.length > 0 &&
      vista("Contenidos-1", {
        contenidosClases: t("contenidos.clases"),
        cClasesMap: c.clases.map((x) =>
          vista("Contenidos-2", {
            dataClase: x.id,
            dataPasos: x.pasos,
            clases: { actual: x.actual, "con-profundizar": x.profunda && !x.actual },
            href: x.href,
            ariaCurrent: x.actual ? "page" : undefined,
            xNumero: x.numero,
            xTitulo: x.titulo,
            xActual:
              x.actual &&
              pasos.length > 0 &&
              vista("Contenidos-3", {
                ariaLabel: t("contenidos.pasos"),
                pasosMap: pasos.map((p) =>
                  vista("Contenidos-4", { href: `#${p.id}`, pNumero: p.numero ?? "·", enLinea: enLinea(p.titulo) }),
                ),
              }),
          }),
        ),
      }),
    otrosLength:
      otros.length > 0 &&
      vista("Contenidos-5", {
        rotuloOtros: rotuloOtros,
        otrosMap: otros.map((x) =>
          vista("Contenidos-6", {
            clases: { actual: x.actual },
            href: x.href,
            ariaCurrent: x.actual ? "page" : undefined,
            xTitulo: x.titulo,
          }),
        ),
      }),
  });
}
