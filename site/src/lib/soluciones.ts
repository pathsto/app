// Las soluciones de una clase (la de la práctica con entrega y la del error plantado) van cada una en su propia página
// estática, …/tramos/<tramo>/<clase>/solucion/<paso>/, y no dentro de la clase: no se ven hasta entregar, y en una clase
// larga eran casi la cuarta parte de la página. La clase deja en su lugar un enlace a esa página, que el navegador
// precarga cuando está libre y mete en la clase todavía oculta (lib/clase.ts): al entregar se ve igual que antes, también
// si después se cortó la señal. Sin JS o si no se pudo traer, queda el enlace.
import { urlEn, type Clase, type Materia, type Paso } from "./contenido";

/** Los pasos de la clase que tienen solución en su propia página. */
export const pasosConSolucion = (clase: Clase): Paso[] =>
  clase.pasos.filter((p) => typeof p.solucion === "string" && (p.tipo === "error_plantado" || (p.tipo === "practica" && p.entrega === true)));

/** La dirección de la página con la solución de un paso. */
export const urlSolucion = (idioma: string, materia: Materia, clase: Clase, paso: Paso) =>
  urlEn(idioma)(materia.carrera, "tramos", materia.id, clase.id.split("/")[1], "solucion", paso.id);

