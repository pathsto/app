import { vista } from "../modelo";

// El siguiente paso de un atajo: el mismo componente al final de cada sección, de cada parte y de la unidad. De la práctica
// se sigue por el plegable de la solución, que está ahí mismo. Dice a dónde
// lleva; la flecha, si es más abajo en la misma página (↓) o en otra (→).
import { traductor } from "../traductor";

interface Props {
  idioma: string;
  href: string;
  /** A dónde lleva: el nombre de la sección, de la parte o de la unidad. */
  que: string;
  class?: string;
  /** Si lleva a un cierre: los de cada grupo y a dónde se va por él, y lo que dice con uno hecho de cada uno (el plan). */
  hecho?: { grupos: { ids: string[]; href: string; que: string }[]; que: string };
}
export default function producir(contexto, propiedades, slots = {}) {
  const { idioma, href, que, class: clase, hecho } = propiedades;
  return vista("Seguir", {
    clases: ["seguir", clase],
    href: href,
    dataCierres: hecho && JSON.stringify(hecho.grupos),
    dataHecho: hecho?.que,
    traductor: traductor(idioma)("capsulas.siguiente"),
    que: que,
    hrefStartsWith: href.startsWith("#") ? "↓" : "→",
  });
}
