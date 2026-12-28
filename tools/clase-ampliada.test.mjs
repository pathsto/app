// El registro de los pasos sumados a una clase publicada (tools/clase-ampliada.mjs, clases-ampliadas.json). Los datos son inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { clasesAmpliadas, conAmpliada, erroresDeAmpliadas, erroresDePruebas, esPosterior, huellaDe, revisarAgregados } from "./clase-ampliada.mjs";

const tools = import.meta.dirname, A = "a".repeat(40), B = "b".repeat(40), C = "c".repeat(40), AHORA = Date.parse("2027-03-01T00:00:00Z"), REPO = "o/r";
const clase = (version, ...pasos) => ({ id: "t/10", version, pasos: pasos.map((x) => { const [id, agregado] = x.split("@"); return { id, ...(agregado ? { agregado } : {}) }; }) });
const v1 = clase("1.0.0", "a", "b"), v2 = clase("1.1.0", "a", "x@1.1.0", "b", "y@1.1.0"), v3 = clase("1.2.0", "a", "x@1.1.0", "b", "y@1.1.0", "z@1.2.0");
const sitio = (armado, commit) => ({ armado, repos: { [REPO]: commit } }), T1 = "2027-01-01T10:00:00Z", T2 = "2027-01-02T10:00:00Z", T3 = "2027-01-03T10:00:00Z", T4 = "2027-01-04T10:00:00Z";
const uno = { anterior: sitio(T1, A), publicado: sitio(T2, B), repo: REPO, a: B, ahora: AHORA }, dos = { anterior: sitio(T3, B), publicado: sitio(T4, C), repo: REPO, a: C, ahora: AHORA };
const K = "base/t/10", va = (antes = v1, hoy = v2, mas = {}, ya = {}) => conAmpliada(ya, K, antes, hoy, { ...uno, ...mas });

test("la entrada dice qué pedía, qué sumó y el corte: cuándo se armó el primer sitio con el cambio", () => {
  const e = { version: { de: "1.0.0", a: "1.1.0" }, pasos: ["a", "b"], nuevos: ["x", "y"], repo: REPO, de: A, a: B, desde: T1, armado: T2 };
  assert.deepEqual(va(), { [K]: [{ ...e, huella: huellaDe(K, e) }] });
  assert.deepEqual(va(v1, v2, { prueba: true })[K][0].prueba, true);
  const luego = conAmpliada(va(), K, v2, v3, dos);
  assert.deepEqual(luego[K].map((x) => [x.pasos, x.nuevos, x.armado]), [[["a", "b"], ["x", "y"], T2], [["a", "x", "b", "y"], ["z"], T4]]);
  assert.deepEqual(erroresDeAmpliadas(luego, AHORA), []);
  const archivo = join(mkdtempSync(join(tmpdir(), "gufa-")), "c.json");
  writeFileSync(archivo, JSON.stringify({ $comentario: "x", ...luego }));
  assert.deepEqual(clasesAmpliadas(archivo), { [K]: [{ armado: T2, pasos: ["a", "b"], nuevos: ["x", "y"] }, { armado: T4, pasos: ["a", "x", "b", "y"], nuevos: ["z"] }] }, "al navegador va solo lo que usa");
});

test("no registra lo que no se puede comprobar o no hace falta", () => {
  for (const [antes, hoy, mas, dice, ya] of [
    [v1, v1, {}, /no tiene ningún paso que no estuviera/],
    [v1, clase("1.1.0", "a", "x@1.1.0"), {}, /ya no tiene b/],
    [v1, clase("1.0.0", "a", "b", "x@1.0.0"), {}, /sigue en la versión 1\.0\.0/],
    [v1, clase("1.1.0", "a", "b", "x"), {}, /falta "agregado": "1\.1\.0" en x/],
    [v1, v3, {}, /falta "agregado": "1\.2\.0" en x, y\. Si entraron en otra versión/],
    [v1, v2, { a: C }, /la carpeta está en c{40}/],
    [v1, v2, { publicado: sitio(T1, B) }, /no es anterior/],
    [v1, v2, { publicado: sitio("2028-01-01T00:00:00Z", B) }, /fecha futura/],
    [v1, v2, { anterior: { armado: T1, repos: {} } }, /--antes no dice con qué commit/],
    [v1, v2, { publicado: { repos: { [REPO]: B } } }, /--publicado no dice cuándo/],
    [v1, v2, {}, /van en orden/, conAmpliada({}, K, v2, v3, { ...dos, sinElAnterior: true })],
    [v2, v3, {}, /tuvo un cambio anterior que no está registrado: sumó x \(1\.1\.0\), y \(1\.1\.0\)\. Va antes que este/],
  ]) assert.throws(() => va(antes, hoy, mas, ya), dice);
  // Si se sabe que el anterior no se puede registrar, el segundo entra igual.
  assert.deepEqual(va(v2, v3, { sinElAnterior: true })[K].map((e) => [e.pasos, e.nuevos]), [[["a", "x", "b", "y"], ["z"]]]);
});

