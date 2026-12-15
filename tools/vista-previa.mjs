#!/usr/bin/env node
// Arma una vista previa estática del sitio, sin API ni cuentas (el progreso queda en el navegador),
// con todas las rutas relativas para poder abrirla como archivos sueltos o alojarla en cualquier lado.
// Uso: node tools/vista-previa.mjs [carpeta-salida]   (por defecto site/dist-preview)
import { execSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync, statSync, rmSync } from "node:fs";
import { join, relative, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const salida = resolve(process.argv[2] ?? join(raiz, "site", "dist-preview"));
rmSync(salida, { recursive: true, force: true });
execSync("npm run build -w site", { cwd: raiz, stdio: "inherit", env: { ...process.env, PUBLIC_PREVIEW: "1", OUT_DIR: salida } });

const archivos = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? archivos(join(d, f)) : [join(d, f)]));
for (const f of archivos(salida)) {
  if (!/\.(html|css|js)$/.test(f)) continue;
  let hasta = relative(dirname(f), salida) || ".";
  hasta = hasta.split("\\").join("/");
  const t = readFileSync(f, "utf8").replace(/(["'(])\/assets\//g, `$1${hasta}/assets/`);
  writeFileSync(f, t);
}
console.log(`Vista previa en ${salida}`);
