// Todo se prueba contra tools/ejemplo, una carrera ficticia: no hace falta tener clonado el repo de la carrera.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync, mkdirSync, renameSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { validarContenido } from "./validar.mjs";
import { caminoConAgentes, HASTA_7, LAS_15 } from "./fixtures/seguridad-agentes.mjs";
import { alcanceSinDecir } from "./verdadero-falso.mjs";
import { carreras, configuradas, bases, basesConfiguradas, leerBases, faltaBase, raiz } from "./carrera.mjs";

const tools = dirname(fileURLToPath(import.meta.url));
const contenido = join(tools, "ejemplo");
// La carrera de ejemplo usa materias comunes de la base de ejemplo: el validador las busca en BASES.
process.env.BASES = join(tools, "ejemplo-base");
const clase1 = "tramos/contar/clases/01-contar-renglones";

function copia() {
  const dir = mkdtempSync(join(tmpdir(), "gufa-"));
  cpSync(contenido, dir, { recursive: true });
  return dir;
}
function editar(dir, ruta, fn) {
  const p = join(dir, ruta);
  writeFileSync(p, JSON.stringify(fn(JSON.parse(readFileSync(p, "utf8")))));
}

// El mismo caso debe pasar o fallar en ambos validadores. No comparar el texto de Ajv con el de Go.
function validarConGo(camino, base, estado) {
  if (!process.env.PATHSTO_BIN) return;
  const resultado = spawnSync(process.env.PATHSTO_BIN, ["validar"], {
    cwd: raiz, env: { ...process.env, CAMINOS: camino, BASES: base, CAPSULAS: "", ATAJOS: "" }, encoding: "utf8",
  });
  assert.equal(resultado.status, estado, resultado.stderr || resultado.stdout);
}

test("la carrera de ejemplo es válida", () => {
  validarConGo(contenido, process.env.BASES, 0);
  assert.deepEqual(validarContenido(contenido).errores, []);
});

test("avisa si una clase requiere otra que no existe, también en la base", () => {
  const avisos = (dir, ...mas) => { const r = validarContenido(dir, undefined, ...mas); assert.deepEqual(r.errores, []); return r.avisos.filter((a) => / requiere /.test(a)); };
  const dir = copia(), ruta = `${clase1}/clase.json`, con = (requiere, mas = {}) => editar(dir, ruta, (c) => ({ ...c, requiere, ...mas }));
  assert.deepEqual(avisos(dir), []);
  // Una del mismo tramo, de otro tramo y de uno común: solo avisa por las que no están. Una planificada existe.
  con(["contar/02", "leer/01"]);
  assert.deepEqual(avisos(dir), []);
  con(["contar/77", "contar/77", "leer/88", "nada/01"]);
  const dice = [`${join(dir, ruta)}: contar/01 requiere contar/77, y esa clase no existe`, `${join(dir, ruta)}: contar/01 requiere leer/88, y esa clase no existe`, `${join(dir, ruta)}: contar/01 requiere nada/01, y el tramo nada no está en el camino`];
  assert.deepEqual(avisos(dir), dice);
  // Sin la base a mano no se sabe qué clases tiene, y de eso ya avisa otro control.
  assert.deepEqual(validarContenido(dir, undefined, []).avisos.filter((a) => / requiere /.test(a)), [dice[0], dice[2]]);
  // Con los niveles apagados, la alternativa que apunta a otro repo también se dice.
  con([], { requiere_con_niveles: ["leer/88"] });
  assert.deepEqual(avisos(dir), [`${join(dir, ruta)}: contar/01 requiere leer/88 (requiere_con_niveles), y esa clase no existe`]);
  // Una de otro tramo de este repo ya es un error: no va además el aviso. Con los niveles prendidos, tampoco la de otro repo.
  const todo = (dir, ...mas) => { const r = validarContenido(dir, undefined, ...mas); return [r.errores.filter((e) => /requiere_con_niveles/.test(e)).length > 0, r.avisos.filter((a) => / requiere /.test(a))]; };
  con([], { requiere_con_niveles: ["contar/77"] });
  assert.deepEqual(todo(dir), [true, []]);
  con([], { requiere_con_niveles: ["leer/88"] });
  assert.deepEqual(todo(dir, undefined, undefined, { niveles: true }), [true, []]);
  const base = mkdtempSync(join(tmpdir(), "gufa-"));
  cpSync(join(tools, "ejemplo-base"), base, { recursive: true });
  // Un tramo común que está solo en el plan de la base no tiene clases. De uno que no se puede leer no se sabe.
  const conBase = () => validarContenido(dir, undefined, leerBases([{ dir: base, repo: "ejemplo/base-ficticia" }])).avisos.filter((a) => / requiere /.test(a));
  con(["resumir/01", "leer/88"], { requiere_con_niveles: undefined });
  assert.deepEqual(conBase().map((a) => a.split(" requiere ")[1]), ["resumir/01, y esa clase no existe", "leer/88, y esa clase no existe"]);
  const suTramo = join(base, "materias/leer/materia.json"), entero = readFileSync(suTramo, "utf8");
  writeFileSync(suTramo, "{");
  assert.deepEqual(conBase().map((a) => a.split(" requiere ")[1]), ["resumir/01, y esa clase no existe"]);
  writeFileSync(suTramo, entero);
  // Una base sin tramos en su plan: el error es ese, y no que se caiga.
  const suPlan = join(base, "base.json"), plan = readFileSync(suPlan, "utf8");
  editar(base, "base.json", ({ materias: _, ...b }) => b);
  assert.deepEqual(conBase(), []);
  writeFileSync(suPlan, plan);
  // De un tramo propio que no se puede leer tampoco se sabe qué clases tiene.
  con(["medir/77"]);
  assert.equal(conBase().length, 1);
  editar(dir, "tramos/medir/tramo.json", ({ titulo: _, ...t }) => t);
  assert.deepEqual(conBase(), []);
  rmSync(dir, { recursive: true });
  const deBase = JSON.parse(readFileSync(join(base, "materias/leer/materia.json"), "utf8")).clases.find((c) => c.carpeta);
  editar(base, `materias/leer/clases/${deBase.carpeta}/clase.json`, (c) => ({ ...c, requiere: ["leer/99", "contar/01"] }));
  assert.deepEqual(avisos(base).map((a) => a.split(" requiere ")[1]), ["leer/99, y esa clase no existe", "contar/01, y el tramo contar no está en la base"]);
  rmSync(base, { recursive: true });
});

test("avisa lo que es de otra clase de repo y se ignora: lecciones.json, tramos/ y materias/", () => {
  const de = (ruta) => { const dir = mkdtempSync(join(tmpdir(), "gufa-")); cpSync(join(tools, ruta), dir, { recursive: true }); return dir; };
  const ignora = (dir) => validarContenido(dir).avisos.filter((a) => /se ignora/.test(a));
  for (const [ruta, n] of [["ejemplo", "camino.json"], ["ejemplo-base", "base.json"]]) {
    const dir = de(ruta);
    assert.deepEqual(ignora(dir), []);
    writeFileSync(join(dir, "lecciones.json"), "{}");
    assert.deepEqual(ignora(dir), [`${dir}: tiene lecciones.json, que es de los cursos en cápsulas; con ${n} se ignora`]);
    rmSync(dir, { recursive: true });
  }
  // En un camino en el formato de antes también; en un curso en cápsulas es lo suyo.
  const viejo = de("ejemplo");
  renameSync(join(viejo, "camino.json"), join(viejo, "carrera.json"));
  writeFileSync(join(viejo, "lecciones.json"), "{}");
  assert.deepEqual(ignora(viejo), [`${viejo}: tiene lecciones.json, que es de los cursos en cápsulas; con carrera.json se ignora`]);
  rmSync(viejo, { recursive: true });
  assert.deepEqual(ignora(join(tools, "fixtures/atajo")), []);
  for (const [ruta, n] of [["ejemplo-capsulas", "capsulas.json"], ["fixtures/atajo-lecciones/atajos/entregas-a-tiempo", "atajo.json"]]) for (const carpeta of ["tramos", "materias"]) {
    const dir = de(ruta);
    assert.deepEqual(ignora(dir), []);
    mkdirSync(join(dir, carpeta));
    assert.deepEqual(ignora(dir), [`${dir}: tiene ${carpeta}/, que es de los caminos y las bases; con ${n} se ignora`]);
    rmSync(dir, { recursive: true });
  }
});

