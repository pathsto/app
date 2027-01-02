// Oráculo de paridad para internal/md: ejecuta las funciones reales de site/src/lib/ y tools/medios.mjs.
import { readFileSync } from "node:fs";
import { enLinea, sinFormato } from "../../site/src/lib/en-linea.ts";
import { md, mdLinea, mdOpcion } from "../../site/src/lib/datos-md.ts";
import { indexar, envolverTablas, conAmpliar } from "../../site/src/lib/lectura.ts";
import { palabrasClave } from "../../site/src/lib/wikipedia.ts";
import { html as htmlClase, htmlDesafio } from "../../site/src/lib/contenido.ts";
import { formula, diagrama } from "../../tools/medios.mjs";
import { leerCache } from "../../tools/wikipedia.mjs";

const entrada = JSON.parse(readFileSync(0, "utf8"));
const cacheWiki = leerCache("site/wikipedia.json");

const t0 = performance.now();

const resEnLinea = entrada.enLinea.map((s) => ({
  html: enLinea(s),
  plano: sinFormato(s),
}));

const resMD = entrada.md.map((s) => md(s));
const resMDLinea = entrada.mdLinea.map((s) => mdLinea(s));
const resMDOpcion = entrada.mdOpcion.map((s) => mdOpcion(s));

const resClases = entrada.clases.map((c) => {
  const clase = { dir: c.dirClase, idioma: c.idioma };
  const materia = c.repo ? { repo: c.repo, ruta: c.rutaMateria } : undefined;
  const r = htmlClase(clase, c.archivo, materia);
  const idx = indexar(r.html, c.prefijo);
  const tablas = envolverTablas(idx.html, c.etiquetaTabla);
  const ampliado = conAmpliar(tablas, c.ampliar, r.idioma !== c.pagina ? c.pagina : undefined);
  const finalHtml = palabrasClave(ampliado, cacheWiki, c.textosWiki, c.pagina);
  return {
    idioma: r.idioma,
    rawHtml: r.html,
    secciones: idx.secciones,
    indexado: idx.html,
    finalHtml,
  };
});

const resDesafios = entrada.desafios.map((d) => {
  const desafio = {
    dir: d.dirDesafio,
    idioma: d.idioma,
    escrita: d.rubrica ? { rubrica: d.rubrica } : undefined,
  };
  const r = htmlDesafio(desafio, d.archivo);
  const tablas = envolverTablas(r.html, d.etiquetaTabla);
  const ampliado = conAmpliar(tablas, d.ampliar, r.idioma !== d.pagina ? d.pagina : undefined);
  const finalHtml = palabrasClave(ampliado, cacheWiki, d.textosWiki, d.pagina);
  return { idioma: r.idioma, rawHtml: r.html, finalHtml };
});

const resIndexar = entrada.indexar.map(({ html, prefijo }) => indexar(html, prefijo));
const resTablas = entrada.tablas.map(({ html, etiqueta }) => envolverTablas(html, etiqueta));
const resAmpliar = entrada.ampliar.map(({ html, textos, idioma }) => conAmpliar(html, textos, idioma || undefined));
const resWiki = entrada.wiki.map(({ html, textos, pagina }) => palabrasClave(html, cacheWiki, textos, pagina));

const ms = performance.now() - t0;

// Medios pre-renderizados por KaTeX/beautiful-mermaid para que Go use el mismo render de medios
// al comparar la estructura del HTML final (verificando así extracción + reemplazo exactos).
const formulas = {};
for (const f of entrada.formulas) {
  const k = `${f.aparte ? "1" : "0"}:${f.tex}`;
  if (!(k in formulas)) formulas[k] = formula(f.tex, f.aparte);
}
const diagramas = {};
for (const src of entrada.diagramas) {
  if (!(src in diagramas)) {
    try {
      diagramas[src] = { html: diagrama(src) };
    } catch (e) {
      diagramas[src] = { error: String(e.message) };
    }
  }
}

console.log(JSON.stringify({
  enLinea: resEnLinea,
  md: resMD,
  mdLinea: resMDLinea,
  mdOpcion: resMDOpcion,
  clases: resClases,
  desafios: resDesafios,
  indexar: resIndexar,
  tablas: resTablas,
  ampliar: resAmpliar,
  wiki: resWiki,
  formulas,
  diagramas,
  ms,
}));
