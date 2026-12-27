// El control de las ampliaciones de una evaluación (tools/ampliaciones.mjs) y las dos fechas de programas-historicos.json
// (tools/programa-historico.mjs). Los contenidos son inventados. docs/evaluacion.md, «Ampliar una evaluación».
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
const entrada = (de, a, evaluadas, mas = {}) => ({ de, a, hasta: DIA(20), evaluadas, clases: {}, ...mas });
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
  for (const otra of [entrada("2", "3", HASTA_7), entrada("1", "3", HASTA_7), entrada("1", "2", hasta(6)), { ...entrada("1", "2", HASTA_7), de: undefined }]) falla(revisar(ev, { "c/t": [otra] }), /falta en programas-historicos/);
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

test("programas-historicos.json: lo que le falta a una entrada, y una repetida", () => {
  const bien = entrada("1", "2", [1]);
  assert.deepEqual(erroresDeProgramas({ "$comentario": "x", publicadas: { "c/t": [1] }, "c/t": [bien] }), []);
  for (const mal of [{ de: undefined }, { a: undefined }, { evaluadas: [] }, { hasta: "ayer" }]) assert.match(erroresDeProgramas({ "c/t": [{ ...bien, ...mal }] })[0], /le falta de, a, evaluadas o hasta/);
  assert.match(erroresDeProgramas({ "c/t": [bien, { ...bien, hasta: DIA(21) }] })[0], /está dos veces/);
  assert.match(erroresDeProgramas({ publicadas: { "c/t": ["1"] } })[0], /van los números/);
});

test("las dos fechas: la provisoria va antes de ampliar, y la efectiva pide el sitio que la publicó", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "gufa-ampliar-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const clave = `${AMBITO}/${TRAMO}`, tramo = join(dir, "tramos", TRAMO), errores = (datos) => revisarAmpliaciones([dir], [], [], false, datos);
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
  assert.equal(conProvisoria({}, clave, suyo, DIA(20), { ahora: AHORA, a: "3" })[clave][0].a, "3");

  ampliarConVersiones(dir, LAS_15);
  assert.match(errores({}).errores[0], /falta en programas-historicos\.json/);
  assert.deepEqual([errores(con).errores, errores(con).avisos.length], [[], 1]);

  const sha = "a".repeat(40), sitio = { publicado: { repos: { "o/c": sha }, armado: DIA(22) }, repo: "o/c", commit: sha, ahora: AHORA };
  const lista = conEfectiva(con, clave, tramo, DIA(23), sitio);
  assert.deepEqual(lista[clave], [{ de: "1", a: "2", hasta: DIA(23), evaluadas: HASTA_7, clases: e.clases }]);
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
  assert.throws(() => conEfectiva(con, clave, suyo, DIA(23), sitio), /no tiene una fecha provisoria para la versión 1/, "la carpeta sin ampliar");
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
  writeFileSync(datos, JSON.stringify({ [`otro/${TRAMO}`]: [entrada("1", "2", HASTA_7)] }));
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
  publicar(commit);
  assert.match(comando("--efectiva", sale, "--publicado", version), /Fecha efectiva/);
  assert.deepEqual(entradas().map((e) => [e.hasta, e.provisoria]), [[sale, undefined]]);
});
