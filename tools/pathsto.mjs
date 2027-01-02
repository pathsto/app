// Los scripts de npm se ejecutan tanto desde la raíz como desde site.
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = fileURLToPath(new URL("../", import.meta.url));
const [orden, ...args] = process.argv.slice(2);
if (orden === "armar" && args[0] === "--outDir" && args.length === 2) {
  args.splice(0, 2, "--destino", resolve(args[1]));
}

const bin = process.env.PATHSTO_BIN;
const comando = bin ? resolve(raiz, bin) : "go";
const prefijo = bin ? [] : ["run", "./cmd/pathsto"];
const resultado = spawnSync(comando, [...prefijo, orden, ...args], { cwd: raiz, stdio: "inherit" });
if (resultado.error) throw resultado.error;
process.exitCode = resultado.status ?? 1;
