// Cliente de la API, para los <script> del navegador. Misma origen: el sitio y la API
// viven bajo el mismo dominio (/api), así la cookie de sesión es de primera parte.

export class ErrorApi extends Error {
  /** codigo: qué falló, para mostrarlo en el idioma de la página (la API manda el mensaje en castellano). */
  constructor(public estado: number, mensaje: string, public codigo?: string) {
    super(mensaje);
  }
}

export async function api<T = any>(ruta: string, opciones: { metodo?: string; body?: unknown } = {}): Promise<T> {
  const r = await fetch(`/api${ruta}`, {
    method: opciones.metodo ?? (opciones.body !== undefined ? "POST" : "GET"),
    headers: opciones.body !== undefined ? { "content-type": "application/json" } : {},
    body: opciones.body !== undefined ? JSON.stringify(opciones.body) : undefined,
    credentials: "same-origin",
  });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) throw new ErrorApi(r.status, datos.error ?? `error ${r.status}`, typeof datos.codigo === "string" ? datos.codigo : undefined);
  return datos as T;
}

/**
 * El alumno con sesión, o null si no entró (o si la API no responde). La cuenta no tiene mail: se muestra su nombre,
 * que pone el sistema.
 */
export async function yo(): Promise<{ nombre: string; alta: string; moderador?: boolean } | null> {
  try {
    return await api("/yo");
  } catch {
    return null;
  }
}

/** Borra la cuenta con todo su progreso y lo que este navegador guardaba, así no vuelve a subirse al entrar. */
export async function borrarCuenta(): Promise<void> {
  await api("/cuenta", { metodo: "DELETE" });
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith("gufa:")) localStorage.removeItem(k);
    sessionStorage.removeItem("gufa-fusion");
  } catch {
    // Sin storage no hay nada que borrar.
  }
}

/**
 * Dónde guarda este navegador el progreso de una clase sin cuenta: gufa:<ámbito>:<clase>. El ámbito es el id de la
 * carrera o, en una materia común, el de su base, así ese avance cuenta en todas las carreras que la usan.
 * Antes de que hubiera varias carreras era gufa:<clase>, y antes de que una materia pasara a ser común era
 * gufa:<carrera>:<clase> (antes = esa carrera): si queda una así, se pasa a la nueva y se borra.
 */
export function claveLocal(ambito: string, clase: string, antes?: string): string {
  const nueva = `gufa:${ambito}:${clase}`;
  try {
    for (const vieja of [`gufa:${clase}`, ...(antes && antes !== ambito ? [`gufa:${antes}:${clase}`] : [])]) {
      const guardado = localStorage.getItem(vieja);
      if (guardado !== null && localStorage.getItem(nueva) === null) {
        localStorage.setItem(nueva, guardado);
        localStorage.removeItem(vieja);
      }
    }
  } catch {
    // Sin localStorage no hay nada que pasar.
  }
  return nueva;
}
