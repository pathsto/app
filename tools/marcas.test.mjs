// Las marcas de niveles (tools/marcas.mjs, docs/formato.md): qué queda del texto con los niveles prendidos y apagados, y qué rechaza el validador.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { conTodoALaVista, erroresDeMarcas, erroresDeMarcasTraducidas, leerMarcas, segunNiveles } from "./marcas.mjs";
import { estructuraDeLista, partesDeCasos } from "./casos.mjs";
import { huellaDeCaso, huellaJson } from "./idiomas.mjs";
import { desafioSegun, erroresDeObjetivosParaProfundizar, erroresDeParrafos, tramoSegun } from "./niveles.mjs";
import { TOPE_VALIDADOR } from "./desafios.mjs";
import { DESAFIO, desafioConAsistente } from "./fixtures/desafio-asistente.mjs";
import { DEL_DESAFIO, ESCRITOS, instrucciones } from "./fixtures/instrucciones.mjs";
import { validarContenido } from "./validar.mjs";

process.env.BASES = join(import.meta.dirname, "ejemplo-base");
const tools = import.meta.dirname, EVALUACION = join(tools, "ejemplo-base/materias/leer/evaluacion");
const deEjemplo = (f) => readFileSync(join(EVALUACION, f), "utf8");

test("cada forma de marca, con los niveles prendidos y apagados, en castellano y en inglés", () => {
  for (const [marcado, prendido, apagado] of [
    // En un renglón.
    ["clase 5. <!-- con-niveles Para profundizar:--><!-- sin-niveles -->También:<!-- /sin-niveles --> 3.", "clase 5. Para profundizar: 3.", "clase 5. También: 3."],
    ["class 5. <!-- con-niveles For going deeper:--><!-- sin-niveles -->Also:<!-- /sin-niveles --> 3.", "class 5. For going deeper: 3.", "class 5. Also: 3."],
    ["<!-- con-niveles Para profundizar: la--><!-- sin-niveles -->La<!-- /sin-niveles --> clase 17", "Para profundizar: la clase 17", "La clase 17"],
    ["| 1 | 5; 14.<!-- con-niveles  Para profundizar:--> 1 |", "| 1 | 5; 14. Para profundizar: 1 |", "| 1 | 5; 14. 1 |"],
    ["uno <!-- con-niveles dos --> tres", "uno dos tres", "uno tres"],
    ["uno <!-- sin-niveles --> dos <!-- /sin-niveles --> tres", "uno tres", "uno dos tres"],
    ["uno<!-- con-niveles , dos-->.", "uno, dos.", "uno."],
    ["uno <!-- con-niveles dos-->", "uno dos", "uno"],
    ["uno <!-- con-niveles dos\ntres --> cuatro", "uno dos\ntres cuatro", "uno cuatro"],
    ["- <!-- con-niveles Uno.--> Dos.", "- Uno. Dos.", "- Dos."],
    ["  <!-- con-niveles Uno.--> Dos.", "  Uno. Dos.", "  Dos."],
    // Un corte de renglón de Markdown (dos espacios al final) queda.
    ["uno <!-- con-niveles dos-->  \ntres", "uno dos  \ntres", "uno  \ntres"],
    // En bloque.
    ["a\n\n<!-- con-niveles\n**b**\n-->\n\nc\n", "a\n\n**b**\n\nc\n", "a\n\nc\n"],
    ["a\n\n<!-- sin-niveles -->\n\nb\n\n<!-- /sin-niveles -->\n\nc\n", "a\n\nc\n", "a\n\nb\n\nc\n"],
    ["a\n<!-- con-niveles b -->\nc", "a\nb\nc", "a\nc"],
    ["<!-- con-niveles\n## b\n\nc\n-->\n\n## d\n", "## b\n\nc\n\n## d\n", "## d\n"],
    ["a\n\n<!-- con-niveles\nb\n-->\n<!-- sin-niveles -->\nc\n<!-- /sin-niveles -->\n\nd", "a\n\nb\n\nd", "a\n\nc\n\nd"],
    ["| a |\n<!-- con-niveles\n| b |\n-->\n| c |", "| a |\n| b |\n| c |", "| a |\n| c |"],
    ["a\r\n\r\n<!-- con-niveles\r\nb\r\n-->\r\n\r\nc", "a\n\nb\n\nc", "a\n\nc"],
    // En un bloque de código, donde el comentario se vería.
    ["```text\nUno.\n<!-- con-niveles\n- Dos.\n-->\n```", "```text\nUno.\n- Dos.\n```", "```text\nUno.\n```"],
  ]) {
    assert.deepEqual(leerMarcas(marcado).errores, [], marcado);
    assert.deepEqual([segunNiveles(marcado, true), segunNiveles(marcado, false)], [prendido, apagado], marcado);
  }
  assert.equal(conTodoALaVista("a <!-- con-niveles b--> <!-- sin-niveles -->c<!-- /sin-niveles --> d"), "a b c d");
});

