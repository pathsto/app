import { vista } from "../modelo";

// Dónde estás en un atajo, en una unidad o en su repaso: el enlace al plan, la sección que se está leyendo y los
// contenidos de la unidad (sus partes y, bajo la actual, sus secciones). Es un solo <nav>: desde 80rem, un riel a la
// izquierda; más angosto, un hilo fijo arriba, con los contenidos en un panel que abre el botón (popover, también sin JS).
// Lo mantiene al día lib/atajo-cliente.ts; sin JS se ven las secciones de todas las partes y ninguna resaltada.
import { textosDe, type Curso } from "../../../site/src/lib/capsulas";
import { SUFIJO, type Seccion } from "../../../site/src/lib/lugar";

export interface ParteAtajo {
  id: string;
  numero: number;
  titulo: string;
  ancla: string;
  /** Si tiene su propia página, su dirección: acá va sin secciones. */
  href?: string;
  secciones: Seccion[];
}
interface Props {
  curso: Curso;
  idioma: string;
  /** El atajo y la dirección de su plan. */
  titulo: string;
  plan: string;
  /** Lo que dice el hilo mientras no se está en ninguna sección. */
  aca: string;
  /** Las partes de la unidad; sin ellas (el repaso), no hay contenidos. */
  partes?: ParteAtajo[];
  /** «Unidad 2 de 3», arriba de los contenidos. */
  rotulo?: string;
  /** Cuántas partes leyó. En la página de una sola parte no va. */
  conAvance?: boolean;
}
export default function producir(contexto, propiedades, slots = {}) {
  const { curso, idioma, titulo, plan, aca, partes = [], rotulo, conAvance = true } = propiedades;
  const t = textosDe(curso, idioma);
  return vista("RecorridoAtajo", {
    ariaLabel: t(partes.length ? "atajos.contenidos" : "atajos.plan"),
    href: plan,
    atajosPlan: t("atajos.plan"),
    atajosPlanDe: t("atajos.planDe", { titulo }),
    dataComienzo: aca,
    aca: aca,
    partesLength:
      partes.length > 0 &&
      vista("RecorridoAtajo-1", {
        contenidosBoton: t("contenidos.boton"),
        rotulo: rotulo && vista("RecorridoAtajo-2", { rotulo: rotulo }),
        partesMap: partes.map((p) =>
          vista("RecorridoAtajo-3", {
            dataParte: p.id,
            href: p.href ?? `#${p.ancla}`,
            pNumero: p.numero,
            pTitulo: p.titulo,
            atajosLeida: t("atajos.leida"),
            valor:
              !p.href &&
              vista("RecorridoAtajo-4", {
                pSeccionesMap: p.secciones.map((s) =>
                  vista("RecorridoAtajo-5", {
                    href: `#${p.ancla}${SUFIJO[s]}`,
                    dataSeccion: s,
                    t: t(`atajos.secciones.${s}`),
                  }),
                ),
              }),
          }),
        ),
        conAvance:
          conAvance &&
          vista("RecorridoAtajo-6", {
            max: partes.length,
            ariaLabel: t("capsulas.progresoNombre"),
            capsulasProgreso: t("capsulas.progreso", { n: 0, total: partes.length }),
          }),
      }),
  });
}
