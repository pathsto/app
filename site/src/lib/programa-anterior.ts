// El aviso de un tramo aprobado al que después se le sumó una clase o una evaluación, o le pasó una clase a esencial (terminado.ts). El corto va en la
// página del camino y en el cuadrado de Mi avance; el largo, en la lista de Mi avance, con cada cosa nombrada y su enlace.
// Todos los textos están en avance.anterior, en src/textos/.
import type { ProgramaAnterior } from "./terminado.ts";
import type { T } from "./traductor.ts";

interface Clase {
  numero: number;
  titulo?: string;
}

/** «Aprobado · Se sumó 1 clase nueva». null si no queda nada que avisar. */
export function avisoCorto(t: T, a: ProgramaAnterior | undefined): string | null {
  const [viejas, nuevas] = [a?.esenciales.length ?? 0, a?.nuevas.length ?? 0];
  if (a?.evaluacion) return t(`avance.anterior.corto.${viejas || nuevas ? "cambios" : "evaluacion"}`);
  if (!viejas && !nuevas) return null;
  return viejas && nuevas ? t("avance.anterior.corto.mezcla", { n: viejas + nuevas }) : viejas ? t("avance.anterior.corto.esenciales", { n: viejas }) : t("avance.anterior.corto.nuevas", { n: nuevas });
}

/** Si no cambió nada que avisar: cuándo terminó lo que pedía y, si le quedan clases sin hacer, que puede hacerlas cuando quiera. */
export function sinAviso(t: T, a: ProgramaAnterior, fecha: string): string {
  const quedan = !a.quedan ? "" : ` ${a.pedia === 1 ? t("avance.largo.terminadaUnaQuedan", { n: a.quedan }) : t("avance.largo.terminadaQuedan")}`;
  return t("avance.largo.terminadaAntes", { fecha, n: a.pedia }) + quedan;
}

/** El aviso largo en partes: texto suelto, o lo que dice un enlace y a qué clase va. Sin clase, va a la evaluación. */
export function avisoLargo<C extends Clase>(t: T, a: ProgramaAnterior<C>, fecha: string): (string | { texto: string; clase?: C })[] {
  const partes: (string | { texto: string; clase?: C })[] = [t("avance.anterior.largo.aprobado", { fecha, n: a.pedia })];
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
  oracion(a.esenciales.length ? "ademas" : "nuevas", a.nuevas);
  const n = a.esenciales.length + a.nuevas.length;
  if (n) partes.push(` ${t(`avance.anterior.largo.${a.evaluacion ? "conviene" : "motivo"}`, { n })}`);
  if (a.evaluacion) {
    const [antes, despues] = t(`avance.anterior.largo.${n ? "tambienEvaluacion" : "evaluacion"}`, { n, evaluacion: "\n" }).split("\n");
    partes.push(` ${antes}`, { texto: t("avance.anterior.largo.enlaceEvaluacion") }, despues);
  }
  return partes;
}