test("un texto sin marcas queda igual, byte por byte, con los comentarios que tenga", () => {
  for (const x of ["", "a  b \r\n\r\n\r\nc\n", "- [ ] Una. <!-- c01 -->\n", "<!-- nota: con o sin niveles de ayuda -->\n", "Los dos niveles, con y sin red.", deEjemplo("casos.md")])
    for (const prendidos of [true, false]) assert.equal(segunNiveles(x, prendidos), x);
});

test("una marca mal puesta: el validador lo dice con su renglón y el armado se corta", () => {
  for (const [texto, que] of [
    ["a\n\n<!-- con-niveles b", /^renglón 3: a la marca le falta cerrarse con -->$/],
    ["a <!-- con-niveles b --!> c -->", /^renglón 1: la marca se cierra con --!>, y tiene que cerrarse con -->$/],
    ["<!-- sin-niveles -->a<!-- /sin-niveles --!>", /la marca se cierra con --!>/],
    ["<!-- con-niveles b\n\nc <!-- c01 -->", /^renglón 1: adentro de con-niveles hay otro comentario, o le falta cerrarse/],
    ["<!-- con-niveles -->", /^renglón 1: la marca con-niveles está vacía$/],
    ["<!-- con-niveles\n\n-->", /la marca con-niveles está vacía/],
    ["<!-- sin-niveles --> <!-- /sin-niveles -->", /la marca sin-niveles está vacía/],
    ["a\n<!-- sin-niveles -->b", /^renglón 2: a sin-niveles le falta su cierre/],
    ["a <!-- /sin-niveles -->", /se cierra un sin-niveles que no está abierto/],
    ["<!-- sin-niveles -->a<!-- sin-niveles -->b<!-- /sin-niveles -->", /hay un sin-niveles adentro de otro, abierto en el renglón 1/],
    ["<!-- sin-niveles -->a<!-- con-niveles b-->c<!-- /sin-niveles -->", /hay un con-niveles adentro de un sin-niveles/],
    ...["<!-- sin-niveles a -->", "<!-- /con-niveles -->", "<!-- con niveles a -->", "<!-- Con-niveles a -->", "<!-- con_niveles a -->", "<!-- con-niveles: a -->", "<!--\ncon-niveles a -->", "a <!-- con-nivelesDos.-->", "a <!-- sin-nivelesDos.-->"].map((x) => [x, /la marca está mal escrita: van <!-- con-niveles texto --> o/]),
    ["a <!- con-niveles b -->", /nombra con-niveles fuera de una marca, y se vería escrito/],
    ["<!-- con-niveles a-->\n\nb sin-niveles c", /^renglón 3: nombra sin-niveles fuera de una marca/],
  ]) {
    assert.match(erroresDeMarcas(texto)[0] ?? "", que, texto);
    for (const prendidos of [true, false]) assert.throws(() => segunNiveles(texto, prendidos, "x.md"), /^Error: x\.md: renglón/, texto);
    assert.equal(conTodoALaVista(texto), texto);
  }
  assert.deepEqual(erroresDeMarcas("<!-- con-niveles a-->"), ["con los niveles apagados queda vacío"]);
  assert.deepEqual(erroresDeMarcas("<!-- sin-niveles -->a<!-- /sin-niveles -->"), ["con los niveles prendidos queda vacío"]);
});

