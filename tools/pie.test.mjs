// El pie del sitio: lista el repo de la app y el de cada carrera y cada base de carreras.json, sin nada escrito en el código.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { configuradas, basesConfiguradas, raiz } from "./carrera.mjs";
import { reposDelPie, reposDelBuild, REPO_APP } from "./pie.mjs";

// Lo leído de cada carpeta, sin repo propio: el pie lo toma de carreras.json. Los tests no necesitan las carreras clonadas.
const sinRepo = (lista) => lista.map(({ dir }, i) => ({ dir, titulo: `Título ${i}` }));

test("el pie lista la app y cada repo de carreras.json, carreras y bases, en su orden", () => {
  const json = JSON.parse(readFileSync(join(raiz, "carreras.json"), "utf8"));
  const cs = configuradas();
  const bs = basesConfiguradas();
  const repos = reposDelPie({ carreras: sinRepo(cs), bases: sinRepo(bs), configuradas: [...cs, ...bs] }).map((r) => r.repo);
  assert.deepEqual(repos, [REPO_APP, ...json.carreras.map((c) => c.repo), ...(json.bases ?? []).map((b) => b.repo)]);
});

test("sumar una carrera a carreras.json la suma al pie", () => {
  const dir = mkdtempSync(join(tmpdir(), "gufa-pie-"));
  try {
    const archivo = join(dir, "carreras.json");
    const json = JSON.parse(readFileSync(join(raiz, "carreras.json"), "utf8"));
    json.carreras.push({ repo: "alguien/gufa_otra_carrera" });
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
