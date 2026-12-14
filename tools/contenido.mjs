// Lee un repo de carrera (por ejemplo gufa_ciberseguridad) y lo valida contra los esquemas.
// Lo usan el validador de la línea de comandos y el build del sitio, así una clase mal armada
// no llega a publicarse.
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

// Los esquemas se importan (y no se leen de disco) para que el build del sitio los empaquete.
import esquemaClase from '../schemas/clase.schema.json' with { type: 'json' };
import esquemaMateria from '../schemas/materia.schema.json' with { type: 'json' };
import esquemaCarrera from '../schemas/carrera.schema.json' with { type: 'json' };
import esquemaRecursos from '../schemas/recursos.schema.json' with { type: 'json' };
import esquemaAutoevaluacion from '../schemas/autoevaluacion.schema.json' with { type: 'json' };

function cargarEsquemas() {
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  return {
    clase: ajv.compile(esquemaClase),
    materia: ajv.compile(esquemaMateria),
    carrera: ajv.compile(esquemaCarrera),
    recursos: ajv.compile(esquemaRecursos),
    autoevaluacion: ajv.compile(esquemaAutoevaluacion),
  };
}

const PASOS_OBLIGATORIOS = ['pregunta_previa', 'lectura', 'practica', 'error_plantado', 'autoevaluacion', 'entrega'];

function leerJson(ruta, errores, raiz) {
  try {
    return JSON.parse(readFileSync(ruta, 'utf8'));
  } catch (e) {
    errores.push(`${relative(raiz, ruta)}: no es un JSON válido (${e.message})`);
    return null;
  }
}

function errAjv(validador, archivo) {
  return (validador.errors || []).map((e) => `${archivo}: ${e.instancePath || '/'} ${e.message}`);
}

/**
 * Lee y valida todo el contenido de una carrera.
 * Devuelve { carrera, materias: [{ ..., dir, recursos, clases: [{ ..., dir, carpeta, autoevaluacion }] }], errores, avisos }
 */