test("una marca bien escrita que dejaría restos a la vista: el validador lo dice y el armado se corta", () => {
  const FLECHA = /hay un --> suelto después de la marca con-niveles del renglón (\d+), que termina en el primero que encuentra\. Adentro de con-niveles no puede ir -->/;
  const VALLA = /la marca (con|sin)-niveles abre o cierra un bloque de código que no empieza y termina adentro de ella/, SOLO = /con los niveles (prendidos|apagados) el renglón queda vacío, con su viñeta/;
  const diagrama = "```mermaid\nflowchart LR\n  accTitle: Un pedido\n  A --> B\n```";
  for (const [texto, que, dato] of [
    ["Uno. <!-- con-niveles El dato va de entrada --> salida.--> Dos.", FLECHA, "1"],
    ["a\n\n<!-- con-niveles A-->>B -->\n\nc", FLECHA, "3"],
    ["Uno. <!-- con-niveles Dos.--> tres --!> cuatro", FLECHA, "1"],
    ["```text\na\n<!-- con-niveles\nentrada --> salida\n-->\nb\n```", FLECHA, "3"],
    [`a\n\n<!-- con-niveles\n${diagrama}\n-->\n\nc`, VALLA, "con"],
    [`a\n\n<!-- con-niveles\n${diagrama.replace("-->", "-->>")}\n-->\n\nc`, VALLA, "con"],
    ["```text\na\n<!-- sin-niveles -->\nb\n```\n<!-- /sin-niveles -->\nc", VALLA, "sin"],
    ["<!-- con-niveles\n```text\na\n-->\nb\n```", VALLA, "con"],
    ["- Uno.\n- <!-- con-niveles Dos.-->\n- Tres.", SOLO, "apagados"],
    ["1. Uno.\n2. <!-- sin-niveles -->Dos.<!-- /sin-niveles -->", SOLO, "prendidos"],
    ["a\n\n## <!-- con-niveles Título-->\n\nb", SOLO, "apagados"],
    ["> a\n> <!-- con-niveles b-->\n> c", SOLO, "apagados"],
    ["> - <!-- con-niveles b--> <!-- con-niveles c-->\n", SOLO, "apagados"],
  ]) {
    const errores = erroresDeMarcas(texto);
    assert.equal(errores.length, 1, `${texto}\n${errores.join("\n")}`);
    assert.equal(que.exec(errores[0])?.[1], dato, `${texto}\n${errores[0]}`);
    for (const prendidos of [true, false]) assert.throws(() => segunNiveles(texto, prendidos, "x.md"), /^Error: x\.md: renglón/, texto);
  }
  // Lo que se parece y vale: un diagrama afuera de las marcas o en un sin-niveles, una flecha antes de la marca, y la viñeta que dice algo en los dos modos o va entera adentro.
  for (const texto of [
    `a <!-- con-niveles b--> c\n\n${diagrama}\n`, `<!-- sin-niveles -->\n\n${diagrama}\n\n<!-- /sin-niveles -->\n\na\n`, "a --> b <!-- con-niveles c-->", "a <!-- con-niveles b--> c <!-- c01 -->",
    "- a\n- <!-- con-niveles Dos.--><!-- sin-niveles -->Tres.<!-- /sin-niveles -->", "- a\n<!-- con-niveles\n- b\n-->\n- c", "<!-- con-niveles\n```text\na\n```\n-->\nb", "~~~text\na\n<!-- con-niveles\nb\n-->\n~~~\nc", "a\n\n---\n\n<!-- con-niveles b-->",
  ]) assert.deepEqual(erroresDeMarcas(texto), [], texto);
});

