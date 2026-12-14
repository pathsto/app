#!/usr/bin/env node
// Uso: node tools/validar.mjs <carpeta del repo de carrera>
// Sale con código 1 si hay errores. Lo corren orca antes de abrir un PR y el build del sitio.
import { leerCarrera } from './contenido.mjs';

const dir = process.argv[2] || process.env.CONTENT_DIR;
if (!dir) {
  console.error('Uso: node tools/validar.mjs <carpeta del repo de carrera>');
  process.exit(2);
}
const { carrera, materias, errores, avisos } = leerCarrera(dir);
for (const a of avisos) console.warn(`aviso: ${a}`);
if (errores.length) {
  for (const e of errores) console.error(`error: ${e}`);
  console.error(`\n${errores.length} error(es). La carrera no se publica hasta corregirlos.`);
  process.exit(1);
}
const nClases = materias.reduce((n, m) => n + m.clases.length, 0);
console.log(`OK: ${carrera.titulo}, ${materias.length} materia(s) con contenido, ${nClases} clase(s).`);
