// El control de las ampliaciones de una evaluación (tools/ampliaciones.mjs) y las dos fechas de programas-historicos.json
// (tools/programa-historico.mjs). Los contenidos son inventados. docs/evaluacion.md, «Ampliar una evaluación».
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { ampliaciones, erroresDeProgramas, revisarAmpliaciones, revisarTramo } from "./ampliaciones.mjs";
import { raiz } from "./carrera.mjs";
import { AMBITO, ampliarConVersiones, caminoConAgentes, HASTA_7, LAS_15, TRAMO } from "./fixtures/seguridad-agentes.mjs";
import { conEfectiva, conProvisoria } from "./programa-historico.mjs";
import { versionar } from "./versionar-evaluacion.mjs";

const hasta = (n, desde = 1) => Array.from({ length: n - desde + 1 }, (_, i) => desde + i), DIA = (n) => `2026-12-${String(n).padStart(2, "0")}T12:00:00Z`;
const AHORA = Date.parse(DIA(27)), PLAN = hasta(15);
/** El mapa de versiones con esas clases (null, el tramo entero). */
const mapa = (sin_version, ...clases) => ({ ...(clases.at(-1) ? { clases: clases.at(-1) } : {}), lista_posiciones: { sin_version, versiones: clases.map((c, i) => ({ version: String(i + 1), ...(c ? { clases: c } : {}) })) } });
const entrada = (de, a, evaluadas, mas = {}) => ({ de, a, ambito: "c", hasta: DIA(20), evaluadas, clases: {}, ...mas });
const revisar = (ev, datos = {}, { clave = "c/t", caminos = ["c"], plan = PLAN } = {}) => revisarTramo({ ruta: "tramo.json", clave, ev, plan, caminos }, datos);
const pasa = (r, avisos = []) => { assert.deepEqual([r.errores, r.sinRegistro], [[], []]); assert.equal(r.avisos.length, avisos.length, r.avisos.join("\n")); avisos.forEach((x, i) => assert.match(r.avisos[i], x)); };
const falla = (r, ...que) => { const todos = [...r.errores, ...r.sinRegistro]; assert.equal(todos.length, que.length, todos.join("\n")); que.forEach((x, i) => assert.match(todos[i], x)); };

test("Introducción a la seguridad: el primer mapa con su ampliación de antes pasa, con un aviso y sin fecha", () => {
  pasa(revisar(mapa("2", HASTA_7, null)), [/la ampliación de la versión 1 \(clases 1, 2, 3, 4, 5, 6, 7\) a la 2 se toma como historial/]);
  // Lo que venga después sí es nuevo: acá no se amplía nada, porque ya cubría todo.
  pasa(revisar(mapa("2", HASTA_7, null, null)), [/historial/]);
});

test("Seguridad de agentes: ya publicada, sin mapa y con el primero pasa; un primer mapa no puede esconder una ampliación", () => {
  const reales = JSON.parse(readFileSync(join(raiz, "programas-historicos.json"), "utf8")), suyo = { clave: "ciberseguridad/seguridad-agentes", caminos: ["ciberseguridad"] };
  pasa(revisar({ clases: HASTA_7 }, reales, suyo));
  pasa(revisar(mapa("1", HASTA_7), reales, suyo));
  // sin_version dice que la ampliada ya estaba publicada, y no es cierto.
  for (const sin of ["1", "2"]) falla(revisar(mapa(sin, HASTA_7, LAS_15), reales, suyo), /falta en programas-historicos\.json la ampliación de la versión 1 .* a la 2, en ciberseguridad/);
  // Ni sin el mapa, ni con uno que no nombra la publicada.
  for (const clases of [LAS_15, undefined]) falla(revisar(clases ? { clases } : {}, reales, suyo), /la evaluación publicada cubre las clases 1, 2, 3, 4, 5, 6, 7 y esta, /);
  falla(revisar(mapa("1", LAS_15), reales, suyo), /ninguna versión del mapa dice esas/);
  assert.deepEqual(erroresDeProgramas(reales), []);
});

test("una evaluación parcial nueva, sin mapa ni registro: no se publica, y mientras se escribe es un aviso", () => {
  const r = revisar({ clases: HASTA_7 });
  assert.deepEqual([r.errores, r.avisos, r.sinRegistro.length], [[], [], 1]);
  assert.match(r.sinRegistro[0], /cubre algunas clases .* no tiene el mapa de versiones .* ni está en «publicadas»/);
  pasa(revisar(mapa("1", HASTA_7)));
  // Las que cubren todo, digan o no sus clases, no tienen nada que perder.
  for (const ev of [{}, { clases: PLAN }]) pasa(revisar(ev));
});