test("validar-proyecto.md tiene su prompt en los dos modos", () => {
  const como = { que: "proyecto" }, prompt = (x) => `\`\`\`text\n${x}\n\`\`\``, lista = "\n\n- [ ] Una.\n";
  assert.deepEqual(erroresDeMarcas(`a\n\n<!-- con-niveles\n${prompt("Uno")}\n-->${lista}`, como), ["con los niveles apagados se queda sin el prompt: el bloque de código va afuera de la marca, o uno en cada modo"]);
  assert.match(erroresDeMarcas(`a\n\n<!-- sin-niveles -->\n${prompt("Uno")}\n<!-- /sin-niveles -->${lista}`, como).join(), /^con los niveles prendidos se queda sin el prompt/);
  assert.match(erroresDeMarcas(`a\n\n${prompt("<!-- con-niveles\nUno\n-->")}${lista}`, como).join(), /^con los niveles apagados se queda sin el prompt/);
  for (const x of [`${prompt("Uno\n<!-- con-niveles\nDos\n-->")}`, `<!-- con-niveles\n${prompt("Uno")}\n-->\n<!-- sin-niveles -->\n${prompt("Dos")}\n<!-- /sin-niveles -->`, "a <!-- con-niveles b-->"]) assert.deepEqual(erroresDeMarcas(`a\n\n${x}${lista}`, como), [], x);
});

test("en los casos, una marca va solo afuera: ni en el título, ni en el enunciado, ni en sus preguntas, ni en «Para comparar»", () => {
  const como = { que: "casos", ids: ["A", "A2"] }, md = deEjemplo("casos.md");
  const con = (busca, pone, texto = md) => { assert.ok(texto.includes(busca), busca); return texto.replace(busca, () => pone); };
  for (const marca of ["<!-- con-niveles x-->", "<!-- sin-niveles -->x<!-- /sin-niveles -->"]) {
    for (const busca of ["El aviso del gimnasio", "El gimnasio del barrio", "¿Qué dice el aviso de forma explícita?", "La hora de apertura"]) assert.match(erroresDeMarcas(con(busca, `${busca} ${marca}`), como).join(), /^hay una marca de niveles en el caso A, y su texto tiene que ser uno solo/, busca);
    assert.match(erroresDeMarcas(con("La duración de los préstamos", `${marca}La duración`), como).join(), /en el caso A2,/);
    assert.match(erroresDeMarcas(con("### Para comparar (A)\n", `${marca}\n\n### Para comparar (A)\n`), como).join(), /en el caso A,/);
    assert.match(erroresDeMarcas(con("\n---\n\n## Caso A2", `\n${marca}\n\n---\n\n## Caso A2`), como).join(), /en el caso A,/, "antes del ---, todavía es del caso");
    for (const [busca, pone] of [["Un caso y su variante.", `Un caso y su variante. ${marca}`], ["4. Otro día", `${marca}\n4. Otro día`], ["\n---\n\n## Caso A2", `\n---\n\n${marca}\n\n## Caso A2`], ["> Casos ficticios", `${marca}\n\n> Casos ficticios`]]) assert.deepEqual(erroresDeMarcas(con(busca, pone), como), [], busca);
  }
  assert.match(erroresDeMarcas(con("## Caso A2", "<!-- con-niveles\n## Caso A2").replace(/$/, "\n-->"), como).join(), /en el caso A2,/, "un caso entero adentro de una marca");
});

test("la huella de cada caso no cambia por las marcas de afuera, en ninguno de los dos modos", () => {
  const huellas = (texto) => partesDeCasos(texto, ["A", "A2"]).filter((b) => b.tipo === "caso").map((b) => [b.id, huellaDeCaso(b)]);
  for (const f of ["casos.md", "casos.en.md"]) {
    const antes = huellas(deEjemplo(f)), marcado = ESCRITOS[f].marcado(deEjemplo(f));
    assert.equal(antes.length, 2);
    assert.ok(leerMarcas(marcado).marcas.length >= 3);
    for (const x of [marcado, segunNiveles(marcado, true), segunNiveles(marcado, false)]) assert.deepEqual(huellas(x), antes, f);
  }
});

