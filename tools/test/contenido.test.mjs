// Prueba el validador contra el repo de la carrera (clon hermano: ../gufa_ciberseguridad o CONTENT_DIR).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { leerCarrera } from '../contenido.mjs';

const origen = resolve(process.env.CONTENT_DIR || '../../gufa_ciberseguridad');
const hay = existsSync(join(origen, 'carrera.json'));
const clase = 'materias/intro-seguridad/clases/01-que-se-protege/clase.json';

function copia() {
  const d = mkdtempSync(join(tmpdir(), 'gufa-'));
  cpSync(origen, d, { recursive: true, filter: (s) => !s.includes('/.git') });
  return d;
}
function tocarClase(dir, cambiar) {
  const ruta = join(dir, clase);
  const c = JSON.parse(readFileSync(ruta, 'utf8'));
  cambiar(c);
  writeFileSync(ruta, JSON.stringify(c));
}

test('la carrera de ejemplo valida sin errores', { skip: !hay && 'falta el repo de contenido' }, () => {
  const r = leerCarrera(origen);
  assert.deepEqual(r.errores, []);
  assert.ok(r.materias.some((m) => m.clases.length > 0));
});

const casos = [
  ['sin pregunta previa', (c) => { c.pasos = c.pasos.filter((p) => p.tipo !== 'pregunta_previa'); }],
  ['entrega que no es el último paso', (c) => { c.pasos.push(c.pasos.find((p) => p.tipo === 'lectura')); }],
  ['práctica antes de la lectura', (c) => { const i = c.pasos.findIndex((p) => p.tipo === 'lectura'); const [l] = c.pasos.splice(i, 1); c.pasos.splice(c.pasos.length - 1, 0, l); }],
  ['archivo que no existe', (c) => { c.pasos.find((p) => p.tipo === 'lectura').archivo = 'no-existe.md'; }],
  ['pregunta previa que permite IA', (c) => { c.pasos[0].sin_ia = false; }],
];
for (const [nombre, cambiar] of casos) {
  test(`rechaza una clase con ${nombre}`, { skip: !hay && 'falta el repo de contenido' }, () => {
    const d = copia();
    try {
      tocarClase(d, cambiar);
      assert.ok(leerCarrera(d).errores.length > 0);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  });
}
