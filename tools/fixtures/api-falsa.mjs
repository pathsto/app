// La API de «Llevar mi avance», de mentira, para probar en el navegador sin escribir en ninguna parte.
/** Los avances cifrados, en memoria, para los navegadores de una misma prueba (como api/src/app.ts). base: el origen del sitio. */
export function apiFalsa(base) {
  const filas = new Map();
  return async (r) => {
    const url = new URL(r.request().url()), metodo = r.request().method();
    if (url.origin !== base) return r.fulfill({ status: 204, body: "" });
    if (!url.pathname.startsWith("/api/")) return r.continue();
    const json = (status, x) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(x) });
    if (url.pathname === "/api/avance") return json(200, { maxBytes: 1_048_576, turnstile: null });
    const id = /^\/api\/avance\/([A-Za-z0-9_-]{22})$/.exec(url.pathname)?.[1], fila = filas.get(id);
    if (!id) return json(404, { error: "no existe" });
    if (metodo === "POST") return filas.set(id, { datos: r.request().postDataBuffer(), version: 1 }), json(201, { ok: true, version: 1 });
    if (!fila) return json(404, { error: "no hay", codigo: "no-existe" });
    if (metodo === "GET") return r.fulfill({ status: 200, contentType: "application/octet-stream", headers: { "x-version": String(fila.version) }, body: fila.datos });
    if (Number(r.request().headers()["x-version"]) !== fila.version) return json(409, { error: "cambió", codigo: "version", version: fila.version });
    Object.assign(fila, { datos: r.request().postDataBuffer(), version: fila.version + 1 });
    return json(200, { ok: true, version: fila.version });
  };
}
