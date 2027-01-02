import { vista } from "../modelo";

// «Mostrar las clases para profundizar»: ver u ocultar las clases para profundizar de un camino (docs/formato.md). Está en la página del
// camino y en la de cada tramo que tiene alguna, y es una sola elección para todo el camino. Sin JavaScript se ven todas y el
// control no aparece.
import { traductor } from "../traductor";
interface Props {
  idioma: string;
  camino: string;
  /** Cuántas hay en la página: las del camino o las del tramo. */
  n: number;
  donde: "camino" | "tramo";
}
export default function producir(contexto, propiedades, slots = {}) {
  const { idioma, camino, n, donde } = propiedades;
  const t = traductor(idioma);
  return vista("FiltroProfundizar", {
    dataCamino: camino,
    dataSeVen: t("profundizar.seVen"),
    dataNoSeVen: t("profundizar.noSeVen"),
    profundizarMostrar: t("profundizar.mostrar"),
    t: t(`profundizar.${donde}`, { n }),
    profundizarNota: t("profundizar.nota"),
  });
}
