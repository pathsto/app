// Un repo que se mudó (de dueño o de nombre): caminos.json lo dice con "antes" en su línea, y la app usa siempre el
// nombre de ahora, aunque el repo de contenido todavía diga el de antes (su "repo" o el "desde" de un tramo común).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { raiz, renombres, repoVigente, conReposVigentes, avisosDeRepos, leerBases } from "./carrera.mjs";
import { reposDelPie } from "./pie.mjs";
import { validarContenido } from "./validar.mjs";

const EJEMPLO = join(raiz, "tools/ejemplo");
const EJEMPLO_BASE = join(raiz, "tools/ejemplo-base");

function conConfig(config, prueba) {
  const dir = mkdtempSync(join(tmpdir(), "repos-"));
  const archivo = join(dir, "caminos.json");
  writeFileSync(archivo, JSON.stringify(config));
  const antes = process.env.CAMINOS_JSON;
  process.env.CAMINOS_JSON = archivo;
  try {
    return prueba(archivo);
  } finally {
    if (antes === undefined) delete process.env.CAMINOS_JSON;
    else process.env.CAMINOS_JSON = antes;
    rmSync(dir, { recursive: true, force: true });
  }
}

const CONFIG = {
  caminos: [{ repo: "nuevo/carrera-ficticia", antes: ["ejemplo/carrera-ficticia"], dir: EJEMPLO }],
  bases: [{ repo: "nuevo/base-ficticia", antes: ["ejemplo/base-ficticia", "mas-viejo/base"], dir: EJEMPLO_BASE }],
};

test("los nombres de antes de caminos.json llevan al de ahora, y los demás quedan como están", () => {
  conConfig(CONFIG, (archivo) => {
    const mapa = renombres(archivo);
    assert.equal(repoVigente("ejemplo/base-ficticia", mapa), "nuevo/base-ficticia");
    assert.equal(repoVigente("mas-viejo/base", mapa), "nuevo/base-ficticia");
    assert.equal(repoVigente("nuevo/base-ficticia", mapa), "nuevo/base-ficticia");
    assert.equal(repoVigente("otro/repo", mapa), "otro/repo");
    assert.equal(repoVigente(undefined, mapa), undefined);
    // Sin "antes", nada cambia.
    conConfig({ caminos: [{ repo: "a/b" }] }, (otro) => assert.equal(renombres(otro).size, 0));
  });
});

test("un plan con los nombres de antes se lee con los de ahora, sin tocar el original", () => {
  conConfig(CONFIG, (archivo) => {
    const mapa = renombres(archivo);
    const plan = { id: "x", repo: "ejemplo/carrera-ficticia", materias: [{ id: "a" }, { id: "b", desde: "ejemplo/base-ficticia" }] };
    const leido = conReposVigentes(plan, mapa);
    assert.equal(leido.repo, "nuevo/carrera-ficticia");
    assert.deepEqual(leido.materias, [{ id: "a" }, { id: "b", desde: "nuevo/base-ficticia" }]);
    assert.equal(plan.repo, "ejemplo/carrera-ficticia");
    assert.equal(plan.materias[1].desde, "ejemplo/base-ficticia");
    assert.equal(avisosDeRepos("camino.json", plan, mapa).length, 2);
    assert.deepEqual(avisosDeRepos("camino.json", leido, mapa), []);
  });
});

test("el validador acepta un tramo común con el nombre de antes de su base, con un aviso", () => {
  conConfig(CONFIG, () => {
    const bases = leerBases([{ dir: EJEMPLO_BASE }]);
    assert.equal(bases[0].repo, "nuevo/base-ficticia", "la base se lee con su nombre de ahora");
    const { errores, avisos } = validarContenido(EJEMPLO, "nuevo/carrera-ficticia", bases);
    assert.deepEqual(errores, []);
    assert.ok(avisos.some((a) => a.includes("ejemplo/base-ficticia") && a.includes("nuevo/base-ficticia")), avisos.join("\n"));
    assert.ok(avisos.some((a) => a.includes("ejemplo/carrera-ficticia") && a.includes("nuevo/carrera-ficticia")), avisos.join("\n"));
  });
});

test("el pie enlaza los repos con su nombre de ahora", () => {
  conConfig(CONFIG, () => {
    const pie = reposDelPie({ carreras: [{ dir: EJEMPLO, repo: "ejemplo/carrera-ficticia", titulo: "Ficticia" }], bases: [{ dir: EJEMPLO_BASE, titulo: "Base" }], configuradas: [{ dir: EJEMPLO_BASE, repo: "ejemplo/base-ficticia" }] });
    assert.deepEqual(pie.slice(1).map((r) => r.repo), ["nuevo/carrera-ficticia", "nuevo/base-ficticia"]);
  });
});