test("en una lista, una marca no va en una casilla ni cambia qué casillas son de cada criterio", () => {
  const md = deEjemplo("lista.md"), lista = { que: "lista" };
  for (const que of ["lista", "proyecto", undefined]) {
    assert.match(erroresDeMarcas("- [ ] Dije algo.<!-- con-niveles Es optativa.--> <!-- c01 -->\n", { que })[0], /^renglón 1: la marca con-niveles está en una casilla/);
    assert.match(erroresDeMarcas("- [ ] Dije algo\n  <!-- sin-niveles -->y más<!-- /sin-niveles -->.\n", { que })[0], /^renglón 2: la marca sin-niveles está en una casilla/, "lo que sigue a la casilla con sangría también es de ella");
  }
  for (const [busca, pone] of [
    ["Destacado:\n", "<!-- con-niveles\n- [ ] Una más.\n-->\n\nDestacado:\n"],
    ["Destacado:\n", "<!-- con-niveles\nDestacado:\n-->\n"],
    ["## 2. Verificar", "## 2. Verificar <!-- con-niveles más-->"],
    ["- [ ] Nombré", "<!-- con-niveles\nY además:\n-->\n- [ ] Nombré"],
  ]) assert.match(erroresDeMarcas(md.replace(busca, pone), lista).join(), /una marca de niveles cambia las casillas/, pone);
  assert.match(erroresDeMarcas("a\n\n<!-- con-niveles\n- [ ] b\n-->\n", { que: "proyecto" }).join(), /una marca de niveles cambia las casillas:/);
  // Una sección entera adentro de la marca, antes de los criterios: los criterios siguen siendo los mismos.
  const seccion = md.replace("## 1. ", "<!-- con-niveles\n## Antes\n\nLeé.\n-->\n\n## 1. ");
  assert.deepEqual(erroresDeMarcas(seccion, lista), []);
  assert.deepEqual([true, false].map((x) => estructuraDeLista(segunNiveles(seccion, x)).criterios.map((c) => c.seccion)), [[1, 2], [0, 1]]);
  // En el recuadro para copiar, «- [ ]» es texto.
  assert.deepEqual(erroresDeMarcas("```text\n- [ ] Una.<!-- con-niveles  Es optativa.-->\n```\n", { que: "proyecto" }), []);
});

test("la traducción lleva las mismas marcas, por tipo, por forma y por sección, en el mismo orden", () => {
  const es = "a <!-- con-niveles b-->\n\n## Uno\n\n<!-- con-niveles\nc\n-->\n\n## Dos\n\n<!-- sin-niveles -->d<!-- /sin-niveles --> e\n";
  const mal = (en) => erroresDeMarcasTraducidas(es, en, "lista.md").join();
  assert.equal(mal("---\noriginal: abc\n---\nA <!-- con-niveles B-->\n\n## One\n\n<!-- con-niveles\nC,\nlonger\n-->\n\n## Two\n\n<!-- sin-niveles -->D<!-- /sin-niveles --> E\n"), "");
  assert.match(mal(es.replace("<!-- con-niveles b-->", "")), /^no tiene las mismas marcas de niveles que lista\.md: la 1\.ª es con-niveles en bloque, en la sección 1 .*, y en el original es con-niveles dentro de un renglón, en el comienzo/);
  assert.match(mal(es.replace("<!-- sin-niveles -->d<!-- /sin-niveles -->", "")), /la 3\.ª falta, y en el original es sin-niveles dentro de un renglón, en la sección 2/);
  assert.match(mal(es.replace("<!-- sin-niveles -->d<!-- /sin-niveles -->", "<!-- con-niveles d-->")), /la 3\.ª es con-niveles/, "otro tipo");
  assert.match(mal(es.replace("<!-- con-niveles\nc\n-->\n\n## Dos\n", "## Dos\n\n<!-- con-niveles\nc\n-->\n")), /la 2\.ª es con-niveles en bloque, en la sección 2/, "la misma cantidad, en otra sección");
  assert.match(mal(es.replace("<!-- con-niveles\nc\n-->", "x <!-- con-niveles c-->")), /la 2\.ª es con-niveles dentro de un renglón/, "otra forma");
  assert.match(mal(`${es}<!-- con-niveles f-->\n`), /la 4\.ª es con-niveles en bloque.*y en el original no está/);
});