test("un registro mal escrito es un error", () => {
  const [e, f] = conAmpliada(va(), K, v2, v3, dos)[K].map(({ huella: _, ...x }) => x), con = (x) => (Array.isArray(x) ? x.map((e) => (e && typeof e === "object" ? { ...e, huella: huellaDe(K, e) } : e)) : x);
  assert.deepEqual(erroresDeAmpliadas({ $comentario: "x", [K]: con([e, f]) }, AHORA), []);
  for (const roto of [{ "base/t": [e] }, { "base/t/1": [e] }, { [K]: {} }, { [K]: [] }, { [K]: [f, e] }, { [K]: [e, e] }, { [K]: [e, { ...f, pasos: ["a", "b", "x"] }] }, { [K]: [e, { ...f, version: { de: "1.0.0", a: "1.2.0" } }] }, { [K]: [e, { ...f, desde: T1 }] },
    ...[null, {}, { ...e, armado: "2027" }, { ...e, armado: "2028-01-01T00:00:00Z" }, { ...e, desde: T2 }, { ...e, pasos: [] }, { ...e, nuevos: [] }, { ...e, nuevos: ["a"] }, { ...e, nuevos: ["x", "x"] }, { ...e, nuevos: [1] }, { ...e, version: "1.1.0" }, { ...e, version: { de: "1.1.0", a: "1.1.0" } }, { ...e, version: { de: "1.0", a: "1.1.0" } }, { ...e, prueba: false }, { ...e, repo: "r" }, { ...e, de: "a" }, { ...e, a: A }].map((x) => ({ [K]: [x] }))]) {
    // Con la huella bien hecha: lo que está mal es lo demás.
    const errores = erroresDeAmpliadas(Object.fromEntries(Object.entries(roto).map(([k, x]) => [k, con(x)])), AHORA);
    assert.deepEqual([errores.length, errores.some((x) => /huella/.test(x))], [1, false], JSON.stringify(roto));
  }
  // Bien escrita y cambiada a mano: el corte, un paso menos, la prueba, un commit, la versión o de qué clase es.
  const { huella } = va()[K][0];
  for (const mas of [{ armado: "2027-02-01T10:00:00Z" }, { pasos: ["a"] }, { nuevos: ["x"] }, { prueba: true }, { de: C }, { version: { de: "1.0.1", a: "1.1.0" } }]) assert.match(erroresDeAmpliadas({ [K]: [{ ...e, ...mas, huella }] }, AHORA)[0], /la huella no es la de lo que dice/, JSON.stringify(mas));
  assert.match(erroresDeAmpliadas({ "base/t/11": [{ ...e, huella }] }, AHORA)[0], /la huella/);
  assert.match(erroresDeAmpliadas({ [K]: [e] }, AHORA)[0], /la huella/, "sin huella");
  assert.equal(huellaDe(K, Object.fromEntries(Object.entries(e).reverse())), huella, "sin importar el orden de los campos");
  assert.deepEqual([esPosterior("1.10.0", "1.9.9"), esPosterior("1.1.0", "1.1.0"), esPosterior("1.0.9", "1.1.0")], [true, false, false]);
});

