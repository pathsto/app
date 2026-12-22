import { readFileSync } from "node:fs";
import { posix } from "node:path";
import { Marked } from "marked";
import { frontmatter } from "./idiomas.mjs";
import { archivoLocal, exigir, ingles, manifiesto } from "./manifiesto-lecciones.mjs";

function destino(href, origen, curso, archivos, individual) {
  const { id } = archivos.get(origen);
  if (href === "#cap-fin") return href;
  const ancla = href.match(/^#c-(\d{2})(-practica)?$/);
  if (ancla) {
    const unidad = curso.unidades.find((u) => u.id === id);
    const existe = unidad.capsulas.some((c) => c.carpeta && c.numero === Number(ancla[1]));
    if (existe && (!ancla[2] || [...archivos.values()].some((x) => x.id === id && x.nn === ancla[1] && x.tipo === "practica"))) return href;
  }
  exigir(/^(?:[\w.-]+\/)*[\w.-]+$/.test(href), `enlace inválido: ${href}`);
  const ruta = posix.join(posix.dirname(origen), href);
  const parte = archivos.get(ruta.replace(/\.en\.md$/, ".md"));
  if (parte) {
    exigir(parte.tipo !== "solucion", "no enlaces la solución");
    return (id === parte.id ? "" : `../${parte.id}/`) + `#c-${parte.nn}` + (parte.tipo === "practica" ? "-practica" : "");
  }
  archivoLocal(curso.dir, ruta);
  const prefijo = individual ? "" : `atajos/${curso.id}/`;
  return `https://github.com/${curso.repo}/blob/main/${prefijo}${ruta}`;
}

// El mismo renderizador valida los dos idiomas y arma la página. No procesa marcas de tarjetas.
export function leerLecciones(curso, individual = true, unidad = null) {
  const { unidades, archivos } = manifiesto(curso.dir, curso);
  const documentos = new Map();
  for (const [ruta, parte] of archivos) {
    if (unidad && unidad !== parte.id) continue;
    const par = {};
    for (const idioma of ["es", "en"]) {
      const nombre = idioma === "en" ? ingles(ruta) : ruta;
      try {
        const { datos, cuerpo } = frontmatter(readFileSync(archivoLocal(curso.dir, nombre), "utf8"));
        if (idioma === "en") exigir(/^[a-f0-9]{12}$/.test(datos.original), "falta una huella original válida");
        const parser = new Marked({
          walkTokens(token) {
            exigir(token.type !== "html" && token.type !== "image", "HTML e imágenes no admitidos");
            if (token.type === "heading") token.depth = Math.min(6, token.depth + (parte.tipo === "lectura" ? 2 : 3));
            if (token.type === "link") {
              exigir(token.text.trim(), "enlace sin nombre");
              token.href = destino(token.href, ruta, curso, archivos, individual);
            }
          },
        });
        const html = parser.parse(cuerpo, { async: false });
        exigir(html.trim(), "documento vacío");
        par[idioma] = html;
      } catch (e) {
        throw new Error(`${nombre}: ${e.message}`);
      }
    }
    documentos.set(ruta, par);
  }
  return { unidades, documentos };
}
