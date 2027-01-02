import { vista } from "../modelo";

// Una tarjeta de comparación con los dos resultados y un único control.
// Lo que no toca ver lleva hidden, así también se entiende si no carga la hoja; la hoja le guarda su lugar.
// Es una tarjeta más, que suma a las de texto y no reemplaza ninguna. Su lugar en la página, y cuándo aparece, los da
// [unidad].astro.
import { traductor } from "../traductor";
import { lineaSegura } from "../../../tools/linea.mjs";
import type { Comparacion } from "../../../site/src/lib/capsulas";

interface Props {
  datos: Comparacion;
  /** Único en la página. */
  id: string;
  idioma: string;
  /** Solo la primera de la página enlaza los estilos. */
  conEstilo: boolean;
}
export default function producir(contexto, propiedades, slots = {}) {
  // Con su enlace, y no con un import común, que la sumaría a la página de cualquier unidad.
  const hoja = contexto.hoja;
  const { datos, id, idioma, conEstilo } = propiedades;
  const t = traductor(idioma);
  const c = (k: string, vars?: Record<string, string | number>) => t(`comparacion.${k}`, vars);
  const k = (cual: keyof NonNullable<Comparacion["rotulos"]>) => datos.rotulos?.[cual] ?? c(cual);
  const PASOS = ["pedido", "accion", "estados", "veredicto"] as const;
  const resultados = datos.resultados.map((r, i) => ({ ...r, pasa: r.real.estado === datos.esperado.estado, fuera: i > 0 }));
  const veredicto = (pasa: boolean) => c(pasa ? "pasa" : "noPasa");
  const coincide = (pasa: boolean) => c(pasa ? "igual" : "distinto");
  const clase = (si: boolean) => (si ? "comp-si" : "comp-no");
  const icono = (si: boolean) => (si ? "M4 12.5 9.5 18 20 6.5" : "M6 6l12 12M18 6 6 18");
  return vista("Comparacion", {
    conEstilo: conEstilo && vista("Comparacion-1", { href: hoja }),
    ariaLabel: datos.titulo,
    PASOSMap: PASOS.map((p, i) =>
      vista("Comparacion-2", { hidden: i > 0, paso: c("paso", { n: i + 1, total: PASOS.length }), c: c(`pasos.${p}`) }),
    ),
    datosTextos: datos.textos?.pedido && vista("Comparacion-3", { lineaSegura: lineaSegura(datos.textos.pedido) }),
    k: k("pide"),
    lineaSegura: lineaSegura(datos.pide),
    valor: (["inicial", "esperado"] as const).map((x) =>
      vista("Comparacion-4", {
        k: k(x),
        valor: datos[x].estado,
        valor2: datos[x].texto && vista("Comparacion-5", { lineaSegura: lineaSegura(datos[x].texto!) }),
      }),
    ),
    datosTextos7: datos.textos?.accion && vista("Comparacion-6", { lineaSegura: lineaSegura(datos.textos.accion) }),
    k8: k("responde"),
    lineaSegura9: lineaSegura(datos.responde),
    resultadosMap: resultados.map((r) =>
      vista("Comparacion-7", {
        clases: ["comp-caja", "comp-marca", clase(r.actuo)],
        dataResultado: r.id,
        hidden: r.fuera,
        d: icono(r.actuo),
        k: k("hizo"),
        lineaSegura: lineaSegura(r.hizo),
      }),
    ),
    datosTextos11: datos.textos?.estados && vista("Comparacion-8", { lineaSegura: lineaSegura(datos.textos.estados) }),
    k12: k("esperado"),
    datosEsperadoEstado: datos.esperado.estado,
    datosEsperadoTexto: datos.esperado.texto && vista("Comparacion-9", { lineaSegura: lineaSegura(datos.esperado.texto) }),
    resultadosMap15: resultados.map((r) =>
      vista("Comparacion-10", {
        clases: ["comp-caja", clase(r.pasa)],
        dataResultado: r.id,
        hidden: r.fuera,
        k: k("real"),
        rRealEstado: r.real.estado,
        rRealTexto: r.real.texto && vista("Comparacion-11", { lineaSegura: lineaSegura(r.real.texto) }),
      }),
    ),
    resultadosMap16: resultados.map((r) =>
      vista("Comparacion-12", {
        clases: ["comp-coincide", clase(r.pasa)],
        dataResultado: r.id,
        hidden: r.fuera,
        rPasa: r.pasa ? "=" : "≠",
        coincide: coincide(r.pasa),
      }),
    ),
    datosTextos17: datos.textos?.veredicto && vista("Comparacion-13", { lineaSegura: lineaSegura(datos.textos.veredicto) }),
    k18: k("responde"),
    lineaSegura19: lineaSegura(datos.responde),
    k20: k("esperado"),
    datosEsperadoEstado21: datos.esperado.estado,
    k22: k("real"),
    resultadosMap23: resultados.map((r) =>
      vista("Comparacion-14", {
        dataResultado: r.id,
        hidden: r.fuera,
        rRealEstado: r.real.estado,
        clases: ["comp-chica", clase(r.pasa)],
        rPasa: r.pasa ? "=" : "≠",
        coincide: coincide(r.pasa),
      }),
    ),
    resultado: c("resultado"),
    resultadosMap25: resultados.map((r, i) =>
      vista("Comparacion-15", {
        name: `${id}-resultado`,
        value: r.id,
        checked: i === 0,
        dataAnuncio: `${k("real")}: ${r.real.estado}. ${coincide(r.pasa)}. ${veredicto(r.pasa)}`,
        rNombre: r.nombre,
      }),
    ),
    resultadosMap26: resultados.map((r) =>
      vista("Comparacion-16", {
        clases: ["comp-caja", clase(r.pasa)],
        dataResultado: r.id,
        hidden: r.fuera,
        d: icono(r.pasa),
        veredicto: veredicto(r.pasa),
        rPor_que: r.por_que && vista("Comparacion-17", { lineaSegura: lineaSegura(r.por_que) }),
      }),
    ),
    anterior: c("anterior"),
    dataVolver: c("volver"),
    siguiente: c("siguiente"),
  });
}
