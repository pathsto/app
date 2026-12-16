// El pie del sitio: lista el repo de la app y el de cada carrera y cada base de carreras.json, sin nada escrito en el código.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { configuradas, basesConfiguradas, carreras, bases, raiz } from "./carrera.mjs";
import { reposDelPie, reposDelBuild, REPO_APP, licenciaDelRepo, licenciasDelMaterial } from "./pie.mjs";

// Lo leído de cada carpeta, sin repo propio: el pie lo toma de caminos.json. Los tests no necesitan las carreras clonadas.
const sinRepo = (lista) => lista.map(({ dir }, i) => ({ dir, titulo: `Título ${i}` }));

test("el pie lista la app y cada repo de caminos.json, caminos y bases, en su orden", () => {
  const json = JSON.parse(readFileSync(join(raiz, "caminos.json"), "utf8"));
  const cs = configuradas();
  const bs = basesConfiguradas();
  const repos = reposDelPie({ carreras: sinRepo(cs), bases: sinRepo(bs), configuradas: [...cs, ...bs] }).map((r) => r.repo);
  assert.deepEqual(repos, [REPO_APP, ...json.caminos.map((c) => c.repo), ...(json.bases ?? []).map((b) => b.repo)]);
});

test("sumar un camino a caminos.json lo suma al pie, y un carreras.json de antes también anda", () => {
  const dir = mkdtempSync(join(tmpdir(), "gufa-pie-"));
  try {
    const viejo = join(dir, "carreras.json");
    const deAntes = JSON.parse(readFileSync(join(raiz, "caminos.json"), "utf8"));
    writeFileSync(viejo, JSON.stringify({ carreras: deAntes.caminos, bases: deAntes.bases }));
    assert.deepEqual(configuradas(viejo).map((c) => c.repo), deAntes.caminos.map((c) => c.repo), "carreras.json con «carreras» se sigue leyendo");
    const archivo = join(dir, "caminos.json");
    const json = JSON.parse(readFileSync(join(raiz, "caminos.json"), "utf8"));
    json.caminos.push({ repo: "alguien/gufa_otra_carrera" });
    writeFileSync(archivo, JSON.stringify(json));
    const cs = configuradas(archivo);
    const pie = reposDelPie({ carreras: sinRepo(cs), configuradas: cs });
    assert.deepEqual(pie.at(-1), { tipo: "carrera", repo: "alguien/gufa_otra_carrera", titulo: `Título ${cs.length - 1}` });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("manda el repo de carrera.json, y un repo no se repite", () => {
  const configurada = [{ dir: "/x/una", repo: "viejo/una" }];
  const pie = reposDelPie({
    carreras: [{ dir: "/x/una", titulo: "Una", repo: "nuevo/una" }, { dir: "/x/dos", titulo: "Dos", repo: "nuevo/una" }, { dir: "/x/tres", titulo: "Tres" }],
    bases: [{ dir: "/x/base", titulo: "Base", repo: REPO_APP }],
    configuradas: configurada,
  });
  // tres no tiene repo en ningún lado: no va; la base que repite el de la app, tampoco.
  assert.deepEqual(pie.map((r) => r.repo), [REPO_APP, "nuevo/una"]);
});

test("en el build lee las carpetas que usa el sitio (CONTENT_DIR y BASES)", () => {
  const pie = reposDelBuild({ CONTENT_DIR: "tools/ejemplo", BASES: "tools/ejemplo-base" });
  assert.deepEqual(
    pie.map(({ tipo, repo }) => [tipo, repo]),
    [["app", REPO_APP], ["carrera", "ejemplo/carrera-ficticia"], ["base", "ejemplo/base-ficticia"]],
  );
});

test("la licencia del material sale de cada repo: su json o la primera línea de su LICENSE", () => {
  const dir = mkdtempSync(join(tmpdir(), "gufa-licencia-"));
  try {
    const repo = (nombre, licencia) => {
      const d = join(dir, nombre);
      mkdirSync(d);
      if (licencia) writeFileSync(join(d, "LICENSE"), `${licencia}\n\n Texto de la licencia.\n`);
      return d;
    };
    const sa = repo("sa", "Creative Commons Attribution-ShareAlike 4.0 International");
    const by = repo("by", "Creative Commons Attribution 4.0 International");
    const cc0 = repo("cc0", "CC0 1.0 Universal");
    const rara = repo("rara", "Una licencia que no conozco");
    const sin = repo("sin");
    assert.equal(licenciaDelRepo(sa), "CC-BY-SA-4.0");
    assert.equal(licenciaDelRepo(by), "CC-BY-4.0");
    assert.equal(licenciaDelRepo(cc0), "CC0-1.0");
    assert.equal(licenciaDelRepo(rara), null);
    assert.equal(licenciaDelRepo(sin), null);
    assert.equal(licenciaDelRepo(sa, "CC-BY-NC-4.0"), "CC-BY-NC-4.0", "manda la del json");

    const { licencias, sinDato } = licenciasDelMaterial([{ dir: sa }, { dir: by }, { dir: sa }, { dir: sin }], "en");
    assert.deepEqual(licencias, [
      { id: "CC-BY-SA-4.0", nombre: "CC BY-SA 4.0", url: "https://creativecommons.org/licenses/by-sa/4.0/deed.en" },
      { id: "CC-BY-4.0", nombre: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/deed.en" },
    ]);
    assert.equal(sinDato, true, "un repo sin licencia reconocible se avisa");
    assert.deepEqual(licenciasDelMaterial([{ dir: rara, licencia: "MIT" }]), { licencias: [{ id: "MIT", nombre: "MIT", url: null }], sinDato: false });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("CARRERAS_JSON usa otro archivo, con los dir tomados desde su carpeta", () => {
  const env = { CARRERAS_JSON: "tools/fixtures/sumar-carrera/carreras.json" };
  assert.deepEqual(carreras(env).map((c) => c.dir), [join(raiz, "tools/ejemplo"), join(raiz, "tools/fixtures/sumar-carrera/huerta")]);
  assert.deepEqual(bases(env).map((b) => b.dir), [join(raiz, "tools/ejemplo-base")]);
  assert.deepEqual(reposDelBuild(env).map((r) => r.repo), [REPO_APP, "ejemplo/carrera-ficticia", "ejemplo/huerta-ficticia", "ejemplo/base-ficticia", "ejemplo/capsulas-ficticias"]);
  // Las variables de carpetas siguen mandando sobre el archivo.
  assert.deepEqual(carreras({ ...env, CONTENT_DIR: "tools/ejemplo" }).map((c) => c.dir), [join(raiz, "tools/ejemplo")]);
});
