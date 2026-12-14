// Cliente de la API, para los <script> del navegador. Misma origen: el sitio y la API
// viven bajo el mismo dominio (/api), así la cookie de sesión es de primera parte.

export class ErrorApi extends Error {
  constructor(public estado: number, mensaje: string) {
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
  if (!r.ok) throw new ErrorApi(r.status, datos.error ?? `error ${r.status}`);
  return datos as T;
}

/** El alumno con sesión, o null si no entró (o si la API no responde). */
export async function yo(): Promise<{ email: string; alta: string } | null> {
  try {
    return await api("/yo");
  } catch {
    return null;
  }
}
