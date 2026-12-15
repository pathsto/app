// Rutas internas. En producción el sitio vive en la raíz del dominio; en la vista previa
// (PUBLIC_PREVIEW=1) se sirve como archivos sueltos, así que los links son relativos y
// apuntan a index.html.
export const PREVIEW = import.meta.env.PUBLIC_PREVIEW === "1";

/** Prefijo hasta la raíz del sitio desde una página: "/" en producción, "../../" en la vista previa. */
export function raizDesde(pathname: string): string {
  if (!PREVIEW) return "/";
  const n = pathname.split("/").filter(Boolean).length;
  return n ? "../".repeat(n) : "./";
}

/** Link a una página interna: ruta sin barra inicial, como "materias/intro-seguridad/". */
export function enlace(raiz: string, ruta = ""): string {
  if (!PREVIEW) return `/${ruta}`;
  return `${raiz}${ruta}index.html`;
}
