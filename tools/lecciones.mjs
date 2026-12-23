import { existsSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { Marked } from "marked";
import { frontmatter } from "./idiomas.mjs";
import { archivoLocal, exigir, comoCurso, ingles, manifiesto, manifiestoDelAtajo } from "./manifiesto-lecciones.mjs";

/**
 * A dónde lleva un archivo de un atajo con lecciones: solo los de «archivos». En la página en inglés, al par en inglés si
 * está declarado (el de un Markdown viene con su original); si no, al mismo archivo.
 */
export function enlaceArchivo(curso, ruta, idioma) {
  const declarados = curso.archivos ?? [];
  exigir(declarados.includes(ruta) || declarados.includes(ruta.replace(/\.en\.md$/, ".md")), `${ruta} no está en archivos`);
  const par = ruta.replace(/(?<!\.en)(\.\w+)$/, ".en$1");
  const elegido = idioma === "en" && (declarados.includes(par) || (ruta.endsWith(".md") && declarados.includes(ruta))) ? par : ruta;
  return `/atajos/${curso.id}/archivos/${elegido}`;
}

/** Lo que se puede bajar: los archivos de «archivos» y el par en inglés de cada Markdown, [{ ruta, archivo }]. */
export function descargasDe(curso) {
  const rutas = new Set((curso.archivos ?? []).flatMap((ruta) => (ruta.endsWith(".md") && !ruta.endsWith(".en.md") ? [ruta, ingles(ruta)] : [ruta])));
  return [...rutas].map((ruta) => ({ ruta, archivo: archivoLocal(curso.dir, ruta) }));
}

/**
 * Corta si INICIO enlaza algo que el sitio no puede mostrar: va a una lectura, una práctica, las fuentes o un archivo de
 * «archivos». Dentro de la página, a la lista de etapas, a los cierres o a las fuentes: las mismas anclas en todos los idiomas.
 */
export function revisarInicio(curso) {
  const deLecciones = curso.etapas.flatMap((e) => e.lecciones.flatMap((l) => [l.lectura, l.practica]));
  const anclas = ["#etapas", ...new Set(curso.etapas.flatMap((e) => e.lecciones.flatMap((l) => (l.grupo_eleccion ? `#eleccion-${l.grupo_eleccion}` : []))))];
  const fuentes = join(curso.dir, "recursos.json");
  if (existsSync(fuentes) && JSON.parse(readFileSync(fuentes, "utf8")).recursos.length) anclas.push("#fuentes");
  for (const [nombre, idioma] of [["INICIO.md", "es"], ["INICIO.en.md", "en"]]) {
    if (!existsSync(join(curso.dir, nombre))) continue;
    const walkTokens = ({ type, href }) => {
      if (type === "link" && href.startsWith("#")) exigir(anclas.includes(href), `${nombre}: ${href} no existe en la página; podés enlazar ${anclas.join(" o ")}`);
      const ruta = type === "link" && !/^(?:#|\w+:)/.test(href) && href.replace(/^\.\//, "");
      const original = ruta && ruta.replace(/\.en\.(md|json)$/, ".$1");
      if (!ruta || original === "recursos.json" || deLecciones.includes(original)) return;
      try {
        enlaceArchivo(curso, ruta, idioma);
      } catch (e) {
        throw new Error(`${nombre}: ${e.message}`);
      }
    };
    new Marked({ walkTokens }).parse(frontmatter(readFileSync(join(curso.dir, nombre), "utf8")).cuerpo);
  }
}

function destino(href, origen, curso, archivos, individual, idioma) {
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
  if (curso.etapas) return /^recursos(\.en)?\.json$/.test(ruta) ? "../#fuentes" : enlaceArchivo(curso, ruta, idioma);
  archivoLocal(curso.dir, ruta);
  const prefijo = individual ? "" : `atajos/${curso.id}/`;
  return `https://github.com/${curso.repo}/blob/main/${prefijo}${ruta}`;
}

// El mismo renderizador valida los dos idiomas y arma la página. No procesa marcas de tarjetas.
export function leerLecciones(curso, individual = true, unidad = null) {
  if (curso.etapas) curso = comoCurso(curso);
  const { unidades, archivos } = curso.etapas ? manifiestoDelAtajo(curso) : manifiesto(curso.dir, curso);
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
              token.href = destino(token.href, ruta, curso, archivos, individual, idioma);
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
