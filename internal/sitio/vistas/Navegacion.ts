import { vista } from "../modelo";

// Debajo del encabezado, en las páginas de una carrera: dónde estás (la carrera y la materia, como enlaces) y, plegadas,
// las otras páginas de la materia (su programa, sus clases, sus desafíos y su evaluación) o, en el
// mapa de la carrera, sus materias por paso. Lo arma src/lib/barra.ts con el índice de la carrera: no repite el árbol de
// todas las carreras en cada página. Se abre sin JavaScript (<details>). En una clase o un desafío, en lugar de esa lista
// va el botón «Contenidos», que abre la barra de contenidos de la materia (internal/sitio/plantillas/Contenidos.html). Es un enlace
// a la barra desde el HTML, así su lugar está reservado antes de que cargue el JS; con JS abre el panel.
import { traductor } from "../traductor";
import type { Entrada, Grupo } from "../../../site/src/lib/barra";
import Migas from "./Migas";

interface Props {
  idioma: string;
  barra: Entrada[];
  caja: string;
  /** La página tiene barra de contenidos: va su botón en lugar de la lista plegada. */
  conContenidos?: boolean;
}
export default function producir(contexto, propiedades, slots = {}) {
  const { idioma, barra, caja, conContenidos = false } = propiedades;
  const t = traductor(idioma);
  const carrera = barra.find((e): e is Grupo => e.type === "group");
  if (!carrera) return;
  const presentacion = carrera.entries.find((e) => e.type === "link")!;
  const materia = carrera.entries.find(
    (e): e is Grupo => e.type === "group" && e.entries.some((x) => x.type === "link" && x.label === t("barra.programa")),
  );
  const programa = materia?.entries.find((e) => e.type === "link");
  // El camino y el tramo ya son índices. La bibliografía solo necesita las migas de vuelta.
  if (presentacion.type === "link" && presentacion.isCurrent) return;
  const enTramo = programa?.type === "link" && programa.isCurrent;
  const enBibliografia = materia && contexto.url.pathname.endsWith("/bibliografia/");
  const migas = [
    { texto: carrera.label, href: presentacion.type === "link" ? presentacion.href : undefined },
    ...(materia && !enTramo ? [{ texto: materia.label, href: programa?.type === "link" ? programa.href : undefined }] : []),
  ];
  const titulo = materia ? t("navegacion.materia") : t("navegacion.carrera");
  const lista = materia ? materia.entries : carrera.entries;
  const abierta = (e: Entrada): boolean => (e.type === "link" ? e.isCurrent : e.entries.some(abierta));
  return vista("Navegacion", {
    clases: ["gufa-navegacion", caja],
    Migas: Migas(contexto, { idioma: idioma, migas: migas }, {}),
    conContenidos: conContenidos
      ? vista("Navegacion-1", { contenidosBoton: t("contenidos.boton") })
      : !enTramo &&
        !enBibliografia &&
        vista("Navegacion-2", {
          titulo: titulo,
          listaMap: lista.map((e) =>
            e.type === "link"
              ? vista("Navegacion-3", {
                  class: e.profunda && !e.isCurrent ? "con-profundizar" : undefined,
                  href: e.href,
                  ariaCurrent: e.isCurrent ? "page" : undefined,
                  eLabel: e.label,
                })
              : vista("Navegacion-4", {
                  eLabel: e.label,
                  eEntriesMap: e.entries.map((x) =>
                    x.type === "link"
                      ? vista("Navegacion-5", {
                          href: x.href,
                          ariaCurrent: x.isCurrent ? "page" : undefined,
                          xLabel: x.label,
                        })
                      : null,
                  ),
                }),
          ),
          materia:
            materia &&
            presentacion.type === "link" &&
            vista("Navegacion-6", {
              href: presentacion.href,
              navegacionVerCarrera: t("navegacion.verCarrera", { carrera: carrera.label }),
            }),
        }),
  });
}
