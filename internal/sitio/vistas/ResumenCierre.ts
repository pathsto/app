import { vista } from "../modelo";

// Lo que hay que saber de un cierre antes de empezarlo: cuánto lleva, que alcanza con uno y un dato de su ficha.
import { textosDe, type CapsulaDelPlan, type Curso } from "../../../site/src/lib/capsulas";
import { duracion } from "../../../site/src/lib/recorrido";

interface Props {
  curso: Curso;
  idioma: string;
  parte: CapsulaDelPlan;
  /** Por qué alcanza con uno, en cada recorrido. */
  notas: { texto?: string; class?: string }[];
  campo: "elegilo_si" | "requisitos";
}
export default function producir(contexto, propiedades, slots = {}) {
  const { curso, idioma, parte, notas, campo } = propiedades;
  const t = textosDe(curso, idioma);
  const { minutos, ficha } = parte.leccion!;
  return vista("ResumenCierre", {
    duracion: duracion(minutos),
    notasMap: notas.map((n) => vista("ResumenCierre-1", { clases: ["gufa-nota", n.class], nTexto: n.texto })),
    ficha: ficha?.[campo] && vista("ResumenCierre-2", { t: t(`lecciones.${campo}`), valor: ficha[campo] }),
  });
}
