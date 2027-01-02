import { vista } from "../modelo";

// Una parte en el plan de un atajo: su título, sus secciones y, en un atajo con lecciones, qué tipo es, sus minutos y su ficha.
import {
  textosDe,
  idCapsula,
  seccionesDe,
  urlParte,
  type CapsulaDelPlan,
  type Curso,
  type Unidad,
  type leccionesDe,
} from "../../../site/src/lib/capsulas";
import { duracion } from "../../../site/src/lib/recorrido";

interface Props {
  curso: Curso;
  unidad: Unidad;
  parte: CapsulaDelPlan;
  idioma: string;
  lecciones: ReturnType<typeof leccionesDe>;
  conPreguntas: boolean;
}
export default function producir(contexto, propiedades, slots = {}) {
  const { curso, unidad, parte: k, idioma, lecciones, conPreguntas } = propiedades;
  const t = textosDe(curso, idioma);
  const tipo = k.optativa ? [t("lecciones.optativa"), t("lecciones.salteable")] : [];
  if (k.leccion) tipo.push(duracion(k.leccion.minutos));
  // En el rápido, el cierre que le toca no se elige.
  const eleccion = k.grupo && t("lecciones.eleccion") + (tipo.length ? " · " : "");
  const fuera = !k.leccion?.rapida && curso.unidades.some((u) => u.capsulas.some((x) => x.leccion?.rapida));
  const ficha = (["elegilo_si", "requisitos", "para_que"] as const).filter((campo) => k.leccion?.ficha?.[campo]);
  // El título ya enlaza la lectura: las subsecciones muestran solo destinos distintos (práctica y de memoria), sin solución.
  const subsecciones = seccionesDe(lecciones, k.numero, conPreguntas).filter((s) => s !== "lectura" && s !== "solucion");
  return vista("FilaAtajo", {
    dataId: idCapsula(unidad, k),
    dataFuera: fuera ? "" : undefined,
    kGrupo: k.grupo ? "•" : (k.posicion ?? k.numero),
    href: urlParte(idioma, curso, unidad, k),
    kTitulo: k.titulo,
    atajosLeida: t("atajos.leida"),
    valor:
      (tipo.length > 0 || eleccion) &&
      vista("FilaAtajo-1", {
        eleccion: eleccion && vista("FilaAtajo-2", { eleccion: eleccion }),
        tipoJoin: tipo.join(" · "),
      }),
    fuera: fuera && vista("FilaAtajo-3", { recorridosFuera: t("recorridos.fuera") }),
    atajosAca: t("atajos.aca"),
    fichaLength:
      ficha.length > 0 &&
      vista("FilaAtajo-4", {
        fichaMap: ficha.map((campo) =>
          vista("FilaAtajo-5", { t: t(`lecciones.${campo}`), valor: k.leccion!.ficha![campo] }),
        ),
      }),
    subseccionesLength:
      subsecciones.length > 0 &&
      vista("FilaAtajo-6", {
        subseccionesMap: subsecciones.map((s) =>
          vista("FilaAtajo-7", {
            href: urlParte(idioma, curso, unidad, k, s),
            dataSeccion: s,
            ariaLabel: `${t(`atajos.secciones.${s}`)}: ${k.titulo}`,
            t: t(`atajos.secciones.${s}`),
          }),
        ),
      }),
  });
}
