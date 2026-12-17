#!/usr/bin/env node
// Lo que necesita el despliegue en Cloudflare (.github/workflows/deploy.yml, docs/cloudflare.md):
//
//   node tools/desplegar.mjs preparar [--dist site/dist]
//       Escribe <dist>/version.json con el commit de la app y el de cada repo de caminos.json que se usó para armar el
//       sitio (los clonados por tools/traer-carreras.mjs, con su .git), y revisa que el sitio entre en los límites de los
//       archivos estáticos de Workers. Falla si no.
//   node tools/desplegar.mjs comparar <url de version.json>
//       Compara lo desplegado (la version.json publicada) con el último commit de la rama de cada repo de caminos.json
//       (git ls-remote, sin tokens: los repos son públicos) y con el de la app (GITHUB_SHA o HEAD). Escribe
//       cambio=true|false y motivo=… en $GITHUB_OUTPUT (o en la salida, sin Actions). Si no puede leer la version.json
//       publicada (sin red, 403, 404, algo que no es JSON), avisa y dice cambio=false: no es lo mismo que «cambió».
//   npm run desplegar [-- --si-cambio] [--actualizar] [--dry-run]
//       (node tools/desplegar.mjs desplegar …) Todo el despliegue a mano, desde un checkout limpio de main con la sesión
//       de wrangler (npx wrangler login): clona los repos de caminos.json en .desplegar/repos, valida y arma el sitio con
//       SITE_URL=https://pathsto.org, escribe version.json y despliega www y después el sitio (que lleva version.json).
//       --si-cambio  solo si cambió algo frente a https://pathsto.org/version.json (para correrlo cada 15 minutos)
//       --actualizar antes, git pull --ff-only (y npm ci si cambió package-lock.json)
//       --dry-run    todo menos subir: wrangler deploy --dry-run
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { configuradas, basesConfiguradas, capsulasConfiguradas, raiz } from "./carrera.mjs";

/** La dirección del sitio en producción. */
export const SITIO = "https://pathsto.org";

/** Límites de los archivos estáticos de Workers (docs/cloudflare.md, «Fuentes»). */
export const LIMITES = { archivos: 20_000, bytesPorArchivo: 25 * 1024 * 1024, redireccionesFijas: 2_000, redireccionesDinamicas: 100, caracteresPorRedireccion: 1_000 };

/** Todos los repos de caminos.json: caminos, bases y cursos en cápsulas, como [{ repo, rama, dir }]. */
export const reposDeContenido = () => [...configuradas(), ...basesConfiguradas(), ...capsulasConfiguradas()];

const git = (args, opciones = {}) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...opciones }).trim();

