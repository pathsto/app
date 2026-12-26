// El servidor local de las pruebas de navegador (probar-navegador.mjs): da los archivos de una carpeta, y de ninguna otra.
import { createReadStream } from "node:fs";
import { createServer } from "node:http";
import { extname } from "node:path";
import { archivoServido } from "./servido.mjs";

const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".xml": "application/xml", ".txt": "text/plain" };

/** El servidor de esa carpeta, ya escuchando en un puerto libre de esta máquina. Lo que no está o queda afuera da 404. */
export function servidor(carpeta) {
  const s = createServer((req, res) => {
    // Con barra final se pide una carpeta: «/a.pdf/» es un enlace mal escrito, no el archivo.
    const archivo = archivoServido(carpeta, req.url.replace(/^([^?#]*\/)(?=[?#]|$)/, "$1index.html"));
    if (!archivo) return res.writeHead(404).end();
    res.writeHead(200, { "content-type": TIPOS[extname(archivo)] ?? "application/octet-stream" });
    createReadStream(archivo).pipe(res);
  });
  return new Promise((ok) => s.listen(0, "127.0.0.1", () => ok(s)));
}
