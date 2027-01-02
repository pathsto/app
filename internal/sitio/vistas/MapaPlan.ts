import { vista } from "../modelo";

// El plan de una carrera de un vistazo: una columna por paso y un cuadrado por materia.
// Sin `avance` (la portada): cada cuadrado está lleno si la materia ya tiene clases para cursar, con borde de color si
// tiene programa armado y solo con borde si está en el plan. Sale de carrera.json y de las carpetas del repo en el build.
// El dibujo es decorativo: lo que dice está escrito en la leyenda y en la tarjeta de la carrera.
// Con `avance` (Mi avance): cada cuadrado es un enlace a su materia, pintado más fuerte cuanto más avanzó quien estudia
// (cinco niveles), con borde lleno si ya la puede cursar y candado si le falta una correlativa. Lo pone el navegador
// (internal/sitio/plantillas/mi-avance.html), que cambia la clase, el ícono y el aria-label de cada uno.
// En una caja angosta, cada paso pasa a ser una fila, para que la página no se desplace de costado.
import { clasesDelPlan, enOrden, type PlanDeCarrera } from "../../../site/src/lib/indice";
import type { MateriaDelPlan } from "../../../site/src/lib/avance";

interface Props {
  carrera: PlanDeCarrera;
  idioma: string;
  /** "Paso 1": el rótulo de la primera y la última columna (o de cada fila, con avance). */
  paso: (n: number) => string;
  /** El plan con sus enlaces, para Mi avance. */
  avance?: { plan: MateriaDelPlan[]; etiqueta: (m: MateriaDelPlan) => string };
}
export default function producir(contexto, propiedades, slots = {}) {
  const { carrera, idioma, paso, avance } = propiedades;
  const conMaterial = new Set(carrera.materias.filter((m) => m.conMaterial).map((m) => m.id));
  const conClases = new Set(clasesDelPlan(carrera, idioma).map((c) => c.materia));
  const pasos = [...new Set(carrera.materias.map((m) => m.paso))].sort((a, b) => a - b);
  const estado = (id: string) => (conClases.has(id) ? "clases" : conMaterial.has(id) ? "material" : "plan");
  const ORDEN = { clases: 0, material: 1, plan: 2 };
  // En cada columna, de abajo hacia arriba: lo que se puede cursar, lo que tiene programa y lo que está en el plan.
  const delPaso = (p: number) =>
    carrera.materias.filter((m) => m.paso === p).sort((a, b) => ORDEN[estado(a.id)] - ORDEN[estado(b.id)]);
  // Con avance, en el orden del plan: de abajo hacia arriba en columnas, de izquierda a derecha en filas.
  const planDelPaso = (p: number) => enOrden(avance!.plan.filter((m) => m.paso === p));
  return vista("MapaPlan", {
    avance: avance
      ? vista("MapaPlan-1", {
          style: `--pasos: ${pasos.length}`,
          pasosMap: pasos.map((p) =>
            vista("MapaPlan-2", {
              ariaLabel: paso(p),
              paso: paso(p),
              p: p,
              planDelPaso: planDelPaso(p).map((m) =>
                vista("MapaPlan-3", {
                  href: m.href,
                  dataId: m.id,
                  ariaLabel: avance.etiqueta(m),
                  title: avance.etiqueta(m),
                }),
              ),
            }),
          ),
        })
      : vista("MapaPlan-4", {
          style: `--pasos: ${pasos.length}`,
          pasosMap: pasos.map((p) =>
            vista("MapaPlan-5", {
              delPaso: delPaso(p).map((m) => vista("MapaPlan-6", { class: `gufa-cuadro ${estado(m.id)}`, title: m.titulo })),
            }),
          ),
          paso: paso(pasos[0]),
          paso3: paso(pasos.at(-1)!),
        }),
  });
}
