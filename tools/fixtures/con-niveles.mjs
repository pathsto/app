// Una copia del camino y de la base de ejemplo con clases para profundizar, y un segundo camino que comparte la base, para
// probar «Mostrar las clases para profundizar» (docs/formato.md). Los tramos declaran sus niveles, y hay que prenderlos con
// NIVELES_DE_PRUEBA (tools/carrera.mjs). El ejemplo no las trae para que siga probando un camino sin niveles.
//   · contar: 01, 02 (planificada) y 04 se ven; 03 es para profundizar. Declara 10 horas.
//   · leer (común, con evaluación): 01 es la única, y es para profundizar: sin ella queda vacío.
// Y un tercer camino, «niveles», para qué aprueba y qué habilita: cada tramo tiene otro que lo pide (sigue-…).
//   · opcional: dos clases, las dos para profundizar, sin evaluación. examen: igual, con una evaluación de verdadero o falso.
//   · profundo y profundo-2: todo para profundizar, en cadena después de mixto. sigue-profundo pide el primero y sigue-cadena, el segundo.
//   · mixto-examen, parcial y sin-nivel, con evaluación, para la señal de lo que falta: el primero mezcla niveles, parcial empieza
//     con una para profundizar y tiene una clase sin publicar y sin-nivel no usa niveles.
//   · mixto: una esencial, una para profundizar y otra esencial. vacio: sin ninguna clase en su plan.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { clasesQueCuentan } from "../niveles.mjs";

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
    m.clases.push({ numero: 4, titulo: "Contar de nuevo (ficticia)", carpeta: "04-contar-de-nuevo" });
    m.niveles = "marcados";
    for (const c of m.clases) c.nivel = c.numero === 3 ? "profundizar" : "esencial";
  });
  editar(join(uno, "tramos/medir/tramo.json"), (m) => { m.niveles = "sin-cambios"; });
  editar(join(base, "materias/leer/materia.json"), (m) => { m.niveles = "marcados"; m.clases[0].nivel = "profundizar"; });
  cpSync(uno, otro, { recursive: true });
  editar(join(otro, "camino.json"), (c) => { c.id = "otro"; c.titulo = "Otro camino (ficticio)"; c.repo = "ejemplo/otro-ficticio"; });
  const niveles = join(dir, "niveles");
  mkdirSync(join(niveles, "tramos"), { recursive: true });
  const crear = (id, clases, extra = {}, sinPublicar = 0) => {
    const tramo = join(niveles, "tramos", id);
    mkdirSync(tramo);
    for (const [i] of clases.entries()) {
      const carpeta = join(tramo, `clases/0${i + 1}-leer`);
      cpSync(join(tools, "ejemplo-base/materias/leer/clases/01-leer-un-aviso"), carpeta, { recursive: true });
      editar(join(carpeta, "clase.json"), (c) => { c.id = `${id}/0${i + 1}`; c.titulo = `Clase ${i + 1} de ${id} (ficticia)`; });
    }
    cpSync(join(tools, "ejemplo-base/materias/leer/recursos.json"), join(tramo, "recursos.json"));
    const plan = clases.map((nivel, i) => ({ numero: i + 1, titulo: `Clase ${i + 1} de ${id} (ficticia)`, carpeta: `0${i + 1}-leer`, ...(nivel ? { nivel } : {}) }));
    for (let i = 0; i < sinPublicar; i++) plan.push({ numero: plan.length + 1, titulo: `Clase ${plan.length + 1} de ${id} (ficticia)`, nivel: "esencial" });
    writeFileSync(join(tramo, "tramo.json"), JSON.stringify({ id, titulo: `Tramo ${id} (ficticio)`, version: "0.1.0", objetivo: "Probar los niveles.", niveles: clases.some(Boolean) ? "marcados" : "sin-cambios", clases: plan, ...extra }, null, 2));
  };
  crear("opcional", ["profundizar", "profundizar"]);
  crear("mixto", ["esencial", "profundizar", "esencial"]);
  crear("vacio", []);
  const { verdadero_falso } = JSON.parse(readFileSync(join(tools, "ejemplo-base/materias/leer/materia.json"), "utf8")).evaluacion;
  const conExamen = (id, clases, sinPublicar) => {
    crear(id, clases, { evaluacion: { carpeta: "evaluacion", verdadero_falso } }, sinPublicar);
    mkdirSync(join(niveles, "tramos", id, "evaluacion"));
    const banco = join(niveles, "tramos", id, "evaluacion/verdadero-falso.json");
    cpSync(join(tools, "ejemplo-base/materias/leer/evaluacion/verdadero-falso.json"), banco);
    // Cada criterio pregunta por todas las clases publicadas que cuentan, y suma una de cada clase para profundizar, que no entra.
    const todas = clases.map((nivel, i) => ({ nivel, numero: i + 1 })), cuentan = clasesQueCuentan(todas), optativas = todas.filter((c) => !cuentan.has(c.numero));
    const suyas = [...cuentan];
    editar(join(niveles, "tramos", id, "tramo.json"), (m) => { m.evaluacion.verdadero_falso.criterios[0].clases = todas.map((c) => c.numero); });
    editar(banco, (b) => {
      b.preguntas.forEach((q, i) => { q.clase = suyas[i % suyas.length]; });
      optativas.forEach(({ numero }, i) => b.preguntas.push({ ...b.preguntas[0], id: `vf-dice-9${i}`, enunciado: `Una pregunta de la clase ${numero}, que es para profundizar.`, clase: numero }));
    });
  };
  conExamen("examen", ["profundizar"]);
  conExamen("mixto-examen", ["esencial", "profundizar", "esencial"]);
  conExamen("parcial", ["profundizar", "esencial"], 1);
  conExamen("sin-nivel", [null, null]);
  const pedidos = ["opcional", "examen", "mixto"];
  for (const id of pedidos) crear(`sigue-${id}`, [null]);
  crear("profundo", ["profundizar"]);
  crear("profundo-2", ["profundizar"]);
  crear("sigue-profundo", [null]);
  crear("sigue-cadena", [null]);
  cpSync(join(uno, "camino.json"), join(niveles, "camino.json"));
  editar(join(niveles, "camino.json"), (c) => {
    Object.assign(c, { id: "niveles", titulo: "Camino con niveles (ficticio)", repo: "ejemplo/niveles-ficticio" });
    const tramo = (id, paso, requiere) => ({ id, titulo: `Tramo ${id} (ficticio)`, paso, requiere });
    c.tramos = [...pedidos.map((id) => tramo(id, 1, [])), tramo("vacio", 1, []), ...pedidos.map((id) => tramo(`sigue-${id}`, 2, [id])), tramo("profundo", 2, ["mixto"]), tramo("profundo-2", 3, ["profundo"]), tramo("sigue-profundo", 4, ["profundo"]), tramo("sigue-cadena", 4, ["profundo-2"]), ...["mixto-examen", "parcial", "sin-nivel"].map((id) => tramo(id, 5, []))];
  });
  return { uno, otro, niveles, base };
}
