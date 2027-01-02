import { vista } from "../modelo";

// El foro de un tramo o de una clase (docs/foro.md): un plegable al final de la página, cerrado. Hasta que alguien lo abre
// no se pide nada a la API ni se baja el código del foro (lib/foro-cliente.ts): la página pesa casi lo mismo. Con
// #foro en la dirección se abre solo (lo usa el enlace de una clase a la conversación del tramo).
// Leer no pide nada; escribir pide la llave de «Llevar mi avance». Cada idioma tiene su conversación. Sin JS, una línea.
import { traductor } from "../traductor";
import { hiloDe } from "../../../site/src/lib/foro";

interface Props {
  idioma: string;
  /** El ámbito del tramo: el de la carrera o, en un tramo común, el de su base (como el avance). */
  ambito: string;
  materia: string;
  /** El número de la clase («01»). Sin él, la conversación es la del tramo. */
  clase?: string;
  /** En una clase, el enlace a la conversación del tramo. */
  hrefTramo?: string;
}
export default function producir(contexto, propiedades, slots = {}) {
  const { idioma, ambito, materia, clase, hrefTramo } = propiedades;
  const t = traductor(idioma);
  const hilo = hiloDe(idioma, ambito, materia, clase);
  return vista("Foro", {
    dataHilo: hilo,
    t: t(clase ? "foro.tituloClase" : "foro.tituloTramo"),
    t2: t(clase ? "foro.introClase" : "foro.introTramo"),
    hrefTramo: hrefTramo && vista("Foro-1", { href: `${hrefTramo}#foro`, foroIrAlTramo: t("foro.irAlTramo") }),
    foroSinJs: t("foro.sinJs"),
  });
}