test("rechaza dos planes en la raíz: uno quedaría sin mirar", () => {
  const de = (ruta) => { const dir = mkdtempSync(join(tmpdir(), "gufa-")); cpSync(join(tools, ruta), dir, { recursive: true }); return dir; };
  const errores = (dir) => validarContenido(dir).errores;
  for (const ruta of ["ejemplo", "ejemplo-base", "ejemplo-capsulas", "fixtures/atajo"]) assert.deepEqual(errores(join(tools, ruta)), [], ruta);
  // Un atajo copiado en la raíz de una base, con algo inválido en un tramo: antes se miraba solo el atajo.
  const base = de("ejemplo-base");
  cpSync(join(tools, "fixtures/atajo"), base, { recursive: true });
  editar(base, "materias/leer/materia.json", (m) => ({ ...m, titulo: 5 }));
  assert.match(errores(base).join("\n"), /base\.json y capsulas\.json no pueden estar juntos; dejá uno solo/);
  // Con un camino se miraba solo el camino.
  for (const [n, desde] of [["capsulas.json", "ejemplo-capsulas"], ["base.json", "ejemplo-base"]]) {
    const camino = copia();
    cpSync(join(tools, desde, n), join(camino, n));
    assert.deepEqual(errores(camino), [`${camino}: camino.json y ${n} no pueden estar juntos; dejá uno solo`]);
    rmSync(camino, { recursive: true });
  }
  rmSync(base, { recursive: true });
  // Con un plan en la raíz, los atajos de una colección no se miran: con su índice y sin él.
  for (const [ruta, n] of [["ejemplo", "camino.json"], ["ejemplo-base", "base.json"], ["ejemplo-capsulas", "capsulas.json"], ["fixtures/atajo-lecciones/atajos/entregas-a-tiempo", "atajo.json"]]) {
    const dir = de(ruta);
    cpSync(join(tools, "fixtures/atajo-lecciones"), dir, { recursive: true });
    assert.deepEqual(errores(dir), [`${dir}: ${n} y atajos.json no pueden estar juntos; dejá uno solo`]);
    rmSync(join(dir, "atajos.json"));
    assert.deepEqual(errores(dir), [`${dir}: ${n} y atajos/ no pueden estar juntos; dejá uno solo`]);
    rmSync(dir, { recursive: true });
  }
  // Los tres planes salen en un solo error, y con un atajo.json no se repite el de validarAtajo.
  const tres = copia();
  for (const [n, desde] of [["base.json", "ejemplo-base"], ["capsulas.json", "ejemplo-capsulas"]]) cpSync(join(tools, desde, n), join(tres, n));
  assert.deepEqual(errores(tres), [`${tres}: camino.json, base.json y capsulas.json no pueden estar juntos; dejá uno solo`]);
  const atajo = de("fixtures/atajo-lecciones/atajos/entregas-a-tiempo");
  cpSync(join(tools, "ejemplo-base/base.json"), join(atajo, "base.json"));
  assert.equal(errores(atajo).filter((e) => e.includes("no pueden estar juntos")).length, 1);
  for (const dir of [tres, atajo]) rmSync(dir, { recursive: true });
});

test("rechaza un tipo de paso desconocido", () => {
  const dir = copia();
  editar(dir, `${clase1}/clase.json`, (c) => ({ ...c, pasos: [...c.pasos, { id: "x", tipo: "video_propio" }] }));
  assert.ok(validarContenido(dir).errores.length > 0);
  rmSync(dir, { recursive: true });
});

test("rechaza un archivo que no existe", () => {
  const dir = copia();
  editar(dir, `${clase1}/clase.json`, (c) => { c.pasos[1].archivo = "no-existe.md"; return c; });
  assert.match(validarContenido(dir).errores.join("\n"), /no-existe\.md/);
  rmSync(dir, { recursive: true });
});

test("rechaza un recurso sin ficha", () => {
  const dir = copia();
  editar(dir, `${clase1}/clase.json`, (c) => { c.pasos[2].ref = "fantasma"; return c; });
  assert.match(validarContenido(dir).errores.join("\n"), /fantasma/);
  rmSync(dir, { recursive: true });
});

test("rechaza un ciclo de correlativas", () => {
  const dir = copia();
  editar(dir, "camino.json", (c) => {
    c.tramos.find((m) => m.id === "contar").requiere = ["comparar"];
    return c;
  });
  assert.match(validarContenido(dir).errores.join("\n"), /ciclo/);
  rmSync(dir, { recursive: true });
});

test("rechaza una opción correcta fuera de rango", () => {
  const dir = copia();
  editar(dir, `${clase1}/autoevaluacion.json`, (a) => { a.preguntas[0].correcta = 9; return a; });
  assert.match(validarContenido(dir).errores.join("\n"), /no existe/);
  rmSync(dir, { recursive: true });
});

// Reglas de COMO-ARMAR-UNA-CLASE.md. Cada caso rompe una sola cosa en una copia del contenido
// y espera el error de esa regla, no cualquier error.
const materia1 = "tramos/contar";
const lab1 = `${materia1}/labs/01-contar-renglones`;
const paso = (c, tipo) => c.pasos.find((p) => p.tipo === tipo);
const mover = (c, tipo, destino) => {
  const [p] = c.pasos.splice(c.pasos.findIndex((x) => x.tipo === tipo), 1);
  c.pasos.splice(destino, 0, p);
};

const enClase = (cambiar) => (dir) => editar(dir, `${clase1}/clase.json`, (c) => (cambiar(c), c));
const enAutoevaluacion = (cambiar) => (dir) => editar(dir, `${clase1}/autoevaluacion.json`, (a) => (cambiar(a), a));
const enMateria = (cambiar) => (dir) => editar(dir, `${materia1}/tramo.json`, (m) => (cambiar(m), m));
const enCarrera = (cambiar) => (dir) => editar(dir, "camino.json", (c) => (cambiar(c), c));
const enRecursos = (cambiar) => (dir) => editar(dir, `${materia1}/recursos.json`, (r) => (cambiar(r), r));
const borrar = (ruta) => (dir) => rmSync(join(dir, ruta), { recursive: true });
const desafio1 = `${materia1}/desafios/01-contar-registros`;
const enDesafio = (cambiar) => (dir) => editar(dir, `${desafio1}/desafio.json`, (d) => (cambiar(d), d));
const crear = (ruta) => (dir) => mkdirSync(join(dir, ruta), { recursive: true });

