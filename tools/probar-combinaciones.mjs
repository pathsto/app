#!/usr/bin/env node
// Prueba los niveles (docs/formato.md) con los contenidos reales, en las cuatro combinaciones de la base y el camino: cada uno
// de main o con las marcas de nivel. Los commits están en tools/fixtures/combinaciones-niveles.json.
//   Apagados: las cuatro se validan y se arman, y todos los archivos del sitio son iguales a los de main.
//   Prendidos: a la que tiene las marcas en los dos repos le falta solo lo que pide la prueba de cada tramo: estas marcas son de
//   antes de que las preguntas dijeran su clase. Se arma sin esas pruebas. Las otras tres se cortan, cada una por su motivo.
// Uso: node tools/probar-combinaciones.mjs [validar|apagados|prendidos] [carpeta con cada repo sin copia de trabajo: <nombre>.git]
// Sin nada, las tres partes, con los repos bajados de GitHub. Los armados van de a uno.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { leerBases } from "./carrera.mjs";
import { planSegun } from "./niveles.mjs";
import { validarContenido } from "./validar.mjs";

const PARTES = ["validar", "apagados", "prendidos"];
const [parte, local] = PARTES.includes(process.argv[2]) ? process.argv.slice(2) : [undefined, process.argv[2]];
const raiz = resolve(import.meta.dirname, "..");
const repos = JSON.parse(readFileSync(join(raiz, "tools/fixtures/combinaciones-niveles.json"), "utf8"));
const tmp = mkdtempSync(join(tmpdir(), "combinaciones-"));
// Lo que la app registró como publicado (programas-historicos.json) es de hoy, y estos contenidos son de antes: van sin nada registrado.
const PROGRAMAS_HISTORICOS = join(tmp, "programas-historicos.json");
writeFileSync(PROGRAMAS_HISTORICOS, "{}");
const leer = (ruta) => JSON.parse(readFileSync(ruta, "utf8"));
const COMBINACIONES = [["main", "main"], ["marcas", "main"], ["main", "marcas"], ["marcas", "marcas"]];
const nombre = ([base, camino]) => `base ${base} × camino ${camino}`;

/** Cada repo en sus dos commits, sin .git: así el sitio no lleva el número de commit y se puede comparar. */
function traer() {
  for (const [que, { repo, main, marcas }] of Object.entries(repos).filter(([k]) => !k.startsWith("$"))) {
    let git = local && join(resolve(local), `${basename(repo)}.git`);
    if (!git) {
      git = join(tmp, `${que}.git`);
      execFileSync("git", ["init", "-q", "--bare", git]);
      execFileSync("git", ["--git-dir", git, "fetch", "-q", "--depth", "1", `https://github.com/${repo}`, main, marcas], { stdio: "inherit" });
    }
    for (const [cual, sha] of Object.entries({ main, marcas })) {
      const dir = join(tmp, que, cual);
      mkdirSync(dir, { recursive: true });
      execFileSync("tar", ["x", "-C", dir], { input: execFileSync("git", ["--git-dir", git, "archive", sha], { maxBuffer: 1 << 30 }) });
    }
  }
}
const dir = (que, cual) => join(tmp, que, cual);

/** Lo que falta para la prueba con los niveles prendidos (tools/validar.mjs): la clase de cada pregunta y los tramos que saldrían del camino. */
const dePrueba = (e) => /: con los niveles prendidos (no se puede armar la prueba: |\S+ deja de ser parte del camino: )/.test(e);

/** Los errores de una combinación: los de la base y los del camino, como los ve el armado. */
function errores([base, camino], niveles) {
  const bases = leerBases([{ dir: dir("base", base) }]);
  return [...validarContenido(dir("base", base), undefined, bases).errores, ...validarContenido(dir("camino", camino), undefined, bases, true, { niveles }).errores];
}