test("«agregado» y el registro dicen lo mismo", () => {
  const todas = conAmpliada(va(), K, v2, v3, dos), mira = (c, r = todas) => { const { errores, avisos } = revisarAgregados("base", c, r); return [errores.length, avisos.length]; };
  assert.deepEqual([mira(v3), mira(v2), mira(v1), mira(v1, {})], [[0, 0], [0, 0], [0, 0], [0, 0]], "una versión anterior a la registrada no se mira");
  assert.deepEqual(mira(v2, {}), [0, 1], "todavía sin registrar: un aviso");
  assert.match(revisarAgregados("base", v2, {}).avisos[0], /^x, y: se agregaron .*tools\/clase-ampliada\.mjs/);
  assert.deepEqual(mira(v2, { "otra/t/10": todas[K] }), [0, 1], "la de otro camino no es la misma");
  assert.deepEqual(mira(clase("1.1.0", "a", "x@1.1.0", "b", "y")), [1, 0], "a uno registrado le falta");
  assert.deepEqual(mira(clase("1.2.0", "a", "x@1.2.0", "b", "y@1.1.0", "z@1.2.0")), [1, 0], "dice otra versión");
  assert.deepEqual(mira(clase("1.1.0", "a", "x@1.1.0", "y@1.1.0")), [1, 0], "falta uno que estaba");
  assert.deepEqual(mira(clase("1.0.0", "a", "b@1.1.0"), {}), [1, 1], "de una versión que todavía no existe");
  assert.deepEqual(mira(clase("1.0.0", "a@1.0.0"), {}), [1, 1], "no pueden ser todos");
  // Con una versión registrada, los pasos de la clase son los del registro.
  assert.deepEqual(mira(clase("1.1.0", "a", "x@1.1.0", "b", "y@1.1.0", "w")), [1, 0], "uno de más, sin «agregado»");
  assert.deepEqual(mira(clase("1.3.0", "a", "x@1.1.0", "b", "y@1.1.0", "z@1.2.0", "w")), [1, 0], "sumado después, sin «agregado»");
  assert.deepEqual(mira(clase("1.3.0", "a", "x@1.1.0", "b", "y@1.1.0", "z@1.2.0", "w@1.3.0")), [0, 1], "sumado después: falta registrarlo");
  assert.deepEqual(mira(clase("1.1.0", "a", "x@1.1.0", "b", "y@1.1.0", "w@1.1.0")), [1, 1], "de la versión registrada, y no está en nuevos");
  assert.deepEqual(mira(clase("1.1.0", "a@1.1.0", "x@1.1.0", "b", "y@1.1.0"), va()), [1, 1], "ya estaba, y dice que se sumó");
  const sinEl = conAmpliada({}, K, v2, v3, { ...dos, sinElAnterior: true });
  assert.deepEqual(mira(v3, sinEl), [0, 1], "el primer cambio quedó sin registrar");
});

