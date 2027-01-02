// Sumar una carrera es nombrar su repo en carreras.json y nada más.
// 1. Arma el sitio con tools/fixtures/sumar-carrera/carreras.json (CARRERAS_JSON), que suma una carrera ficticia, huerta,
//    a la carrera y la base de ejemplo, y mira que aparezca con sus materias y sus clases: portada, barra lateral, inicio,
//    mapa, materia, clase (con su palabra clave de Wikipedia), la materia común de la base y el pie con su repo y su licencia.
//    Suma también, igual, el curso en cápsulas de ejemplo: su página, la de su unidad y sus preguntas para el repaso.
// 2. Mira que el código de la app no nombre ninguna carrera, base ni curso en cápsulas: ni los de carreras.json ni los ficticios.
// El armado tarda unos segundos; no necesita las carreras de carreras.json clonadas (las usa si están, para el punto 2).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, writeFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { raiz, configuradas, basesConfiguradas, capsulasConfiguradas } from "./carrera.mjs";
import { rutaPlan } from "./formato.mjs";
import { tramoDeAntes } from "../deploy/sitio.mjs";

const CONFIG = "tools/fixtures/sumar-carrera/carreras.json";
const CACHE = "tools/fixtures/sumar-carrera/wikipedia.json";
const FICTICIA = JSON.parse(readFileSync(join(raiz, "tools/fixtures/sumar-carrera/huerta/carrera.json"), "utf8"));