test("sumar un mapa, o una versión con otra cosa y las mismas clases, no es ampliar", () => {
  pasa(revisar(mapa("1", null)));
  pasa(revisar(mapa("1", HASTA_7, HASTA_7)));
  pasa(revisar(mapa("1", hasta(10), HASTA_7)));
  // Nombraba todas las clases y el plan creció: cubría el tramo entero, y esa aprobación no depende de esto.
  const entero = mapa("1", PLAN, hasta(16));
  entero.lista_posiciones.versiones[0].entero = true;
  pasa(revisar(entero, {}, { plan: hasta(16) }));
  assert.equal(ampliaciones(entero.lista_posiciones.versiones, hasta(16), true).length, 1, "salvo donde se exige que las diga siempre");
});

test("una ampliación nueva pide su entrada en cada camino, por sus versiones de origen y de destino", () => {
  const ev = mapa("1", HASTA_7, hasta(10)), bien = [entrada("1", "2", HASTA_7)], dos = { caminos: ["a", "b"] };
  falla(revisar(ev, {}, dos), /en a y en b\. Va antes de publicarla, con una fecha provisoria/);
  falla(revisar(ev, { "a/t": bien }, dos), /la 2, en b\./);
  pasa(revisar(ev, { "a/t": bien, "b/t": bien }, dos));
  for (const otra of [entrada("2", "3", HASTA_7), entrada("1", "3", HASTA_7), entrada("1", "2", hasta(6)), { ...entrada("1", "2", HASTA_7), de: undefined }]) falla(revisar(ev, { "c/t": [otra] }), /y no es ninguna de su mapa ni la que sigue: hay que borrarla/, /falta en programas-historicos/);
  pasa(revisar(ev, { "c/t": [{ ...bien[0], provisoria: true }] }), [/en c tiene una fecha provisoria \(2026-12-20T12:00:00Z\)/]);
  // Una base sola no sabe quién pide el tramo: alcanza con que la app conozca la ampliación.
  falla(revisar(ev, {}, { caminos: null }), /en cada camino que lo pide/);
  pasa(revisar(ev, { "a/t": bien }, { caminos: null }));
  // De 7 a 10 y de 10 a 15: cada una con la suya. La primera sirve para lo que cubría 7, y no hace falta otra de 1 a 3.
  const tres = mapa("1", HASTA_7, hasta(10), LAS_15);
  falla(revisar(tres, { "c/t": bien }), /de la versión 2 .* a la 3/);
  pasa(revisar(tres, { "c/t": [...bien, entrada("2", "3", hasta(10))] }));
  // Dos parciales que se amplían a la vez: una entrada para cada una.
  assert.deepEqual(ampliaciones(mapa("1", HASTA_7, hasta(5), hasta(10)).lista_posiciones.versiones, PLAN).map((t) => [t.de, t.a, t.evaluadas.length]), [["1", "3", 7], ["2", "3", 5]]);
});

test("volver a la cobertura anterior se puede; ampliar otra vez las mismas clases, no", () => {
  const una = { "c/t": [entrada("1", "2", HASTA_7)] };
  pasa(revisar(mapa("1", HASTA_7, LAS_15, HASTA_7), una));
  const otra = [...una["c/t"], entrada("3", "4", HASTA_7, { hasta: DIA(24) })];
  for (const datos of [una, { "c/t": otra }]) falla(revisar(mapa("1", HASTA_7, LAS_15, HASTA_7, LAS_15), datos), /no se puede publicar: esas clases ya se habían ampliado en la versión 2 y se volvió atrás/);
  // También si la primera es historial, que no tiene fecha.
  falla(revisar(mapa("2", HASTA_7, LAS_15, HASTA_7, LAS_15), { "c/t": otra.slice(1) }), /no se puede publicar/);
  // Con otras clases no se confunden.
  pasa(revisar(mapa("1", HASTA_7, LAS_15, hasta(8), LAS_15), { "c/t": [...una["c/t"], entrada("3", "4", hasta(8))] }));
});

