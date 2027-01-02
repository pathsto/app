import { vista } from "../modelo";

// El recorrido con el que sigue la persona, puesto en la página antes de dibujarla: el CSS (atajos.css) muestra lo del
// rápido o lo del completo, y un enlace directo no se corre. Sin JavaScript queda el completo. Al volver con el botón atrás,
// el navegador puede mostrar la página como estaba: si mientras tanto se cambió de recorrido, se carga de nuevo.
import { PREFIJO_RECORRIDO } from "../../../site/src/lib/lugar";
export default function producir(contexto, propiedades, slots = {}) {
  const { curso } = propiedades as { curso: string };
  return vista("RecorridoElegido", { valor: { clave: PREFIJO_RECORRIDO + curso } });
}
