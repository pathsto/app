#!/usr/bin/env node
// Junta en una carpeta cada camino y cada base de tramos comunes de caminos.json, y escribe en la salida cuatro líneas,
// CAMINOS=…, BASES=…, ATAJOS=… y CAPSULAS=… (los cursos en cápsulas), con las carpetas separadas por comas: se pasan tal cual con env $(…). Lo usan el build de Docker y el CI.
// Si se pasa --local <carpeta> (una o varias veces) y ahí hay un camino o una base (o varios, uno por subcarpeta) cuyo
// camino.json (o carrera.json) o base.json dice el mismo repo, se copia esa y no se clona nada. Las demás se clonan por HTTPS, solo la
// última versión de su rama.
// Uso: node tools/traer-carreras.mjs <carpeta> [--local <carpeta>]...
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { configuradas, basesConfiguradas, capsulasConfiguradas, atajosConfigurados, descubrirAtajos, repoVigente } from "./carrera.mjs";
import { planDeCurso } from "./formato.mjs";

const args = process.argv.slice(2);
const locales = [];
for (let i = args.indexOf("--local"); i >= 0; i = args.indexOf("--local")) locales.push(resolve(args.splice(i, 2)[1]));
const destino = resolve(args[0] ?? "carreras");

/** repo (owner/nombre, el de su camino.json, carrera.json o base.json) → carpeta, de lo que hay en las carpetas --local. */
function copiasLocales(dirs) {
  const porRepo = new Map();
  for (const dir of dirs) {
    if (!existsSync(dir)) continue;
    const candidatas = [dir, ...readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => join(dir, e.name))];
    for (const c of candidatas) {
      // El índice se comparte entre atajos. Sus planes identifican el repo aunque el clon tenga otro nombre.
      if (existsSync(join(c, "atajos.json"))) {
        const [primero] = descubrirAtajos({ dir: c });
        if (primero) {
          const { repo } = JSON.parse(readFileSync(join(primero.dir, planDeCurso(primero.dir)), "utf8"));
          if (repo) porRepo.set(repoVigente(repo), c);
        }
      }
      for (const archivo of ["camino.json", "carrera.json", "base.json", "atajo.json", "capsulas.json"]) {
        const ruta = join(c, archivo);
        if (!existsSync(ruta)) continue;
        const { repo } = JSON.parse(readFileSync(ruta, "utf8"));
        // Una copia que todavía dice el nombre de antes del repo (caminos.json, "antes") vale por el de ahora.
        if (repo && !porRepo.has(repoVigente(repo))) porRepo.set(repoVigente(repo), c);
      }
    }
  }
  return porRepo;
}

const disponibles = copiasLocales(locales);
// Una colección vacía se reconoce por el nombre del repo.
for (const { repo } of atajosConfigurados()) {
  const nombre = basename(repo);
  if (disponibles.has(repo)) continue;
  const copia = locales.map((dir) => basename(dir) === nombre ? dir : join(dir, nombre)).find((dir) => existsSync(dir));
  if (copia) disponibles.set(repo, copia);
}
mkdirSync(destino, { recursive: true });
const traer = ({ repo, rama }) => {
  const dir = join(destino, basename(repo));
  const copia = disponibles.get(repo);
  if (copia) {
    cpSync(copia, dir, { recursive: true, filter: (f) => basename(f) !== ".git" });
    console.error(`${repo}: copia local`);
  } else {
    execFileSync("git", ["clone", "--quiet", "--depth", "1", "--branch", rama, `https://github.com/${repo}.git`, dir], { stdio: ["ignore", "ignore", "inherit"] });
    console.error(`${repo}: clonada de GitHub (${rama})`);
  }
  return dir;
};
const carreras = configuradas().map(traer);
const bases = basesConfiguradas().map(traer);
const cursos = capsulasConfiguradas().map(traer);
const atajos = atajosConfigurados().map(traer);
const usados = new Set([...configuradas(), ...basesConfiguradas(), ...capsulasConfiguradas(), ...atajosConfigurados()].map((c) => c.repo));
for (const repo of disponibles.keys()) if (!usados.has(repo)) console.error(`aviso: la copia local de ${repo} no está en carreras.json; no se usa`);
console.log(`CAMINOS=${carreras.join(",")}`);
console.log(`BASES=${bases.join(",")}`);
console.log(`CAPSULAS=${cursos.join(",")}`);
console.log(`ATAJOS=${atajos.join(",")}`);