test("una carrera sumada solo en carreras.json aparece en el sitio armado con sus materias y sus clases", { timeout: 240_000 }, () => {
  // Dentro de site/ y no en /tmp: el armado mueve archivos con rename, que no cruza discos.
  const dist = mkdtempSync(join(raiz, "site", "dist-prueba-"));
  try {
    // Las palabras clave de Wikipedia salen de la caché del fixture, sin pedir nada a la red ni tocar site/wikipedia.json.
    const env = { ...process.env, ATAJOS: "", CARRERAS_JSON: CONFIG, WIKIPEDIA_CACHE: CACHE, WIKIPEDIA: "no" };
    const cacheSitio = readFileSync(join(raiz, "site/wikipedia.json"), "utf8");
    for (const v of ["CAMINOS", "CARRERAS", "CONTENT_DIR", "BASES", "CAPSULAS"]) delete env[v]; // la lista sale solo del archivo
    // npm run build -w site corre antes el validador (prebuild), con la misma config.
    execFileSync("npm", ["run", "build", "-w", "site", "--", "--outDir", dist], { cwd: raiz, env, stdio: ["ignore", "pipe", "pipe"] });
    const pagina = (ruta) => {
      const archivo = join(dist, ruta, "index.html");
      assert.ok(existsSync(archivo), `falta la página /${ruta}/`);
      return readFileSync(archivo, "utf8");
    };

    const portada = pagina("");
    for (const idioma of ["", "en"]) {
      const inicio = pagina(idioma);
      assert.doesNotMatch(inicio, /\b(?:curso|course)s?\b/i);
      assert.doesNotMatch(inicio.slice(inicio.indexOf("<footer")), /\b(?:atajos|shortcuts)\b/i);
      assert.match(inicio, idioma ? /2 capsules · 4 min of reading and questions/ : /2 cápsulas · 4 min de lectura y preguntas/);
      assert.doesNotMatch(inicio, /id="atajos"|href="(?:\/en)?\/atajos\/"/);
      // Esta base usa materias/ y solo tiene título de clase en español.
      const detalle = inicio.split('id="como-contribuir"')[1].split("</section>")[0];
      assert.doesNotMatch(detalle, /logica|Lógica|Propositions and connectives|Proposiciones y conectores/i);
      if (idioma) {
        assert.doesNotMatch(detalle, /Leer un aviso|github\.com\/ejemplo\/base-ficticia/);
        assert.match(detalle, /shared repository/);
      } else {
        assert.match(detalle, /Leer un aviso: una clase común de ejemplo/);
        assert.ok(detalle.includes('href="https://github.com/ejemplo/base-ficticia/tree/HEAD/materias/leer/clases/01-leer-un-aviso"'));
      }
      const orden = ['id="como-titulo"', 'id="oferta"', "data-carrera", 'id="capsulas"', 'id="como-contribuir"', "<footer"];
      const posiciones = orden.map((marca) => inicio.indexOf(marca));
      assert.ok(posiciones.every((pos, i) => pos > 0 && (!i || posiciones[i - 1] < pos)), orden.join(" → "));
      assert.match(inicio, /data-inicio href="(?:\/en)?\/capsulas\/capsulas-ficticias\/mirar\/#c-01"/);
    }
    assert.match(pagina("atajos"), /Todavía no hay atajos publicados/);
    assert.doesNotMatch(portada, /href="\/atajos\/"/);
    assert.match(portada, /href="\/huerta\/"/, "la portada enlaza la carrera");
    assert.match(portada, /Huerta en casa \(ficticia\)/);
    assert.match(portada, />Oficios ficticios</, "la portada agrupa por la vertical de su carrera.json");
    assert.match(portada, /href="\/ejemplo\/"/, "las otras carreras siguen");
    // El CSS de la barra de contenidos carga solo en clases y desafíos.
    const estilos = (html) => [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => readFileSync(join(dist, m[1]), "utf8")).join("");
    assert.doesNotMatch(estilos(portada), /gufa-contenidos/, "la portada no carga el CSS de la barra de contenidos");

    const inicio = pagina("huerta");
    assert.match(inicio, /Huerta-de-prueba-presentación/, "el inicio sale de su INICIO.md");
    assert.match(inicio, /href="\/huerta\/tramos\/regar\/"/);
    assert.match(inicio, /Cosechar \(ficticia, solo en el plan\)/, "la materia que solo está en el plan figura");
    pagina("huerta/correlatividades");

    const materia = pagina("huerta/tramos/regar");
    assert.match(materia, /Cuánta agua lleva una maceta/);
    assert.match(materia, /href="\/huerta\/tramos\/regar\/01\/"/);

    const clase = pagina("huerta/tramos/regar/01");
    assert.match(clase, /data-tipo="pregunta_previa"/, "la clase tiene sus pasos");
    assert.match(clase, /data-carrera="huerta"/, "el avance se guarda con el id de la carrera");
    assert.match(clase, /Huerta en casa \(ficticia\)/, "la barra lateral la lista");
    assert.match(clase, /<nav class="gufa-contenidos" id="contenidos" aria-label="Contenidos del tramo"/, "la clase tiene la barra de contenidos de su materia");
    assert.match(clase, /<a href="\/huerta\/tramos\/regar\/01\/" aria-current="page"/, "con la clase actual marcada");
    assert.match(estilos(clase), /\.gufa-contenidos/, "la clase carga el CSS de la barra");
    assert.match(clase, /<a class="gufa-contenidos-abrir" href="#contenidos"/, "el botón «Contenidos» está desde el HTML, como enlace a la barra");
    assert.doesNotMatch(clase.slice(clase.indexOf('id="contenidos"'), clase.indexOf("</nav>", clase.indexOf('id="contenidos"'))), /tramos\/leer\//, "y sin otras materias");
    assert.match(clase, /href="https:\/\/github\.com\/ejemplo\/huerta-ficticia\/tree\/HEAD\/materias\/regar\/clases\//, "el pie enlaza la carpeta de la clase en su repo");
    assert.doesNotMatch(clase.slice(clase.indexOf("<footer")), /github\.com\/ejemplo\/(?:base|capsulas)-ficticia/, "el pie interior no vuelca los otros repos");
    assert.match(clase, /creativecommons\.org\/licenses\/by\/4\.0\//, "el pie muestra la licencia que dice su carrera.json");
    assert.match(clase, /<button type="button" class="gufa-wiki" popovertarget="[^"]+"[^>]*>regar<\/button>/, "la palabra clave de su lectura es un botón");
    assert.match(clase, /class="gufa-wiki-extracto" lang="es">El riego consiste en aportar agua/, "su ficha trae el resumen de Wikipedia");
    assert.equal(readFileSync(join(raiz, "site/wikipedia.json"), "utf8"), cacheSitio, "la prueba no toca la caché del sitio");

    const comun = pagina("huerta/tramos/leer/01");
    assert.match(comun, /data-carrera="comunes-ficticias"/, "la materia común sale de la base y guarda con su id");

    // Caminos y tramos (docs/formato.md). huerta está escrito con los nombres de antes (carrera.json, materias/,
    // materia.json) y ejemplo con los nuevos: los dos se arman igual.
    assert.ok(existsSync(join(raiz, "tools/fixtures/sumar-carrera/huerta/carrera.json")), "huerta sigue en el formato de antes");
    assert.ok(existsSync(join(raiz, "tools/ejemplo/camino.json")), "ejemplo está en el formato nuevo");
    // Las direcciones con materias/ redirigen a tramos/, en los dos idiomas, sin servidor.
    for (const [vieja, nueva] of [
      ["ejemplo/materias/contar/01", "/ejemplo/tramos/contar/01/"],
      ["en/ejemplo/materias/contar/01", "/en/ejemplo/tramos/contar/01/"],
      ["ejemplo/materias/contar", "/ejemplo/tramos/contar/"],
      ["ejemplo/materias/contar/desafios/01", "/ejemplo/tramos/contar/desafios/01/"],
      ["huerta/materias/regar/01", "/huerta/tramos/regar/01/"],
      ["en/huerta/materias/regar", "/en/huerta/tramos/regar/"],
    ]) {
      const html = pagina(vieja);
      assert.match(html, new RegExp(`http-equiv="refresh" content="0;url=${nueva.replaceAll("/", "\\/")}"`), `/${vieja}/ redirige a ${nueva}`);
      assert.ok(html.includes(`location.replace(${JSON.stringify(nueva)} + location.search + location.hash)`), `/${vieja}/ conserva el #paso y la query`);
      assert.ok(html.indexOf("location.replace") < html.indexOf("http-equiv"), "el script va antes del meta refresh de respaldo");
    }
    // _redirects: un 301 por dirección vieja, con y sin la barra del final. Las de /<camino>/materias/ no están: las
    // redirige el Worker (deploy/sitio.mjs), y para eso cada una tiene su página y la de tramos/.
    const redirects = readFileSync(join(dist, "_redirects"), "utf8");
    assert.match(redirects, /^\/materias\/contar\/01 \/ejemplo\/tramos\/contar\/01\/ 301$/m);
    assert.match(redirects, /^\/materias\/contar\/01\/ \/ejemplo\/tramos\/contar\/01\/ 301$/m);
    assert.match(redirects, /^\/en\/cuenta\/ \/en\/mi-avance\/ 301$/m);
    const deTramos = readdirSync(dist, { recursive: true, withFileTypes: true })
      .filter((e) => e.name === "index.html").map((e) => `/${relative(dist, e.parentPath)}`).filter((r) => /^\/(en\/)?(ejemplo|huerta)\/materias\//.test(r));
    assert.ok(deTramos.length > 20, `${deTramos.length} direcciones con materias/`);
    for (const vieja of deTramos) {
      const nueva = tramoDeAntes(vieja);
      assert.ok(existsSync(join(dist, nueva, "index.html")), `${vieja} lleva a ${nueva}, que está`);
      assert.ok(readFileSync(join(dist, vieja, "index.html"), "utf8").includes(`url=${nueva}"`), `${vieja}: el Worker y la página llevan al mismo lugar`);
      assert.ok(!redirects.includes(`${vieja} `) && !redirects.includes(`${vieja}/ `), `${vieja} no gasta una línea de _redirects`);
    }
    // La página del camino: su objetivo arriba, los tramos en orden y numerados, y uno solo con «Seguí por acá».
    const camino = pagina("ejemplo");
    assert.match(camino, /Adónde lleva este camino<\/p>\s*<p class="bajada gufa-camino-objetivo">Contar, medir y comparar/, "el objetivo de camino.json, arriba");
    const tramos = [...camino.matchAll(/<li class="fila gufa-camino-tramo[^"]*" data-tramo="([^"]+)"[\s\S]*?Tramo (\d+)<\/span>/g)];
    assert.deepEqual(tramos.map((m) => Number(m[2])), tramos.map((_, i) => i + 1), "los tramos van numerados en orden");
    assert.deepEqual(tramos.slice(0, 3).map((m) => m[1]), ["leer", "contar", "medir"]);
    assert.equal(camino.match(/gufa-camino-tramo[^"]* siguiente"/g)?.length, 1, "uno solo es el siguiente");
    assert.match(camino, /<span class="gufa-seguir-aca">Seguí por acá<\/span>/);
    const recorrido = /<ol class="filas gufa-tramos"[^]*?<\/ol>/.exec(camino)[0];
    assert.doesNotMatch(recorrido, /<details/);
    assert.deepEqual([...recorrido.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]), ["leer", "contar", "medir"].map((id) => `/ejemplo/tramos/${id}/`));
    // «Elegí un apodo» es la pregunta del alias (PreguntaAlias.html), no un recorrido: se saca solo esa frase.
    assert.doesNotMatch(camino.replace("Elegí un apodo", ""), /Por dónde empezar|elegí|elegir/i, "nada sugiere elegir un recorrido");
    // «Seguí donde quedaste» nombra la clase por su título. Sin título en inglés, por su tramo y su número: no mezcla idiomas.
    // El tramo se llama como en la lista de la misma página: en inglés si el plan lo traduce (regar) y, si no, como el original
    // (en huerta, leer). Los textos van enteros: con el título del otro idioma, falla.
    const nombres = (ruta) => JSON.parse(pagina(ruta).match(/<script[^>]* data-camino-datos[^>]*>([^<]*)/)[1]).clases;
    const tramoEnLista = (ruta, id) => pagina(ruta).match(new RegExp(`data-tramo="${id}"[\\s\\S]*?class="fila-titulo"[^>]*>([^<]*)`))[1];
    assert.deepEqual(nombres("ejemplo"), {
      "comunes-ficticias leer/01": "Leer un aviso: una clase común de ejemplo",
      "ejemplo contar/01": "Contar renglones: una clase de ejemplo",
      "ejemplo contar/03": "Figuras, fórmulas y diagramas: una clase de prueba",
    });
    assert.deepEqual(nombres("en/ejemplo"), {
      "comunes-ficticias leer/01": "Reading carefully (fictional, common), class 1",
      "ejemplo contar/01": "Counting lines: an example class",
      "ejemplo contar/03": "Figures, formulas and diagrams: a test class",
    });
    assert.deepEqual(nombres("huerta"), {
      "huerta regar/01": "Cuánta agua lleva una maceta",
      "comunes-ficticias leer/01": "Leer un aviso: una clase común de ejemplo",
    });
    assert.deepEqual(nombres("en/huerta"), {
      "huerta regar/01": "Watering a pot (fictional), class 1",
      "comunes-ficticias leer/01": "Leer con atención (ficticia, común), class 1",
    });
    assert.equal(tramoEnLista("en/huerta", "regar"), "Watering a pot (fictional)");
    assert.equal(tramoEnLista("en/huerta", "leer"), "Leer con atención (ficticia, común)");
    // Las tres preguntas en la página del tramo, al lado de su bibliografía, y en «Sobre esta clase».
    const contar = pagina("ejemplo/tramos/contar");
    for (const p of ["saber-antes", "entender", "construir"]) assert.match(contar, new RegExp(`data-pregunta="${p}"`), `el tramo muestra ${p}`);
    assert.match(contar, /Cómo comprobar que anda:<\/strong> Compará su resultado con wc -l/);
    assert.match(contar, /Bibliografía completa del tramo · 3 fuentes/);
    for (const pre of ["", "en/"]) {
      const ruta = pre + "ejemplo/tramos/contar";
      assert.ok(pagina(ruta).includes('href="/' + ruta + '/bibliografia/"'));
      const fuentes = pagina(ruta + "/bibliografia");
      for (const [obra, url] of [["articulo", "https://ejemplo.invalid/articulo"], ["video", "https://www.youtube.com/watch?v=ficticio1234"], ["manual", "https://ejemplo.invalid/manual"]]) {
        assert.equal(fuentes.split(`href="${url}"`).length, 2, `la bibliografía enlaza ${obra}`);
      }
      const nombre = pre ? "Class 01: Counting lines: an example class" : "Clase 01: Contar renglones: una clase de ejemplo";
      assert.equal(fuentes.split(`aria-label="${nombre}"`).length - 1, 3);
      assert.match(fuentes, /href="#para-profundizar"[^]*?<h2[^>]* id="para-profundizar"/);
      assert.doesNotMatch(fuentes, /<details/);
    }
    assert.match(
      pagina("ejemplo/tramos/medir"),
      /data-pregunta="saber-antes"\s*><h2\s*>Qué conviene saber antes<\/h2><ul>\s*<li>«<a href="\/ejemplo\/tramos\/contar\/">Contar cosas \(ficticia\)<\/a>»: qué cuenta como un renglón/,
      "sin saber_antes, sale de las correlativas: su enlace y su «qué vas a entender»",
    );
    // En la clase, «Qué conviene saber antes» va arriba, antes de la previa, en una línea; las otras dos, al final.
    const clase1 = pagina("ejemplo/tramos/contar/01");
    const antes = clase1.indexOf('<p class="gufa-saber-antes"');
    assert.ok(antes > 0 && antes < clase1.indexOf('id="paso-previa"'), "«Antes de empezar» va antes de la previa");
    assert.match(clase1, /<strong>Antes de empezar:<\/strong> Abrir una terminal y mostrar un archivo con cat\.\s*<\/p>/);
    assert.equal(clase1.match(/data-pregunta="saber-antes"/g).length, 1, "y no se repite al final");
    const sobre = clase1.indexOf('id="sobre-clase"');
    assert.ok(sobre > clase1.indexOf('id="paso-previa"') && clase1.indexOf('data-pregunta="entender"') > sobre && clase1.indexOf('data-pregunta="construir"') > sobre, "entender y construir, al final");
    assert.match(clase1, /data-pregunta="entender"\s*><summary\s*>Qué vas a entender<\/summary>/);
    assert.match(clase1, /Cómo comprobar que anda:<\/strong> Compará con grep -c/);
    assert.doesNotMatch(clase1, /Qué vas a poder hacer al terminar/);
    const clase3 = pagina("ejemplo/tramos/contar/03");
    assert.match(clase3, /data-pregunta="entender"\s*><summary\s*>Al terminar vas a poder<\/summary><ul>\s*<li\s*>Probar cómo se ven/, "sin entender, muestra los objetivos, con un rótulo para el infinitivo");
    assert.match(
      clase3,
      /<strong>Antes de empezar:<\/strong> «<a href="\/ejemplo\/tramos\/contar\/01\/">Contar renglones: una clase de ejemplo<\/a>» \(qué cuenta wc -l[^<)]*\); lo que se ve en «Una clase planificada»\.\s*<\/p>/,
      "desde requiere: enlace y «qué vas a entender» de la que lo escribe, «lo que se ve en» de la que no",
    );
    const clase1En = pagina("en/ejemplo/tramos/contar/01");
    assert.match(clase1En, /<strong>Before you start:<\/strong> Open a terminal/);
    assert.match(clase1En, /What you(&#39;|')ll understand[\s\S]*What you can build to show you(&#39;|')ve got it[\s\S]*How to check it works:/, "en inglés, con su traducción");
    assert.match(pagina("en/ejemplo/tramos/contar/03"), /Before you start:<\/strong> “<a href="\/en\/ejemplo\/tramos\/contar\/01\/">Counting lines: an example class<\/a>” \(what wc -l counts/);
    // Los campos de un renglón, con formato y con el HTML como está escrito (site/src/lib/en-linea.ts), en los dos idiomas.
    for (const [ruta, dice, practica] of [["", "uno dice", "Práctica: dibujar"], ["en/", "one says", "Practice: drawing"]]) {
      const clase = pagina(`${ruta}ejemplo/tramos/contar/03`);
      const previa = /<p class="gufa-consigna">([^]*?)<\/p>/.exec(clase)[1];
      assert.match(previa, /<code>lista\.txt<\/code>/);
      assert.ok(previa.includes(`${dice} &lt;b&gt;dos&lt;/b&gt;`) && previa.includes("/proc/&lt;PID&gt; &amp;amp; https://ejemplo.invalid/."), previa);
      const opciones = [...clase.matchAll(/<label>\s*<input type="radio"[^>]*>([^]*?)<\/label>/g)].map((m) => m[1]);
      assert.ok(opciones.some((o) => /<code>renglones - 1<\/code>: <code>a<\/code> --\w+--(?:>|&gt;) <code>b<\/code>/.test(o)), opciones.join("\n"));
      assert.ok(opciones.some((o) => o.includes("&lt;button&gt;x&lt;/button&gt;&lt;img src=x onerror=window.inyectado=1&gt;")), opciones.join("\n"));
      for (const o of opciones) assert.doesNotMatch(o, /`|<(?:a|button|input|label|b|img)\b/, "una opción con comillas invertidas o con otro control adentro");
      assert.ok(clase.includes(`data-titulo="${practica} lista.txt"`), "lo que escribe el navegador va sin formato");
    }
    // El enunciado de «Antes de leer, decidí», que trae a propósito HTML: en su tarjeta y en la portada del tramo.
    for (const [ruta, dice] of [["", "&lt;b&gt;nada&lt;/b&gt;"], ["en/", "&lt;b&gt;nothing&lt;/b&gt;"]]) {
      const enunciado = /<h2 id="decision-titulo"[^>]*>([^]*?)<\/h2>/.exec(pagina(`${ruta}ejemplo/tramos/contar/01`))[1];
      assert.ok(enunciado.includes(dice) && enunciado.includes("<code>uno</code>"), enunciado);
      const caso = /<a class="fila-titulo" data-inicio[^]*?<\/li>/.exec(pagina(`${ruta}ejemplo/tramos/contar`))?.[0] ?? "";
      assert.ok(caso.includes(dice) && caso.includes("<code>uno</code>"), caso);
    }
    // El HTML de los textos de un JSON se lee como está escrito (site/src/lib/datos-md.ts): en un chequeo, en el verdadero o
    // falso y en una cápsula, también en el archivo del repaso. Los del ejemplo lo traen a propósito.
    for (const [ruta, chequeo, vf, capsula] of [
      ["", ["y sin <b>nada</b> más?", "un archivo <chico> y", "Un caso <i>chico</i> se"], ["9 a 18 <sin cita>.", "lo dice <b>el aviso</b>"], ["mirar la <respuesta>?", "<b>fija</b>", "<i>bien</i>", "<u>Nunca</u>"]],
      ["en/", ["and <b>nothing</b> else", "a <small> file", "A <i>small</i> case"], ["9 to 6 <no booking>.", "<b>the notice</b> says"], ["at the <answer>?", "learning <b>stick</b>", "feels <i>good</i>", "<u>Never</u>"]],
    ]) {
      const literal = (x) => x.replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const repaso = Object.values(JSON.parse(readFileSync(join(dist, `${ruta}capsulas/capsulas-ficticias/preguntas.json`), "utf8")).capsulas).flatMap((c) => c.preguntas).flatMap((q) => [q.enunciado, ...(q.opciones ?? []), q.respuesta, q.explicacion]).join("\n");
      for (const [donde, html, textos] of [
        ["el chequeo", pagina(`${ruta}ejemplo/tramos/contar/01`), chequeo],
        ["el verdadero o falso", pagina(`${ruta}ejemplo/tramos/leer/evaluacion`), vf],
        ["la cápsula", pagina(`${ruta}capsulas/capsulas-ficticias/mirar`), capsula],
        ["el repaso", repaso, capsula],
      ]) {
        if (donde === "la cápsula" || donde === "el repaso") assert.ok(!html.includes('href="https://ejemplo.invalid/"'), `${donde}: el enlace de una opción quedó adentro de su <label>`);
        for (const x of textos) assert.ok(html.includes(literal(x)) && !html.includes(x), `${donde} (${ruta || "es"}): «${x}» no se lee como está escrito`);
      }
    }
    // Un tramo en el formato de antes, sin las tres preguntas, muestra lo que se puede armar: los objetivos de sus clases.
    assert.match(pagina("huerta/tramos/regar"), /data-pregunta="entender"\s*><h2\s*>Al terminar vas a poder<\/h2><ul>\s*<li\s*>Estimar cuánta agua lleva una maceta/);

    // El curso en cápsulas, sumado con una línea en "capsulas".
    assert.match(portada, /href="\/capsulas\/capsulas-ficticias\/"/, "la portada enlaza el curso en cápsulas");
    const curso = pagina("capsulas/capsulas-ficticias");
    assert.match(curso, /Una idea por pantalla/, "la página del curso sale de su INICIO.md");
    assert.match(curso, /Una cápsula planificada/, "la cápsula planificada figura en su unidad");
    const unidad = pagina("capsulas/capsulas-ficticias/mirar");
    assert.match(unidad, /data-id="mirar\/01"/, "la unidad tiene sus cápsulas, con su id");
    assert.match(unidad, /"curso":"capsulas-ficticias"/, "el avance se guarda con el id del curso");
    assert.match(portada.slice(portada.indexOf("<footer")), /href="https:\/\/github\.com\/ejemplo\/capsulas-ficticias"/, "el pie de la portada enlaza su repo");
    const preguntas = JSON.parse(readFileSync(join(dist, "capsulas/capsulas-ficticias/preguntas.json"), "utf8"));
    assert.deepEqual(Object.keys(preguntas.capsulas), ["mirar/01", "mirar/02"], "las preguntas del repaso, de cada cápsula escrita");
    assert.ok(!existsSync(join(dist, "capsulas/capsulas-ficticias/juntar")), "una unidad sin cápsulas escritas no tiene página");
  } finally {
    rmSync(dist, { recursive: true, force: true });
  }
});

// Lo que es de la app: el sitio, la API, los esquemas, las herramientas y el despliegue. No entran las pruebas, los
// contenidos de ejemplo, la documentación ni las migraciones ya aplicadas (cuentan lo que pasó con los datos).
const DE_LA_APP = ["site/src", "internal/sitio", "api/src", "schemas", "tools", "deploy", "wrangler.toml", ".github"];
const FUERA = [/\.test\.(mjs|ts)$/, /^tools\/(ejemplo|ejemplo-base|ejemplo-capsulas|fixtures)\//];

function archivos(ruta) {
  const abs = join(raiz, ruta);
  if (!existsSync(abs)) return [];
  if (!statSync(abs).isDirectory()) return [ruta];
  return readdirSync(abs).flatMap((n) => archivos(join(ruta, n)));
}

const PALABRAS_DE_LA_APP = new Set(["base"]);

test("el código de la app no nombra ninguna carrera, base ni curso en cápsulas", () => {
  const nombres = new Set(["huerta", "huerta-ficticia"]);
  for (const { repo, dir } of configuradas()) {
    nombres.add(repo).add(basename(repo));
    try {
      nombres.add(JSON.parse(readFileSync(rutaPlan(dir), "utf8")).id); // si está clonado
    } catch {}
  }
  // Un repo que se llama como una palabra del código («base», el repo de tramos comunes pathsto/base) se busca solo
  // con su dueño: la palabra sola está en todo el código y no nombra a ese repo.
  for (const { repo } of basesConfiguradas()) {
    nombres.add(repo);
    if (!PALABRAS_DE_LA_APP.has(basename(repo))) nombres.add(basename(repo));
  }
  for (const { repo, dir } of capsulasConfiguradas()) {
    nombres.add(repo).add(basename(repo));
    try {
      nombres.add(JSON.parse(readFileSync(join(dir, "capsulas.json"), "utf8")).id); // si está clonado
    } catch {}
  }
  const re = new RegExp(`(?<![\\w-])(${[...nombres].map((n) => n.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")).join("|")})(?![\\w-])`);
  const hallados = [];
  for (const archivo of DE_LA_APP.flatMap(archivos)) {
    const rel = relative(raiz, join(raiz, archivo)).split("\\").join("/");
    if (FUERA.some((f) => f.test(rel))) continue;
    readFileSync(join(raiz, rel), "utf8").split("\n").forEach((linea, i) => {
      const m = re.exec(linea);
      if (m) hallados.push(`${rel}:${i + 1}: ${m[1]}`);
    });
  }
  assert.deepEqual(hallados, [], "la app nombra carreras, bases o cursos; tienen que salir de carreras.json y de sus repos");
});

test("sumar carpetas al repo de atajos crea el índice, el curso y el repaso en los dos idiomas", { timeout: 240_000 }, () => {
  const tmp = mkdtempSync(join(raiz, "site", "dist-prueba-"));
  const dist = join(tmp, "salida");
  const individual = join(tmp, "otro-nombre-de-clon");
  const env = { ...process.env, CAMINOS_JSON: CONFIG, ATAJOS: [tmp, individual, "tools/fixtures/atajo"].join(","), WIKIPEDIA_CACHE: CACHE, WIKIPEDIA: "no" };
  for (const v of ["CAMINOS", "CARRERAS", "CONTENT_DIR", "BASES", "CAPSULAS"]) delete env[v];
  try {
    // Una traducción parcial sin título no debe introducir el título español en la portada inglesa.
    const baseParcial = join(tmp, "base-parcial");
    cpSync(join(raiz, "tools/ejemplo-base"), baseParcial, { recursive: true });
    env.BASES = baseParcial;
    writeFileSync(join(baseParcial, "materias/leer/clases/01-leer-un-aviso/clase.en.json"),
      JSON.stringify({ original: "abcdef123456", pasos: {} }));
    writeFileSync(join(tmp, "atajos.json"), JSON.stringify({ atajos: [{ id: "corto-uno", carpeta: "corto-uno", estado: "publicado", titulo: "Cápsulas de ejemplo (ficticias)" }] }));
    const copia = join(tmp, "atajos", "otro-taller");
    cpSync(join(raiz, "tools/fixtures/atajo"), copia, { recursive: true });
    const archivo = join(copia, "capsulas.json");
    writeFileSync(archivo, JSON.stringify({ ...JSON.parse(readFileSync(archivo)), id: "otro-taller" }));
    // Sin lecciones, estos minutos darían un rango de 2 a 3 en el plan.
    const ficha = join(copia, "unidades/02-contar/01-paso/capsula.json");
    writeFileSync(ficha, JSON.stringify({ ...JSON.parse(readFileSync(ficha)), minutos: 3 }));
    const ids = ["corto-dos", "corto-uno", "independiente", "sin-traduccion", "retirada"];
    for (const id of ids) {
      const dir = id === "independiente" ? individual : join(tmp, "atajos", id);
      cpSync(join(raiz, "tools/ejemplo-capsulas"), dir, { recursive: true });
      for (const sufijo of ["", ".en"]) {
        const catalogo = join(dir, `capsulas${sufijo}.json`);
        // Catálogo parcial (solo título y unidades), descripción vacía, completa o sin archivo.
        if (sufijo && id === "sin-traduccion") {
          rmSync(catalogo);
        } else {
          const descripcion = id === "retirada" ? (sufijo ? "Is this obsolete?" : undefined) :
            !sufijo ? "¿Qué recordás?" :
            id === "corto-dos" ? undefined : id === "corto-uno" ? "" : "What do you remember?";
          writeFileSync(catalogo, JSON.stringify({ ...JSON.parse(readFileSync(catalogo, "utf8")), descripcion }));
        }
        const archivo = join(dir, `INICIO${sufijo}.md`);
        const ruta = "./unidades/01-mirar/01-una-sola-idea/";
        const extras = dir === individual ? `[Guía](proyecto/guia${sufijo}.md) [Código](proyecto/codigo/)` : "";
        const contenido = [
          readFileSync(archivo, "utf8"),
          "<!-- comentario privado -->",
          "<div>html privado</div>",
          "`<!--literal-->`",
          extras,
          `[T](${ruta}texto${sufijo}.md) [P](${ruta}capsula${sufijo}.json) [F](recursos${sufijo}.json)`,
        ];
        writeFileSync(archivo, contenido.join("\n\n"));
      }
      const plan = join(dir, "capsulas.json");
      writeFileSync(plan, JSON.stringify({ ...JSON.parse(readFileSync(plan, "utf8")), id, repo: dir === individual ? "ejemplo/curso_suelto" : "ejemplo/cortos" }));
    }
    execFileSync("npm", ["run", "build", "-w", "site", "--", "--outDir", dist], { cwd: raiz, env });
    const leer = (ruta) => readFileSync(join(dist, ruta), "utf8");
    for (const pre of ["/", "/en/"]) {
      const base = pre + "atajos/";
      const portada = leer(pre + "index.html");
      const detalle = portada.split('id="como-contribuir"')[1].split("</section>")[0];
      if (pre === "/en/") assert.doesNotMatch(detalle, /Leer un aviso|base-ficticia|\{clase\}/);
      else assert.match(detalle, /Leer un aviso: una clase común de ejemplo/);
      assert.doesNotMatch(portada, /\b(?:curso|course)s?\b/i);
      assert.ok(portada.includes(`href="${base}"`));
      assert.ok(portada.slice(portada.indexOf("<footer")).includes(`href="${base}"`));
      assert.match(portada, pre === "/" ? /Ver los atajos/ : /See all shortcuts/);
      const atajos = portada.slice(portada.indexOf('id="atajos"'), portada.indexOf('id="capsulas"'));
      if (pre === "/en/") assert.doesNotMatch(atajos, /¿Qué recordás/);
      assert.match(atajos, pre === "/" ? /2 partes · 4 min de lectura y preguntas/ : /2 parts · 4 min of reading and questions/);
      assert.match(atajos, pre === "/" ? /Empezar/ : /Start/);
      assert.match(atajos, pre === "/" ? /Borrador/ : /Draft/);
      assert.doesNotMatch(portada, /min (?:en )?total/i);
      const indice = leer(base + "index.html");
      assert.ok(indice.indexOf("corto-uno/") < indice.indexOf("corto-dos/"));
      assert.match(indice, pre === "/" ? /Borrador/ : /Draft/);
      assert.match(indice, pre === "/" ? /Cápsulas de ejemplo/ : /Example capsules/);
      assert.doesNotMatch(indice.match(/<p class="bajada"[^>]*>(.*?)<\/p>/)?.[1] ?? "", /curso|course|cápsula|capsule/i);
      for (const id of ["otro-taller", "taller-ficticio"]) {
        const ruta = base + id + "/";
        const partes = pre === "/" ? "4 partes" : "4 parts";
        for (const lista of [atajos, indice]) {
          const tarjeta = lista.split(`href="${ruta}"`)[1].split("</li>")[0];
          assert.ok(tarjeta.includes(partes));
          assert.doesNotMatch(tarjeta, /\bmin/);
        }
        const resumen = leer(ruta + "index.html").split("atajo-resumen")[1].split("</p>")[0];
        assert.ok(resumen.includes(partes));
        assert.doesNotMatch(resumen, /\bmin/);
        assert.match(leer(ruta + "entrada/index.html"), />2 min</);
        const pagina = leer(ruta + "contar/index.html");
        assert.doesNotMatch(pagina, />[23] min</);
        assert.match(pagina, /data-continua/);
        assert.doesNotMatch(pagina, /cap-mazo|data-preguntame|Agrupá las visitas|Group visits/);
        assert.match(pagina, pre === "/" ? /color == &quot;roja&quot; or tamaño == &quot;grande&quot;/ : /color == &quot;red&quot; or size == &quot;large&quot;/);
        assert.match(pagina, pre === "/" ? /paquetes frágiles o pesados/ : /packages that are fragile or heavy/);
        assert.doesNotMatch(pagina, /Qué representa una fila|What does one row represent/);
        assert.match(pagina, /href="#c-02-practica"/);
        assert.match(pagina, /cap-fuentes/);
        assert.match(pagina, pre === "/" ? /Una fila puede cumplir/ : /A row can meet/);
        for (const texto of pre === "/" ? ["Ejemplo resuelto", "Llegan tres", "El total es tres"] : ["Worked example", "Three tags", "The total is three"]) {
          assert.equal(pagina.split(texto).length, 2);
          for (const f of ["entrada/index.html", "cierre/index.html", "repaso/index.html", "preguntas.json"]) assert.ok(!leer(ruta + f).includes(texto));
        }
        const inicio = leer(ruta + "index.html");
        for (const ancla of ["c-01", "c-01-pregunta-1"]) assert.ok(inicio.includes(`href="${ruta}contar/#${ancla}"`));
        for (const c of Object.values(JSON.parse(leer(ruta + "preguntas.json")).capsulas)) {
          const [url, ancla] = c.href.split("#");
          const html = leer(url + "index.html");
          for (const a of [ancla, ancla + "-pregunta-1"]) assert.equal(html.split(` id="${a}"`).length, 2);
          if (html !== pagina) assert.match(html, /class="cap-mazo"/);
        }
        for (const u of ["entrada", "cierre"]) assert.ok(pagina.includes(`href="${ruta}${u}/"`));
        // El recorrido: las mismas secciones en los contenidos de la unidad y en el plan, y un «Seguir» al final de cada una
        // (en la práctica, después de la solución plegada, que está ahí mismo).
        const secciones = (html, id) => [...html.split(` data-${id}="contar/02"`)[1].split("</ul>")[0].matchAll(/href="[^"]*(#[^"]+)" data-seccion="(\w+)"/g)].map((m) => m.slice(1).join(" "));
        assert.deepEqual(secciones(pagina, "parte"), ["#c-02 lectura", "#c-02-practica practica", "#c-02-solucion solucion", "#c-02-pregunta-1 memoria"]);
        assert.deepEqual(secciones(inicio, "id"), ["#c-02 lectura", "#c-02-practica practica", "#c-02-pregunta-1 memoria"], "el plan no enlaza la solución");
        assert.deepEqual([...pagina.matchAll(/class="seguir[^"]*" href="([^"]+)"/g)].map((m) => m[1]), ["#c-01-pregunta-1", "#c-02", "#c-02-practica", "#c-02-pregunta-1", "#cap-fin", `${ruta}cierre/`]);
        assert.match(pagina, /<details id="c-02-solucion">/, "la solución llega cerrada");
        for (const html of [inicio, pagina, leer(ruta + "entrada/index.html"), leer(ruta + "repaso/index.html")]) {
          assert.equal(html.split('class="migas"').length, 2);
          assert.ok(html.includes(`href="${base}"`));
          assert.equal(html.split("<h1").length, 2);
        }
      }
      const suelto = leer(base + "independiente/index.html");
      assert.ok(suelto.includes(`href="https://github.com/ejemplo/curso_suelto/blob/main/proyecto/guia${pre === "/" ? "" : ".en"}.md"`));
      assert.match(suelto, /href="https:\/\/github.com\/ejemplo\/curso_suelto\/tree\/main\/proyecto\/codigo\/"/);
      assert.doesNotMatch(suelto, /comentario privado|html privado|Una unidad, una idea por día|En orden\.|In order\./);
      assert.match(suelto, pre === "/" ? /aria-label="Pregunta de memoria de «Una sola idea»"/ : /aria-label="Recall question for “A single idea”"/);
      assert.match(suelto, /class="atajo-plan"/);
      assert.match(suelto, /class="atajo-lateral"/);
      assert.match(suelto, /&lt;!--literal--&gt;/);
      for (const id of ids) {
        const ruta = base + id + "/";
        const ficha = atajos.split("</li>").find((html) => html.includes(`href="${ruta}"`));
        assert.ok(ficha, ruta);
        assert.match(ficha, pre === "/" || id === "sin-traduccion" ? /Cápsulas de ejemplo/ : /Example capsules/);
        const pregunta = id === "retirada" ? undefined : pre === "/" ? "¿Qué recordás?" : id === "independiente" ? "What do you remember?" : undefined;
        assert.equal(ficha.match(/<\/h4>\s*<p(?![^>]* class=)[^>]*>(.*?)<\/p>/)?.[1], pregunta, ruta);
        if (id === "corto-dos") assert.match(leer(ruta + "index.html"), /¿Qué recordás/);
        assert.ok(portada.includes(`data-inicio href="${ruta}mirar/#c-01"`));
        assert.ok(indice.includes(`href="${ruta}"`));
        assert.ok(leer(ruta + "index.html").includes(`href="${ruta}mirar/#c-01"`));
        assert.ok(leer(ruta + "index.html").includes(`href="${ruta}mirar/#c-01-pregunta-1"`));
        assert.match(leer(ruta + "index.html"), /href="#fuentes"/);
        assert.match(leer(ruta + "mirar/index.html"), /id="c-01-pregunta-1"/);
        assert.ok(leer(ruta + "mirar/index.html").includes(`"curso":"${id}"`));
        assert.match(leer(ruta + "repaso/index.html"), /cap-mazo-repaso/);
        assert.equal(JSON.parse(leer(ruta + "preguntas.json")).capsulas["mirar/01"].href, ruta + "mirar/#c-01");
        assert.ok(!existsSync(join(dist, pre, "capsulas", id)));
      }
    }
    cpSync(join(tmp, "atajos", "corto-uno"), join(tmp, "atajos", "otro"), { recursive: true });
    assert.throws(() => execFileSync(process.execPath, ["tools/validar.mjs"], { cwd: raiz, env, stdio: "pipe" }), /el id corto-uno ya lo usa/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
