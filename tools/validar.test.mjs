// Todo se prueba contra tools/ejemplo, una carrera ficticia: no hace falta tener clonado el repo de la carrera.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync, mkdirSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { validarContenido } from "./validar.mjs";

const tools = dirname(fileURLToPath(import.meta.url));
const contenido = join(tools, "ejemplo");
const clase1 = "materias/contar/clases/01-contar-renglones";

function copia() {
  const dir = mkdtempSync(join(tmpdir(), "gufa-"));
  cpSync(contenido, dir, { recursive: true });
  return dir;
}
function editar(dir, ruta, fn) {
  const p = join(dir, ruta);
  writeFileSync(p, JSON.stringify(fn(JSON.parse(readFileSync(p, "utf8")))));
}

test("la carrera de ejemplo es válida", () => {
  assert.deepEqual(validarContenido(contenido).errores, []);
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
  editar(dir, "carrera.json", (c) => {
    c.materias.find((m) => m.id === "contar").requiere = ["comparar"];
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
const materia1 = "materias/contar";
const lab1 = `${materia1}/labs/01-contar-renglones`;
const paso = (c, tipo) => c.pasos.find((p) => p.tipo === tipo);
const mover = (c, tipo, destino) => {
  const [p] = c.pasos.splice(c.pasos.findIndex((x) => x.tipo === tipo), 1);
  c.pasos.splice(destino, 0, p);
};

const enClase = (cambiar) => (dir) => editar(dir, `${clase1}/clase.json`, (c) => (cambiar(c), c));
const enAutoevaluacion = (cambiar) => (dir) => editar(dir, `${clase1}/autoevaluacion.json`, (a) => (cambiar(a), a));
const enMateria = (cambiar) => (dir) => editar(dir, `${materia1}/materia.json`, (m) => (cambiar(m), m));
const enCarrera = (cambiar) => (dir) => editar(dir, "carrera.json", (c) => (cambiar(c), c));
const enRecursos = (cambiar) => (dir) => editar(dir, `${materia1}/recursos.json`, (r) => (cambiar(r), r));
const borrar = (ruta) => (dir) => rmSync(join(dir, ruta), { recursive: true });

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

  ["una carpeta de materia que no está en el plan", (dir) => mkdirSync(join(dir, "materias/otra")), /existe materias\/otra pero ninguna materia tiene ese id/],
  ["una materia sin materia.json", borrar("materias/medir/materia.json"), /materias\/medir\/materia\.json: no existe/],
  ["una correlativa que no está en el plan", enCarrera((c) => { c.materias[0].requiere = ["nada"]; }), /contar requiere nada, que no está en la carrera/],

  ["una obra de la bibliografía sin ficha", enClase((c) => { c.bibliografia[0].ref = "fantasma"; }), /la bibliografía cita el recurso fantasma, que no está en recursos\.json$/],
  ["una obra de la bibliografía con otro grupo", enClase((c) => { c.bibliografia[1].grupo = "extra"; }), /bibliografia\/1\/grupo: el grupo de una obra de la bibliografía tiene que ser "base" o "profundizar", y es "extra"$/],
  ["una obra de la bibliografía sin para_que", enClase((c) => { delete c.bibliografia[0].para_que; }), /bibliografia\/0: .*'para_que'/],
  ["una obra repetida en la bibliografía", enClase((c) => { c.bibliografia.push({ ...c.bibliografia[0] }); }), /la bibliografía cita dos veces el recurso articulo-ficticio$/],

  ["un recurso sin licencia", enRecursos((r) => { delete r.recursos[0].licencia; }), /'licencia'/],
  ["un recurso repetido", enRecursos((r) => { r.recursos[1].id = r.recursos[0].id; }), /recurso repetido/],
  ["un recurso embebible que no es de YouTube", enRecursos((r) => { r.recursos[0].embebible = true; }), /es embebible pero no es un video de YouTube/],
];

for (const [nombre, romper, esperado] of casos) {
  test(`rechaza ${nombre}`, () => {
    const dir = copia();
    try {
      romper(dir);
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
    const clase2 = "materias/contar/clases/02-contar-otra-vez";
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

test("una carrera donde ninguna materia tiene clases es válida", () => {
  const dir = copia();
  rmSync(join(dir, materia1), { recursive: true });
  assert.deepEqual(validarContenido(dir).errores, []);
  rmSync(dir, { recursive: true });
});

test("el $schema de un archivo no cambia el resultado", () => {
  const dir = copia();
  for (const ruta of ["carrera.json", `${materia1}/materia.json`, `${clase1}/clase.json`]) editar(dir, ruta, (d) => ({ $schema: "../no/existe.json", ...d }));
  assert.deepEqual(validarContenido(dir).errores, []);
  rmSync(dir, { recursive: true });
});

test("si falta el repo de la carrera, dice qué clonar y dónde", () => {
  const dir = mkdtempSync(join(tmpdir(), "gufa-"));
  const r = spawnSync(process.execPath, [join(tools, "validar.mjs")], { env: { ...process.env, CONTENT_DIR: join(dir, "nada") }, encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /falta .*nada\/carrera\.json/);
  assert.match(r.stderr, /git clone https:\/\/github\.com\/msenatori\/gufa_ciberseguridad \.\.\/gufa_ciberseguridad/);
  rmSync(dir, { recursive: true });
});

test("CONTENT_DIR relativo se toma desde la raíz del repo, se corra desde donde se corra", () => {
  const salida = execFileSync(process.execPath, [join(tools, "validar.mjs")], { cwd: tmpdir(), env: { ...process.env, CONTENT_DIR: "tools/ejemplo" }, encoding: "utf8" });
  assert.match(salida, /Contenido válido .*tools\/ejemplo/);
});

test("el laboratorio de ejemplo se resuelve con su probar.sh", () => {
  const dir = copia();
  assert.match(execFileSync(join(dir, lab1, "probar.sh"), { encoding: "utf8" }), /✓ bien/);
  rmSync(dir, { recursive: true });
});
