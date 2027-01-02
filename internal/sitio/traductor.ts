// Sólo vive durante el armado. El diccionario y las reglas de plurales
// no cambian entre páginas de un mismo idioma.
import { traductor as crear, RESPALDO } from "../../site/src/lib/textos";
const cache = new Map<string, ReturnType<typeof crear>>();

export function traductor(idioma = RESPALDO) {
  if (!cache.has(idioma)) cache.set(idioma, crear(idioma));
  return cache.get(idioma)!;
}
