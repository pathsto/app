// Para una prueba privada (docs/capsulas.md): en un sitio ya armado, los enlaces a archivos de un repo en main llevan a una copia
// local, armada desde la carpeta del curso. Si el archivo no está, el enlace se va y queda el texto con «fuera de la prueba».
// Uso: node tools/enlaces-prueba.mjs <carpeta del sitio armado> <carpeta del curso> <dueño/repo>
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { marked } from "marked";

const TEXTOS = { es: { fuera: "fuera de la prueba", copia: "Copia local de la prueba" }, en: { fuera: "not part of this trial", copia: "Local copy for this trial" } };
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
/** El ancla que GitHub le pone a un título. */
const anclaDe = (s) => s.replace(/<[^>]*>/g, "").replace(/&[a-z#\d]+;/g, "").trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");

/** Cambia los enlaces de todo el sitio y devuelve, por enlace, en qué páginas estaba y a dónde quedó (null: fuera de la prueba). */
export function tratar(dist, curso, repo) {
  const raiz = `/prueba/${repo.split("/")[1]}/`;
  const main = new RegExp(`^https://(?:github\\.com/${repo}/(?:blob|raw)/main|raw\\.githubusercontent\\.com/${repo}/(?:refs/heads/)?main)/`);
  const tratados = new Map();
  const copiados = new Set();
  /** El archivo del curso, dentro de su carpeta. Uno de afuera o que no está no tiene copia. */
  const hay = (ruta) => !ruta.startsWith("..") && !ruta.startsWith("/") && existsSync(join(curso, ruta)) && statSync(join(curso, ruta)).isFile();
  const cambiar = (html, pagina, idioma, desde) =>
    html.replace(/<a\b([^>]*?)\shref="([^"]*)"([^>]*)>([\s\S]*?)<\/a>/g, (todo, antes, href, despues, texto) => {
      const deMain = main.test(href);
      if (!deMain && (desde === undefined || /^(?:[a-z][a-z\d+.-]*:|\/|#)/i.test(href))) return todo;
      const [camino, ancla] = (deMain ? href.replace(main, "") : href).split("#");
      const ruta = posix.normalize(deMain ? decodeURIComponent(camino) : posix.join(posix.dirname(desde), decodeURIComponent(camino)));
      const destino = hay(ruta) ? copiar(ruta) : null;
      const t = tratados.get(ruta) ?? { destino, paginas: new Set() };
      tratados.set(ruta, t);
      t.paginas.add(pagina);
      return destino ? `<a${antes} href="${destino}${ancla ? `#${ancla}` : ""}"${despues}>${texto}</a>` : `<span data-fuera-de-prueba>${texto} (${TEXTOS[idioma].fuera})</span>`;
    });
  function copiar(ruta) {
    const url = `${raiz}${ruta.split("/").map(encodeURIComponent).join("/")}/`;
    if (copiados.has(ruta)) return url;
    copiados.add(ruta);
    const idioma = /\.en\.\w+$/.test(ruta) ? "en" : "es";
    const texto = readFileSync(join(curso, ruta), "utf8");
    const cuerpo = ruta.endsWith(".md") ? cambiar(conAnclas(marked.parse(texto)), url, idioma, ruta) : `<pre>${esc(texto)}</pre>`;
    const archivo = join(dist, raiz, ruta, "index.html");
    mkdirSync(dirname(archivo), { recursive: true });
    writeFileSync(archivo, `<!doctype html><html lang="${idioma}"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${esc(ruta)}</title><style>
:root{color-scheme:light dark}body{max-width:48rem;margin:0 auto;padding:1rem 1.25rem 3rem;font:1rem/1.55 system-ui,sans-serif;overflow-wrap:anywhere}
pre{white-space:pre-wrap;font-size:.875rem}table{width:100%;border-collapse:collapse;font-size:.875rem}th,td{border:1px solid;padding:.35rem;text-align:start;vertical-align:top}img{max-width:100%}
</style><p><small>${TEXTOS[idioma].copia}: <code>${esc(ruta)}</code></small></p><main>${cuerpo}</main></html>`);
    return url;
  }
  const conAnclas = (html) => {
    const vistas = new Map();
    return html.replace(/<h([1-6])>([\s\S]*?)<\/h\1>/g, (_, n, titulo) => {
      const id = anclaDe(titulo);
      const veces = vistas.get(id) ?? 0;
      vistas.set(id, veces + 1);
      return `<h${n} id="${veces ? `${id}-${veces}` : id}">${titulo}</h${n}>`;
    });
  };
  for (const f of readdirSync(dist, { recursive: true }).filter((x) => x.endsWith(".html") && !x.startsWith("prueba/"))) {
    const antes = readFileSync(join(dist, f), "utf8");
    if (!antes.includes(repo)) continue;
    const despues = cambiar(antes, `/${f.replace(/index\.html$/, "")}`, /<html[^>]*\slang="en"/.test(antes) ? "en" : "es");
    if (despues !== antes) writeFileSync(join(dist, f), despues);
  }
  return tratados;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [dist, curso, repo] = process.argv.slice(2);
  for (const [ruta, { destino, paginas }] of [...tratar(dist, curso, repo)].sort(([a], [b]) => a.localeCompare(b))) console.log(`${destino ? "copia" : "FUERA"}  ${ruta}  ← ${[...paginas].join(", ")}`);
}
