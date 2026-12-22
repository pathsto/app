// Lo que guarda este navegador: el avance de quien estudia vive acá (no hay cuentas). Para llevarlo a otro dispositivo,
// la llave de «Llevar mi avance» (llave.ts, sesion-cliente.ts).

/** Dónde guarda este navegador su llave de «Llevar mi avance» (sin «:», así no viaja con el avance). */
export const CLAVE_LLAVE = "gufa-llave";

/**
 * Dónde recordaba este navegador qué mensajes del foro había escrito. Ya no se usa: cuáles son los propios lo dice la API
 * al leer con la llave (foro-cliente.ts). Queda el nombre para borrar lo que haya quedado (al abrir el foro y cuando la
 * llave se va).
 */
export const CLAVE_FORO_MIOS = "gufa-foro-mios";

/**
 * El comienzo de las claves de los borradores del foro en sessionStorage: gufa-foro-borrador/<quién>/<hilo>
 * (foro-cliente.ts). Salir los borra todos en su pestaña.
 */
export const PREFIJO_BORRADOR = "gufa-foro-borrador/";

/** Si este navegador tiene una llave (sin cargar el código del cifrado). */
export function hayLlave(): boolean {
  try {
    return localStorage.getItem(CLAVE_LLAVE) !== null;
  } catch {
    return false;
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
