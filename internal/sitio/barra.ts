// La barra base sólo cambia con el idioma, el camino y el tramo. No mutar
// el índice compartido al marcar la página actual.
import { barraDePagina as crear, ubicacion, type Entrada } from "../../site/src/lib/barra";

const bases = new Map<string, ReturnType<typeof crear>>();

export function barraDePagina(...args: Parameters<typeof crear>) {
  const [ruta, idioma, planes] = args;
  const { carrera, materia } = ubicacion(ruta, idioma, planes);
  if (!carrera) return { barra: [], recorrido: [] };
  const clave = JSON.stringify([idioma, carrera.id, materia?.id]);
  if (!bases.has(clave)) bases.set(clave, crear(...args));
  const base = bases.get(clave)!;
  const marcar = (e: Entrada): Entrada =>
    e.type === "group" ? { ...e, entries: e.entries.map(marcar) } : { ...e, isCurrent: e.href === ruta };
  return {
    barra: base.barra.map(marcar),
    recorrido: base.recorrido.map((e) => (e.isCurrent || e.href === ruta ? { ...e, isCurrent: e.href === ruta } : e)),
  };
}