const casos = [
  ...["pregunta_previa", "lectura", "practica", "error_plantado", "autoevaluacion", "entrega"].map((tipo) => [
    `una clase sin ${tipo}`,
    enClase((c) => { c.pasos = c.pasos.filter((p) => p.tipo !== tipo); }),
    new RegExp(`falta un paso de tipo ${tipo}$`),
  ]),
  ["la pregunta previa después de la lectura", enClase((c) => mover(c, "pregunta_previa", 1)), /el primer paso tiene que ser la pregunta_previa$/],
  ["algo después de la entrega", enClase((c) => mover(c, "entrega", c.pasos.length - 2)), /la entrega tiene que ser el último paso/],
  ["una entrega repetida", enClase((c) => c.pasos.push({ ...paso(c, "entrega"), id: "otra" })), /la entrega tiene que ser el último paso/],
  ["la práctica antes que la lectura", enClase((c) => mover(c, "lectura", c.pasos.length - 2)), /la lectura va antes de la practica$/],

  ["una pregunta previa sin sin_ia", enClase((c) => { delete paso(c, "pregunta_previa").sin_ia; }), /pasos\/0: .*'sin_ia'/],
  ["una pregunta previa con sin_ia: false", enClase((c) => { paso(c, "pregunta_previa").sin_ia = false; }), /pasos\/0\/sin_ia: .*\(true\)/],
  ["una autoevaluación sin sin_ia", enClase((c) => { delete paso(c, "autoevaluacion").sin_ia; }), /pasos\/5: .*'sin_ia'/],
  ["una autoevaluación con sin_ia: false", enClase((c) => { paso(c, "autoevaluacion").sin_ia = false; }), /pasos\/5\/sin_ia: .*\(true\)/],

  ["un paso sin id", enClase((c) => { delete c.pasos[1].id; }), /pasos\/1: .*'id'/],
  ["un id de paso repetido", enClase((c) => { c.pasos[1].id = c.pasos[0].id; }), /paso repetido previa$/],
  ["un estado desconocido", enClase((c) => { c.estado = "lista"; }), /estado: must be equal to one of/],
  ["una clase sin objetivos", enClase((c) => { c.objetivos = []; }), /objetivos: must NOT have fewer than 1/],
  ["más de cinco objetivos", enClase((c) => { c.objetivos = Array(6).fill("Identificar activos propios"); }), /objetivos: must NOT have more than 5/],
  ["una versión que no es x.y.z", enClase((c) => { c.version = "1.0"; }), /version: must match pattern/],
  ["un id de clase que no es el de la materia", enClase((c) => { c.id = "contar/02"; }), /el id debería ser contar\/01/],
  ["un archivo con mayúsculas", enClase((c) => { paso(c, "lectura").archivo = "Lectura.md"; }), /archivo: must match pattern/],

  ["una solución de práctica que no existe", enClase((c) => { paso(c, "practica").solucion = "nada.md"; }), /apunta a nada\.md, que no existe/],
  ["una solución de práctica sin entrega", enClase((c) => { delete paso(c, "practica").entrega; }), /tiene solucion pero no entrega: true/],
  ["un error plantado sin solución", enClase((c) => { delete paso(c, "error_plantado").solucion; }), /'solucion'/],

  ["un laboratorio que no existe", borrar(lab1), /apunta al laboratorio .*, que no existe/],
  ["un laboratorio sin README", borrar(`${lab1}/README.md`), /que no tiene README\.md/],
  ["un laboratorio sin probar.sh", borrar(`${lab1}/probar.sh`), /que no tiene probar\.sh/],
  ["un verificador que no existe", borrar(`${lab1}/check.sh`), /apunta al verificador .*check\.sh, que no existe/],
  ["un laboratorio sin verificador", enClase((c) => { delete paso(c, "practica").verifica; }), /tiene lab pero le falta verifica/],
  ["un verificador sin laboratorio", enClase((c) => { delete paso(c, "practica").lab; }), /tiene que estar dentro de la carpeta de su lab/],
  ["un lab fuera de labs/", enClase((c) => { paso(c, "practica").lab = "../labs/x"; }), /lab: must match pattern/],

  ["una autoevaluación con dos preguntas", enAutoevaluacion((a) => { a.preguntas.length = 2; }), /preguntas: must NOT have fewer than 3/],
  ["una pregunta sin explicación", enAutoevaluacion((a) => { delete a.preguntas[0].explicacion; }), /preguntas\/0: .*'explicacion'/],
  ["una pregunta abierta sin respuesta modelo", enAutoevaluacion((a) => { delete a.preguntas.find((q) => q.tipo === "abierta").respuesta_modelo; }), /'respuesta_modelo'/],
  ["una pregunta repetida", enAutoevaluacion((a) => { a.preguntas[1].id = a.preguntas[0].id; }), /pregunta repetida/],

  ["una carpeta con otro número", enMateria((m) => { m.clases[0].numero = 17; }), /no empieza con el número de la clase 17/],
  ["una carpeta de clase que nadie nombra", (dir) => mkdirSync(join(dir, materia1, "clases/02-suelta")), /existe clases\/02-suelta pero ninguna clase la nombra/],
  ["una carpeta sin clase.json", borrar(`${clase1}/clase.json`), /que no tiene clase\.json/],
  ["un id de materia distinto al de su carpeta", enMateria((m) => { m.id = "otra"; }), /su carpeta se llama contar/],

  ["una carpeta de tramo que no está en el plan", (dir) => mkdirSync(join(dir, "tramos/otra")), /existe tramos\/otra pero ningún tramo tiene ese id/],
  ["un tramo sin tramo.json", borrar("tramos/medir/tramo.json"), /tramos\/medir\/tramo\.json: no existe/],
  ["una correlativa que no está en el plan", enCarrera((c) => { c.tramos.find((m) => m.id === "contar").requiere = ["nada"]; }), /contar requiere nada, que no está en el camino/],

  // Materias comunes: la carrera las nombra con "desde" y su material está en la base (tools/ejemplo-base).
  ["un tramo común con carpeta en el camino", crear("tramos/leer"), /existe tramos\/leer, pero leer es un tramo común de ejemplo\/base-ficticia: su material va en ese repo$/],
  ["una materia común de una base que no está", enCarrera((c) => { c.tramos.find((m) => m.id === "leer").desde = "alguien/otra_base"; }), /leer es un tramo común de alguien\/otra_base, y esa base no está \(bases leídas: ejemplo\/base-ficticia\)/],
  ["una materia común que su base no tiene", enCarrera((c) => { c.tramos.push({ id: "escribir", titulo: "Escribir", paso: 3, requiere: [], desde: "ejemplo/base-ficticia" }); }), /escribir es un tramo común de ejemplo\/base-ficticia, pero su base\.json no lo tiene$/],
  ["una materia común sin la correlativa que tiene en la base", enCarrera((c) => { c.tramos.find((m) => m.id === "resumir").requiere = ["contar"]; }), /resumir requiere leer en ejemplo\/base-ficticia; en el camino también tiene que pedirlo/],
  ["una materia común cuya correlativa de la base no está en la carrera", enCarrera((c) => { c.tramos = c.tramos.filter((m) => m.id !== "leer"); c.tramos.find((m) => m.id === "resumir").requiere = []; }), /resumir requiere leer en ejemplo\/base-ficticia, y leer no está en el camino$/],
  ["una carrera con el id de una base", enCarrera((c) => { c.id = "comunes-ficticias"; }), /el id comunes-ficticias es el de la base ejemplo\/base-ficticia/],

  ["una obra de la bibliografía sin ficha", enClase((c) => { c.bibliografia[0].ref = "fantasma"; }), /la bibliografía cita el recurso fantasma, que no está en recursos\.json$/],
  ["una obra de la bibliografía con otro grupo", enClase((c) => { c.bibliografia[1].grupo = "extra"; }), /bibliografia\/1\/grupo: el grupo de una obra de la bibliografía tiene que ser "base" o "profundizar", y es "extra"$/],
  ["una obra de la bibliografía sin para_que", enClase((c) => { delete c.bibliografia[0].para_que; }), /bibliografia\/0: .*'para_que'/],
  ["una obra repetida en la bibliografía", enClase((c) => { c.bibliografia.push({ ...c.bibliografia[0] }); }), /la bibliografía cita dos veces el recurso articulo-ficticio$/],

  ...["desafio.json", "consigna.md", "rubrica.md", "entorno/Dockerfile", "entorno/generar.sh", "pruebas/verificar.sh", "solucion/resolver.sh"].map((f) => [
    `un desafío sin ${f}`,
    borrar(`${desafio1}/${f}`),
    new RegExp(`01-contar-registros: falta ${f.replace(".", "\\.")}$`),
  ]),
  ["un desafío que apunta a una carpeta que no existe", enMateria((m) => { m.desafios[1].carpeta = "02-fantasma"; }), /el desafío 2 apunta a 02-fantasma, que no existe en desafios\/$/],
  ["una carpeta de desafío que ningún desafío nombra", crear(`${materia1}/desafios/03-suelto`), /existe desafios\/03-suelto pero ningún desafío la nombra en carpeta$/],
  ["una carpeta de desafío con mayúsculas en materia.json", enMateria((m) => { m.desafios[0].carpeta = "01-Contar"; }), /desafios\/0\/carpeta: must match pattern/],
  ["una carpeta de desafío con otro número", enMateria((m) => { m.desafios[0].numero = 7; }), /la carpeta 01-contar-registros no empieza con el número del desafío 7$/],
  ["un desafío del plan sin título", enMateria((m) => { delete m.desafios[1].titulo; }), /desafios\/1: .*'titulo'/],
  ["un desafío del plan sin clases", enMateria((m) => { m.desafios[1].clases = []; }), /desafios\/1\/clases: must NOT have fewer than 1/],
  ["un desafío del plan con clases que no son números", enMateria((m) => { m.desafios[1].clases = ["contar/02"]; }), /desafios\/1\/clases\/0: must be integer/],
  ["la forma vieja de desafios, una lista de carpetas", enMateria((m) => { m.desafios = ["01-contar-registros"]; }), /desafios\/0: must be object/],
  ["un número de desafío repetido", enMateria((m) => { m.desafios[1].numero = 1; }), /desafío 1 repetido$/],
  ["un desafío que cubre una clase que no está en el plan", enMateria((m) => { m.desafios[1].clases.push(9); }), /el desafío 2 cubre la clase 9, que no está en el plan de la materia$/],
  ["una clase en dos desafíos", enMateria((m) => { m.desafios[1].clases.push(1); }), /la clase 1 está en los desafíos 1 y 2, y cada clase va en un solo desafío$/],
  ["un desafío con otro id", enDesafio((d) => { d.id = "contar/desafio-02"; }), /el id debería ser contar\/desafio-01 y es contar\/desafio-02$/],
  ["un desafío.json que cubre otras clases que el plan", enDesafio((d) => { d.clases.push("contar/02"); }), /cubre las clases contar\/01, contar\/02, y materia\.json dice contar\/01$/],
  ["un desafío revisado que cubre una clase planificada", (dir) => {
    enMateria((m) => { m.desafios = [{ ...m.desafios[0], clases: [1, 2] }]; })(dir);
    enDesafio((d) => { d.clases = ["contar/01", "contar/02"]; d.estado = "revisada"; })(dir);
  }, /cubre la clase contar\/02, que está en el plan pero todavía no está escrita$/],
  ["un desafío.json sin clases", enDesafio((d) => { d.clases = []; }), /clases: must NOT have fewer than 1/],
  ["una prueba que mide un objetivo que no existe", enDesafio((d) => { d.pruebas = [{ id: "mayor", objetivos: [3] }]; }), /la prueba mayor mide el objetivo 3, y el desafío tiene 2$/],
  ["una prueba repetida", enDesafio((d) => { d.pruebas = [{ id: "mayor", objetivos: [1] }, { id: "mayor", objetivos: [2] }]; }), /prueba repetida mayor$/],
  ["una prueba sin objetivos", enDesafio((d) => { d.pruebas = [{ id: "mayor", objetivos: [] }]; }), /pruebas\/0\/objetivos: must NOT have fewer than 1/],
  ["un desafío con más de cinco objetivos", enDesafio((d) => { d.objetivos = Array(6).fill("Contar renglones de un archivo"); }), /objetivos: must NOT have more than 5/],
  ["un desafío sin red", enDesafio((d) => { delete d.red; }), /'red'/],
  ["un desafío con red que no es sí o no", enDesafio((d) => { d.red = "no"; }), /red: must be boolean/],
  ["una parte escrita con IA", enDesafio((d) => { d.escrita.sin_ia = false; }), /escrita\/sin_ia: .*\(true\)/],
  ["una parte escrita sin rúbrica", enDesafio((d) => { delete d.escrita.rubrica; }), /escrita: .*'rubrica'/],
  ["una rúbrica de la parte escrita que no existe", enDesafio((d) => { d.escrita.rubrica = "otra.md"; }), /la parte escrita apunta a otra\.md, que no existe$/],
  ["un campo desconocido en el desafío", enDesafio((d) => { d.solucion = "resolver.sh"; }), /must NOT have additional properties/],
  ["un desafío sin trampas/", borrar(`${desafio1}/trampas`), /01-contar-registros: falta al menos una trampa en trampas\/, un script \.sh/],
  ["un desafío con trampas/ sin ningún .sh", (dir) => { rmSync(join(dir, desafio1, "trampas"), { recursive: true }); mkdirSync(join(dir, desafio1, "trampas/notas.md"), { recursive: true }); }, /falta al menos una trampa/],

  ["un recurso sin licencia", enRecursos((r) => { delete r.recursos[0].licencia; }), /'licencia'/],
  ["un recurso repetido", enRecursos((r) => { r.recursos[1].id = r.recursos[0].id; }), /recurso repetido/],
  ["un recurso embebible que no es de YouTube", enRecursos((r) => { r.recursos[0].embebible = true; }), /es embebible pero no es un video de YouTube/],
];

