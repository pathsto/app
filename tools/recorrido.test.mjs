// Cómo el sitio agrupa los pasos de una clase en bloques y estima cuánto lleva cada uno.
// Node corre el .ts sacándole los tipos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { crearTraductor } from "../site/src/lib/traductor.ts";
import { armarRecorrido, alrededor, alrededorDeClase, duracion, aprox, quedan, quedanDeLectura, tituloMd, minutosMd, minutosTitulo } from "../site/src/lib/recorrido.ts";

const archivos = {
  "lectura.md": "# Decidir qué pérdida atender primero (7 min)\n\nTexto.\n\n## 1. Del objeto a lo que vale\n",
  "lectura-2.md": "# Delimitar lo necesario para una tarea (7 min)\n\nTexto.",
  "practica.md": "# ¿De qué depende tu inventario?\n\n## 1. Ubicá doce activos (40 min)\n\n## 2. Estimá el impacto (20 min)\n",
  "error.md": "# Revisá el informe del taller\n\nTabla.",
  "entrega.md": "# Qué cambió desde mi respuesta inicial\n",
};
const preguntas = {
  "chequeo-1.json": [{ tipo: "opcion" }, { tipo: "opcion" }, { tipo: "abierta" }],
  "chequeo-2.json": [{ tipo: "opcion" }, { tipo: "opcion" }],
  "autoevaluacion.json": [{ tipo: "opcion" }, { tipo: "abierta" }, { tipo: "opcion" }],
};
const fichas = { apertura: { titulo: "Un caso real", tipo: "video", minutos: 4 }, plan: { titulo: "Su plan de seguridad", tipo: "articulo" } };
const lector = { texto: (a) => archivos[a], preguntas: (a) => preguntas[a], ficha: (r) => fichas[r] };

const clase = [
  { id: "previa", tipo: "pregunta_previa", texto: "Caso ficticio: dejaste el celular en un colectivo. Anotá tres preocupaciones.", sin_ia: true },
  { id: "apertura", tipo: "recurso", ref: "apertura", para_que: "Anotá qué se rompe." },
  { id: "lectura", tipo: "lectura", archivo: "lectura.md" },
  { id: "chequeo-1", tipo: "autoevaluacion", titulo: "Chequeo 1 · De memoria", archivo: "chequeo-1.json", sin_ia: true },
  { id: "lectura-2", tipo: "lectura", archivo: "lectura-2.md" },
  { id: "video", tipo: "recurso", ref: "plan", desde: "1:00", hasta: "4:30", para_que: "Compará." },
  { id: "chequeo-2", tipo: "autoevaluacion", archivo: "chequeo-2.json", sin_ia: true },
  { id: "plan", tipo: "recurso", ref: "plan", para_que: "Elegí una cuenta." },
  { id: "inventario", tipo: "practica", archivo: "practica.md" },
  { id: "error", tipo: "error_plantado", archivo: "error.md", solucion: "x.md" },
  { id: "autoevaluacion", tipo: "autoevaluacion", archivo: "autoevaluacion.json", sin_ia: true, titulo: "Casos nuevos" },
  { id: "entrega", tipo: "entrega", plantilla: "entrega.md" },
];

test("agrupa en arranque, un bloque por lectura con su chequeo, práctica y cierre", () => {
  const bloques = armarRecorrido(clase, 200, lector);
  assert.deepEqual(
    bloques.map((b) => [b.titulo, b.pasos.map((p) => p.paso.id)]),
    [
      ["Para arrancar", ["previa", "apertura"]],
      ["Bloque 1 · Decidir qué pérdida atender primero", ["lectura", "chequeo-1"]],
      ["Bloque 2 · Delimitar lo necesario para una tarea", ["lectura-2", "video", "chequeo-2"]],
      ["Para practicar", ["plan", "inventario", "error"]],
      ["Para cerrar", ["autoevaluacion", "entrega"]],
    ],
  );
});

