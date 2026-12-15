#!/usr/bin/env node
// Junta en una carpeta cada carrera de carreras.json y escribe en la salida las carpetas separadas por comas,
// listas para CARRERAS. Lo usan el build de Docker y el CI.
// Si se pasa --local <carpeta> y ahí hay una carrera (o varias, una por subcarpeta) cuyo carrera.json dice el
// mismo repo, se copia esa y no se clona nada. Las demás se clonan por HTTPS, solo la última versión de su rama.
// Uso: node tools/traer-carreras.mjs <carpeta> [--local <carpeta>]
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { configuradas } from "./carrera.mjs";

const args = process.argv.slice(2);
const iLocal = args.indexOf("--local");
const local = iLocal >= 0 ? resolve(args.splice(iLocal, 2)[1]) : null;
const destino = resolve(args[0] ?? "carreras");

/** repo (owner/nombre, el de su carrera.json) → carpeta, de las carreras que hay en --local. */
function locales(dir) {
  const porRepo = new Map();
  if (!dir || !existsSync(dir)) return porRepo;
  const candidatas = [dir, ...readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => join(dir, e.name))];
  for (const c of candidatas) {
    const ruta = join(c, "carrera.json");
    if (!existsSync(ruta)) continue;
    const { repo } = JSON.parse(readFileSync(ruta, "utf8"));
    if (repo && !porRepo.has(repo)) porRepo.set(repo, c);
  }
  return porRepo;
}

const disponibles = locales(local);
mkdirSync(destino, { recursive: true });
const dirs = configuradas().map(({ repo, rama }) => {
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
});
for (const repo of disponibles.keys()) if (!configuradas().some((c) => c.repo === repo)) console.error(`aviso: la copia local de ${repo} no está en carreras.json; no se usa`);
console.log(dirs.join(","));