test("los párrafos de un tramo y los objetivos de un desafío, según los niveles", () => {
  const tramo = { id: "a", proyecto: "P", proyecto_con_niveles: "Más P.", evaluacion_sin_ia: "E", evaluacion_sin_ia_con_niveles: "Más E.", clases: [] };
  assert.deepEqual(tramoSegun(tramo, true), tramo);
  assert.deepEqual(tramoSegun(tramo, false), { id: "a", proyecto: "P", evaluacion_sin_ia: "E", clases: [] });
  const desafio = { objetivos: ["uno", "dos"], objetivos_para_profundizar: [2] };
  assert.deepEqual([desafioSegun(desafio, true), desafioSegun(desafio, false)], [desafio, { objetivos: ["uno", "dos"] }]);
  assert.deepEqual(erroresDeObjetivosParaProfundizar({ objetivos: ["uno", "dos"] }), []);
  assert.deepEqual(erroresDeObjetivosParaProfundizar(desafio), []);
  assert.deepEqual(erroresDeObjetivosParaProfundizar({ ...desafio, objetivos_para_profundizar: [1, 3, 1] }), ["objetivos_para_profundizar repite el objetivo 1", "objetivos_para_profundizar nombra el objetivo 3, y el desafío tiene 2"]);
  for (const campo of ["proyecto", "evaluacion_sin_ia"]) {
    const con = { [campo]: "x", [`${campo}_con_niveles`]: "y" };
    assert.deepEqual(erroresDeParrafos(con, "t.json", [{ ruta: "t.en.json", datos: { [`${campo}_con_niveles`]: "z" } }]), []);
    assert.deepEqual(erroresDeParrafos(con, "t.json", [{ ruta: "t.en.json", datos: {} }]), [`t.en.json: le falta "${campo}_con_niveles", que está en t.json`]);
    assert.deepEqual(erroresDeParrafos({}, "t.json", [{ ruta: "t.en.json", datos: con }]), [`t.json: le falta "${campo}_con_niveles", que está en t.en.json`]);
    assert.deepEqual(erroresDeParrafos({ [`${campo}_con_niveles`]: "y" }, "t.json", []), [`t.json: tiene "${campo}_con_niveles" y le falta "${campo}": ese párrafo se muestra debajo`]);
  }
});

/** El contenido con marcas en todos los lugares (tools/fixtures/instrucciones.mjs), cambiado por «cambiar». → los errores del camino y de la base. */
function validar(t, cambiar = () => {}, prendidos = false) {
  const tmp = mkdtempSync(join(tmpdir(), "instrucciones-"));
  t.after(() => rmSync(tmp, { recursive: true }));
  const { camino, base } = instrucciones(tmp);
  const x = { camino, base, leer: join(base, "materias/leer"), desafio: join(camino, DESAFIO) };
  cambiar(x);
  const bases = [{ dir: base, repo: "ejemplo/base-ficticia", base: JSON.parse(readFileSync(join(base, "base.json"), "utf8")) }];
  return [validarContenido(base, undefined, [], true, {}), validarContenido(camino, undefined, bases, true, { niveles: prendidos })].reduce((a, r) => ({ errores: [...a.errores, ...r.errores], avisos: [...a.avisos, ...r.avisos] }), { errores: [], avisos: [] });
}
const agregar = (ruta, texto) => writeFileSync(ruta, `${existsSync(ruta) ? readFileSync(ruta, "utf8") : ""}\n${texto}\n`);
const cambiarJson = (ruta, fn) => { const x = JSON.parse(readFileSync(ruta, "utf8")); fn(x); writeFileSync(ruta, JSON.stringify(x)); };

