// Por qué sección de un atajo iba la persona, para que el plan ofrezca seguir desde ahí. Es una comodidad de este
// navegador, no avance: va en una clave propia, sin «:» (como gufa-llave), así no viaja con «Llevar mi avance» ni cambia
// lo que cuenta como leído, que sigue en gufa:<atajo>:<unidad>/<NN>.
export const SECCIONES = ["lectura", "practica", "solucion", "memoria"] as const;
export type Seccion = (typeof SECCIONES)[number];
export interface Lugar {
  /** La parte: <unidad>/<NN>, como en el avance. */
  id: string;
  seccion: Seccion;
}

/** Lo que se agrega al ancla de una parte (c-NN) para llegar a cada una de sus secciones. */
export const SUFIJO: Record<Seccion, string> = { lectura: "", practica: "-practica", solucion: "-solucion", memoria: "-pregunta-1" };

/** El comienzo de la clave; «Salir de este dispositivo» las borra. */
export const PREFIJO_LUGAR = "gufa-lugar-";
const clave = (curso: string) => PREFIJO_LUGAR + curso;

/** Lo guardado, o null si no hay nada o no tiene la forma esperada. */
export function leerLugar(texto: string | null): Lugar | null {
  try {
    const x = JSON.parse(texto ?? "null");
    return x && typeof x.id === "string" && SECCIONES.includes(x.seccion) ? { id: x.id, seccion: x.seccion } : null;
  } catch {
    return null;
  }
}

export function lugarGuardado(curso: string): Lugar | null {
  try {
    return leerLugar(localStorage.getItem(clave(curso)));
  } catch {
    return null;
  }
}

export function guardarLugar(curso: string, lugar: Lugar) {
  try {
    localStorage.setItem(clave(curso), JSON.stringify(lugar));
  } catch {
    // Sin localStorage, el plan ofrece la primera parte sin leer.
  }
}

/** Por dónde seguir: donde quedó, si esa parte sigue sin leer; si no, el comienzo de la primera sin leer. null si leyó todo. */
export function porDondeSeguir(orden: { id: string }[], estaLeida: (id: string) => boolean, lugar: Lugar | null): Lugar | null {
  if (lugar && orden.some((x) => x.id === lugar.id) && !estaLeida(lugar.id)) return lugar;
  const sigue = orden.find((x) => !estaLeida(x.id));
  return sigue ? { id: sigue.id, seccion: "lectura" } : null;
}
