#!/usr/bin/env node
// El despliegue en Cloudflare (docs/cloudflare.md). Lo normal es que lo haga Cloudflare Workers Builds: en cada push a main
// de la app, y cuando un repo de contenido avisa por el Deploy Hook (su workflow «Avisar al sitio»), corre
//
//   npm run armar:cloudflare      (node tools/desplegar.mjs armar)
//       Clona los repos de caminos.json en .desplegar/repos, valida y arma el sitio con SITE_URL=https://pathsto.org,
//       revisa los límites de los archivos estáticos de Workers y escribe site/dist/version.json con el commit de la app
//       y el de cada repo usado. No sube nada ni pide secretos: después Workers Builds corre npx wrangler deploy.
//
// y a mano, cuando haga falta (el primer despliegue, o si Workers Builds no anda):
//
//   node tools/desplegar.mjs preparar [--dist site/dist]
//       Escribe <dist>/version.json (los repos clonados por tools/traer-carreras.mjs, con su .git) y revisa los límites
//       de Workers. Falla si no entra.
//   node tools/desplegar.mjs revisar [--dist site/dist]
//       Solo revisa los límites de Workers y dice cuánto se usa. Lo corre el CI de cada pull request (docs/ci.md).
//   npm run desplegar [-- --dry-run]
//       (node tools/desplegar.mjs desplegar …) Desde un checkout limpio de main con la sesión de wrangler (npx wrangler
//       login): lo mismo que armar, y despliega www y después el sitio (que lleva version.json).
//       --dry-run    todo menos subir: wrangler deploy --dry-run
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { configuradas, basesConfiguradas, capsulasConfiguradas, atajosConfigurados, raiz } from "./carrera.mjs";

/** La dirección del sitio en producción. */
export const SITIO = "https://pathsto.org";

/** Límites de los archivos estáticos de Workers (docs/cloudflare.md, «Fuentes»). */
export const LIMITES = { archivos: 20_000, bytesPorArchivo: 25 * 1024 * 1024, redireccionesFijas: 2_000, redireccionesDinamicas: 100, caracteresPorRedireccion: 1_000 };

/** Todos los repos de caminos.json: caminos, bases y cursos en cápsulas, como [{ repo, rama, dir }]. */
export const reposDeContenido = () => [...configuradas(), ...basesConfiguradas(), ...capsulasConfiguradas(), ...atajosConfigurados()];

const git = (args, opciones = {}) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...opciones }).trim();

/** Las líneas de un _redirects: todas y, aparte, cuántas son fijas y cuántas dinámicas (con * o :nombre). */
function contarRedirects(texto) {
  const lineas = texto.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  const dinamicas = lineas.filter((l) => /[*]|\/:[A-Za-z]/.test(l.split(/\s+/)[0])).length;
  return { lineas, dinamicas, fijas: lineas.length - dinamicas };
}

/** Problemas de un _redirects para Workers: cuántas fijas y dinámicas y el largo de cada línea. */
export function revisarRedirects(texto) {
  const { lineas, dinamicas, fijas } = contarRedirects(texto);
  const problemas = [];
  if (fijas > LIMITES.redireccionesFijas) problemas.push(`_redirects tiene ${fijas} redirecciones fijas y Workers acepta ${LIMITES.redireccionesFijas}`);
  if (dinamicas > LIMITES.redireccionesDinamicas) problemas.push(`_redirects tiene ${dinamicas} redirecciones dinámicas y Workers acepta ${LIMITES.redireccionesDinamicas}`);
  for (const l of lineas) {
    if (l.length > LIMITES.caracteresPorRedireccion) problemas.push(`_redirects: una línea pasa los ${LIMITES.caracteresPorRedireccion} caracteres: ${l.slice(0, 80)}…`);
    const partes = l.split(/\s+/);
    if (partes.length < 2 || partes.length > 3 || (partes[2] && !/^30[12378]$/.test(partes[2]))) problemas.push(`_redirects: línea que Workers no entiende como redirección: ${l}`);
  }
  return problemas;
}

/** Los archivos de una carpeta, con su tamaño. */
function archivos(dir, salida = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const ruta = join(dir, e.name);
    if (e.isDirectory()) archivos(ruta, salida);
    else salida.push({ ruta, bytes: statSync(ruta).size });
  }
  return salida;
}

/** Problemas del sitio armado frente a los límites de Workers. */
export function revisarSitio(dist) {
  const problemas = [];
  const todos = archivos(dist);
  if (todos.length > LIMITES.archivos) problemas.push(`el sitio tiene ${todos.length} archivos y Workers acepta ${LIMITES.archivos}`);
  for (const a of todos) if (a.bytes > LIMITES.bytesPorArchivo) problemas.push(`${a.ruta} pesa más de 25 MiB`);
  const redirects = join(dist, "_redirects");
  if (existsSync(redirects)) problemas.push(...revisarRedirects(readFileSync(redirects, "utf8")));
  return problemas;
}

