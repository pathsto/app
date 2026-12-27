import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { estructuraDeLista, sinIds } from "./casos.mjs";
import { huellaMd } from "./idiomas.mjs";
import { validarContenido } from "./validar.mjs";
import { entradaDe, erroresDeHistoria, huellaDeCasilla, idsDeAntes, revisarVersiones, sumarVersion } from "./versiones.mjs";
import { comparar, escribirPosiciones, versionar } from "./versionar-evaluacion.mjs";

const LISTA = "# Lista\n\n## 1. Contar\n\nLogrado:\n\n- [ ] Conté. <!-- c01 -->\n- [ ] Dije cuántos. <!-- c02 -->\n\nDestacado:\n\n- [ ] Comprobé. <!-- c03 -->\n\n## 2. Explicar\n\n- [ ] Expliqué. <!-- c04 -->\n";
const pregunta = (id, mas) => ({ id, tipo: "opcion", enunciado: "¿?", opciones: ["Verdadero", "Falso", "No sé"], correcta: 0, explicacion: "Sí.", ...mas });
const BANCO = { preguntas: ["vf-uno-1", "vf-uno-2", "vf-dos-1", "vf-dos-2"].map((id) => pregunta(id)) };
const EV = {
  carpeta: "evaluacion", lista: "lista.md", casos: { archivo: "casos.md", pares: [{ caso: "A", variante: "A2" }] },
  verdadero_falso: { archivo: "vf.json", por_criterio: 1, aprueba: 2, minimo_por_criterio: 1, criterios: [{ prefijo: "vf-uno", nombre: "Uno", clases: [1] }, { prefijo: "vf-dos", nombre: "Dos", clases: [2, 3] }] },
};
const con = (cambio) => ({ ...structuredClone(EV), ...cambio });
const versionada = (ev, lista = LISTA, banco = BANCO) => ({ ...ev, lista_posiciones: sumarVersion(ev.lista_posiciones, entradaDe(ev, lista, banco)) });
const revisar = (ev, lista = LISTA, banco = BANCO, traducciones = []) => revisarVersiones(ev, lista, banco, { ruta: "tramo.json", rutaLista: "lista.md", traducciones });

test("los ids de las casillas: se leen, no se muestran y no dejan vieja la traducción", () => {
  const { casillas, criterios } = estructuraDeLista(LISTA);
  assert.deepEqual(casillas.map((c) => c.id), ["c01", "c02", "c03", "c04"]);
  assert.deepEqual(casillas.map((c) => c.texto), ["Conté.", "Dije cuántos.", "Comprobé.", "Expliqué."]);
  assert.deepEqual(criterios.map((c) => [c.logrado, c.destacado]), [[[0, 1], [2]], [[3], []]]);
  const limpia = sinIds(LISTA);
  assert.doesNotMatch(limpia, /<!--/);
  assert.equal(huellaMd(LISTA), huellaMd(limpia));
  assert.equal(huellaMd(LISTA.replaceAll("\n", "\r\n")), huellaMd(limpia), "también con CRLF");
  assert.equal(sinIds("Texto <!-- c01 -->\n- [ ] Una <!-- nota -->"), "Texto <!-- c01 -->\n- [ ] Una <!-- nota -->", "solo los ids de una casilla");
  assert.notEqual(huellaMd(LISTA), huellaMd(LISTA.replace("Conté.", "Conté todo.")));
});

