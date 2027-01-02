import { vista } from "../modelo";

// El botón que vuelve a mostrar las clases para profundizar de un camino, donde hay algo oculto. `foco`: a dónde va el foco,
// porque el botón desaparece.
import { traductor } from "../traductor";
interface Props {
  idioma: string;
  camino: string;
  foco: string;
}
export default function producir(contexto, propiedades, slots = {}) {
  const { idioma, camino, foco } = propiedades;
  return vista("MostrarProfundizar", {
    dataMostrar: camino,
    dataFoco: foco,
    traductor: traductor(idioma)("profundizar.mostrar"),
  });
}