for (const [nombre, romper, esperado] of casos) {
  test(`rechaza ${nombre}`, () => {
    const dir = copia();
    try {
      romper(dir);
      validarConGo(dir, process.env.BASES, 1);
      const { errores } = validarContenido(dir);
      assert.ok(errores.some((e) => esperado.test(e)), `esperaba ${esperado} y hubo:\n${errores.join("\n") || "(ningún error)"}`);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
}

// Una clase puede tener varias autoevaluaciones (repaso, chequeos, final). El progreso guarda las
// respuestas por clase e id de pregunta, así que los ids no se pueden repetir entre archivos de la misma clase.
const segundaAutoevaluacion = (dir, preguntas) => {
  writeFileSync(join(dir, clase1, "chequeo.json"), JSON.stringify({ preguntas }));
  enClase((c) => {
    c.pasos.splice(c.pasos.findIndex((p) => p.tipo === "practica"), 0, { id: "chequeo", tipo: "autoevaluacion", titulo: "Chequeo", archivo: "chequeo.json", sin_ia: true });
  })(dir);
};
const preguntasDelEjemplo = () => JSON.parse(readFileSync(join(contenido, clase1, "autoevaluacion.json"), "utf8")).preguntas;
const conPrefijo = (prefijo) => preguntasDelEjemplo().map((q) => ({ ...q, id: `${prefijo}-${q.id}` }));

test("una clase con dos autoevaluaciones de ids distintos es válida", () => {
  const dir = copia();
  try {
    segundaAutoevaluacion(dir, conPrefijo("c1"));
    assert.deepEqual(validarContenido(dir).errores, []);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("rechaza un id de pregunta repetido entre dos autoevaluaciones de la misma clase", () => {
  const dir = copia();
  try {
    const preguntas = conPrefijo("c1");
    preguntas[2].id = "abierta";
    segundaAutoevaluacion(dir, preguntas);
    const { errores } = validarContenido(dir);
    assert.equal(errores.length, 1, errores.join("\n"));
    assert.match(errores[0], /autoevaluacion\.json: la pregunta abierta ya está en chequeo\.json, otra autoevaluación de la misma clase\. El progreso guarda las respuestas por clase e id de pregunta/);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("rechaza dos pasos autoevaluacion que usan el mismo archivo", () => {
  const dir = copia();
  try {
    enClase((c) => { c.pasos.splice(1, 0, { ...paso(c, "autoevaluacion"), id: "repaso" }); })(dir);
    assert.match(validarContenido(dir).errores.join("\n"), /los pasos repaso y autoevaluacion usan la misma autoevaluación autoevaluacion\.json/);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("el mismo id de pregunta en clases distintas es válido", () => {
  const dir = copia();
  try {
    const clase2 = "tramos/contar/clases/02-contar-otra-vez";
    cpSync(join(dir, clase1), join(dir, clase2), { recursive: true });
    editar(dir, `${clase2}/clase.json`, (c) => ({ ...c, id: "contar/02" }));
    enMateria((m) => { m.clases[1] = { ...m.clases[0], numero: 2, carpeta: "02-contar-otra-vez" }; })(dir);
    assert.deepEqual(validarContenido(dir).errores, []);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("una clase sin bibliografía es válida", () => {
  const dir = copia();
  enClase((c) => { delete c.bibliografia; })(dir);
  assert.deepEqual(validarContenido(dir).errores, []);
  rmSync(dir, { recursive: true });
});

// Un video pegado en el Markdown se saltea la ficha, la licencia y el modo privacidad: se avisa, sin fallar.
test("avisa, sin fallar, si un Markdown de la clase trae un <iframe>", () => {
  const dir = copia();
  const ruta = join(dir, clase1, "lectura.md");
  writeFileSync(ruta, `${readFileSync(ruta, "utf8")}\n<IFRAME src="https://www.youtube.com/embed/x"></IFRAME>\n`);
  const { errores, avisos } = validarContenido(dir);
  assert.deepEqual(errores, []);
  assert.ok(avisos.some((a) => a.endsWith("lectura.md: trae un <iframe>. Un video va como paso recurso, con su ficha en recursos.json, y no pegado en el Markdown")), avisos.join("\n"));
  rmSync(dir, { recursive: true });
});

test("sin <iframe> no hay aviso de iframe", () => {
  assert.ok(!validarContenido(contenido).avisos.some((a) => a.includes("<iframe>")));
});

test("una práctica sin lab ni solución es válida", () => {
  const dir = copia();
  enClase((c) => { const p = paso(c, "practica"); delete p.lab; delete p.verifica; delete p.solucion; delete p.entrega; })(dir);
  assert.deepEqual(validarContenido(dir).errores, []);
  rmSync(dir, { recursive: true });
});

test("una materia sin desafíos es válida", () => {
  const dir = copia();
  try {
    enMateria((m) => { delete m.desafios; })(dir);
    rmSync(join(dir, materia1, "desafios"), { recursive: true });
    assert.deepEqual(validarContenido(dir).errores, []);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("avisa, sin fallar, si un desafío no cubre de tres a cinco clases", () => {
  const { errores, avisos } = validarContenido(contenido);
  assert.deepEqual(errores, []);
  assert.ok(avisos.some((a) => a.endsWith("tramo.json: el desafío 1 cubre 1 clase(s), y un desafío cubre de tres a cinco")), avisos.join("\n"));
  assert.ok(avisos.some((a) => a.endsWith("tramo.json: el desafío 2 cubre 1 clase(s), y un desafío cubre de tres a cinco")), avisos.join("\n"));
});

test("un desafío planificado no necesita carpeta, y sus clases pueden estar sin escribir", () => {
  const { errores, avisos } = validarContenido(contenido);
  assert.deepEqual(errores, []);
  assert.ok(!avisos.some((a) => a.includes("desafio-02")), avisos.join("\n"));
});

test("un desafío en borrador puede cubrir una clase planificada: se avisa, sin fallar", () => {
  const dir = copia();
  try {
    enMateria((m) => { m.desafios = [{ ...m.desafios[0], clases: [1, 2] }]; })(dir);
    enDesafio((d) => { d.clases = ["contar/01", "contar/02"]; })(dir);
    const { errores, avisos } = validarContenido(dir);
    assert.deepEqual(errores, []);
    assert.ok(avisos.some((a) => a.endsWith("cubre la clase contar/02, que está en el plan pero todavía no está escrita. Antes de revisar el desafío hay que escribirla")), avisos.join("\n"));
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("un desafío con pruebas que miden sus objetivos es válido", () => {
  const dir = copia();
  try {
    enDesafio((d) => { d.pruebas = [{ id: "mayor", objetivos: [1] }, { id: "registros-intactos", objetivos: [1, 2] }]; })(dir);
    assert.deepEqual(validarContenido(dir).errores, []);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

// Los controles de DESAFIOS.md sobre el desafío de ejemplo, con varias semillas.
test("el desafío de ejemplo pasa los controles: solución, no hacer nada, trampas y semillas", () => {
  const dir = copia();
  try {
    const d = join(dir, desafio1);
    const bash = (script, ...args) => execFileSync("bash", [join(d, script), ...args], { encoding: "utf8" });
    const generar = (semilla) => (bash("entorno/generar.sh", String(semilla)), readFileSync(join(d, "trabajo/.esperado"), "utf8"));
    const aprobado = () => JSON.parse(bash("pruebas/verificar.sh")).aprobado;
    const semillas = [1, 2, 3, 4, 5];
    assert.equal(generar(1), generar(1), "la misma semilla tiene que dar la misma instancia");
    assert.ok(new Set(semillas.map(generar)).size > 1, "semillas distintas tienen que dar respuestas distintas");
    for (const semilla of semillas) {
      generar(semilla);
      assert.equal(aprobado(), false, `semilla ${semilla}: no hacer nada tiene que fallar`);
      bash("solucion/resolver.sh");
      assert.equal(aprobado(), true, `semilla ${semilla}: la solución tiene que pasar`);
      for (const trampa of ["todos.sh", "recortar.sh"]) {
        generar(semilla);
        bash(`trampas/${trampa}`);
        assert.equal(aprobado(), false, `semilla ${semilla}: la trampa ${trampa} tiene que fallar`);
      }
    }
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("una carrera donde ninguna materia tiene clases es válida", () => {
  const dir = copia();
  rmSync(join(dir, materia1), { recursive: true });
  assert.deepEqual(validarContenido(dir).errores, []);
  rmSync(dir, { recursive: true });
});

test("el $schema de un archivo no cambia el resultado", () => {
  const dir = copia();
  for (const ruta of ["camino.json", `${materia1}/tramo.json`, `${clase1}/clase.json`]) editar(dir, ruta, (d) => ({ $schema: "../no/existe.json", ...d }));
  assert.deepEqual(validarContenido(dir).errores, []);
  rmSync(dir, { recursive: true });
});

test("si falta la carpeta de CONTENT_DIR, dice cuál falta", () => {
  const dir = mkdtempSync(join(tmpdir(), "gufa-"));
  const r = spawnSync(process.execPath, [join(tools, "validar.mjs")], { env: { ...process.env, CAMINOS: "", CARRERAS: "", CONTENT_DIR: join(dir, "nada") }, encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /falta .*nada\/camino\.json/);
  assert.match(r.stderr, /CONTENT_DIR o CAMINOS/);
  rmSync(dir, { recursive: true });
});

test("si falta una carrera de carreras.json, dice qué repo clonar y dónde", () => {
  const { errores } = validarContenido(join(tmpdir(), "no-existe-gufa"), "alguien/una_carrera");
  assert.match(errores[0], /git clone https:\/\/github\.com\/alguien\/una_carrera .*no-existe-gufa/);
});

test("carreras() lee carreras.json, o CARRERAS con varias carpetas, o CONTENT_DIR", () => {
  const config = configuradas();
  assert.ok(config.length >= 1);
  for (const c of config) {
    assert.match(c.repo, /^[^/]+\/[^/]+$/);
    assert.ok(c.dir.startsWith("/"));
  }
  assert.deepEqual(carreras({}), config);
  assert.deepEqual(carreras({ CARRERAS: "tools/ejemplo, /tmp/otra" }).map((c) => c.dir), [join(raiz, "tools/ejemplo"), "/tmp/otra"]);
  assert.deepEqual(carreras({ CONTENT_DIR: "tools/ejemplo" }).map((c) => c.dir), [join(raiz, "tools/ejemplo")]);
});

test("dos carreras con el mismo id no pasan el validador", () => {
  const r = spawnSync(process.execPath, [join(tools, "validar.mjs")], { env: { ...process.env, CARRERAS: "tools/ejemplo,tools/ejemplo" }, encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /el id ejemplo ya lo usa/);
});

test("una carrera no puede llamarse como una dirección de la app", () => {
  const dir = copia();
  editar(dir, "camino.json", (d) => ({ ...d, id: "tramos" }));
  assert.ok(validarContenido(dir).errores.some((e) => e.includes("el id tramos es una dirección de la app")));
  rmSync(dir, { recursive: true });
});

test("CONTENT_DIR relativo se toma desde la raíz del repo, se corra desde donde se corra", () => {
  const salida = execFileSync(process.execPath, [join(tools, "validar.mjs")], { cwd: tmpdir(), env: { ...process.env, CARRERAS: "", CONTENT_DIR: "tools/ejemplo" }, encoding: "utf8" });
  assert.match(salida, /Contenido válido .*tools\/ejemplo/);
});

// --- Bases de materias comunes (base.json). Se validan como una carrera, sin presentación ni pasos.
const base = join(tools, "ejemplo-base");
function copiaBase() {
  const dir = mkdtempSync(join(tmpdir(), "gufa-base-"));
  cpSync(base, dir, { recursive: true });
  return dir;
}

test("la base de ejemplo es válida", () => {
  assert.deepEqual(validarContenido(base).errores, []);
});

for (const [nombre, romper, esperado] of [
  ["una correlativa que no está en la base", (b) => { b.materias[1].requiere = ["nada"]; }, /resumir requiere nada, que no está en la base$/],
  ["un ciclo de correlativas en la base", (b) => { b.materias[0].requiere = ["resumir"]; }, /ciclo de correlativas/],
  ["una base sin repo", (b) => { delete b.repo; }, /'repo'/],
  ["una materia de la base con paso (lo pone cada carrera)", (b) => { b.materias[0].paso = 1; }, /must NOT have additional properties/],
]) {
  test(`rechaza ${nombre}`, () => {
    const dir = copiaBase();
    try {
      editar(dir, "base.json", (b) => (romper(b), b));
      const { errores } = validarContenido(dir);
      assert.ok(errores.some((e) => esperado.test(e)), `esperaba ${esperado} y hubo:\n${errores.join("\n") || "(ningún error)"}`);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
}

test("una materia de la base valida su material igual que en una carrera", () => {
  const dir = copiaBase();
  try {
    editar(dir, "materias/leer/clases/01-leer-un-aviso/clase.json", (c) => ({ ...c, pasos: c.pasos.filter((p) => p.tipo !== "error_plantado") }));
    mkdirSync(join(dir, "materias/otra"));
    const { errores } = validarContenido(dir);
    assert.ok(errores.some((e) => /falta un paso de tipo error_plantado$/.test(e)), errores.join("\n"));
    assert.ok(errores.some((e) => /existe materias\/otra pero ningún tramo tiene ese id/.test(e)), errores.join("\n"));
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("la carrera puede pedir la correlativa de la base a través de otra materia", () => {
  const dir = copia();
  try {
    editar(dir, "camino.json", (c) => {
      c.tramos.find((m) => m.id === "contar").requiere = ["leer"];
      c.tramos.find((m) => m.id === "resumir").requiere = ["medir"];
      return c;
    });
    assert.deepEqual(validarContenido(dir).errores, []);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("sin carpeta, el validador lee primero las bases y después las carreras, y el id de una base no se repite", () => {
  const ok = spawnSync(process.execPath, [join(tools, "validar.mjs")], { env: { ...process.env, CARRERAS: "", CONTENT_DIR: "tools/ejemplo", BASES: "tools/ejemplo-base" }, encoding: "utf8" });
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /Contenido válido .*ejemplo-base\)\.\nContenido válido .*tools\/ejemplo\)/);
  const repetida = spawnSync(process.execPath, [join(tools, "validar.mjs")], { env: { ...process.env, CARRERAS: "", CONTENT_DIR: "tools/ejemplo", BASES: "tools/ejemplo-base,tools/ejemplo-base" }, encoding: "utf8" });
  assert.equal(repetida.status, 1);
  assert.match(repetida.stderr, /el id comunes-ficticias ya lo usa/);
});

test("una base que no está es un aviso, y el error lo da la carrera que usa sus materias", () => {
  const r = spawnSync(process.execPath, [join(tools, "validar.mjs")], { env: { ...process.env, CARRERAS: "", CONTENT_DIR: "tools/ejemplo", BASES: join(tmpdir(), "no-existe-gufa-base") }, encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /aviso: no encuentro los tramos comunes/);
  assert.match(r.stderr, /error: .*leer es un tramo común de ejemplo\/base-ficticia, y esa base no está/);
});

test("si falta una base de carreras.json, dice qué repo clonar", () => {
  assert.equal(faltaBase(base), null);
  assert.match(faltaBase(join(tmpdir(), "no-existe-gufa"), "alguien/una_base"), /git clone https:\/\/github\.com\/alguien\/una_base .*no-existe-gufa/);
});

test("bases() lee carreras.json, o BASES (vacía: ninguna)", () => {
  assert.deepEqual(bases({}), basesConfiguradas());
  assert.deepEqual(bases({ BASES: "" }), []);
  assert.deepEqual(bases({ BASES: "tools/ejemplo-base" }).map((b) => b.dir), [base]);
  assert.deepEqual(leerBases([{ dir: base }]).map((b) => b.repo), ["ejemplo/base-ficticia"]);
});

test("el laboratorio de ejemplo se resuelve con su probar.sh", () => {
  const dir = copia();
  assert.match(execFileSync(join(dir, lab1, "probar.sh"), { encoding: "utf8" }), /✓ bien/);
  rmSync(dir, { recursive: true });
});

// La evaluación de una materia (evaluacion en materia.json): examinador, casos, lista de casillas y banco de verdadero o falso.
const evaluacion = "materias/leer/evaluacion";
const editarTexto = (dir, ruta, fn) => writeFileSync(join(dir, ruta), fn(readFileSync(join(dir, ruta), "utf8")));
const enMateriaBase = (cambiar) => (dir) => editar(dir, "materias/leer/materia.json", (m) => (cambiar(m), m));
const enBanco = (cambiar) => (dir) => editar(dir, `${evaluacion}/verdadero-falso.json`, (b) => (cambiar(b), b));

test("la evaluación de la materia de ejemplo es válida, y sin evaluación la materia también", () => {
  const dir = copiaBase();
  try {
    assert.deepEqual(validarContenido(dir).errores, []);
    enMateriaBase((m) => { delete m.evaluacion; })(dir);
    assert.deepEqual(validarContenido(dir).errores, []);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("avisa si la traducción de la lista no tiene las mismas casillas que el original", () => {
  const dir = copiaBase();
  try {
    editarTexto(dir, `${evaluacion}/lista.en.md`, (t) => t.replace(/^- \[ \] I said what evidence would rule it out\.\n/m, ""));
    const { errores, avisos } = validarContenido(dir);
    assert.deepEqual(errores, []);
    assert.ok(avisos.some((a) => /lista\.en\.md: tiene 4 casilla\(s\) y el original 5/.test(a)), avisos.join("\n"));
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("una evaluación puede cubrir un tramo de clases del plan, y avisa si nombra todas", () => {
  const dir = copiaBase();
  try {
    editar(dir, "materias/leer/materia.json", (m) => {
      m.clases.push({ numero: 2, titulo: "Una clase planificada", practica: "Algo para practicar" });
      m.evaluacion.clases = [1];
      return m;
    });
    const tramo = validarContenido(dir);
    assert.deepEqual(tramo.errores, []);
    assert.ok(!tramo.avisos.some((a) => /nombra en clases todas/.test(a)), tramo.avisos.join("\n"));
    editar(dir, "materias/leer/materia.json", (m) => (m.clases.pop(), m));
    const todas = validarContenido(dir);
    assert.deepEqual(todas.errores, []);
    assert.ok(todas.avisos.some((a) => /la evaluación nombra en clases todas las del plan; sin clases cubre la materia entera$/.test(a)), todas.avisos.join("\n"));
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("un tramo cuya evaluación dijo cubrir de más tiene que decir siempre sus clases, aunque sean todas", () => {
  const dir = mkdtempSync(join(tmpdir(), "gufa-agentes-")), SIN = /la evaluación de este tramo tiene que decir en "clases" cuáles cubre/;
  try {
    for (const clases of [HASTA_7, LAS_15]) {
      caminoConAgentes(dir, clases);
      const { errores, avisos } = validarContenido(dir);
      assert.deepEqual(errores, []);
      assert.ok(!avisos.some((a) => /nombra en clases todas/.test(a)), "nombrarlas todas no sobra");
    }
    editar(dir, "tramos/seguridad-agentes/tramo.json", (m) => { delete m.evaluacion.clases; return m; });
    const { errores } = validarContenido(dir);
    assert.ok(errores.length === 1 && SIN.test(errores[0]), errores.join("\n"));
    // Con clases sin publicar que ningún criterio nombra sale ese solo error, y no también el de alcanceSinDecir.
    const tramo = join(dir, "tramos/seguridad-agentes/tramo.json"), antes = readFileSync(tramo, "utf8");
    editar(dir, "tramos/seguridad-agentes/tramo.json", (m) => {
      for (const c of m.clases.slice(7)) delete c.carpeta;
      for (const c of m.evaluacion.verdadero_falso.criterios) c.clases = c.clases.filter((n) => n <= 7);
      return m;
    });
    const { errores: conFaltantes } = validarContenido(dir);
    assert.ok(conFaltantes.filter((e) => /"?clases"? cu[aá]les cubre|no dice qué clases cubre/.test(e)).length === 1 && conFaltantes.some((e) => SIN.test(e)), conFaltantes.join("\n"));
    writeFileSync(tramo, antes);
    // En otro camino, el mismo tramo no lo necesita.
    editar(dir, "camino.json", (c) => ({ ...c, id: "otro" }));
    assert.deepEqual(validarContenido(dir).errores, []);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

/** La materia de ejemplo con las clases que dice cada criterio y otras en el plan, publicadas o no. */
const conAlcance = (porCriterio, otras, clases) => enMateriaBase((m) => {
  m.evaluacion.verdadero_falso.criterios.forEach((c, i) => { if (porCriterio[i]) c.clases = porCriterio[i]; else delete c.clases; });
  m.clases.push(...otras.map((mas, i) => ({ numero: i + 2, titulo: "Otra clase", practica: "Algo para practicar", ...mas })));
  if (clases) m.evaluacion.clases = clases;
});
const SIN_DECIR = /la evaluación no dice qué clases cubre/, SOBRA = /la evaluación nombra en clases todas las del plan/;
for (const [nombre, cambiar, esperado] of [
  ["los criterios son de lo publicado y falta el resto del plan", conAlcance([[1], [1]], [{}, {}]), /ningún criterio del verdadero o falso nombra las clases 2, 3, que no están publicadas\. Agregá en evaluacion "clases"/],
  ["falta publicar solo el repaso", conAlcance([[1], [1]], [{}]), /nombra la clase 2, que no está publicada\. /],
  ["dice las que cubre", conAlcance([[1], [1]], [{}, {}], [1])],
  ["dice que es para el tramo entero: tampoco avisa que sobra", conAlcance([[1], [1]], [{}], [1, 2])],
  ["un criterio espera una clase sin publicar: hay práctica", conAlcance([[1], [2]], [{}, {}])],
  ["un criterio no dice sus clases: no se sabe", conAlcance([[1], null], [{}])],
  ["un criterio con la lista de clases vacía: tampoco se sabe", conAlcance([[1], []], [{}])],
  ["la prueba no declara criterios", (dir) => { conAlcance([[1], [1]], [{}])(dir); enMateriaBase((m) => { m.evaluacion.verdadero_falso.criterios = []; })(dir); }],
  ["lo que falta es esencial", conAlcance([[1], [1]], [{ nivel: "esencial" }]), /nombra la clase 2, que no está publicada\. /],
  ["lo que falta es para profundizar", conAlcance([[1], [1]], [{ nivel: "profundizar" }])],
]) {
  test(`qué clases cubre la evaluación: ${nombre}`, () => {
    const dir = copiaBase();
    try {
      cambiar(dir);
      const { errores, avisos } = validarContenido(dir);
      if (esperado) assert.ok(errores.length === 1 && esperado.test(errores[0]), errores.join("\n"));
      else assert.deepEqual(errores, []);
      assert.ok(!avisos.some((a) => SOBRA.test(a)), avisos.join("\n"));
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
}

test("qué clases cubre la evaluación: un repaso ya publicado no necesita criterio", () => {
  const materia = { clases: [1, 2].map((numero) => ({ numero, carpeta: `0${numero}-x` })), evaluacion: { verdadero_falso: { criterios: [{ prefijo: "vf-a", clases: [1] }] } } };
  assert.deepEqual(alcanceSinDecir(materia), []);
  delete materia.clases[1].carpeta;
  assert.deepEqual(alcanceSinDecir(materia), [2]);
  materia.clases.forEach((c) => delete c.carpeta);
  assert.deepEqual(alcanceSinDecir(materia), [], "sin ninguna clase publicada, la evaluación espera a las suyas");
});

for (const [nombre, romper, esperado] of [
  ["una evaluación con un tramo y sin ninguna pieza", enMateriaBase((m) => { m.evaluacion = { carpeta: "evaluacion", clases: [1] }; }), /evaluacion: must NOT have fewer than 3 properties/],
  ["un tramo con una clase que no está en el plan", enMateriaBase((m) => { m.evaluacion.clases = [1, 9]; }), /la evaluación cubre la clase 9, que no está en el plan de la materia$/],
  ["un tramo vacío", enMateriaBase((m) => { m.evaluacion.clases = []; }), /evaluacion\/clases: must NOT have fewer than 1 items/],
  ["una evaluación sin ninguna pieza", enMateriaBase((m) => { m.evaluacion = { carpeta: "evaluacion" }; }), /evaluacion: must NOT have fewer than 2 properties/],
  ["una evaluación con un campo desconocido", enMateriaBase((m) => { m.evaluacion.oral = "x.md"; }), /evaluacion: must NOT have additional properties/],
  ["una carpeta de evaluación que no existe", enMateriaBase((m) => { m.evaluacion.carpeta = "no-esta"; }), /la evaluación apunta a la carpeta no-esta, que no existe$/],
  ["un examinador que no existe", enMateriaBase((m) => { m.evaluacion.examinador = "otro.md"; }), /la evaluación apunta al examinador evaluacion\/otro\.md, que no existe$/],
  ["un examinador que es una traducción", enMateriaBase((m) => { m.evaluacion.examinador = "examinador.en.md"; }), /evaluacion\/examinador: must match pattern/],
  ["una lista sin casillas", (dir) => writeFileSync(join(dir, evaluacion, "lista.md"), "# Lista\n\nSin casillas.\n"), /lista\.md: no tiene casillas/],
  ["un banco que no existe", enMateriaBase((m) => { m.evaluacion.verdadero_falso.archivo = "otro.json"; }), /la evaluación apunta al verdadero o falso evaluacion\/otro\.json, que no existe$/],
  ["un banco que no cumple el esquema de autoevaluación", enBanco((b) => { delete b.preguntas[0].explicacion; }), /verdadero-falso\.json\/preguntas\/0: must have required property 'explicacion'/],
  ["una afirmación repetida", enBanco((b) => { b.preguntas[1].id = b.preguntas[0].id; }), /afirmación repetida vf-dice-01$/],
  ["una afirmación abierta", enBanco((b) => { b.preguntas[0] = { id: "vf-dice-01", tipo: "abierta", enunciado: "Una afirmación abierta.", explicacion: "No va en un verdadero o falso.", respuesta_modelo: "Una respuesta modelo." }; }), /es de tipo abierta, y en un verdadero o falso todas son de opción$/],
  ["una afirmación con dos opciones", enBanco((b) => { b.preguntas[0].opciones = ["Verdadero", "Falso"]; }), /tiene 2 opciones, y van tres/],
  ["«No sé» como respuesta correcta", enBanco((b) => { b.preguntas[0].correcta = 2; }), /la correcta es verdadero \(0\) o falso \(1\)$/],
  ["un id sin criterio", enBanco((b) => { b.preguntas[0].id = "suelta"; }), /el id suelta no dice su criterio/],
  ["un criterio con menos afirmaciones que las del sorteo", enMateriaBase((m) => { m.evaluacion.verdadero_falso.por_criterio = 4; }), /el criterio vf-dice tiene 3 afirmación\(es\), y cada intento sortea 4 de cada criterio$/],
  ["un puntaje para aprobar mayor que el intento", enMateriaBase((m) => { m.evaluacion.verdadero_falso.aprueba = 5; }), /para aprobar pide 5, y un intento tiene 4 afirmaciones$/],
  ["un mínimo por criterio mayor que lo que sortea cada criterio", enMateriaBase((m) => { m.evaluacion.verdadero_falso.minimo_por_criterio = 3; }), /pide al menos 3 en cada criterio, y cada intento sortea 2 de cada uno$/],
  ["un criterio que manda a repasar una clase que no está en el plan", enMateriaBase((m) => { m.evaluacion.verdadero_falso.criterios[0].clases = [1, 9]; }), /el criterio vf-dice del verdadero o falso manda a repasar la clase 9, que no está en el plan de la materia$/],
  ["un criterio del banco sin nombre en materia.json", enMateriaBase((m) => { m.evaluacion.verdadero_falso.criterios.pop(); }), /el banco tiene afirmaciones del criterio vf-ver, que materia.json no nombra en criterios$/],
  ["un criterio de materia.json sin afirmaciones", enMateriaBase((m) => { m.evaluacion.verdadero_falso.criterios.push({ prefijo: "vf-otro", nombre: "Otro" }); }), /materia.json nombra el criterio vf-otro, y el banco no tiene afirmaciones de ese criterio$/],
  ["unos casos que no existen", enMateriaBase((m) => { m.evaluacion.casos.archivo = "otros.md"; }), /la evaluación apunta a los casos evaluacion\/otros\.md, que no existe$/],
  ["casos sin pares", enMateriaBase((m) => { m.evaluacion.casos.pares = []; }), /evaluacion\/casos\/pares: must NOT have fewer than 1 items/],
  ["un caso declarado que no está en el archivo", enMateriaBase((m) => { m.evaluacion.casos.pares.push({ caso: "B", variante: "B2" }); }), /casos\.md: no tiene el caso B: va una sección «## … B · título»$/],
  ["un caso en dos pares", enMateriaBase((m) => { m.evaluacion.casos.pares.push({ caso: "A", variante: "A3" }); }), /casos\.md: el caso A está en más de un par$/],
  ["un caso que es su propia variante", enMateriaBase((m) => { m.evaluacion.casos.pares = [{ caso: "A", variante: "A" }]; }), /casos\.md: el caso A es su propia variante$/],
  ["una consigna_incierta de un caso de otro par", enMateriaBase((m) => { m.evaluacion.casos.pares[0].consigna_incierta = ["A3"]; }), /casos\.md: consigna_incierta nombra el caso A3, que no es del par A y A2$/],
  ["una consigna_incierta vacía", enMateriaBase((m) => { m.evaluacion.casos.pares[0].consigna_incierta = []; }), /consigna_incierta: must NOT have fewer than 1 items/],
  ["una consigna_incierta que repite un caso", enMateriaBase((m) => { m.evaluacion.casos.pares[0].consigna_incierta = ["A2", "A2"]; }), /consigna_incierta: must NOT have duplicate items/],
  ["un caso sin «Para comparar»", (dir) => editarTexto(dir, `${evaluacion}/casos.md`, (t) => t.replace("### Para comparar (A2)", "Para comparar (A2)")), /casos\.md: el caso A2 no tiene «Para comparar»/],
  ["un caso sin preguntas", (dir) => editarTexto(dir, `${evaluacion}/casos.md`, (t) => t.replace(/^\d\. \*\*(Lo que dice|Verificar)\.\*\* .*\n/gm, (l, _, i) => (i > t.indexOf("## Caso A2") ? "" : l))), /casos\.md: el caso A2 no tiene preguntas numeradas/],
  ["casos sin lista", enMateriaBase((m) => { delete m.evaluacion.lista; delete m.evaluacion.esenciales; }), /casos\.md: los casos se cotejan con la lista, y la evaluación no tiene lista$/],
  ["un criterio esencial que la lista no tiene", enMateriaBase((m) => { m.evaluacion.esenciales = [1, 3]; }), /el criterio esencial 3 no existe: la lista tiene 2 criterio\(s\) con casillas$/],
  ["una revisión de un criterio que la lista no tiene", enMateriaBase((m) => { m.evaluacion.lista_revisiones = { 3: 2 }; }), /lista_revisiones nombra el criterio 3, que no existe: la lista tiene 2 criterio\(s\) con casillas$/],
  ["una revisión que no es un número desde 1", enMateriaBase((m) => { m.evaluacion.lista_revisiones = { 1: 0 }; }), /evaluacion\/lista_revisiones\/1: must be >= 1/],
  ["una revisión de un criterio sin número", enMateriaBase((m) => { m.evaluacion.lista_revisiones = { "vf-a": 2 }; }), /evaluacion\/lista_revisiones: must NOT have additional properties/],
  ["criterios esenciales repetidos", enMateriaBase((m) => { m.evaluacion.esenciales = [1, 1]; }), /evaluacion\/esenciales: must NOT have duplicate items/],
]) {
  test(`rechaza ${nombre}`, () => {
    const dir = copiaBase();
    try {
      romper(dir);
      validarConGo(contenido, dir, 1);
      const { errores } = validarContenido(dir);
      assert.ok(errores.some((e) => esperado.test(e)), `esperaba ${esperado} y hubo:\n${errores.join("\n") || "(ningún error)"}`);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
}