test("cada paso dice su tema, no solo su tipo", () => {
  const pasos = armarRecorrido(clase, 200, lector).flatMap((b) => b.pasos);
  const por = Object.fromEntries(pasos.map((p) => [p.paso.id, `${p.tipo}: ${p.titulo}`]));
  assert.equal(por.previa, "Pregunta previa: Caso ficticio: dejaste el celular en un colectivo.");
  assert.equal(por.apertura, "Video: Un caso real");
  assert.equal(por.lectura, "Lectura: Decidir qué pérdida atender primero");
  assert.equal(por["chequeo-1"], "Chequeo: 3 preguntas sobre el bloque");
  assert.equal(por.plan, "Artículo: Su plan de seguridad");
  assert.equal(por.inventario, "Práctica: ¿De qué depende tu inventario?");
  assert.equal(por.autoevaluacion, "Autoevaluación: Casos nuevos");
  assert.equal(por.entrega, "Entrega: Qué cambió desde mi respuesta inicial");
});

test("un chequeo que se sumó después dice su título y cuántas preguntas tiene; los demás siguen igual", () => {
  for (const [idioma, titulo, cantidad, otro] of [["es", "Un caso más chico y una línea", "2 preguntas", "3 preguntas sobre el bloque"], ["en", "A smaller case and a line", "2 questions", "3 questions on the block"]]) {
    const t = crearTraductor(idioma, JSON.parse(readFileSync(new URL(`../site/src/textos/${idioma}.json`, import.meta.url), "utf8")));
    const sumado = clase.map((p) => (p.id === "chequeo-2" ? { ...p, titulo: `${titulo} (5 min)`, agregado: "1.1.0" } : p));
    const por = Object.fromEntries(armarRecorrido(sumado, 200, lector, t).flatMap((b) => b.pasos).map((p) => [p.paso.id, p]));
    assert.deepEqual([por["chequeo-2"].titulo, por["chequeo-2"].cantidad, por["chequeo-2"].minutos], [titulo, cantidad, 5]);
    assert.deepEqual([por["chequeo-1"].titulo, "cantidad" in por["chequeo-1"]], [otro, false]);
  }
  // También si no cierra un bloque: el segundo del bloque, uno del cierre o uno de antes de la primera lectura. Los que ya estaban, no.
  const suelto = (id, mas = {}) => ({ id, tipo: "autoevaluacion", titulo: `Caso ${id}`, archivo: "chequeo-1.json", ...mas }), nuevo = { agregado: "1.1.0" };
  const varios = armarRecorrido([suelto("previo", nuevo), clase[2], suelto("uno", nuevo), suelto("dos", nuevo), suelto("tres"), clase[8], suelto("cierre", nuevo)], 200, lector).flatMap((b) => b.pasos).filter((p) => p.paso.tipo === "autoevaluacion");
  assert.deepEqual(varios.map((p) => [p.titulo, p.cantidad]), [["Caso previo", "3 preguntas"], ["Caso uno", "3 preguntas"], ["Caso dos", "3 preguntas"], ["Caso tres", undefined], ["Caso cierre", "3 preguntas"]]);
  // Sin título propio, no hay otra cosa que decir.
  const [, , b] = armarRecorrido(clase.map((p) => (p.id === "chequeo-2" ? { ...p, agregado: "1.1.0" } : p)), 200, lector);
  assert.equal(b.pasos.at(-1).titulo, "2 preguntas sobre el bloque");
});

test("un título genérico igual al tipo se reemplaza por el del contenido", () => {
  const [b] = armarRecorrido([{ id: "lectura", tipo: "lectura", titulo: "Lectura", archivo: "lectura.md" }], 7, lector);
  assert.equal(b.pasos[0].titulo, "Decidir qué pérdida atender primero");
});

test("respeta los minutos declarados y reparte el resto entre lo estimado", () => {
  const pasos = armarRecorrido(clase, 200, lector).flatMap((b) => b.pasos);
  const min = Object.fromEntries(pasos.map((p) => [p.paso.id, p.minutos]));
  assert.equal(min.lectura, 7); // "(7 min)" del título
  assert.equal(min.inventario, 60); // suma de las secciones
  assert.equal(min.apertura, 4); // minutos de la ficha
  assert.equal(min.video, 4); // tramo 1:00 a 4:30
  const total = pasos.reduce((a, p) => a + p.minutos, 0);
  assert.ok(Math.abs(total - 200) <= 10, `total ${total}`);
});

