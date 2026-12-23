// Lectura larga, voz y video: lo que se puede probar sin navegador. Node corre el .ts sacándole los tipos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { indexar, envolverTablas, conAmpliar } from "../site/src/lib/lectura.ts";
import { ordenarVoces, oraciones, puntaje } from "../site/src/lib/voz.ts";
import { embedVimeo, archivoVideo, reloj, tramoVideo } from "../site/src/lib/video.ts";

test("indexar pone ids con el prefijo del paso y arma el índice de h2 y h3", () => {
  const { html, secciones } = indexar("<h1>Decidir (7 min)</h1><h2>1. Del objeto a lo que vale</h2><p>x</p><h3>Qué <em>pasa</em> acá</h3><h2>1. Del objeto a lo que vale</h2>", "lectura");
  assert.deepEqual(secciones, [
    { id: "lectura-1-del-objeto-a-lo-que-vale", texto: "1. Del objeto a lo que vale", nivel: 2 },
    { id: "lectura-que-pasa-aca", texto: "Qué pasa acá", nivel: 3 },
    { id: "lectura-1-del-objeto-a-lo-que-vale-2", texto: "1. Del objeto a lo que vale", nivel: 2 },
  ]);
  assert.match(html, /<h1>Decidir<\/h1>/, "saca el (7 min) del título");
  assert.match(html, /<h3 id="lectura-que-pasa-aca">Qué <em>pasa<\/em> acá<\/h3>/);
});

test("envolverTablas mete cada tabla en una caja con foco y nombrada por sus encabezados", () => {
  const html = envolverTablas('<p>a</p><table>\n<thead><tr><th>Propiedad</th><th align="left">Caso &quot;ficticio&quot;</th></tr></thead><tbody><tr><td>x</td><td>y</td></tr></tbody></table><table><tr><td>z</td></tr></table>');
  assert.equal((html.match(/<div class="gufa-tabla" role="region" tabindex="0"/g) ?? []).length, 2);
  assert.match(html, /aria-label="Tabla: Propiedad, Caso &quot;ficticio&quot;"><table>/);
  assert.match(html, /aria-label="Tabla"><table><tr><td>z<\/td><\/tr><\/table><\/div>$/);
});

test("indexar respeta un id que ya venga en el encabezado", () => {
  const { html, secciones } = indexar('<h2 id="propio">Hola</h2>', "l");
  assert.equal(html, '<h2 id="propio">Hola</h2>');
  assert.deepEqual(secciones, []);
});

const v = (name, lang) => ({ name, lang });

test("ordenarVoces prefiere es-AR y Latinoamérica, después España, y saca las de efectos", () => {
  const voces = [v("Mónica", "es-ES"), v("Grandpa (Spanish (Mexico))", "es-MX"), v("Samantha", "en-US"), v("Paulina", "es-MX"), v("Diego", "es-AR"), v("Google español de Estados Unidos", "es-US")];
  assert.deepEqual(ordenarVoces(voces).map((x) => x.name), ["Diego", "Google español de Estados Unidos", "Paulina", "Mónica"]);
});

test("ordenarVoces deja las de efectos si no hay otra en castellano", () => {
  assert.deepEqual(ordenarVoces([v("Eddy (Spanish (Spain))", "es-ES"), v("Alex", "en-US")]).map((x) => x.name), ["Eddy (Spanish (Spain))"]);
  assert.ok(puntaje(v("Google español", "es-ES")) < puntaje(v("Mónica", "es-ES")));
});

test("oraciones corta por oración y parte las muy largas en comas", () => {
  const t = "Inés coordina un taller. ¿Qué pasa si se corta la luz? Nada grave.";
  assert.deepEqual(oraciones(t).map(([a, b]) => t.slice(a, b).trim()), ["Inés coordina un taller.", "¿Qué pasa si se corta la luz?", "Nada grave."]);
  const larga = `${"una parte de la oración, ".repeat(20)}fin.`;
  const partes = oraciones(larga);
  assert.ok(partes.length > 1);
  assert.ok(partes.every(([a, b]) => b - a <= 220));
  assert.equal(partes.map(([a, b]) => larga.slice(a, b)).join(""), larga);
});

test("embedVimeo arma el reproductor sin seguimiento", () => {
  assert.equal(embedVimeo("https://vimeo.com/123456789"), "https://player.vimeo.com/video/123456789?dnt=1");
  assert.equal(embedVimeo("https://vimeo.com/123456789", "1:30"), "https://player.vimeo.com/video/123456789?dnt=1#t=90s");
  assert.equal(embedVimeo("https://ejemplo.invalid/video"), null);
});