/** Cuánto usa el sitio armado de cada límite, en una línea. */
export function usoDelSitio(dist) {
  const todos = archivos(dist);
  const redirects = join(dist, "_redirects");
  const { fijas, dinamicas } = contarRedirects(existsSync(redirects) ? readFileSync(redirects, "utf8") : "");
  const mayor = Math.max(0, ...todos.map((a) => a.bytes)) / 1024 / 1024;
  return `${todos.length} de ${LIMITES.archivos} archivos, el mayor de ${mayor.toFixed(1)} de ${LIMITES.bytesPorArchivo / 1024 / 1024} MiB; ${fijas} de ${LIMITES.redireccionesFijas} redirecciones fijas y ${dinamicas} de ${LIMITES.redireccionesDinamicas} dinámicas`;
}

/**
 * El commit de la app: Workers Builds lo dice en WORKERS_CI_COMMIT_SHA; GitHub Actions, en GITHUB_SHA; a mano, el HEAD del
 * checkout. Cuando el build arranca por un Deploy Hook, Workers Builds pone ahí la rama («main»): lo que no es un SHA no vale.
 */
export function commitDeLaApp(env, head) {
  return [env.WORKERS_CI_COMMIT_SHA, env.GITHUB_SHA].find((v) => /^[0-9a-f]{40}$/.test(v ?? "")) ?? head();
}

/** Lo que se armó: { app, repos: { "owner/nombre": commit } }, de los .git de la app y de cada repo clonado. */
export function versionArmada(lista = reposDeContenido()) {
  const repos = {};
  for (const { repo, dir } of lista) {
    try {
      if (!existsSync(join(dir, ".git"))) throw new Error("falta .git");
      repos[repo] = git(["-C", dir, "rev-parse", "HEAD"]);
    } catch {
      throw new Error(`${repo}: no hay un clon con .git en ${dir}; el despliegue clona los repos con node tools/traer-carreras.mjs ..`);
    }
  }
  return { app: commitDeLaApp(process.env, () => git(["-C", raiz, "rev-parse", "HEAD"])), repos };
}

const corto = (commit) => (commit ? String(commit).slice(0, 7) : "nada");

/** Corre un comando a la vista; falla si falla. */
function correr(cmd, args, opciones = {}) {
  console.error(`\n$ ${[cmd, ...args].join(" ")}`);
  const r = spawnSync(cmd, args, { stdio: "inherit", cwd: raiz, ...opciones });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")} terminó con ${r.status ?? r.signal}`);
}

/** Un caminos.json igual al del repo pero con cada dir en la carpeta donde se clonó (traer-carreras: <destino>/<nombre>). */
export function caminosClonados(config, destino) {
  const conDir = (lista = []) => lista.map((x) => ({ ...x, dir: join(destino, x.repo.split("/")[1]) }));
  return { ...config, caminos: conDir(config.caminos ?? config.carreras), bases: conDir(config.bases), capsulas: conDir(config.capsulas), atajos: conDir(config.atajos), carreras: undefined };
}

/** Un solo armado a la vez en esta carpeta (dos a mano se pisarían .desplegar/repos y site/dist). */
function tomarCandado(carpeta) {
  const candado = join(carpeta, "candado");
  mkdirSync(carpeta, { recursive: true });
  try {
    mkdirSync(candado);
  } catch {
    let pid = 0;
    try {
      pid = Number(readFileSync(join(candado, "pid"), "utf8"));
      process.kill(pid, 0);
      return null; // hay otro despliegue andando
    } catch {
      // el que lo tomó ya no existe: el candado quedó de una corrida cortada
    }
  }
  writeFileSync(join(candado, "pid"), String(process.pid));
  const soltar = () => rmSync(candado, { recursive: true, force: true });
  process.on("exit", soltar);
  return soltar;
}

/**
 * Clona los repos de contenido, valida y arma el sitio de producción y escribe version.json. Lo que corre Workers Builds
 * (armar) y la primera mitad de desplegar. Devuelve false si ya había otro armado andando en esta carpeta.
 */