function validar() {
  for (const c of COMBINACIONES) assert.deepEqual(errores(c, false), [], `${nombre(c)}, apagados`);
  console.log("ok apagados: las cuatro combinaciones se validan");

  const [nada, soloBase, soloCamino, todo] = COMBINACIONES.map((c) => errores(c, true));
  const faltan = (xs) => new Set(xs.filter((e) => /le falta decir "niveles"/.test(e)).map((e) => /a (\S+) le falta/.exec(e)[1]));
  const comunes = leer(join(dir("camino", "main"), "camino.json")).tramos.filter((m) => m.desde).map((m) => m.id);
  assert.deepEqual(todo.filter((e) => !dePrueba(e)), [], "con las marcas en los dos repos, no falta nada de los niveles");
  assert.ok(todo.some((e) => /falta "clase"/.test(e)), "pero sus preguntas no dicen de qué clase son, y la prueba no se puede armar");
  // Los niveles hacen optativas algunas clases, no tramos: estas marcas sacarían Lógica y Economía de lo que pide el camino.
  const salen = todo.flatMap((e) => /prendidos (\S+) deja de ser parte del camino/.exec(e)?.[1] ?? []);
  assert.ok(["logica", "economia"].every((id) => salen.includes(id)), `salen ${salen}`);
  assert.ok([...faltan(nada)].some((id) => comunes.includes(id)) && [...faltan(nada)].some((id) => !comunes.includes(id)), "sin marcas, faltan en los dos repos");
  assert.ok(faltan(soloBase).size && [...faltan(soloBase)].every((id) => !comunes.includes(id)), "con las marcas solo en la base, faltan las del camino");
  assert.deepEqual([...faltan(soloCamino)].sort(), comunes.sort(), "con las marcas solo en el camino, faltan las de la base");
  console.log(`ok prendidos: a la combinación completa le falta solo lo de la prueba (${todo.length} avisos), y las otras tres se cortan`);

  // Qué cambia en lo que pide cada tramo, y nada más. Economía pide Probabilidad y Lógica; prendida, solo Probabilidad.
  const plan = (cual, si) => new Map(planSegun({ materias: leer(join(dir("camino", cual), "camino.json")).tramos }, si).materias.map((m) => [m.id, m.requiere]));
  const hoy = plan("main", false), con = plan("marcas", true);
  assert.deepEqual([...plan("marcas", false)], [...hoy], "apagados, los previos de siempre");
  assert.deepEqual([...hoy.keys()].filter((id) => hoy.get(id).join() !== con.get(id).join()).sort(), ["criptografia", "datos", "economia", "modelos-ia", "probabilidad", "proyecto-final"]);
  assert.deepEqual(con.get("economia"), ["probabilidad"]);
  // economia/01, para profundizar, pide una clase de Lógica, que con los niveles prendidos Economía no pide como tramo.
  const economia = join(dir("camino", "marcas"), "tramos/economia"), uno = leer(join(economia, "tramo.json")).clases[0];
  assert.deepEqual([uno.nivel, leer(join(economia, "clases", uno.carpeta, "clase.json")).requiere.includes("logica/02")], ["profundizar", true]);
  console.log("ok previos: cambian los seis tramos que tienen que cambiar, y ningún otro");
}

/** Arma el sitio con una combinación. Devuelve su carpeta, o lo que dijo si no se armó. */
function armar([base, camino], prendidos) {
  const nro = `${base}-${camino}${prendidos ? "-prendidos" : ""}`, dist = join(tmp, "dist", nro), cache = join(tmp, `wikipedia-${nro}.json`);
  cpSync(join(raiz, "site/wikipedia.json"), cache);
  const env = { ...process.env, CAMINOS: dir("camino", camino), BASES: dir("base", base), CAPSULAS: "", ATAJOS: "", WIKIPEDIA_CACHE: cache, PROGRAMAS_HISTORICOS, NIVELES_DE_PRUEBA: prendidos ? dir("camino", camino) : "" };
  for (const v of ["CARRERAS", "CONTENT_DIR", "CAMINOS_JSON", "CARRERAS_JSON", "SITE_URL"]) delete env[v];
  const desde = Date.now();
  const r = spawnSync("npm", ["run", "build", "-w", "site", "--", "--outDir", dist], { cwd: raiz, env, encoding: "utf8", maxBuffer: 1 << 28 });
  console.log(`  ${nombre([base, camino])}, ${prendidos ? "prendidos" : "apagados"}: ${r.status === 0 ? "armado" : "cortado"} en ${Math.round((Date.now() - desde) / 1000)} s`);
  return { dist: r.status === 0 ? dist : null, salida: r.stdout + r.stderr };
}