test("una entrada que no es de ninguna ampliación del mapa es un error, y la que espera a la próxima no", () => {
  const siete = mapa("1", HASTA_7), espera = entrada("1", "2", HASTA_7, { provisoria: true });
  pasa(revisar(siete, { "c/t": [espera] }));
  // Se registró 1 a 2, y antes de ampliar salió una versión 2 con las mismas clases: la ampliación es 2 a 3.
  const cambio = mapa("1", HASTA_7, HASTA_7), ampliada = mapa("1", HASTA_7, HASTA_7, LAS_15), suya = entrada("2", "3", HASTA_7);
  falla(revisar(cambio, { "c/t": [espera] }), /la ampliación de la versión 1 a la 2 .*, y no es ninguna de su mapa ni la que sigue/);
  pasa(revisar(cambio, { "c/t": [suya] }));
  for (const mas of [{}, { provisoria: true }]) falla(revisar(ampliada, { "c/t": [{ ...espera, provisoria: undefined, ...mas }, suya] }), /de la versión 1 a la 2 .* hay que borrarla/);
  pasa(revisar(ampliada, { "c/t": [suya] }));
  // Con la base sola también, si es de un tramo suyo. La de otro con el mismo id no se mira.
  falla(revisar(cambio, { "x/t": [espera] }, { caminos: null }), /tiene en x\/t la ampliación de la versión 1 a la 2 .*hay que borrarla .* Va en la app, antes de publicar esto/);
  pasa(revisar(cambio, { "x/t": [{ ...espera, ambito: "otra" }] }, { caminos: null }));
  // Con los caminos a la vista, una que dice ser de otro lado es un error: la base sola no la vería.
  falla(revisar(siete, { "c/t": [{ ...espera, ambito: "otra" }] }), /de un tramo de otra, y es de c/);
  for (const ev of [siete, mapa("1", HASTA_7, LAS_15)]) pasa(revisar(ev, { "x/t": [espera] }, { caminos: null }));
  // La de otro camino, si acá no se lo ve, no se mira. Sin mapa no hay de qué ser.
  pasa(revisar(cambio, { "x/t": [espera] }));
  falla(revisar({ lista: "lista.md" }, { "c/t": [espera] }), /no es ninguna de su mapa/);
  // La que ya nombraba todas puede esperar a una clase nueva, donde se exige que las diga siempre.
  const suyo = { clave: "ciberseguridad/seguridad-agentes", caminos: ["ciberseguridad"] };
  pasa(revisar(mapa("1", LAS_15), { "ciberseguridad/seguridad-agentes": [entrada("1", "2", LAS_15, { ambito: "ciberseguridad" })] }, suyo));
});

test("la que espera tiene que decir lo que el tramo pide hoy", () => {
  const con = (clases, hoy) => revisarTramo({ ruta: "tramo.json", clave: "c/t", ev: mapa("1", [1, 2]), plan: [1, 2, 3, 4], caminos: ["c"], pide: (c, evaluadas, alReves) => (alReves ? { 3: ["a"], 4: ["a"] } : hoy) }, { "c/t": [entrada("1", "2", [1, 2], { clases })] });
  pasa(con({ 4: ["b", "a"], 3: [] }, { 3: [], 4: ["a", "b"] }));
  for (const [dice, hoy] of [[{ 3: [] }, { 3: ["a"] }], [{ 3: ["a"] }, { 3: ["b"] }], [{ 3: ["a"] }, { 3: ["a"], 4: [] }]]) falla(con(dice, hoy), /lo que pide hoy el tramo ya no es lo que dice: hay que borrarla y, si todavía se va a ampliar, registrarla de nuevo/);
  // Si la diferencia es solo por los niveles, puede ser que se esté validando el camino sin ellos.
  pasa(con({ 3: ["a"], 4: ["a"] }, { 3: ["a"] }), [/con los niveles al revés .* registrarla de nuevo, con --con-niveles$/]);
});

test("un camino nuevo que suma un tramo ya ampliado: el error dice de dónde sale su entrada", () => {
  const ev = mapa("1", HASTA_7, LAS_15);
  falla(revisar(ev, { "a/t": [entrada("1", "2", HASTA_7)] }, { caminos: ["a", "b"] }), /en b\. .* Si es un camino nuevo, va la misma entrada que tiene a, con su fecha$/);
  // Un tramo de la base que ningún camino pide no tiene a quién quitarle nada.
  pasa(revisar(ev, {}, { caminos: [] }));
});

test("programas-historicos.json: lo que le falta a una entrada, y una repetida", () => {
  const bien = entrada("1", "2", [1]);
  assert.deepEqual(erroresDeProgramas({ "$comentario": "x", publicadas: { "c/t": [1] }, "c/t": [bien] }), []);
  for (const mal of [{ de: undefined }, { a: undefined }, { ambito: undefined }, { evaluadas: [] }, { hasta: "ayer" }]) assert.match(erroresDeProgramas({ "c/t": [{ ...bien, ...mal }] })[0], /le falta de, a, ambito, evaluadas o hasta/);
  assert.match(erroresDeProgramas({ "c/t": [bien, { ...bien, hasta: DIA(21) }] })[0], /está dos veces/);
  for (const clases of [undefined, null, [], { x: ["a"] }, { 3: "a" }, { 3: [1] }]) assert.match(erroresDeProgramas({ "c/t": [{ ...bien, clases }] })[0], /le falta clases/);
  assert.match(erroresDeProgramas({ publicadas: { "c/t": ["1"] } })[0], /van los números/);
});