test("qué suma versión y qué no", () => {
  const v1 = versionada(con({}));
  assert.deepEqual(v1.lista_posiciones, {
    sin_version: "1",
    versiones: [{ version: "1", ids: ["c01", "c02", "c03", "c04"], criterios: [{ logrado: ["c01", "c02"], destacado: ["c03"] }, { logrado: ["c04"], destacado: [] }], esenciales: [1, 2], pares: [{ caso: "A", variante: "A2" }], prueba: { total: 2, aprueba: 2, minimo_por_criterio: 1, criterios: ["vf-uno", "vf-dos"], clases: [1, 2, 3] } }],
  });
  const cuantas = (ev, lista, banco) => versionada({ ...v1, ...ev }, lista, banco).lista_posiciones.versiones.length;
  assert.equal(cuantas({}), 1);
  assert.equal(cuantas({}, LISTA.replace("Conté.", "Conté todo.")), 1, "un retoque de texto");
  assert.equal(cuantas({ esenciales: [2, 1] }), 1, "los mismos esenciales, escritos");
  const vf = (cambio) => ({ verdadero_falso: { ...EV.verdadero_falso, ...cambio } });
  for (const [dice, ...cambio] of [
    ["otra casilla", {}, `${LISTA}- [ ] Otra. <!-- c05 -->\n`],
    ["otro orden", {}, LISTA.replace("c01", "x").replace("c02", "c01").replace("x", "c02")],
    ["una de logrado a destacado", {}, LISTA.replace("- [ ] Dije cuántos. <!-- c02 -->\n", "").replace("- [ ] Comprobé.", "- [ ] Dije cuántos. <!-- c02 -->\n- [ ] Comprobé.")],
    ["los esenciales", { esenciales: [1] }],
    ["los pares", { casos: { archivo: "casos.md", pares: [{ caso: "B", variante: "B2" }] } }],
    ["las clases", { clases: [1, 2] }],
    ["el puntaje", vf({ aprueba: 1 })],
    ["el mínimo", vf({ minimo_por_criterio: 0 })],
    ["el total", vf({ por_criterio: 2, aprueba: 2 })],
    ["una casilla para profundizar", { lista_profundizar: { casillas: [{ id: "c03", huella: huellaDeCasilla("Comprobé.") }] } }],
  ]) assert.equal(cuantas(...cambio), 2, dice);
  // Un cambio de nivel de las preguntas que altera lo que mide la prueba suma versión, aunque el puntaje sea el mismo.
  const niveles = (...profundas) => ({ preguntas: BANCO.preguntas.map((q) => ({ ...q, nivel: profundas.includes(q.id) ? "profundizar" : "esencial" })) });
  assert.equal(cuantas({}, LISTA, niveles("vf-dos-1")), 1, "el criterio todavía tiene una esencial");
  const sinDos = versionada(v1, LISTA, niveles("vf-dos-1", "vf-dos-2")).lista_posiciones.versiones;
  assert.equal(sinDos.length, 2);
  assert.deepEqual(sinDos.map((v) => v.prueba), [
    { total: 2, aprueba: 2, minimo_por_criterio: 1, criterios: ["vf-uno", "vf-dos"], clases: [1, 2, 3] },
    { total: 2, aprueba: 2, minimo_por_criterio: 1, criterios: ["vf-uno"], sorteados: 2, clases: [1] },
  ]);
  assert.equal(versionada({ ...v1, clases: [1, 2] }).lista_posiciones.sin_version, "1", "la de los intentos que no la dicen no cambia");
});

test("una versión dice si nombraba todas las clases del plan, y de cuántos criterios sortea", () => {
  const entrada = (clases, plan) => entradaDe(con(clases ? { clases } : {}), LISTA, BANCO, { plan });
  assert.deepEqual([entrada([3, 1, 2], [1, 2, 3]).clases, entrada([3, 1, 2], [1, 2, 3]).entero], [[1, 2, 3], true]);
  assert.equal(entrada([1, 2], [1, 2, 3]).entero, undefined);
  assert.equal(entrada(undefined, [1, 2, 3]).entero, undefined);
  // El plan crece y la evaluación no: ya no cubre el tramo entero, y es otra versión.
  const v1 = sumarVersion(undefined, entrada([1, 2, 3], [1, 2, 3]));
  assert.equal(sumarVersion(v1, entrada([1, 2, 3], [1, 2, 3])), v1);
  assert.deepEqual(sumarVersion(v1, entrada([1, 2, 3], [1, 2, 3, 4])).versiones.map((v) => v.entero), [true, undefined]);
  const sinDos = { preguntas: BANCO.preguntas.map((q) => ({ ...q, nivel: q.id.startsWith("vf-dos") ? "profundizar" : "esencial" })) };
  assert.equal(entradaDe(con({}), LISTA, sinDos).prueba.sorteados, 2);
  assert.equal(entradaDe(con({}), LISTA, BANCO).prueba.sorteados, undefined);
});

