// Una copia del camino y de la base de ejemplo con clases para profundizar, y un segundo camino que comparte la base, para
// probar «Mostrar para profundizar» (docs/formato.md). El ejemplo no las trae para que siga probando un camino sin niveles.
//   · contar: 01, 02 (planificada) y 04 se ven; 03 es para profundizar. Declara 10 horas.
//   · leer (común): 01 es la única, y es para profundizar: sin ella queda vacío.
import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const tools = join(import.meta.dirname, "..");
const editar = (ruta, fn) => {
  const x = JSON.parse(readFileSync(ruta, "utf8"));
  fn(x);
  writeFileSync(ruta, JSON.stringify(x, null, 2));
};

/** Arma la copia en dir y devuelve sus carpetas. */
export function conNiveles(dir) {
  const [uno, otro, base] = ["uno", "otro", "base"].map((x) => join(dir, x));
  cpSync(join(tools, "ejemplo"), uno, { recursive: true });
  cpSync(join(tools, "ejemplo-base"), base, { recursive: true });
  const contar = join(uno, "tramos/contar");
  cpSync(join(contar, "clases/01-contar-renglones"), join(contar, "clases/04-contar-de-nuevo"), { recursive: true });
  editar(join(contar, "clases/04-contar-de-nuevo/clase.json"), (c) => { c.id = "contar/04"; c.titulo = "Contar de nuevo (ficticia)"; });
  editar(join(contar, "tramo.json"), (m) => {
    m.horas = 10;
    m.clases[0].nivel = "esencial";
    m.clases[2].nivel = "profundizar";
    m.clases.push({ numero: 4, titulo: "Contar de nuevo (ficticia)", carpeta: "04-contar-de-nuevo" });
  });
  editar(join(base, "materias/leer/materia.json"), (m) => { m.clases[0].nivel = "profundizar"; });
  cpSync(uno, otro, { recursive: true });
  editar(join(otro, "camino.json"), (c) => { c.id = "otro"; c.titulo = "Otro camino (ficticio)"; c.repo = "ejemplo/otro-ficticio"; });
  return { uno, otro, base };
}