test("las dos fechas: la provisoria va antes de ampliar, y la efectiva pide el sitio que la publicó", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "gufa-ampliar-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const clave = `${AMBITO}/${TRAMO}`, tramo = join(dir, "tramos", TRAMO), errores = (datos) => revisarAmpliaciones([{ dir }], [], [], false, datos);
  caminoConAgentes(dir, HASTA_7);
  assert.throws(() => conProvisoria({}, clave, tramo, DIA(20), { ahora: AHORA }), /no tiene versiones/);
  // El fixture suma el mapa y amplía en un paso: la entrada sale de una copia con el mapa y sin ampliar.
  const antes = join(dir, "antes");
  mkdirSync(antes);
  caminoConAgentes(join(antes, "c"), HASTA_7);
  ampliarConVersiones(join(antes, "c"), HASTA_7);
  const suyo = join(antes, "c/tramos", TRAMO), otros = { "$comentario": "x", "otro/t": [entrada("1", "2", [1])] };
  assert.throws(() => conProvisoria({}, clave, suyo, DIA(28), { ahora: AHORA }), /--provisoria no puede ser una fecha futura/);
  assert.throws(() => conProvisoria({}, clave, suyo, "2026-12-20", { ahora: AHORA }), /fecha con hora/);
  const con = conProvisoria(otros, clave, suyo, DIA(20), { ahora: AHORA }), [e] = con[clave];
  assert.deepEqual([e.de, e.a, e.hasta, e.provisoria, e.evaluadas, Object.keys(e.clases).map(Number)], ["1", "2", DIA(20), true, HASTA_7, hasta(15, 8)]);
  assert.deepEqual({ ...con, [clave]: undefined }, { ...otros, [clave]: undefined }, "lo demás no cambia");
  assert.throws(() => conProvisoria(con, clave, suyo, DIA(21), { ahora: AHORA }), /ya tiene la ampliación de la versión 1 a la 2/);

  ampliarConVersiones(dir, LAS_15);
  assert.match(errores({}).errores[0], /falta en programas-historicos\.json/);
  assert.deepEqual([errores(con).errores, errores(con).avisos.length], [[], 1]);

  const sha = "a".repeat(40), sitio = { publicado: { repos: { "o/c": sha }, armado: DIA(22) }, repo: "o/c", commit: sha, ahora: AHORA };
  const lista = conEfectiva(con, clave, tramo, DIA(23), sitio);
  assert.deepEqual(lista[clave], [{ de: "1", a: "2", ambito: AMBITO, hasta: DIA(23), evaluadas: HASTA_7, clases: e.clases }]);
  assert.deepEqual(errores(lista), { errores: [], avisos: [] });
  for (const [mas, fecha, error] of [
    [{ commit: "b".repeat(40) }, DIA(23), /el sitio salió con el commit a+ de o\/c, y la carpeta está en b+/],
    [{ repo: "o/otro" }, DIA(23), /no dice con qué commit de o\/otro/],
    [{ publicado: {} }, DIA(23), /no dice con qué commit/],
    [{ publicado: { repos: { "o/c": sha } } }, DIA(23), /no dice cuándo se armó/],
    [{}, DIA(21), /el sitio se armó .*, después de/],
    [{ publicado: { repos: { "o/c": sha }, armado: DIA(18) } }, DIA(19), /no puede ser anterior a la provisoria/],
    [{}, DIA(28), /no puede ser una fecha futura/],
  ]) assert.throws(() => conEfectiva(con, clave, tramo, fecha, { ...sitio, ...mas }), error);
  assert.throws(() => conEfectiva(con, clave, suyo, DIA(23), sitio), /no tiene una fecha provisoria para ninguna versión del mapa/, "la carpeta sin ampliar");
  assert.throws(() => conEfectiva(lista, clave, tramo, DIA(24), sitio), /no tiene una fecha provisoria/, "una sola vez");
});

test("el validador corta la publicación, y --borrador la deja en aviso solo por el mapa que falta", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "gufa-ampliar-")), datos = join(dir, "programas.json"), c = join(dir, "c");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  caminoConAgentes(c, HASTA_7, "otro");
  const correr = (...args) => {
    const env = { ...process.env, BASES: join(raiz, "tools/ejemplo-base"), CAPSULAS: "", ATAJOS: "", PROGRAMAS_HISTORICOS: datos };
    try { return [0, execFileSync(process.execPath, [join(raiz, "tools/validar.mjs"), ...args, c], { env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })]; } catch (e) { return [e.status, e.stderr]; }
  };
  writeFileSync(datos, "{}");
  const [codigo, dice] = correr();
  assert.equal(codigo, 1);
  assert.match(dice, /error: .*no tiene el mapa de versiones/);
  assert.equal(correr("--borrador")[0], 0);
  ampliarConVersiones(c, LAS_15);
  assert.match(correr("--borrador")[1], /error: .*falta en programas-historicos\.json/, "una ampliación sin su entrada no es un borrador");
  writeFileSync(datos, JSON.stringify({ [`otro/${TRAMO}`]: [entrada("1", "2", HASTA_7, { ambito: "otro" })] }));
  assert.equal(correr()[0], 0);
});