test("los errores de los ids, las marcas y las versiones", () => {
  const bien = versionada(con({})), profunda = (id, texto) => ({ lista_profundizar: { casillas: [{ id, huella: huellaDeCasilla(texto) }] } });
  assert.deepEqual(revisar(bien, LISTA, BANCO, [{ ruta: "lista.en.md", texto: LISTA.replace("Conté", "I counted") }]), { errores: [], avisos: [] });
  assert.match(revisar(EV, sinIds(LISTA)).avisos.join(), /^lista\.md: sus casillas no tienen id;/);
  assert.match(revisar(EV).avisos.join(), /la lista tiene ids y falta lista_posiciones/);
  assert.deepEqual(revisar(versionada(con(profunda("c03", "Comprobé.")))).errores, []);
  const vieja = (cambiar) => { const ev = structuredClone(versionada({ ...bien, clases: [1, 2] })); cambiar(ev.lista_posiciones); return ev; };
  for (const [ev, lista, error, traducciones] of [
    [bien, sinIds(LISTA), /^lista\.md: sus casillas no tienen id, y tramo\.json tiene lista_posiciones$/],
    [con(profunda("c03", "Comprobé.")), sinIds(LISTA), /no tienen id, y tramo\.json nombra algunas en lista_profundizar$/],
    [bien, LISTA.replace(" <!-- c02 -->", ""), /le falta el id a la casilla 2;/],
    [bien, LISTA.replace("c02", "c01"), /repite el id c01$/],
    [bien, LISTA, /^lista\.en\.md: sus casillas no tienen los mismos ids/, [{ ruta: "lista.en.md", texto: LISTA.replace("c02", "c05") }]],
    [bien, LISTA, /^lista\.en\.md: sus casillas no tienen los mismos ids/, [{ ruta: "lista.en.md", texto: sinIds(LISTA) }]],
    [{ ...bien, ...profunda("c09", "x") }, LISTA, /nombra la casilla c09, que no está en la lista$/],
    [{ ...bien, ...profunda("c03", "Otro.") }, LISTA, /la casilla c03 cambió desde que se marcó/],
    [{ ...bien, ...profunda("c04", "Expliqué.") }, LISTA, /el criterio 2 se queda sin casillas esenciales de «Logrado»$/],
    [{ ...bien, clases: [1, 2] }, LISTA, /no dice cómo es la evaluación de hoy/],
    [vieja((p) => { p.sin_version = "9"; }), LISTA, /sin_version nombra la versión 9, que no existe$/],
    [vieja((p) => { p.versiones[1].version = "3"; }), LISTA, /tiene la versión 3 en el lugar de la 2$/],
    [vieja((p) => { p.versiones[0].criterios[0].logrado = ["c99"]; }), LISTA, /la versión 1 usa la casilla c99, que no está en sus ids$/],
    [vieja((p) => { p.versiones[0].esenciales = [5]; }), LISTA, /la versión 1 marca como esencial el criterio 5, que no tiene$/],
  ]) {
    const { errores } = revisar(ev, lista, BANCO, traducciones);
    assert.equal(errores.length, 1, `${error}: ${errores.join("\n")}`);
    assert.match(errores[0], error);
  }
  // Una casilla retirada no vuelve con el mismo id.
  const sin = LISTA.replace("- [ ] Comprobé. <!-- c03 -->\n", "");
  const vuelve = versionada(versionada(bien, sin), LISTA);
  assert.match(revisar(vuelve).errores.join(), /^tramo\.json: la versión 3 reutiliza c03, que se había retirado; va un id nuevo$/);
});

test("una versión publicada no cambia ni se borra", () => {
  const uno = versionada(con({})).lista_posiciones, dos = versionada({ ...con({ clases: [1, 2] }), lista_posiciones: uno }).lista_posiciones;
  assert.deepEqual(erroresDeHistoria(undefined, uno, "t"), []);
  assert.deepEqual(erroresDeHistoria(uno, dos, "t"), []);
  const cambiada = structuredClone(dos);
  cambiada.versiones[0].prueba.aprueba = 1;
  assert.match(erroresDeHistoria(uno, cambiada, "t").join(), /la versión 1 ya está publicada y cambió/);
  assert.match(erroresDeHistoria(dos, uno, "t").join(), /la versión 2 ya está publicada y se borró/);
  assert.match(erroresDeHistoria(uno, undefined, "t").join(), /se borró lista_posiciones/);
  assert.match(erroresDeHistoria(dos, { ...dos, sin_version: "2" }, "t").join(), /sin_version pasó de 1 a 2/);
});

