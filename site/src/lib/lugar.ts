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

/** Con qué recorrido sigue un atajo: «rapido» o, sin nada, el completo. Tampoco viaja, y «Salir de este dispositivo» lo borra. */
export const PREFIJO_RECORRIDO = "gufa-recorrido-";
/** El recorrido activo de la página: lo pone RecorridoElegido.astro antes de dibujarla. */
export const enRapido = () => document.documentElement.dataset.recorrido === "rapido";
/** El que quedó guardado en este navegador. Sin localStorage, el que se ve. */
export function rapidoGuardado(curso: string): boolean {
  try {
    return localStorage.getItem(PREFIJO_RECORRIDO + curso) === "rapido";
  } catch {
    return enRapido();
  }
}
export function elegirRecorrido(curso: string, rapido: boolean) {
  if (rapido) document.documentElement.dataset.recorrido = "rapido";
  else delete document.documentElement.dataset.recorrido;
  try {
    if (rapido) localStorage.setItem(PREFIJO_RECORRIDO + curso, "rapido");
    else localStorage.removeItem(PREFIJO_RECORRIDO + curso);
  } catch {
    // Sin localStorage, la elección dura lo que dura la página.
  }
}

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

/** Las optativas y a elección que la persona dejó con «Volver al recorrido». Lo hecho en ellas no se toca. */
const claveApartadas = (curso: string) => `${clave(curso)}/apartadas`;
export function apartadas(curso: string): Set<string> {
  try {
    const x = JSON.parse(localStorage.getItem(claveApartadas(curso)) ?? "[]");
    return new Set(Array.isArray(x) ? x.filter((id) => typeof id === "string") : []);
  } catch {
    return new Set();
  }
}
export function apartar(curso: string, id: string, si: boolean) {
  const ids = apartadas(curso);
  if (ids.has(id) === si) return;
  if (si) ids.add(id);
  else ids.delete(id);
  try {
    localStorage.setItem(claveApartadas(curso), JSON.stringify([...ids]));
  } catch {
    // Sin localStorage, el plan vuelve a ofrecerla.
  }
}

/** Por dónde seguir: donde quedó, si esa parte sigue sin leer; si no, el comienzo de la primera sin leer. null si leyó todo. */
export function porDondeSeguir(orden: { id: string }[], estaLeida: (id: string) => boolean, lugar: Lugar | null): Lugar | null {
  if (lugar && orden.some((x) => x.id === lugar.id) && !estaLeida(lugar.id)) return lugar;
  const sigue = orden.find((x) => !estaLeida(x.id));
  return sigue ? { id: sigue.id, seccion: "lectura" } : null;
}