test("los tres pasos con el comando, sobre un repo de Git", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "gufa-ampliar-")), c = join(dir, "c"), tramo = join(c, "tramos", TRAMO), datos = join(dir, "programas.json"), version = join(dir, "version.json");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", ["-C", c, "-c", "user.name=Prueba", "-c", "user.email=prueba@example.org", "-c", "commit.gpgsign=false", ...args], { encoding: "utf8" }).trim();
  const comando = (...args) => {
    try { return execFileSync(process.execPath, [join(raiz, "tools/programa-historico.mjs"), tramo, "--camino", AMBITO, ...args], { env: { ...process.env, PROGRAMAS_HISTORICOS: datos }, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); } catch (e) { return `error ${e.status}: ${e.stderr}`; }
  };
  const guardar = () => { git("add", "-A"); git("commit", "-qm", "ficticio"); return git("rev-parse", "HEAD"); };
  const entradas = () => JSON.parse(readFileSync(datos, "utf8"))[`${AMBITO}/${TRAMO}`], hace = (min) => new Date(Date.now() - min * 60_000).toISOString();
  writeFileSync(datos, "{}");
  caminoConAgentes(c, HASTA_7);
  git("init", "-q");
  ampliarConVersiones(c, HASTA_7);
  guardar();
  const segura = hace(30), sale = hace(5);
  for (const mal of [[], ["--provisoria", segura, "--efectiva", sale], ["--efectiva", sale]]) assert.match(comando(...mal), /^error 2: Uso:/);
  assert.match(comando("--provisoria", segura), /de la versión 1 a la 2: evaluaba 1, 2, 3, 4, 5, 6, 7 y pedía además 8, .* Fecha provisoria/);
  assert.deepEqual(entradas().map((e) => [e.hasta, e.provisoria]), [[segura, true]]);
  // La ampliación, en otro commit. Hasta que el sitio salga con ese, no hay fecha efectiva.
  const plan = JSON.parse(readFileSync(join(tramo, "tramo.json"), "utf8"));
  plan.evaluacion.clases = LAS_15;
  writeFileSync(join(tramo, "tramo.json"), JSON.stringify(plan));
  versionar(tramo);
  assert.match(comando("--efectiva", sale, "--publicado", datos), /^error 1: .* tiene cambios sin guardar en Git/);
  const antes = git("rev-parse", "HEAD"), commit = guardar(), { repo } = JSON.parse(readFileSync(join(c, "camino.json"), "utf8"));
  const publicar = (sha) => writeFileSync(version, JSON.stringify({ app: "x", repos: { [repo]: sha }, armado: hace(10) }));
  publicar(antes);
  assert.match(comando("--efectiva", sale, "--publicado", version), /^error 1: el sitio salió con el commit/);
  // El camino puede nombrar su repo como antes (caminos.json, «antes»); version.json dice siempre el de ahora.
  const { repo: vigente, antes: [viejo] } = conAntes();
  writeFileSync(join(c, "camino.json"), JSON.stringify({ ...JSON.parse(readFileSync(join(c, "camino.json"), "utf8")), repo: viejo }));
  const ahora = guardar(), sinCerrar = readFileSync(datos, "utf8");
  writeFileSync(version, JSON.stringify({ app: "x", repos: { [vigente]: ahora }, armado: hace(10) }));
  assert.match(comando("--efectiva", sale, "--publicado", version), /Fecha efectiva/);
  writeFileSync(datos, sinCerrar);
  git("reset", "-q", "--hard", commit);
  publicar(commit);
  assert.match(comando("--efectiva", sale, "--publicado", version), /Fecha efectiva/);
  assert.deepEqual(entradas().map((e) => [e.hasta, e.provisoria]), [[sale, undefined]]);
});

/** Una línea de caminos.json que acepta un nombre anterior. */
const conAntes = () => Object.values(JSON.parse(readFileSync(join(raiz, "caminos.json"), "utf8"))).filter(Array.isArray).flat().find((x) => x?.antes?.length);

/** Un tramo con esas clases evaluadas por versión; el mapa, escrito a mano. */
function escribirMapa(tramo, ...clases) {
  const ruta = join(tramo, "tramo.json"), m = JSON.parse(readFileSync(ruta, "utf8")), { versiones: [una], ...resto } = m.evaluacion.lista_posiciones;
  m.evaluacion.clases = clases.at(-1);
  m.evaluacion.lista_posiciones = { ...resto, versiones: clases.map((c, i) => ({ ...una, version: String(i + 1), clases: c })) };
  writeFileSync(ruta, JSON.stringify(m));
}

