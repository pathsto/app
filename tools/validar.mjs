#!/usr/bin/env node
// Valida el contenido contra los JSON Schema y chequea lo que un schema no puede:
// que los archivos referenciados existan, que las correlativas apunten a materias reales
// y no tengan ciclos, que cada recurso citado tenga ficha, y que los ids de paso no se repitan.
//
// Uso: node tools/validar.mjs [CONTENT_DIR]   (por defecto ./contenido o $CONTENT_DIR)
import Ajv2020 from "ajv/dist/2020.js";
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const schemasDir = join(raiz, "schemas");

export function validarContenido(contentDir) {
  const errores = [];
  const avisos = [];
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  const schemas = {};
  for (const n of ["clase", "materia", "carrera", "recursos", "autoevaluacion"]) {
    schemas[n] = ajv.compile(JSON.parse(readFileSync(join(schemasDir, `${n}.schema.json`), "utf8")));
  }

  const leer = (ruta) => {
    try {
      return JSON.parse(readFileSync(ruta, "utf8"));
    } catch (e) {
      errores.push(`${ruta}: no se puede leer como JSON (${e.message})`);
      return null;
    }
  };
  const chequear = (tipo, ruta, datos) => {
    if (!datos) return false;
    if (!schemas[tipo](datos)) {
      for (const e of schemas[tipo].errors) errores.push(`${ruta}${e.instancePath}: ${e.message}`);
      return false;
    }
    return true;
  };

  const dirs = readdirSync(contentDir).filter((d) => statSync(join(contentDir, d)).isDirectory());
  const carreras = dirs.filter((d) => existsSync(join(contentDir, d, "carrera.json")));
  const materiasValidadas = new Set();

  const validarMateria = (carpeta) => {
    if (materiasValidadas.has(carpeta)) return;
    materiasValidadas.add(carpeta);
    const base = join(contentDir, carpeta);
    const rutaMateria = join(base, "materia.json");
    if (!existsSync(rutaMateria)) return errores.push(`${carpeta}: falta materia.json`);
    const materia = leer(rutaMateria);
    if (!chequear("materia", rutaMateria, materia)) return;

    let recursos = { recursos: [] };
    const rutaRecursos = join(base, "recursos.json");
    if (existsSync(rutaRecursos)) {
      const r = leer(rutaRecursos);
      if (chequear("recursos", rutaRecursos, r)) recursos = r;
    }
    const idsRecursos = new Set();
    for (const r of recursos.recursos) {
      if (idsRecursos.has(r.id)) errores.push(`${rutaRecursos}: recurso repetido ${r.id}`);
      idsRecursos.add(r.id);
      if (r.revisado === null) avisos.push(`${rutaRecursos}: el recurso ${r.id} todavía no lo revisó una persona`);
    }

    const numeros = new Set();
    for (const c of materia.clases) {
      if (numeros.has(c.numero)) errores.push(`${rutaMateria}: clase ${c.numero} repetida`);
      numeros.add(c.numero);
      if (!c.carpeta) continue;
      const dirClase = join(base, "clases", c.carpeta);
      const rutaClase = join(dirClase, "clase.json");
      if (!existsSync(rutaClase)) {
        errores.push(`${rutaMateria}: la clase ${c.numero} apunta a ${c.carpeta}, que no tiene clase.json`);
        continue;
      }
      const clase = leer(rutaClase);
      if (!chequear("clase", rutaClase, clase)) continue;
      const idEsperado = `${materia.id}/${String(c.numero).padStart(2, "0")}`;
      if (clase.id !== idEsperado) errores.push(`${rutaClase}: el id debería ser ${idEsperado} y es ${clase.id}`);

      const idsPaso = new Set();
      for (const p of clase.pasos) {
        if (idsPaso.has(p.id)) errores.push(`${rutaClase}: paso repetido ${p.id}`);
        idsPaso.add(p.id);
        for (const campo of ["archivo", "solucion", "plantilla"]) {
          if (p[campo] && !existsSync(join(dirClase, p[campo]))) errores.push(`${rutaClase}: el paso ${p.id} apunta a ${p[campo]}, que no existe`);
        }
        if (p.tipo === "recurso" && !idsRecursos.has(p.ref)) errores.push(`${rutaClase}: el paso ${p.id} cita el recurso ${p.ref}, que no está en recursos.json`);
        if (p.tipo === "autoevaluacion" && existsSync(join(dirClase, p.archivo))) {
          const ruta = join(dirClase, p.archivo);
          const ae = leer(ruta);
          if (chequear("autoevaluacion", ruta, ae)) {
            const ids = new Set();
            for (const q of ae.preguntas) {
              if (ids.has(q.id)) errores.push(`${ruta}: pregunta repetida ${q.id}`);
              ids.add(q.id);
              if (q.tipo === "opcion" && q.correcta >= q.opciones.length) errores.push(`${ruta}: la pregunta ${q.id} marca como correcta una opción que no existe`);
            }
          }
        }
      }
      if (clase.estado !== "publicada") avisos.push(`${rutaClase}: estado ${clase.estado ?? "borrador"}, falta revisión`);
    }
  };

  if (carreras.length === 0) errores.push(`${contentDir}: no hay ninguna carpeta con carrera.json`);
  for (const d of carreras) {
    const ruta = join(contentDir, d, "carrera.json");
    const carrera = leer(ruta);
    if (!chequear("carrera", ruta, carrera)) continue;
    const ids = new Map(carrera.materias.map((m) => [m.id, m]));
    if (ids.size !== carrera.materias.length) errores.push(`${ruta}: hay ids de materia repetidos`);
    for (const m of carrera.materias) {
      for (const r of m.requiere) if (!ids.has(r)) errores.push(`${ruta}: ${m.id} requiere ${r}, que no está en la carrera`);
      if (m.junto_con && !ids.has(m.junto_con)) errores.push(`${ruta}: ${m.id} se cursa junto con ${m.junto_con}, que no está en la carrera`);
      if (m.carpeta) {
        if (!existsSync(join(contentDir, m.carpeta))) errores.push(`${ruta}: ${m.id} apunta a la carpeta ${m.carpeta}, que no existe`);
        else validarMateria(m.carpeta);
      }
    }
    // Ciclos en las correlativas
    const estado = new Map();
    const visitar = (id, camino) => {
      if (estado.get(id) === "listo") return;
      if (estado.get(id) === "visitando") return errores.push(`${ruta}: ciclo de correlativas ${[...camino, id].join(" → ")}`);
      estado.set(id, "visitando");
      for (const r of ids.get(id)?.requiere ?? []) visitar(r, [...camino, id]);
      estado.set(id, "listo");
    };
    for (const id of ids.keys()) visitar(id, []);
  }
  return { errores, avisos };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = resolve(process.argv[2] ?? process.env.CONTENT_DIR ?? join(raiz, "contenido"));
  const { errores, avisos } = validarContenido(dir);
  for (const a of avisos) console.warn(`aviso: ${a}`);
  for (const e of errores) console.error(`error: ${e}`);
  if (errores.length) {
    console.error(`\n${errores.length} error(es). El contenido no cumple el esquema.`);
    process.exit(1);
  }
  console.log(`Contenido válido (${dir}).`);
}
