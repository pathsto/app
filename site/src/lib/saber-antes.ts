// «Qué conviene saber antes» en HTML (docs/formato.md), para components/SaberAntes.astro. No importa textos.ts (usa
// import.meta.glob de Vite): recibe el traductor, así node --test la puede importar.
import { enLinea } from "./en-linea.ts";
import { enLista, type T } from "./traductor.ts";

/** Una correlativa de un tramo o de una clase (la misma forma que Correlativa en contenido.ts). */
export interface Correlativa {
  titulo: string;
  href?: string;
  entender?: string[];
}
export type EstiloSaberAntes = "linea" | "plegable" | "objetivos";

/**
 * Las cosas para saber antes, cada una en HTML: lo escrito (saber_antes), o una por correlativa con su «qué vas a
 * entender» y las demás juntas en «lo que se ve en …». Vacío: no hay nada para decir.
 */
export function cosasParaSaber(t: T, idioma: string, escrito: string[], correlativas: Correlativa[], estilo: EstiloSaberAntes): string[] {
  const escapar = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const enlace = (c: Correlativa) => (c.href ? `<a href="${escapar(c.href)}">${escapar(c.titulo)}</a>` : escapar(c.titulo));
  // Cada cosa para saber, en HTML: lo escrito, o una por correlativa con su «qué vas a entender», y las demás juntas. Los
  // títulos van entre comillas, porque muchos tienen dos puntos («Contar renglones: una clase de ejemplo»): en la línea, lo
  // que se entiende va entre paréntesis; en la lista, después de dos puntos.
  const cita = (c: Correlativa) => t("preguntas.cita", { t: enlace(c) });
  // «Qué cuenta wc -l…» → «qué cuenta wc -l…» dentro de la frase; una sigla («TCP…») queda como está.
  const minuscula = (x: string) => (/^\p{Lu}\p{Ll}/u.test(x) ? x.charAt(0).toLocaleLowerCase(idioma) + x.slice(1) : x);
  // En la línea de la clase, con más de dos correlativas van solo sus títulos enlazados: el detalle quedaría en un párrafo
  // (el de cada una está en su página y en la del tramo). Con una o dos, cada título con su «qué vas a entender».
  const soloTitulos = estilo === "linea" && correlativas.length > 2;
  const conEntender = soloTitulos ? [] : correlativas.filter((c) => c.entender?.length);
  const sinEntender = soloTitulos ? correlativas : correlativas.filter((c) => !c.entender?.length);
  const loQueSeVe = sinEntender.length ? [t("preguntas.loQueSeVe", { lista: enLista(idioma, sinEntender.map(cita)) })] : [];
  // Sin el signo final de cada frase, para que al unirlas no quede «sin permiso.; por qué».
  const sinFinal = (x: string) => x.trim().replace(/[.;:,]+$/u, "");
  const entendido = (c: Correlativa) => c.entender!.map((x) => enLinea(minuscula(sinFinal(x)))).join("; ");
  const cosas = escrito.length
    ? escrito.map((x) => enLinea(estilo === "linea" ? sinFinal(x) : x))
    : estilo === "linea"
      ? [...conEntender.map((c) => `${cita(c)} (${entendido(c)})`), ...loQueSeVe]
      : [...conEntender.map((c) => `${cita(c)}: ${entendido(c)}`), ...loQueSeVe];
  return cosas;
}

/** La línea de la clase: «Antes de empezar: …», con un solo punto al final. */
export const unaLinea = (cosas: string[]) => {
  const x = cosas.join("; ");
  return /[.!?…]$/.test(x) ? x : `${x}.`;
};