test("si lo declarado ya supera los minutos de la clase, deja las estimaciones como están", () => {
  const pasos = armarRecorrido(clase, 10, lector).flatMap((b) => b.pasos);
  assert.equal(pasos.find((p) => p.paso.id === "previa").minutos, 5);
});

test("si lo estimado se pasa del total de la clase, lo achica para que coincida", () => {
  const pasos = armarRecorrido([clase[0], clase[2], clase.at(-1)], 17, lector).flatMap((b) => b.pasos);
  assert.deepEqual(pasos.map((p) => p.minutos), [2, 7, 8]); // 10 que sobran repartidos entre 5 y 20 estimados
});

test("los minutos del título del paso mandan, con «· N min» o con «(N min)»", () => {
  const pasos = [
    { id: "previa", tipo: "pregunta_previa", titulo: "En papel, sin ayuda · 5 min", texto: "Pensá." },
    { id: "lectura", tipo: "lectura", titulo: "Qué cambia de lugar · 9 min", archivo: "lectura.md" },
    { id: "chequeo", tipo: "autoevaluacion", titulo: "Sin mirar (3 min)", archivo: "chequeo-2.json" },
    { id: "practica", tipo: "practica", archivo: "practica.md" },
    { id: "final", tipo: "autoevaluacion", titulo: "Casos nuevos · 35 min", archivo: "autoevaluacion.json" },
    { id: "entrega", tipo: "entrega", titulo: "Lo que cambió · 30 min", plantilla: "entrega.md" },
    { id: "error", tipo: "error_plantado", archivo: "error.md" },
  ];
  const todos = armarRecorrido(pasos, 300, lector).flatMap((b) => b.pasos);
  const min = Object.fromEntries(todos.map((p) => [p.paso.id, p.minutos]));
  // Lo declarado no se estira; solo el error plantado, sin minutos, se estima y se lleva los 158 que sobran (redondeados).
  assert.deepEqual(min, { previa: 5, lectura: 9, chequeo: 3, practica: 60, final: 35, entrega: 30, error: 160 });
  const tit = Object.fromEntries(todos.map((p) => [p.paso.id, p.titulo]));
  assert.equal(tit.previa, "En papel, sin ayuda");
  assert.equal(tit.lectura, "Qué cambia de lugar");
  assert.equal(tit.final, "Casos nuevos");
  assert.equal(tit.entrega, "Lo que cambió");
});

test("un paso sin minutos en el título se sigue estimando", () => {
  const [b] = armarRecorrido([{ id: "previa", tipo: "pregunta_previa", titulo: "Sin tiempo", texto: "Pensá." }], 0, lector);
  assert.equal(b.pasos[0].minutos, 5);
  assert.equal(b.pasos[0].titulo, "Sin tiempo");
});

test("separa los minutos del título de un paso", () => {
  assert.deepEqual(minutosTitulo("Sin mirar · 3 min"), { titulo: "Sin mirar", minutos: 3 });
  assert.deepEqual(minutosTitulo("Monedas y sellos · 165 minutos"), { titulo: "Monedas y sellos", minutos: 165 });
  assert.deepEqual(minutosTitulo("Dos usos · sin apuntes, 3 min"), { titulo: "Dos usos · sin apuntes", minutos: 3 });
  assert.deepEqual(minutosTitulo("Sin apuntes (5 min)"), { titulo: "Sin apuntes", minutos: 5 });
  assert.deepEqual(minutosTitulo("Chequeo 1 · De memoria"), { titulo: "Chequeo 1 · De memoria", minutos: null });
  assert.deepEqual(minutosTitulo("Paso 3 · 10 minas"), { titulo: "Paso 3 · 10 minas", minutos: null });
});

