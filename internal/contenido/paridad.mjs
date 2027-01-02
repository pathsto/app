// Oráculo de pruebas: se ejecuta desde la raíz, sin arrancar Astro.
import { join } from "node:path";
import { catalogoAvance, catalogoEvaluaciones, planesPublicados } from "../../site/src/lib/contenido.ts";
import { huellaDe, unidadesDeTraduccion } from "../../tools/idiomas.mjs";

const huellas = {};
for (const dir of process.argv.slice(2)) {
  for (const unidad of unidadesDeTraduccion(dir)) {
    for (const archivo of unidad.archivos) {
      const ruta = join(unidad.dir, archivo);
      huellas[ruta] = huellaDe(ruta);
    }
  }
}
console.log(JSON.stringify({
  planes: planesPublicados(), avance: catalogoAvance(), evaluaciones: catalogoEvaluaciones(), huellas,
}));
