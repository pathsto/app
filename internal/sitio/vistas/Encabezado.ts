import { vista } from "../modelo";

// El encabezado de todas las páginas: la marca (el sendero que se angosta hacia el sol y el nombre; lleva a la portada),
// Explorar (el buscador), el enlace a tu avance y los otros idiomas como enlaces cortos («EN»), que llevan a la misma
// página en ese idioma. Dónde estás lo dicen las migas de la página, no la cabecera: acá no se repite el tramo ni el camino.
// El enlace a tu avance (docs/llevar-avance.md) lleva a Mi avance, donde está todo: lo que hiciste, el alias, la llave y
// recuperar. Dice «Mi avance» o, si la persona puso un alias (lib/avisos.ts), el alias. Nunca la llave ni su nombre.
import { idiomas, prefijo } from "../../../site/src/lib/contenido";
import { traductor } from "../traductor";
import { MARCA } from "../../../site/src/lib/marca";
import { autonimo } from "../../../tools/idiomas.mjs";

interface Props {
  idioma: string;
  ruta: string;
}
export default function producir(contexto, propiedades, slots = {}) {
  const { idioma, ruta } = propiedades;
  const t = traductor(idioma);
  const inicio = `${prefijo(idioma)}/`;
  const avance = `${prefijo(idioma)}/mi-avance/`;
  const explorar = `${prefijo(idioma)}/explorar/`;
  const aca = (href: string) => ruta === href || `${ruta}/` === href;
  // Los otros idiomas: la ruta sin el prefijo del actual, con el de cada uno.
  const pref = prefijo(idioma);
  // La página de error no existe en otro idioma: el enlace lleva a la portada de ese idioma.
  const sinPrefijo = /^\/404(\.html|\/)?$/.test(ruta)
    ? "/"
    : pref && ruta.startsWith(pref)
      ? ruta.slice(pref.length) || "/"
      : ruta;
  const otros = idiomas().filter((i) => i !== idioma);
  return vista("Encabezado", {
    ariaLabel: t("encabezado.nav"),
    href: inicio,
    ariaLabel2: t("encabezado.inicio"),
    MARCA: MARCA,
    href4: explorar,
    ariaCurrent: aca(explorar) ? "page" : undefined,
    encabezadoExplorar: t("encabezado.explorar"),
    href7: avance,
    ariaCurrent8: aca(avance) ? "page" : undefined,
    dataTextos: JSON.stringify({ sinAlias: t("encabezado.avance"), conAlias: t("sesion.conAlias") }),
    encabezadoAvance: t("encabezado.avance"),
    valor: { conAlias: t("sesion.conAlias") },
    otrosMap: otros.map((i) =>
      vista("Encabezado-1", {
        href: `${prefijo(i)}${sinPrefijo}`,
        lang: i,
        hreflang: i,
        title: autonimo(i),
        ariaLabel: autonimo(i),
        iToUpperCase: i.toUpperCase(),
      }),
    ),
  });
}