test("lee título y minutos del Markdown", () => {
  assert.equal(tituloMd("# Hola (7 min)\n\ntexto"), "Hola");
  assert.equal(tituloMd("sin título"), null);
  assert.equal(minutosMd(archivos["practica.md"]), 60);
  assert.equal(minutosMd("# Sin tiempo\n## Tampoco"), null);
});

test("duracion y aprox escriben tiempos cortos", () => {
  assert.equal(duracion(7), "7 min");
  assert.equal(duracion(60), "1 h");
  assert.equal(duracion(160), "2 h 40 min");
  assert.equal(aprox(301), "5 h");
  assert.equal(aprox(283), "4 h 45 min");
});

// Un caso por duración, con el texto entero en cada idioma.
const T = Object.fromEntries(["es", "en"].map((i) => [i, crearTraductor(i, JSON.parse(readFileSync(new URL(`../site/src/textos/${i}.json`, import.meta.url), "utf8")))]));
for (const [min, es, en] of [
  [1, "alrededor de 1 minuto", "about 1 minute"],
  [30, "alrededor de 30 minutos", "about 30 minutes"],
  [45, "alrededor de 45 minutos", "about 45 minutes"],
  [59, "alrededor de 59 minutos", "about 59 minutes"],
  [60, "alrededor de 1 hora", "about 1 hour"],
  [61, "alrededor de 1 hora y 1 minuto", "about 1 hour 1 minute"],
  [75, "alrededor de 1 hora y 15 minutos", "about 1 hour 15 minutes"],
  [90, "alrededor de 1 hora y media", "about 1 hour 30 minutes"],
  [100, "alrededor de 1 hora y 40 minutos", "about 1 hour 40 minutes"],
  [120, "alrededor de 2 horas", "about 2 hours"],
  [150, "alrededor de 2 horas y media", "about 2 hours 30 minutes"],
]) test(`un desafío de ${min} minutos dice lo que declara, sin redondear`, () => assert.deepEqual([alrededor(min, T.es), alrededor(min, T.en)], [es, en]));

for (const [min, es, en] of [
  [45, "alrededor de 45 minutos", "about 45 minutes"],
  [60, "alrededor de 1 hora", "about 1 hour"],
  [74, "alrededor de 1 hora", "about 1 hour"],
  [75, "alrededor de 1 hora y media", "about 1 hour 30 minutes"],
  [105, "alrededor de 2 horas", "about 2 hours"],
  [207, "alrededor de 3 horas y media", "about 3 hours 30 minutes"],
  [250, "alrededor de 4 horas", "about 4 hours"],
  [277, "alrededor de 4 horas y media", "about 4 hours 30 minutes"],
  [293, "alrededor de 5 horas", "about 5 hours"],
  [629, "alrededor de 10 horas y media", "about 10 hours 30 minutes"],
]) test(`una clase de ${min} minutos va a la media hora más cercana`, () => assert.deepEqual([alrededorDeClase(min, T.es), alrededorDeClase(min, T.en)], [es, en]));

for (const [min, es, en] of [
  [1, "te queda alrededor de 1 min", "about 1 min left"],
  [4, "te quedan alrededor de 4 min", "about 4 min left"],
  [8, "te quedan alrededor de 8 min", "about 8 min left"],
  [12, "te quedan alrededor de 10 min", "about 10 min left"],
  [13, "te quedan alrededor de 15 min", "about 15 min left"],
  [55, "te quedan alrededor de 55 min", "about 55 min left"],
  [57, "te quedan alrededor de 55 min", "about 55 min left"],
  [58, "te queda alrededor de 1 h", "about 1 h left"],
  [60, "te queda alrededor de 1 h", "about 1 h left"],
  [62, "te queda alrededor de 1 h", "about 1 h left"],
  [63, "te quedan alrededor de 1 h 5 min", "about 1 h 5 min left"],
  [85, "te quedan alrededor de 1 h 25 min", "about 1 h 25 min left"],
  [120, "te quedan alrededor de 2 h", "about 2 h left"],
  [205, "te quedan alrededor de 3 h 25 min", "about 3 h 25 min left"],
]) test(`si a una clase le quedan ${min} minutos, lo dice al minuto hasta 10 y después de 5 en 5`, () => assert.deepEqual([quedan(min, 240, T.es), quedan(min, 240, T.en)], [es, en]));

