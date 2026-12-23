// El lector de un atajo con lecciones (docs/atajos.md): dónde se descubre, quién lo publica y a dónde lleva cada enlace.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cursos, descubrirAtajos, esBorrador, faltaCapsulas } from "./carrera.mjs";
import { enlaceArchivo, leerLecciones, revisarInicio } from "./lecciones.mjs";

const coleccion = join(import.meta.dirname, "fixtures/atajo-lecciones");
const ejemplo = join(coleccion, "atajos/entregas-a-tiempo");
const plan = JSON.parse(readFileSync(join(ejemplo, "atajo.json"), "utf8"));

function copia(t) {
  const dir = mkdtempSync(join(tmpdir(), "atajo-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("un atajo.json se descubre en una colección y en la raíz de su repo", (t) => {
  assert.deepEqual(descubrirAtajos({ dir: coleccion }).map((a) => a.dir), [ejemplo]);
  const dir = copia(t);
  assert.match(faltaCapsulas(dir), /falta .*atajo.json/);
  cpSync(ejemplo, dir, { recursive: true });
  assert.equal(faltaCapsulas(dir), null);
  assert.deepEqual(descubrirAtajos({ dir, repo: "a/b" }), [{ dir, repo: "a/b", atajo: "individual" }]);
  // Por un enlace simbólico se publicaría algo de afuera del repo.
  const afuera = copia(t);
  symlinkSync(join(coleccion, "atajos"), join(afuera, "atajos"));
  assert.throws(() => descubrirAtajos({ dir: afuera }), /no puede ser un enlace simbólico/);
});

test("solo caminos.json publica un atajo.json de la raíz: el repo no puede, ni con el nombre de otro ni con otro archivo", (t) => {
  const raiz = copia(t);
  const config = join(raiz, "caminos.json");
  const dir = join(raiz, "mio");
  const borrador = (estado, env = {}, desde = dir) => {
    const atajos = [{ repo: "a/otro", dir: "./otro", estado: "publicado" }, { repo: "a/mio", dir: "./mio", estado }];
    writeFileSync(config, JSON.stringify({ atajos }));
    const entrada = cursos({ CAMINOS_JSON: config, ...env }).find((c) => c.dir.startsWith(desde));
    return esBorrador(entrada, JSON.parse(readFileSync(join(entrada.dir, ponerPlan), "utf8")));
  };
  let ponerPlan = "atajo.json";
  for (const d of ["otro", "mio"]) cpSync(ejemplo, join(raiz, d), { recursive: true });
  writeFileSync(join(dir, "atajo.json"), JSON.stringify({ ...plan, repo: "a/otro", estado: "publicado" }));
  // Con ATAJOS (Docker y el CI) vale la línea que tiene el nombre de la carpeta.
  for (const env of [{}, { ATAJOS: dir }]) {
    assert.deepEqual(["borrador", "publicado"].map((e) => borrador(e, env)), [true, false]);
    // Hay que escribir el estado al sumarlo: sin él, después alcanzaría con cambiar de archivo.
    assert.throws(() => borrador(undefined, env), /mio tiene atajo.json en la raíz. Agregá "estado"/);
    assert.throws(() => borrador("Borrador", env), /estado de .*mio tiene que ser borrador o publicado/);
  }
  // Una carpeta suelta, sin línea, es un borrador. Entre los cursos en cápsulas, es un error.
  assert.equal(borrador("publicado", { ATAJOS: ejemplo }, ejemplo), true);
  assert.throws(() => cursos({ CAPSULAS: dir, ATAJOS: "" }), /va en "atajos" de caminos.json/);
  assert.equal(borrador("publicado", { ATAJOS: ejemplo + "," + dir }), false);

  // El estado de caminos.json manda aunque el repo pase a ser una colección o a capsulas.json.
  rmSync(dir, { recursive: true });
  mkdirSync(join(dir, "atajos"), { recursive: true });
  cpSync(ejemplo, join(dir, "atajos", plan.id), { recursive: true });
  writeFileSync(join(dir, "atajos.json"), JSON.stringify({ atajos: [{ id: plan.id, carpeta: plan.id, estado: "publicado" }] }));
  assert.deepEqual(["borrador", undefined].map((e) => borrador(e)), [true, false]);
  rmSync(dir, { recursive: true });
  cpSync(join(import.meta.dirname, "fixtures/atajo"), dir, { recursive: true });
  ponerPlan = "capsulas.json";
  assert.deepEqual(["borrador", undefined].map((e) => borrador(e)), [true, null]);
});

test("INICIO enlaza solo lecturas, prácticas, las fuentes y los archivos declarados", (t) => {
  const dir = copia(t);
  cpSync(ejemplo, dir, { recursive: true });
  const con = (href, nombre = "INICIO.md") => () => {
    writeFileSync(join(dir, nombre), `[algo](${href})`);
    revisarInicio({ ...plan, dir });
  };
  for (const href of ["./lecciones/pedido/01/lectura.md", "lecciones/pedido/01/practica.en.md", "recursos.json", "#etapas", "#eleccion-cierre", "#fuentes", "https://a.org/x.md", "proyecto/LEEME.md"]) con(href)();
  for (const href of ["lecciones/pedido/01/solucion.md", "proyecto/otro.md"]) assert.throws(con(href), /INICIO.md: .* no está en archivos/);
  for (const nombre of ["INICIO.md", "INICIO.en.md"]) {
    con("#etapas", nombre)();
    for (const href of ["#algo", "#stages", "#unidades-titulo", "#eleccion-otro", "#"]) assert.throws(con(href, nombre), /no existe en la página; podés enlazar #etapas o #eleccion-cierre o #fuentes/);
    con("#etapas", nombre)();
  }
  assert.throws(con("proyecto/otro.md", "INICIO.en.md"), /INICIO.en.md: /);
  cpSync(ejemplo, dir, { recursive: true });
  assert.throws(con("proyecto/otro.md"));
  const { status, stderr } = spawnSync(process.execPath, [join(import.meta.dirname, "validar.mjs"), dir], { encoding: "utf8" });
  assert.equal(status, 1, "el validador también lo revisa");
  assert.match(stderr, /proyecto\/otro.md/);
});

test("en inglés, un archivo lleva a su par solo si está declarado", () => {
  const curso = { id: "corto", repo: "a/b", archivos: ["guia.md", "otra.en.md", "datos.csv", "datos.en.csv", "solo.csv"] };
  const a = (ruta, idioma = "en") => enlaceArchivo(curso, ruta, idioma).replace("/atajos/corto/archivos/", "");
  assert.equal(a("datos.csv"), "datos.en.csv", "con par declarado");
  assert.equal(a("datos.en.csv"), "datos.en.csv", "ya es el par: no se duplica el sufijo");
  assert.equal(a("solo.csv"), "solo.csv", "sin par, queda el original");
  // El par de un Markdown no se declara: siempre está al lado.
  assert.equal(a("guia.md"), "guia.en.md");
  for (const ruta of ["guia.en.md", "otra.en.md"]) assert.equal(a(ruta), ruta);
  for (const ruta of ["guia.md", "datos.csv", "datos.en.csv"]) assert.equal(a(ruta, "es"), ruta);
  assert.throws(() => a("otro.csv"), /no está en archivos/);
});

test("las lecciones del ejemplo se leen en los dos idiomas, con sus enlaces", () => {
  const { unidades, documentos } = leerLecciones({ ...plan, dir: ejemplo }, false);
  assert.deepEqual(Object.keys(unidades), plan.etapas.map((e) => e.id));
  const usados = plan.etapas.flatMap((e) => e.lecciones.flatMap((l) => [l.preparacion?.texto, l.lectura, l.practica, l.solucion].filter(Boolean)));
  assert.equal(documentos.size, usados.length);
});