test("la herramienta lee de Git lo que pedía la clase, y el validador controla las dos partes", () => {
  const raiz = mkdtempSync(join(tmpdir(), "gufa-")), dir = join(raiz, "camino"), archivo = join(raiz, "c.json"), tramo = join(dir, "tramos/contar"), ruta = join(tramo, "clases/01-contar-renglones/clase.json");
  cpSync(join(tools, "ejemplo"), dir, { recursive: true });
  const git = (...x) => execFileSync("git", ["-C", dir, "-c", "user.name=Prueba", "-c", "user.email=prueba@example.invalid", ...x], { encoding: "utf8" }).trim();
  const original = JSON.parse(readFileSync(ruta, "utf8")), { repo, id } = JSON.parse(readFileSync(join(dir, "camino.json"), "utf8")), i = original.pasos.findIndex((p) => p.tipo === "lectura"), ids = original.pasos.map((p) => p.id);
  const guarda = (c) => { writeFileSync(ruta, JSON.stringify(c)); git("add", "-A"); git("commit", "-qm", "x"); return git("rev-parse", "HEAD"); };
  const con = (version, ...ns) => ({ ...original, version, pasos: original.pasos.toSpliced(i + 1, 0, ...ns.map(([x, agregado]) => ({ ...original.pasos[i], id: x, ...(agregado ? { agregado } : {}) }))) });
  git("init", "-q");
  const antes = guarda({ ...original, version: "1.0.0" }), medio = guarda(con("1.1.0", ["otra", "1.1.0"])), despues = guarda(con("1.1.0", ["mas", "1.1.0"]));
  const version = (nombre, armado, commit) => { const r = join(raiz, nombre); writeFileSync(r, JSON.stringify({ armado, repos: { [repo]: commit } })); return r; };
  const viejo = version("antes.json", "2026-01-01T10:00:00Z", antes), nuevo = version("version.json", "2026-01-02T10:00:00Z", despues), env = { ...process.env, CLASES_AMPLIADAS: archivo };
  const correr = (...mas) => spawnSync(process.execPath, [join(tools, "clase-ampliada.mjs"), tramo, "--clase", "1", "--antes", viejo, "--publicado", nuevo, ...mas], { encoding: "utf8", env });
  const validar = () => spawnSync(process.execPath, [join(tools, "validar.mjs"), dir], { encoding: "utf8", env: { ...env, BASES: join(tools, "ejemplo-base"), CAPSULAS: "", ATAJOS: "", WIKIPEDIA: "no" } });
  writeFileSync(archivo, "{}");
  const sin = validar();
  assert.deepEqual([sin.status, /mas: se agregó después de publicar la clase y no está en clases-ampliadas\.json/.test(sin.stderr)], [0, true], sin.stderr.slice(-800));
  const r = correr("--en-la-prueba");
  assert.equal(r.status, 0, r.stderr);
  const clave = `${id}/contar/01`, guardados = join(raiz, "c", clave, "2026-01-02T10-00-00Z"), escrito = readFileSync(archivo, "utf8"), { huella, ...suya } = JSON.parse(escrito)[clave][0];
  assert.equal(huella, huellaDe(clave, suya));
  assert.deepEqual([readFileSync(join(guardados, "antes.json"), "utf8"), readFileSync(join(guardados, "publicado.json"), "utf8")], [viejo, nuevo].map((x) => readFileSync(x, "utf8")), "guarda los dos version.json");
  assert.deepEqual({ [clave]: [suya] }, { [clave]: [{ version: { de: "1.0.0", a: "1.1.0" }, pasos: ids, nuevos: ["mas"], prueba: true, repo, de: antes, a: despues, desde: "2026-01-01T10:00:00Z", armado: "2026-01-02T10:00:00Z" }] });
  assert.match(r.stdout, /solo si --publicado es el version\.json del primer armado publicado con el cambio/);
  assert.match(r.stderr, new RegExp(`tuvo otros pasos \\(${medio.slice(0, 7)}\\)`));
  const bien = validar();
  assert.deepEqual([bien.status, /clases-ampliadas/.test(bien.stderr)], [0, false], bien.stderr.slice(-800));
  // Vuelve a leer de Git lo que dice la entrada: una inventada, con su huella y sus archivos, no coincide.
  const comprobar = () => { const r = spawnSync(process.execPath, [join(tools, "clase-ampliada.mjs"), tramo, "--clase", "1", "--comprobar"], { encoding: "utf8", env }); return [r.status, r.stdout + r.stderr]; };
  assert.deepEqual(comprobar(), [0, `${clave}: su entrada coincide con sus commits y sus version.json.\n`]);
  const inventada = { ...suya, pasos: ids.slice(1) };
  writeFileSync(archivo, JSON.stringify({ [clave]: [{ ...inventada, huella: huellaDe(clave, inventada) }] }));
  assert.deepEqual([comprobar()[0], /entrada 1: no dice lo que dicen sus commits/.test(comprobar()[1])], [1, true]);
  writeFileSync(archivo, escrito);
  // Sin uno de los dos archivos, el validador corta.
  const elViejo = readFileSync(join(guardados, "antes.json"));
  rmSync(join(guardados, "antes.json"));
  const sinArchivo = validar();
  assert.deepEqual([sinArchivo.status, /faltan sus dos version\.json/.test(sinArchivo.stderr)], [1, true], sinArchivo.stderr.slice(-800));
  writeFileSync(join(guardados, "antes.json"), elViejo);
  // Repetido, no se registra dos veces.
  const otra = correr();
  assert.deepEqual([otra.status, /van en orden/.test(otra.stderr)], [1, true], otra.stderr);
  // Si después al paso se le saca «agregado», o el registro está mal, es un error.
  writeFileSync(ruta, JSON.stringify(con("1.1.0", ["mas"])));
  const falta = validar();
  assert.deepEqual([falta.status, /el paso mas se sumó en la versión 1\.1\.0/.test(falta.stderr)], [1, true], falta.stderr.slice(-800));
  assert.match(correr().stderr, /cambios sin guardar/);
  git("checkout", "-q", "--", ".");
  writeFileSync(archivo, JSON.stringify({ "x/y/01": [] }));
  assert.match(validar().stderr, /clases-ampliadas\.json: x\/y\/01/);
  assert.equal(spawnSync(process.execPath, [join(tools, "clase-ampliada.mjs"), tramo], { encoding: "utf8", env }).status, 2);
});

/** Una carpeta con el registro y sus version.json, como la deja la herramienta. */
function guardar(dir, todas, cambios = {}) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "clases-ampliadas.json"), JSON.stringify(todas));
  rmSync(join(dir, "clases-ampliadas"), { recursive: true, force: true });
  for (const [clave, entradas] of Object.entries(todas)) for (const e of entradas) {
    const suya = join(dir, "clases-ampliadas", clave, e.armado.slice(0, 10));
    mkdirSync(suya, { recursive: true });
    writeFileSync(join(suya, "antes.json"), JSON.stringify({ ...sitio(e.desde, e.de), ...cambios.antes }));
    writeFileSync(join(suya, "publicado.json"), JSON.stringify({ ...sitio(e.armado, e.a), ...cambios.publicado }));
  }
  return join(dir, "clases-ampliadas");
}