for (const [min, es, en] of [
  [1, "te queda alrededor de 1 min", "about 1 min left"],
  [4, "te quedan alrededor de 4 min", "about 4 min left"],
  [12, "te quedan alrededor de 12 min", "about 12 min left"],
  [13, "te quedan alrededor de 13 min", "about 13 min left"],
  [60, "te queda alrededor de 1 h", "about 1 h left"],
  [63, "te quedan alrededor de 1 h 3 min", "about 1 h 3 min left"],
]) test(`si a una lectura le quedan ${min} minutos, lo dice al minuto`, () => assert.deepEqual([quedanDeLectura(min, T.es), quedanDeLectura(min, T.en)], [es, en]));

for (const [total, queda, es, en] of [
  [60, 63, "te queda alrededor de 1 h", "about 1 h left"], // la suma de los pasos redondeados pasa del total
  [55, 60, "te quedan alrededor de 55 min", "about 55 min left"],
  [85, 90, "te quedan alrededor de 1 h 25 min", "about 1 h 25 min left"],
  [205, 210, "te quedan alrededor de 3 h 25 min", "about 3 h 25 min left"],
  [13, 13, "te quedan alrededor de 13 min", "about 13 min left"], // de 5 en 5 daría 15
  // Se anuncian redondeadas hacia abajo: 1 hora, y 1 hora y media.
  [70, 70, "te queda alrededor de 1 h", "about 1 h left"],
  [70, 73, "te queda alrededor de 1 h", "about 1 h left"],
  [100, 100, "te quedan alrededor de 1 h 30 min", "about 1 h 30 min left"],
  [100, 104, "te quedan alrededor de 1 h 30 min", "about 1 h 30 min left"],
  [60, 45, "te quedan alrededor de 45 min", "about 45 min left"],
]) test(`a una clase de ${total} minutos con pasos que suman ${queda} no le queda más que su total`, () => assert.deepEqual([quedan(queda, total, T.es), quedan(queda, total, T.en)], [es, en]));

test("lo que queda de una clase nunca pasa de su total, ni sube al avanzar", () => {
  const min = (texto) => [...texto.matchAll(/(\d+) (h|min)/g)].reduce((a, [, n, u]) => a + n * (u === "h" ? 60 : 1), 0);
  const anunciado = (total) => [...alrededorDeClase(total, T.en).matchAll(/(\d+) (h|m)/g)].reduce((a, [, n, u]) => a + n * (u === "h" ? 60 : 1), 0);
  for (let total = 1; total <= 400; total++) {
    let antes = Infinity;
    for (let queda = total + 20; queda > 0; queda--) {
      const dice = min(quedan(queda, total, T.en));
      assert.ok(dice > 0 && dice <= total && dice <= anunciado(total) && dice <= antes, `${queda} de ${total}: ${dice}`);
      antes = dice;
    }
  }
});

test("los pasos de una clase de 60 minutos pueden sumar 63: igual queda 1 hora", () => {
  const pasos = [
    { id: "previa", tipo: "pregunta_previa" },
    { id: "lectura", tipo: "lectura", titulo: "Leer · 14 min", archivo: "l.md" },
    { id: "chequeo", tipo: "autoevaluacion", archivo: "c.json" },
    { id: "practica", tipo: "practica", archivo: "p.md" },
    { id: "error", tipo: "error_plantado", archivo: "e.md" },
    { id: "entrega", tipo: "entrega", plantilla: "t.md" },
  ];
  const suma = armarRecorrido(pasos, 60, { texto: () => "# Algo", preguntas: () => [{ tipo: "opcion" }, { tipo: "opcion" }], ficha: () => undefined }).reduce((a, b) => a + b.minutos, 0);
  assert.equal(suma, 63);
  assert.equal(quedan(suma, 60, T.es), "te queda alrededor de 1 h");
});