test("los textos de prueba quedan como están escritos a mano en cada modo", () => {
  for (const [f, { marcado, prendido, apagado }] of Object.entries(ESCRITOS)) {
    const texto = f === "promesas.md" ? readFileSync(join(tools, "ejemplo-base/materias/leer/desafios/01-contar-promesas/consigna.md"), "utf8") : deEjemplo(f);
    assert.deepEqual([segunNiveles(marcado(texto), true), segunNiveles(marcado(texto), false)], [prendido(texto), apagado(texto)], f);
  }
  for (const [f, [marcado, prendido, apagado]] of Object.entries(DEL_DESAFIO)) for (const i of [0, 1]) assert.deepEqual([segunNiveles(marcado[i], true), segunNiveles(marcado[i], false)], [prendido[i], apagado[i]], f);
});

test("el validador acepta las marcas en todos sus lugares, con los niveles prendidos y apagados", (t) => {
  for (const prendidos of [false, true]) {
    const { errores, avisos } = validar(t, undefined, prendidos);
    assert.deepEqual(errores, []);
    assert.ok(!avisos.some((a) => /marca|con_niveles|profundizar/.test(a)), avisos.join("\n"));
  }
});

test("el validador revisa las marcas de cada archivo y de su traducción", (t) => {
  const MAL = "<!-- con-niveles", deLeer = ["casos", "lista", "examinador", "validar-proyecto"].map((f) => ["leer", `evaluacion/${f}`]), deDesafio = ["consigna", "comparar", "validador"].map((f) => ["desafio", f]);
  for (const [donde, f] of [...deLeer, ...deDesafio, ["leer", "desafios/01-contar-promesas/consigna"]]) {
    for (const idioma of ["", ".en"]) {
      const ruta = `${f}${idioma}.md`, con = (texto) => validar(t, (x) => agregar(join(x[donde], ruta), texto)).errores.filter((e) => e.includes(ruta)).join("\n");
      if (ruta.includes("promesas") && idioma) continue; // el ejemplo no lo tiene traducido
      assert.match(con(MAL), /: renglón \d+: a la marca le falta cerrarse/, ruta);
      if (idioma) assert.match(con("<!-- con-niveles b-->"), /no tiene las mismas marcas de niveles que .*\.md: la \d+\.ª es con-niveles en bloque.*y en el original no está$/, ruta);
    }
  }
});

test("una marca donde no se resuelve es un error, y en un README, un aviso", (t) => {
  const MARCA = "<!-- con-niveles Para profundizar.-->", NO_VA = /las marcas de niveles van solo en la evaluación/;
  const clase = "tramos/contar/clases/01-contar-renglones";
  for (const f of [`${clase}/lectura.md`, `${clase}/lectura.en.md`, "INICIO.md", "INICIO.en.md", "tramos/contar/notas.md"]) for (const marca of [MARCA, "<!-- sin-niveles -->x<!-- /sin-niveles -->", "a con-niveles b"]) {
    const { errores } = validar(t, (x) => agregar(join(x.camino, f), marca));
    assert.deepEqual(errores.filter((e) => NO_VA.test(e)).map((e) => e.endsWith("siempre") && e.includes(`${f}: `)), [true], f);
  }
  assert.match(validar(t, (x) => cambiarJson(join(x.camino, "tramos/contar/tramo.json"), (m) => { m.objetivo += MARCA; })).errores.join("\n"), /contar\/tramo\.json: las marcas de niveles van solo/);
  assert.match(validar(t, (x) => agregar(join(x.leer, "desafios/01-contar-promesas/rubrica.md"), MARCA)).errores.join("\n"), /rubrica\.md: las marcas/);
  const { errores, avisos } = validar(t, (x) => agregar(join(x.leer, "evaluacion/README.md"), MARCA));
  assert.deepEqual([errores, avisos.filter((a) => NO_VA.test(a)).length], [[], 1]);
});

