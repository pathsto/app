#!/usr/bin/env node
// Clona cada carrera de carreras.json (por HTTPS, solo la última versión de su rama) dentro de una carpeta,
// y escribe en la salida las carpetas separadas por comas, listas para CARRERAS. Lo usa el build de Docker.
// Uso: node tools/traer-carreras.mjs <carpeta>
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { configuradas } from "./carrera.mjs";

const destino = resolve(process.argv[2] ?? "carreras");
mkdirSync(destino, { recursive: true });
const dirs = configuradas().map(({ repo, rama }) => {
  const dir = join(destino, basename(repo));
  execFileSync("git", ["clone", "--quiet", "--depth", "1", "--branch", rama, `https://github.com/${repo}.git`, dir], { stdio: ["ignore", "ignore", "inherit"] });
  return dir;
});
console.log(dirs.join(","));
