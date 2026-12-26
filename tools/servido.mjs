// Qué archivo de una carpeta corresponde a un pedido, para los servidores locales de las herramientas (medir-explorar.mjs).
import { realpathSync, statSync } from "node:fs";
import { join, sep } from "node:path";

/**
 * El archivo de la carpeta que pide esa dirección, o undefined si no está o queda afuera. Se compara la ruta real, con los
 * enlaces simbólicos resueltos y con la barra final: «dist-otra» empieza igual que «dist» y no está adentro.
 */
export function archivoServido(carpeta, direccion) {
  try {
    const dentro = realpathSync(carpeta) + sep;
    const pedido = join(dentro, decodeURIComponent(new URL(direccion, "http://x").pathname));
    if (!`${pedido}${sep}`.startsWith(dentro)) return; // sin tocar el disco
    const real = (ruta) => {
      const r = realpathSync(ruta);
      return r + sep === dentro || r.startsWith(dentro) ? r : undefined;
    };
    let archivo = real(pedido);
    if (archivo && statSync(archivo).isDirectory()) archivo = real(join(archivo, "index.html"));
    return archivo && statSync(archivo).isFile() ? archivo : undefined;
  } catch {
    // No existe, o la dirección está mal escrita («%», «%00»).
  }
}