test("cada entrada va con sus dos version.json, y dicen lo mismo", () => {
  const dir = mkdtempSync(join(tmpdir(), "gufa-")), todas = conAmpliada(va(), K, v2, v3, dos), carpeta = guardar(dir, todas), mira = (x = todas) => erroresDePruebas(x, carpeta);
  assert.deepEqual(mira(), []);
  assert.deepEqual(erroresDePruebas({ $comentario: "x" }, join(dir, "no-hay")), []);
  assert.match(mira({ [K]: [todas[K][0]] }).join(), /^clases-ampliadas\/base\/t\/10\/2027-01-04: falta su entrada/);
  assert.match(mira({ ...todas, "base/t/11": todas[K] })[0], /base\/t\/11, entrada 1: faltan sus dos version\.json/);
  // Cada dato que sale de ellos: el corte, cuándo se armó el de antes y los dos commits.
  for (const [que, cambios] of [["antes", { armado: T4 }], ["antes", { repos: { [REPO]: C } }], ["publicado", { repos: { [REPO]: C } }]]) assert.match(erroresDePruebas(va(), guardar(dir, va(), { [que]: cambios })).join(), /^clases-ampliadas\.json: base\/t\/10, entrada 1: no dice lo mismo que los version\.json/, JSON.stringify(cambios));
  assert.equal(erroresDePruebas(va(), guardar(dir, va(), { publicado: { armado: T3 } })).length, 2, "otro corte: ni la entrada ni los archivos tienen su par");
  guardar(dir, va());
  writeFileSync(join(carpeta, K, T2.slice(0, 10), "publicado.json"), "{");
  assert.match(erroresDePruebas(va(), carpeta)[0], /2027-01-02: van antes\.json y publicado\.json/);
});

test("lo ya publicado no se borra ni se cambia, tampoco con la huella y los archivos hechos de nuevo", () => {
  const app = mkdtempSync(join(tmpdir(), "gufa-")), git = (...x) => execFileSync("git", ["-C", app, "-c", "user.name=Prueba", "-c", "user.email=prueba@example.invalid", ...x], { encoding: "utf8" }).trim();
  const commit = () => { git("add", "-A"); git("commit", "-qm", "x", "--allow-empty"); return git("rev-parse", "HEAD"); };
  const correr = (contra) => { const r = spawnSync(process.execPath, [join(tools, "clase-ampliada.mjs"), "--publicadas", "--contra", contra], { encoding: "utf8", env: { ...process.env, REPO_DE_LA_APP: app, CLASES_AMPLIADAS: join(app, "clases-ampliadas.json") } }); return [r.status, r.stdout + r.stderr]; };
  git("init", "-q");
  const vacio = commit(), todas = va();
  guardar(app, todas);
  const publicada = commit();
  assert.deepEqual(correr(publicada), [0, `No falta ni cambió ninguna clase ampliada de las publicadas en ${publicada}.\n`]);
  assert.equal(correr(vacio)[0], 0, "antes de la primera, el registro no existía");
  assert.match(correr("no-existe")[1], /^error: .*no está no-existe/);
  // Una entrada nueva no molesta.
  guardar(app, conAmpliada(todas, K, v2, v3, dos));
  assert.equal(correr(publicada)[0], 0);
  // El corte movido en los dos lugares: el validador no lo ve.
  const movida = va(v1, v2, { publicado: sitio(T3, B) }), carpeta = guardar(app, movida);
  assert.deepEqual([...erroresDeAmpliadas(movida, AHORA), ...erroresDePruebas(movida, carpeta)], []);
  const [codigo, dice] = correr(publicada);
  assert.deepEqual([codigo, /base\/t\/10: la entrada del corte 2027-01-02T10:00:00Z ya se publicó, y acá falta o cambió/.test(dice), /2027-01-02\/publicado\.json: ya se publicó/.test(dice)], [1, true, true], dice);
  // Solo un archivo, en algo que el validador no mira.
  guardar(app, todas, { antes: { app: C } });
  assert.match(correr(publicada)[1], /^error: clases-ampliadas\/base\/t\/10\/2027-01-02\/antes\.json: ya se publicó, y acá falta o cambió\n$/);
  // Borrada con sus archivos.
  guardar(app, {});
  assert.equal(correr(publicada)[1].match(/ya se publicó, y acá falta o cambió/g).length, 3);
});
