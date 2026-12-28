// En el navegador: qué clases tienen pasos sumados después de publicarse (clases-ampliadas.json), y si quien mira conserva alguna terminada
// (clase-terminada.ts). Los datos vienen en la página solo si hay alguna (Pagina.astro).
import { leerEstadoLocal } from "./avance";
import { claveClaseTerminada, conLoSuyo, juntarClaseTerminada, leerClaseTerminada, nuevosSinHacer, terminoAntes, versionesTerminadas, type Ampliacion, type MarcaDeClase } from "./clase-terminada";
import { claveLocal } from "./local";

let leidas: Record<string, Ampliacion[]> | undefined;
const ampliadas = () => (leidas ??= JSON.parse(document.querySelector("script[data-clases-ampliadas]")?.textContent ?? "{}") as Record<string, Ampliacion[]>);
/** Los cambios de una clase, del más viejo al último. */
export const cambiosDe = (ambito: string, clase: string): Ampliacion[] => ampliadas()[`${ambito}/${clase}`] ?? [];

/** antes: el camino con el que se guardaba antes de que el tramo pasara a la base. */
const lee = <X>(ambito: string, clase: string, antes: string | undefined, de: (texto: string | null) => X): X | null => {
  try {
    return de(localStorage.getItem(claveLocal(ambito, clase, antes)));
  } catch {
    return null;
  }
};
const estadoDe = (ambito: string, clase: string, antes?: string) => lee(ambito, clase, antes, leerEstadoLocal);
export const marcasDeClase = (ambito: string, clase: string, antes?: string): MarcaDeClase[] => lee(ambito, claveClaseTerminada(clase), antes, (x) => leerClaseTerminada(JSON.parse(x ?? "null"))) ?? [];

/** Guarda que se terminó una clase. Las marcas que ya estaban quedan. */
export function guardarClaseTerminada(ambito: string, clase: string, marca: MarcaDeClase, antes?: string): void {
  try {
    localStorage.setItem(claveLocal(ambito, claveClaseTerminada(clase), antes), JSON.stringify({ marcas: juntarClaseTerminada(marcasDeClase(ambito, clase, antes), [marca]) }));
  } catch {
    // Sin localStorage la página anda igual, solo que no queda guardado.
  }
}

/** Una clase del plan con los pasos que cuentan para quien mira. */
export const claseSuya = <C extends { id: string; pasos: number }>(ambito: string, c: C, antes?: string): C => {
  const cambios = cambiosDe(ambito, c.id);
  return cambios.length ? conLoSuyo(c, cambios, estadoDe(ambito, c.id, antes), () => marcasDeClase(ambito, c.id, antes)) : c;
};
/** Lo guardado de una clase, con los cambios que la encontraron terminada: así se recupera el tramo de quien la conserva (fechasDeClase). */
export function conSusVersiones<E extends { completos: string[]; fechas: Record<string, string> }>(ambito: string, clase: string, e: E | null, antes?: string): (E & { terminadas?: Ampliacion[] }) | null {
  const cambios = e ? cambiosDe(ambito, clase) : [];
  return cambios.length ? { ...e!, terminadas: versionesTerminadas(cambios, e, marcasDeClase(ambito, clase, antes)) } : e;
}
/** Un tramo del plan con sus clases así. */
export const tramoSuyo = <M extends { ambito?: string; clases: { id: string; pasos: number }[] }>(m: M, antes?: string): M =>
  m.ambito && m.clases.some((c) => cambiosDe(m.ambito!, c.id).length) ? { ...m, clases: m.clases.map((c) => claseSuya(m.ambito!, c, antes)) } : m;

/** Cuántos pasos se le sumaron a una clase que conserva terminada, y todavía no hizo. */
export function pasosNuevos(ambito: string, clase: string, antes?: string): number {
  const cambios = cambiosDe(ambito, clase), e = cambios.length ? estadoDe(ambito, clase, antes) : null;
  return terminoAntes(cambios, e, marcasDeClase(ambito, clase, antes)) ? nuevosSinHacer(cambios, e).length : 0;
}