/** Problemas de un _redirects para Workers: cuántas fijas y dinámicas (con * o :nombre) y el largo de cada línea. */
export function revisarRedirects(texto) {
  const lineas = texto.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  const problemas = [];
  const dinamicas = lineas.filter((l) => /[*]|\/:[A-Za-z]/.test(l.split(/\s+/)[0]));
  const fijas = lineas.length - dinamicas.length;
  if (fijas > LIMITES.redireccionesFijas) problemas.push(`_redirects tiene ${fijas} redirecciones fijas y Workers acepta ${LIMITES.redireccionesFijas}`);
  if (dinamicas.length > LIMITES.redireccionesDinamicas) problemas.push(`_redirects tiene ${dinamicas.length} redirecciones dinámicas y Workers acepta ${LIMITES.redireccionesDinamicas}`);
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

/** Lo que se armó: { app, repos: { "owner/nombre": commit } }, de los .git de la app y de cada repo clonado. */
export function versionArmada(lista = reposDeContenido()) {
  const repos = {};
  for (const { repo, dir } of lista) {
    try {
      repos[repo] = git(["-C", dir, "rev-parse", "HEAD"]);
    } catch {
      throw new Error(`${repo}: no hay un clon con .git en ${dir}; el despliegue clona los repos con node tools/traer-carreras.mjs ..`);
    }
  }
  return { app: process.env.GITHUB_SHA || git(["-C", raiz, "rev-parse", "HEAD"]), repos };
}

/** El último commit de la rama de cada repo, en GitHub. */
export function versionActual(lista = reposDeContenido()) {
  const repos = {};
  for (const { repo, rama } of lista) {
    const salida = git(["ls-remote", `https://github.com/${repo}.git`, `refs/heads/${rama}`]);
    const commit = salida.split(/\s+/)[0];
    if (!/^[0-9a-f]{40}$/.test(commit ?? "")) throw new Error(`${repo}: no encontré la rama ${rama} en GitHub`);
    repos[repo] = commit;
  }
  return { app: process.env.GITHUB_SHA || git(["-C", raiz, "rev-parse", "HEAD"]), repos };
}

/**
 * La version.json publicada: { ok: true, version } o, si no se pudo leer (sin red, un 403 o un 404, algo que no es JSON
 * o no tiene la forma de version.json), { ok: false, motivo }. «No se pudo leer» no es «cambió»: ver decidir().
 */
export async function leerDesplegada(url, buscar = fetch) {
  let r;
  try {
    r = await buscar(url, { headers: { "cache-control": "no-cache" } });
  } catch (e) {
    return { ok: false, motivo: `no pude leer ${url}: ${e.message}` };
  }
  if (!r.ok) return { ok: false, motivo: `${url} respondió ${r.status}` };
  let version;
  try {
    version = await r.json();
  } catch {
    return { ok: false, motivo: `${url} no es JSON` };
  }
  if (!version || typeof version !== "object" || typeof version.repos !== "object" || !version.repos) return { ok: false, motivo: `${url} no tiene la forma de version.json` };
  return { ok: true, version };
}

/** Por qué hay que volver a desplegar: [] si lo desplegado es lo de ahora. */
export function cambios(desplegada, actual) {
  const motivos = [];
  if (desplegada.app !== actual.app) motivos.push(`app: ${corto(desplegada.app)} → ${corto(actual.app)}`);
  for (const [repo, commit] of Object.entries(actual.repos))
    if (desplegada.repos[repo] !== commit) motivos.push(`${repo}: ${corto(desplegada.repos[repo])} → ${corto(commit)}`);
  return motivos;
}

/**
 * Qué hace el cron: { cambio, motivo, aviso? }. Si no se pudo leer lo desplegado, no despliega y avisa: un error que dura
 * (un 403 de una regla de la zona, el sitio caído) no tiene que redesplegar cada 15 minutos. Un push o una corrida a mano
 * despliegan igual.
 */
export function decidir(lectura, actual) {
  if (!lectura.ok) return { cambio: false, motivo: "no se pudo leer lo desplegado", aviso: `${lectura.motivo}; no despliego en el modo «solo si cambió» (un despliegue normal despliega igual)` };
  const motivos = cambios(lectura.version, actual);
  return { cambio: motivos.length > 0, motivo: motivos.join("; ") || "nada cambió" };
}
const corto = (commit) => (commit ? String(commit).slice(0, 7) : "nada");

function salida(pares) {
  const texto = Object.entries(pares).map(([k, v]) => `${k}=${String(v).replace(/\n/g, " ")}`).join("\n") + "\n";
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, texto);
  process.stdout.write(texto);
}

/** Corre un comando a la vista; falla si falla. */
function correr(cmd, args, opciones = {}) {
  console.error(`\n$ ${[cmd, ...args].join(" ")}`);
  const r = spawnSync(cmd, args, { stdio: "inherit", cwd: raiz, ...opciones });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")} terminó con ${r.status ?? r.signal}`);
}

/** Los argumentos de desplegar sin --actualizar (para volver a correr el código recién traído). */
export const sinActualizar = (args) => args.filter((a) => a !== "--actualizar");

/** Un caminos.json igual al del repo pero con cada dir en la carpeta donde se clonó (traer-carreras: <destino>/<nombre>). */
export function caminosClonados(config, destino) {
  const conDir = (lista = []) => lista.map((x) => ({ ...x, dir: join(destino, x.repo.split("/")[1]) }));
  return { ...config, caminos: conDir(config.caminos ?? config.carreras), bases: conDir(config.bases), capsulas: conDir(config.capsulas), carreras: undefined };
}

/** Un solo despliegue a la vez en esta máquina (un cron cada 15 minutos puede pisarse con uno a mano). */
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

