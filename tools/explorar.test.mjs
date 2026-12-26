// El explorador (docs/explorar.md): la página mínima de cada registro, la búsqueda en la dirección y las palabras que se
// buscan. Que el índice salga con el sitio y que se pueda usar lo prueba tools/probar-navegador.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { encontroLoPedido, escribirBusqueda, extractoDe, fraseDe, leerBusqueda, paginaDeRegistro, palabrasDe, TIPOS } from "../site/src/lib/explorar-registro.ts";
import { sinFuentes, sinPlantilla, texto } from "../site/src/lib/explorar-texto.ts";
import { raiz, RESERVADAS } from "./carrera.mjs";

const registro = { tipo: "clase", href: "/x/", titulo: "Leer «a < b» & `ls`", lugar: 'El "tramo"', capacidades: ["Leer **bien**.", "Contar"], temas: ["Signos"], cuerpo: "<p>El texto</p>" };

test("un registro lleva su título, su tipo, su orden y su capacidad, con lo de afuera escapado", () => {
  const html = paginaDeRegistro(registro, "es", 7);
  assert.match(html, /<html lang="es">/);
  assert.match(html, /<h1 data-pagefind-meta="title" data-pagefind-ignore>Leer «a &lt; b» &amp; ls<\/h1>/);
  assert.match(html, /data-pagefind-filter="tipo\[data-v\]" data-v="clase"/);
  assert.match(html, /data-pagefind-sort="orden\[data-v\]" data-v="7"/);
  assert.match(html, /data-pagefind-filter="lugar\[data-v\]" data-v="El &quot;tramo&quot;"/);
  assert.match(html, /data-pagefind-meta="capacidad\[data-v\]" data-v="Leer bien\."/);
  assert.ok(html.includes("<p>El texto</p>"));
  assert.doesNotMatch(html, /filter="(?:lengua|borrador)/, "lo que no tiene no se dice");
  assert.match(paginaDeRegistro({ ...registro, sinTraducir: "es", borrador: true }, "en", 0), /filter="lengua\[data-v\]" data-v="es".*filter="borrador/);
  assert.doesNotMatch(html, /meta="(?:tipo|lugar)/, "Pagefind busca en los datos: con el lugar, «agente» trae todas las clases del camino");
});

test("las fuentes no entran en el índice, y lo que habla de fuentes sí", () => {
  const cita = (p) => `<blockquote>\n<p>${p}</p>\n</blockquote>`;
  for (const p of [
    '<strong>Fuentes:</strong> <a href="x">Argentina.gob.ar, ¿Qué es el phishing?</a>, CC BY 4.0.', "<strong>Fuente.</strong> NIST.", "<strong>Solo consulta, en inglés:</strong> la guía.",
    '<strong>Sources:</strong> <a href="x">Argentina.gob.ar, ¿Qué es el phishing?</a> (What is phishing?), in Spanish.', "<strong>Source.</strong> NIST.", "<strong>For reference only:</strong> the guide.",
    "Las reglas de Python se explican con palabras propias a partir de <a>El tutorial de Python</a>. Solo enlace.", "The Python rules are explained in our own words from <a>The Python Tutorial</a>. Link only.",
    "La idea es de Gradient descent, de Google for Developers, CC BY 4.0. Cambios: tablas propias.", "The idea is from Gradient descent, by Google for Developers, CC BY 4.0. Changes: our own tables.",
    "Consulta en inglés, solo enlace. Oscar Levin, §4.5.", "English reference, link only. Oscar Levin, §4.5.", '<a href="#fuentes">Fuentes</a>', '<a href="#fuentes">Sources</a>',
    "Adaptación de colaboradores de Wikipedia, CC BY-SA 4.0.", "Adapted from Wikipedia contributors, CC BY-SA 4.0.",
  ]) assert.equal(sinFuentes(`<p>Antes</p>${cita(p)}<p>Después</p>`).replace(/<\/?blockquote>|\n/g, ""), "<p>Antes</p><p>Después</p>", p);
  for (const p of [
    "Una fuente primaria puede fallar: mirá quién la escribió.", "La fuente y el destino no se intercambian.", "En el <strong>phishing</strong> alguien aparenta ser de confianza.", "CC BY permite adaptar una obra si se nombra a quien la hizo.", "El archivo sigue ahí, y ahora con un solo enlace.", "For the program, cafÃ© is a token like any other.",
    "Source and destination aren’t interchangeable. The reply leaves.", "A primary source can fail: look at who wrote it.", "In <strong>phishing</strong> someone poses as trustworthy.",
  ]) assert.equal(sinFuentes(cita(p)), cita(p), p);
  // La lista de fuentes se va entera, del nivel que sea su título (en los atajos es h4), hasta el próximo igual o más alto.
  for (const titulo of ["Para seguir leyendo", "Fuentes de este bloque", "Further reading", "Sources for this block"]) {
    for (const [n, sigue] of [[4, "<h4>Otra cosa</h4><p>b</p>"], [4, "<h2>Otra cosa</h2><p>b</p>"], [2, "<h2>Otra cosa</h2><p>b</p>"], [4, ""]])
      assert.equal(sinFuentes(`<h3>Antes</h3><p>a</p><h${n} id="s">${titulo}</h${n}><ul><li>Un libro</li></ul><h5>Más</h5><ul><li>Otro</li></ul>${sigue}`), `<h3>Antes</h3><p>a</p>${sigue}`, `${titulo}, h${n}`);
  }
  assert.equal(sinFuentes("<h2>Las dos fuentes</h2><ul><li>Un parte</li></ul>"), "<h2>Las dos fuentes</h2><ul><li>Un parte</li></ul>");
});

test("el texto entre etiquetas no conserva ninguna, ni a medias", () => {
  assert.equal(texto('<p class="x">Uno <b>dos</b>\n tres</p>'), "Uno dos tres");
  for (const roto of ["<scr<b>ipt>alert(1)</script>", "<<b>script>x", "<script", "a <script src=x", "<p>a</p><script", "<<<script>>>", "<>script<>", "a<b"]) assert.doesNotMatch(texto(roto), /[<>]/, roto);
});

test("lo que se repite igual en muchas páginas es plantilla", () => {
  const paginas = ["uno", "dos", "tres", "cuatro", "cinco"].map((x) => `<h2 id="${x}">Para llevarte</h2><p>Lo de ${x}.</p><p>To take away</p>`);
  assert.deepEqual(sinPlantilla(paginas), ["uno", "dos", "tres", "cuatro", "cinco"].map((x) => `<p>Lo de ${x}.</p>`));
  assert.deepEqual(sinPlantilla(paginas.slice(1)), paginas.slice(1), "en pocas páginas, se queda");
  assert.deepEqual(sinPlantilla(["<p>a</p>".repeat(9)]), ["<p>a</p>".repeat(9)], "nueve veces en una sola página no es plantilla");
});

test("la búsqueda va y vuelve por la dirección, y lo raro no rompe", () => {
  for (const b of [{ q: "leer & contar #1 «ñ»", tipo: "clase" }, { q: "", tipo: "atajo" }, { q: "a+b", tipo: null }]) assert.deepEqual(leerBusqueda(escribirBusqueda(b)), b);
  assert.equal(escribirBusqueda({ q: "  ", tipo: null }), "");
  assert.deepEqual(leerBusqueda("#q=x&tipo=otro"), { q: "x", tipo: null });
  assert.deepEqual(leerBusqueda("#main"), { q: "", tipo: null });
  assert.equal(leerBusqueda(`#q=${"a".repeat(900)}`).q.length, 200);
  assert.doesNotThrow(() => leerBusqueda("#q=%E0%A4%A"));
});

test("se buscan las palabras que dicen algo", () => {
  assert.equal(palabrasDe("quiero aprender a programar en Python", "es"), "programar Python");
  assert.equal(palabrasDe("¿Cómo hacer una API?", "es"), "API?");
  assert.equal(palabrasDe("aprender sobre caridad", "es"), "caridad", "pedir también «sobre» daría cero resultados");
  assert.equal(palabrasDe("aprender python", "es"), "python");
  assert.equal(palabrasDe("how to test an agent", "en"), "test agent");
  assert.equal(palabrasDe("cómo hacer", "es"), "cómo hacer", "si no queda nada, va entera");
  assert.equal(palabrasDe('"qué es un sesgo"', "es"), '"qué es un sesgo"', "entre comillas va tal cual");
  assert.equal(palabrasDe("como hacer", "fr"), "como hacer", "un idioma sin lista no pierde nada");
});

test("con una sola palabra clave, la frase exacta va primero", () => {
  assert.equal(fraseDe("Cuándo parar", "es"), '"Cuándo parar"');
  assert.equal(fraseDe("quiero aprender sobre caridad", "es"), '"sobre caridad"');
  for (const q of ["caridad", "aprender caridad", "programar en Python", "cómo hacer", '"qué es un sesgo"', ""]) assert.equal(fraseDe(q, "es"), "", q);
});

test("lo que se parece solo en unas letras no cuenta como encontrado", () => {
  for (const [q, hallada] of [["kubernetes", "k"], ["zzqxwv", "z,"], ["xilofon", "ESXi."], ["cortafuegos", "corta"], ["blockchain", "blocked."], ["contraseña kubernetes", "contraseña k"]]) assert.equal(encontroLoPedido(q, [hallada]), false, q);
  for (const [q, hallada] of [["contrasenia", "Contraseñas:"], ["running", "run"], ["copies", "copy"], ["corriendo", "correr"], ["conectividad", "conectar"], ["ia", "IA."], ["programar Python", "programa python"], ["firmar", "«Firmas»"], ["API?", "una API"]]) assert.equal(encontroLoPedido(q, [hallada]), true, q);
});

test("el extracto muestra dónde hay más, tal como está escrito", () => {
  const content = `uno dos ${"x ".repeat(40)}el &lt; y el <b> juntos`;
  const palabras = content.split(/\s+/);
  const trozos = extractoDe(content, [0, palabras.indexOf("&lt;"), palabras.indexOf("<b>")]);
  assert.deepEqual(trozos.filter((t) => t.marcada).map((t) => t.texto), [" &lt;", " <b>"]);
  assert.equal(trozos[0].texto, "…");
  assert.deepEqual(extractoDe("hola", []), []);
  // La capacidad ya se ve en el resultado: el extracto muestra dónde se explica, y si no hay otro lugar, nada.
  const conCapacidad = "Reconocer phishing. En el phishing alguien miente.";
  assert.deepEqual(extractoDe(conCapacidad, [1, 4], "Reconocer phishing").map((t) => t.texto).join(""), "En el phishing alguien miente.");
  assert.deepEqual(extractoDe(conCapacidad, [1], "Reconocer phishing"), []);
});

test("cada tipo tiene sus textos en los dos idiomas, y ningún camino puede llamarse explorar", () => {
  for (const idioma of ["es", "en"]) {
    const { explorar } = JSON.parse(readFileSync(join(raiz, `site/src/textos/${idioma}.json`), "utf8"));
    for (const tipo of TIPOS) assert.ok(explorar.tipos[tipo] && explorar.filtros[tipo], `${idioma}: ${tipo}`);
  }
  assert.ok(RESERVADAS.includes("explorar"));
});
