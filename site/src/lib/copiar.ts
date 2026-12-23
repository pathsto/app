/** Copia un texto al portapapeles de quien estudia; no sale de este navegador. Devuelve si se pudo. */
export async function copiar(texto: string, area: HTMLTextAreaElement): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    // Sin permiso para el portapapeles: se selecciona el texto y se prueba a la vieja usanza.
    const plegado = area.closest("details");
    if (plegado) plegado.open = true;
    area.focus();
    area.select();
    try {
      return document.execCommand("copy");
    } catch {
      return false;
    }
  }
}
