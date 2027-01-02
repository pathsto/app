import { vista } from "../modelo";

// Dónde estás: los niveles de arriba, como enlaces, y la página actual si va. El mismo lugar y el mismo aspecto en un
// camino (Navegacion.astro) y en un atajo (Pagina.astro, migas). El estilo está en Navegacion.astro.
import { traductor } from "../traductor";

export interface Miga {
  texto: string;
  /** Sin dirección, es la página actual. */
  href?: string;
}
interface Props {
  idioma: string;
  migas: Miga[];
}
export default function producir(contexto, propiedades, slots = {}) {
  const { idioma, migas } = propiedades;
  const t = traductor(idioma);
  return vista("Migas", {
    ariaLabel: t("navegacion.migas"),
    migasMap: migas.map((m) =>
      vista("Migas-1", {
        mHref: m.href ? vista("Migas-2", { href: m.href, mTexto: m.texto }) : vista("Migas-3", { mTexto: m.texto }),
      }),
    ),
  });
}
