// Los scripts de npm se ejecutan tanto desde la raíz como desde site.
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = fileURLToPath(new URL("../", import.meta.url));
const [orden, ...args] = process.argv.slice(2);
if (!orden) {
  console.error("Uso: node tools/pathsto.mjs <subcomando> [argumentos]");
  process.exit(2);
}
if (orden === "armar" && (args[0] === "--outDir" || args[0]?.startsWith("--outDir="))) {
  const opcion = args.shift();
  const destino = opcion === "--outDir" ? args.shift() : opcion.slice("--outDir=".length);
  if (!destino) {
    console.error("Falta la carpeta de --outDir");
    process.exit(2);
  }
  args.unshift("--destino", resolve(destino));
}

const bin = process.env.PATHSTO_BIN;
const comando = bin ? resolve(raiz, bin) : "go";
const prefijo = bin ? [] : ["run", "./cmd/pathsto"];
const resultado = spawnSync(comando, [...prefijo, orden, ...args], { cwd: raiz, stdio: "inherit" });
if (resultado.error) throw resultado.error;
if (resultado.signal) process.kill(process.pid, resultado.signal);
else process.exitCode = resultado.status ?? 1;