test("los ids de una lista vieja salen del texto, y un retoque se confirma", () => {
  const vieja = "## 1. Contar\n\n- [ ] Conté.\n- [ ] Dije cuántos eran.\n";
  assert.deepEqual(idsDeAntes(vieja, LISTA), { ids: ["c01", null], dudas: [{ posicion: 2, antes: "Dije cuántos eran.", hoy: "Dije cuántos.", id: "c02" }] });
  assert.deepEqual(idsDeAntes(vieja, LISTA, ["c02"]), { ids: ["c01", "c02"], dudas: [] });
  assert.deepEqual(idsDeAntes("## 1\n\n- [ ] Dije cuántos.\n- [ ] Conté.\n", LISTA).ids, ["c02", "c01"], "movidas, sin confirmar nada");
  assert.deepEqual(idsDeAntes("## 1\n\n- [ ] Dije cuántos.\n- [ ] Otra.\n", LISTA, ["c02"]).dudas.map((d) => d.id), [null], "la de su lugar ya es otra");
  // La que ya no está lleva un id que no usó nadie.
  assert.deepEqual(idsDeAntes("## 1\n\n- [ ] Dije cuántos.\n- [ ] Otra.\n", LISTA, [], [2]), { ids: ["c02", "c05"], dudas: [] });
});

test("el comando: escribe la primera, la de antes, la nueva, y compara", (t) => {
  const repo = mkdtempSync(join(tmpdir(), "gufa-versiones-")), tramo = join(repo, "tramos/contar"), dir = join(tramo, "evaluacion");
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  mkdirSync(dir, { recursive: true });
  const git = (...args) => execFileSync("git", ["-C", repo, "-c", "user.name=P", "-c", "user.email=p@example.org", "-c", "commit.gpgsign=false", ...args], { encoding: "utf8" }).trim();
  const guardar = () => { git("add", "-A"); git("commit", "-qm", "ficticio"); return git("rev-parse", "HEAD"); };
  const ruta = join(tramo, "tramo.json"), leer = () => JSON.parse(readFileSync(ruta, "utf8"));
  const tramoCon = (ev) => writeFileSync(ruta, `{\n  "id": "contar", "nota": "\\"lista\\": \\"x.md\\"",\n  "evaluacion": ${JSON.stringify(ev, null, 2).replaceAll("\n", "\n  ")}\n}\n`);
  git("init", "-q");
  tramoCon(con({ clases: [1] }));
  writeFileSync(join(dir, "vf.json"), JSON.stringify(BANCO));
  writeFileSync(join(dir, "lista.md"), "## 1. Contar\n\n- [ ] Conté.\n- [ ] Dije cuántos eran.\n");
  const viejo = guardar();
  assert.throws(() => versionar(tramo), /le falta el id a la casilla 1, 2$/);
  writeFileSync(join(dir, "lista.md"), LISTA);
  tramoCon(EV);
  const antes = readFileSync(ruta, "utf8");
  assert.throws(() => versionar(tramo, { antes: viejo }), /--misma c02\n\nposición 2, hoy c02\n {2}antes: Dije cuántos eran\.\n {2}hoy: {3}Dije cuántos\./);
  assert.equal(readFileSync(ruta, "utf8"), antes, "con dudas no escribe");
  const p = versionar(tramo, { antes: viejo, misma: ["c02"] });
  assert.deepEqual([p.sin_version, p.versiones.map((v) => [v.version, v.ids, v.clases])], ["2", [["1", ["c01", "c02"], [1]], ["2", ["c01", "c02", "c03", "c04"], undefined]]]);
  const { lista_posiciones, ...resto } = leer().evaluacion;
  assert.deepEqual([lista_posiciones, resto], [p, EV]);
  assert.ok(readFileSync(ruta, "utf8").startsWith(antes.slice(0, antes.indexOf('"lista": "lista.md"'))), "no toca lo demás");
  assert.equal(versionar(tramo), null, "sin cambios no escribe");
  const publicado = guardar();
  assert.deepEqual(comparar(repo, publicado), []);
  tramoCon({ ...leer().evaluacion, clases: [1, 2] });
  assert.deepEqual(versionar(tramo).versiones.map((v) => v.version), ["1", "2", "3"]);
  assert.deepEqual(comparar(repo, publicado), []);
  const datos = leer();
  datos.evaluacion.lista_posiciones.versiones[1].pares = [];
  writeFileSync(ruta, JSON.stringify(datos));
  assert.deepEqual(comparar(repo, publicado), ["tramos/contar/tramo.json: la versión 2 ya está publicada y cambió; un cambio va en una versión nueva"]);
  assert.throws(() => comparar(repo, "no-existe"));
  // Lo que podría dar bien sin haber comparado: por un enlace, con los nombres cambiados, sin el archivo o en otra carpeta.
  const enlace = `${repo}-enlace`;
  symlinkSync(repo, enlace);
  t.after(() => rmSync(enlace));
  assert.equal(comparar(enlace, publicado).length, 1, "por un enlace");
  assert.throws(() => comparar(tramo, publicado), /no es la carpeta de un repo/);
  renameSync(join(repo, "tramos"), join(repo, "materias"));
  renameSync(join(repo, "materias/contar/tramo.json"), join(repo, "materias/contar/materia.json"));
  assert.deepEqual(comparar(repo, publicado), ["materias/contar/materia.json: la versión 2 ya está publicada y cambió; un cambio va en una versión nueva"]);
  // En aquel commit estaba con los dos nombres: valen las versiones del archivo nuevo.
  cpSync(join(repo, "materias/contar"), join(repo, "tramos/contar"), { recursive: true });
  renameSync(join(repo, "tramos/contar/materia.json"), join(repo, "tramos/contar/tramo.json"));
  writeFileSync(join(repo, "materias/contar/materia.json"), JSON.stringify({ evaluacion: {} }));
  const conDos = guardar(), nuevo = join(repo, "tramos/contar/tramo.json"), bien = readFileSync(nuevo, "utf8");
  assert.deepEqual(comparar(repo, conDos), []);
  writeFileSync(nuevo, JSON.stringify({ evaluacion: {} }));
  assert.match(comparar(repo, conDos).join(), /se borró lista_posiciones/);
  writeFileSync(join(repo, "materias/contar/materia.json"), bien);
  rmSync(join(repo, "tramos"), { recursive: true });
  renameSync(join(repo, "materias/contar/materia.json"), join(repo, "materias/contar/otro.json"));
  assert.deepEqual(comparar(repo, publicado), ["materias/contar: falta tramo.json, y tenía versiones publicadas"]);
  renameSync(join(repo, "materias"), join(repo, "tramos"));
  // Con --antes, también por un enlace. Una lista con un id repetido no se escribe.
  tramoCon(EV);
  assert.equal(versionar(join(enlace, "tramos/contar"), { antes: viejo, misma: ["c02"] }).versiones.length, 2);
  tramoCon(EV);
  writeFileSync(join(dir, "lista.md"), LISTA.replace("c02", "c01"));
  assert.throws(() => versionar(tramo), /repite el id c01$/);
  assert.deepEqual(JSON.parse(escribirPosiciones(JSON.stringify(datos), p)).evaluacion.lista_posiciones, p, "también en un solo renglón");
});

