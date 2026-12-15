// localStorage puede no existir o tirar error (navegador privado, marco con sandbox).
export function leerLocal(clave: string): string | null {
  try {
    return localStorage.getItem(clave);
  } catch {
    return null;
  }
}
export function escribirLocal(clave: string, valor: string) {
  try {
    localStorage.setItem(clave, valor);
  } catch {}
}
export function borrarLocal(clave: string) {
  try {
    localStorage.removeItem(clave);
  } catch {}
}
export function clavesLocales(prefijo: string): string[] {
  try {
    return Object.keys(localStorage).filter((k) => k.startsWith(prefijo));
  } catch {
    return [];
  }
}
