#!/usr/bin/env node
// Qué hay que traducir: por clase (y por carrera o base de materias comunes, materia y desafío), los archivos cuya traducción falta o quedó vieja,
// con la huella que tiene que anotar la traducción. El formato está en docs/idiomas.md.
//
// Uso:
//   npm run traducir [-- carpeta] [--idioma en] [--todo]   (sin carpeta, cada base y cada carrera de carreras.json)
//       lista lo pendiente (con --todo, también lo que está al día)
//   npm run traducir -- --plantilla <archivo original> [--idioma en]
//       imprime una traducción para empezar: el Markdown con su frontmatter, o el JSON solo con los textos.
//       Por ejemplo: npm run traducir -- --plantilla ruta/clase.json > ruta/clase.en.json
import { readFileSync, existsSync } from "node:fs";
import { join, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { carreras, bases, cursos, faltaCarrera, faltaBase, faltaCapsulas } from "./carrera.mjs";
import { esCamino } from "./formato.mjs";
import { idiomasDe, leerRaiz, estadoTraducciones, nombreIdioma, extraer, tipoJson, huellaDe, rutaTraduccion, frontmatter } from "./idiomas.mjs";

/** Los textos del original que la traducción de un JSON todavía no tiene: ["pasos.previa.texto", …]. */
export function sinTraducir(extraido, traduccion, camino = "") {
  const out = [];
  for (const [k, v] of Object.entries(extraido)) {
    const donde = camino ? `${camino}.${k}` : k;
    const t = traduccion?.[k];
    if (typeof v === "string" || Array.isArray(v)) {
      const vacio = (x) => typeof x === "string" && !x.trim();
      if (t === undefined || (!vacio(v) && vacio(t)) || (Array.isArray(v) && (!Array.isArray(t) || t.length !== v.length || v.some((x, i) => !vacio(x) && vacio(t[i]))))) out.push(donde);
    } else out.push(...sinTraducir(v, t, donde));
  }
  return out;
}

/** Una traducción para empezar, con la huella del original y su texto, para reemplazar. */
export function plantilla(rutaOriginal) {
  const texto = readFileSync(rutaOriginal, "utf8");
  const huella = huellaDe(rutaOriginal);
  if (rutaOriginal.endsWith(".md")) return `---\noriginal: ${huella}\n---\n${frontmatter(texto).cuerpo}`;
  return `${JSON.stringify({ original: huella, ...extraer(tipoJson(rutaOriginal), JSON.parse(texto)) }, null, 2)}\n`;
}

const ROTULO = { falta: "falta", desactualizada: "desactualizada", "sin-huella": "sin huella", "al-dia": "al día" };

export function informe(contentDir, { idioma, todo = false, conLecciones = true } = {}) {
  const idiomas = idiomasDe(leerRaiz(contentDir)?.datos);
  const elegidos = idioma ? [idiomas[0], idioma] : idiomas;
  const lineas = [];
  let pendientes = 0;
  for (const u of estadoTraducciones(contentDir, elegidos, conLecciones)) {
    const mostrar = u.archivos.filter((a) => todo || a.estado !== "al-dia" || sinTraducirDe(u, a).length);
    if (!mostrar.length) continue;
    lineas.push(`${u.id} · ${nombreIdioma(u.idioma, "es")} (${u.idioma}) · ${relative(contentDir, u.dir) || "."}`);
    for (const a of mostrar) {
      if (a.estado !== "al-dia") pendientes++;
      let detalle = `original: ${a.huella}`;
      if (a.estado === "desactualizada") detalle = `dice ${a.dice}, el original hoy es ${a.huella}: revisá qué cambió (git log -p ${a.archivo}) y actualizá la traducción y su huella`;
      const faltan = sinTraducirDe(u, a);
      if (a.estado !== "falta" && faltan.length) detalle += ` · sin traducir: ${faltan.join(", ")}`;
      lineas.push(`  ${ROTULO[a.estado].padEnd(14)} ${a.traduccion.padEnd(32)} ${detalle}`);
      for (const e of a.errores) lineas.push(`  ${"".padEnd(14)} error: ${e}`);
    }
  }
  return { lineas, pendientes };
}

function sinTraducirDe(u, a) {
  if (!a.archivo.endsWith(".json") || a.estado === "falta") return [];
  try {
    const original = JSON.parse(readFileSync(join(u.dir, a.archivo), "utf8"));
    const trad = JSON.parse(readFileSync(join(u.dir, a.traduccion), "utf8"));
    return sinTraducir(extraer(tipoJson(a.archivo), original), trad);
  } catch {
    return [];
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opcion = (n) => {
    const i = args.indexOf(n);
    if (i === -1) return undefined;
    const v = args[i + 1];
    args.splice(i, 2);
    return v;
  };
  const idioma = opcion("--idioma");
  const rutaPlantilla = opcion("--plantilla");
  const todo = args.includes("--todo");
  const resto = args.filter((a) => a !== "--todo");

  if (rutaPlantilla) {
    const ruta = resolve(rutaPlantilla);
    if (!existsSync(ruta) || !/\.(md|json)$/.test(ruta)) {
      console.error(`No encuentro el original ${rutaPlantilla} (un .md o un .json).`);
      process.exit(1);
    }
    process.stdout.write(plantilla(ruta));
    if (idioma) console.error(`Guardala como ${rutaTraduccion(rutaPlantilla, idioma)}.`);
    process.exit(0);
  }

  const lista = resto[0] ? [{ dir: resolve(resto[0]) }] : [...bases().map((b) => ({ ...b, esBase: true })), ...carreras(), ...cursos().map((c) => ({ ...c, esCurso: true }))];
  let pendientes = 0;
  for (const { dir, repo, esBase, esCurso, atajo } of lista) {
    const comoBase = esBase || (existsSync(join(dir, "base.json")) && !esCamino(dir));
    const comoCurso = esCurso || existsSync(join(dir, "capsulas.json"));
    const comoAtajo = existsSync(join(dir, "atajo.json"));
    const falta = comoAtajo ? (leerRaiz(dir) ? null : `no se puede leer ${join(dir, "atajo.json")}: probá npm run validar -- ${dir}`) : comoCurso ? faltaCapsulas(dir, repo) : comoBase ? faltaBase(dir, repo) : faltaCarrera(dir, repo);
    // Una base de carreras.json sin clonar no frena el informe de las demás (el validador dice si alguna carrera la usa).
    if (falta && esBase) {
      console.error(`aviso: ${falta}\n`);
      continue;
    }
    if (falta) {
      console.error(falta);
      process.exit(1);
    }
    const r = informe(dir, { idioma, todo, conLecciones: !esCurso || !!atajo });
    pendientes += r.pendientes;
    console.log(r.lineas.length ? `${dir}\n${r.lineas.join("\n")}\n` : `${dir}: todo traducido y al día.\n`);
  }
  if (pendientes) {
    console.log(
      `${pendientes} archivo(s) por traducir o actualizar. Para empezar uno: npm run traducir -- --plantilla <original> > <traducción>.\n` +
        "Una traducción anota la huella del original del que sale; el formato está en docs/idiomas.md del repo gufa.",
    );
  }
}
