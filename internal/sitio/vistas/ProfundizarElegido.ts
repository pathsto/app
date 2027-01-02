import { vista } from "../modelo";

// Si en este navegador están ocultas las clases para profundizar de un camino, lo dice antes de pintar: el CSS (gufa.css)
// muestra una versión u otra y la página no se corre. Sin `en`, vale para la página entera (<html>); con `en`, para el
// elemento de ese id (un camino en la portada). Si cambia en otra pestaña, o al volver con el botón atrás la página está como
// quedó, se pone al día y avisa con CAMBIO.
import { CAMBIO, PREFIJO_PROFUNDIZAR } from "../../../site/src/lib/niveles";
interface Props {
  camino: string;
  en?: string;
}
export default function producir(contexto, propiedades, slots = {}) {
  const { camino, en } = propiedades;
  return vista("ProfundizarElegido", { valor: { clave: PREFIJO_PROFUNDIZAR + camino, cambio: CAMBIO, en: en ?? null } });
}