export function leerCarrera(dirContenido) {
  const raiz = resolve(dirContenido);
  const v = cargarEsquemas();
  const errores = [];
  const avisos = [];
  const rutaCarrera = join(raiz, 'carrera.json');
  if (!existsSync(rutaCarrera)) {
    return { carrera: null, materias: [], errores: [`No encuentro carrera.json en ${raiz}`], avisos };
  }
  const carrera = leerJson(rutaCarrera, errores, raiz);
  if (!carrera) return { carrera, materias: [], errores, avisos };
  if (!v.carrera(carrera)) errores.push(...errAjv(v.carrera, 'carrera.json'));
  if (!existsSync(join(raiz, 'LICENSE'))) errores.push('Falta el archivo LICENSE en la raíz del repo');

  const materias = [];
  for (const m of carrera.materias || []) {
    if (!m.ruta) continue; // materia del plan sin contenido todavía
    const dirMateria = join(raiz, m.ruta);
    const rutaMateria = join(dirMateria, 'materia.json');
    if (!existsSync(rutaMateria)) {
      errores.push(`${m.ruta}: falta materia.json`);
      continue;
    }
    const materia = leerJson(rutaMateria, errores, raiz);
    if (!materia) continue;
    if (!v.materia(materia)) errores.push(...errAjv(v.materia, `${m.ruta}/materia.json`));
    if (materia.id !== m.id) errores.push(`${m.ruta}/materia.json: el id "${materia.id}" no coincide con "${m.id}" de carrera.json`);

    let recursos = [];
    const rutaRecursos = join(dirMateria, 'recursos.json');
    if (existsSync(rutaRecursos)) {
      const r = leerJson(rutaRecursos, errores, raiz);
      if (r) {
        if (!v.recursos(r)) errores.push(...errAjv(v.recursos, `${m.ruta}/recursos.json`));
        recursos = r.recursos || [];
        const ids = new Set();
        for (const rec of recursos) {
          if (ids.has(rec.id)) errores.push(`${m.ruta}/recursos.json: id repetido "${rec.id}"`);
          ids.add(rec.id);
          if (rec.uso === 'adaptar' && !/^cc-by(-sa)?-4\.0$|^dominio-publico$/.test(rec.licencia)) {
            errores.push(`${m.ruta}/recursos.json: "${rec.id}" se marca para adaptar pero su licencia (${rec.licencia}) no lo permite`);
          }
          if (rec.uso === 'embeber' && rec.tipo === 'video' && !/youtube\.com|youtu\.be/.test(rec.url)) {
            avisos.push(`${m.ruta}/recursos.json: "${rec.id}" se embebe pero no es de YouTube; se va a mostrar como link`);
          }
        }
      }
    }
    const idsRecursos = new Set(recursos.map((r) => r.id));

    const clases = [];
    for (const [i, c] of (materia.clases || []).entries()) {
      if (c.pendiente) continue;
      const dirClase = join(dirMateria, 'clases', c.carpeta);
      const archivoClase = `${m.ruta}/clases/${c.carpeta}/clase.json`;
      const rutaClase = join(dirClase, 'clase.json');
      if (!existsSync(rutaClase)) {
        errores.push(`${archivoClase}: no existe (marcala con "pendiente": true en materia.json si todavía no está)`);
        continue;
      }
      const clase = leerJson(rutaClase, errores, raiz);
      if (!clase) continue;
      if (!v.clase(clase)) {
        errores.push(...errAjv(v.clase, archivoClase));
        continue;
      }
      const numero = c.carpeta.slice(0, 2);
      if (clase.id !== `${materia.id}/${numero}`) errores.push(`${archivoClase}: el id debería ser "${materia.id}/${numero}"`);
      if (Number(numero) !== i + 1) avisos.push(`${archivoClase}: la carpeta empieza con ${numero} pero está en la posición ${i + 1} de materia.json`);

      // Reglas de forma (ver COMO-ARMAR-UNA-CLASE.md en el repo de contenido)
      const tipos = clase.pasos.map((p) => p.tipo);
      for (const t of PASOS_OBLIGATORIOS) {
        if (!tipos.includes(t)) errores.push(`${archivoClase}: falta un paso de tipo "${t}"`);
      }
      if (tipos[0] !== 'pregunta_previa') errores.push(`${archivoClase}: el primer paso tiene que ser una pregunta_previa (pensar antes de leer)`);
      if (tipos[tipos.length - 1] !== 'entrega') errores.push(`${archivoClase}: el último paso tiene que ser la entrega`);
      if (tipos.indexOf('practica') > -1 && tipos.indexOf('lectura') > tipos.indexOf('practica')) {
        errores.push(`${archivoClase}: la lectura va antes de la práctica`);
      }

      let autoevaluacion = null;
      for (const [j, p] of clase.pasos.entries()) {
        for (const campo of ['archivo', 'solucion', 'plantilla']) {
          if (p[campo] && !existsSync(join(dirClase, p[campo]))) {
            errores.push(`${archivoClase}: paso ${j + 1} apunta a ${p[campo]}, que no existe`);
          }
        }
        if (p.lab) {
          const dirLab = join(dirMateria, p.lab);
          if (!existsSync(dirLab) || !statSync(dirLab).isDirectory()) errores.push(`${archivoClase}: paso ${j + 1} apunta al lab ${p.lab}, que no existe`);
          else if (!existsSync(join(dirLab, 'README.md'))) errores.push(`${m.ruta}/${p.lab}: falta README.md con cómo levantarlo`);
        }
        if (p.verifica && !existsSync(join(dirMateria, p.verifica))) errores.push(`${archivoClase}: paso ${j + 1} apunta al verificador ${p.verifica}, que no existe`);
        if (p.tipo === 'recurso' && !idsRecursos.has(p.ref)) errores.push(`${archivoClase}: paso ${j + 1} usa el recurso "${p.ref}", que no está en recursos.json`);
        if (p.tipo === 'autoevaluacion' && existsSync(join(dirClase, p.archivo))) {
          const a = leerJson(join(dirClase, p.archivo), errores, raiz);
          if (a && !v.autoevaluacion(a)) errores.push(...errAjv(v.autoevaluacion, `${m.ruta}/clases/${c.carpeta}/${p.archivo}`));
          else if (a) {
            for (const q of a.preguntas) {
              if (q.tipo === 'opcion' && q.correcta >= q.opciones.length) errores.push(`${m.ruta}/clases/${c.carpeta}/${p.archivo}: la pregunta "${q.id}" marca como correcta una opción que no existe`);
            }
            autoevaluacion = a;
          }
        }
      }
      clases.push({ ...clase, carpeta: c.carpeta, dir: dirClase, autoevaluacion });
    }
    materias.push({ ...materia, plan: materia.clases, ruta: m.ruta, paso: m.paso, dir: dirMateria, recursos, clases });
  }
  return { carrera, materias, errores, avisos };
}