function armarSitio() {
  const carpeta = join(raiz, ".desplegar");
  if (!tomarCandado(carpeta)) {
    console.error("Ya hay un armado andando en esta carpeta; no hago nada.");
    return false;
  }

  // Los repos de contenido, recién clonados de GitHub (la rama de caminos.json): nunca una copia local con cambios.
  const repos = join(carpeta, "repos");
  rmSync(repos, { recursive: true, force: true });
  correr(process.execPath, ["tools/traer-carreras.mjs", repos], { stdio: ["ignore", "ignore", "inherit"] });
  const config = JSON.parse(readFileSync(archivoConfigDelRepo(), "utf8"));
  const caminos = join(carpeta, "caminos.json");
  writeFileSync(caminos, `${JSON.stringify(caminosClonados(config, repos), null, 2)}\n`);
  process.env.CAMINOS_JSON = caminos;
  process.env.SITE_URL = SITIO;
  for (const v of ["CAMINOS", "CARRERAS", "CONTENT_DIR", "BASES", "CAPSULAS", "ATAJOS", "NIVELES_DE_PRUEBA"]) delete process.env[v];
  // La caché de Wikipedia se completa al armar: una copia aparte, así el checkout queda limpio para el próximo despliegue.
  const cache = join(carpeta, "wikipedia.json");
  if (!existsSync(cache)) writeFileSync(cache, readFileSync(join(raiz, "site/wikipedia.json")));
  process.env.WIKIPEDIA_CACHE = cache;

  const temporal = mkdtempSync(join(tmpdir(), "pathsto-"));
  try {
    const bin = process.env.PATHSTO_BIN ? resolve(raiz, process.env.PATHSTO_BIN) : join(temporal, "pathsto");
    if (!process.env.PATHSTO_BIN) correr("go", ["build", "-o", bin, "./cmd/pathsto"]);
    correr(process.execPath, ["tools/validar.mjs"]);
    correr(bin, ["armar"]);
    correr(bin, ["peso"]);
  } finally {
    rmSync(temporal, { recursive: true, force: true });
  }
  const dist = join(raiz, "site/dist");
  const problemas = revisarSitio(dist);
  if (problemas.length) throw new Error(problemas.join("\n"));
  const version = { ...versionArmada(), armado: new Date().toISOString() };
  writeFileSync(join(dist, "version.json"), `${JSON.stringify(version, null, 2)}\n`);
  console.error(`version.json: app ${corto(version.app)}, ${Object.entries(version.repos).map(([r, c]) => `${r} ${corto(c)}`).join(", ")}`);
  return true;
}

function desplegar(args) {
  const prueba = args.includes("--dry-run");
  const rama = git(["-C", raiz, "rev-parse", "--abbrev-ref", "HEAD"]);
  const sucio = git(["-C", raiz, "status", "--porcelain"]);
  if (rama !== "main" || sucio) {
    const problema = `el checkout está en ${rama}${sucio ? ", con cambios sin commitear" : ""}; se despliega desde main limpio (lo publicado tiene que ser un commit de main)`;
    if (!prueba) throw new Error(problema);
    console.error(`aviso: ${problema}. Sigo porque es --dry-run.`);
  }
  if (!prueba) correr("npx", ["wrangler", "whoami"]); // sin sesión, que falle antes de armar nada
  if (!armarSitio()) return;

  // www primero: version.json viaja con el sitio, así solo se publica si salieron los dos.
  const extra = prueba ? ["--dry-run"] : [];
  correr("npx", ["wrangler", "deploy", "-c", "deploy/www/wrangler.toml", ...extra]);
  correr("npx", ["wrangler", "deploy", ...extra]);
  console.error(prueba ? "\nListo (--dry-run: no se subió nada)." : `\nDesplegado en ${SITIO}.`);
}

/** caminos.json del repo (el de verdad, no el de CAMINOS_JSON). */
const archivoConfigDelRepo = () => {
  const nuevo = join(raiz, "caminos.json");
  return existsSync(nuevo) ? nuevo : join(raiz, "carreras.json");
};

async function main(args) {
  const [orden, ...resto] = args;
  if (orden === "preparar" || orden === "revisar") {
    const i = resto.indexOf("--dist");
    const dist = resolve(raiz, i >= 0 ? resto[i + 1] : "site/dist");
    const problemas = revisarSitio(dist);
    if (problemas.length) {
      for (const p of problemas) console.error(`error: ${p}`);
      process.exit(1);
    }
    if (orden === "revisar") return console.log(`Entra en los límites de Workers: ${usoDelSitio(dist)}.`);
    const version = { ...versionArmada(), armado: new Date().toISOString() };
    writeFileSync(join(dist, "version.json"), `${JSON.stringify(version, null, 2)}\n`);
    console.error(`version.json: app ${corto(version.app)}, ${Object.entries(version.repos).map(([r, c]) => `${r} ${corto(c)}`).join(", ")}`);
    return;
  }
  if (orden === "armar") {
    if (!armarSitio()) process.exit(1);
    return;
  }
  if (orden === "desplegar") return desplegar(resto);
  console.error("uso: node tools/desplegar.mjs armar | preparar [--dist site/dist] | revisar [--dist site/dist] | desplegar [--dry-run]");
  process.exit(2);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(`error: ${e.message}`);
    process.exit(1);
  });
}
