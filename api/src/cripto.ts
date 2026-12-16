// Web Crypto: anda igual en Node 22 y en Workers.

export function tokenAleatorio(bytes = 32): string {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function sha256(texto: string): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export async function hmac(secreto: string, texto: string): Promise<string> {
  const clave = await crypto.subtle.importKey("raw", new TextEncoder().encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const firma = await crypto.subtle.sign("HMAC", clave, new TextEncoder().encode(texto));
  return [...new Uint8Array(firma)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

/** Compara dos textos sin cortar en la primera diferencia, para no dar pistas por el tiempo. */
export function iguales(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}

/** El mail como se compara y se guarda su huella: sin espacios y en minúsculas. */
export function normalizarMail(email: string): string {
  return email.normalize("NFC").replace(/\s+/g, "").toLowerCase();
}

/**
 * La huella del mail: HMAC-SHA256 del mail normalizado con EMAIL_HASH_SECRET. La base guarda solo esto, nunca el mail:
 * con la huella se encuentra la cuenta de quien escribe su mail, pero si la base se filtra no se puede volver al mail
 * sin la clave (que no está en la base), ni siquiera probando una lista de mails conocidos.
 */
export function huellaDeMail(secreto: string, email: string): Promise<string> {
  return hmac(secreto, normalizarMail(email));
}
