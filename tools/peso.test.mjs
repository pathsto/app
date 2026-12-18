// La medición del peso de las páginas (tools/peso.mjs): el desglose de una página, el total del sitio y el tope.
// La prueba de verdad corre en el CI sobre el sitio armado (node tools/peso.mjs --armar); acá, sobre páginas de juguete.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { desglose, marcosPasados, medirSitio, pasadas, TOPE_KB } from "./peso.mjs";

const tools = dirname(fileURLToPath(import.meta.url));

const pagina = (relleno = "") => `<!doctype html><html><head><title>x</title><style>a{}</style></head><body>
<header class="encabezado"><svg viewBox="0 0 32 32"><path d="M1 31C2 21 25 22 17 18Z"></path></svg></header>
<main><div class="gufa-navegacion caja"><nav class="migas"><a href="/">Inicio</a></nav><div>adentro</div></div><h1>Clase</h1><svg class="diagrama"><g></g></svg><p>${relleno}</p></main>
<footer class="gufa-pie">pie</footer><script>1</script></body></html>`;

test("el desglose separa contenido, barra, encabezado y pie, y cuenta los íconos fuera del contenido", () => {
  const html = pagina("hola");
  const d = desglose(html);
  assert.equal(d.total, Buffer.byteLength(html));
  assert.ok(d.contenido > 0 && d.contenido < d.total);
  assert.match(html.slice(html.indexOf('<div class="gufa-navegacion'), html.indexOf('<div class="gufa-navegacion') + d.barra), /<\/div>$/, "la navegación termina en su propio cierre, no en el de un <div> de adentro");
  assert.ok(d.barra > 100);
  assert.equal(d.cantidadIconos, 1, "el SVG del contenido (un diagrama) no cuenta como ícono");
  const barraContenidos = '<nav class="gufa-contenidos" id="contenidos"><ol><li><a href="/x/">Clase 1</a><nav>adentro</nav></li></ol></nav>';
  const conContenidos = desglose(html.replace("<main>", `${barraContenidos}<main>`));
  assert.equal(conContenidos.barra, d.barra + Buffer.byteLength(barraContenidos), "la barra de contenidos de una clase cuenta como barra, entera");
  assert.ok(d.encabezado > 0 && d.pie > 0 && d.cabeza > 0 && d.scripts > 0 && d.estilos > 0);
  assert.equal(d.marco, d.total - d.contenido + d.barra, "el marco es todo menos <main>, con la navegación de la carrera");
  assert.equal(desglose(pagina("x".repeat(5000))).marco, d.marco, "el marco no crece con el contenido");
});

test("el total del sitio, las páginas de la más pesada a la más liviana, sin las redirecciones, y el tope", () => {
  const dist = mkdtempSync(join(tmpdir(), "gufa-peso-"));
  try {
    mkdirSync(join(dist, "a"));
    mkdirSync(join(dist, "vieja"));
    writeFileSync(join(dist, "index.html"), pagina());
    writeFileSync(join(dist, "a", "index.html"), pagina("x".repeat(3000)));
    writeFileSync(join(dist, "vieja", "index.html"), '<!doctype html><title>Redirecting to: /a/</title><meta http-equiv="refresh" content="0;url=/a/">');
    writeFileSync(join(dist, "estilo.css"), "a{}");
    const sitio = medirSitio(dist);
    assert.deepEqual(sitio.paginas.map((p) => p.ruta), ["/a/", "/"]);
    assert.equal(sitio.archivos, 4);
    assert.ok(sitio.total > sitio.html);
    assert.deepEqual(pasadas(sitio.paginas, 3).map((p) => p.ruta), ["/a/"]);
    assert.deepEqual(pasadas(sitio.paginas), [], `con el tope de ${TOPE_KB} KB ninguna`);
    assert.deepEqual(marcosPasados(sitio.paginas, 0.1).map((p) => p.ruta), ["/a/", "/"], "el marco de las dos pasa un tope chico");
    assert.deepEqual(marcosPasados(sitio.paginas), []);
    // La herramienta falla si alguna página pasa el tope, e imprime el total del sitio.
    const salida = execFileSync(process.execPath, [join(tools, "peso.mjs"), "--dist", dist], { encoding: "utf8" });
    assert.match(salida, /Total del sitio: .* KB en 4 archivos; 2 páginas HTML/);
    assert.throws(() => execFileSync(process.execPath, [join(tools, "peso.mjs"), "--dist", dist, "--tope", "3"], { stdio: "pipe" }), /pesa .* más que el tope de 3 KB/);
    assert.throws(() => execFileSync(process.execPath, [join(tools, "peso.mjs"), "--dist", dist, "--tope-marco", "0.1"], { stdio: "pipe" }), /el marco de \/a\/ .* pesa .* más que el tope de 0.1 KB/);
  } finally {
    rmSync(dist, { recursive: true, force: true });
  }
});
