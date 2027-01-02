// Un proceso por armado. Cada línea devuelve un resultado o un error, nunca logs.
import { createInterface } from "node:readline";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createIndex, close } from "pagefind";
import sharp from "sharp";
import { ANCHO_MAXIMO, extensionesMedios, formula, diagrama, imagenesDeContenido, riesgosDeSvg } from "./medios.mjs";
import { HOJA_KATEX, DIST_KATEX, cssKatex } from "../site/src/lib/medios.ts";
import { paginaDeRegistro } from "../site/src/lib/explorar-registro.ts";

// Los productores de registros también pasan por marked. Compartir los
// resultados con el lote de Markdown, con versiones y opciones fijas por proceso.
const cache = new Map();
function render({ fuente, modo }) {
  const clave = modo + ":" + fuente;
  if (!cache.has(clave)) cache.set(clave, modo === "diagrama" ? diagrama(fuente) : formula(fuente, modo === "bloque"));
  return cache.get(clave);
}

for (const extension of extensionesMedios.extensions) {
  const original = extension.renderer;
  if (extension.name === "formula") extension.renderer = (t) => render({ fuente: t.text, modo: t.aparte ? "bloque" : "linea" });
  if (extension.name === "formulaBloque") extension.renderer = (t) => '<div class="gufa-formula">' + render({ fuente: t.text, modo: "bloque" }) + '</div>\n';
  if (extension.name === "diagrama") extension.renderer = (t) => {
    try {
      return render({ fuente: t.text, modo: "diagrama" });
    } catch {
      return original(t); // el mismo respaldo en código del validador
    }
  };
}

const bytes = (datos) => Buffer.from(datos).toString("base64");

async function recursos(dirs) {
  const archivos = { [HOJA_KATEX.slice(1)]: bytes(cssKatex()) };
  for (const f of readdirSync(join(DIST_KATEX, "fonts")).filter((f) => f.endsWith(".woff2"))) {
    archivos[HOJA_KATEX.slice(1, HOJA_KATEX.lastIndexOf("/") + 1) + "fonts/" + f] = bytes(readFileSync(join(DIST_KATEX, "fonts", f)));
  }
  for (const { ruta, salida, nombre } of imagenesDeContenido(dirs).values()) {
    let datos = readFileSync(ruta);
    if (salida === "svg") {
      const riesgos = riesgosDeSvg(datos.toString("utf8"));
      if (riesgos.length) throw new Error(ruta + ": " + riesgos.join(", "));
    } else {
      datos = await sharp(datos).rotate().resize({ width: ANCHO_MAXIMO, withoutEnlargement: true })
        .webp(ruta.toLowerCase().endsWith(".png") ? { lossless: true, effort: 6 } : { quality: 80, effort: 6 }).toBuffer();
    }
    archivos["medios/img/" + nombre] = bytes(datos);
  }
  return { archivos, hoja: HOJA_KATEX };
}

// Mismos selectores y archivos que explorar.ts. No distribuir la interfaz ni el worker.
const necesario = /^(pagefind\.js|pagefind-entry\.json|wasm\.[\w-]+\.pagefind|(fragment|index|filter)\/.+|pagefind\.[\w-]+\.pf_meta)$/;
function comprobar({ errors }) {
  if (errors.length) throw new Error(errors.join("; "));
}
async function indice(idiomas) {
  const inicio = await createIndex({ excludeSelectors: [".katex", ".gufa-diagrama", "svg"] });
  const { index } = inicio;
  try {
    comprobar(inicio);
    for (const { idioma, registros } of idiomas) {
      for (const [i, r] of registros.entries()) {
        comprobar(await index.addHTMLFile({ url: r.href, content: paginaDeRegistro(r, idioma, i) }));
      }
    }
    const resultado = await index.getFiles();
    comprobar(resultado);
    return Object.fromEntries(resultado.files.filter((f) => necesario.test(f.path)).map((f) => ["medios/pagefind/" + f.path, bytes(f.content)]));
  } finally {
    await index?.deleteIndex();
  }
}

async function procesar({ tarea, datos }) {
  switch (tarea) {
    case "render": return datos.map(render);
    case "recursos": return recursos(datos);
    case "indice": return indice(datos);
    case "parametros": return (await import("../internal/sitio/datos.ts")).parametros();
    case "valores": return (await import("../internal/sitio/datos.ts")).valores(datos);
    case "catalogos": return (await import("../internal/armar/catalogos.mjs")).catalogos();
    default: throw new Error("Tarea desconocida: " + tarea);
  }
}

// Sólo las respuestas usan stdout, incluso si un productor registra avisos.
console.log = console.error;
const responder = (mensaje) => process.stdout.write(JSON.stringify(mensaje) + "\n");

try {
  for await (const linea of createInterface({ input: process.stdin })) {
    try {
      responder({ resultado: await procesar(JSON.parse(linea)) });
    } catch (error) {
      responder({ error: String(error.stack ?? error) });
    }
  }
} finally {
  await close();
}
