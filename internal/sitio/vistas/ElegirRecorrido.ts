import { vista } from "../modelo";

// Para elegir entre el recorrido completo y el rápido, antes de las etapas del plan. Las horas, las lecciones y el cierre
// salen del plan; para quién es el rápido, de nota_rapida. Necesita JavaScript: sin él, el atajo es el completo.
import { textosDe, type Curso } from "../../../site/src/lib/capsulas";
import { cuenta, enElRapido, minutosDelPlan, type ParteDelPlan } from "../../../site/src/lib/plan-atajo";
import { redondear } from "../../../site/src/lib/recorrido";

interface Props {
  curso: Curso;
  idioma: string;
  partes: ParteDelPlan[];
}
export default function producir(contexto, propiedades, slots = {}) {
  const { curso, idioma, partes } = propiedades;
  const t = textosDe(curso, idioma);
  const dura = (min: number) =>
    min < 60 ? t("recorridos.minutos", { n: redondear(min) }) : t("recorridos.horas", { n: Math.round(min / 60) });
  const de = (suyas: ParteDelPlan[]) => ({
    n: cuenta(suyas, new Set()).total,
    tiempo: dura(minutosDelPlan(suyas).paraTerminar),
  });
  const completo = de(partes);
  const rapido = de(enElRapido(partes));
  const optativas = partes.filter((p) => p.optativa).length;
  // Con un solo cierre en el rápido, su nombre corto dentro de la oración: «Cierre con código · …» es «con el cierre con código».
  // Sin «·» ni «:» no hay nombre corto, y no se nombra.
  const cierres = curso.unidades.flatMap((u) => u.capsulas.filter((k) => k.grupo && k.leccion?.rapida));
  const [corto, resto] = cierres.length === 1 ? cierres[0].titulo.split(/\s*[·:]/) : [];
  const lecciones = t("recorridos.lecciones", { n: rapido.n });
  const opciones = [
    {
      valor: "completo",
      titulo: t("recorridos.completo", completo),
      detalle: [
        t(cierres.length ? "recorridos.conCierre" : "recorridos.lecciones", completo) + ".",
        optativas > 0 && t("recorridos.optativas", { n: optativas }),
      ],
    },
    {
      valor: "rapido",
      titulo: t("recorridos.rapido", rapido),
      detalle: [
        curso.nota_rapida,
        `${t("recorridos.mismoOrden", { lecciones })}${corto && resto !== undefined ? t("recorridos.termina", { cierre: corto[0].toLowerCase() + corto.slice(1) }) : ""}.`,
      ],
    },
  ];
  return vista("ElegirRecorrido", {
    recorridosTitulo: t("recorridos.titulo"),
    opcionesMap: opciones.map(({ valor, titulo, detalle }) =>
      vista("ElegirRecorrido-1", {
        value: valor,
        checked: valor === "completo",
        titulo: titulo,
        detalleFilter: detalle.filter(Boolean).join(" "),
      }),
    ),
    recorridosNota: t("recorridos.nota"),
    dataAviso: JSON.stringify({ completo: t("recorridos.ahoraCompleto"), rapido: t("recorridos.ahoraRapido") }),
  });
}