test("los campos nuevos en el validador: números que existen y sin repetir, y los párrafos en los dos idiomas", (t) => {
  const objetivos = (xs) => validar(t, (x) => cambiarJson(join(x.desafio, "desafio.json"), (d) => { d.objetivos_para_profundizar = xs; })).errores.join("\n");
  assert.equal(objetivos([1, 2]), "");
  assert.match(objetivos([1, 1]), /desafio\.json: objetivos_para_profundizar repite el objetivo 1$/m);
  assert.match(objetivos([3]), /desafio\.json: objetivos_para_profundizar nombra el objetivo 3, y el desafío tiene 2$/m);
  for (const xs of [[], [0], [1.5], ["1"]]) assert.match(objetivos(xs), /desafio\.json\/objetivos_para_profundizar/, JSON.stringify(xs));
  // Son números: no van en la traducción, ni la dejan vieja.
  const { avisos } = validar(t, (x) => cambiarJson(join(x.desafio, "desafio.en.json"), (d) => { d.objetivos_para_profundizar = [1]; }));
  assert.match(avisos.join("\n"), /desafio\.en\.json: objetivos_para_profundizar no es un texto que se traduzca/);
  const datos = { titulo: "a", objetivos: ["b"] };
  assert.equal(huellaJson("desafio", { ...datos, objetivos_para_profundizar: [1] }), huellaJson("desafio", datos));
  for (const campo of ["proyecto_con_niveles", "evaluacion_sin_ia_con_niveles"]) assert.match(validar(t, (x) => cambiarJson(join(x.leer, "materia.en.json"), (m) => { delete m[campo]; })).errores.join("\n"), new RegExp(`materia\\.en\\.json: le falta "${campo}"`));
});

test("el tope de validador.md se mide en cada versión, sin las marcas, y los enlaces y las imágenes de una marca se revisan", (t) => {
  const con = (texto, f = "validador.md") => { const tmp = mkdtempSync(join(tmpdir(), "instrucciones-")); t.after(() => rmSync(tmp, { recursive: true })); const x = desafioConAsistente(tmp); x.texto(f, texto, texto); return validarContenido(tmp).errores.map((e) => e.split("/").at(-1)); };
  const relleno = (n) => "á".repeat(n);
  assert.deepEqual(con(`a\n<!-- con-niveles\n${relleno(TOPE_VALIDADOR - 3)}\n-->\n`), []);
  assert.match(con(`a\n<!-- con-niveles\n${relleno(TOPE_VALIDADOR)}\n-->\n`).join(), /validador\.md: tiene 25003 caracteres con los niveles prendidos, y el tope es 25000/);
  assert.match(con(`${relleno(TOPE_VALIDADOR - 5)} <!-- sin-niveles -->${relleno(50)}<!-- /sin-niveles -->\n`).join(), /validador\.md: tiene 25047 caracteres con los niveles apagados, y el tope es 25000/);
  // Las dos versiones entran y lo escrito, con las marcas y las dos a la vez, no: vale.
  const [medio, otro] = [relleno(TOPE_VALIDADOR - 100), relleno(90)];
  assert.deepEqual(con(`${medio}<!-- con-niveles ${otro}--><!-- sin-niveles -->${otro}<!-- /sin-niveles -->\n`), []);
  assert.match(con("a <!-- con-niveles [b](papeles.txt)-->").join(), /validador\.md: tiene un enlace relativo \(papeles\.txt\)/);
  assert.match(con("a <!-- con-niveles [b](no-esta.md)-->", "consigna.md").join(), /enlaza a no-esta\.md, que no existe/);
  assert.match(con("a <!-- con-niveles ![](foto.webp)-->", "consigna.md").join(), /no tiene texto alternativo/);
});

test("una marca en un título: cambia su texto, y los títulos son los mismos en los dos modos", () => {
  const md = "# Comparar\n\n## 4. La página<!-- con-niveles  (para profundizar)-->\n\nUno.\n";
  assert.equal(segunNiveles(md, true), "# Comparar\n\n## 4. La página (para profundizar)\n\nUno.\n");
  assert.equal(segunNiveles(md, false), "# Comparar\n\n## 4. La página\n\nUno.\n");
});
