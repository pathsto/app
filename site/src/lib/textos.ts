// Los textos de GUFA que no son de ninguna carrera: la portada, el inicio de cada carrera y la barra lateral.
// Viven en src/textos/<idioma>.json, no en las páginas, para poder traducirlos sin tocar código.
// Las llaves se piden con puntos ("portada.titulo") y {nombre} se reemplaza por vars.nombre.
import es from "../textos/es.json" with { type: "json" };

type Arbol = { [k: string]: string | string[] | Arbol };

export function textos(dicc: Arbol = es) {
  const buscar = (clave: string) => clave.split(".").reduce<unknown>((x, k) => (x as Arbol | undefined)?.[k], dicc);
  const t = (clave: string, vars: Record<string, string | number> = {}): string => {
    const v = buscar(clave);
    if (typeof v !== "string") throw new Error(`falta el texto ${clave}`);
    return v.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
  };
  /** Una lista de textos, por ejemplo los párrafos de una sección. */
  const lista = (clave: string): string[] => {
    const v = buscar(clave);
    if (!Array.isArray(v)) throw new Error(`falta la lista ${clave}`);
    return v;
  };
  return { t, lista };
}

export const { t, lista } = textos();