test("el validador revisa los ids y las versiones de una base", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "gufa-versiones-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cpSync(join(import.meta.dirname, "ejemplo-base"), dir, { recursive: true });
  const lista = join(dir, "materias/leer/evaluacion/lista.md"), errores = () => validarContenido(dir).errores.filter((e) => /casilla|lista_posiciones/.test(e));
  assert.deepEqual(errores(), []);
  writeFileSync(lista, readFileSync(lista, "utf8").replace("- [ ] Nombré algo que el aviso da por supuesto.", "$& <!-- c01 -->"));
  assert.match(errores().join(), /lista\.md: le falta el id a la casilla 1, 3, 4, 5/);
});

test("el comando y el validador miran el mismo plan: con todas las clases nombradas, sumar una pide otra versión", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "gufa-versiones-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cpSync(join(import.meta.dirname, "ejemplo-base"), dir, { recursive: true });
  const tramo = join(dir, "materias/leer"), ruta = join(tramo, "materia.json"), errores = () => validarContenido(dir).errores.filter((e) => /lista_posiciones/.test(e));
  for (const lista of ["lista.md", "lista.en.md"].map((x) => join(tramo, "evaluacion", x))) {
    let n = 0;
    writeFileSync(lista, readFileSync(lista, "utf8").replace(/^- \[ \] .*$/gm, (x) => `${x} <!-- c0${++n} -->`));
  }
  const editar = (cambiar) => { const m = JSON.parse(readFileSync(ruta, "utf8")); cambiar(m); writeFileSync(ruta, JSON.stringify(m)); };
  editar((m) => { m.evaluacion.clases = m.clases.map((c) => c.numero); });
  assert.deepEqual(versionar(tramo).versiones.map((v) => v.entero), [true]);
  assert.deepEqual(errores(), []);
  editar((m) => { m.clases.push({ ...m.clases.at(-1), numero: m.clases.length + 1, carpeta: undefined }); });
  assert.match(errores().join(), /no dice cómo es la evaluación de hoy.*las clases del plan/);
  assert.deepEqual(versionar(tramo).versiones.map((v) => v.entero), [true, undefined]);
  assert.deepEqual(errores(), []);
});