async function desplegar(args) {
  const prueba = args.includes("--dry-run");
  const siCambio = args.includes("--si-cambio");
  if (args.includes("--actualizar")) {
    const huella = () => createHash("sha256").update(readFileSync(join(raiz, "package-lock.json"))).digest("hex");
    const antes = huella();
    correr("git", ["pull", "--ff-only", "--quiet"]);
    if (huella() !== antes) correr("npm", ["ci", "--no-audit", "--no-fund"]);
    // El código de este archivo pudo cambiar con el pull: sigue el de ahora.
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), "desplegar", ...sinActualizar(args)], { stdio: "inherit", cwd: raiz });
    process.exit(r.status ?? 1);
  }

  const carpeta = join(raiz, ".desplegar");
  if (!tomarCandado(carpeta)) {
    console.error("Ya hay un despliegue andando en esta máquina; no hago nada.");
    return;
  }

  const rama = git(["-C", raiz, "rev-parse", "--abbrev-ref", "HEAD"]);
  const sucio = git(["-C", raiz, "status", "--porcelain"]);
  if (rama !== "main" || sucio) {
    const problema = `el checkout está en ${rama}${sucio ? ", con cambios sin commitear" : ""}; se despliega desde main limpio (lo publicado tiene que ser un commit de main)`;
    if (!prueba) throw new Error(problema);
    console.error(`aviso: ${problema}. Sigo porque es --dry-run.`);
  }

  if (siCambio) {
    const { cambio, motivo, aviso } = decidir(await leerDesplegada(`${SITIO}/version.json`), versionActual());
    if (aviso) console.error(`aviso: ${aviso}`);
    if (!cambio) {
      console.error(`Nada para desplegar: ${motivo}.`);
      return;
    }
    console.error(`Hay que desplegar: ${motivo}.`);
  }

  if (!prueba) correr("npx", ["wrangler", "whoami"]); // sin sesión, que falle antes de armar nada

  // Los repos de contenido, recién clonados de GitHub (la rama de caminos.json): nunca una copia local con cambios.
  const repos = join(carpeta, "repos");
  rmSync(repos, { recursive: true, force: true });
  correr(process.execPath, ["tools/traer-carreras.mjs", repos], { stdio: ["ignore", "ignore", "inherit"] });
  const config = JSON.parse(readFileSync(archivoConfigDelRepo(), "utf8"));
  const caminos = join(carpeta, "caminos.json");
  writeFileSync(caminos, `${JSON.stringify(caminosClonados(config, repos), null, 2)}\n`);
  process.env.CAMINOS_JSON = caminos;
  process.env.SITE_URL = SITIO;
  for (const v of ["CAMINOS", "CARRERAS", "CONTENT_DIR", "BASES", "CAPSULAS"]) delete process.env[v];
  // La caché de Wikipedia se completa al armar: una copia aparte, así el checkout queda limpio para el próximo despliegue.
  const cache = join(carpeta, "wikipedia.json");
  if (!existsSync(cache)) writeFileSync(cache, readFileSync(join(raiz, "site/wikipedia.json")));
  process.env.WIKIPEDIA_CACHE = cache;

  correr(process.execPath, ["tools/peso.mjs", "--armar"]); // validador, sitio y tope de peso
  const dist = join(raiz, "site/dist");
  const problemas = revisarSitio(dist);
  if (problemas.length) throw new Error(problemas.join("\n"));
  const version = { ...versionArmada(), armado: new Date().toISOString() };
  writeFileSync(join(dist, "version.json"), `${JSON.stringify(version, null, 2)}\n`);
  console.error(`version.json: app ${corto(version.app)}, ${Object.entries(version.repos).map(([r, c]) => `${r} ${corto(c)}`).join(", ")}`);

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
  if (orden === "preparar") {
    const i = resto.indexOf("--dist");
    const dist = resolve(raiz, i >= 0 ? resto[i + 1] : "site/dist");
    const problemas = revisarSitio(dist);
    if (problemas.length) {
      for (const p of problemas) console.error(`error: ${p}`);
      process.exit(1);
    }
    const version = { ...versionArmada(), armado: new Date().toISOString() };
    writeFileSync(join(dist, "version.json"), `${JSON.stringify(version, null, 2)}\n`);
    console.error(`version.json: app ${corto(version.app)}, ${Object.entries(version.repos).map(([r, c]) => `${r} ${corto(c)}`).join(", ")}`);
    return;
  }
  if (orden === "comparar") {
    const url = resto[0];
    if (!url) throw new Error("falta la dirección de version.json");
    const { cambio, motivo, aviso } = decidir(await leerDesplegada(url), versionActual());
    if (aviso) console.error(`::warning title=No pude leer version.json::${aviso}`);
    salida({ cambio, motivo });
    return;
  }
  if (orden === "desplegar") return desplegar(resto);
  console.error("uso: node tools/desplegar.mjs preparar [--dist site/dist] | comparar <url de version.json> | desplegar [--si-cambio] [--actualizar] [--dry-run]");
  process.exit(2);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(`error: ${e.message}`);
    process.exit(1);
  });
}
