// El aviso de un tramo aprobado al que después se le sumó una clase o le pasó una a esencial (terminado.ts). El corto va en la
// página del camino y en el cuadrado de Mi avance; el largo, en la lista de Mi avance, con cada clase nombrada y su enlace.
// Todos los textos están en avance.anterior, en src/textos/.
import type { ProgramaAnterior } from "./terminado.ts";
import type { T } from "./traductor.ts";

interface Clase {
  numero: number;
  titulo?: string;
}

/** «Aprobado · Se sumó 1 clase nueva». null si no le queda ninguna. */
export function avisoCorto(t: T, a: ProgramaAnterior | undefined): string | null {
  const [viejas, nuevas] = [a?.esenciales.length ?? 0, a?.nuevas.length ?? 0];
  if (!viejas && !nuevas) return null;
  return viejas && nuevas ? t("avance.anterior.corto.mezcla", { n: viejas + nuevas }) : viejas ? t("avance.anterior.corto.esenciales", { n: viejas }) : t("avance.anterior.corto.nuevas", { n: nuevas });
}

/** El aviso largo en partes: texto suelto, o una clase con lo que dice su enlace. */
export function avisoLargo<C extends Clase>(t: T, a: ProgramaAnterior<C>, fecha: string): (string | { texto: string; clase: C })[] {
  const partes: (string | { texto: string; clase: C })[] = [t("avance.anterior.largo.aprobado", { fecha })];
  const oracion = (clave: string, clases: C[]) => {
    if (!clases.length) return;
    // Cada clase va entre comas («la clase 3, «Título», pasó…»). La última sobra antes de un punto.
    const [antes, despues] = t(`avance.anterior.largo.${clave}`, { n: clases.length, clases: "\n" }).split("\n");
    partes.push(` ${antes}`);
    clases.forEach((clase, i) => {
      const texto = t("avance.anterior.largo.clase", { n: clase.numero, t: clase.titulo ?? "" });
      partes.push({ texto: !antes && !i ? `${texto[0].toLocaleUpperCase(t.idioma)}${texto.slice(1)}` : texto, clase });
      if (i < clases.length - 1) partes.push(i === clases.length - 2 ? `, ${t("avance.anterior.largo.y")} ` : ", ");
    });
    partes.push(despues.startsWith(".") ? despues : `,${despues}`);
  };
  oracion("esenciales", a.esenciales);
  oracion("nuevas", a.nuevas);
  partes.push(` ${t("avance.anterior.largo.motivo", { n: a.esenciales.length + a.nuevas.length })}`);
  return partes;
}
