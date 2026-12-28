// Un camino ficticio con el tramo ciberseguridad/seguridad-agentes: 15 clases y una prueba con la firma de la que se publicó
// diciendo que cubría todo (evaluaciones-historicas.json). La prueba es la misma en las dos versiones: 28 afirmaciones, 7
// criterios, 23 para aprobar. Así se ve que lo que distingue a la ampliada son sus clases y no su forma.
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { raiz } from "../carrera.mjs";
import { versionar } from "../versionar-evaluacion.mjs";

export const AMBITO = "ciberseguridad", TRAMO = "seguridad-agentes";
export const HASTA_7 = [1, 2, 3, 4, 5, 6, 7], LAS_15 = Array.from({ length: 15 }, (_, i) => i + 1);

/** Suma a la evaluación de HASTA_7 los ids de las casillas y su versión, la pasa a esas clases y le suma otra (docs/evaluacion.md, «Versiones»). nueva: suma también una casilla. */
export function ampliarConVersiones(dir, clases = LAS_15, nueva = false) {
  const tramo = join(dir, "tramos/seguridad-agentes"), ruta = join(tramo, "tramo.json");
  for (const lista of ["lista.md", "lista.en.md"].map((x) => join(tramo, "evaluacion", x))) {
    let n = 0;
    writeFileSync(lista, readFileSync(lista, "utf8").replace(/^- \[ \] .*$/gm, (x) => `${x} <!-- c0${++n} -->`));
  }
  versionar(tramo);
  const m = JSON.parse(readFileSync(ruta, "utf8"));
  if (nueva) for (const lista of ["lista.md", "lista.en.md"].map((x) => join(tramo, "evaluacion", x))) writeFileSync(lista, readFileSync(lista, "utf8").replace(/^- \[ \] .*<!-- c05 -->$/m, (x) => `${x}\n- [ ] Una casilla más (ficticia). <!-- c06 -->`));
  m.evaluacion.clases = clases;
  m.evaluacion.verdadero_falso.criterios.at(-1).clases = clases.slice(6);
  writeFileSync(ruta, JSON.stringify(m));
  return versionar(tramo);
}

/** Arma en dir el camino, con la evaluación para esas clases. Con otro id es un tramo cualquiera: no le toca evaluaciones-historicas.json. */
export function caminoConAgentes(dir, clases, id = AMBITO) {
  const editar = (ruta, cambiar) => { const x = JSON.parse(readFileSync(join(dir, ruta), "utf8")); writeFileSync(join(dir, ruta), JSON.stringify(cambiar(x) ?? x)); };
  cpSync(join(raiz, "tools/ejemplo"), dir, { recursive: true });
  const tramo = "tramos/seguridad-agentes";
  cpSync(join(raiz, "tools/ejemplo-base/materias/leer"), join(dir, tramo), { recursive: true });
  rmSync(join(dir, tramo, "desafios"), { recursive: true });
  rmSync(join(dir, "camino.en.json"));
  editar("camino.json", (c) => {
    c.id = id;
    c.tramos = [{ id: "seguridad-agentes", titulo: "Seguridad de agentes (ficticia)", paso: 1, requiere: [] }, { ...c.tramos.find((t) => t.id === "contar"), paso: 2, requiere: ["seguridad-agentes"] }];
  });
  for (const id of ["medir"]) rmSync(join(dir, "tramos", id), { recursive: true });
  const una = join(dir, tramo, "clases/01-leer-un-aviso"), carpeta = (n) => `${String(n).padStart(2, "0")}-leer-un-aviso`;
  for (const n of LAS_15) {
    if (n > 1) cpSync(una, join(dir, tramo, "clases", carpeta(n)), { recursive: true });
    editar(`${tramo}/clases/${carpeta(n)}/clase.json`, (c) => { c.id = `seguridad-agentes/${String(n).padStart(2, "0")}`; });
  }
  const criterios = HASTA_7.map((n) => ({ prefijo: `vf-c${n}`, nombre: `Criterio ${n}`, clases: n === 7 ? clases.slice(6) : [n] }));
  cpSync(join(dir, tramo, "materia.json"), join(dir, tramo, "tramo.json"));
  rmSync(join(dir, tramo, "materia.json"));
  editar(`${tramo}/tramo.json`, (m) => {
    Object.assign(m, { id: "seguridad-agentes", titulo: "Seguridad de agentes (ficticia)", clases: LAS_15.map((n) => ({ ...m.clases[0], numero: n, titulo: `Clase ${n}`, carpeta: carpeta(n) })) });
    delete m.desafios;
    Object.assign(m.evaluacion, { clases, verdadero_falso: { archivo: "verdadero-falso.json", por_criterio: 4, aprueba: 23, minimo_por_criterio: 2, criterios } });
  });
  rmSync(join(dir, tramo, "evaluacion/verdadero-falso.en.json"));
  editar(`${tramo}/evaluacion/verdadero-falso.json`, (b) => ({ ...b, preguntas: criterios.flatMap((c) => [1, 2, 3, 4].map((n) => ({ ...b.preguntas[0], id: `${c.prefijo}-0${n}`, clase: c.clases[(n - 1) % c.clases.length] }))) }));
}