test("la fecha efectiva se puede poner aunque ya haya salido otra versión, y se elige cuál", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "gufa-ampliar-")), tramo = join(dir, "tramos", TRAMO), clave = `${AMBITO}/${TRAMO}`, sha = "a".repeat(40);
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  caminoConAgentes(dir, HASTA_7);
  ampliarConVersiones(dir, HASTA_7);
  const sitio = { publicado: { repos: { "o/c": sha }, armado: DIA(22) }, repo: "o/c", commit: sha, ahora: AHORA }, fechas = (x) => x[clave].map((e) => [e.a, e.provisoria ?? false]);
  const una = conProvisoria({}, clave, tramo, DIA(20), { ahora: AHORA });
  // Después de ampliar salió la 3, con las mismas clases o de vuelta en las de antes.
  for (const tres of [LAS_15, hasta(10), HASTA_7]) {
    escribirMapa(tramo, HASTA_7, hasta(10), tres);
    assert.deepEqual(fechas(conEfectiva(una, clave, tramo, DIA(23), sitio)), [["2", false]]);
  }
  assert.throws(() => conProvisoria(una, clave, tramo, DIA(23), { ahora: AHORA }), /ya se ampliaron una vez y se volvió atrás/);
  // Dos ampliaciones sin cerrar: hay que decir cuál.
  escribirMapa(tramo, HASTA_7, hasta(10));
  const dos = conProvisoria(una, clave, tramo, DIA(21), { ahora: AHORA });
  escribirMapa(tramo, HASTA_7, hasta(10), LAS_15);
  assert.throws(() => conEfectiva(dos, clave, tramo, DIA(23), sitio), /para las versiones 2 y 3: va --a/);
  assert.deepEqual(fechas(conEfectiva(dos, clave, tramo, DIA(23), { ...sitio, a: "2" })), [["2", false], ["3", true]]);
  assert.throws(() => conEfectiva(dos, clave, tramo, DIA(23), { ...sitio, a: "4" }), /para la versión 4/);
  // Dos parciales que se amplían a la vez: salen las dos entradas juntas, y el validador las toma.
  escribirMapa(tramo, HASTA_7, hasta(5));
  const juntas = conProvisoria({}, clave, tramo, DIA(20), { ahora: AHORA });
  assert.deepEqual(juntas[clave].map((e) => [e.de, e.a, Object.keys(e.clases).length]), [["1", "3", 8], ["2", "3", 10]]);
  assert.deepEqual(revisarAmpliaciones([{ dir }], [], [], false, juntas), { errores: [], avisos: [] });
});

test("con clases sin publicar se puede ampliar: la entrada las deja vacías y nadie queda aprobado por ella", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "gufa-ampliar-")), tramo = join(dir, "tramos", TRAMO), clave = `${AMBITO}/${TRAMO}`, ruta = join(tramo, "tramo.json");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  caminoConAgentes(dir, HASTA_7);
  ampliarConVersiones(dir, HASTA_7);
  const m = JSON.parse(readFileSync(ruta, "utf8")), carpeta = m.clases[14].carpeta;
  delete m.clases[14].carpeta;
  writeFileSync(ruta, JSON.stringify(m));
  const datos = conProvisoria({}, clave, tramo, DIA(20), { ahora: AHORA }), revisa = () => revisarAmpliaciones([{ dir }], [], [], false, datos);
  assert.deepEqual([datos[clave][0].clases[15], datos[clave][0].clases[14].length > 0], [[], true]);
  assert.deepEqual(revisa(), { errores: [], avisos: [] });
  // Si se publica antes de ampliar, hay que registrar de nuevo.
  m.clases[14].carpeta = carpeta;
  writeFileSync(ruta, JSON.stringify(m));
  assert.match(revisa().errores.join(), /lo que pide hoy el tramo ya no es lo que dice/);
  escribirMapa(tramo, HASTA_7, hasta(8));
  assert.deepEqual([revisa().errores, revisa().avisos.length], [[], 1]);
});

test("en un camino con los niveles prendidos, la entrada va sin las clases para profundizar", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "gufa-ampliar-")), tramo = join(dir, "tramos", TRAMO), clave = `${AMBITO}/${TRAMO}`, ruta = join(tramo, "tramo.json"), programas = join(dir, "programas.json");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  caminoConAgentes(dir, HASTA_7);
  ampliarConVersiones(dir, HASTA_7);
  const m = JSON.parse(readFileSync(ruta, "utf8"));
  for (const c of m.clases) c.nivel = c.numero === 15 ? "profundizar" : "esencial";
  m.niveles = "marcados";
  writeFileSync(ruta, JSON.stringify(m));
  const contar = join(dir, "tramos/contar/tramo.json");
  writeFileSync(contar, JSON.stringify({ ...JSON.parse(readFileSync(contar, "utf8")), niveles: "sin-cambios" }));
  const [con, sin] = [true, false].map((conNiveles) => conProvisoria({}, clave, tramo, DIA(20), { ahora: AHORA, conNiveles })), avisos = (niveles, datos) => { const r = revisarAmpliaciones([{ dir, niveles }], [], [], false, datos); assert.deepEqual(r.errores, []); return r.avisos; };
  assert.deepEqual([avisos(true, con), avisos(false, sin)], [[], []]);
  assert.match(avisos(true, sin).join(), /registrarla de nuevo, con --con-niveles$/);
  assert.match(avisos(false, con).join(), /registrarla de nuevo, sin --con-niveles$/);
  // El validador le pasa los niveles.
  writeFileSync(programas, JSON.stringify(sin));
  for (const [args, si] of [[[], false], [["--con-niveles"], true]]) {
    const r = spawnSync(process.execPath, [join(raiz, "tools/validar.mjs"), ...args, dir], { env: { ...process.env, BASES: join(raiz, "tools/ejemplo-base"), CAPSULAS: "", ATAJOS: "", PROGRAMAS_HISTORICOS: programas }, encoding: "utf8" });
    assert.equal(/con los niveles al revés/.test(r.stderr), si, r.stderr);
  }
  // Una que nombra todas, donde no se exige, no necesita entrada.
  escribirMapa(tramo, LAS_15);
  const todo = JSON.parse(readFileSync(ruta, "utf8"));
  todo.evaluacion.lista_posiciones.versiones[0].entero = true;
  writeFileSync(ruta, JSON.stringify(todo));
  assert.throws(() => conProvisoria({}, "x/y", tramo, DIA(20), { ahora: AHORA, ambito: "x" }), /cubría el tramo entero/);
});