test("archivoVideo acepta archivos https y marca el tramo", () => {
  assert.equal(archivoVideo("https://ejemplo.org/clase.mp4"), "https://ejemplo.org/clase.mp4");
  assert.equal(archivoVideo("https://ejemplo.org/clase.webm", "0:10", "1:00"), "https://ejemplo.org/clase.webm#t=10,60");
  assert.equal(archivoVideo("http://ejemplo.org/clase.mp4"), null);
  assert.equal(archivoVideo("https://www.youtube.com/watch?v=abcdef12345"), null);
});

test("reloj escribe los tiempos sin ceros de más", () => {
  assert.equal(reloj(152), "2:32");
  assert.equal(reloj(45), "0:45");
  assert.equal(reloj(600), "10:00");
  assert.equal(reloj(3725), "1:02:05");
});

test("tramoVideo dice cuánto dura el video entero o qué parte mirar", () => {
  // El caso de la clase 1: desde 00:00 hasta 02:32, sin minutos en la ficha.
  assert.deepEqual(tramoVideo("00:00", "02:32"), { texto: "dura 2:32", entero: true });
  assert.deepEqual(tramoVideo(undefined, "02:32", 3), { texto: "dura 2:32", entero: true });
  assert.deepEqual(tramoVideo("01:10", "02:32"), { texto: "mirá de 1:10 a 2:32", entero: false });
  assert.deepEqual(tramoVideo("1:05:00", "1:10:30"), { texto: "mirá de 1:05:00 a 1:10:30", entero: false });
  assert.deepEqual(tramoVideo("00:45"), { texto: "mirá desde 0:45", entero: false });
  // Desde el principio de un video bastante más largo: es solo el comienzo.
  assert.deepEqual(tramoVideo("00:00", "02:32", 40), { texto: "mirá los primeros 2:32", entero: false });
  // Un hasta que no pasa al desde no se muestra como tramo.
  assert.deepEqual(tramoVideo("03:00", "02:00"), { texto: "mirá desde 3:00", entero: false });
  assert.equal(tramoVideo(), null);
  assert.equal(tramoVideo("00:00"), null);
});

test("tramoVideo y envolverTablas en inglés", () => {
  assert.deepEqual(tramoVideo("01:10", "02:32", undefined, "en"), { texto: "watch from 1:10 to 2:32", entero: false });
  assert.deepEqual(tramoVideo("00:00", "02:32", undefined, "en"), { texto: "lasts 2:32", entero: true });
  assert.match(envolverTablas("<table><tr><th>A</th></tr></table>", "Table"), /aria-label="Table: A"/);
});

const AMPLIAR = { nombre: "Diagrama", ampliar: "Ver diagrama completo", cerrar: "Cerrar" };

test("conAmpliar suma un enlace a cada imagen con texto y deja su alternativo una sola vez", () => {
  const img = '<img src="/medios/img/a.svg" alt="Dos cajas" width="1200" height="700" data-ampliar="800" loading="lazy">';
  const html = conAmpliar(`<p>${img}</p><ul><li>Así: ${img}</li></ul><p><img src="/medios/img/b.webp" alt="Foto"></p>`, AMPLIAR);
  assert.match(html, /^<p><img [^>]*><\/p><div class="gufa-ampliar" data-desde="800"><style>@container \(min-width:800px\)\{\[data-desde="800"\]>a\{display:none\}\}<\/style><a href="\/medios\/img\/a\.svg"[^>]*>Ver diagrama completo<\/a><\/div>/);
  assert.match(html, /<li>Así: <img [^>]*><span class="gufa-ampliar"/, "dentro de un renglón, sin un div adentro del texto");
  assert.equal(html.match(/class="gufa-ampliar"/g).length, 2, "la foto no lleva enlace");
  assert.equal(html.match(/alt="Dos cajas"/g).length, 2);
  assert.doesNotMatch(html, /data-ampliar/);
  assert.equal(conAmpliar(`<p><a href="/z">${img}</a></p>`, AMPLIAR), `<p><a href="/z">${img.replace(' data-ampliar="800"', "")}</a></p>`, "una imagen que ya es un enlace no lleva otro adentro");
});

test("conAmpliar nombra el diagrama del build y lo enlaza a su SVG, con cómo volver sin JavaScript", () => {
  const figura = '<figure class="gufa-diagrama" tabindex="0" style="overflow-x:auto"><svg id="d1" role="img" aria-label="A lleva a B" style="--bg:x;width:640px;max-width:none;height:auto"><text>A</text></svg></figure>\n';
  const html = conAmpliar(figura, AMPLIAR, "en");
  assert.match(html, /^<figure class="gufa-diagrama" aria-label="Diagrama" tabindex="0"/);
  assert.match(html, /<\/figure><div class="gufa-ampliar" data-desde="640" lang="en" id="d1-ampliar">/);
  assert.match(html, /<a href="#d1"[^>]*>Ver diagrama completo<\/a><a class="gufa-ampliar-cerrar" href="#d1-ampliar">Cerrar<\/a><\/div>\n$/);
  assert.equal(html.match(/A lleva a B/g).length, 1);
});
