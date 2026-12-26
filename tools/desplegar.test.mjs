// El despliegue en Cloudflare (tools/desplegar.mjs, docs/cloudflare.md): si el sitio entra en los límites de los archivos
// estáticos de Workers, y lo que necesita Workers Builds (el comando de armado y la versión de Node).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { caminosClonados, revisarRedirects, revisarSitio, usoDelSitio, reposDeContenido, LIMITES, commitDeLaApp, versionArmada } from "./desplegar.mjs";
import { raiz } from "./carrera.mjs";

test("revisarRedirects: el formato y los límites de Workers", () => {
  assert.deepEqual(revisarRedirects("# comentario\n/materias/a /c/tramos/a/ 301\n/materias/a/ /c/tramos/a/ 301\n"), []);
  assert.match(revisarRedirects("/a /b 200\n").join(), /no entiende/);
  const muchas = Array.from({ length: LIMITES.redireccionesFijas + 1 }, (_, i) => `/v/${i} /n/${i}/ 301`).join("\n");
  assert.match(revisarRedirects(muchas).join(), /2001 redirecciones fijas/);
  assert.deepEqual(revisarRedirects("/blog/* /posts/:splat 301\n"), [], "las dinámicas cuentan aparte");
});

test("revisarSitio: un sitio chico pasa; el _redirects que arma astro.config.mjs tiene la forma que lee Workers", () => {
  const dir = mkdtempSync(join(tmpdir(), "desplegar-"));
  try {
    mkdirSync(join(dir, "a"));
    writeFileSync(join(dir, "a/index.html"), "<p>hola</p>");
    writeFileSync(join(dir, "_redirects"), "# Las direcciones de antes\n/materias/x /c/tramos/x/ 301\n/materias/x/ /c/tramos/x/ 301\n");
    assert.deepEqual(revisarSitio(dir), []);
    assert.match(usoDelSitio(dir), /^2 de 20000 archivos.* 2 de 2000 redirecciones fijas y 0 de 100 dinámicas$/);
    const revisar = () => spawnSync(process.execPath, ["tools/desplegar.mjs", "revisar", "--dist", dir], { cwd: raiz, encoding: "utf8" });
    assert.equal(revisar().status, 0);
    assert.ok(!existsSync(join(dir, "version.json")), "revisar no escribe nada");
    writeFileSync(join(dir, "_redirects"), Array.from({ length: LIMITES.redireccionesFijas + 1 }, (_, i) => `/v/${i} /n/${i}/ 301\n`).join(""));
    const pasado = revisar();
    assert.equal(pasado.status, 1, "el CI se corta si no entra");
    assert.match(pasado.stderr, /2001 redirecciones fijas y Workers acepta 2000/);
    writeFileSync(join(dir, "_redirects"), "/materias/x\n");
    assert.equal(revisarSitio(dir).length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("reposDeContenido: los caminos, las bases y los cursos de caminos.json, con su rama", () => {
  const config = JSON.parse(readFileSync(join(raiz, "caminos.json"), "utf8"));
  const esperados = [...config.caminos, ...config.bases, ...config.capsulas, ...config.atajos].map((x) => x.repo);
  const lista = reposDeContenido();
  assert.deepEqual(lista.map((x) => x.repo), esperados);
  for (const x of lista) assert.ok(x.rama, `${x.repo} tiene rama`);
});

test("desplegar: los repos van donde los clona traer-carreras", () => {
  const config = { caminos: [{ repo: "x/camino", antes: ["y/viejo"] }], bases: [{ repo: "x/base", rama: "otra" }], capsulas: [], atajos: [{ repo: "x/cortos" }] };
  const c = caminosClonados(config, "/tmp/repos");
  assert.deepEqual(c.caminos, [{ repo: "x/camino", antes: ["y/viejo"], dir: "/tmp/repos/camino" }]);
  assert.equal(c.atajos[0].dir, "/tmp/repos/cortos");
  assert.deepEqual(c.bases, [{ repo: "x/base", rama: "otra", dir: "/tmp/repos/base" }]);
  assert.deepEqual(caminosClonados({ carreras: [{ repo: "x/viejo" }] }, "/r").caminos, [{ repo: "x/viejo", dir: "/r/viejo" }], "el formato de antes");
});

test("package.json: npm run desplegar (a mano) y npm run armar:cloudflare (el build command de Workers Builds)", () => {
  const { scripts } = JSON.parse(readFileSync(join(raiz, "package.json"), "utf8"));
  assert.equal(scripts.desplegar, "node tools/desplegar.mjs desplegar");
  assert.equal(scripts["armar:cloudflare"], "node tools/desplegar.mjs armar");
});

test("el commit de la app: el de Workers Builds o GitHub si es un SHA; si dice la rama o falta, el del checkout", () => {
  const [ci, gh, checkout] = ["a", "b", "c"].map((x) => x.repeat(40));
  const de = (env) => commitDeLaApp(env, () => checkout);
  assert.equal(de({ WORKERS_CI_COMMIT_SHA: ci, GITHUB_SHA: gh }), ci);
  assert.equal(de({ GITHUB_SHA: gh }), gh);
  for (const v of ["main", "", "a1b2c3d", `${ci}\n`, undefined]) assert.equal(de({ WORKERS_CI_COMMIT_SHA: v }), checkout, String(v));
  assert.equal(de({ WORKERS_CI_COMMIT_SHA: "main", GITHUB_SHA: gh }), gh);
  assert.equal(de({}), checkout);
});

test("version.json dice el commit del checkout si el build trae la rama", (t) => {
  const antes = { ...process.env };
  t.after(() => Object.assign(process.env, antes));
  delete process.env.GITHUB_SHA;
  process.env.WORKERS_CI_COMMIT_SHA = "main";
  t.after(() => "WORKERS_CI_COMMIT_SHA" in antes || delete process.env.WORKERS_CI_COMMIT_SHA);
  assert.match(versionArmada([]).app, /^[0-9a-f]{40}$/);
});

test("Workers Builds: Node fijo en .node-version, igual que el mínimo de engines (Astro no arranca con menos)", () => {
  const version = readFileSync(join(raiz, ".node-version"), "utf8").trim();
  assert.match(version, /^\d+\.\d+\.\d+$/);
  const { engines } = JSON.parse(readFileSync(join(raiz, "package.json"), "utf8"));
  assert.equal(engines.node, `>=${version}`);
});

test("un solo camino de despliegue: Workers Builds, sin workflow de despliegue en GitHub", () => {
  assert.equal(existsSync(join(raiz, ".github/workflows/deploy.yml")), false);
  const doc = readFileSync(join(raiz, "docs/cloudflare.md"), "utf8");
  for (const valor of ["npm run armar:cloudflare", "npx wrangler deploy", "PATHSTO_DEPLOY_HOOK", "Deploy Hooks"]) assert.ok(doc.includes(valor), `docs/cloudflare.md dice ${valor}`);
});