test("un tramo de una base que piden dos caminos, con carpetas de verdad", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "gufa-ampliar-")), datos = join(dir, "programas.json"), b = join(dir, "b"), caminos = ["uno", "dos"].map((x) => join(dir, x));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  // La base: el tramo del fixture, mudado. Los caminos lo piden con «desde».
  caminoConAgentes(caminos[0], HASTA_7, "uno");
  ampliarConVersiones(caminos[0], LAS_15);
  const conTramo = join(dir, "con-tramo");
  cpSync(caminos[0], conTramo, { recursive: true });
  cpSync(join(raiz, "tools/ejemplo-base"), b, { recursive: true });
  cpSync(join(caminos[0], "tramos", TRAMO), join(b, "materias", TRAMO), { recursive: true });
  renameSync(join(b, "materias", TRAMO, "tramo.json"), join(b, "materias", TRAMO, "materia.json"));
  rmSync(join(caminos[0], "tramos", TRAMO), { recursive: true });
  const editar = (ruta, cambiar) => { const x = JSON.parse(readFileSync(ruta, "utf8")); cambiar(x); writeFileSync(ruta, JSON.stringify(x)); };
  editar(join(caminos[0], "camino.json"), (c) => { c.tramos[0] = { ...c.tramos[0], desde: "ejemplo/base" }; });
  cpSync(caminos[0], caminos[1], { recursive: true });
  editar(join(caminos[1], "camino.json"), (c) => { c.id = "dos"; });
  const base = JSON.parse(readFileSync(join(b, "base.json"), "utf8")), ambito = base.id, bases = [{ dir: b, repo: "ejemplo/base", base }];
  editar(join(b, "base.json"), (x) => { (x.materias ?? x.tramos).push({ id: TRAMO, titulo: "Seguridad de agentes (ficticia)", requiere: [] }); });
  const suya = entrada("1", "2", HASTA_7, { ambito }), k = (x) => `${x}/${TRAMO}`, dirs = caminos.map((x) => ({ dir: x })), sola = [{ dir: b }];
  const errores = (cs, datos, solas = sola) => revisarAmpliaciones(cs, bases, solas, false, datos).errores.filter((x) => x.includes(TRAMO));
  assert.match(errores(dirs, {})[0], /en uno y en dos\. /);
  assert.match(errores(dirs, { [k("dos")]: [suya] })[0], /en uno\. /);
  assert.match(errores(dirs, { [k("uno")]: [suya] })[0], /en dos\. /);
  assert.deepEqual(errores(dirs, { [k("uno")]: [suya], [k("dos")]: [suya] }), []);
  // La base sola, como la corre su repo: sin ninguna entrada no pasa, y con la de algún camino sí.
  assert.match(errores([], {})[0], /en cada camino que lo pide/);
  assert.deepEqual(errores([], { [k("uno")]: [suya] }), []);
  // La ampliación ya salió y el tramo se muda del camino a la base. Con lo registrado antes de mudarlo, con lo de después y con una parte
  // de cada cosa se puede publicar, en cualquier orden: el aviso dice qué cambiar, y la fecha queda.
  const vieja = { ...suya, ambito: "uno" }, SE_MUDO = /de un tramo de (uno|comunes-ficticias), y este es de (uno|comunes-ficticias)\. Si es el mismo tramo, que se mudó, ahí va "ambito": "(uno|comunes-ficticias)", sin tocar la fecha/;
  const mira = (cs, datos, solas = sola) => { const r = revisarAmpliaciones(cs, bases, solas, false, datos); return [r.errores.filter((x) => x.includes(TRAMO)), r.avisos.filter((x) => SE_MUDO.test(x)).length]; };
  for (const [que, cs, solas, datos, avisos] of [
    ["la base suma el tramo, con la app de antes", [], sola, { [k("uno")]: [vieja] }, 1],
    ["el camino todavía lo tiene, con la app de antes", [{ dir: conTramo }], [], { [k("uno")]: [vieja] }, 0],
    ["el camino todavía lo tiene, con la app cambiada", [{ dir: conTramo }], [], { [k("uno")]: [suya] }, 1],
    ["el camino lo pide de la base, con la app de antes", dirs.slice(0, 1), [], { [k("uno")]: [vieja] }, 1],
    ["todo cambiado", dirs.slice(0, 1), sola, { [k("uno")]: [suya] }, 0],
  ]) assert.deepEqual(mira(cs, datos, solas), [[], avisos], que);
  // El registro del tramo quedó con la clave de cuando era del camino: ahí adentro nadie notaría la ampliación.
  const mudado = { publicadas: { [k("uno")]: HASTA_7 }, [k("uno")]: [suya], [k("dos")]: [suya] };
  assert.match(errores(dirs, mudado).join(), new RegExp(`«publicadas» nombra uno/${TRAMO}, y ese tramo ya no está ahí .* \\(${ambito}/${TRAMO}\\)`));
  assert.match(revisarAmpliaciones([], bases, sola, false, mudado).avisos.join(), /Si es el mismo tramo, que se mudó/);
  assert.deepEqual(errores(dirs, { ...mudado, publicadas: { [k(ambito)]: HASTA_7 } }), []);
  // La ampliación está registrada y todavía no salió. Si la base cambia un paso, publica una clase o suma otra, lo dice ella sola.
  const antes = join(dir, "antes"), b1 = join(dir, "b1"), enBase = join(b1, "materias", TRAMO), suTramo = join(enBase, "materia.json"), sinAmpliar = [{ dir: b1 }];
  caminoConAgentes(antes, HASTA_7, "uno");
  ampliarConVersiones(antes, HASTA_7);
  cpSync(b, b1, { recursive: true });
  rmSync(enBase, { recursive: true });
  cpSync(join(antes, "tramos", TRAMO), enBase, { recursive: true });
  renameSync(join(enBase, "tramo.json"), suTramo);
  const deB1 = (datos) => errores([], datos, sinAmpliar);
  const registradas = conProvisoria({}, k("uno"), enBase, DIA(20), { ahora: AHORA }), espera = registradas[k("uno")][0];
  assert.equal(espera.ambito, ambito);
  writeFileSync(datos, "{}");
  execFileSync(process.execPath, [join(raiz, "tools/programa-historico.mjs"), enBase, "--camino", "uno", "--provisoria", DIA(20)], { env: { ...process.env, PROGRAMAS_HISTORICOS: datos }, stdio: "pipe" });
  assert.deepEqual(JSON.parse(readFileSync(datos, "utf8")), registradas, "el comando escribe lo mismo: la clave es del camino, y el ámbito, de la base");
  assert.deepEqual(deB1(registradas), []);
  const pedida = JSON.parse(readFileSync(suTramo, "utf8")).clases.find((c) => c.carpeta && !HASTA_7.includes(c.numero)), suClase = join(enBase, "clases", pedida.carpeta, "clase.json"), clase = readFileSync(suClase, "utf8");
  const YA_NO = /lo que pide hoy el tramo ya no es lo que dice: .* Va en la app, antes de publicar esto/;
  editar(suClase, (c) => { c.pasos.splice(1, 0, { ...c.pasos[0], id: "un-paso-mas" }); });
  assert.match(deB1(registradas).join(), YA_NO, "un paso más");
  writeFileSync(datos, JSON.stringify(registradas));
  const conCambio = spawnSync(process.execPath, [join(raiz, "tools/validar.mjs"), b1], { env: { ...process.env, BASES: b1, CAPSULAS: "", ATAJOS: "", PROGRAMAS_HISTORICOS: datos }, encoding: "utf8" });
  assert.match(conCambio.stderr, YA_NO, "también el validador entero, como lo corre el CI de la base");
  assert.equal(conCambio.status, 1);
  writeFileSync(suClase, clase);
  editar(suTramo, (t) => { delete t.clases.find((c) => c.numero === pedida.numero).carpeta; });
  assert.match(deB1(registradas).join(), YA_NO, "una clase que ya no está publicada");
  // Un camino puede tener los niveles prendidos y otro no: la base no lo sabe, y vale lo registrado de las dos formas.
  editar(suTramo, (t) => { Object.assign(t.clases.find((c) => c.numero === pedida.numero), { carpeta: pedida.carpeta, nivel: "profundizar" }); });
  for (const conNiveles of [true, false]) {
    const r = revisarAmpliaciones([], bases, sinAmpliar, false, conProvisoria({}, k("uno"), enBase, DIA(20), { ahora: AHORA, conNiveles }));
    assert.deepEqual([...r.errores, ...r.avisos].filter((x) => x.includes(TRAMO)), [], `con niveles: ${conNiveles}`);
  }
  // El validador entero, con la base sola.
  writeFileSync(datos, "{}");
  const r = spawnSync(process.execPath, [join(raiz, "tools/validar.mjs"), b], { env: { ...process.env, BASES: b, CAPSULAS: "", ATAJOS: "", PROGRAMAS_HISTORICOS: datos }, encoding: "utf8" });
  assert.match(r.stderr, /error: .*falta en programas-historicos\.json .* en cada camino que lo pide/);
  assert.equal(r.status, 1);
});