/** Archivo → huella de sus bytes, sin los metadatos de versión que incluyen la hora del armado. */
function huellas(dist) {
  return new Map(readdirSync(dist, { recursive: true }).map(String).filter((f) => f !== "version.json" && statSync(join(dist, f)).isFile()).sort().map((f) => [f, createHash("sha256").update(readFileSync(join(dist, f))).digest("hex")]));
}

function apagados() {
  const armados = COMBINACIONES.map((c) => {
    const { dist, salida } = armar(c, false);
    assert.ok(dist, `${nombre(c)}, apagados, no se armó:\n${salida.slice(-3000)}`);
    const h = huellas(dist);
    if (c !== COMBINACIONES[0]) rmSync(dist, { recursive: true });
    return h;
  });
  const [main] = armados;
  assert.ok(main.size > 1000, `son pocos archivos: ${main.size}`);
  for (const [i, h] of armados.entries()) {
    const distintos = [...new Set([...main.keys(), ...h.keys()])].filter((f) => main.get(f) !== h.get(f));
    assert.deepEqual(distintos.slice(0, 10), [], `${nombre(COMBINACIONES[i])}, apagados: ${distintos.length} archivos distintos de los de main`);
  }
  console.log(`ok apagados: ${main.size} archivos iguales a los de main en las cuatro combinaciones`);
}

/** Saca la evaluación de los tramos: sin la clase de cada pregunta, la prueba no se puede armar, y acá se mira el filtro. */
function sinEvaluaciones(...carpetas) {
  for (const tramos of carpetas.map((d) => join(d, "tramos"))) {
    for (const id of readdirSync(tramos)) {
      const ruta = join(tramos, id, "tramo.json");
      if (!existsSync(ruta)) continue;
      const { evaluacion: _, ...tramo } = leer(ruta);
      writeFileSync(ruta, JSON.stringify(tramo, null, 2));
    }
  }
}

function prendidos() {
  const motivos = [/le falta decir "niveles"/, /camino\/main\/tramos\/\S+: a \S+ le falta decir "niveles"/, /base\/main\/tramos\/\S+: a \S+ le falta decir "niveles"/];
  for (const [i, c] of COMBINACIONES.entries()) {
    if (i === 3) {
      const { dist, salida } = armar(c, true);
      assert.equal(dist, null, "sin la clase de cada pregunta, tenía que cortarse");
      assert.match(salida, /no se puede armar la prueba: .*falta "clase"/);
      sinEvaluaciones(dir("base", "marcas"), dir("camino", "marcas"));
    }
    const { dist, salida } = armar(c, true);
    if (i < 3) {
      assert.equal(dist, null, `${nombre(c)}, prendidos: tenía que cortarse`);
      assert.match(salida, motivos[i]);
      continue;
    }
    assert.ok(dist, `${nombre(c)}, prendidos, no se armó:\n${salida.slice(-3000)}`);
    // El filtro nunca es parcial: está en el camino y en todos los tramos con clases para profundizar, y en todas sus clases.
    const camino = leer(join(dir("camino", "marcas"), "camino.json"));
    let clases = 0;
    for (const m of camino.tramos) {
      const enRepo = join(dir(m.desde ? "base" : "camino", "marcas"), "tramos", m.id, "tramo.json");
      let tramo;
      try { tramo = leer(enRepo); } catch { continue; }
      const profundas = tramo.clases.filter((x) => x.nivel === "profundizar");
      for (const pre of ["", "en/"]) {
        const base = join(dist, pre, camino.id, "tramos", m.id);
        assert.equal(readFileSync(join(base, "index.html"), "utf8").includes("data-mostrar-profundizar"), profundas.length > 0, `${pre}${m.id}: el filtro del tramo`);
        for (const x of tramo.clases.filter((x) => x.carpeta)) {
          const html = readFileSync(join(base, String(x.numero).padStart(2, "0"), "index.html"), "utf8");
          assert.equal(html.includes("gufa-oculta sin-profundizar"), x.nivel === "profundizar", `${pre}${m.id}/${x.numero}: el aviso de clase oculta`);
          clases++;
        }
      }
    }
    assert.ok(clases > 100);
    console.log(`ok prendidos: solo se arma la combinación completa, con el filtro en todo el camino (${clases} páginas de clase)`);
  }
}

try {
  traer();
  for (const [n, f] of Object.entries({ validar, apagados, prendidos })) if (!parte || parte === n) f();
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
