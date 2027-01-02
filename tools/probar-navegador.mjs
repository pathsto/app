// Prueba en navegador del recorrido de las clases, contra el sitio ya compilado (site/dist).
// Abre cada clase, en castellano y en los demás idiomas, completa la pregunta previa y avanza
// al menos dos pasos más (todo queda en el navegador, sin pedirle nada a la API), y mira que Mi avance la muestre empezada, con un tono de la
// escala, y que la tira de actividad cuente esos pasos hoy (el navegador guarda la fecha de cada paso). Falla si hay
// errores en la consola.
// Comprueba que el avance quede guardado en el navegador con el ámbito de la clase: el id de la carrera o, en una
// materia común (las de las bases de caminos.json), el de su base, que es lo que hace que cuente en todas las carreras.
// En las materias con evaluación (evaluacion en materia.json) prueba su página de evaluación (…/evaluarte/): copiar el examinador; los casos,
// con «Para comparar» oculto hasta anotar la confianza y decir que respondió; la lista por intento (casillas con su frase,
// guardadas en el navegador), y que con el verdadero o falso aprobado y un caso y su variante en
// días distintos la materia cuente como aprobada para vos en la página (antes, lo que falta, como lista con un enlace a cada cosa) y en Mi avance (si la evaluación cubre un tramo de
// clases, el tramo y las demás clases salen del plan de la materia, no de una lista fija); y el verdadero o falso: que cada intento sortee la misma cantidad
// de cada criterio, que no corrija sin responder todo, el puntaje (+1, −1 y 0), las explicaciones, «Otro intento» y que
// quede guardado en el navegador. Los desafíos sin marcar no frenan la aprobación.
// Además, que ninguna afirmación del banco se salga de su tarjeta ni corra la página de costado a 320, 390 y 430 px, tampoco
// con una palabra más larga que el renglón. Lo mismo con el resultado a la vista: todo mal, todo bien y mezclado.
// Y los enlaces de qué repasar, con el dedo, en un celular, en una tableta y en una compu que también tiene mouse.
// En cada página de desafío prueba «Pasé las pruebas»: marcar con la salida pegada, que quede en el navegador;
// desmarcar; y que Mi avance muestre la materia empezada con el desafío contado.
// Y lo que el resultado dice del puntaje: por qué aprobó o no, la cuenta, qué hacer después y los criterios de menos a más puntos.
// El repaso: con un error de hace dos días en el verdadero o falso, Mi avance lo muestra en «Para repasar hoy» con un
// enlace al repaso, que trae afirmaciones de ese criterio distintas de la que tuvo mal, no cuenta como intento y, si las
// acierta, lo pasa a dentro de 7 días; y «Lo demostrado» muestra el criterio.
// En la portada y en una clase, en cada idioma, mira el pie: que sea el contentinfo de la página, que enlace el repo de la
// app y el de cada carrera y cada base que usa el build (caminos.json), y que el tema elegido ahí quede guardado.
// En las páginas con imágenes, fórmulas o diagramas (tools/medios.mjs) mira que las imágenes carguen con medidas y carga
// diferida, que las fórmulas tengan la hoja de estilos de KaTeX, que los diagramas se vean y tengan nombre, y que nada pida
// cosas a otro sitio.
// En cada unidad de un curso en cápsulas (docs/capsulas.md), en cada idioma: que las preguntas de memoria se contesten en
// la tarjeta con su devolución, que al contestarlas la cápsula quede leída en el navegador con el id del curso, que el hilo cuente las leídas, que al volver lleve a la primera
// sin leer, que una cápsula leída hace días traiga su tarjeta de repaso intercalada y que sin JS se lean todas en fila.
// La llave en Mi avance (/mi-avance/, al final), con dos navegadores y una API de avances falsa: crear la llave, recuperar
// con el link, sincronizar en los dos sentidos, el archivo, salir y borrar del servidor; arriba, «Mi avance» es un enlace.
// El alias (en la página, «apodo»): la pregunta al empezar un camino, el enlace de arriba con el alias, crear la llave desde
// ahí, que viaje cifrado y que cambiarlo o borrarlo en un navegador llegue al otro al sincronizar. El aviso para guardar:
// que no aparezca antes del primer logro, sí al terminar una clase, sin correr la página, y que «Ahora no» lo saque hasta
// tener más avance.
// Un solo ancho: en todas las páginas, el logo, el encabezado, el contenedor y el pie quedan alineados, y lo que se lee
// (el primer texto, la columna de lectura, Anterior / Siguiente, el hilo de una cápsula) en su lugar.
// Uso: npm run build && npm run probar:navegador  (o node tools/probar-navegador.mjs [carpeta del sitio])
// Sin más, hace todas las pruebas. En el CI se reparten entre varios trabajos (docs/ci.md):
//   --listar <plan.json>       escribe la lista de pruebas de ese sitio, sin abrir el navegador
//   --plan <plan.json>         exige que la lista sea esa (el mismo sitio y las mismas pruebas)
//   --parte <n> --de <total>   hace solo las de esa parte
//   --registro <parte.json>    anota las que hizo, para el control de que entre todas las partes no falte ninguna
// Necesita Chromium para Playwright: npx playwright install --only-shell chromium
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { join, relative, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "playwright";
import { raiz as raizRepo } from "./carrera.mjs";
import { reposDelBuild } from "./pie.mjs";
import { huella, repartir, repetidas } from "./partes.mjs";
import { HOSTILES } from "./hostiles.mjs";
import { servidor } from "./servidor.mjs";
import { abrirPagina, cerrarPagina, comprobarEncaje, conTope, desplazar, llenarTarjeta, medir, observar } from "./desplazamiento.mjs";
import { jsonEnScript } from "../site/src/lib/json-en-script.ts";
import { juntarDatos, TOPE_TROZO_KB } from "../site/src/lib/datos-avance.ts";
import { crearTraductor } from "../site/src/lib/traductor.ts";
import { textoTramo } from "../site/src/lib/aprobacion.ts";
import { POR_CRITERIO_PARCIAL } from "../site/src/lib/cobertura.ts";
import { MINIMO, seDesplaza } from "../site/src/lib/desplazar.ts";
import { enPuntos, filasPorCriterio, numeroVf, textoRegla, tituloResultado, varsPuntaje } from "../site/src/lib/verdadero-falso.ts";
import { criterioDe, evaluar, puntuar } from "./verdadero-falso.mjs";
import { correlativasDe, restoDelTramo } from "./resto-tramo.mjs";

const { values: opciones, positionals } = parseArgs({
  allowPositionals: true,
  options: { listar: { type: "string" }, plan: { type: "string" }, parte: { type: "string", default: "1" }, de: { type: "string", default: "1" }, registro: { type: "string" } },
});
const DIST = resolve(positionals[0] ?? join(raizRepo, "site/dist"));
const PASOS = 3; // la pregunta previa y dos más
const MEDIODIA = new Date(2026, 5, 15, 12); // el reloj fijo del recorrido de las clases: un lunes, lejos de la medianoche

/** Las páginas cuyo HTML cumple marca, como direcciones. */
function paginas(dir, marca) {
  const salida = [];
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) salida.push(...paginas(ruta, marca));
    else if (nombre === "index.html" && marca.test(readFileSync(ruta, "utf8"))) {
      salida.push(`/${relative(DIST, dir).split(sep).join("/")}/`);
    }
  }
  return salida;
}
/** Las páginas de clase: las que tienen pasos con pregunta previa (las redirecciones no). */
const clases = (dir) => paginas(dir, /data-tipo="pregunta_previa"/);

/**
 * La clase se ve de a un paso por pantalla: si el paso actual no es el que se ve (por ejemplo, después de un chequeo, que
 * se queda para leer la devolución, o en la decisión antes de leer), Seguir lleva hasta él.
 */
async function irAlActual(page) {
  const actual = page.locator(".gufa-paso.actual");
  for (let i = 0; i < 4 && !(await actual.isVisible()); i++) {
    const seguir = page.locator("#paso-seguir");
    // En la decisión, Seguir aparece recién al elegir.
    if ((await page.locator("#decision").isVisible()) && (await seguir.isHidden())) {
      await page.locator("#decision input[name=decision]").first().check();
      await seguir.waitFor({ timeout: 5000 });
    }
    assert.ok(await seguir.isVisible(), "el paso actual no se ve y no hay Seguir para llegar");
    await seguir.click();
  }
  assert.ok(await actual.isVisible(), "Seguir no llevó al paso actual");
  const otros = await page.locator(".gufa-pantalla:not([hidden])").count();
  assert.equal(otros, 1, "se ve más de una pantalla a la vez");
  const hash = new URL(page.url()).hash;
  assert.ok(hash === "" || hash === `#${await actual.getAttribute("id")}`, `la dirección (${hash}) no es la del paso que se ve`);
}

/** Completa el paso actual con lo que pida. Devuelve false si es de un tipo que no sabe completar. */
async function completarActual(page) {
  await irAlActual(page);
  // Fijado por id: al completarse deja de ser .actual.
  const li = page.locator(`.gufa-paso[data-paso="${await page.locator(".gufa-paso.actual").getAttribute("data-paso")}"]`);
  const area = li.locator("textarea.gufa-texto");
  const entregar = li.locator("[data-accion=entregar]");
  const completar = li.locator("[data-accion=completar]");
  if ((await entregar.count()) && (await area.count())) {
    const min = Number((await area.getAttribute("data-min")) ?? 1);
    await area.fill("Respuesta de prueba del recorrido en navegador. ".repeat(Math.ceil(min / 40) + 1));
    await entregar.click();
  } else if (await completar.count()) {
    await completar.click();
  } else if ((await li.getAttribute("data-tipo")) === "autoevaluacion") {
    await responderChequeo(page, li);
  } else {
    return false;
  }
  return true;
}

/** Responde cada pregunta de un chequeo: la primera opción, o una respuesta abierta y «bien» en la autocorrección. */
async function responderChequeo(page, li) {
  {
    for (const q of await li.locator(".gufa-pregunta").all()) {
      if ((await q.getAttribute("data-tipo")) === "opcion") {
        await q.locator("input[type=radio]").first().check();
        await q.locator(".gufa-responder").click();
      } else {
        await q.locator("textarea").fill("Respuesta abierta de prueba.");
        await q.locator(".gufa-responder").click();
        await enfocada(q.locator(".gufa-devolucion"), "después de Responder una abierta");
        await q.locator(".gufa-autocorreccion button").first().click();
      }
      // El botón queda deshabilitado: el foco va a la devolución, no a la página.
      await enfocada(q.locator(".gufa-devolucion"), "después de Responder");
      // Al responder la última, el paso se completa y se pliega: se espera la marca, no que se vea.
      await q.and(page.locator(".respondida")).waitFor({ state: "attached", timeout: 5000 });
    }
  }
}

/** Espera que el foco esté en el elemento (o adentro). */
async function enfocada(locator, cuando) {
  for (let i = 0; i < 50; i++) {
    if (await locator.evaluate((el) => el.contains(document.activeElement))) return;
    await locator.page().waitForTimeout(50);
  }
  const donde = await locator.page().evaluate(() => document.activeElement?.className || document.activeElement?.tagName);
  assert.fail(`${cuando}, el foco quedó en ${donde} y no en la devolución`);
}

const lista = clases(DIST);
assert.ok(lista.length > 0, `no encontré clases en ${DIST}: ¿falta npm run build?`);
const castellano = lista.filter((r) => !/^\/en\//.test(r));
assert.ok(castellano.length > 0 && lista.length > castellano.length, "faltan clases en castellano o en otro idioma");
// La primera clase del build, su tramo y su camino (/ejemplo/… con el de ejemplo; los de caminos.json, si no).
const claseDelBuild = castellano[0];
const tramoDelBuild = claseDelBuild.replace(/[^/]+\/$/, "");
const caminoDelBuild = claseDelBuild.match(/^\/[^/]+\//)[0];

const conEvaluarte = paginas(DIST, /id="evaluarte"/);
const conVerdaderoFalso = paginas(DIST, /id="vf"/);
const conDesafio = paginas(DIST, /id="pruebas-desafio"/);
const conMedios = paginas(DIST, /class="gufa-diagrama"|class="katex"|src="\/medios\/img\//);
const conDecision = paginas(DIST, /id="decision"/);
const conCapsulas = paginas(DIST, /data-preguntame/);
const continuas = paginas(DIST, /data-continua[ =>][^]*<li class="cap-capsula(?! cap-aparte)/); // con algo para leer ahí
const conRepasoCapsulas = paginas(DIST, /cap-mazo-repaso/);

const hay = (ruta) => existsSync(join(DIST, ruta, "index.html"));
const enIngles = lista.find((r) => r.startsWith("/en/"));
const conSoluciones = lista.filter((r) => solucionesDe(r).hrefs.length);

// Todas las pruebas, con su nombre y en un orden fijo. De esta lista salen el recorrido entero, las partes del CI y el
// control de que no falte ninguna: una prueba nueva va acá. Las dos series van a la vez, cada una en su orden; las que
// abren contextos propios y esperan mucho (aLaPar) van de a dos.
const serie = (nombre) => {
  const pruebas = [];
  const sumar = (prueba, rutas, correr, aLaPar = false) => {
    for (const ruta of rutas) pruebas.push({ serie: nombre, prueba, id: `${prueba} ${ruta}`.trim(), correr: () => correr(ruta), aLaPar });
  };
  return { pruebas, sumar, enPagina: (prueba, rutas, probar, aLaPar) => sumar(prueba, rutas, (ruta) => probarPagina(ruta, probar), aLaPar) };
};
const deClases = serie("clases");
{
  const { sumar, enPagina } = deClases;
  sumar("clase", lista, probarClase, true);
  enPagina("evaluarte", conEvaluarte, probarEvaluarte);
  enPagina("proyecto", conEvaluarte.map((r) => r.replace(/evaluarte\/$/, "")), probarProyecto);
  enPagina("verdadero o falso", conVerdaderoFalso, probarVerdaderoFalso);
  enPagina("verdadero o falso sin desborde", conVerdaderoFalso, probarVfSinDesborde);
  enPagina("resultado sin desborde", conVerdaderoFalso.map((r) => `${r}?completa`), probarResultadoSinDesborde);
  sumar("repasar táctil", conVerdaderoFalso.map((r) => `${r}?completa`), probarRepasarTactil);
  enPagina("repaso", conVerdaderoFalso, probarRepaso);
  sumar("puntaje explicado", conVerdaderoFalso.map((r) => `${r}?completa`), probarPuntaje);
  enPagina("desafío", conDesafio, probarPruebasDesafio);
  enPagina("pie", ["/", "/en/", castellano[0], enIngles], probarPie);
  sumar("llevar", ["/mi-avance/", "/en/mi-avance/"], probarLlevar);
  sumar("Mi avance sin salto", [""], probarMiAvanceSinSalto);
  sumar("datos de Mi avance", ["/", "/en"], (prefijo) => probarDatosDeMiAvance(prefijo === "/" ? "" : prefijo));
  sumar("JSON en un <script>", [""], probarJsonEnScript);
  sumar("un solo ancho", [""], () => probarAnchoUnico([...new Set(["/", "/en/", "/mi-avance/", "/acerca/", caminoDelBuild, `${caminoDelBuild}correlatividades/`, tramoDelBuild, claseDelBuild, ...conDesafio.slice(0, 1), ...conCapsulas.slice(0, 1)])].filter(hay)));
  sumar("portada táctil", [""], probarPortadaTactil);
  sumar("alias", ["/", "/en"], (prefijo) => probarAlias(prefijo === "/" ? "" : prefijo));
  enPagina("foro", [tramoDelBuild, `/en${claseDelBuild}`].filter(hay), probarForo);
  sumar("aviso para guardar", [castellano[0], enIngles], probarAvisoGuardar);
  enPagina("medios", conMedios, probarMedios);
  enPagina("desplazar", ["/ejemplo/tramos/contar/03/", "/en/ejemplo/tramos/contar/03/"].filter(hay), probarDesplazar);
  enPagina("formato en línea", ["/ejemplo/tramos/contar/03/", "/en/ejemplo/tramos/contar/03/"].filter(hay), probarFormatoEnLinea);
  sumar("sin JS", [castellano[0]], probarSinJs);
  enPagina("contenidos", [castellano[0], enIngles], probarContenidos);
  sumar("sin salto", [castellano[0], ...conDesafio.slice(0, 1)], probarSinSalto);
  enPagina("contenidos de un desafío", conDesafio.slice(0, 1), probarContenidosDesafio);
  sumar("todo junto", lista, probarTodoAntesDePensar);
  sumar("decisión cerrada", conDecision, probarDecisionCerradaEnTodo);
  enPagina("decisión", conDecision, probarDecision);
  sumar("soluciones", lista, probarSoluciones);
  sumar("soluciones sin red", conSoluciones.slice(0, 1), probarSolucionesSinRed);
  enPagina("seguir desde la decisión", conDecision, probarSeguirDesdeDecision, true);
  sumar("seguir en celu", conDecision, probarSeguirEnCelu);
}
const deCursos = serie("cursos");
{
  const { sumar, enPagina } = deCursos;
  sumar("privacidad al cambiar de idioma", [""], probarPrivacidadIdioma);
  sumar("índice del explorador", [""], probarIndiceExplorar);
  enPagina("explorar", ["/explorar/", "/en/explorar/"].filter(hay), probarExplorar);
  sumar("explorar sin JS", ["/explorar/", "/en/explorar/"].filter(hay), probarExplorarSinJs);
  sumar("lectura continua", continuas, probarContinua, true);
  enPagina("repaso intercalado", [...continuas, ...conCapsulas], probarRepasoCapsulas);
  enPagina("cápsulas", conCapsulas, probarCapsulas);
  enPagina("página de repaso", conRepasoCapsulas, probarPaginaRepaso);
  sumar("feed", conCapsulas, probarFeed);
  sumar("encaje", conCapsulas, probarEncaje);
  sumar("tarjetas", conCapsulas, probarTarjetas);
  sumar("zoom", conCapsulas, probarChipConZoom);
  sumar("plegado", conCapsulas, probarPlegado);
  sumar("pantalla baja", conCapsulas, probarPantallaBaja);
  sumar("cápsulas sin JS", conCapsulas.slice(0, 1), probarCapsulasSinJs);
  sumar("cápsulas táctiles", conCapsulas, probarCapsulasTactil);
}
const pruebas = [...deClases.pruebas, ...deCursos.pruebas];
const ids = pruebas.map((p) => p.id);
assert.deepEqual(repetidas(ids), [], "hay pruebas con el mismo nombre");
if (opciones.listar) {
  // Con los repos que enlaza el pie: así las partes no necesitan los de contenido.
  writeFileSync(opciones.listar, JSON.stringify({ clases: lista.length, repos: reposDelBuild(), pruebas: ids }, null, 1));
  console.log(`${ids.length} pruebas de ${lista.length} clases en ${opciones.listar}`);
  process.exit(0);
}
const plan = opciones.plan && JSON.parse(readFileSync(opciones.plan, "utf8"));
if (plan) assert.deepEqual(ids, plan.pruebas, "las pruebas de este sitio no son las del plan");
const mias = repartir(pruebas, Number(opciones.parte), Number(opciones.de));

const srv = await servidor(DIST);
const base = `http://127.0.0.1:${srv.address().port}`;
const navegador = await chromium.launch();
const fallas = [];
let comunes = 0;
const hechas = [];
const inicio = performance.now();

/** Hace las pruebas en orden, y de a dos las seguidas del mismo tipo que lo permiten. */
async function recorrer(serie) {
  for (let i = 0; i < serie.length; ) {
    const dos = serie[i].aLaPar && serie[i + 1]?.prueba === serie[i].prueba;
    const tanda = serie.slice(i, i + (dos ? 2 : 1));
    await Promise.all(tanda.map((p) => p.correr()));
    hechas.push(...tanda.map((p) => p.id));
    i += tanda.length;
  }
}

async function probarClase(ruta) {
  const contexto = await navegador.newContext();
  // La fecha de cada paso y «hoy» en Mi avance salen del reloj del navegador: con uno fijo, al mediodía, la prueba no
  // falla si la medianoche cae entre guardar los pasos y mirar la tira (los timers siguen andando).
  await contexto.clock.setFixedTime(MEDIODIA);
  const page = await contexto.newPage();
  page.setDefaultTimeout(10_000);
  const errores = [];
  page.on("pageerror", (e) => errores.push(`pageerror: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && errores.push(`console: ${m.text()}`));
  // Sin llave no se le pide nada a la API (si pasara, 401). Lo de afuera (videos, fuentes) no se pide, para no depender de la red.
  await contexto.route("**/*", (r) => {
    const url = new URL(r.request().url());
    if (url.origin !== base) return r.fulfill({ status: 204, body: "" });
    if (url.pathname.startsWith("/api/")) return r.fulfill({ status: 401, contentType: "application/json", body: '{"error":"sin sesión"}' });
    return r.continue();
  });
  // Un 401 de la API lo anota el navegador como error de recurso: no cuenta.
  const reales = () => errores.filter((e) => !/Failed to load resource: the server responded with a status of 401/.test(e));

  try {
    await page.goto(base + ruta, { waitUntil: "load" });
    await page.locator(".gufa-paso.actual").first().waitFor({ timeout: 5000 });
    let hechos = 0;
    while (hechos < PASOS) {
      const antes = await page.locator(".gufa-paso.actual").getAttribute("data-paso");
      if (!(await completarActual(page))) break;
      await page.waitForFunction((p) => document.querySelector(`.gufa-paso[data-paso="${p}"]`)?.classList.contains("completo"), antes, { timeout: 5000 });
      hechos++;
    }
    assert.ok(hechos >= PASOS, `avanzó ${hechos} pasos de ${PASOS}`);
    await probarPantallas(page);
    const progreso = await page.locator("#progreso-hechos").textContent();
    assert.match(progreso ?? "", new RegExp(`\\b${hechos}\\b`), `el resumen no muestra ${hechos} pasos hechos: «${progreso}»`);
    // El ámbito: la carrera de la dirección o, si la materia es común, su base.
    const { ambito, clase, enCarrera, guardados, conFecha } = await page.locator("#clase").evaluate((el) => {
      const ambito = el.dataset.carrera;
      const clase = el.dataset.clase;
      const enCarrera = location.pathname.replace(/^\/en\//, "/").split("/")[1];
      const guardado = JSON.parse(localStorage.getItem(`gufa:${ambito}:${clase}`) ?? "{}");
      const hoy = new Date().toDateString();
      const conFecha = Object.values(guardado.fechas ?? {}).filter((f) => new Date(f).toDateString() === hoy).length;
      return { ambito, clase, enCarrera, guardados: Array.isArray(guardado.completos) ? guardado.completos.length : 0, conFecha };
    });
    assert.equal(guardados, hechos, `el navegador no guardó los ${hechos} pasos en gufa:${ambito}:${clase}`);
    assert.equal(conFecha, hechos, `el navegador no guardó la fecha de hoy de los ${hechos} pasos`);
    if (ambito !== enCarrera) comunes++;
    // Mi avance, en el mismo idioma: la materia aparece empezada en cada carrera que guarda su avance con ese ámbito
    // (en una común, en todas las que la usan).
    const prefijo = ruta.startsWith("/en/") ? "/en" : "";
    await page.goto(`${base}${prefijo}/mi-avance/`, { waitUntil: "load" });
    const materia = clase.split("/")[0];
    await page.locator(".gufa-avance-carrera a.gufa-cuadro:not(.cargando)").first().waitFor({ timeout: 5000 });
    const enMapa = await page.evaluate(
      ([materia, ambito, planes]) => {
        return [...document.querySelectorAll(".gufa-avance-carrera")]
          .filter((s) => planes[s.dataset.carrera].some((m) => m.id === materia && m.ambito === ambito))
          .map((s) => [s.dataset.carrera, s.querySelector(`a.gufa-cuadro[data-id="${materia}"]`).className]);
      },
      [materia, ambito, datosDeMiAvance(prefijo).planes],
    );
    assert.ok(enMapa.some(([c]) => c === enCarrera), `Mi avance no muestra ${materia} en ${enCarrera}`);
    for (const [c, clases] of enMapa) {
      assert.match(clases, /\b(en-curso|aprobada)\b/, `Mi avance no muestra empezada ${materia} en ${c}: «${clases}»`);
      assert.match(clases, /\bnivel-[1-4]\b/, `Mi avance no pinta ${materia} en ${c}: «${clases}»`);
    }
    // La tira de actividad: hoy (el último día, el que tiene el foco) tiene los pasos de recién.
    const hoy = page.locator('.gufa-tira [role="gridcell"][tabindex="0"]');
    await hoy.waitFor({ timeout: 5000 });
    assert.match((await hoy.getAttribute("aria-label")) ?? "", new RegExp(`^${hechos}\\b`), "la tira no muestra los pasos de hoy");
    assert.match((await hoy.getAttribute("class")) ?? "", /\bnivel-4\b/, "hoy es el día con más pasos: el tono más fuerte");
    assert.deepEqual(reales(), [], "errores en la consola");
    console.log(`ok ${ruta} (${hechos} pasos${ambito !== enCarrera ? `, materia común: avance en ${ambito}` : ""})`);
  } catch (e) {
    fallas.push(ruta);
    console.error(`FALLA ${ruta}: ${e.message}`);
    for (const x of reales()) console.error(`  ${x}`);
  } finally {
    await contexto.close();
  }
}

/** El script ya contó lo leído. En un atajo, en celu, la cuenta está en los contenidos, plegada. */
const avanceDibujado = (page) => page.locator(".cap-hilo-avance:not([hidden]), main:not(:has(.cap-hilo-avance)) :is([data-devolucion], [data-marcar]:not([hidden]))").first().waitFor({ state: "attached" });

/** Toca un destino de los contenidos de un atajo: en pantallas angostas, abre antes el panel. */
async function irPorContenidos(page, href, desdeElFinal) {
  const boton = page.locator(".recorrido-boton");
  const conPanel = await boton.isVisible();
  if (conPanel) await boton.click();
  // Con JS, las secciones se ven solo en la parte en curso; desde el final de la unidad queda el enlace de la parte.
  const enlace = page.locator(`${desdeElFinal ? ".recorrido-parte" : ".recorrido-secciones a"}[href="${href}"]`);
  if (!conPanel || (await page.evaluate(() => document.documentElement.classList.contains("con-js")))) return enlace.click();
  // Sin JS, la página reserva media pantalla arriba mientras el panel está abierto, y el enlace queda en esa zona: Playwright,
  // antes de tocarlo, desplaza la página para traerlo a la vista. El panel sigue al hilo un cuadro después y el toque caía al
  // lado. Una persona toca donde lo ve: se espera a que quede quieto (la misma caja en dos cuadros seguidos) y se toca ahí, si
  // en ese punto está el enlace.
  await (await enlace.elementHandle()).waitForElementState("stable");
  const { x, y, toca } = await enlace.evaluate((a) => {
    const caja = a.getBoundingClientRect(), x = caja.x + caja.width / 2, y = caja.y + caja.height / 2, hay = document.elementFromPoint(x, y);
    return { x, y, toca: a.contains(hay) || (hay?.outerHTML.slice(0, 120) ?? "nada: queda fuera de la pantalla") };
  });
  assert.equal(toca, true, `en el lugar del enlace a ${href} hay otra cosa: ${toca}`);
  await page.mouse.click(x, y);
}

/**
 * El recorrido de un atajo: los bordes de la lectura, los destinos de los contenidos justo bajo el hilo, la sección
 * marcada y el plan, que ofrece seguir desde ahí. Nada de esto abre la solución ni cuenta como leído.
 */
async function probarRecorrido(page, ruta, width) {
  await page.goto(base + ruta);
  const plan = await page.locator(".recorrido-plan").getAttribute("href");
  const { curso } = JSON.parse(await page.locator("[data-capsulas-datos]").textContent());
  assert.equal(await page.locator("h1").count(), 1);
  assert.equal(await page.locator(".migas [aria-current=page]").count(), 1);
  const bordes = await page.evaluate(() => {
    const izquierda = (s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length).map((e) => Math.round(e.getBoundingClientRect().left));
    const derecha = (s) => Math.max(...[...document.querySelectorAll(s)].map((e) => Math.round(e.getBoundingClientRect().right)));
    return {
      lectura: [...new Set(izquierda(".cap-cabeza h1, .cap-continua > li, .cap-continua .gufa-md > *, .cap-continua :is(h2, h3:not(.sr-only), .cap-pregunta, .seguir, summary)"))],
      logo: izquierda(".encabezado .marca")[0], plan: izquierda(".recorrido-plan")[0],
      seguir: derecha(".seguir"), sitio: derecha(".encabezado .caja"),
      letra: Math.min(...[...document.querySelectorAll(".cap-continua .gufa-md > :is(h1, h2, h3, h4, h5, h6)")].map((e) => parseFloat(getComputedStyle(e).fontSize))),
      cuerpo: parseFloat(getComputedStyle(document.querySelector(".cap-continua .gufa-md")).fontSize),
      bajos: [...document.querySelectorAll(".recorrido a, .recorrido button, .seguir, .migas a")].filter((e) => e.getClientRects().length && e.getBoundingClientRect().height < 43.5).map((e) => e.textContent),
    };
  });
  assert.equal(bordes.lectura.length, 1, `la lectura arranca en un solo borde: ${bordes.lectura}`);
  assert.equal(bordes.plan, bordes.logo, "el enlace al plan, alineado con el logo");
  assert.equal(bordes.seguir, bordes.sitio, "«Seguir» llega al borde del sitio");
  assert.ok(bordes.letra >= bordes.cuerpo, "ningún subtítulo baja del cuerpo");
  assert.deepEqual(bordes.bajos, [], "controles de menos de 44 px");
  const secciones = await page.locator("[data-seccion]").evaluateAll((as) => as.map((a) => ({ href: a.getAttribute("href"), seccion: a.dataset.seccion, nombre: a.textContent, id: a.closest("[data-parte]").dataset.parte })));
  // Todas llevan a algo de la página, en el orden en que se lee.
  assert.equal(await page.evaluate((hrefs) => {
    const destinos = hrefs.map((h) => document.getElementById(h.slice(1)));
    return destinos.every((el, i) => el && (!i || destinos[i - 1].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING));
  }, secciones.map((s) => s.href)), true, "las secciones existen y van en orden");
  // Salen de la misma plantilla: se salta a la primera de cada tipo y a la última de la unidad. Abrir una optativa o un
  // cierre a elección no cambia por dónde se sigue (tools/probar-eleccion.mjs).
  const libres = await page.locator("[data-libre]").evaluateAll((lis) => lis.map((li) => li.dataset.id));
  const propias = secciones.filter((s) => !libres.includes(s.id));
  const visitas = propias.filter((s, i) => i === propias.length - 1 || propias.findIndex((x) => x.seccion === s.seccion) === i);
  for (const s of visitas) {
    await page.goto(base + ruta + s.href);
    await page.waitForFunction((href) => document.querySelector("[data-seccion][aria-current=step]")?.getAttribute("href") === href, s.href);
    assert.equal(await page.locator("[data-seccion][aria-current]").count(), 1);
    if (width < 1280) assert.ok((await page.locator("[data-aca]").textContent()).startsWith(s.nombre), "el hilo dice primero la sección");
    const { arriba, alFondo } = await page.evaluate((id) => {
      const hilo = innerWidth < 1280 ? document.querySelector(".recorrido").getBoundingClientRect().bottom : 0;
      return { arriba: document.getElementById(id).getBoundingClientRect().top - hilo, alFondo: scrollY + innerHeight >= document.documentElement.scrollHeight - 2 };
    }, s.href.slice(1));
    assert.ok(alFondo || (arriba >= -3 && arriba <= 20), `${s.href} queda justo bajo el hilo (${arriba})`);
    assert.equal(await page.locator(".cap-practica details[open]").count(), 0, "llegar a la solución no la abre");
    await page.goto(base + plan);
    const boton = page.locator("[data-seguir]");
    assert.ok((await boton.getAttribute("href")).endsWith(ruta + s.href), `el plan sigue en ${s.href}`);
    // En un atajo con lecciones, el botón nombra solo la parte; la sección la dice su fila.
    const dice = (await page.locator("[data-volver]").count()) ? page.locator("[data-aca]:visible") : boton;
    assert.ok((await dice.textContent()).includes(s.nombre));
    assert.equal(await page.locator(".fila[aria-current=step]").getAttribute("data-id"), s.id);
    assert.equal(await page.locator("[data-aca]:visible").count(), 1);
  }
  assert.deepEqual(await page.evaluate((c) => Object.keys(localStorage).filter((k) => k.startsWith(`gufa:${c}:`)), curso), [], "recorrer no cuenta como leer");
  // Con el ancla de la última parte en la dirección y una pantalla en la que esa parte asoma, bajar hasta el fondo no la
  // vuelve a marcar desde el comienzo.
  const lugar = () => page.evaluate((c) => JSON.parse(localStorage.getItem(`gufa-lugar-${c}`) ?? "null"), curso);
  const quieta = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const ultima = propias.at(-1);
  if (!ultima) return;
  await page.setViewportSize({ width, height: 1300 });
  await page.goto(base + ruta + secciones.find((s) => s.id === ultima.id).href);
  const alto = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = await page.evaluate(() => scrollY); y < alto; y += 150) {
    await page.evaluate((y) => scrollTo(0, y), y);
    await quieta();
  }
  if (ultima.seccion !== "lectura") assert.equal(await page.locator("[data-seccion=lectura][aria-current]").count(), 0, "al fondo no vuelve a la lectura");
  assert.deepEqual(await lugar(), { id: ultima.id, seccion: ultima.seccion }, "el lugar queda en lo último que se leyó");
  await page.setViewportSize({ width, height: 800 });
  // Releer una parte ya leída no borra por dónde iba en la otra.
  const { id: primera, href } = propias[0];
  if (primera !== ultima.id) {
    await page.evaluate(([c, id]) => localStorage.setItem(`gufa:${c}:${id}`, JSON.stringify({ completos: ["leida"], fechas: {}, entregas: {}, autoev: {} })), [curso, primera]);
    await page.goto(base + plan);
    await page.goto(base + ruta + href);
    await page.waitForFunction((h) => document.querySelector("[data-seccion][aria-current=step]")?.getAttribute("href") === h, href);
    assert.deepEqual(await lugar(), { id: ultima.id, seccion: ultima.seccion }, "releer no cambia el lugar");
  }
  if (width < 1280) {
    // Arriba de todo, el panel cuelga del hilo y el mismo botón lo cierra.
    await page.goto(base + plan);
    await page.goto(base + ruta);
    await page.evaluate(() => scrollTo(0, 0));
    await page.locator(".recorrido-boton").click();
    assert.ok(await page.locator(".recorrido-panel").isVisible());
    await page.locator(".recorrido-boton").click();
    assert.equal(await page.locator(".recorrido-panel").isVisible(), false, "el botón cierra el panel");
  }
  // Otra vez en la unidad, sin nada guardado: lo que sigue empieza de cero.
  await page.evaluate(() => localStorage.clear());
}

async function probarContinua(ruta) {
  for (const width of [1280, 320]) {
    for (const javaScriptEnabled of [true, false]) {
      const contexto = await navegador.newContext({
        javaScriptEnabled, viewport: { width, height: 800 }, colorScheme: width === 320 ? "dark" : "light",
      });
      const page = await contexto.newPage();
      page.setDefaultTimeout(6000);
      const errores = [];
      page.on("pageerror", (e) => errores.push(e.message));
      await contexto.route("**/*", apiFalsa().atender);
      try {
        if (javaScriptEnabled) await probarRecorrido(page, ruta, width);
        await page.goto(base + ruta);
        await page.evaluate(() => document.fonts.ready);
        for (const enlace of await page.locator(".cap-continua .gufa-md > p > a:only-child:visible").all()) {
          assert.ok((await enlace.boundingBox()).height >= 44, "el enlace de práctica mide al menos 44 px");
        }
        // En una unidad sin preguntas, el destino es el final: con una sola parte, ella misma es el comienzo.
        const conPreguntas = page.locator("[data-pregunta-tarjeta]");
        const hayPreguntas = await page.locator('[data-continua] > li:not([data-preguntas=""])[data-preguntas]').count();
        const pregunta = hayPreguntas ? await conPreguntas.first().getAttribute("id") : "cap-fin";
        await page.goto(base + ruta + "#" + pregunta);
        const lista = page.locator("[data-continua] > li[data-id]:not(.cap-aparte)"); // un cierre va en su página
        assert.equal(await page.locator(".cap-mazo, .cap-tarjeta, [data-preguntame]").count(), 0);
        assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType), "none");
        await irPorContenidos(page, "#" + await lista.first().getAttribute("id"), !hayPreguntas);
        if (width < 1280 && javaScriptEnabled) assert.equal(await page.locator(".recorrido-panel").isVisible(), false, "al elegir, el panel se cierra");
        if (width < 1280 && !javaScriptEnabled) {
          // Sin JS sigue abierto: no tapa el destino, y el mismo botón lo cierra. (El panel sigue al hilo un cuadro después.)
          await page.waitForTimeout(100);
          const panel = await page.locator(".recorrido-panel").boundingBox();
          const titulo = await lista.first().locator("h2").first().boundingBox();
          assert.ok(titulo.y >= panel.y + panel.height - 1 && titulo.y + titulo.height <= 800, `sin JS, el panel tapa el destino (${titulo.y}, ${panel.y + panel.height})`);
          await page.locator(".recorrido-boton").click();
          assert.equal(await page.locator(".recorrido-panel").isVisible(), false, "sin JS, el botón cierra el panel");
        }
        assert.equal(new URL(page.url()).hash, "#" + await lista.first().getAttribute("id"));
        await page.goBack();
        assert.equal(new URL(page.url()).hash, "#" + pregunta);
        const curso = JSON.parse(await page.locator("[data-capsulas-datos]").textContent()).curso;
        const avance = () => page.evaluate((c) => Object.keys(localStorage).filter((k) => k.startsWith(`gufa:${c}:`)), curso);
        for (const d of await page.locator(".cap-practica details").all()) {
          assert.equal(await d.evaluate((x) => x.open), false);
          const boton = d.locator("summary");
          await boton.focus();
          await page.keyboard.press("Enter");
          assert.ok(await d.locator(".gufa-md").isVisible());
          assert.equal(await d.locator("input, textarea, form").count(), 0);
          assert.ok((await boton.boundingBox()).height >= 44);
          await page.keyboard.press("Space");
          assert.equal(await d.evaluate((x) => x.open), false);
        }
        assert.deepEqual(await avance(), []);
        const sinDesborde = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
        assert.ok(await sinDesborde());
        if (javaScriptEnabled) {
          for (const li of await lista.all()) {
            const marcar = li.locator("[data-marcar] button");
            if (await marcar.count()) await marcar.click();
            else await contestarTarjeta(li);
            assert.ok(await li.or(page.locator("h1")).locator("[data-leida]").isVisible()); // en la de un cierre, va en el título
          }
          assert.equal((await avance()).length, await lista.count());
          await page.reload();
          await avanceDibujado(page);
          assert.equal(await page.locator("[data-leida]:visible").count(), await lista.count());
          assert.equal(await page.locator(".cap-practica details[open]").count(), 0);
          const idioma = page.locator(".encabezado a.idioma").first();
          if (await idioma.count()) {
            const n = await lista.count();
            await idioma.click();
            await avanceDibujado(page);
            assert.equal(new URL(page.url()).hash, "#" + pregunta);
            assert.equal(await page.locator("[data-leida]:visible").count(), n);
            await page.goBack();
          }
        } else if (hayPreguntas) {
          await lista.first().locator(".cap-respuesta summary").first().click();
          assert.ok(await lista.first().locator(".cap-respuesta").first().evaluate((x) => x.open));
        }
        // Después de una optativa o de un cierre a elección se sigue por el recorrido, que puede estar en el plan.
        const sigue = lista.last().locator(".cap-siguiente");
        if (await lista.last().getAttribute("data-libre") === null) await sigue.click();
        else await page.goto(base + ruta + "#cap-fin");
        assert.equal(new URL(page.url()).hash, "#cap-fin");
        await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
        assert.ok(await sinDesborde(), "desborde al duplicar la letra");
        assert.deepEqual(errores, []);
        console.log(`ok ${ruta} (lectura continua, ${width}px, ${javaScriptEnabled ? "con" : "sin"} JS)`);
      } catch (e) {
        fallas.push(ruta);
        console.error(`FALLA ${ruta} (${width}px, JS=${javaScriptEnabled}): ${e.stack}`);
      } finally {
        await contexto.close();
      }
    }
  }
}

// En el taller de ejemplo, cambiar de idioma no debe enviar la consulta ni siquiera en Referer.
async function probarPrivacidadIdioma() {
  const taller = JSON.parse(readFileSync(join(raizRepo, "tools/fixtures/atajo/capsulas.json"), "utf8"));
  const inicio = `/atajos/${taller.id}/`;
  if (!existsSync(join(DIST, inicio)) && !process.env.ATAJOS?.split(",").includes("tools/fixtures/atajo")) return;

  for (const javaScriptEnabled of [true, false]) {
    const page = await navegador.newPage({ javaScriptEnabled });
    try {
      page.setDefaultTimeout(5000);
      await page.route("**/*", (r) => new URL(r.request().url()).origin === base ? r.continue() : r.abort());
      for (const unidad of [...taller.unidades.slice(0, 2).map((u) => u.id), "repaso"]) {
        for (const en of [false, true]) {
          const ruta = `${inicio}${unidad}/`;
          const origen = base + (en ? "/en" : "") + ruta;
          const destino = base + (en ? "" : "/en") + ruta;
          await page.goto(origen + "?privada=mock#c-01");
          const [peticion] = await Promise.all([
            page.waitForRequest((r) => r.isNavigationRequest() && r.frame() === page.mainFrame()),
            page.locator(`.encabezado a.idioma[hreflang="${en ? "es" : "en"}"]`).click(),
          ]);
          assert.equal(peticion.url(), destino, "la petición debe ir al otro idioma sin consulta");
          assert.equal((await peticion.response())?.status(), 200, "el destino debe existir");
          assert.equal(await peticion.headerValue("referer"), null, `Referer desde ${origen} con JS=${javaScriptEnabled}`);
          assert.equal(page.url().split("#")[0], destino);
          console.log(`ok ${origen} (idioma sin consulta ni Referer, JS=${javaScriptEnabled})`);
        }
      }
    } finally {
      await page.close();
    }
  }
}

try {
  await Promise.all([recorrer(mias.filter((p) => p.serie === "clases")), recorrer(mias.filter((p) => p.serie === "cursos"))]);
} finally {
  await navegador.close();
  srv.close();
}

// --- La clase de a un paso por pantalla

/** Anterior vuelve al paso de antes y su dirección; «atrás» del navegador también; «Ver todo junto» muestra todos. */
async function probarPantallas(page) {
  await irAlActual(page);
  const actual = await page.locator(".gufa-paso.actual").getAttribute("id");
  await page.locator("#paso-anterior").click();
  const antes = await page.locator(".gufa-pantalla:not([hidden])").getAttribute("id");
  assert.notEqual(antes, actual, "Anterior no cambió de pantalla");
  assert.equal(new URL(page.url()).hash, `#${antes}`);
  await page.goBack();
  await page.locator(`#${actual}:not([hidden])`).waitFor({ timeout: 5000 });
  // Con atrás del navegador, el foco va al título del paso, como con Seguir.
  await page.waitForFunction((id) => document.activeElement === document.querySelector(`#${id} h2`), actual, { timeout: 5000 });
  await page.goForward();
  await page.waitForFunction((id) => document.activeElement === document.querySelector(`#${id} h2`), antes, { timeout: 5000 });
  await page.goBack();
  await page.locator(`#${actual}:not([hidden])`).waitFor({ timeout: 5000 });
  // Un paso bloqueado no se abre por su dirección: lleva al actual.
  const bloqueado = await page.locator(".gufa-paso.bloqueado").first().getAttribute("id").catch(() => null);
  if (bloqueado) {
    await page.evaluate((id) => (location.hash = id), bloqueado);
    await page.locator(`#${actual}:not([hidden])`).waitFor({ timeout: 5000 });
    assert.ok(await page.locator(`#${bloqueado}`).isHidden(), "un paso bloqueado se abrió por su dirección");
  }
  const total = await page.locator(".gufa-pantalla").count();
  await page.locator("#ver-todo").click();
  assert.equal(await page.locator(".gufa-pantalla:not([hidden])").count(), total, "«Ver todo junto» no muestra todos los pasos");
  assert.ok(await page.locator("#paso-nav").isHidden(), "con todo junto, Anterior y Seguir sobran");
  if (bloqueado) {
    const accion = page.locator(`#${bloqueado} [data-accion], #${bloqueado} .gufa-responder`).first();
    if (await accion.count()) assert.ok(await accion.isDisabled(), "un paso bloqueado se puede completar o responder");
  }
  await page.locator("#ver-todo").click();
  assert.equal(await page.locator(".gufa-pantalla:not([hidden])").count(), 1);
}

/**
 * «Ver todo junto» se recuerda para todas las clases. En una clase nueva, con la pregunta previa sin responder, lo que
 * viene después se ve solo por su título; al imprimir, todo. Al responder la previa (y elegir en la decisión) se abre.
 */
async function probarTodoAntesDePensar(ruta) {
  const contexto = await navegador.newContext();
  try {
    await contexto.route("**/*", (r) => {
      const url = new URL(r.request().url());
      if (url.origin !== base) return r.fulfill({ status: 204, body: "" });
      if (url.pathname.startsWith("/api/")) return r.fulfill({ status: 401, contentType: "application/json", body: "{}" });
      return r.continue();
    });
    await contexto.addInitScript(() => localStorage.setItem("gufa:vista", "todo"));
    const page = await contexto.newPage();
    await page.goto(base + ruta, { waitUntil: "load" });
    await page.locator("#clase[data-vista=todo]").waitFor({ state: "attached", timeout: 5000 });
    const orden = await page.evaluate(() => [...document.querySelectorAll(".gufa-pantalla")].map((p) => ({ id: p.id, tipo: p.id === "decision" ? "decision" : p.dataset.tipo })));
    const previa = orden.findIndex((p) => p.tipo === "pregunta_previa");
    if (previa === -1) return console.log(`ok ${ruta}: sin pregunta previa, todo junto se ve entero`);
    const despues = orden.slice(previa + 1).filter((p) => p.tipo !== "decision");
    const cuerpo = (id) => page.locator(`#${id} .gufa-paso-cuerpo`);
    assert.ok(await cuerpo(orden[previa].id).isVisible(), "la pregunta previa no se ve");
    for (const p of despues) {
      assert.ok(await cuerpo(p.id).isHidden(), `con la previa sin responder, ${p.id} se ve entero`);
      assert.ok(await page.locator(`#${p.id} .gufa-paso-titulo`).isVisible(), `${p.id} no muestra su título`);
    }
    await page.emulateMedia({ media: "print" });
    for (const p of despues) assert.ok(await cuerpo(p.id).isVisible(), `al imprimir, ${p.id} no se ve`);
    assert.ok(await page.locator(".gufa-espera").first().isHidden(), "al imprimir se ve el aviso de lo que falta");
    await page.emulateMedia({ media: "screen" });
    // El aviso lleva a lo que falta, y atrás y adelante llevan la pantalla hasta el paso.
    const enVista = (id) => page.evaluate((id) => { const r = document.querySelector(`#${id}`).getBoundingClientRect(); return r.top >= -2 && r.top < innerHeight; }, id);
    const ultimo = despues.at(-1).id;
    // El aviso dice el tipo del paso que falta: «Falta: Pregunta previa.».
    const textosAviso = JSON.parse(readFileSync(join(raizRepo, `site/src/textos/${ruta.startsWith("/en/") ? "en" : "es"}.json`), "utf8"));
    const tipoPrevia = await page.locator(`#${orden[previa].id}`).getAttribute("data-tipo-nombre");
    assert.equal(await page.locator(`#${ultimo} .gufa-espera`).textContent(), textosAviso.recorrido.esperaPaso.replace(/<[^>]+>/g, "").replace("{paso}", tipoPrevia), "con la previa sin responder, el aviso no dice «Falta: Pregunta previa»");
    await page.locator(`#${ultimo} .gufa-espera a`).click();
    await page.waitForFunction((id) => location.hash === `#${id}`, orden[previa].id);
    for (let i = 0; i < 20 && !(await enVista(orden[previa].id)); i++) await page.waitForTimeout(100);
    assert.ok(await enVista(orden[previa].id), "el enlace del aviso no lleva a la pregunta previa");
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await page.goBack();
    await page.goForward();
    await page.waitForFunction((id) => document.activeElement === document.querySelector(`#${id} h2`), orden[previa].id, { timeout: 5000 });
    assert.ok(await enVista(orden[previa].id), "con adelante, la pantalla no llega al paso");
    // Responde la previa: se abre hasta la decisión, si hay; al elegir, el resto.
    await page.locator(`#${orden[previa].id} textarea.gufa-texto`).fill("Una respuesta de prueba, antes de leer nada todavía.");
    await page.locator(`#${orden[previa].id} [data-accion=entregar]`).click();
    const k = orden.findIndex((p) => p.tipo === "decision");
    const siguiente = orden.find((p, i) => i > previa && p.tipo !== "decision" && (k === -1 || i < k));
    if (siguiente) await cuerpo(siguiente.id).waitFor({ state: "visible", timeout: 5000 });
    if (k !== -1) {
      const tras = orden.slice(k + 1)[0];
      // La decisión se abre con el repaso hecho, que va antes. Mientras falte, el aviso de lo que viene después de la
      // decisión dice qué falta y enlaza a eso, no a la decisión cerrada.
      for (const p of orden.slice(previa + 1, k)) {
        const aviso = page.locator(`#${tras.id} .gufa-espera`);
        // El tipo del paso («Repaso»), no su título.
        const nombre = await page.locator(`#${p.id}`).evaluate((el) => el.dataset.tipoNombre);
        const textos = JSON.parse(readFileSync(join(raizRepo, `site/src/textos/${ruta.startsWith("/en/") ? "en" : "es"}.json`), "utf8"));
        assert.equal(await aviso.textContent(), textos.recorrido.esperaPaso.replace(/<[^>]+>/g, "").replace("{paso}", nombre), `con ${p.id} sin hacer, el aviso no dice qué falta`);
        assert.equal(await aviso.locator("a").getAttribute("href"), `#${p.id}`, `con ${p.id} sin hacer, el aviso no enlaza a ${p.id}`);
        assert.ok(await page.locator("#decision input[name=decision]").first().isDisabled(), `con ${p.id} sin hacer, la decisión se puede elegir`);
        await assertTexto(page.locator("#decision .gufa-decision-elegida"), /\S/, "aviso de la decisión cerrada");
        if (p.tipo === "autoevaluacion") await responderChequeo(page, page.locator(`#${p.id}`));
        else await page.locator(`#${p.id} [data-accion=completar]`).click();
        await page.locator(`#${p.id}.completo`).waitFor({ state: "attached", timeout: 5000 });
      }
      assert.ok(await cuerpo(tras.id).isHidden(), "sin decidir, lo que viene después de la decisión se ve entero");
      await page.locator("#decision input[name=decision]").first().check();
      await cuerpo(tras.id).waitFor({ state: "visible", timeout: 5000 });
    }
    console.log(`ok ${ruta}: todo junto espera la previa${k !== -1 ? " y la decisión" : ""}`);
  } catch (e) {
    fallas.push(`${ruta} todo junto`);
    console.error(`FALLA ${ruta} todo junto: ${e.message}`);
  } finally {
    await contexto.close();
  }
}

/**
 * Una decisión salteada cuya pregunta ya se respondió en el chequeo queda cerrada y cuenta como hecha: «Ver todo junto»
 * no esconde lo que sigue (antes la clase quedaba trabada, con el paso actual escondido).
 */
async function probarDecisionCerradaEnTodo(ruta) {
  const contexto = await navegador.newContext();
  try {
    await contexto.route("**/*", (r) => {
      const url = new URL(r.request().url());
      if (url.origin !== base) return r.fulfill({ status: 204, body: "" });
      if (url.pathname.startsWith("/api/")) return r.fulfill({ status: 401, contentType: "application/json", body: "{}" });
      return r.continue();
    });
    const page = await contexto.newPage();
    await page.goto(base + ruta, { waitUntil: "load" });
    // Completos todos los pasos hasta el chequeo de la decisión, con su pregunta respondida, y sin elegir antes de leer.
    await page.evaluate(() => {
      const c = document.querySelector("#clase");
      const d = document.querySelector("#decision");
      const pasos = [...document.querySelectorAll(".gufa-paso")].map((p) => p.dataset.paso);
      const hasta = pasos.indexOf(d.dataset.paso);
      const q = document.querySelector(`.gufa-pregunta[data-pregunta="${d.dataset.pregunta}"]`);
      localStorage.setItem(`gufa:${c.dataset.carrera}:${c.dataset.clase}`, JSON.stringify({
        completos: pasos.slice(0, hasta + 1), fechas: {}, entregas: {},
        autoev: { [d.dataset.pregunta]: { respuesta: q.dataset.correcta, correcta: true } },
      }));
      localStorage.setItem("gufa:vista", "todo");
    });
    await page.reload({ waitUntil: "load" });
    await page.locator("#clase[data-vista=todo]").waitFor({ state: "attached", timeout: 5000 });
    assert.ok(await page.locator("#decision input[name=decision]").first().isDisabled(), "la decisión no quedó cerrada");
    assert.equal(await page.locator("[data-espera]").count(), 0, "con la decisión cerrada, «Ver todo junto» sigue escondiendo pasos");
    const actual = page.locator(".gufa-paso.actual .gufa-paso-cuerpo");
    if (await actual.count()) assert.ok(await actual.isVisible(), "el paso actual quedó escondido");
    console.log(`ok ${ruta}: decisión cerrada en el chequeo, todo junto no traba la clase`);
  } catch (e) {
    fallas.push(`${ruta} decisión cerrada`);
    console.error(`FALLA ${ruta} decisión cerrada: ${e.message}`);
  } finally {
    await contexto.close();
  }
}

/**
 * En celu (390 px), «Seguir: <paso>» se lee entero: sin puntos suspensivos ni texto cortado, y el botón entra en la
 * pantalla (si hace falta, en dos líneas).
 */
async function probarSeguirEnCelu(ruta) {
  const contexto = await navegador.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    await contexto.route("**/*", (r) => {
      const url = new URL(r.request().url());
      if (url.origin !== base) return r.fulfill({ status: 204, body: "" });
      if (url.pathname.startsWith("/api/")) return r.fulfill({ status: 401, contentType: "application/json", body: "{}" });
      return r.continue();
    });
    const page = await contexto.newPage();
    await page.goto(base + ruta, { waitUntil: "load" });
    // La previa y el repaso hechos y la decisión tomada: desde la decisión, Seguir nombra el paso que viene.
    await page.evaluate(() => {
      const c = document.querySelector("#clase");
      const d = document.querySelector("#decision");
      const pantallas = [...document.querySelectorAll(".gufa-pantalla")];
      const antes = pantallas.slice(0, pantallas.indexOf(d)).map((p) => p.dataset.paso);
      localStorage.setItem(`gufa:${c.dataset.carrera}:${c.dataset.clase}`, JSON.stringify({ completos: antes, fechas: {}, entregas: {}, autoev: { [d.dataset.decision]: { respuesta: "0", correcta: null } } }));
    });
    await page.goto(base + ruta + "#decision", { waitUntil: "load" });
    await page.locator("#clase[data-listo]").waitFor({ state: "attached", timeout: 5000 });
    const seguir = page.locator("#paso-seguir");
    if (await seguir.isHidden()) return console.log(`ok ${ruta} en celu: la decisión va al final, sin Seguir`);
    const medida = await page.evaluate(() => {
      const b = document.querySelector("#paso-seguir").getBoundingClientRect();
      const t = document.querySelector("#paso-seguir-texto");
      return { cabe: t.scrollWidth <= t.clientWidth + 1 && t.scrollHeight <= t.clientHeight + 1, puntos: getComputedStyle(t).textOverflow, izquierda: b.left, derecha: b.right, ancho: innerWidth, texto: t.textContent };
    });
    assert.ok(medida.cabe, `en celu, «${medida.texto}» no entra en el botón`);
    assert.notEqual(medida.puntos, "ellipsis", "en celu, Seguir corta su texto con puntos suspensivos");
    assert.ok(medida.izquierda >= 0 && medida.derecha <= medida.ancho, "en celu, Seguir se sale de la pantalla");
    console.log(`ok ${ruta} en celu: «${medida.texto}» se lee entero`);
  } catch (e) {
    fallas.push(`${ruta} Seguir en celu`);
    console.error(`FALLA ${ruta} Seguir en celu: ${e.message}`);
  } finally {
    await contexto.close();
  }
}

/** Sin JS se ven todos los pasos seguidos, con su contenido (el script en línea tampoco corre). */
async function probarSinJs(ruta) {
  const contexto = await navegador.newContext({ javaScriptEnabled: false });
  try {
    const page = await contexto.newPage();
    await page.goto(base + ruta, { waitUntil: "load" });
    const total = await page.locator(".gufa-pantalla").count();
    assert.ok(total > 1);
    for (const p of await page.locator(".gufa-pantalla").all()) assert.ok(await p.isVisible(), `sin JS, ${await p.getAttribute("id")} no se ve`);
    assert.ok(await page.locator(".gufa-paso .gufa-paso-cuerpo").first().isVisible(), "sin JS, el contenido del paso no se ve");
    assert.ok(await page.locator("nav#contenidos li[data-clase] a[aria-current=page]").isVisible(), "sin JS, la barra de contenidos no se ve");
    console.log(`ok ${ruta} sin JS: ${total} pantallas seguidas`);
  } catch (e) {
    fallas.push(`${ruta} sin JS`);
    console.error(`FALLA ${ruta} sin JS: ${e.message}`);
  } finally {
    await contexto.close();
  }
}

// --- El explorador (docs/explorar.md)

/** Lo que quedó en el índice, por idioma: cada fragmento es un JSON comprimido con una marca adelante. */
function registrosDelIndice(idioma) {
  const dir = join(DIST, "medios/pagefind/fragment");
  return readdirSync(dir)
    .filter((f) => f.startsWith(`${idioma}_`))
    .map((f) => JSON.parse(gunzipSync(readFileSync(join(dir, f))).toString("utf8").replace(/^pagefind_dcd/, "")));
}

/** Cada resultado lleva a una página que existe, y a un ancla que está en ella; ninguno es una solución ni está repetido. */
async function probarIndiceExplorar() {
  try {
    const htmls = new Map();
    let listadas = 0;
    const detalle = ["es", "en"].filter((i) => i === "es" || hay(`/${i}/`)).map((idioma) => {
      const registros = registrosDelIndice(idioma);
      const urls = registros.map((r) => r.url);
      assert.ok(registros.length > 0, `el índice en ${idioma} está vacío`);
      assert.deepEqual(repetidas(urls), [], "hay direcciones repetidas en el índice");
      for (const url of urls) {
        const { pathname, hash } = new URL(url, "http://x");
        assert.equal(pathname.startsWith("/en/"), idioma === "en", `${url} está en el índice de ${idioma}`);
        assert.doesNotMatch(pathname, /\/solucion\//);
        assert.ok(hay(pathname), `${url} no existe`);
        if (!htmls.has(pathname)) htmls.set(pathname, readFileSync(join(DIST, pathname, "index.html"), "utf8"));
        assert.ok(!/http-equiv="refresh"/.test(htmls.get(pathname).slice(0, 600)), `${url} es una redirección`);
        if (hash) assert.ok(htmls.get(pathname).includes(`id="${hash.slice(1)}"`), `${url}: no está el ancla`);
      }
      // Lo que solo dice dónde está algo no se busca, y las fuentes quedan en la página, no en el índice.
      for (const r of registros) {
        assert.deepEqual(Object.keys(r.meta).filter((k) => !["title", "capacidad", "image", "image_alt"].includes(k)), [], `${r.url}: Pagefind busca en un dato que solo se muestra`);
        assert.doesNotMatch(r.content, /(^|[.!?…] )(Fuentes?|Sources?|Solo consulta|Reference only)[:.] .{0,300}(CC BY|[Ss]olo enlace|[Ll]ink only)/, `${r.url}: hay fuentes en el índice`);
      }
      // Las listas de fuentes, leídas de la página armada, siguen en ella y no están en el índice. Se comparan las letras: el
      // índice y la página no ponen igual los espacios ni la puntuación.
      const letras = (t) => t.replace(/[^\p{L}\p{N}]/gu, "");
      const letrasDeHtml = (h) => letras(h.split(/<[^>]*>|[<>]|&[#\w]+;/).join(""));
      const porPagina = Object.groupBy(registros, (r) => r.url.split("#")[0]);
      for (const [ruta, html] of htmls) {
        if (!porPagina[ruta]) continue; // es del otro idioma
        for (const [, , seccion] of html.matchAll(/<h([1-6])\b[^>]*>\s*(?:Para seguir leyendo|Fuentes de este bloque|Further reading|Sources for this block)\s*<\/h\1>([\s\S]*?<\/ul>)/g))
          for (const [, item] of seccion.matchAll(/<li>([\s\S]*?)<\/li>/g)) {
            const obra = letrasDeHtml(item).slice(0, 40);
            for (const r of porPagina[ruta]) assert.ok(!letras(r.content).includes(obra), `${r.url}: «${item.slice(0, 80)}» es una fuente y está en el índice`);
            listadas++;
          }
      }
      const clasesDelIndice = new Set(registros.filter((r) => r.filters.tipo[0] === "clase").map((r) => r.url));
      // Las clases de un tramo común están en cada camino que lo usa: en el índice, una sola vez.
      const comunes = new Set(lista.filter((r) => r.startsWith("/en/") === (idioma === "en")).map((r) => r.replace(/^(\/en)?\/[^/]+/, "")));
      assert.equal(clasesDelIndice.size >= comunes.size, true, `el índice en ${idioma} tiene ${clasesDelIndice.size} clases de ${comunes.size}`);
      return `${registros.length} en ${idioma}`;
    });
    console.log(`ok índice del explorador (${detalle.join(", ")}; ${listadas} fuentes listadas, ninguna en el índice)`);
  } catch (e) {
    fallas.push("índice del explorador");
    console.error(`FALLA índice del explorador: ${e.message}`);
  }
}

/**
 * Explorar: abrir la página no baja nada del índice; buscar por el título de una clase la encuentra y el enlace lleva
 * derecho a ella; el filtro anda con el teclado y queda en la dirección, después del «#»; al recargar vuelve; «Ver más»
 * lleva el foco al primero de los nuevos; sin resultados y sin red dice cosas distintas, y se puede probar de nuevo.
 */
async function probarExplorar(page, api) {
  const idioma = new URL(page.url()).pathname.startsWith("/en/") ? "en" : "es";
  const registros = registrosDelIndice(idioma);
  const pedidos = [];
  page.on("request", (r) => pedidos.push(new URL(r.url())));
  await page.reload({ waitUntil: "networkidle" });
  const delIndice = () => pedidos.filter((u) => u.pathname.startsWith("/medios/pagefind/"));
  assert.deepEqual(delIndice().map(String), [], "la página pide el índice antes de buscar");

  const campo = page.getByRole("searchbox");
  const estado = page.locator("[data-estado]");
  const titulos = page.locator("[data-lista] [data-titulo]");
  const terminado = () => page.waitForFunction(() => /\d/.test(document.querySelector("[data-estado]").textContent));
  // La del título más largo: la búsqueda más precisa, y siempre la misma con el mismo contenido.
  const clase = registros.filter((r) => r.filters.tipo[0] === "clase").sort((a, b) => b.meta.title.length - a.meta.title.length || a.url.localeCompare(b.url))[0];
  await campo.fill(clase.meta.title);
  await terminado();
  const hrefs = await titulos.evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  assert.ok(hrefs.includes(clase.url), `buscar «${clase.meta.title}» no encuentra ${clase.url}: ${hrefs.join(", ")}`);
  assert.ok(hrefs.length <= 10, "se bajan más de 10 resultados por vez");
  assert.ok((await page.locator("[data-lista] mark").count()) > 0, "no se marca lo encontrado");
  const cuenta = (de) => page.locator(`[data-cuantos="${de}"]`).textContent().then(Number);
  assert.equal(await cuenta(""), Number((await estado.textContent()).match(/\d+/)[0]), "la cuenta de «Todo» no es la de los resultados");
  assert.ok((await cuenta("clase")) > 0, "las cuentas por tipo no siguen la búsqueda");
  assert.ok(delIndice().length > 0);

  // El filtro, con el teclado: la primera flecha elige el primer tipo.
  await campo.fill("");
  await page.locator("[data-recorrer]").waitFor({ state: "visible" });
  await page.locator('[name="tipo"]').first().focus();
  await page.keyboard.press("ArrowRight");
  await terminado();
  const tipo = await page.locator('[name="tipo"]:checked').inputValue();
  const deEse = registros.filter((r) => r.filters.tipo[0] === tipo);
  assert.equal(Number((await estado.textContent()).match(/\d+/)[0]), deEse.length, `sin palabras, el filtro ${tipo} no muestra todo lo de ese tipo`);
  assert.equal(new URL(page.url()).hash, `#tipo=${tipo}`);
  assert.equal(new URL(page.url()).search, "", "la búsqueda no viaja al servidor");
  await campo.fill(clase.meta.title);
  await page.waitForFunction(() => location.hash.includes("q="));
  await page.locator('[name="tipo"][value="clase"]').check();
  await page.waitForFunction((u) => [...document.querySelectorAll("[data-lista] [data-titulo]")].some((a) => a.getAttribute("href") === u), clase.url);
  await page.reload({ waitUntil: "load" });
  await terminado();
  assert.equal(await campo.inputValue(), clase.meta.title, "al recargar se pierde la búsqueda");
  assert.equal(await page.locator('[name="tipo"]:checked').inputValue(), "clase");

  // Otra búsqueda en la dirección, sin tipo: vuelve a «Todo». Lo mismo al tocar «Buscar en todo».
  await page.evaluate((q) => (location.hash = `#${new URLSearchParams({ q })}`), clase.meta.title);
  await page.waitForFunction(() => document.querySelector('[name="tipo"]:checked').value === "", null, { timeout: 5000 });
  await terminado();
  assert.doesNotMatch(new URL(page.url()).hash, /tipo=/, "una búsqueda sin tipo se queda con el filtro anterior");

  // «agente» encuentra las clases que lo dicen, no todas las de un camino que lo dice en su título.
  const [palabra, raizDe] = idioma === "en" ? ["agent", /agent/i] : ["agente", /agent/i];
  const queLoDicen = registros.filter((r) => r.filters.tipo[0] === "clase" && raizDe.test(`${r.meta.title} ${r.meta.capacidad ?? ""} ${r.content}`)).length;
  await campo.fill(palabra);
  await page.waitForFunction((q) => location.hash === `#q=${q}`, palabra);
  await terminado();
  assert.ok((await cuenta("clase")) <= queLoDicen, `«${palabra}» trae ${await cuenta("clase")} clases y solo ${queLoDicen} lo dicen`);
  // «phishing» muestra una explicación, no la bibliografía.
  await campo.fill("phishing");
  await page.waitForFunction(() => location.hash === "#q=phishing");
  await terminado();
  for (const x of await page.locator("[data-extracto]:visible").allTextContents()) assert.doesNotMatch(x, /CC BY|Argentina\.gob\.ar|(Fuentes?|Sources?):/, "el extracto es una fuente");

  // Un tipo con más de una tanda, si lo hay.
  const cuantos = Object.entries(Object.groupBy(registros, (r) => r.filters.tipo[0])).find(([, rs]) => rs.length > 10);
  if (cuantos) {
    await campo.fill("");
    await page.locator(`[name="tipo"][value="${cuantos[0]}"]`).check();
    await page.waitForFunction((n) => document.querySelector("[data-estado]").textContent.includes(String(n)), cuantos[1].length);
    await page.locator("[data-mas]").dblclick();
    await page.waitForFunction(() => document.querySelectorAll("[data-lista] > li").length > 10);
    assert.equal(await page.evaluate(() => [...document.querySelectorAll("[data-lista] > li")].indexOf(document.activeElement.closest("li"))), 10, "«Ver más» no deja el foco en el primero de los nuevos");
    // Hasta el final: con el doble clic del principio, nada repetido y nada salteado.
    for (let vuelta = 0; vuelta < 5 && (await page.locator("[data-mas]").isVisible()); vuelta++) {
      const antes = await titulos.count();
      await page.locator("[data-mas]").click();
      await page.waitForFunction((n) => document.querySelectorAll("[data-lista] > li").length > n, antes);
    }
    const vistas = await titulos.evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    assert.deepEqual(repetidas(vistas), [], "«Ver más» repite resultados");
    if (await page.locator("[data-mas]").isHidden()) assert.equal(vistas.length, cuantos[1].length, "«Ver más» saltea resultados");
  }

  // En un celu de 320 px nada se sale y todo se puede tocar.
  await page.setViewportSize({ width: 320, height: 640 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "a 320 px se corre de costado");
  const chicos = await page.$$eval("main a, main button, main .opcion, main input[type=search]", (els) => els.filter((e) => e.checkVisibility()).map((e) => [e.textContent.trim() || e.id, e.getBoundingClientRect().height]).filter(([, alto]) => alto < 44));
  assert.deepEqual(chicos, [], "hay cosas de menos de 44 px");

  await page.locator('[name="tipo"][value=""]').check();
  // Pagefind le saca letras a lo que no está hasta encontrar algo: eso no es un resultado.
  await campo.fill("zzqxwv");
  await page.locator("[data-nada]").waitFor({ state: "visible" });
  assert.match(await estado.textContent(), /^0 /);
  // Sin red desde antes de usar el buscador: no dice que no hay nada, dice que no pudo.
  api.erroresEsperados = /Failed to load|pagefind|Pagefind/;
  // Si falta solo un trozo del índice, tampoco: es lo que pasa con una pestaña abierta mientras se publica otra versión.
  await page.reload({ waitUntil: "load" });
  await page.locator("[data-nada]").waitFor({ state: "visible" });
  const sinTrozo = (r) => r.fulfill({ status: 404, body: "" });
  for (const parte of ["index", "filter"]) {
    await page.context().route(`**/medios/pagefind/${parte}/**`, sinTrozo);
    await page.reload({ waitUntil: "load" });
    await page.locator("[data-error]").waitFor({ state: "visible" });
    await page.context().unroute(`**/medios/pagefind/${parte}/**`, sinTrozo);
  }
  const corte = (r) => r.abort();
  await page.context().route("**/medios/pagefind/**", corte);
  await page.reload({ waitUntil: "load" });
  await page.locator("[data-error]").waitFor({ state: "visible" });
  assert.ok(await page.locator("[data-nada]").isHidden(), "sin red dice que no hay resultados");
  await page.context().unroute("**/medios/pagefind/**", corte);
  await campo.evaluate((el, v) => (el.value = v), clase.meta.title);
  await page.locator("[data-reintentar]").click();
  await terminado();
  assert.ok(await page.locator("[data-error]").isHidden());
  // El enlace lleva derecho a la clase, sin pedir nada antes.
  await page.locator(`[data-lista] a[href="${clase.url}"]`).click();
  await page.waitForURL((u) => u.pathname === new URL(clase.url, base).pathname);
  return `${registros.length} en el índice, ${delIndice().length} pedidos en toda la prueba`;
}

/** Sin JavaScript no hay buscador, pero están los caminos y los cursos para recorrer. */
async function probarExplorarSinJs(ruta) {
  const contexto = await navegador.newContext({ javaScriptEnabled: false });
  try {
    const page = await contexto.newPage();
    await page.goto(base + ruta, { waitUntil: "load" });
    assert.ok(await page.locator("form[role=search]").isHidden(), "sin JS se ve un buscador que no anda");
    const enlaces = await page.locator("[data-recorrer] a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    assert.ok(enlaces.length > 0 && enlaces.every(hay), `sin JS, faltan enlaces para recorrer: ${enlaces.join(", ")}`);
    console.log(`ok ${ruta} sin JS: ${enlaces.length} enlaces para recorrer`);
  } catch (e) {
    fallas.push(`${ruta} sin JS`);
    console.error(`FALLA ${ruta} sin JS: ${e.message}`);
  } finally {
    await contexto.close();
  }
}

// --- La barra de contenidos

/**
 * La barra de contenidos de una clase (src/components/Contenidos.astro): en compu, a la izquierda con la clase actual
 * marcada y sus pasos, que llevan a cada pantalla; se esconde y lo recuerda al recargar. En celu, el botón «Contenidos»
 * abre el panel, que se cierra con Escape, tocando afuera o eligiendo un paso. Marca la clase hecha con lo guardado en el
 * navegador, y al imprimir no sale.
 */
async function probarContenidos(page) {
  // Sin llave, la página no le pide nada a la API.
  const alApi = [];
  page.on("request", (r) => new URL(r.url()).pathname.startsWith("/api/") && alApi.push(new URL(r.url()).pathname));
  await page.reload({ waitUntil: "networkidle" });
  assert.deepEqual(alApi, [], `sin llave, pedidos a la API: ${alApi.join(", ")}`);
  const nav = page.locator("nav#contenidos");
  const abrir = page.locator(".gufa-contenidos-abrir");
  const cerrar = nav.locator(".gufa-contenidos-cerrar");
  assert.ok(await nav.getAttribute("aria-label"), "la barra es un <nav> con nombre");
  await page.locator(".con-contenidos[data-listo]").waitFor();
  assert.ok(await nav.isVisible(), "en compu la barra se ve");
  assert.ok(!(await abrir.isVisible()), "con la barra a la vista, el botón no hace falta");
  const actual = nav.locator("li[data-clase] > a[aria-current=page]");
  assert.equal(await actual.count(), 1, "una sola clase actual");
  assert.equal(new URL(await actual.evaluate((a) => a.href)).pathname, new URL(page.url()).pathname, "la actual es esta clase");
  const pantallas = await page.locator(".gufa-pantalla").evaluateAll((ps) => ps.map((p) => p.id));
  const pasos = await nav.locator(".gufa-contenidos-pasos a").evaluateAll((as) => as.map((a) => a.hash.slice(1)));
  assert.deepEqual(pasos, pantallas, "los pasos de la barra son las pantallas de la clase, en orden");

  // Un paso desde la barra: completar el primero y volver a él con su enlace.
  await page.locator(".gufa-paso.actual").first().waitFor();
  const primero = await page.locator(".gufa-paso.actual").getAttribute("id");
  assert.ok(await completarActual(page), "no se pudo completar el primer paso");
  await page.waitForFunction((id) => document.getElementById(id).classList.contains("completo"), primero);
  await page.waitForFunction((id) => document.querySelector(`#contenidos a[href="#${id}"]`).parentElement.classList.contains("completo"), primero);
  await nav.locator(`a[href="#${primero}"]`).click();
  await page.waitForFunction((id) => location.hash === `#${id}` && !document.getElementById(id).hidden, primero);
  await page.waitForFunction((id) => document.querySelector(`#contenidos a[href="#${id}"]`).getAttribute("aria-current") === "step", primero);
  // Un paso bloqueado no se distingue solo por el color: lleva un candado y lo dice para el lector de pantalla.
  const bloqueado = nav.locator(".gufa-contenidos-pasos li.bloqueado").first();
  if (await bloqueado.count()) {
    assert.match((await bloqueado.locator(".sr-only").textContent()) ?? "", /bloquead|locked/, "el paso bloqueado no se anuncia");
    const candado = await bloqueado.locator(".n").evaluate((n) => getComputedStyle(n, "::before").maskImage || getComputedStyle(n, "::before").webkitMaskImage);
    assert.match(candado, /^url\(/, "el paso bloqueado no tiene su candado");
  }

  // Esconder y que lo recuerde.
  await cerrar.click();
  assert.ok(!(await nav.isVisible()) && (await abrir.isVisible()), "escondida, queda el botón para volver a abrirla");
  assert.equal(await abrir.evaluate((b) => document.activeElement === b), true, "el foco va al botón");
  await page.reload({ waitUntil: "load" });
  await page.locator(".con-contenidos[data-listo]").waitFor();
  assert.ok(!(await nav.isVisible()), "al recargar sigue escondida");
  await abrir.click();
  assert.ok(await nav.isVisible(), "el botón la vuelve a mostrar");
  assert.equal(await page.evaluate(() => localStorage.getItem("gufa:contenidos")), null);
  assert.ok(
    await page.evaluate(() => document.activeElement?.matches('#contenidos a[aria-current="step"], #contenidos a[aria-current="page"]')),
    "al reabrirla, el foco va al paso o la clase actual",
  );

  // En celu: un panel.
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(!(await nav.isVisible()) && (await abrir.isVisible()), "en celu la barra no está fija: hay un botón");
  await abrir.click();
  assert.ok(await nav.isVisible(), "el botón abre el panel");
  assert.equal(await abrir.getAttribute("aria-expanded"), "true");
  assert.ok(await page.evaluate(() => document.getElementById("contenidos").contains(document.activeElement)), "el foco entra al panel");
  assert.ok(await page.locator("main").evaluate((m) => m.inert), "lo de atrás no se usa con el panel abierto");
  await page.keyboard.press("Escape");
  assert.ok(!(await nav.isVisible()), "Escape lo cierra");
  assert.equal(await abrir.evaluate((b) => document.activeElement === b), true, "y el foco vuelve al botón");
  // Tocar el fondo justo encima de un enlace de atrás (el idioma del encabezado): solo cierra el panel.
  await abrir.click();
  const antes = page.url();
  const idioma = await page.locator(".encabezado .idioma").boundingBox();
  const panel = await nav.boundingBox();
  const x = Math.max(idioma.x + idioma.width / 2, panel.x + panel.width + 5);
  await page.mouse.click(x, idioma.y + idioma.height / 2);
  assert.ok(!(await nav.isVisible()), "tocar el fondo lo cierra");
  await page.waitForTimeout(300);
  assert.equal(page.url(), antes, "tocar el fondo activó lo de atrás");
  assert.equal(await abrir.evaluate((b) => document.activeElement === b), true, "tocar el fondo deja el foco en el botón");
  await abrir.click();
  await nav.locator(".gufa-contenidos-pasos a").first().click();
  assert.ok(!(await nav.isVisible()), "elegir un paso lo cierra");
  assert.ok(!(await page.locator("main").evaluate((m) => m.inert)));

  // La clase hecha, con todos sus pasos completos en este navegador.
  const { ambito, clase, n } = await page.locator("#clase").evaluate((el) => ({ ambito: el.dataset.carrera, clase: el.dataset.clase, n: el.querySelectorAll(".gufa-paso").length }));
  await page.evaluate(([k, n]) => localStorage.setItem(k, JSON.stringify({ completos: Array.from({ length: n }, (_, i) => `p${i}`), fechas: {}, entregas: {}, autoev: {} })), [`gufa:${ambito}:${clase}`, n]);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.reload({ waitUntil: "load" });
  await page.waitForFunction((c) => document.querySelector(`#contenidos li[data-clase="${c}"]`).classList.contains("hecha"), clase);
  await page.emulateMedia({ media: "print" });
  assert.ok(!(await nav.isVisible()), "al imprimir no sale");
  await page.emulateMedia({ media: "screen" });
  assert.deepEqual(alApi, [], `sin llave, pedidos a la API: ${alApi.join(", ")}`);
  return `barra de contenidos: ${pasos.length} pasos`;
}

/**
 * Sin salto: la cabecera de la página (el título de la clase o el desafío) queda en el mismo lugar con JS que sin JS, en
 * celu, en una compu angosta (barra en panel) y en una ancha (barra a la izquierda), y ni la barra ni su botón aparecen
 * entre lo que se corre al cargar (layout-shift). Anota el CLS de la página con JS.
 */
async function probarSinSalto(ruta) {
  try {
    const medidas = [];
    for (const [ancho, alto] of [[390, 844], [1100, 800], [1440, 900]]) {
      const posiciones = [];
      for (const js of [false, true]) {
        const contexto = await navegador.newContext({ viewport: { width: ancho, height: alto }, javaScriptEnabled: js });
        try {
          const page = await contexto.newPage();
          await contexto.route("**/*", (r) => (new URL(r.request().url()).pathname.startsWith("/api/") ? r.fulfill({ status: 401, contentType: "application/json", body: "{}" }) : r.continue()));
          if (js) await page.addInitScript(() => {
            window.__cls = 0;
            window.__barra = [];
            new PerformanceObserver((l) =>
              l.getEntries().forEach((e) => {
                if (e.hadRecentInput) return;
                window.__cls += e.value;
                // Lo que se corre de la barra o de la navegación (el botón «Contenidos»).
                for (const s of e.sources) {
                  const el = s.node?.nodeType === 1 ? s.node : s.node?.parentElement;
                  if (el?.closest("#contenidos, .gufa-navegacion")) window.__barra.push(`${el.tagName}.${el.className}`);
                }
              }),
            ).observe({ type: "layout-shift", buffered: true });
          });
          await page.goto(base + ruta, { waitUntil: "networkidle" });
          await page.waitForTimeout(300);
          const y = await page.locator("main h1").first().evaluate((h) => h.getBoundingClientRect().top + scrollY);
          posiciones.push(y);
          if (js) {
            medidas.push(`${ancho}px CLS ${(await page.evaluate(() => window.__cls)).toFixed(3)}`);
            assert.deepEqual(await page.evaluate(() => window.__barra), [], `a ${ancho}px la barra o su botón se corren al cargar`);
          }
        } finally {
          await contexto.close();
        }
      }
      assert.equal(posiciones[1], posiciones[0], `a ${ancho}px el título se corre ${posiciones[1] - posiciones[0]}px al cargar el JS`);
    }
    console.log(`ok ${ruta} sin salto (${medidas.join(", ")})`);
  } catch (e) {
    fallas.push(`${ruta} sin salto`);
    console.error(`FALLA ${ruta} sin salto: ${e.message}`);
  }
}

/** En un desafío: la barra con el desafío actual, y sin llave no le pide nada a la API. */
async function probarContenidosDesafio(page) {
  const alApi = [];
  page.on("request", (r) => new URL(r.url()).pathname.startsWith("/api/") && alApi.push(new URL(r.url()).pathname));
  await page.reload({ waitUntil: "networkidle" });
  assert.deepEqual(alApi, [], `sin llave, pedidos a la API: ${alApi.join(", ")}`);
  const actual = page.locator("nav#contenidos a[aria-current=page]");
  assert.equal(new URL(await actual.evaluate((a) => a.href)).pathname, new URL(page.url()).pathname, "el desafío es el actual");
  return "barra de contenidos en un desafío";
}

// --- Evaluación de las materias

/**
 * Una API de avances falsa, en memoria (como api/src/app.ts: un blob por id, con su token y su versión), para uno o
 * varios navegadores a la vez. Lo demás de /api no existe.
 */
function apiFalsa() {
  // caida: la API de avances no responde (503, u otro estado o «red» si se dice), para probar qué pasa sin poder sincronizar.
  const api = { bultos: new Map(), pedidos: [], afuera: [], caida: false };
  api.atender = async (r) => {
    const url = new URL(r.request().url());
    if (url.origin !== base) {
      api.afuera.push(url.href);
      return r.fulfill({ status: 204, body: "" });
    }
    if (!url.pathname.startsWith("/api/")) return r.continue();
    const metodo = r.request().method();
    api.pedidos.push(`${metodo} ${url.pathname}`);
    const json = (status, cuerpo, headers = {}) => r.fulfill({ status, contentType: "application/json", headers, body: JSON.stringify(cuerpo) });
    if (url.pathname === "/api/avance") return json(200, { maxBytes: 1_048_576, turnstile: null });
    if (url.pathname === "/api/foro" || url.pathname.startsWith("/api/foro/")) return api.atenderForo(r, url, metodo, json);
    const m = /^\/api\/avance\/([A-Za-z0-9_-]{22})$/.exec(url.pathname);
    if (!m) return json(404, { error: "no existe" });
    if (api.caida === "red") return r.abort();
    if (api.caida) return json(api.caida === true ? 503 : api.caida, { error: "caída" });
    const token = (r.request().headers().authorization ?? "").replace(/^Bearer /, "");
    const fila = api.bultos.get(m[1]);
    if (metodo === "POST") {
      if (fila) return json(409, { error: "ya existe", codigo: "existe" });
      api.bultos.set(m[1], { token, datos: r.request().postDataBuffer(), version: 1 });
      return json(201, { ok: true, version: 1 });
    }
    if (!fila) return json(404, { error: "no hay", codigo: "no-existe" });
    if (fila.token !== token) return json(403, { error: "llave equivocada" });
    if (metodo === "GET") return r.fulfill({ status: 200, contentType: "application/octet-stream", headers: { "x-version": String(fila.version) }, body: fila.datos });
    if (metodo === "PUT") {
      if (Number(r.request().headers()["x-version"]) !== fila.version) return json(409, { error: "cambió", codigo: "version", version: fila.version });
      fila.datos = r.request().postDataBuffer();
      fila.version++;
      return json(200, { ok: true, version: fila.version });
    }
    if (metodo === "DELETE") {
      api.bultos.delete(m[1]);
      return json(200, { ok: true });
    }
    return json(405, { error: "método" });
  };
  // El foro (api/src/foro.ts), en memoria y de a api.paginaForo mensajes: escribir pide la llave (sin comprobar el blob);
  // el nombre es el alias o uno fijo; lo plegado va entero y lo borrado, sin texto ni nombre; el reporte que diga
  // api.pliegaForo pliega.
  api.foro = [];
  api.paginaForo = 50;
  // Con la llave, cada mensaje trae tuyo si lo escribió esa llave (m.llave, el id del blob). Un mensaje con llave
  // "vista" es de la primera llave que leyó: como uno escrito en otro navegador con la misma llave.
  // api.foroCaido hace fallar la lectura; api.frenoPublicar (una promesa) demora la respuesta de publicar hasta resolverse,
  // y api.frenoLeer, la de la próxima lectura (una sola). api.publicarCae hace fallar la publicación frenada y
  // api.leerCae, la lectura frenada, al soltarlas.
  api.atenderForo = async (r, url, metodo, json) => {
    if (api.foroCaido && metodo === "GET") return json(503, { error: "caída" });
    if (api.frenoLeer && metodo === "GET") {
      const freno = api.frenoLeer;
      api.frenoLeer = null;
      api.alRecibirLeer?.();
      await freno;
      if (api.leerCae) return json(503, { error: "caída" });
    }
    if (api.frenoPublicar && metodo === "POST" && url.pathname === "/api/foro") {
      api.alRecibirPublicar?.();
      await api.frenoPublicar;
      if (api.publicarCae) return json(503, { error: "caída" });
    }
    const conLlave = /^Bearer [A-Za-z0-9_-]{43}$/.test(r.request().headers().authorization ?? "") && /^[A-Za-z0-9_-]{22}$/.test(r.request().headers()["x-avance"] ?? "");
    const quien = conLlave ? r.request().headers()["x-avance"] : null;
    if (quien) api.llaveVista ??= quien;
    const deQuien = (m) => m.estado !== "borrado" && (m.llave === quien || (m.llave === "vista" && quien === api.llaveVista));
    const publico = ({ llave, ...m }) => ({ ...(m.estado === "borrado" ? { ...m, nombre: "", texto: "" } : m), ...(quien ? { tuyo: deQuien({ llave, ...m }) } : {}) });
    if (url.pathname === "/api/foro" && metodo === "GET") {
      const antes = Number(url.searchParams.get("antes")) || Infinity;
      const del = api.foro.filter((m) => m.hilo === url.searchParams.get("hilo") && m.id < antes).sort((a, b) => a.id - b.id);
      return json(200, { hilo: url.searchParams.get("hilo"), mensajes: del.slice(-api.paginaForo).map(publico), mas: del.length > api.paginaForo });
    }
    if (!conLlave) return json(401, { error: "sin llave", codigo: "sin-llave" });
    const cuerpo = r.request().postData() ? JSON.parse(r.request().postData()) : {};
    if (url.pathname === "/api/foro" && metodo === "POST") {
      const m = { id: Math.max(0, ...api.foro.map((x) => x.id)) + 1, hilo: cuerpo.hilo, nombre: cuerpo.alias || "puma-cobalto-42", texto: cuerpo.texto, creado: new Date().toISOString(), estado: "visible", llave: quien };
      api.foro.push(m);
      return json(201, { mensaje: publico(m) });
    }
    const m = api.foro.find((x) => x.id === Number(url.pathname.split("/")[3]));
    if (!m) return json(404, { error: "no existe" });
    if (metodo === "POST" && url.pathname.endsWith("/reportes")) {
      if (api.pliegaForo === m.id) m.estado = "plegado";
      return json(200, { ok: true, plegado: m.estado === "plegado" });
    }
    if (metodo === "DELETE") {
      m.estado = "borrado";
      return json(200, { ok: true });
    }
    return json(405, { error: "método" });
  };
  return api;
}

/**
 * La portada, en cada idioma, con y sin JS, a 320, 390 y 1440 px: todo lo que se toca en
 * la página mide 44 × 44 px o más, sin redondear (CONTRIBUTING.md,
 * docs/diseno.md), también los enlaces a más detalle de «Cómo se aprende» y «Cómo contribuir», que van solos en su
 * renglón. El ancho del nombre de una tarjeta depende del texto del repo: en la misma página se le pone a cada nombre un
 * título corto de mentira («Git») y uno largo, sin tocar el catálogo, y tienen que seguir midiendo 44 × 44 sin que la
 * página se corra de costado. Al final abre cada enlace a Cómo funciona y mira que su destino exista y se vea.
 */
async function probarPortadaTactil() {
  const LARGO = "Un título de tarjeta bastante largo para que ocupe dos o tres renglones en un celu";
  for (const js of [true, false])
    for (const ruta of ["/", "/en/"])
      for (const [pantalla, viewport] of [["celu", { width: 320, height: 568 }], ["celu", { width: 390, height: 844 }], ["compu", { width: 1440, height: 900 }]]) {
        const celu = pantalla === "celu";
        const contexto = await navegador.newContext({ viewport, isMobile: celu, hasTouch: celu, javaScriptEnabled: js });
        const cuando = `${ruta} a ${viewport.width} px ${js ? "con" : "sin"} JS`;
        try {
          await contexto.route("**/*", (r) => (new URL(r.request().url()).origin !== base ? r.fulfill({ status: 204, body: "" }) : new URL(r.request().url()).pathname.startsWith("/api/") ? r.fulfill({ status: 401, contentType: "application/json", body: "{}" }) : r.continue()));
          const page = await contexto.newPage();
          await page.goto(base + ruta, { waitUntil: "load" });
          const medir = (selector) =>
            page.$$eval(selector, (els) =>
              els.filter((e) => e.checkVisibility()).map((e) => {
                const r = e.getBoundingClientRect();
                return { texto: e.textContent.trim().slice(0, 40), ancho: r.width, alto: r.height, href: e.getAttribute("href") };
              }),
            );
          const chicos = (medidas) => medidas.filter((m) => m.ancho < 44 || m.alto < 44);
          const medidas = await medir("a, button, select");
          await page.evaluate(() => document.fonts.ready);
          const salto = page.locator('a[href="#oferta"]');
          assert.ok(await salto.isVisible(), `${cuando}: falta el acceso al catálogo`);
          const acceso = await salto.boundingBox();
          assert.ok(acceso && acceso.x >= 0 && acceso.x + acceso.width <= viewport.width &&
            acceso.y >= 0 && acceso.y + acceso.height <= viewport.height, `${cuando}: el acceso al catálogo no entra completo al abrir`);
          if (celu) await salto.tap();
          else await salto.click();
          await page.waitForURL("**/#oferta");
          const primerTema = await page.locator("[data-carrera]").first().boundingBox();
          assert.ok(primerTema && primerTema.y >= 0 && primerTema.y < viewport.height, `${cuando}: no se ve ningún tema al saltar a la oferta`);
          const primeraClase = page.locator("#carreras [data-inicio]").first();
          if (await primeraClase.count()) {
            const caja = await primeraClase.boundingBox();
            assert.ok(caja && caja.y >= 0 && caja.y + caja.height <= viewport.height, `${cuando}: no entra la primera acción completa tras el salto`);
          }
          assert.ok(medidas.length > 0, `${cuando}: no encontré nada para tocar`);
          assert.deepEqual(chicos(medidas), [], `${cuando}: lo que se toca mide menos de 44 px`);
          const destinos = ruta === "/" ? ["/acerca/#tus-datos", "/acerca/#cómo-se-estudia", "/acerca/#el-contenido"] : ["/en/acerca/#your-data", "/en/acerca/#how-you-study", "/en/acerca/#the-content"];
          for (const destino of destinos) assert.ok(medidas.some((m) => m.href && decodeURI(m.href) === destino), `${cuando}: falta el enlace a ${destino}`);
          // Títulos de mentira en los nombres de las tarjetas (caminos y cápsulas), solo en esta página.
          const titulos = await page.$$eval(".gufa-carreras .tarjeta-titulo a", (els) => els.length);
          assert.ok(titulos > 0, `${cuando}: no encontré nombres de tarjetas`);
          for (const titulo of ["Git", LARGO]) {
            await page.$$eval(".gufa-carreras .tarjeta-titulo a", (els, t) => els.forEach((e) => (e.textContent = t)), titulo);
            const nombres = await medir(".gufa-carreras .tarjeta-titulo a");
            assert.equal(nombres.length, titulos);
            assert.deepEqual(chicos(nombres), [], `${cuando}: con el título «${titulo.slice(0, 20)}», el nombre de una tarjeta mide menos de 44 px`);
            const corrida = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
            assert.ok(corrida <= 0, `${cuando}: con el título «${titulo.slice(0, 20)}», la página se corre ${corrida} px de costado`);
          }
          if (js && celu)
            for (const destino of destinos) {
              await page.goto(base + encodeURI(destino), { waitUntil: "load" });
              const visible = await page.evaluate(() => document.querySelector(":target")?.checkVisibility() ?? false);
              assert.ok(visible, `${cuando}: ${destino} no lleva a nada visible`);
            }
          console.log(`ok ${cuando} (${medidas.length} enlaces y botones de 44 × 44 px o más, también con nombres de tarjeta cortos y largos${js && celu ? "; los destinos de Cómo funciona se ven" : ""})`);
        } catch (e) {
          fallas.push(cuando);
          console.error(`FALLA ${cuando}: ${e.message}`);
        } finally {
          await contexto.close();
        }
      }
}

/** Abre una página en un contexto nuevo, sin llave, y falla si hay errores en la consola. */
async function probarPagina(ruta, probar) {
  const contexto = await navegador.newContext({ permissions: ["clipboard-read", "clipboard-write"] });
  const page = await contexto.newPage();
  page.setDefaultTimeout(10_000);
  const errores = [];
  page.on("pageerror", (e) => errores.push(`pageerror: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && errores.push(`console: ${m.text()}`));
  const api = apiFalsa();
  await contexto.route("**/*", api.atender);
  try {
    await page.goto(base + ruta, { waitUntil: "load" });
    const detalle = await probar(page, api);
    // Una prueba puede avisar qué errores provoca a propósito (api.erroresEsperados, una expresión regular).
    assert.deepEqual(errores.filter((e) => !api.erroresEsperados?.test(e)), [], "errores en la consola");
    console.log(`ok ${ruta} (${detalle})`);
  } catch (e) {
    fallas.push(ruta);
    console.error(`FALLA ${ruta}: ${e.message}`);
    for (const x of errores) console.error(`  ${x}`);
  } finally {
    await contexto.close();
  }
}

/**
 * El foro al final de un tramo o de una clase (docs/foro.md): cerrado, no pide nada a la API hasta abrirlo; sin llave se
 * lee y dice cómo escribir; lo plegado por reportes queda cerrado con «Ver igual»; con llave publica con el alias, ofrece
 * «Borrar» (con confirmación, en el lugar) en lo propio y «Reportar» (con un motivo, en el lugar) en lo ajeno, como
 * botones secundarios. Cuáles son los propios lo dice la API al leer con la llave: lo escrito con la misma llave en otro
 * navegador es «(vos)», lo de otra llave no. Cada pestaña usa la llave de ahora: si cambia en otra pestaña, el foro se
 * vuelve a cargar; si cambia sin aviso, al publicar no se manda nada. El foco no se pierde: va al mensaje publicado,
 * al aviso del reporte (al lado del mensaje), al primer mensaje anterior que llegó y al mensaje abierto con «Ver igual».
 * El borde del campo tiene 3:1 o más. Con #foro se abre solo. A 320 px no corre nada de costado.
 */
async function probarForo(page, api) {
  const en = new URL(page.url()).pathname.startsWith("/en/");
  const foro = page.locator("[data-foro]");
  const mensaje = (id) => foro.locator(`.gufa-foro-mensaje[data-id="${id}"]`);
  const enfocado = () => page.evaluate(() => {
    const e = document.activeElement;
    return e?.closest(".gufa-foro-mensaje") ? `${e.closest(".gufa-foro-mensaje").dataset.id}${e.classList.contains("gufa-foro-aviso") ? ":aviso" : ""}` : e?.tagName;
  });
  await foro.scrollIntoViewIfNeeded();
  assert.equal(await foro.getAttribute("open"), null, "cerrado");
  assert.ok(!api.pedidos.some((x) => x.includes("/api/foro")), "cerrado no pide nada a la API");
  const hilo = await foro.getAttribute("data-hilo");
  assert.match(hilo, en ? /^en\// : /^es\//, "cada idioma tiene su conversación");
  const de = (id, nombre, texto, estado = "visible") => ({ id, hilo, nombre, texto, creado: `2026-12-${String(id % 28 || 1).padStart(2, "0")}T10:00:00.000Z`, estado });
  api.foro.push(de(90, "Dani", "Viejo uno"), de(91, "Dani", "Viejo dos"), de(92, "Eli", "Viejo tres"), de(95, "Caro", "Esto lo reportaron", "plegado"));
  api.foro.push({ ...de(98, "Ana", "Esto lo escribí en la compu"), llave: "vista" });
  api.foro.push(de(100, "Beto", "¿Alguien hizo el ejercicio 2?\nNo me sale."));
  api.paginaForo = 3;
  await foro.locator("summary").click();
  await mensaje(100).waitFor();
  assert.equal(await mensaje(100).locator(".gufa-foro-nombre").textContent(), "Beto");
  assert.match(await mensaje(100).locator(".gufa-foro-texto").innerText(), /ejercicio 2\?\nNo me sale/, "los saltos de línea se ven");
  assert.equal(await foro.locator("textarea").count(), 0, "sin llave no hay formulario");
  assert.match(await foro.locator(".gufa-foro-escribir a").getAttribute("href"), /\/mi-avance\/#guardar$/);
  assert.equal(await foro.locator(".gufa-foro-accion").count(), 1, "sin llave no se reporta: solo «Ver igual» en lo plegado");

  // Lo plegado: cerrado, sin nombre ni texto, con «Ver igual»; al tocarlo se abre y el foco va al mensaje.
  assert.doesNotMatch(await mensaje(95).innerText(), /Esto lo reportaron|Caro/, "lo plegado no se ve de entrada");
  assert.match(await mensaje(95).innerText(), en ? /collapsed/ : /plegado/);
  await mensaje(95).locator(".gufa-foro-accion").click();
  await assertTexto(mensaje(95), /Esto lo reportaron/);
  assert.equal(await enfocado(), "95", "con «Ver igual», el foco va al mensaje");

  // Los anteriores: llegan arriba y el foco va al primero (el botón desaparece si no hay más).
  const anteriores = foro.locator("[data-foro-cuerpo] > button", { hasText: en ? /earlier/ : /anteriores/ });
  await anteriores.click();
  await mensaje(90).waitFor();
  assert.equal(await enfocado(), "90", "con «Ver mensajes anteriores», el foco va al primero que llegó");
  assert.ok(await anteriores.isHidden(), "no hay más");
  api.paginaForo = 50; // de acá en adelante, todos a la vista

  assert.equal(await mensaje(98).locator(".gufa-foro-vos").count(), 0, "sin llave nada es «(vos)»");

  // Con llave y alias, y con #foro en la dirección: se abre solo. Lo que quedó de gufa-foro-mios no cuenta y se borra.
  await page.evaluate(() => {
    localStorage.setItem("gufa-llave", JSON.stringify({ clave: "AAECAwQFBgcICQoLDA0ODw", nombre: "x", version: 1, firma: null, cuando: Date.now() }));
    localStorage.setItem("gufa:alias", JSON.stringify({ alias: "Ana", fecha: new Date().toISOString() }));
    localStorage.setItem("gufa-foro-mios", JSON.stringify({ autor: "0".repeat(64), ids: [100] }));
  });
  const conHash = page.url().replace(/#.*$/, "") + "#foro";
  await page.goto("about:blank"); // si no, cambiar solo el # no vuelve a cargar la página
  await page.goto(conHash, { waitUntil: "load" });
  await foro.locator("textarea").waitFor();
  assert.notEqual(await foro.getAttribute("open"), null, "con #foro se abre solo");
  assert.equal(await mensaje(100).locator(".gufa-foro-vos").count(), 0, "lo de otra llave no es «(vos)»");
  assert.match(await mensaje(100).locator(".gufa-foro-accion").textContent(), en ? /Report/ : /Reportar/, "ni se puede borrar");
  assert.equal(await mensaje(98).locator(".gufa-foro-vos").count(), 1, "lo escrito con esta llave en otro navegador es «(vos)»");
  assert.match(await mensaje(98).locator(".gufa-foro-accion").textContent(), en ? /Delete/ : /Borrar/, "y se puede borrar");
  assert.equal(await page.evaluate(() => localStorage.getItem("gufa-foro-mios")), null, "gufa-foro-mios ya no se usa");
  assert.match(await foro.locator(".gufa-foro-escribir").innerText(), /Ana/, "dice con qué nombre se publica");

  // Reportar y Borrar son secundarios, no el primario azul de .gufa-clase button; el campo tiene borde de 3:1 o más.
  const estilo = await page.evaluate(() => {
    const rgb = (c) => c.match(/[\d.]+/g).slice(0, 3).map(Number);
    const lum = (c) => { const [r, g, b] = rgb(c).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const b = getComputedStyle(document.querySelector(".gufa-foro-accion"));
    const area = getComputedStyle(document.querySelector(".gufa-foro-campo"));
    return { fondo: b.backgroundColor, peso: Number(b.fontWeight), borde: contraste(area.borderTopColor, getComputedStyle(document.body).backgroundColor) };
  });
  assert.equal(estilo.fondo, "rgba(0, 0, 0, 0)", "«Reportar» sin fondo azul");
  assert.ok(estilo.peso < 700, "«Reportar» no es el primario");
  assert.ok(estilo.borde >= 3, `el borde del campo tiene ${estilo.borde.toFixed(2)}:1`);

  // Publicar: el foco va al mensaje nuevo, que queda como propio de esta llave.
  await foro.locator("textarea").fill("Yo lo hice: contá de a uno.");
  await foro.locator("button[type=submit]").click();
  await foro.locator(".gufa-foro-vos").nth(1).waitFor();
  const mio = mensaje(api.foro.at(-1).id);
  assert.equal(await mio.locator(".gufa-foro-vos").count(), 1, "lo recién publicado es «(vos)» (lo dice la API)");
  assert.equal(await mio.locator(".gufa-foro-nombre").textContent(), "Ana");
  assert.equal(await foro.locator("textarea").inputValue(), "", "el campo queda vacío");
  assert.equal(api.foro.at(-1).texto, "Yo lo hice: contá de a uno.");
  assert.equal(await enfocado(), String(api.foro.at(-1).id), "al publicar, el foco va al mensaje nuevo");

  // Reportar lo ajeno, en el lugar: la confirmación queda al lado del mensaje y se lleva el foco.
  const reportar = async (id) => {
    await mensaje(id).locator(".gufa-foro-accion").click();
    await mensaje(id).locator("input[type=radio][value=spam]").check();
    await mensaje(id).locator("button[type=submit]").click();
    await mensaje(id).locator(".gufa-foro-aviso").waitFor();
  };
  await reportar(100);
  assert.equal(await mensaje(100).locator(".gufa-foro-reporte").count(), 0);
  assert.match(await mensaje(100).locator(".gufa-foro-aviso").textContent(), en ? /Report sent/ : /Reporte enviado/);
  assert.doesNotMatch(await mensaje(100).locator(".gufa-foro-aviso").textContent(), /revis|review/i, "no promete una revisión que no hay");
  assert.equal(await enfocado(), "100:aviso", "al reportar, el foco va al aviso");
  // Con el reporte que pliega: queda plegado, con su aviso.
  api.pliegaForo = 95;
  await mensaje(95).locator(".gufa-foro-accion").click(); // «Ver igual»
  await reportar(95);
  assert.match(await mensaje(95).locator(".gufa-foro-aviso").textContent(), en ? /collapsed/ : /plegado/);
  assert.equal(await mensaje(95).locator(".gufa-foro-accion").textContent(), en ? "Show anyway" : "Ver igual");
  assert.equal(await enfocado(), "95:aviso");

  // Borrar lo propio: el primer toque pide confirmar.
  await mio.locator(".gufa-foro-accion").click();
  assert.match(await mio.locator(".gufa-foro-accion").textContent(), en ? /Yes/ : /Sí/);
  const idMio = api.foro.at(-1).id;
  await mio.locator(".gufa-foro-accion").click();
  await foro.locator(`.gufa-foro-mensaje.gufa-foro-quieto[data-id="${idMio}"]`).waitFor();
  assert.equal(api.foro.at(-1).estado, "borrado");
  assert.equal(await enfocado(), `${idMio}:aviso`, "al borrar, el foco va al aviso");

  // El borrador es de la llave: queda en sessionStorage con un pedazo del autor (no la llave) y el hilo, sigue al recargar
  // la página y se puede descartar.
  const borradores = () => page.evaluate(() => Object.fromEntries(Object.keys(sessionStorage).filter((k) => k.startsWith("gufa-foro-borrador/")).map((k) => [k, JSON.parse(sessionStorage.getItem(k))])));
  const recargar = async () => {
    await page.goto("about:blank");
    await page.goto(conHash, { waitUntil: "load" });
    await foro.locator("[data-foro-cuerpo] .gufa-foro-escribir").waitFor();
  };
  const campo = foro.locator("textarea");
  await campo.fill("Borrador de A");
  let guardados = await borradores();
  assert.equal(Object.keys(guardados).length, 1);
  const [claveA] = Object.keys(guardados);
  assert.match(claveA, new RegExp(`^gufa-foro-borrador/[0-9a-f]{16}/${hilo}$`), "por llave (un pedazo del autor) y por hilo");
  assert.ok(!claveA.includes("AAECAwQFBgcICQoLDA0ODw"), "la llave no va en claro");
  const dia = 24 * 3_600_000;
  const ahora = await page.evaluate(() => Date.now());
  assert.ok(guardados[claveA].hasta > ahora + dia - 60_000 && guardados[claveA].hasta <= ahora + dia, "vence a las 24 horas, ni antes ni después");
  await page.evaluate(() => new Promise((ok) => setTimeout(ok, 20)));
  await campo.press("End");
  await campo.pressSequentially("!");
  await campo.press("Backspace");
  const renovado = (await borradores())[claveA];
  assert.equal(renovado.texto, "Borrador de A");
  assert.ok(renovado.hasta > guardados[claveA].hasta, "cada edición renueva las 24 horas");
  await recargar();
  assert.equal(await campo.inputValue(), "Borrador de A", "con la misma llave, sigue al recargar");
  const descartar = foro.locator(".gufa-foro-botones .gufa-foro-accion");
  await descartar.click();
  assert.equal(await campo.inputValue(), "", "descartar vacía el campo");
  assert.deepEqual(await borradores(), {}, "y borra el borrador");
  assert.ok(await descartar.isHidden(), "sin texto no hay qué descartar");
  await assertTexto(foro.locator(".gufa-foro-estado"), en ? /discarded/ : /descartado/);

  // Vencido: a las 24 horas ya no vuelve, y se borra.
  await campo.fill("Borrador viejo");
  await page.evaluate((k) => sessionStorage.setItem(k, JSON.stringify({ ...JSON.parse(sessionStorage.getItem(k)), hasta: Date.now() - 1 })), claveA);
  await recargar();
  assert.equal(await campo.inputValue(), "", "un borrador vencido no vuelve");
  assert.deepEqual(await borradores(), {}, "y se borra");

  // A sale en esta misma pestaña (la llave cambia sin aviso, como si se perdiera el evento): al publicar se vuelve a
  // mirar, no se manda nada y el foro se vuelve a cargar con la llave nueva (B), sin el borrador de A y sin «(vos)» en
  // lo de A.
  const posts = () => api.pedidos.filter((x) => x === "POST /api/foro").length;
  const antesDePublicar = posts();
  await campo.fill("Borrador de A");
  await page.evaluate(() => localStorage.setItem("gufa-llave", JSON.stringify({ clave: "AQEBAQEBAQEBAQEBAQEBAQ", nombre: "y", version: 1, firma: null, cuando: Date.now() })));
  await foro.locator("button[type=submit]").click();
  await assertTexto(foro.locator(".gufa-foro-estado"), en ? /nothing was sent.*previous key was deleted/ : /no se mandó nada.*llave anterior se borró/);
  assert.equal(posts(), antesDePublicar, "con la llave cambiada no se publicó");
  assert.equal(await campo.inputValue(), "", "el borrador de A no aparece en el campo de B");
  assert.deepEqual(await borradores(), {}, "ni queda en la pestaña");
  assert.equal(await page.evaluate(() => document.activeElement?.classList.contains("gufa-foro-estado")), true, "el foco, al aviso");
  await mensaje(98).waitFor();
  assert.equal(await mensaje(98).locator(".gufa-foro-vos").count(), 0, "con la otra llave, lo de la anterior no es «(vos)»");
  assert.match(await mensaje(98).locator(".gufa-foro-accion").textContent(), en ? /Report/ : /Reportar/);

  // Carrera: una vuelta del foro con la llave A queda frenada en autorDe (el digest de «foro:<id>») y mientras tanto la
  // llave vuelve a B y el foro se arma con B. Cuando la de A termina (se espera a que esa vuelta acabe, por
  // data-foro-hechas), no borra el borrador de B ni toca la página.
  await campo.fill("Borrador de B");
  const [claveB] = Object.keys(await borradores());
  await page.evaluate(() => {
    const original = crypto.subtle.digest.bind(crypto.subtle);
    window.__soltar = null;
    window.__frenar = true;
    crypto.subtle.digest = async (alg, datos) => {
      const esDelForo = new TextDecoder().decode(datos).startsWith("foro:");
      if (window.__frenar && esDelForo) {
        window.__frenar = false;
        await new Promise((ok) => (window.__soltar = ok));
      }
      return original(alg, datos);
    };
  });
  const ponerLlave = (clave) => page.evaluate((c) => {
    localStorage.setItem("gufa-llave", JSON.stringify({ clave: c, nombre: "x", version: 1, firma: null, cuando: Date.now() }));
    dispatchEvent(new CustomEvent("gufa:llave"));
  }, clave);
  const hechas = () => foro.evaluate((f) => Number(f.dataset.foroHechas ?? 0));
  await campo.evaluate((c) => (c.dataset.viejo = "si")); // para reconocer el campo que arma la vuelta de B
  await ponerLlave("AAECAwQFBgcICQoLDA0ODw"); // A: esta vuelta queda frenada en autorDe
  await page.waitForFunction(() => typeof window.__soltar === "function");
  const antesDeB = await hechas();
  await ponerLlave("AQEBAQEBAQEBAQEBAQEBAQ"); // B otra vez: esta vuelta termina
  await page.waitForFunction((n) => {
    const c = document.querySelector("[data-foro] textarea");
    return Number(document.querySelector("[data-foro]").dataset.foroHechas ?? 0) === n + 1 && c && !c.dataset.viejo && c.value === "Borrador de B";
  }, antesDeB);
  await page.evaluate(() => window.__soltar());
  await page.waitForFunction((n) => Number(document.querySelector("[data-foro]").dataset.foroHechas ?? 0) === n + 2, antesDeB); // terminó la de A
  assert.deepEqual(Object.keys(await borradores()), [claveB], "la vuelta vieja (A) no borró el borrador de B");
  assert.equal(await campo.inputValue(), "Borrador de B", "ni tocó la página");
  assert.equal(await foro.locator("textarea").count(), 1);

  // Publicar lento: con la publicación ya recibida por la API, se descarta y se escribe. Al terminar, lo escrito queda en
  // el campo y como borrador, sea otro texto o exactamente el mismo (cuenta la edición, no el texto).
  const publicarLento = async (reescribir) => {
    let soltarPublicar;
    api.frenoPublicar = new Promise((ok) => (soltarPublicar = ok));
    const recibida = new Promise((ok) => (api.alRecibirPublicar = ok));
    const antes = api.foro.length;
    const enviado = await campo.inputValue();
    await foro.locator("button[type=submit]").click();
    await recibida;
    await descartar.click();
    await campo.fill(reescribir);
    soltarPublicar();
    api.frenoPublicar = null;
    api.alRecibirPublicar = null;
    await assertTexto(foro.locator(".gufa-foro-estado"), en ? /Posted/ : /Publicado/);
    assert.equal(api.foro.length, antes + 1);
    assert.equal(api.foro.at(-1).texto, enviado, "se publicó lo que estaba al tocar Publicar");
    assert.equal(await campo.inputValue(), reescribir, "lo reescrito no se borra");
    assert.deepEqual(Object.values(await borradores()).map((b) => b.texto), [reescribir], "y sigue como borrador");
  };
  await publicarLento("Lo que escribí mientras se publicaba");
  await campo.fill("Mismo texto");
  await publicarLento("Mismo texto");
  await descartar.click();

  // Si al volver a cargar (por la llave) falla la lectura, el aviso de por qué se volvió a cargar queda junto al error.
  await campo.fill("Borrador que se va con B");
  api.foroCaido = true;
  api.erroresEsperados = /status of 503/; // la lectura que falla a propósito
  await ponerLlave("AwMDAwMDAwMDAwMDAwMDAw");
  await assertTexto(foro.locator(".gufa-foro-estado"), en ? /key changed and the discussion couldn't be reloaded.*previous key was deleted.*(failed|connection)/ : /llave de este navegador cambió y la conversación no se pudo volver a cargar.*llave anterior se borró.*(falló|conexión)/);
  assert.doesNotMatch(await foro.locator(".gufa-foro-estado").innerText(), en ? /discussion reloaded/ : /se volvió a cargar/, "si la lectura falló, no dice que se volvió a cargar");
  api.foroCaido = false;
  await foro.locator("[data-foro-cuerpo] > button").click(); // «Probar de nuevo»
  await campo.waitFor();
  await ponerLlave("AQEBAQEBAQEBAQEBAQEBAQ");
  await assertTexto(foro.locator(".gufa-foro-estado"), en ? /changed in another tab/ : /cambió en otra pestaña/);
  await campo.waitFor();

  // Una llave guardada rota (no se puede derivar) no cambia sola: el foro no vuelve a empezar sin fin, no borra
  // borradores y dice qué pasa, sin formulario.
  const otroHilo = `gufa-foro-borrador/${claveB.split("/")[1]}/es/otro/tramo`;
  const sembrado = JSON.stringify({ texto: "En otro tramo", hasta: Date.now() + 3_600_000 });
  await page.evaluate(([k, v]) => sessionStorage.setItem(k, v), [otroHilo, sembrado]);
  const vueltasAntes = await foro.evaluate((f) => Number(f.dataset.foroVuelta ?? 0));
  const hechasAntes = await hechas();
  // Con límite de tiempo del lado de Node: si el foro reempieza sin fin, la pestaña se cuelga y nada de la página responde.
  const aTiempo = (promesa, ms, que) => Promise.race([promesa, new Promise((_, no) => setTimeout(() => no(new Error(`con la llave rota, ${que} no respondió en ${ms} ms (¿vueltas sin fin?)`)), ms))]);
  await aTiempo(ponerLlave("rota"), 5000, "poner la llave");
  await aTiempo(page.waitForFunction((n) => Number(document.querySelector("[data-foro]").dataset.foroHechas ?? 0) >= n + 1, hechasAntes), 5000, "el foro");
  await aTiempo(page.evaluate(() => new Promise((ok) => setTimeout(ok, 300))), 5000, "la página");
  const vueltas = (await aTiempo(foro.evaluate((f) => Number(f.dataset.foroVuelta ?? 0)), 5000, "la página")) - vueltasAntes;
  assert.ok(vueltas <= 1, `con la llave rota, una sola vuelta (hubo ${vueltas})`);
  await campo.waitFor({ state: "detached" });
  assert.match(await foro.locator(".gufa-foro-escribir").innerText(), en ? /can't be read/ : /no se puede leer/);
  assert.equal(await page.evaluate((k) => sessionStorage.getItem(k), otroHilo), sembrado, "con la llave rota no se borran borradores");

  // Si leer un borrador de sessionStorage falla (no es que esté mal), no se borra: vuelve la llave B y el de otro tramo
  // sigue ahí. Uno con JSON que no se entiende sí se borra.
  const malo = `gufa-foro-borrador/${claveB.split("/")[1]}/es/roto/tramo`;
  await page.evaluate(([k, malo]) => {
    sessionStorage.setItem(malo, "{no es json");
    const original = Storage.prototype.getItem;
    let una = true;
    Storage.prototype.getItem = function (clave) {
      if (una && clave === k) {
        una = false;
        throw new Error("no se pudo leer");
      }
      return original.call(this, clave);
    };
  }, [otroHilo, malo]);
  await ponerLlave("AQEBAQEBAQEBAQEBAQEBAQ");
  await campo.waitFor();
  assert.equal(await page.evaluate((k) => sessionStorage.getItem(k), otroHilo), sembrado, "una lectura fallida no borra un borrador que vale");
  assert.equal(await page.evaluate((k) => sessionStorage.getItem(k), malo), null, "el JSON roto sí se borra");
  await page.evaluate((k) => sessionStorage.removeItem(k), otroHilo);

  // Lo guardado como llave que no se puede leer no es «sin llave»: JSON roto, clave que no es texto o vacía, o una lectura
  // de localStorage que falla siempre. No se borra ningún borrador (ni el de este tramo ni el de otro), no hay campo con
  // el texto anterior y no se avisa un borrado que no hubo. Cuando vuelve la llave, vuelve su borrador.
  await page.evaluate(() => {
    const original = Storage.prototype.getItem;
    window.__llaveIlegible = null; // "siempre" o "una"
    Storage.prototype.getItem = function (clave) {
      if (this === localStorage && clave === "gufa-llave" && window.__llaveIlegible) {
        if (window.__llaveIlegible === "una") window.__llaveIlegible = null;
        throw new Error("no se pudo leer la llave");
      }
      return original.call(this, clave);
    };
  });
  await campo.fill("Borrador de B");
  await page.evaluate(([k, v]) => sessionStorage.setItem(k, v), [otroHilo, sembrado]);
  const deB = await borradores();
  assert.equal(Object.keys(deB).length, 2);
  const conLimite = (promesa, que) => Promise.race([promesa, new Promise((_, no) => setTimeout(() => no(new Error(`${que}: no respondió en 5000 ms`)), 5000))]);
  const ilegible = async (que, poner, arg) => {
    const antes = await hechas();
    await conLimite(page.evaluate(poner, arg), que);
    // Lo que se estaba escribiendo se va enseguida, antes de que termine la vuelta.
    assert.equal(await conLimite(foro.locator("textarea").count(), que), 0, `${que}: sin campo`);
    await conLimite(page.waitForFunction((n) => Number(document.querySelector("[data-foro]").dataset.foroHechas ?? 0) >= n + 1, antes), `${que} (¿vueltas sin fin?)`);
    await conLimite(page.evaluate(() => new Promise((ok) => setTimeout(ok, 300))), que);
    assert.equal(await foro.locator("textarea").count(), 0, `${que}: sin campo`);
    const cuerpoAhora = await foro.locator("[data-foro-cuerpo]").innerText();
    assert.match(cuerpoAhora, en ? /can't be read/ : /no se puede leer/, `${que}: dice que no se puede leer (${cuerpoAhora.slice(-300)})`);
    assert.deepEqual(await borradores(), deB, `${que}: no se borra ningún borrador`);
    assert.doesNotMatch(await foro.locator(".gufa-foro-estado").innerText(), en ? /previous key was deleted/ : /llave anterior se borró/, `${que}: no avisa un borrado que no hubo`);
  };
  const vuelveB = async (que) => {
    await ponerLlave("AQEBAQEBAQEBAQEBAQEBAQ");
    await campo.waitFor();
    assert.equal(await campo.inputValue(), "Borrador de B", `${que}: con B vuelve su borrador`);
    assert.deepEqual(await borradores(), deB, `${que}: y no se borró nada`);
  };
  for (const crudo of ["{", '{"clave":42}', '{"clave":""}']) {
    await ilegible(`con ${crudo} guardado`, (c) => {
      localStorage.setItem("gufa-llave", c);
      dispatchEvent(new CustomEvent("gufa:llave"));
    }, crudo);
    await vuelveB(`después de ${crudo}`);
  }
  await ilegible("si leer la llave falla siempre", () => {
    window.__llaveIlegible = "siempre";
    dispatchEvent(new CustomEvent("gufa:llave"));
  });
  await page.evaluate(() => (window.__llaveIlegible = null));
  await vuelveB("cuando leer la llave vuelve a andar");
  // Los dos momentos en que el foro lee la llave: al empezar y después de derivar. Si falla una sola vez, en cualquiera,
  // vuelve a empezar y queda con B y su borrador. Para que la vuelta empiece sin eventos (que también leen la llave) se
  // usa «Probar de nuevo», que aparece si además falla la lectura de la conversación.
  const conProbarDeNuevo = async () => {
    api.foroCaido = true;
    api.erroresEsperados = /status of 503/;
    const antes = await hechas();
    await page.evaluate(() => {
      window.__llaveIlegible = "siempre";
      dispatchEvent(new CustomEvent("gufa:llave"));
    });
    await page.waitForFunction((n) => Number(document.querySelector("[data-foro]").dataset.foroHechas ?? 0) >= n + 1, antes);
    await foro.locator("[data-foro-cuerpo] > button").waitFor();
    await page.evaluate(() => (window.__llaveIlegible = null));
    api.foroCaido = false;
  };
  await conProbarDeNuevo();
  await conLimite(page.evaluate(() => {
    window.__llaveIlegible = "una"; // la lectura al empezar
    document.querySelector("[data-foro-cuerpo] > button").click();
  }), "falla al empezar");
  await campo.waitFor();
  assert.equal(await campo.inputValue(), "Borrador de B", "si leer la llave falla al empezar, vuelve a empezar con B");
  assert.deepEqual(await borradores(), deB, "y no se borra nada");
  await conProbarDeNuevo();
  await page.evaluate(() => {
    window.__frenar = true; // la derivación queda frenada en autorDe
    document.querySelector("[data-foro-cuerpo] > button").click();
  });
  await page.waitForFunction(() => typeof window.__soltar === "function" && !window.__frenar);
  await conLimite(page.evaluate(() => {
    window.__llaveIlegible = "una"; // la lectura después de derivar
    window.__soltar();
  }), "falla después de derivar");
  await campo.waitFor();
  assert.equal(await campo.inputValue(), "Borrador de B", "si leer la llave falla después de derivar, vuelve a empezar con B");
  assert.deepEqual(await borradores(), deB, "y no se borra nada");

  // De B a A con la derivación de A frenada: el campo de B (con su texto) se va enseguida, no queda visible ni se puede
  // publicar mientras tanto. Al soltar, A tiene el campo vacío y el de B se borró, con aviso.
  await page.evaluate(() => (window.__frenar = true));
  await ponerLlave("AAECAwQFBgcICQoLDA0ODw");
  assert.equal(await foro.locator("textarea").count(), 0, "al cambiar de llave, el campo anterior se va antes de esperar");
  assert.equal(await foro.locator("button[type=submit]").count(), 0, "y no se puede publicar");
  await page.waitForFunction(() => typeof window.__soltar === "function" && !window.__frenar);
  assert.equal(await foro.locator("textarea").count(), 0, "tampoco mientras se deriva");
  const postsAntes = posts();
  await page.evaluate(() => window.__soltar());
  await campo.waitFor();
  assert.equal(await campo.inputValue(), "", "con A, nada de B");
  await assertTexto(foro.locator(".gufa-foro-estado"), en ? /previous key was deleted/ : /llave anterior se borró/);
  assert.deepEqual(await borradores(), {}, "los borradores de B se borraron");
  assert.equal(posts(), postsAntes);

  // La llave cambia sin evento mientras se lee la conversación (la lectura queda frenada en la API): al terminar de leer
  // se vuelve a mirar la llave antes de armar el campo. Con una ilegible no hay campo y el borrador de A queda; con B, el
  // campo de B no trae el borrador de A.
  const conLecturaFrenada = async (que, poner, arg) => {
    await campo.fill("Borrador de A");
    let soltar;
    api.frenoLeer = new Promise((ok) => (soltar = ok));
    const recibida = new Promise((ok) => (api.alRecibirLeer = ok));
    await page.goto("about:blank");
    await page.goto(conHash, { waitUntil: "load" });
    await conLimite(recibida, `${que}: la lectura`);
    await page.evaluate(poner, arg); // sin evento
    soltar();
    api.alRecibirLeer = null;
    await conLimite(foro.locator("[data-foro-cuerpo] .gufa-foro-escribir").waitFor(), que);
  };
  await conLecturaFrenada("ilegible durante la lectura", () => localStorage.setItem("gufa-llave", "{"));
  assert.equal(await foro.locator("textarea").count(), 0, "si la llave se vuelve ilegible mientras se lee, no hay campo");
  assert.match(await foro.locator(".gufa-foro-escribir").innerText(), en ? /can't be read/ : /no se puede leer/);
  assert.deepEqual(Object.values(await borradores()).map((b) => b.texto), ["Borrador de A"], "y el borrador de A queda");
  await ponerLlave("AAECAwQFBgcICQoLDA0ODw");
  await campo.waitFor();
  assert.equal(await campo.inputValue(), "Borrador de A", "con A otra vez, vuelve");
  await conLecturaFrenada("B durante la lectura", (c) => localStorage.setItem("gufa-llave", JSON.stringify({ clave: c, nombre: "x", version: 1, firma: null, cuando: Date.now() })), "AQEBAQEBAQEBAQEBAQEBAQ");
  await campo.waitFor();
  assert.equal(await campo.inputValue(), "", "si pasa a B mientras se lee, el campo de B no trae el borrador de A");
  assert.deepEqual(await borradores(), {}, "y el de A se borró");
  await assertTexto(foro.locator(".gufa-foro-estado"), en ? /previous key was deleted/ : /llave anterior se borró/);

  // La llave cambia sin evento mientras se publica (la publicación frenada y después falla) o mientras se lee después de
  // publicar bien (la lectura frenada, con texto nuevo escrito entretanto, y después da 200 o falla): al volver de la
  // espera, el campo de A no queda visible ni con el foco, y no se manda nada más. Con B, lo de A se borra (con aviso);
  // con una llave ilegible, el borrador de A queda guardado.
  const LLAVE_A = "AAECAwQFBgcICQoLDA0ODw";
  const comoLlave = (c) => JSON.stringify({ clave: c, nombre: "x", version: 1, firma: null, cuando: Date.now() });
  for (const [nombre, crudo] of [["B", comoLlave("AQEBAQEBAQEBAQEBAQEBAQ")], ["ilegible", "{"]]) {
    for (const modo of ["publicar falla", "leer da 200", "leer falla"]) {
      const que = `con ${nombre}, ${modo}`;
      await ponerLlave(LLAVE_A);
      await campo.waitFor();
      await campo.fill(`Publicar ${que}`);
      const mensajesAntes = api.foro.length;
      const postsAntes = posts();
      let soltarPublicar, soltarLeer;
      api.frenoPublicar = new Promise((ok) => (soltarPublicar = ok));
      const recibida = new Promise((ok) => (api.alRecibirPublicar = ok));
      api.publicarCae = modo === "publicar falla";
      api.leerCae = modo === "leer falla";
      const leida = modo === "publicar falla" ? null : new Promise((ok) => (api.alRecibirLeer = ok));
      if (leida) api.frenoLeer = new Promise((ok) => (soltarLeer = ok));
      await foro.locator("button[type=submit]").click();
      await conLimite(recibida, `${que}: la publicación`);
      let queda = `Publicar ${que}`; // lo que tiene que seguir guardado como borrador de A
      if (leida) {
        soltarPublicar();
        await conLimite(leida, `${que}: la lectura`);
        await campo.fill(`Nuevo de A, ${que}`);
        queda = `Nuevo de A, ${que}`;
      }
      await page.evaluate((c) => localStorage.setItem("gufa-llave", c), crudo); // sin evento
      if (leida) soltarLeer();
      else soltarPublicar();
      await conLimite(assertTexto(foro.locator(".gufa-foro-estado"), en ? /changed in another tab/ : /cambió en otra pestaña/), `${que}: el foro no se volvió a cargar con la llave de ahora (sigue el campo de A)`);
      await conLimite(foro.locator("[data-foro-cuerpo] .gufa-foro-escribir").waitFor(), que);
      api.frenoPublicar = api.alRecibirPublicar = api.alRecibirLeer = null;
      api.publicarCae = api.leerCae = false;
      assert.notEqual(await page.evaluate(() => document.activeElement?.tagName), "TEXTAREA", `${que}: el foco no queda en un campo`);
      assert.equal(posts(), postsAntes + 1, `${que}: no se mandó nada más`);
      assert.equal(api.foro.length, mensajesAntes + (modo === "publicar falla" ? 0 : 1));
      if (nombre === "B") {
        assert.equal(await campo.inputValue(), "", `${que}: el campo de B no trae nada de A`);
        assert.deepEqual(await borradores(), {}, `${que}: lo de A se borró`);
        await assertTexto(foro.locator(".gufa-foro-estado"), en ? /previous key was deleted/ : /llave anterior se borró/);
      } else {
        assert.equal(await foro.locator("textarea").count(), 0, `${que}: sin campo`);
        assert.match(await foro.locator(".gufa-foro-escribir").innerText(), en ? /can't be read/ : /no se puede leer/);
        assert.deepEqual(Object.values(await borradores()).map((b) => b.texto), [queda], `${que}: el borrador de A queda`);
      }
    }
  }
  await ponerLlave(LLAVE_A);
  await campo.waitFor();
  assert.equal(await campo.inputValue(), "Nuevo de A, con ilegible, leer falla", "con A otra vez, vuelve su borrador");
  await descartar.click();

  // Lo mismo, pero además falla la lectura del foro vuelto a armar: el aviso dice lo que pasó (publicado o el error), que
  // la llave cambió y que no se pudo volver a cargar (no que se volvió a cargar), el error una sola vez, y se lleva el
  // foco. Con B, sin campo y sin lo de A; con una ilegible, sin campo, diciendo que no se puede leer y con el borrador de A.
  for (const [nombre, crudo] of [["B", comoLlave("AQEBAQEBAQEBAQEBAQEBAQ")], ["ilegible", "{"]]) {
    for (const modo of ["publicar falla", "leer después de publicar", "ver anteriores"]) {
      const que = `con ${nombre}, ${modo} y falla volver a leer`;
      if (modo === "ver anteriores") {
        // De a 3, para que haya anteriores: con otra llave antes, así A vuelve a armar el foro aunque ya fuera la de ahora.
        api.paginaForo = 3;
        await ponerLlave("AgICAgICAgICAgICAgICAg");
        await campo.waitFor();
      }
      await ponerLlave(LLAVE_A);
      await campo.waitFor();
      await campo.fill(`Texto de A, ${que}`);
      let soltarPublicar, soltarLeer;
      const leida = modo === "publicar falla" ? null : new Promise((ok) => (api.alRecibirLeer = ok));
      if (leida) api.frenoLeer = new Promise((ok) => (soltarLeer = ok));
      let queda = `Texto de A, ${que}`;
      if (modo === "ver anteriores") {
        await anteriores.click();
      } else {
        api.frenoPublicar = new Promise((ok) => (soltarPublicar = ok));
        const recibida = new Promise((ok) => (api.alRecibirPublicar = ok));
        api.publicarCae = modo === "publicar falla";
        await foro.locator("button[type=submit]").click();
        await conLimite(recibida, `${que}: la publicación`);
        if (leida) {
          soltarPublicar();
          queda = null; // publicado: el borrador se vació
        }
      }
      if (leida) await conLimite(leida, `${que}: la lectura`);
      await page.evaluate((c) => localStorage.setItem("gufa-llave", c), crudo); // sin evento
      api.foroCaido = true; // la lectura del foro vuelto a armar
      if (leida) soltarLeer();
      else soltarPublicar();
      const estadoAhora = foro.locator(".gufa-foro-estado");
      await conLimite(assertTexto(estadoAhora, en ? /key changed.*couldn't be reloaded/ : /cambió.*no se pudo volver a cargar/), `${que}: el aviso no dice que la llave cambió y no se pudo volver a cargar`);
      await conLimite(foro.locator("[data-foro-cuerpo] > button", { hasText: en ? /Try again/ : /Probar de nuevo/ }).waitFor(), que);
      api.frenoPublicar = api.alRecibirPublicar = api.alRecibirLeer = null;
      api.publicarCae = false;
      api.foroCaido = false;
      api.paginaForo = 50;
      const texto = await estadoAhora.innerText();
      assert.doesNotMatch(texto, en ? /discussion reloaded/ : /se volvió a cargar/, `${que}: no dice que se volvió a cargar`);
      assert.equal((texto.match(en ? /failed on our side/g : /falló del otro lado/g) ?? []).length, 1, `${que}: el error una sola vez (${texto})`);
      if (modo === "leer después de publicar") assert.match(texto, en ? /^Posted\./ : /^Publicado\./, `${que}: dice que se publicó`);
      else assert.doesNotMatch(texto, en ? /Posted/ : /Publicado/, `${que}: no dice que se publicó`);
      assert.ok(await estadoAhora.evaluate((e) => document.activeElement === e), `${que}: el foco va al aviso`);
      assert.equal(await foro.locator("textarea").count(), 0, `${que}: sin campo`);
      if (nombre === "B") {
        if (queda) assert.match(texto, en ? /previous key was deleted/ : /llave anterior se borró/, `${que}: avisa el borrador borrado`);
        else assert.doesNotMatch(texto, en ? /previous key was deleted/ : /llave anterior se borró/, `${que}: no avisa un borrado que no hubo`);
        assert.deepEqual(await borradores(), {}, `${que}: lo de A se borró`);
      } else {
        assert.equal(await foro.locator(".gufa-foro-escribir").count(), 1, `${que}: dice que la llave no se puede leer (en el lugar del campo)`);
        assert.match(await foro.locator(".gufa-foro-escribir").innerText(), en ? /can't be read/ : /no se puede leer/, `${que}: dice que la llave no se puede leer`);
        assert.deepEqual(Object.values(await borradores()).map((b) => b.texto), queda ? [queda] : [], `${que}: el borrador de A queda`);
      }
    }
  }
  await ponerLlave(LLAVE_A);
  await campo.waitFor();
  assert.equal(await campo.inputValue(), "Texto de A, con ilegible, ver anteriores y falla volver a leer", "con A otra vez, vuelve su borrador");
  await descartar.click();

  // Lo mismo con un cambio de verdad desde otra pestaña (evento storage nativo) mientras se publica, se lee después de
  // publicar o se ven los anteriores, con la lectura del foro vuelto a armar fallando: se espera «Probar de nuevo» y
  // recién ahí se suelta la respuesta retenida. El foco va al aviso (el botón desactivado ya lo soltó), lo que la API
  // confirmó («Publicado») se dice una vez aunque llegue tarde, no se manda nada más, no hay campo ni texto de A, y lo
  // ya publicado no queda como borrador (lo no publicado sí, con una llave ilegible).
  const desdeOtraPestana = async (crudo) => {
    const otra = await page.context().newPage();
    await otra.goto(page.url().replace(/#.*$/, ""), { waitUntil: "load" });
    await otra.evaluate((c) => localStorage.setItem("gufa-llave", c), crudo);
    await otra.close();
    await page.bringToFront();
  };
  for (const [nombre, crudo] of [["B", comoLlave("AQEBAQEBAQEBAQEBAQEBAQ")], ["ilegible", "{"]]) {
    for (const modo of ["publicar da bien al final", "publicar falla al final", "leer después de publicar", "ver anteriores"]) {
      const que = `otra pestaña pone ${nombre}, ${modo}`;
      if (modo === "ver anteriores") {
        api.paginaForo = 3;
        await ponerLlave("AgICAgICAgICAgICAgICAg");
        await campo.waitFor();
      }
      await ponerLlave(LLAVE_A);
      await campo.waitFor();
      await campo.fill(`Texto de A, ${que}`);
      const postsAntes = posts();
      const publica = modo !== "ver anteriores";
      const seralPublicado = modo === "publicar da bien al final" || modo === "leer después de publicar";
      let soltarPublicar, soltarLeer;
      const retenerLectura = modo === "leer después de publicar" || modo === "ver anteriores";
      const leida = retenerLectura ? new Promise((ok) => (api.alRecibirLeer = ok)) : null;
      if (retenerLectura) api.frenoLeer = new Promise((ok) => (soltarLeer = ok));
      if (publica) {
        api.frenoPublicar = new Promise((ok) => (soltarPublicar = ok));
        const recibida = new Promise((ok) => (api.alRecibirPublicar = ok));
        api.publicarCae = modo === "publicar falla al final";
        await foro.locator("button[type=submit]").click();
        await conLimite(recibida, `${que}: la publicación`);
        if (modo === "leer después de publicar") soltarPublicar();
      } else {
        await anteriores.click();
      }
      if (leida) await conLimite(leida, `${que}: la lectura`);
      api.foroCaido = true; // la lectura del foro vuelto a armar
      await desdeOtraPestana(crudo);
      await conLimite(foro.locator("[data-foro-cuerpo] > button", { hasText: en ? /Try again/ : /Probar de nuevo/ }).waitFor(), `${que}: el foro no se volvió a armar`);
      // Recién ahora vuelve la respuesta retenida.
      const metodo = retenerLectura ? "GET" : "POST";
      const respondida = page.waitForResponse((r) => r.url().includes("/api/foro") && r.request().method() === metodo);
      if (retenerLectura) soltarLeer();
      else soltarPublicar();
      await conLimite(respondida, `${que}: la respuesta retenida`);
      await page.evaluate(() => new Promise((ok) => setTimeout(ok, 100)));
      api.frenoPublicar = api.alRecibirPublicar = api.alRecibirLeer = null;
      api.publicarCae = false;
      api.foroCaido = false;
      api.paginaForo = 50;
      const estadoAhora = foro.locator(".gufa-foro-estado");
      const texto = await estadoAhora.innerText();
      assert.match(texto, en ? /key changed and the discussion couldn't be reloaded/ : /cambió y la conversación no se pudo volver a cargar/, `${que}: el aviso (${texto})`);
      assert.equal((texto.match(en ? /Posted\./g : /Publicado\./g) ?? []).length, seralPublicado ? 1 : 0, `${que}: «Publicado» ${seralPublicado ? "una vez" : "no"} (${texto})`);
      assert.equal((texto.match(en ? /failed on our side/g : /falló del otro lado/g) ?? []).length, 1, `${que}: el error una sola vez (${texto})`);
      assert.ok(await estadoAhora.evaluate((e) => document.activeElement === e), `${que}: el foco va al aviso (está en ${await page.evaluate(() => document.activeElement?.tagName)})`);
      assert.equal(await foro.locator("textarea").count(), 0, `${que}: sin campo`);
      assert.equal(posts(), postsAntes + (publica ? 1 : 0), `${que}: no se mandó nada más`);
      assert.ok(!(await foro.innerText()).includes(`Texto de A, ${que}`) || seralPublicado, `${que}: el texto de A no se muestra`);
      if (nombre === "B") assert.deepEqual(await borradores(), {}, `${que}: lo de A se borró`);
      else {
        assert.match(await foro.locator(".gufa-foro-escribir").innerText(), en ? /can't be read/ : /no se puede leer/, `${que}: dice que la llave no se puede leer`);
        assert.deepEqual(Object.values(await borradores()).map((b) => b.texto), seralPublicado ? [] : [`Texto de A, ${que}`], `${que}: ${seralPublicado ? "lo publicado no queda como borrador" : "el borrador de A queda"}`);
      }
    }
  }
  await ponerLlave(LLAVE_A);
  await campo.waitFor();
  assert.equal(await campo.inputValue(), "Texto de A, otra pestaña pone ilegible, ver anteriores", "con A otra vez, vuelve su borrador");
  await descartar.click();

  // A publica y el POST queda retenido; otra pestaña pone una llave ilegible (volver a leer falla) y después vuelve A
  // (leer anda): el campo de A vuelve con el borrador. Al confirmarse la publicación, ese campo se vacía y el borrador se
  // borra (es la versión que se mandó), con «Publicado» una vez y sin reenviar; si después de restaurarlo se volvió a
  // escribir lo mismo, es otra versión y queda.
  for (const reescribir of [false, true]) {
    const que = reescribir ? "A restaurada y reescrita igual" : "A restaurada";
    await ponerLlave(LLAVE_A);
    await campo.waitFor();
    const enviado = `Enviado, ${que}`;
    await campo.fill(enviado);
    const postsAntes = posts();
    let soltar;
    api.frenoPublicar = new Promise((ok) => (soltar = ok));
    const recibida = new Promise((ok) => (api.alRecibirPublicar = ok));
    await foro.locator("button[type=submit]").click();
    await conLimite(recibida, `${que}: la publicación`);
    api.foroCaido = true;
    await desdeOtraPestana("{");
    await conLimite(foro.locator("[data-foro-cuerpo] > button", { hasText: en ? /Try again/ : /Probar de nuevo/ }).waitFor(), `${que}: con la llave ilegible`);
    api.foroCaido = false;
    await desdeOtraPestana(comoLlave(LLAVE_A));
    await conLimite(campo.waitFor(), `${que}: A otra vez`);
    assert.equal(await campo.inputValue(), enviado, `${que}: vuelve el borrador de A`);
    if (reescribir) {
      await campo.fill("");
      await campo.fill(enviado);
    }
    const respondida = page.waitForResponse((r) => r.url().includes("/api/foro") && r.request().method() === "POST");
    soltar();
    await conLimite(respondida, `${que}: la respuesta`);
    await conLimite(assertTexto(foro.locator(".gufa-foro-estado"), en ? /Posted\./ : /Publicado\./), `${que}: «Publicado»`);
    await page.evaluate(() => new Promise((ok) => setTimeout(ok, 100)));
    api.frenoPublicar = api.alRecibirPublicar = null;
    const texto = await foro.locator(".gufa-foro-estado").innerText();
    assert.equal((texto.match(en ? /Posted\./g : /Publicado\./g) ?? []).length, 1, `${que}: «Publicado» una vez (${texto})`);
    assert.equal(posts(), postsAntes + 1, `${que}: sin reenviar`);
    if (reescribir) {
      assert.equal(await campo.inputValue(), enviado, `${que}: lo reescrito queda en el campo`);
      assert.deepEqual(Object.values(await borradores()).map((b) => b.texto), [enviado], `${que}: y como borrador`);
      await descartar.click();
    } else {
      assert.equal(await campo.inputValue(), "", `${que}: lo publicado no queda en el campo`);
      assert.deepEqual(await borradores(), {}, `${que}: ni como borrador`);
    }
  }

  // Sin volver a armar el foro: si mientras se espera el foco se va a otro control (un link del encabezado), al terminar
  // no se lo saca de ahí, ni al ver los anteriores, ni al publicar bien, ni al fallar.
  const otroControl = page.locator("header a").first();
  for (const modo of ["ver anteriores", "publicar bien", "publicar falla"]) {
    const que = `con el foco en otro control, ${modo}`;
    if (modo === "ver anteriores") {
      api.paginaForo = 3;
      await ponerLlave("AgICAgICAgICAgICAgICAg");
      await campo.waitFor();
      await ponerLlave(LLAVE_A);
      await campo.waitFor();
    }
    let soltar;
    const retenido = new Promise((ok) => (soltar = ok));
    let recibido;
    if (modo === "ver anteriores") {
      recibido = new Promise((ok) => (api.alRecibirLeer = ok));
      api.frenoLeer = retenido;
      await anteriores.click();
    } else {
      await campo.fill(`Foco, ${que}`);
      recibido = new Promise((ok) => (api.alRecibirPublicar = ok));
      api.frenoPublicar = retenido;
      api.publicarCae = modo === "publicar falla";
      await foro.locator("button[type=submit]").click();
    }
    await conLimite(recibido, `${que}: el pedido`);
    await otroControl.focus();
    soltar();
    if (modo === "publicar bien") await conLimite(assertTexto(foro.locator(".gufa-foro-estado"), en ? /Posted\./ : /Publicado\./), que);
    else if (modo === "publicar falla") await conLimite(assertTexto(foro.locator(".gufa-foro-estado"), en ? /failed on our side/ : /falló del otro lado/), que);
    else await conLimite(page.waitForFunction(() => !document.querySelector("[data-foro-cuerpo] > button")?.disabled), que);
    await page.evaluate(() => new Promise((ok) => setTimeout(ok, 100)));
    api.frenoPublicar = api.frenoLeer = api.alRecibirPublicar = api.alRecibirLeer = null;
    api.publicarCae = false;
    api.paginaForo = 50;
    assert.ok(await otroControl.evaluate((e) => document.activeElement === e), `${que}: el foco sigue en el otro control (está en ${await page.evaluate(() => document.activeElement?.tagName)})`);
    if (modo === "publicar falla") await descartar.click();
  }

  // B sale en otra pestaña (borra la llave): esta se entera (storage), deja de ofrecer escribir y borra el borrador de B;
  // cuando otra pestaña pone una llave C, el campo está vacío.
  await campo.fill("Borrador de B");
  const otra = await page.context().newPage();
  await otra.goto(page.url().replace(/#.*$/, ""), { waitUntil: "load" });
  await otra.evaluate(() => localStorage.removeItem("gufa-llave"));
  await otra.close();
  await campo.waitFor({ state: "detached" });
  await assertTexto(foro.locator(".gufa-foro-estado"), en ? /changed in another tab.*previous key was deleted/ : /cambió en otra pestaña.*llave anterior se borró/);
  assert.match(await foro.locator(".gufa-foro-escribir a").getAttribute("href"), /\/mi-avance\/#guardar$/, "sin llave, el camino para tenerla");
  assert.equal(await foro.locator(".gufa-foro-vos").count(), 0, "sin llave nada es «(vos)»");
  assert.deepEqual(await borradores(), {}, "el borrador de B se borró de esta pestaña");
  const otraMas = await page.context().newPage();
  await otraMas.goto(page.url().replace(/#.*$/, ""), { waitUntil: "load" });
  await otraMas.evaluate(() => localStorage.setItem("gufa-llave", JSON.stringify({ clave: "AgICAgICAgICAgICAgICAg", nombre: "z", version: 1, firma: null, cuando: Date.now() })));
  await otraMas.close();
  await campo.waitFor();
  assert.equal(await campo.inputValue(), "", "con la llave C, nada de B");

  // Al publicar, el borrador se borra.
  await campo.fill("Para publicar");
  await foro.locator("button[type=submit]").click();
  await assertTexto(foro.locator(".gufa-foro-estado"), en ? /Posted/ : /Publicado/);
  assert.equal(await campo.inputValue(), "", "al publicar, el campo queda vacío");
  assert.deepEqual(await borradores(), {}, "y el borrador se borra");

  await page.setViewportSize({ width: 320, height: 640 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "a 320 px no corre de costado");
  return "foro: leer, plegado con «Ver igual», anteriores, escribir con alias, lo propio desde la API, reportar, borrar, la llave de ahora en cada pestaña, el borrador de cada llave (recargar, descartar, vencido, A sale acá o en otra pestaña) y el foco en su lugar";
}

/**
 * La llave en Mi avance de punta a punta, con dos navegadores (una compu y un celu) y la API falsa: crear la llave en uno
 * (el blob sube cifrado y la llave no está a la vista hasta pedirla), abrir su link en el otro y recuperar, que los
 * cambios de cada lado lleguen al otro al sincronizar, bajar y subir el archivo, salir de un dispositivo (con
 * confirmación) y borrar del servidor. Arriba, «Mi avance» es un solo enlace, sin menú, que nunca muestra la llave. Lo que
 * cambia el avance de este navegador recarga la página y deja su mensaje.
 */
async function probarLlevar(ruta) {
  const api = apiFalsa();
  const errores = [];
  const abrir = async (opciones = {}) => {
    const contexto = await navegador.newContext({ permissions: ["clipboard-read", "clipboard-write"], acceptDownloads: true, ...opciones });
    const page = await contexto.newPage();
    page.setDefaultTimeout(10_000);
    page.on("pageerror", (e) => errores.push(`pageerror: ${e.message}`));
    page.on("console", (m) => m.type() === "error" && errores.push(`console: ${m.text()}`));
    await contexto.route("**/*", api.atender);
    return { contexto, page };
  };
  const compu = await abrir();
  const celu = await abrir({ viewport: { width: 320, height: 640 } });
  const vencida = await abrir();
  const claves = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("gufa:")).sort());
  const nombre = async (page) => (await page.locator("[data-sesion-nombre]").textContent()).trim();
  const nombreLlave = async (page) => (await page.locator("[data-llave-nombre] strong").textContent()).trim();
  /** Hace algo que recarga la página y espera a que termine de cargar. */
  const recargando = async (page, accion) => {
    const carga = page.waitForEvent("load");
    await accion();
    await carga;
  };
  try {
    const A = compu.page;
    const B = celu.page;
    const en = ruta.startsWith("/en/");
    const miAvance = en ? "My progress" : "Mi avance";
    // La compu tiene avance y una preferencia (la barra de contenidos), que no viaja.
    await A.goto(base + ruta, { waitUntil: "load" });
    await A.evaluate(() => {
      localStorage.setItem("gufa:ejemplo:contar/01", JSON.stringify({ completos: ["previa"], fechas: { previa: "2026-12-01T10:00:00.000Z" }, entregas: {}, autoev: {} }));
      localStorage.setItem("gufa:contenidos", "oculta");
    });
    await A.reload({ waitUntil: "load" });
    // Arriba, un solo enlace a esta página: sin menú.
    const enlace = A.locator(".encabezado [data-sesion-enlace]");
    assert.equal(await enlace.evaluate((a) => a.tagName), "A", "«Mi avance» no es un enlace");
    assert.match(await enlace.getAttribute("href"), new RegExp(`^${en ? "/en" : ""}/mi-avance/$`));
    assert.equal(await A.locator(".encabezado details, .encabezado summary").count(), 0, "arriba queda un menú desplegable");
    assert.equal(await nombre(A), miAvance, "sin alias, arriba no dice Mi avance");
    // Sin llave: guardar (crear la llave) y recuperar (pegar el link o subir el archivo), sin lo de la llave.
    await A.locator("[data-crear]").waitFor({ state: "visible" });
    assert.ok(await A.locator("[data-recuperar]").isVisible(), "sin llave no se puede pegar un link");
    assert.ok(await A.locator("[data-mostrar]").isHidden(), "sin llave no hay llave que mostrar");
    assert.ok(await A.locator("[data-pedir=salir]").isHidden(), "sin llave no hay de dónde salir");
    // En compu, el alias, la llave y recuperar van en una fila.
    const tarjetas = await Promise.all(["#alias", "#guardar", "#recuperar"].map((id) => A.locator(id).boundingBox()));
    assert.ok(tarjetas[0].x < tarjetas[1].x && tarjetas[1].x < tarjetas[2].x && Math.abs(tarjetas[0].y - tarjetas[2].y) < 2, "en compu, las tarjetas no van en tres columnas");

    // Crear: sube un blob cifrado; la página muestra la llave para guardarla.
    await A.locator("[data-crear]").click();
    await A.locator("[data-a-la-vista]").waitFor({ state: "visible" });
    assert.equal(api.bultos.size, 1, "no subió el bulto");
    const [[id, bulto]] = api.bultos;
    assert.ok(!bulto.datos.toString("latin1").includes("previa") && !bulto.datos.toString("latin1").includes("contar"), "el bulto no va cifrado");
    const link = await A.locator("[data-link]").inputValue();
    assert.match(link, new RegExp(`^${base}${en ? "/en" : ""}/mi-avance/#[A-Za-z0-9_-]{22}$`));
    assert.ok(!link.includes(id), "el id del servidor sale de la llave, pero no es la llave");
    await A.locator("[data-qr] svg").waitFor({ state: "attached" });
    const nombreA = await nombreLlave(A);
    assert.match(nombreA, /^[a-z]+-[a-z]+-[0-9]{2}$/, `la página no muestra el nombre de la llave: «${nombreA}»`);
    assert.equal(await nombre(A), miAvance, "con llave, arriba cambió");
    assert.ok(!(await A.locator(".encabezado").textContent()).includes(link.split("#")[1]), "la llave quedó a la vista en el encabezado");
    assert.match(await A.locator("#avance-donde").textContent(), new RegExp(nombreA), "arriba de la página no dice que está con la llave");
    // Al recargar, la llave no se muestra hasta pedirla.
    await A.reload({ waitUntil: "load" });
    await A.locator("[data-mostrar]").waitFor({ state: "visible" });
    assert.ok(await A.locator("[data-a-la-vista]").isHidden(), "la llave se ve sin pedirla");
    assert.ok(await A.locator("[data-crear]").isHidden(), "con llave, ofrece crear otra");
    assert.equal(await A.locator("[data-link]").inputValue(), "");

    // Un link cortado: el pedazo de clave sale de la barra de direcciones y la página avisa.
    await B.goto(`${base}${ruta}#${link.split("#")[1].slice(0, 12)}`, { waitUntil: "load" });
    await assertTexto(B.locator("[data-estado-arriba]"), en ? /cut off/ : /cortado/);
    assert.ok(!B.url().includes("#"), "el pedazo de la llave quedó en la barra de direcciones");

    // El celu abre el link (como desde el QR): la llave sale de la barra de direcciones y pregunta antes de sumar, arriba,
    // sin ofrecer crear otra llave ni pegar un link. Al sumar, la página recarga y lo dice.
    await B.goto(`${base}/`, { waitUntil: "load" });
    await B.goto(link, { waitUntil: "load" });
    await B.locator("[data-desde-link]").waitFor({ state: "visible" });
    assert.ok(!B.url().includes("#"), "la llave quedó en la barra de direcciones");
    assert.ok((await B.locator("[data-crear]").isHidden()) && (await B.locator("[data-recuperar]").isHidden()), "con el link abierto, ofrece crear o pegar un link");
    await recargando(B, () => B.locator("[data-desde-link-si]").click());
    await assertTexto(B.locator("[data-estado-arriba]"), new RegExp(nombreA));
    assert.ok(await B.locator("[data-desde-link]").isHidden(), "después de recuperar, sigue preguntando");
    assert.deepEqual(await claves(B), ["gufa:ejemplo:contar/01"], "trajo de más (las preferencias no viajan)");
    await B.locator("[data-mostrar]").waitFor({ state: "visible" });
    assert.equal(await nombreLlave(B), nombreA, "el celu no muestra la misma llave");
    // En 320 px no desborda.
    assert.ok(await B.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "a 320 px la página desborda");

    // El celu avanza y sincroniza; la compu sincroniza y lo recibe (la página recarga).
    await B.evaluate(() => localStorage.setItem("gufa:ejemplo:contar/02", JSON.stringify({ completos: ["previa"], fechas: {}, entregas: {}, autoev: {} })));
    await B.locator("[data-sincronizar]").click();
    for (let i = 0; i < 50 && api.bultos.get(id).version < 2; i++) await B.waitForTimeout(100);
    assert.equal(api.bultos.get(id).version, 2, "el celu no subió su avance");
    await recargando(A, () => A.locator("[data-sincronizar]").click());
    assert.deepEqual(await claves(A), ["gufa:contenidos", "gufa:ejemplo:contar/01", "gufa:ejemplo:contar/02"]);

    // El archivo: se baja sin servidor y se vuelve a subir.
    const [descarga] = await Promise.all([A.waitForEvent("download"), A.locator("[data-bajar]").click()]);
    const archivo = JSON.parse(readFileSync(await descarga.path(), "utf8"));
    assert.equal(archivo.formato, "pathsto-avance");

    // Salir de la compu: pide confirmar nombrando la llave; cancelar no borra; salir borra la llave y el avance, no las
    // preferencias de la página, y lo del servidor queda. También lo elegido en cada camino y en cada atajo, y qué mensajes del foro eran de esta llave (gufa-foro-mios).
    await A.evaluate(() => localStorage.setItem("gufa-foro-mios", JSON.stringify({ autor: "x".repeat(64), ids: [1] })));
    await A.evaluate(() => localStorage.setItem("gufa-lugar-taller", JSON.stringify({ id: "contar/01", seccion: "practica" })));
    await A.evaluate(() => { localStorage.setItem("gufa-recorrido-taller", "rapido"); localStorage.setItem("gufa-profundizar-ejemplo", "no"); });
    await A.evaluate(() => sessionStorage.setItem("gufa-foro-borrador/0123456789abcdef/es/ejemplo/contar", JSON.stringify({ texto: "a medias", hasta: Date.now() + 3_600_000 })));
    const confirmar = A.locator("[data-confirmar=salir]");
    await A.locator("[data-pedir=salir]").click();
    await confirmar.waitFor({ state: "visible" });
    assert.ok((await confirmar.textContent()).includes(nombreA), "la confirmación no nombra la llave");
    await confirmar.locator("[data-no]").click();
    assert.ok(await confirmar.isHidden());
    assert.equal((await claves(A)).length, 3, "cancelar borró algo");
    // Sin poder sincronizar y con algo sin subir, salir no borra nada: avisa y ofrece salir igual.
    await A.evaluate(() => localStorage.setItem("gufa:ejemplo:contar/03", JSON.stringify({ completos: ["previa"], fechas: {}, entregas: {}, autoev: {} })));
    api.caida = true;
    await A.locator("[data-pedir=salir]").click();
    await confirmar.locator("[data-si]").click();
    await assertTexto(confirmar.locator("[data-pregunta]"), en ? /Couldn't save the latest/ : /No se pudo guardar lo último/);
    assert.equal((await claves(A)).length, 4, "sin poder sincronizar, salir borró el avance");
    assert.ok(await A.evaluate(() => localStorage.getItem("gufa-llave")), "sin poder sincronizar, salir borró la llave");
    await confirmar.locator("[data-no]").click();
    api.caida = false;
    // Con la API de vuelta, salir sube primero lo que faltaba y recién después borra; la página recarga y lo dice.
    const version = api.bultos.get(id).version;
    await A.locator("[data-pedir=salir]").click();
    await recargando(A, () => confirmar.locator("[data-si]").click());
    await A.locator("[data-crear]").waitFor({ state: "visible" });
    await assertTexto(A.locator("[data-estado-guardar]"), en ? /no longer has your key/ : /ya no tiene tu llave/);
    assert.equal(api.bultos.get(id).version, version + 1, "salir no sincronizó antes de borrar");
    assert.deepEqual(await claves(A), ["gufa:contenidos"], "salir no borró el avance de este navegador");
    assert.equal(await A.evaluate(() => localStorage.getItem("gufa-llave")), null, "salir no borró la llave");
    assert.equal(await A.evaluate(() => localStorage.getItem("gufa-foro-mios")), null, "salir no borró los mensajes del foro de la llave");
    assert.equal(await A.evaluate(() => localStorage.getItem("gufa-lugar-taller")), null, "salir no borró dónde quedó la lectura de un atajo");
    assert.equal(await A.evaluate(() => localStorage.getItem("gufa-recorrido-taller")), null, "salir no borró el recorrido elegido en un atajo");
    assert.equal(await A.evaluate(() => localStorage.getItem("gufa-profundizar-ejemplo")), null, "salir no borró si se ocultan las clases para profundizar");
    assert.equal(await A.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith("gufa-foro-borrador/")).length), 0, "salir no borró los borradores del foro de la pestaña");
    assert.equal(await nombre(A), miAvance);
    assert.equal(api.bultos.size, 1, "salir borró lo del servidor");
    // El archivo bajado lo devuelve, desde recuperar.
    const rutaArchivo = await descarga.path();
    await recargando(A, () => A.locator("[data-subir]").setInputFiles(rutaArchivo));
    await assertTexto(A.locator("[data-estado-recuperar]"), /\b2\b/);
    assert.ok(await A.evaluate(() => localStorage.getItem("gufa:ejemplo:contar/02")), "el archivo no devolvió el avance");

    // La copia del servidor venció (404): lo de este navegador queda, y la tarjeta lo dice y ofrece un link nuevo en vez de
    // lo que ya no sirve, también al recargar. Salir avisa que no hay otra copia, con el foco en Cancelar, y Escape cancela.
    await vencida.contexto.addInitScript(() => localStorage.setItem("gufa:ejemplo:contar/01", JSON.stringify({ completos: ["previa"], fechas: {}, entregas: {}, autoev: {} })));
    const C = vencida.page;
    await C.goto(base + ruta, { waitUntil: "load" });
    await C.locator("[data-crear]").click();
    await C.locator("[data-a-la-vista]").waitFor({ state: "visible" });
    const vieja = [...api.bultos.keys()].at(-1);
    const deAntes = await nombreLlave(C);
    const avisoSinCopia = C.locator("[data-aviso-sin-copia]");
    // Un fallo pasajero, o un 404 que no dice que la copia no está, no ofrece cambiar de llave, ni al recargar.
    for (const caida of ["red", 429, 500, 503, 404]) {
      api.caida = caida;
      await C.locator("[data-sincronizar]").click();
      await C.locator("[data-estado-guardar]:not(:empty)").waitFor();
      await C.reload({ waitUntil: "load" });
      await C.locator("[data-sincronizar]").waitFor({ state: "visible" });
      assert.ok((await avisoSinCopia.isHidden()) && (await C.locator("[data-renovar]").isHidden()), `con un fallo pasajero (${caida}) ofrece un link nuevo`);
      assert.equal(await nombreLlave(C), deAntes);
    }
    // Si no sincroniza hace más de un año y no se puede comprobar que la copia siga, salir no borra nada: avisa que se puede perder todo.
    const salirC = C.locator("[data-confirmar=salir]");
    api.caida = true;
    await C.evaluate((cuando) => localStorage.setItem("gufa-llave", JSON.stringify({ ...JSON.parse(localStorage.getItem("gufa-llave")), cuando })), Date.now() - 400 * 86_400_000);
    await C.locator("[data-pedir=salir]").click();
    await salirC.locator("[data-si]").click();
    await assertTexto(salirC.locator("[data-pregunta]"), en ? /may have expired.*lose all your progress/s : /pudo haber vencido.*perder todo tu avance/s);
    assert.deepEqual(await claves(C), ["gufa:ejemplo:contar/01"], "con la copia quizá vencida, salir borró el avance");
    await salirC.locator("[data-no]").click();
    api.caida = false;
    api.bultos.delete(vieja);
    await C.locator("[data-sincronizar]").click();
    await avisoSinCopia.waitFor({ state: "visible" });
    await assertTexto(avisoSinCopia, en ? /expired after a year.*still here/s : /venció por pasar un año.*sigue acá/s);
    await assertTexto(avisoSinCopia, en ? /those posts stay.*won't be able to delete/s : /esos mensajes quedan.*no vas a poder borrarlos/s);
    assert.ok(await avisoSinCopia.evaluate((el) => el === document.activeElement), "el foco no fue al aviso de la copia vencida");
    await C.reload({ waitUntil: "load" });
    await C.locator("[data-renovar]").waitFor({ state: "visible" });
    for (const s of ["[data-mostrar]", "[data-a-la-vista]", "[data-sincronizar]", "[data-pedir=borrar]", "[data-crear]"]) assert.ok(await C.locator(s).isHidden(), `con la copia vencida se ve ${s}`);
    await C.locator("[data-pedir=salir]").click();
    await assertTexto(C.locator("[data-confirmar=salir] [data-pregunta]"), en ? /no copy saved with your key/ : /No hay una copia guardada con tu llave/);
    assert.ok(await C.locator("[data-confirmar=salir] [data-no]").evaluate((el) => el === document.activeElement), "el foco no fue a Cancelar");
    await C.keyboard.press("Escape");
    assert.ok(await C.locator("[data-confirmar=salir]").isHidden(), "Escape no canceló");
    assert.deepEqual(await claves(C), ["gufa:ejemplo:contar/01"], "con la copia vencida se perdió avance de este navegador");
    // Si el link nuevo no se puede crear, dice por qué y se puede probar de nuevo.
    for (const caida of ["red", 503]) {
      api.caida = caida;
      await C.locator("[data-renovar]").click();
      await assertTexto(C.locator("[data-estado-guardar]"), en ? /try again/i : /probá de nuevo/i);
      assert.ok(await C.locator("[data-renovar]").evaluate((b) => !b.disabled && b === document.activeElement), "no se puede volver a probar, o el foco se perdió");
      assert.equal(await nombreLlave(C), deAntes);
      await C.reload({ waitUntil: "load" });
    }
    api.caida = false;
    await C.locator("[data-renovar]").click();
    await C.locator("[data-a-la-vista]").waitFor({ state: "visible" });
    assert.ok(!api.bultos.has(vieja) && api.bultos.size === 2, "crear un link nuevo no subió otra copia, con otra llave");
    assert.notEqual(await nombreLlave(C), deAntes);
    assert.ok((await avisoSinCopia.isHidden()) && (await C.locator("[data-sincronizar]").isVisible()), "con el link nuevo, la tarjeta no volvió a ser la de siempre");
    assert.deepEqual(await claves(C), ["gufa:ejemplo:contar/01"]);
    api.bultos.delete([...api.bultos.keys()].at(-1));

    // Borrar del servidor, desde el celu: el blob se va y el celu queda con su avance, sin llave.
    await B.reload({ waitUntil: "load" });
    await B.locator("[data-pedir=borrar]").click();
    await B.locator("[data-confirmar=borrar] [data-si]").click();
    await B.locator("[data-crear]").waitFor({ state: "visible" });
    assert.equal(api.bultos.size, 0, "no borró del servidor");
    assert.deepEqual(await claves(B), ["gufa:ejemplo:contar/01", "gufa:ejemplo:contar/02"]);
    // Y el link ya no abre nada.
    await A.goto(`${base}/`, { waitUntil: "load" });
    await A.goto(link, { waitUntil: "load" });
    // Sin conexión con la API se puede probar de nuevo; si no hay nada guardado, queda solo el aviso, con el foco.
    api.caida = true;
    await A.locator("[data-desde-link-si]").click();
    await assertTexto(A.locator("[data-desde-link-si]"), en ? /^Try again$/ : /^Probar de nuevo$/);
    api.caida = false;
    await A.locator("[data-desde-link-si]").click();
    await assertTexto(A.locator("[data-estado-arriba]"), en ? /may have expired after a year/ : /haya vencido por pasar un año/);
    assert.ok(await A.locator("[data-desde-link]").isHidden(), "con un link que ya no abre nada, sigue ofreciendo recuperar");
    assert.ok(await A.locator("[data-estado-arriba]").evaluate((el) => el === document.activeElement), "el foco se perdió");
    assert.ok(await A.locator("[data-crear]").isVisible(), "con un link que ya no abre nada, no se puede crear otro");
    assert.equal(await A.evaluate(() => localStorage.getItem("gufa-llave")), null);

    const reales = errores.filter((e) => !/status of (404|429|500|503)|ERR_FAILED/.test(e));
    assert.deepEqual(reales, [], "errores en la consola");
    assert.deepEqual(api.afuera, [], "pidió cosas a otro sitio");
    console.log(`ok ${ruta} (llave ${nombreA}: crear, recuperar con el link, sincronizar, archivo, salir y borrar)`);
  } catch (e) {
    fallas.push(`${ruta} llevar`);
    console.error(`FALLA ${ruta} llevar: ${e.message}`);
    for (const x of errores) console.error(`  ${x}`);
  } finally {
    await compu.contexto.close();
    await celu.contexto.close();
    await vencida.contexto.close();
  }
}

/**
 * Mi avance no se corre al cargar, sin llave y con llave, en compu y en celu (390 y 320 px): ni las tarjetas del final
 * (alias, llave, recuperar), ni el renglón de dónde está el avance, ni el pie. Tampoco al llegar con #guardar o #alias
 * (desde el aviso para guardar o la tarjeta del alias): la página va a la tarjeta recién cuando cargó y llegó la fuente, y
 * el # vuelve a la dirección. La fuente llega en tres momentos (nunca, a los 150 ms y a los 400 ms, cerca de load):
 * si la página fuera a la tarjeta en el mismo cuadro en que cambia la fuente, la tarjeta se correría a la vista. Con la
 * fuente bloqueada solamente, la prueba pasaba de casualidad.
 */
async function probarMiAvanceSinSalto() {
  const api = apiFalsa();
  const errores = [];
  try {
    for (const [ancho, alto] of [[1440, 900], [390, 844], [320, 640]]) {
      for (const llave of [false, true]) {
        for (const hash of ["", "#guardar", "#alias"]) {
          for (const fuente of [null, 150, 400]) {
            const { contexto, page } = await abrirConApi(api, errores, { viewport: { width: ancho, height: alto } });
            const caso = `a ${ancho}px, ${llave ? "con" : "sin"} llave${hash ? ` y ${hash}` : ""}, ${fuente === null ? "sin fuente" : `con la fuente a los ${fuente} ms`}`;
            try {
              await page.goto(`${base}/`, { waitUntil: "load" });
              if (llave) await page.evaluate(() => localStorage.setItem("gufa-llave", JSON.stringify({ clave: "AAAAAAAAAAAAAAAAAAAAAA", nombre: "zorro-azul-42", version: 1, firma: null, cuando: Date.now() })));
              await anotarSaltos(page, { fuente });
              await page.goto(`${base}/mi-avance/${hash}`, { waitUntil: "load" });
              await page.waitForTimeout(fuente === null ? 400 : fuente + 400);
              // Con la fuente, lo de arriba (el renglón de dónde está el avance) se corre cuando llega, como en cualquier
              // página: se mira lo de abajo, que es lo que se ve después de ir a la tarjeta.
              const nuestros = await page.evaluate((f) => (f === null ? window.__saltosNuestros : window.__saltosAbajo), fuente);
              assert.deepEqual(nuestros, [], `${caso}, se corre al cargar: ${nuestros.join(", ")}`);
              if (hash) {
                assert.ok(page.url().endsWith(hash), `${caso}, el # no volvió a la dirección`);
                // Arriba, o tan arriba como se puede: en compu la grilla está cerca del final y la página no baja más.
                const [arriba, alFinal] = await page.locator(hash).evaluate((el) => [Math.round(el.getBoundingClientRect().top), scrollY + innerHeight >= document.documentElement.scrollHeight - 1]);
                assert.ok(arriba >= -1 && (arriba < 60 || alFinal), `${caso}, la tarjeta no queda arriba (${arriba}px)`);
              }
            } finally {
              await contexto.close();
            }
          }
        }
      }
    }
    console.log("ok /mi-avance/ sin salto (sin y con llave, con #guardar y #alias, a 1440, 390 y 320 px, con la fuente antes y después de load)");
  } catch (e) {
    fallas.push("/mi-avance/ sin salto");
    console.error(`FALLA /mi-avance/ sin salto: ${e.message}`);
  }
}

/**
 * Las soluciones (de la práctica con entrega y del error plantado) van cada una en su propia página (site/src/lib/soluciones.ts).
 * - Cada una existe como archivo, con la solución adentro, y la clase deja el enlace (también sin JS) y ninguna en línea.
 * - En cada clase con soluciones, con esos pasos hechos, cada una se ve con su texto y sin el aviso de que no llegó.
 * - En una, entregar con la señal cortada muestra la solución igual: el navegador ya la había traído, oculta.
 * - Con la red lenta, entregar antes de que llegue: «Trayendo la solución…» con el alto reservado y, al llegar, la página
 *   casi no se corre (CLS por debajo de 0,1).
 * - Sin señal desde antes de precargar: al entregar, un mensaje que dice qué pasó y «Probar de nuevo», que la trae al
 *   volver la señal.
 * Acá, el HTML de la clase y las direcciones de sus páginas.
 */
function solucionesDe(ruta) {
  const html = readFileSync(join(DIST, ruta, "index.html"), "utf8");
  return { html, hrefs: [...html.matchAll(/data-solucion="([^"]+)"/g)].map((m) => m[1]) };
}

/** Cada solución de la clase está en su página, con el enlace sin JS, y con los pasos hechos se ve en la clase. */
async function probarSoluciones(ruta) {
  try {
    const { html, hrefs } = solucionesDe(ruta);
    assert.equal((html.match(/class="gufa-md gufa-solucion"/g) ?? []).length, hrefs.length, `${ruta}: hay una solución en línea, sin su página`);
    for (const href of hrefs) {
      const archivo = join(DIST, href, "index.html");
      assert.ok(existsSync(archivo), `${ruta}: falta la página de la solución ${href}`);
      assert.match(readFileSync(archivo, "utf8"), /<div class="gufa-md gufa-solucion"[^>]*>\s*<[a-z]/, `${href} no tiene la solución`);
      assert.ok(html.includes(`<noscript><p class="gufa-nota"><a href="${href}">`), `${ruta}: sin JS no queda el enlace a ${href}`);
    }
    if (hrefs.length) {
      const { contexto, page } = await abrirClase();
      try {
        await page.goto(base + ruta, { waitUntil: "load" });
        await page.locator("#clase[data-listo]").waitFor({ state: "attached" });
        await conHechos(page, null);
        await page.reload({ waitUntil: "load" });
        await page.waitForFunction(() => [...document.querySelectorAll(".gufa-solucion[data-solucion]")].every((s) => s.dataset.cargada !== undefined));
        const textos = await textosDeSoluciones(page);
        for (const v of await solucionesEnClase(page)) assertSolucion(v, textos[v.href], ruta);
      } finally {
        await contexto.close();
      }
    }
    console.log(`ok ${ruta} (${hrefs.length} soluciones en su página, con el enlace en la clase, y se ven)`);
  } catch (e) {
    fallas.push(`${ruta} soluciones`);
    console.error(`FALLA ${ruta} soluciones: ${e.message}`);
  }
}

/** En una clase con soluciones: al entregar sin señal, con la red lenta y sin señal desde antes de precargar. */
async function probarSolucionesSinRed(ruta) {
  try {
    // Sin señal al entregar: la solución ya estaba en la clase, oculta.
    {
      const { contexto, page } = await abrirClase();
      try {
        await page.goto(base + ruta, { waitUntil: "load" });
        await page.locator("#clase[data-listo]").waitFor({ state: "attached" });
        const paso = await page.locator(".gufa-solucion[data-solucion]").first().evaluate((s) => s.closest(".gufa-paso").dataset.paso);
        await conHechos(page, paso);
        await page.reload({ waitUntil: "load" });
        await page.waitForFunction(() => [...document.querySelectorAll(".gufa-solucion[data-solucion]")].every((s) => s.dataset.cargada !== undefined), null, { timeout: 8000 });
        assert.ok((await solucionesEnClase(page)).every((v) => v.oculta), "la solución precargada se ve antes de entregar");
        const textos = await textosDeSoluciones(page);
        await contexto.setOffline(true);
        await irAlActual(page);
        const li = page.locator(`.gufa-paso[data-paso="${paso}"]`);
        const area = li.locator("textarea.gufa-texto");
        await area.fill("Respuesta de prueba, entregada sin señal. ".repeat(Math.ceil(Number((await area.getAttribute("data-min")) ?? 1) / 40) + 1));
        await li.locator("[data-accion=entregar]").click();
        await li.locator(".gufa-solucion:not([hidden])").waitFor({ timeout: 5000 });
        const v = (await solucionesEnClase(page)).find((x) => x.href.endsWith(`/solucion/${paso}/`));
        assertSolucion(v, textos[v.href], `${ruta} (sin señal)`);
      } finally {
        await contexto.close();
      }
    }
    // Entregar la primera solución de la clase sin que haya llegado (el paso anterior hecho, en esa pantalla).
    const entregarPrimera = async (page) => {
      const paso = await page.locator(".gufa-solucion[data-solucion]").first().evaluate((s) => s.closest(".gufa-paso").dataset.paso);
      await conHechos(page, paso);
      await page.reload({ waitUntil: "load" });
      await page.locator("#clase[data-listo]").waitFor({ state: "attached" });
      await irAlActual(page);
      const li = page.locator(`.gufa-paso[data-paso="${paso}"]`);
      const area = li.locator("textarea.gufa-texto");
      await area.fill("Respuesta de prueba, entregada antes de que llegue la solución. ".repeat(Math.ceil(Number((await area.getAttribute("data-min")) ?? 1) / 40) + 1));
      await li.locator("[data-accion=entregar]").click();
      return li.locator(".gufa-solucion");
    };
    // Red lenta: la solución tarda 2 s en llegar.
    {
      const { contexto, page } = await abrirClase();
      try {
        await page.goto(base + ruta, { waitUntil: "load" });
        await page.locator("#clase[data-listo]").waitFor({ state: "attached" });
        await page.route("**/solucion/**", async (r) => {
          await new Promise((ok) => setTimeout(ok, 2000));
          await r.continue().catch(() => {});
        });
        await page.addInitScript(() => {
          window.__cls = 0;
          new PerformanceObserver((l) => l.getEntries().forEach((e) => !e.hadRecentInput && (window.__cls += e.value))).observe({ type: "layout-shift", buffered: true });
        });
        const sol = await entregarPrimera(page);
        await sol.locator(".gufa-solucion-cargando").waitFor({ timeout: 2000 });
        assert.equal(await sol.getAttribute("data-estado"), "cargando", "con la red lenta, la solución no dice que se está trayendo");
        assert.ok(!(await sol.locator('a[href*="/solucion/"]').isVisible()), "con la red lenta, mientras llega se ve el enlace suelto");
        const reservado = (await sol.boundingBox()).height;
        await page.waitForFunction(() => document.querySelector(".gufa-solucion[data-solucion]:not([hidden])")?.dataset.cargada !== undefined, null, { timeout: 8000 });
        await page.waitForTimeout(300);
        const final = (await sol.boundingBox()).height;
        const cls = await page.evaluate(() => window.__cls);
        assert.ok(cls < 0.1, `con la red lenta, la página salta al llegar la solución: CLS ${cls.toFixed(3)} (reservado ${Math.round(reservado)} px, llegó ${Math.round(final)} px)`);
        console.log(`ok solución con la red lenta en ${ruta}: reservado ${Math.round(reservado)} px, llegó ${Math.round(final)} px, CLS ${cls.toFixed(3)}`);
      } finally {
        await contexto.close();
      }
    }
    // Sin señal desde antes de precargar.
    {
      const { contexto, page } = await abrirClase();
      try {
        await page.goto(base + ruta, { waitUntil: "load" });
        await page.locator("#clase[data-listo]").waitFor({ state: "attached" });
        let corte = true;
        await page.route("**/solucion/**", (r) => (corte ? r.abort("internetdisconnected") : r.continue()));
        await page.evaluate(() => Object.defineProperty(Navigator.prototype, "onLine", { get: () => false, configurable: true }));
        await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "onLine", { get: () => false, configurable: true }));
        const sol = await entregarPrimera(page);
        await page.waitForFunction(() => document.querySelector(".gufa-solucion[data-solucion]:not([hidden])")?.dataset.estado === "error", null, { timeout: 8000 });
        const idioma = ruta.startsWith("/en/") ? "en" : "es";
        const tx = JSON.parse(readFileSync(join(raizRepo, `site/src/textos/${idioma}.json`), "utf8"));
        assert.equal((await sol.locator(".gufa-solucion-motivo").textContent()).trim(), tx.clase.solucionSinSenal, "sin señal, no dice qué pasó");
        const reintentar = sol.locator("[data-accion=reintentar]");
        assert.ok(await reintentar.isVisible(), "sin señal, no hay «Probar de nuevo»");
        assert.ok(await sol.locator('a[href*="/solucion/"]').isVisible(), "sin señal, no queda el enlace a su página");
        corte = false;
        await reintentar.click();
        await page.waitForFunction(() => document.querySelector(".gufa-solucion[data-solucion]:not([hidden])")?.dataset.cargada !== undefined, null, { timeout: 8000 });
        assert.ok(!(await sol.locator(".gufa-solucion-motivo").count()), "al volver la señal, sigue el aviso");
        console.log(`ok solución sin señal antes de precargar en ${ruta}: avisa, y «Probar de nuevo» la trae`);
      } finally {
        await contexto.close();
      }
    }
    console.log(`ok soluciones sin red en ${ruta} (se ven también al entregar sin señal)`);
  } catch (e) {
    fallas.push(`${ruta} soluciones sin red`);
    console.error(`FALLA ${ruta} soluciones sin red: ${e.message}`);
  }
}

/** Una clase en un contexto propio, sin pedir nada afuera ni a la API. */
async function abrirClase() {
  const contexto = await navegador.newContext();
  await contexto.route("**/*", (r) => (new URL(r.request().url()).origin !== base ? r.fulfill({ status: 204, body: "" }) : new URL(r.request().url()).pathname.startsWith("/api/") ? r.fulfill({ status: 401, contentType: "application/json", body: "{}" }) : r.continue()));
  const page = await contexto.newPage();
  page.setDefaultTimeout(10_000);
  return { contexto, page };
}

/** El estado de la clase con estos pasos hechos (y la decisión contestada, si la hay). */
function conHechos(page, hasta) {
  return page.evaluate((hasta) => {
    const c = document.querySelector("#clase");
    const pasos = [...c.querySelectorAll(".gufa-paso")].map((p) => p.dataset.paso);
    const completos = hasta === null ? [...c.querySelectorAll(".gufa-solucion[data-solucion]")].map((s) => s.closest(".gufa-paso").dataset.paso) : pasos.slice(0, pasos.indexOf(hasta));
    const decision = document.querySelector("#decision")?.dataset.decision;
    localStorage.setItem(`gufa:${c.dataset.carrera}:${c.dataset.clase}`, JSON.stringify({ completos, autoev: decision ? { [decision]: { respuesta: "nose", correcta: null } } : {} }));
  }, hasta);
}

/** Cómo está cada solución en la clase. */
function solucionesEnClase(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll(".gufa-solucion[data-solucion]")].map((s) => ({ href: s.dataset.solucion, cargada: s.dataset.cargada !== undefined, oculta: s.hidden, texto: s.textContent.replace(/\s+/g, " ").trim(), error: s.dataset.estado === "error" })),
  );
}

/** El texto de cada solución en su página. */
function textosDeSoluciones(page) {
  return page.evaluate(async () => {
    const salida = {};
    for (const s of document.querySelectorAll(".gufa-solucion[data-solucion]")) {
      const doc = new DOMParser().parseFromString(await (await fetch(s.dataset.solucion)).text(), "text/html");
      salida[s.dataset.solucion] = doc.querySelector("main .gufa-solucion").textContent.replace(/\s+/g, " ").trim();
    }
    return salida;
  });
}

function assertSolucion(v, esperado, ruta) {
  assert.ok(!v.oculta && v.cargada && !v.error, `${ruta}: la solución ${v.href} no se ve (${JSON.stringify({ ...v, texto: v.texto.slice(0, 80) })})`);
  assert.ok(esperado.length > 0 && v.texto === esperado, `${ruta}: la solución ${v.href} no tiene el texto de su página`);
}

/**
 * La página del camino y Correlatividades leen sus datos de un <script>, y no de atributos, donde cada comilla se
 * escribe &quot; y ocupa seis veces más. Con textos que intentan cerrarlo adentro, la página queda igual y llegan sin cambios.
 */
async function probarDatosDelCamino(contexto, ruta) {
  for (const [cual, selector] of [["", "[data-camino-datos]"], ["correlatividades/", "[data-correl-datos]"]]) {
    const direccion = `${base}${ruta}${cual}`, html = readFileSync(join(DIST, ruta, cual, "index.html"), "utf8");
    assert.doesNotMatch(html, / data-(avance|clases)="/, `${ruta}${cual}: los datos van en el <script>`);
    const mirar = async () => {
      const page = await contexto.newPage(), errores = [];
      page.on("pageerror", (e) => errores.push(e.message));
      await page.goto(direccion, { waitUntil: "load" });
      const visto = await page.evaluate((s) => ({ datos: JSON.parse(document.querySelector(s).textContent), tramos: [...document.querySelectorAll("[data-tramo]")].map((x) => x.dataset.tramo), texto: document.querySelector("main").innerText, nodos: document.querySelectorAll("*").length, inyectado: "inyectado" in window }), selector);
      await page.close();
      assert.deepEqual(errores, [], direccion);
      return visto;
    };
    const { datos, ...antes } = await mirar();
    const tramos = Object.values(cual ? datos : datos.tramos);
    assert.ok(tramos.length > 0 && tramos.some((m) => m.clases.length > 0), `${direccion}: sin datos`);
    if (!cual) assert.deepEqual(Object.keys(datos.tramos).sort(), [...new Set(antes.tramos)].sort(), `${direccion}: un tramo sin sus datos`);
    for (const m of tramos) m.nota = HOSTILES;
    const conHostiles = html.replace(new RegExp(`(<script[^>]* ${selector.slice(1, -1)}[^>]*>)[^<]*`), (_, abre) => abre + jsonEnScript(datos));
    assert.notEqual(conHostiles, html);
    await contexto.route(direccion, (r) => r.fulfill({ contentType: "text/html; charset=utf-8", body: conHostiles }));
    assert.deepEqual(await mirar(), { datos, ...antes }, `${direccion}: cambió con textos que intentan cerrar el <script>`);
    await contexto.unroute(direccion);
  }
  await probarSeguiDonde(contexto, ruta);
}

/**
 * «Seguí donde quedaste», en la página del camino: dice el título de la clase, el mismo de la lista de su tramo, o el tramo y el
 * número si no lo tiene en ese idioma. Nunca su identificador. En el ejemplo se exige el texto entero de cada clase en los dos
 * idiomas. Y se prueba lo que se ve antes de que carguen los módulos: es lo mismo.
 */
async function probarSeguiDonde(contexto, ruta) {
  const escritos = {
    "/ejemplo/": {
      "leer/01": "Leer un aviso: una clase común de ejemplo",
      "contar/01": "Contar renglones: una clase de ejemplo",
      "contar/03": "Figuras, fórmulas y diagramas: una clase de prueba",
    },
    "/en/ejemplo/": {
      "leer/01": "Reading carefully (fictional, common), class 1", // la clase no tiene título en inglés; su tramo sí
      "contar/01": "Counting lines: an example class",
      "contar/03": "Figures, formulas and diagrams: a test class",
    },
  }[ruta];
  const page = await contexto.newPage(), errores = [], direccion = `${base}${ruta}`;
  page.on("pageerror", (e) => errores.push(e.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(direccion, { waitUntil: "load" });
  const datos = await page.evaluate(() => JSON.parse(document.querySelector("[data-camino-datos]").textContent));
  // Con los títulos escritos acá, todas las clases; con otro contenido, una de cada tramo.
  const claves = escritos ? Object.keys(datos.clases) : [...new Map(Object.keys(datos.clases).map((k) => [k.split(" ")[1].split("/")[0], k])).values()];
  if (escritos) assert.deepEqual(claves.map((k) => k.split(" ")[1]).sort(), Object.keys(escritos).sort(), `${direccion}: cambiaron las clases del ejemplo`);
  const ver = async (clave, completos = ["uno"]) => {
    await page.evaluate(([k, completos]) => {
      localStorage.clear();
      localStorage.setItem(`gufa:${k.replace(" ", ":")}`, JSON.stringify({ completos, fechas: Object.fromEntries(completos.map((p) => [p, "2026-12-01T12:00:00Z"])), entregas: {}, autoev: {} }));
    }, [clave, completos]);
    await page.goto(direccion, { waitUntil: "load" });
    return page.evaluate(async (id) => {
      const caja = document.getElementById("seguir"), a = caja.querySelector("a"), tramo = document.querySelector(`[data-tramo="${id.split("/")[0]}"]`);
      const respuesta = await fetch(tramo.querySelector("a.fila-titulo").href);
      const programa = new DOMParser().parseFromString(await respuesta.text(), "text/html");
      const enLista = [...programa.querySelectorAll(".gufa-clases a.fila-titulo")].find((x) => x.getAttribute("href") === a.getAttribute("href"));
      return { titulo: a.textContent, href: a.getAttribute("href"), texto: caja.textContent, visible: caja.checkVisibility(), hijos: caja.querySelectorAll("*").length, lista: enLista?.textContent, tramo: tramo.querySelector(".fila-titulo").textContent, ancho: document.documentElement.scrollWidth - innerWidth };
    }, clave.split(" ")[1]);
  };
  const en = ruta.startsWith("/en/");
  for (const clave of claves) {
    const id = clave.split(" ")[1], n = Number(id.split("/")[1]), v = await ver(clave);
    assert.ok(v.visible && v.hijos === 1 && v.ancho <= 0, `${direccion}: ${id}: ${JSON.stringify(v)}`);
    assert.equal(v.href, `${ruta}tramos/${id}/`, `${direccion}: el enlace no lleva a la clase`);
    if (escritos) assert.equal(v.titulo, escritos[id], `${direccion}: ${id}`);
    else assert.ok(v.lista === v.titulo || v.titulo === `${v.tramo}, ${en ? "class" : "clase"} ${n}`, `${direccion}: ${id} dice «${v.titulo}» y en la lista está «${v.lista}»`);
    assert.ok(!v.texto.includes(id) && !/[{}]/.test(v.texto), `${direccion}: «${v.texto}»`);
    assert.ok(v.texto.endsWith(en ? "(1 step done)." : "(1 paso completo)."), v.texto);
  }
  assert.ok((await ver(claves[0], ["uno", "dos"])).texto.endsWith(en ? "(2 steps done)." : "(2 pasos completos)."));

  // Títulos con signos, muy largos o sin espacios: se ven enteros, como texto, y no desbordan. Con los módulos y sin ellos.
  const html = readFileSync(join(DIST, ruta, "index.html"), "utf8");
  for (const titulo of [...HOSTILES, "¿Qué es «esto»? Comillas \" ' y & < > 🧪 ñandú", "$& $1 {n} {clase}", "Un título muy largo ".repeat(12).trim(), "x".repeat(200)]) {
    const con = html.replace(/(<script[^>]* data-camino-datos[^>]*>)[^<]*/, (_, abre) => abre + jsonEnScript({ ...datos, clases: { ...datos.clases, [claves[0]]: titulo } }));
    await contexto.route(direccion, (r) => r.fulfill({ contentType: "text/html; charset=utf-8", body: con }));
    for (const sinModulos of [false, true]) {
      if (sinModulos) await page.route("**/_astro/*.js", (r) => r.abort());
      const v = await ver(claves[0]);
      assert.deepEqual([v.titulo, v.hijos, v.visible], [titulo, 1, true], `${direccion}: el título no se ve como texto${sinModulos ? ", antes de los módulos" : ""}`);
      assert.ok(v.ancho <= 0, `${direccion}: «${titulo.slice(0, 40)}» desborda a 390px`);
      if (sinModulos) await page.unroute("**/_astro/*.js");
    }
    await contexto.unroute(direccion);
  }
  assert.deepEqual(errores, [], direccion);
  await page.close();
}

/**
 * El JSON de un <script> (Mi avance) leído por el navegador: ningún texto lo cierra, agrega HTML ni llega cambiado. Y que
 * Mi avance lo use: sus enunciados suelen traer HTML (<code>), y sin escapar habría algún «<».
 */
async function probarJsonEnScript() {
  const contexto = await navegador.newContext();
  try {
    const page = await contexto.newPage();
    for (const texto of HOSTILES) {
      const valor = { [texto]: [texto] };
      await page.setContent(`<!doctype html><title>x</title><main><script type="application/json" id="datos">${jsonEnScript(valor)}</script><p id="despues">después</p></main>`);
      const leido = await page.evaluate(() => ({
        valor: JSON.parse(document.getElementById("datos").textContent),
        hijos: [...document.querySelector("main").childNodes].map((n) => n.nodeName),
        cuerpo: document.body.textContent.replace(document.getElementById("datos").textContent, ""),
        inyectado: "inyectado" in window,
      }));
      assert.deepEqual(leido, { valor, hijos: ["SCRIPT", "P"], cuerpo: "después", inyectado: false }, `con ${JSON.stringify(texto)}`);
    }
    for (const prefijo of ["", "en"]) if (existsSync(join(DIST, prefijo, "mi-avance/index.html"))) assert.ok(datosDeMiAvance(prefijo).catalogo.length > 0);
    for (const prefijo of ["", "/en"]) if (existsSync(join(DIST, prefijo, caminoDelBuild, "index.html"))) await probarDatosDelCamino(contexto, `${prefijo}${caminoDelBuild}`);
    console.log(`ok JSON en un <script> (${HOSTILES.length} textos que intentan cerrarlo o cambiarlo)`);
  } catch (e) {
    fallas.push("JSON en un <script>");
    console.error(`FALLA JSON en un <script>: ${e.message}`);
  } finally {
    await contexto.close();
  }
}

/**
 * Un solo ancho en todo el sitio (--ancho, taller.css): en cada página, el logo arranca en el mismo lugar y el contenedor
 * (la caja del contenido o, en una clase con la barra al costado, la grilla de las dos) tiene el mismo borde izquierdo y el
 * mismo ancho que el encabezado y el pie. En celu (también a 320 px), en una compu angosta, en una de 1440 y en una ancha.
 * Además mira lo que se lee, no solo las cajas (un padding o un margen de adentro puede correrlo): el primer bloque de
 * texto, su columna (el hijo de la caja que lo tiene), Anterior / Siguiente y, en una cápsula, el hilo de arriba.
 * - En una página del ancho del sitio, el texto arranca donde el logo. En la unidad de un atajo con el índice al costado,
 *   arranca ahí el índice y el texto va a su derecha.
 * - En una lectura (una clase, un desafío, una cápsula, Cómo funciona), la columna va centrada en la caja, el texto queda
 *   adentro de la columna, Anterior / Siguiente ocupa lo mismo que la columna y, en una cápsula, el mazo de tarjetas y
 *   el hilo quedan centrados.
 * - Ninguna página se corre de costado (nada más ancho que la pantalla). La clase se mira con todos los pasos a la vista
 *   («Ver todo junto»), así entran la barra de la lectura y lo demás que no está en el primer paso.
 */
async function probarAnchoUnico(rutas) {
  const contexto = await navegador.newContext();
  try {
    const page = await contexto.newPage();
    await contexto.addInitScript(() => localStorage.setItem("gufa:vista", "todo"));
    await contexto.route("**/*", (r) => (new URL(r.request().url()).origin !== base ? r.fulfill({ status: 204, body: "" }) : new URL(r.request().url()).pathname.startsWith("/api/") ? r.fulfill({ status: 401, contentType: "application/json", body: "{}" }) : r.continue()));
    for (const ancho of [320, 352, 390, 1100, 1440, 1920]) {
      await page.setViewportSize({ width: ancho, height: 900 });
      let primera = null;
      for (const ruta of rutas) {
        await page.goto(base + ruta, { waitUntil: "load" });
        // En una clase, con la pregunta previa y la decisión hechas, para que se vea la barra de la lectura (sale hasta el margen).
        const hechos = await page.evaluate(() => {
          const c = document.querySelector(".gufa-clase[data-clase]");
          const barra = c?.querySelector(".gufa-lectura-barra");
          if (!barra || barra.checkVisibility()) return false;
          const previas = [...c.querySelectorAll('.gufa-paso[data-tipo="pregunta_previa"]')].map((p) => p.dataset.paso);
          const decision = c.querySelector("#decision")?.dataset.decision;
          localStorage.setItem(`gufa:${c.dataset.carrera}:${c.dataset.clase}`, JSON.stringify({ completos: previas, fechas: {}, entregas: {}, autoev: decision ? { [decision]: { respuesta: "nose", correcta: null } } : {} }));
          return true;
        });
        if (hechos) await page.reload({ waitUntil: "load" });
        const m = await page.evaluate(() => {
          const caja = (el) => {
            const b = el.getBoundingClientRect();
            return { izq: Math.round(b.left), ancho: Math.round(b.width) };
          };
          const bordes = (el) => {
            const b = el.getBoundingClientRect();
            return { izq: Math.round(b.left), der: Math.round(b.right) };
          };
          const grilla = document.querySelector(".con-contenidos");
          const contenedor = grilla && getComputedStyle(grilla).display === "grid" ? grilla : document.querySelector("main :is(.caja, .caja-lectura)");
          // El primer bloque de texto que se ve en <main>, fuera de la navegación.
          const visible = (e) => {
            const b = e.getBoundingClientRect();
            return b.width > 0 && b.height > 0 && e.textContent.trim() && !e.closest("nav, .gufa-navegacion, [hidden], .sr-only");
          };
          const texto = [...document.querySelectorAll("main :is(p, h1, h2, h3, li)")].find(visible);
          const suCaja = texto.closest(".caja, .caja-lectura");
          const columna = [...suCaja.children].find((c) => c.contains(texto));
          const vecinas = [...document.querySelectorAll(".gufa-pagina-vecinas > a")];
          const hilo = document.querySelector(".cap-hilo");
          const mazo = document.querySelector(".cap-mazo");
          const riel = document.querySelector(".cap[data-atajo] .recorrido");
          return {
            logo: Math.round(document.querySelector(".encabezado .marca").getBoundingClientRect().left),
            encabezado: caja(document.querySelector(".encabezado .caja")),
            contenedor: caja(contenedor),
            pie: caja(document.querySelector(".gufa-pie .caja")),
            lectura: suCaja.classList.contains("caja-lectura"),
            texto: { que: `<${texto.tagName.toLowerCase()} class="${texto.className}">`, ...bordes(texto) },
            caja: bordes(suCaja),
            columna: bordes(columna),
            vecinas: vecinas.length ? { izq: Math.min(...vecinas.map((a) => bordes(a).izq)), der: Math.max(...vecinas.map((a) => bordes(a).der)) } : null,
            hilo: hilo && bordes(hilo),
            mazo: mazo && bordes(mazo),
            // En la unidad de un atajo, el índice va al costado cuando entra: ahí arrancan en el logo sus enlaces, no el texto.
            riel: riel && bordes(riel).der <= bordes(texto).izq ? bordes(riel.querySelector(".recorrido-plan")) : null,
            barra: [...document.querySelectorAll(".gufa-lectura-barra")].filter((e) => e.checkVisibility()).map(bordes),
            desborde: document.documentElement.scrollWidth - innerWidth,
          };
        });
        assert.ok(!hechos || m.barra.length, `a ${ancho}px, en ${ruta} no se ve la barra de la lectura`);
        assert.ok(m.desborde <= 0, `a ${ancho}px, ${ruta} se corre ${m.desborde}px de costado`);
        for (const barra of m.barra) assert.ok(barra.izq >= 0 && barra.der <= ancho, `a ${ancho}px, en ${ruta} la barra de la lectura (de ${barra.izq} a ${barra.der}px) se sale de la pantalla`);
        assert.deepEqual(m.contenedor, m.encabezado, `a ${ancho}px, en ${ruta} el contenedor no está alineado con el encabezado`);
        assert.deepEqual(m.pie, m.encabezado, `a ${ancho}px, en ${ruta} el pie no está alineado con el encabezado`);
        primera ??= { ruta, ...m };
        assert.equal(m.logo, primera.logo, `a ${ancho}px, el logo está en ${m.logo}px en ${ruta} y en ${primera.logo}px en ${primera.ruta}`);
        assert.deepEqual(m.encabezado, primera.encabezado, `a ${ancho}px, el encabezado de ${ruta} no mide lo mismo que el de ${primera.ruta}`);
        assert.equal(m.logo, m.encabezado.izq, `a ${ancho}px, en ${ruta} el logo (${m.logo}px) no arranca donde el encabezado y el contenido (${m.encabezado.izq}px)`);
        const dondeTexto = `el primer texto (${m.texto.que}, de ${m.texto.izq} a ${m.texto.der}px)`;
        assert.ok(m.texto.izq >= m.caja.izq && m.texto.der <= m.caja.der, `a ${ancho}px, en ${ruta} ${dondeTexto} se sale de su caja (de ${m.caja.izq} a ${m.caja.der}px)`);
        if (m.lectura) {
          const centrado = (b) => Math.abs(b.izq - m.caja.izq - (m.caja.der - b.der)) <= 2;
          assert.ok(centrado(m.columna), `a ${ancho}px, en ${ruta} la columna de lectura (de ${m.columna.izq} a ${m.columna.der}px) no está centrada en su caja (de ${m.caja.izq} a ${m.caja.der}px)`);
          assert.ok(m.texto.izq >= m.columna.izq && m.texto.der <= m.columna.der, `a ${ancho}px, en ${ruta} ${dondeTexto} se sale de su columna (de ${m.columna.izq} a ${m.columna.der}px)`);
          if (m.vecinas) assert.deepEqual(m.vecinas, { izq: m.columna.izq, der: m.columna.der }, `a ${ancho}px, en ${ruta} Anterior / Siguiente no ocupa lo mismo que la columna de lectura`);
          if (m.mazo) assert.ok(centrado(m.mazo) && m.mazo.izq >= m.caja.izq && m.mazo.der <= m.caja.der, `a ${ancho}px, en ${ruta} el mazo de tarjetas (de ${m.mazo.izq} a ${m.mazo.der}px) no está centrado en su caja (de ${m.caja.izq} a ${m.caja.der}px)`);
          if (m.hilo) assert.ok(centrado(m.hilo) && m.hilo.izq >= 0, `a ${ancho}px, en ${ruta} el hilo de la cápsula (de ${m.hilo.izq} a ${m.hilo.der}px) no está centrado en la caja (de ${m.caja.izq} a ${m.caja.der}px)`);
        } else {
          assert.equal((m.riel ?? m.texto).izq, m.caja.izq, `a ${ancho}px, en ${ruta} ${m.riel ? "el índice del costado" : dondeTexto} no arranca donde el logo y su caja (${m.caja.izq}px)`);
          if (m.vecinas) assert.deepEqual(m.vecinas, m.caja, `a ${ancho}px, en ${ruta} Anterior / Siguiente no ocupa lo mismo que la caja`);
        }
      }
    }
    console.log(`ok un solo ancho (${rutas.length} páginas, de 320 a 1920 px: el logo, el encabezado, el contenedor y el pie alineados; el texto, la columna y la barra de lectura, Anterior / Siguiente y el mazo de una cápsula en su lugar; nada se corre de costado)`);
  } catch (e) {
    fallas.push("un solo ancho");
    console.error(`FALLA un solo ancho: ${e.message}`);
  } finally {
    await contexto.close();
  }
}

// --- El alias y el aviso para guardar (site/src/lib/avisos.ts)

/** Un contexto nuevo con la API falsa, que anota los errores de la consola. */
async function abrirConApi(api, errores, opciones = {}) {
  const contexto = await navegador.newContext({ ...opciones });
  const page = await contexto.newPage();
  page.setDefaultTimeout(10_000);
  page.on("pageerror", (e) => errores.push(`pageerror: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && errores.push(`console: ${m.text()}`));
  await contexto.route("**/*", api.atender);
  return { contexto, page };
}

/**
 * Lo que se corre al cargar (layout-shift sin un toque reciente) en el contenido, anotado desde antes de pintar. Sin el
 * encabezado, que mira probarSinSalto. Por defecto sin la fuente (cuando llega, cambia el ancho de las letras y eso es
 * otra cosa); con fuente, la fuente llega a esos milisegundos, para probar que nada nuestro se corre cuando llega.
 */
async function anotarSaltos(page, { fuente = null } = {}) {
  // Sin la fuente, o con la fuente que tarda esos milisegundos (para probar lo que pasa cuando llega).
  await page.route("**/*.woff2", async (r) => {
    if (fuente === null) return r.fulfill({ status: 404, body: "" });
    await new Promise((ok) => setTimeout(ok, fuente));
    return r.continue();
  });
  await page.addInitScript(() => {
    window.__saltos = [];
    window.__saltosNuestros = [];
    window.__saltosAbajo = [];
    new PerformanceObserver((l) =>
      l.getEntries().forEach((e) => {
        if (e.hadRecentInput) return;
        for (const x of e.sources) {
          const el = x.node?.nodeType === 1 ? x.node : x.node?.parentElement;
          if (el && !el.closest(".encabezado")) window.__saltos.push(`${el.tagName}.${el.className}`);
          if (el?.closest(".llevar-grilla, .gufa-pie, #avance-donde, .desde-link")) window.__saltosNuestros.push(`${el.tagName}.${el.className}`);
          if (el?.closest(".llevar-grilla, .gufa-pie")) window.__saltosAbajo.push(`${el.tagName}.${el.className}`);
        }
      }),
    ).observe({ type: "layout-shift", buffered: true });
  });
}

/**
 * El alias de punta a punta, con dos navegadores (una compu y un celu) y la API falsa. En la página del camino aparece la
 * pregunta (opcional, que aclara que no hace falta el nombre real), sin correr la página; al guardar, el enlace de arriba
 * muestra el alias y el foco pasa al «Listo» (un Enter de más no hace nada). Antes de aprender nada, la tarjeta no ofrece
 * la llave; con un logro, sí, con un botón (no se crea sola) que lleva a /mi-avance/#guardar con el foco en el título. Con
 * la llave, el alias viaja cifrado (el servidor no lo ve): el celu lo recibe con el link y ya no pregunta; un cambio en Mi
 * avance del celu llega a la compu al sincronizar, y borrarlo en la compu lo borra en el celu, que vuelve a decir «Mi
 * avance». Saltear no vuelve a preguntar en ese dispositivo ni pierde el foco. A 320 px, un alias largo no desborda el
 * encabezado en el camino, un tramo y una clase.
 */
async function probarAlias(prefijo) {
  const api = apiFalsa();
  const errores = [];
  const compu = await abrirConApi(api, errores, { viewport: { width: 1440, height: 900 } });
  const celu = await abrirConApi(api, errores, { viewport: { width: 320, height: 640 } });
  const en = prefijo === "/en";
  // El camino de la primera clase del build (/ejemplo/ con el de ejemplo; el que sea con los de caminos.json).
  const camino = `${base}${prefijo}${caminoDelBuild}`;
  const nombre = async (page) => (await page.locator("[data-sesion-nombre]").textContent()).trim();
  // Sigue esperando aunque la página recargue en el medio (Mi avance recarga cuando el avance cambia).
  const esperarNombre = async (page, valor) => {
    let visto = null;
    for (let i = 0; i < 100; i++) {
      try {
        visto = await page.evaluate(() => document.querySelector("[data-sesion-nombre]")?.textContent.trim());
        if (visto === valor) return;
      } catch {
        // Recargando.
      }
      await page.waitForTimeout(100);
    }
    assert.equal(visto, valor, "el enlace de arriba no se puso al día");
  };
  const conFoco = (page) => page.evaluate(() => (document.activeElement && document.activeElement !== document.body ? document.activeElement.outerHTML.slice(0, 80) : null));
  try {
    const A = compu.page;
    const B = celu.page;
    await anotarSaltos(A);
    await A.goto(camino, { waitUntil: "load" });
    const pregunta = A.locator("[data-pregunta-alias]");
    await pregunta.waitFor({ state: "visible" });
    await assertTexto(pregunta, en ? /Pick a nickname.*\(optional\).*real name/s : /Elegí un apodo.*\(opcional\).*nombre real/s);
    assert.ok(await A.locator("[data-aviso-guardar]").first().isHidden(), "antes de aprender nada no hay aviso para guardar");
    const campoAlias = pregunta.locator("[data-alias-campo]");
    assert.equal(await campoAlias.getAttribute("autocomplete"), "nickname");
    const nota = await campoAlias.getAttribute("aria-describedby");
    assert.ok(nota && (await A.locator(`#${nota}`).textContent()).length > 10, "el campo no está descrito por la nota");
    // En compu, el texto y el campo van en un renglón (usa el ancho); en el celu, uno debajo del otro.
    const [texto, campo] = await Promise.all([pregunta.locator("[data-alias-form] .aviso-avance-texto").boundingBox(), campoAlias.boundingBox()]);
    assert.ok(campo.x > texto.x + texto.width - 1, "en compu, el campo no va al lado del texto");
    await A.waitForTimeout(200);
    assert.deepEqual(await A.evaluate(() => window.__saltos), [], "la pregunta corre la página al cargar");

    // Guardar el alias antes de aprender nada: el menú lo muestra y la tarjeta no ofrece la llave. El foco pasa al «Listo»
    // (no a un botón): otro Enter no lleva a ningún lado.
    await campoAlias.fill("  Ana   María ");
    await campoAlias.press("Enter");
    const listo = pregunta.locator("[data-alias-listo-texto]");
    await assertTexto(listo, /Ana María/);
    assert.equal(await nombre(A), "Ana María", "el enlace de arriba no muestra el alias");
    assert.ok(await pregunta.locator("[data-alias-crear]").isHidden(), "ofrece la llave antes de aprender nada");
    assert.ok(await listo.evaluate((p) => p === document.activeElement), "el foco no pasó al «Listo»");
    const antes = A.url();
    await A.keyboard.press("Enter");
    await A.waitForTimeout(200);
    assert.equal(A.url(), antes, "un segundo Enter sacó de la página");
    assert.equal(api.bultos.size, 0, "creó la llave sin pedirla");
    assert.equal(JSON.parse(await A.evaluate(() => localStorage.getItem("gufa:alias"))).alias, "Ana María");
    // «Cerrar» no pierde el foco.
    await pregunta.locator("[data-alias-cerrar]").click();
    assert.ok(await pregunta.isHidden());
    assert.ok(await conFoco(A), "«Cerrar» dejó el foco en la nada");
    // Al volver, ya no pregunta.
    await A.reload({ waitUntil: "load" });
    assert.ok(await A.locator("[data-pregunta-alias]").isHidden(), "con alias, vuelve a preguntar");
    assert.equal(await nombre(A), "Ana María");

    // Con un logro (por ejemplo, en otra pestaña), la tarjeta sí ofrece la llave; el aviso para guardar espera. El botón
    // lleva a crearla, con el foco en el título (no en el botón); al crearla, el foco pasa al título de la llave.
    await A.evaluate(() => localStorage.removeItem("gufa:alias"));
    await A.reload({ waitUntil: "load" });
    await A.locator("[data-pregunta-alias] [data-alias-campo]").fill("Ana María");
    await A.evaluate(() => localStorage.setItem("gufa-avisos", JSON.stringify({ logros: ["clase:gufa:otra:a/01"] })));
    await A.locator("[data-pregunta-alias] button[type=submit]").click();
    const crear = A.locator("[data-pregunta-alias] [data-alias-crear]");
    await crear.waitFor({ state: "visible" });
    assert.equal(await A.locator("[data-aviso-guardar]:visible").count(), 0, "el aviso para guardar no espera a la tarjeta que ofrece la llave");
    assert.ok(!(await crear.evaluate((a) => a === document.activeElement)), "el botón de la llave se llevó el foco");
    await crear.click();
    await A.waitForURL(/\/mi-avance\/#guardar$/);
    await A.locator("[data-crear]").waitFor({ state: "visible" });
    await A.waitForFunction(() => document.activeElement?.id === "guardar-titulo");
    assert.equal(api.bultos.size, 0, "el botón creó la llave sin pedirla en Mi avance");
    await A.evaluate(() => document.activeElement.blur());
    await A.locator("[data-crear]").click();
    await A.locator("[data-mostrar]").waitFor({ state: "visible" });
    await A.waitForFunction(() => document.activeElement?.id === "guardar-titulo");
    const [[id, bulto]] = api.bultos;
    assert.ok(!bulto.datos.toString("latin1").includes("Ana"), "el alias viaja sin cifrar");
    const link = await A.locator("[data-link]").inputValue();
    assert.equal(await nombre(A), "Ana María", "con llave, el enlace de arriba no muestra el alias");
    assert.match((await A.locator("[data-llave-nombre]").textContent()).trim(), /[a-z]+-[a-z]+-[0-9]{2}/, "la tarjeta no muestra el nombre de la llave");

    // El celu recupera con el link: trae el alias y ya no pregunta.
    await B.goto(link, { waitUntil: "load" });
    await B.locator("[data-desde-link-si]").click();
    await esperarNombre(B, "Ana María");
    await B.waitForLoadState("load");
    await B.goto(camino, { waitUntil: "load" });
    assert.ok(await B.locator("[data-pregunta-alias]").isHidden(), "el celu pregunta el alias aunque ya vino con la llave");
    assert.equal(await nombre(B), "Ana María");
    assert.ok(await B.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "a 320 px, con alias, el encabezado desborda");

    // El celu lo cambia en Mi avance (el enlace de arriba lleva ahí); sube solo. La compu lo recibe al sincronizar.
    await B.locator(".encabezado [data-sesion-enlace]").click();
    await B.waitForURL(/\/mi-avance\/$/);
    const editar = B.locator("#alias");
    await editar.waitFor({ state: "visible" });
    assert.equal(await editar.locator("[data-alias-campo]").inputValue(), "Ana María");
    const version = api.bultos.get(id).version;
    await editar.locator("[data-alias-campo]").fill("Anita");
    await editar.locator("button[type=submit]").click();
    await assertTexto(editar.locator("[data-alias-estado]"), en ? /Saved/ : /Guardado/);
    await esperarNombre(B, "Anita");
    for (let i = 0; i < 50 && api.bultos.get(id).version === version; i++) await B.waitForTimeout(100);
    assert.equal(api.bultos.get(id).version, version + 1, "el alias nuevo no subió");
    await A.locator("[data-sincronizar]").click();
    await esperarNombre(A, "Anita");

    // La compu lo borra; el celu, al sincronizar, vuelve a «Mi avance» (y no vuelve a preguntar).
    const miAvance = en ? "My progress" : "Mi avance";
    await A.goto(`${base}${prefijo}/`, { waitUntil: "load" });
    await A.goto(`${base}${prefijo}/mi-avance/#alias`, { waitUntil: "load" });
    await A.waitForFunction(() => document.activeElement?.id === "alias-titulo");
    await A.locator("#alias [data-alias-borrar]").click();
    await assertTexto(A.locator("#alias [data-alias-estado]"), en ? /You deleted your nickname/ : /Borraste tu apodo/);
    await esperarNombre(A, miAvance);
    assert.equal(await A.locator("#alias [data-alias-campo]").inputValue(), "");
    for (let i = 0; i < 50 && api.bultos.get(id).version === version + 1; i++) await A.waitForTimeout(100);
    await B.locator("[data-sincronizar]").click();
    await esperarNombre(B, miAvance);
    await B.waitForLoadState("load");
    await B.goto(camino, { waitUntil: "load" });
    assert.ok(await B.locator("[data-pregunta-alias]").isHidden(), "borrado el alias, vuelve a preguntar");

    // Saltear, en un navegador nuevo: no vuelve a preguntar acá, el foco sigue en la página y el menú dice Mi avance.
    const otro = await abrirConApi(api, errores);
    try {
      await otro.page.goto(camino, { waitUntil: "load" });
      await otro.page.locator("[data-pregunta-alias] [data-alias-saltear]").click();
      assert.ok(await otro.page.locator("[data-pregunta-alias]").isHidden());
      assert.ok(await conFoco(otro.page), "«Saltear» dejó el foco en la nada");
      await otro.page.reload({ waitUntil: "load" });
      assert.ok(await otro.page.locator("[data-pregunta-alias]").isHidden(), "salteada, vuelve a preguntar");
      assert.equal(await nombre(otro.page), en ? "My progress" : "Mi avance");
      assert.equal(await otro.page.evaluate(() => localStorage.getItem("gufa:alias")), null, "saltear guardó un alias");
    } finally {
      await otro.contexto.close();
    }

    // A 320 px, sin alias, «Mi avance» entero; con un alias largo con emoji, el encabezado no desborda y el idioma se ve entero, en el camino, un tramo y una
    // clase (los que suman «Camino» o «Tramo» arriba).
    const angosto = await abrirConApi(api, errores, { viewport: { width: 320, height: 640 } });
    try {
      const p = angosto.page;
      // Sin alias ni llave, «Mi avance» entra entero (sin «…»), sin desbordar.
      for (const ruta of [caminoDelBuild, tramoDelBuild, claseDelBuild]) {
        await p.goto(`${base}${prefijo}${ruta}`, { waitUntil: "load" });
        assert.equal(await nombre(p), en ? "My progress" : "Mi avance");
        const { ancho, idioma, cortado } = await p.evaluate(() => {
          const n = document.querySelector(".encabezado [data-sesion-nombre]");
          return { ancho: document.documentElement.scrollWidth, idioma: document.querySelector(".encabezado .idioma")?.getBoundingClientRect().right ?? 0, cortado: n.scrollWidth > n.clientWidth };
        });
        assert.ok(!cortado, `a 320 px, sin alias, «Mi avance» se corta en ${ruta}`);
        assert.ok(ancho <= 320, `a 320 px, sin alias, ${ruta} mide ${ancho} px`);
        assert.ok(idioma <= 320, `a 320 px, sin alias, el idioma queda cortado en ${ruta} (${idioma} px)`);
      }
      await p.goto(camino, { waitUntil: "load" });
      await p.evaluate(() => localStorage.setItem("gufa:alias", JSON.stringify({ alias: "Ana María🦊", fecha: new Date().toISOString() })));
      for (const ruta of [caminoDelBuild, tramoDelBuild, claseDelBuild]) {
        await p.goto(`${base}${prefijo}${ruta}`, { waitUntil: "load" });
        assert.equal(await nombre(p), "Ana María🦊");
        const { ancho, idioma } = await p.evaluate(() => ({ ancho: document.documentElement.scrollWidth, idioma: document.querySelector(".encabezado .idioma")?.getBoundingClientRect().right ?? 0 }));
        assert.ok(ancho <= 320, `a 320 px, con alias, ${ruta} mide ${ancho} px`);
        assert.ok(idioma <= 320, `a 320 px, con alias, el idioma queda cortado en ${ruta} (${idioma} px)`);
      }
    } finally {
      await angosto.contexto.close();
    }

    const reales = errores.filter((e) => !/status of (404|503)/.test(e));
    assert.deepEqual(reales, [], "errores en la consola");
    assert.deepEqual(api.afuera, [], "pidió cosas a otro sitio");
    console.log(`ok ${prefijo || "/"} alias (preguntar, sin ofrecer la llave antes de aprender, foco, crear la llave, viaja cifrado, cambiar y borrar entre dos navegadores, saltear, 320 px con y sin alias)`);
  } catch (e) {
    fallas.push(`${prefijo || "/"} alias`);
    console.error(`FALLA ${prefijo || "/"} alias: ${e.message}`);
    for (const x of errores) console.error(`  ${x}`);
  } finally {
    await compu.contexto.close();
    await celu.contexto.close();
  }
}

/**
 * El aviso para guardar, en una clase: no aparece antes del primer logro. El primer paso completo es un logro: en la pausa
 * hasta la pantalla siguiente aparece arriba de los pasos, sin llevarse el foco (lo dice una región viva), y la pregunta
 * del alias que nadie contestó se va (y no vuelve). Esc lo descarta sin perder el foco. Al terminar la clase en esta
 * visita aparece debajo de «Terminaste la clase», en el flujo (no tapa nada); al abrir una clase ya terminada, no (no
 * corre la página). Después está arriba de las otras páginas desde antes de pintar, en compu y en celu. «Ahora no» lo
 * saca sin perder el foco y no vuelve con menos de 3 logros nuevos; con 3, sí. Con llave, nunca. «Guardar mi avance»
 * lleva a crear la llave, con el foco en el título.
 */
async function probarAvisoGuardar(ruta) {
  const api = apiFalsa();
  const errores = [];
  const { contexto, page } = await abrirConApi(api, errores, { viewport: { width: 1280, height: 800 } });
  const prefijo = ruta.startsWith("/en/") ? "/en" : "";
  const avisos = () => page.evaluate(() => JSON.parse(localStorage.getItem("gufa-avisos") ?? "{}"));
  const conFoco = () => page.evaluate(() => (document.activeElement && document.activeElement !== document.body ? document.activeElement.outerHTML.slice(0, 80) : null));
  try {
    await page.goto(base + ruta, { waitUntil: "load" });
    await page.locator(".gufa-paso.actual").first().waitFor();
    const { clave, pasos } = await page.locator("#clase").evaluate((el) => ({ clave: `gufa:${el.dataset.carrera}:${el.dataset.clase}`, pasos: [...el.querySelectorAll(".gufa-paso")].map((p) => p.dataset.paso) }));
    // La pregunta del alias aparece al empezar la clase, sin contestar.
    await page.locator("[data-pregunta-alias]").waitFor({ state: "visible" });
    const arriba = page.locator("#aviso-guardar-pasos");
    const abajo = page.locator("#aviso-guardar-fin");
    assert.equal(await page.locator("[data-aviso-guardar]").count(), 2, "una clase tiene dos avisos para guardar: entre los pasos y al final");
    assert.ok((await arriba.isHidden()) && (await abajo.isHidden()), "hay aviso antes de aprender nada");

    // La pregunta previa no es un logro (ni la decisión antes de leer): la pregunta del alias sigue y no hay aviso.
    assert.equal(await page.locator(".gufa-paso.actual").getAttribute("data-tipo"), "pregunta_previa", "la clase no empieza con la pregunta previa");
    await completarActual(page);
    await page.waitForFunction(() => document.querySelectorAll(".gufa-paso.completo").length >= 1);
    if ((await page.locator("#decision").isVisible()) && (await page.locator("#paso-seguir").isHidden())) {
      await page.locator("#decision input[name=decision]").first().check();
      await page.locator("#paso-seguir").waitFor();
    }
    assert.deepEqual((await avisos()).logros ?? [], [], "la pregunta previa o la decisión contaron como logro");
    assert.ok(await page.locator("[data-pregunta-alias]").isVisible(), "la pregunta del alias se fue con la pregunta previa");
    assert.ok((await arriba.isHidden()) && (await abajo.isHidden()), "hay aviso después de la pregunta previa");

    // El primer paso completo de verdad es un logro. En la pausa hasta la pantalla siguiente aparece el aviso, arriba de
    // los pasos.
    await completarActual(page);
    await page.waitForFunction(() => document.querySelectorAll(".gufa-paso.completo").length >= 2);
    assert.deepEqual((await avisos()).logros, [`empezada:${clave}`], "el primer paso completo después de la pregunta previa no contó como logro");
    // Si el paso se queda a la vista (para leer la devolución o la solución), Seguir lleva a la pantalla siguiente.
    if ((await arriba.isHidden()) && (await page.locator("#paso-seguir").isVisible())) await page.locator("#paso-seguir").click();
    await arriba.waitFor({ state: "visible" });
    assert.ok(await abajo.isHidden(), "hay dos avisos a la vista");
    assert.ok(await page.locator("[data-pregunta-alias]").isHidden(), "la pregunta del alias sin contestar sigue después del primer logro");
    const voz = page.locator('[data-aviso-voz="aviso-guardar-pasos"]');
    assert.equal(await voz.getAttribute("role"), "status");
    await assertTexto(voz, prefijo ? /only in this browser/ : /solo en este navegador/);
    assert.ok(!(await arriba.evaluate((el) => el.contains(document.activeElement))), "el aviso se llevó el foco");
    const [caja, paso] = await Promise.all([arriba.boundingBox(), page.locator(".gufa-pantalla:not([hidden])").boundingBox()]);
    assert.ok(caja.y + caja.height <= paso.y, "el aviso no va arriba de la pantalla que sigue");
    await assertTexto(arriba, prefijo ? /only in this browser.*get it back.*keep the link.*Save my progress.*Not now/s : /solo en este navegador.*recuperarlo.*guardás el link.*Guardar mi avance.*Ahora no/s);
    assert.ok(!/reclam|claim|cuenta|account/i.test(await arriba.textContent()), "el aviso habla de cuentas");
    assert.equal(await arriba.evaluate((el) => getComputedStyle(el).position), "static", "el aviso flota sobre el contenido");
    // Esc, con el foco en el aviso, lo descarta; el foco sigue en la página.
    await arriba.locator("a.btn").focus();
    await page.keyboard.press("Escape");
    assert.ok(await arriba.isHidden(), "Esc no descartó el aviso");
    assert.equal((await avisos()).descartado, 1);
    assert.ok(await conFoco(), "al descartar con Esc, el foco quedó en la nada");
    assert.equal(await voz.textContent(), "");
    // La pregunta del alias no vuelve (es para el principio).
    await page.reload({ waitUntil: "load" });
    assert.ok(await page.locator("[data-pregunta-alias]").isHidden(), "la pregunta del alias vuelve después del primer logro");

    // Terminar la clase en esta visita: todos los pasos menos el último hechos, y el último con su botón.
    await page.evaluate(([clave, completos]) => {
      const e = JSON.parse(localStorage.getItem(clave) ?? "{}");
      localStorage.setItem(clave, JSON.stringify({ ...e, completos, fechas: Object.fromEntries(completos.map((p) => [p, new Date().toISOString()])) }));
      localStorage.setItem("gufa-avisos", JSON.stringify({ logros: [] }));
    }, [clave, pasos.slice(0, -1)]);
    await page.reload({ waitUntil: "load" });
    await page.locator(".gufa-paso.actual").first().waitFor({ state: "attached" });
    assert.ok((await arriba.isHidden()) && (await abajo.isHidden()), "el aviso aparece con la clase sin terminar y sin logros");
    // El último paso ya está abierto: se va directo, por su dirección.
    await page.evaluate((id) => (location.hash = id), `paso-${pasos.at(-1)}`);
    await page.locator(`#paso-${pasos.at(-1)}:not([hidden])`).waitFor();
    const sabe = await completarActual(page);
    if (sabe) {
      await page.locator("#fin").waitFor({ state: "visible" });
      await abajo.waitFor({ state: "visible" });
      assert.ok(await arriba.isHidden(), "hay dos avisos a la vista");
      assert.ok((await avisos()).logros.includes(`clase:${clave}`));
      const [fin, cajaFin] = await Promise.all([page.locator("#fin").boundingBox(), abajo.boundingBox()]);
      assert.ok(cajaFin.y >= fin.y + fin.height, "el aviso no va debajo de «Terminaste la clase»");
      assert.equal(await abajo.locator("a.btn").getAttribute("href"), `${prefijo}/mi-avance/#guardar`);
    } else {
      // Un último paso que esta prueba no sabe completar: se da por hecho.
      await page.evaluate(([clave, completos]) => localStorage.setItem(clave, JSON.stringify({ ...JSON.parse(localStorage.getItem(clave)), completos })), [clave, pasos]);
    }
    // Al abrir la clase ya terminada, el aviso de abajo no aparece (correría la página); el de arriba, decidido antes de
    // pintar, sí (ya hay un logro).
    await anotarSaltos(page);
    await page.reload({ waitUntil: "load" });
    await page.locator("#fin").waitFor({ state: "visible" });
    await page.waitForTimeout(200);
    assert.ok(await abajo.isHidden(), "al abrir una clase terminada, el aviso aparece abajo");
    assert.ok(await arriba.isVisible(), "al abrir una clase con un logro, el aviso de arriba no está");
    assert.ok((await avisos()).logros.includes(`clase:${clave}`));
    assert.deepEqual((await page.evaluate(() => window.__saltos)).filter((x) => /aviso/.test(x)), [], "el aviso corre la clase terminada al abrirla");

    // En las otras páginas, arriba, desde antes de pintar: sin correr la página, en compu y en celu, claro y oscuro.
    for (const [ancho, alto, tema] of [[1280, 800, "light"], [390, 844, "dark"]]) {
      await page.setViewportSize({ width: ancho, height: alto });
      await page.evaluate((t) => localStorage.setItem("gufa-tema", t), tema);
      await page.goto(`${base}${prefijo}/`, { waitUntil: "load" });
      const portada = page.locator("[data-aviso-guardar]");
      assert.ok(await portada.isVisible(), `a ${ancho}px el aviso no está en la portada`);
      await page.waitForTimeout(200);
      assert.deepEqual(await page.evaluate(() => window.__saltos), [], `a ${ancho}px el aviso corre la página al cargar`);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `a ${ancho}px el aviso desborda`);
      const { fondo, letra } = await portada.evaluate((el) => ({ fondo: getComputedStyle(el).backgroundColor, letra: getComputedStyle(el).color }));
      assert.notEqual(fondo, letra, `en tema ${tema} el aviso no se lee`);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    // En la página del camino, «Seguí donde quedaste» y el aviso llegan con la página: no la corren.
    await page.goto(`${base}${prefijo}${caminoDelBuild}`, { waitUntil: "load" });
    await page.locator("#seguir").waitFor({ state: "visible" });
    await page.waitForTimeout(200);
    assert.deepEqual(await page.evaluate(() => window.__saltos), [], "«Seguí donde quedaste» o el aviso corren la página del camino");
    assert.ok(await page.locator("[data-aviso-guardar]").isVisible(), "el aviso no está en la página del camino");

    // «Ahora no»: se va sin perder el foco, y no vuelve con 1 o 2 logros nuevos; con 3, sí.
    await page.locator("[data-aviso-guardar] [data-aviso-ahora-no]").click();
    assert.ok(await page.locator("[data-aviso-guardar]").isHidden(), "«Ahora no» no lo sacó");
    assert.ok(await conFoco(), "«Ahora no» dejó el foco en la nada");
    await page.reload({ waitUntil: "load" });
    assert.ok(await page.locator("[data-aviso-guardar]").isHidden(), "descartado, vuelve al recargar");
    const sumar = (id) => page.evaluate((id) => {
      const a = JSON.parse(localStorage.getItem("gufa-avisos"));
      a.logros.push(id);
      localStorage.setItem("gufa-avisos", JSON.stringify(a));
    }, id);
    for (const id of ["clase:otra/01", "clase:otra/02"]) {
      await sumar(id);
      await page.reload({ waitUntil: "load" });
      assert.ok(await page.locator("[data-aviso-guardar]").isHidden(), `descartado, vuelve con ${id}`);
    }
    await sumar("clase:otra/03");
    await page.reload({ waitUntil: "load" });
    assert.ok(await page.locator("[data-aviso-guardar]").isVisible(), "con 3 logros más, no vuelve");

    // «Guardar mi avance» lleva a crear la llave, con el foco en el título; con llave, el aviso no está en ningún lado.
    await page.locator("[data-aviso-guardar] a.btn").click();
    await page.waitForURL(/\/mi-avance\/#guardar$/);
    await page.waitForFunction(() => document.activeElement?.id === "guardar-titulo");
    await page.evaluate(() => document.activeElement.blur());
    await page.locator("[data-crear]").click();
    await page.locator("[data-mostrar]").waitFor({ state: "visible" });
    await page.waitForFunction(() => document.activeElement?.id === "guardar-titulo");
    for (const r of [`${prefijo}/`, ruta]) {
      await page.goto(base + r, { waitUntil: "load" });
      await page.waitForTimeout(100);
      assert.equal(await page.locator("[data-aviso-guardar]:visible").count(), 0, `con llave, el aviso sigue en ${r}`);
    }

    const reales = errores.filter((e) => !/status of (404|503)/.test(e));
    assert.deepEqual(reales, [], "errores en la consola");
    console.log(`ok ${ruta} aviso para guardar (no antes del logro, entre pasos sin robar el foco, Esc, al terminar la clase, no al abrirla terminada, arriba sin salto, «Ahora no» hasta 3 logros más, con llave no)`);
  } catch (e) {
    fallas.push(`${ruta} aviso`);
    console.error(`FALLA ${ruta} aviso: ${e.message}`);
    for (const x of errores) console.error(`  ${x}`);
  } finally {
    await contexto.close();
  }
}

/** El pie: contentinfo, los repos de caminos.json y el selector de tema, que se recuerda como el del encabezado. */
async function probarPie(page) {
  const pie = page.getByRole("contentinfo");
  assert.equal(await pie.count(), 1, "la página no tiene un solo contentinfo");
  const repos = plan?.repos ?? reposDelBuild();
  for (const { repo } of repos) assert.equal(await pie.locator(`a[href="https://github.com/${repo}"]`).count(), 1, `el pie no enlaza ${repo}`);
  const tema = pie.locator("select[data-tema]");
  const otro = (await page.evaluate(() => document.documentElement.dataset.theme)) === "dark" ? "light" : "dark";
  await tema.selectOption(otro);
  await page.reload({ waitUntil: "load" });
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), otro, "el tema elegido en el pie no quedó guardado");
  assert.equal(await tema.inputValue(), otro, "el selector del pie no muestra el tema guardado");
  return `pie con ${repos.length} repos y tema ${otro}`;
}

/** El proyecto en la página de un tramo con evaluación (docs/evaluacion.md): la lista para validarlo y la consigna para copiar. */
async function probarProyecto(page, api) {
  const en = new URL(page.url()).pathname.startsWith("/en/");
  const proyecto = page.locator("#proyecto");
  // El tramo de ejemplo tiene todo; uno real puede no tenerlo.
  const deEjemplo = new URL(page.url()).pathname.endsWith("/ejemplo/tramos/leer/");
  if (!deEjemplo && !(await proyecto.count())) return "sin proyecto";
  await assertTexto(proyecto, en ? /You do this on your own and check it yourself:/ : /Lo hacés por tu cuenta y lo validás vos:/);
  assert.equal(await page.getByText(en ? /can.t do this on the site yet/ : /todavía no se puede hacer en el sitio/).count(), 0);
  const casillas = proyecto.getByRole("checkbox");
  if (!deEjemplo && !(await casillas.count())) return "proyecto sin lista";
  if (deEjemplo) assert.equal(await casillas.count(), 2, "las casillas de la lista");
  // Sin nada del prompt ni de las citas, y con los enlaces relativos al repo.
  assert.equal(await proyecto.locator(".gufa-cotejo blockquote, .gufa-cotejo pre").count(), 0);
  // Qué hacer con lo marcado se dice una sola vez, después de la última lista (puede haber una por versión del proyecto): lo del
  // archivo o, si no lo trae, lo de la página.
  assert.equal(await proyecto.locator(".gufa-cotejo > ul:last-of-type ~ p").count(), 1);
  const parrafos = await proyecto.locator(".gufa-cotejo > p").allTextContents();
  assert.equal(new Set(parrafos.map((x) => x.trim())).size, parrafos.length, "un párrafo repetido, como la nota después de cada lista");
  for (const a of await proyecto.locator(".gufa-cotejo a").all()) assert.match(await a.getAttribute("href"), /^https:/);
  const antes = await page.evaluate(() => JSON.stringify(localStorage));
  for (const c of await casillas.all()) await c.press("Space");
  assert.equal(await proyecto.locator("input:checked").count(), await casillas.count());
  assert.equal(await page.evaluate(() => JSON.stringify(localStorage)), antes, "las marcas no se guardan");
  assert.ok(await proyecto.locator("textarea").isVisible());
  const pedidos = api.pedidos.length;
  await proyecto.locator("[data-copiar]").press("Enter");
  await assertTexto(proyecto.locator("[data-copiado]"), en ? /Copied/ : /Copiado/);
  const copiado = await page.evaluate(() => navigator.clipboard.readText());
  assert.equal(copiado, await proyecto.locator("textarea").inputValue());
  assert.ok(copiado.length > 100 && !copiado.includes("```"), "se copia solo el recuadro");
  assert.equal(api.pedidos.length, pedidos, "copiar no envía nada");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "desborde");
  return `${await casillas.count()} casillas y la consigna copiada`;
}

/** La página de la evaluación de una materia: copiar el examinador y las casillas guardadas. */
async function probarEvaluarte(page) {
  const hecho = [];
  const raiz = page.locator("#evaluarte");
  const { ambito, materia } = await raiz.evaluate((el) => ({ ambito: el.dataset.ambito, materia: el.dataset.materia }));
  if (await page.locator("#examinador-copiar").count()) {
    // El texto del examen va cerrado: una línea lo presenta y se abre para copiarlo.
    await page.locator("#examinador summary").click();
    await page.locator("#examinador-copiar").click();
    await assertTexto(page.locator("#examinador-estado"), /./);
    const copiado = await page.evaluate(() => navigator.clipboard.readText());
    assert.equal(copiado, await page.locator("#examinador-texto").inputValue(), "lo copiado no es el texto del examinador");
    assert.ok(copiado.length > 100 && !copiado.startsWith("---"), "el examinador se copia sin el frontmatter");
    hecho.push("examinador copiado");
  }
  const clave = (parte) => `gufa:${ambito}:${materia}/evaluacion${parte ? `:${parte}` : ""}`;
  const leer = (k) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "null"), k);
  const { regla = null, casos } = JSON.parse(await raiz.locator("[data-evaluacion-datos]").textContent());

  // Los casos: «Para comparar» oculto hasta anotar la confianza en cada pregunta y decir que respondió.
  const resolverCaso = async (id, preguntas) => {
    const caso = page.locator(`.gufa-caso[data-caso="${id}"]`);
    if (!(await caso.evaluate((d) => d.open))) await caso.locator("summary").click();
    const comparar = caso.locator("[data-comparar]");
    assert.ok(await comparar.isHidden(), `«Para comparar» del caso ${id} se ve antes de responder`);
    await caso.locator("[data-revelar]").click();
    await assertTexto(caso.locator("[data-estado-caso]"), new RegExp(`\\b${preguntas}\\b`));
    assert.ok(await comparar.isHidden(), "se mostró «Para comparar» sin anotar la confianza");
    assert.equal(await caso.locator(".gufa-confianza").getAttribute("aria-invalid"), "true");
    for (let q = 0; q < preguntas; q++) await caso.locator(`input[name="${id}-${q}"][value="${(q % 5) + 1}"]`).check();
    await caso.locator("[data-revelar]").click();
    await comparar.waitFor({ state: "visible" });
    assert.equal(await page.locator("#lista-caso").inputValue(), id, "el intento queda como de ese caso");
    assert.deepEqual((await leer(clave("borrador"))).confianza, Array.from({ length: preguntas }, (_, q) => (q % 5) + 1));
  };

  if (await page.locator("#lista-cotejo").count()) {
    const casillas = page.locator("#lista-cotejo input[data-casilla]");
    const n = await casillas.count();
    assert.ok(n > 0, "la lista no tiene casillas");
    // Cada casilla tiene nombre accesible (el texto de su label) y un campo para la frase, también con nombre.
    assert.ok(((await casillas.first().evaluate((el) => el.closest("label")?.textContent)) ?? "").trim().length > 5, "la casilla no tiene label");
    assert.equal(await page.locator("#lista-cotejo textarea[data-frase]").count(), n, "falta el campo de la frase de alguna casilla");
    assert.ok(((await page.locator("#lista-cotejo textarea[data-frase]").first().evaluate((el) => el.closest("label")?.textContent)) ?? "").trim().length > 5);
    if (regla?.esenciales.length) assert.equal(await page.locator("#lista-cotejo [data-esencial] .gufa-esencial").count(), regla.esenciales.length, "falta marcar algún criterio esencial");

    // La lista de antes (solo las casillas marcadas) pasa al borrador sin perderse.
    await page.evaluate(([k]) => localStorage.setItem(k, "[0]"), [clave("lista")]);
    await page.reload({ waitUntil: "load" });
    assert.ok(await casillas.nth(0).isChecked(), "se perdió la casilla de la lista de antes");
    assert.equal(await leer(clave("lista")), null);

    // Una casilla marcada sin frase no cuenta; escribir la frase la marca. El borrador queda al volver.
    await casillas.nth(n - 1).check();
    await assertTexto(page.locator("#lista-cuenta"), /^0\D/);
    await page.locator(`#lista-cotejo textarea[data-frase="${n - 1}"]`).fill("Mi frase para la última.");
    await assertTexto(page.locator("#lista-cuenta"), new RegExp(`^1\\D+${n}\\b`));
    await page.reload({ waitUntil: "load" });
    assert.ok(await casillas.nth(0).isChecked() && (await casillas.nth(n - 1).isChecked()), "al volver a la página, las casillas no quedaron guardadas");
    assert.equal(await page.locator(`#lista-cotejo textarea[data-frase="${n - 1}"]`).inputValue(), "Mi frase para la última.");
    await page.locator("#lista-vaciar").click();
    assert.equal(await page.locator("#lista-cotejo input[data-casilla]:checked").count(), 0);
    assert.equal(await leer(clave("borrador")), null);

    // Un intento: marcar todo lo de logrado de cada criterio, con frase, y guardarlo.
    const marcarTodo = async () => {
      for (const c of regla?.criterios ?? [{ logrado: [0], destacado: [] }]) for (const i of c.logrado) await page.locator(`#lista-cotejo textarea[data-frase="${i}"]`).fill(`Frase de la casilla ${i + 1}.`);
    };
    const guardarIntento = async () => {
      await page.locator("#lista-guardar").click();
      await page.locator("#lista-resultado").waitFor({ state: "visible" });
      await page.waitForFunction(() => document.querySelector("#lista-guardado")?.textContent?.trim());
    };
    const sinCasos = casos.length === 0;
    if (sinCasos) {
      await marcarTodo();
      await guardarIntento();
      const [i] = (await leer(clave("intentos"))).intentos;
      assert.equal(i.caso, "practica");
      hecho.push(`${n} casillas con su frase, un intento de práctica guardado`);
    } else {
      const [primero] = casos.filter((c) => !c.de);
      const variante = casos.find((c) => c.de === primero.id);
      await page.locator("#lista-guardar").click();
      await assertTexto(page.locator("#lista-guardado"), /./);
      await resolverCaso(primero.id, primero.preguntas);
      await marcarTodo();
      await guardarIntento();
      await assertTexto(page.locator("#lista-guardado"), /navegador|browser/);
      const [i] = (await leer(clave("intentos"))).intentos;
      assert.equal(i.caso, primero.id);
      assert.equal(i.confianza.length, primero.preguntas);
      assert.ok(Object.values(i.casillas).every((f) => /^Frase de la casilla/.test(f)));
      assert.equal(await page.locator("#lista-niveles tr").count(), regla.criterios.length);
      assert.equal(await page.locator("#lista-cotejo input[data-casilla]:checked").count(), 0, "guardar deja la lista vacía para otro intento");
      // Falta la variante, en otro día: el intento de recién pasa a ser de ayer.
      await page.evaluate(([k]) => {
        const v = JSON.parse(localStorage.getItem(k));
        v.intentos[0].fecha = new Date(Date.now() - 86_400_000).toISOString();
        localStorage.setItem(k, JSON.stringify(v));
      }, [clave("intentos")]);
      if (regla.verdaderoFalso) {
        await assertTexto(page.locator("#evaluarte-estado"), /./);
        assert.equal(await page.locator("#evaluarte-estado").evaluate((el) => el.classList.contains("ok")), false);
        // Lo que falta va en una lista, con un enlace a cada cosa: la prueba de la materia, a su página.
        const faltan = await page.locator("#evaluarte-estado li a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
        assert.ok(faltan.length > 0 && faltan.some((h) => conVerdaderoFalso.includes(h)), `lo que falta no lleva a la prueba de la materia: ${faltan}`);
        // Los desafíos son para practicar: nunca faltan.
        assert.ok(!faltan.some((h) => h.includes("/desafios/")), `pide un desafío para aprobar: ${faltan}`);
      }

      // La variante, hoy.
      await page.reload({ waitUntil: "load" });
      await resolverCaso(variante.id, variante.preguntas);
      await marcarTodo();
      await guardarIntento();
      const intentos = (await leer(clave("intentos"))).intentos;
      assert.equal(intentos.length, 2);
      assert.equal(intentos[1].caso, variante.id);
      assert.ok(intentos[1].id && intentos[1].fecha);
      await assertTexto(page.locator("#lista-intentos"), new RegExp(`${variante.id}[\\s\\S]*${primero.id}`));

      // Con el verdadero o falso aprobado, cuenta como aprobada para vos, acá y en Mi avance.
      if (regla.verdaderoFalso) {
        // Con qué cubría y de qué versión es, como lo guarda la prueba: sin eso, en un tramo con versiones pudo ser de otra, que cubría menos.
        const version = regla.posiciones?.versiones.at(-1).version;
        await page.evaluate(([k, mas]) => localStorage.setItem(k, JSON.stringify({ intentos: [{ fecha: new Date().toISOString(), puntaje: 20, total: 20, aprueba: 16, aprobado: true, ...mas }] })), [clave(), { cubre: regla.clases?.length ? regla.clases : "todo", ...(version ? { version } : {}) }]);
      }
      await page.reload({ waitUntil: "load" });
      // Aunque tenga desafíos sin marcar: no cuentan para aprobar.
      assert.equal(await leer(`gufa:${ambito}:${materia}/desafios`), null, "se prueba sin desafíos marcados");
      {
        await page.waitForFunction(() => document.querySelector("#evaluarte-estado.ok"));
        const prefijo = new URL(page.url()).pathname.startsWith("/en/") ? "/en" : "";
        await page.goto(`${base}${prefijo}/mi-avance/`, { waitUntil: "load" });
        await page.locator(".gufa-avance-carrera a.gufa-cuadro:not(.cargando)").first().waitFor({ timeout: 5000 });
        const { planes } = datosDeMiAvance(prefijo);
        const enMapa = async () =>
          page.evaluate(
            ([materia, ambito, planes]) => {
              return [...document.querySelectorAll(".gufa-avance-carrera")]
                .filter((s) => planes[s.dataset.carrera].some((m) => m.id === materia && m.ambito === ambito))
                .map((s) => ({
                  plan: planes[s.dataset.carrera].find((m) => m.id === materia),
                  carrera: s.dataset.carrera,
                  clases: s.querySelector(`.gufa-cuadro[data-id="${materia}"]`)?.className ?? "",
                  estado: s.querySelector(`li[data-id="${materia}"] [data-estado]`)?.textContent ?? "",
                }));
            },
            [materia, ambito, planes],
          );
        const vistas = await enMapa();
        assert.ok(vistas.length > 0, `Mi avance no muestra ${materia}`);
        // El tramo y las clases salen del plan de la materia (los datos de Mi avance), no de suponerlos: si la evaluación cubre solo
        // algunas clases (evaluacion.clases), la regla aprueba esas, y la materia entera cuando además están terminadas
        // las demás del programa que no son para profundizar. Las publicadas fuera del tramo se dan por terminadas como lo deja la clase (sus pasos en
        // gufa:<ámbito>:<clase>); si alguna del programa no está publicada, la materia no puede estar aprobada todavía.
        const { plan } = vistas[0];
        const { tramo, resto, sinPublicar } = restoDelTramo(plan);
        const restoPublicado = sinPublicar === 0;
        const claves = resto.map((c) => `gufa:${ambito}:${c.id}`);
        const antes = await page.evaluate((ks) => ks.map((k) => localStorage.getItem(k)), claves);
        if (resto.length) {
          await page.evaluate(
            (lista) => {
              for (const { clave, pasos } of lista)
                localStorage.setItem(clave, JSON.stringify({ completos: Array.from({ length: pasos }, (_, i) => `paso-${i + 1}`), fechas: {}, entregas: {}, autoev: {} }));
            },
            resto.map((c, i) => ({ clave: claves[i], pasos: c.pasos })),
          );
          await page.reload({ waitUntil: "load" });
          await page.locator(".gufa-avance-carrera a.gufa-cuadro:not(.cargando)").first().waitFor({ timeout: 5000 });
        }
        const idiomaPagina = await page.evaluate(() => document.documentElement.lang);
        const leerTextos = (i) => JSON.parse(readFileSync(join(raizRepo, "site/src/textos", `${i}.json`), "utf8"));
        const tr = crearTraductor(idiomaPagina, leerTextos(idiomaPagina), leerTextos("es"));
        for (const { carrera, clases, estado } of await enMapa()) {
          if (restoPublicado) assert.match(clases, /\baprobada\b/, `Mi avance no muestra ${materia} aprobada para vos: «${clases}»`);
          else {
            assert.match(clases, /\ben-curso\b/, `con clases del programa sin publicar, ${materia} no puede estar aprobada: «${clases}»`);
            // Las publicadas de afuera están terminadas: faltan solo las que no se publicaron, sin las de profundizar.
            assert.ok(estado.includes(`${tr("avance.tramo.faltaSinPublicar", { n: sinPublicar })} ${tr("avance.tramo.nadaPendiente")}`), `Mi avance no dice que faltan ${sinPublicar} clases sin publicar de ${materia}: «${estado}»`);
            // Las correlativas, después de la cuenta y con el título de cada una, en el orden del plan: acá no se aprobó ninguna.
            const piden = correlativasDe(planes[carrera], materia);
            if (piden.length > 0 && piden.length <= 4) assert.ok(estado.includes(` ${tr("avance.tramo.correlativas", { n: piden.length, lista: piden.join("; ") })}`), `Mi avance no dice en qué se apoya ${materia}: «${estado}»`);
            assert.ok(!/te falta aprobar|still need to pass /i.test(estado), `Mi avance pide las correlativas de ${materia} para aprobarla: «${estado}»`);
          }
          // Primero el estado del tramo y después la evaluación que aprobó, sin repetir «aprobado para vos» sobre las clases.
          if (tramo.length) {
            assert.ok(estado.startsWith(`${tr(`avance.estado.${restoPublicado ? "aprobada" : "en-curso"}`)} · ${textoTramo(tr, "avance.tramo.evaluacion", tramo)}`), `Mi avance no muestra la evaluación aprobada de ${materia}: «${estado}»`);
            assert.ok(!estado.includes(textoTramo(tr, "evaluarte.tramo.aprobada", tramo)), `Mi avance repite el texto de Evaluarte en ${materia}: «${estado}»`);
          }
        }
        assert.ok((await page.locator(".gufa-avance-para-vos").textContent()).trim().length > 20, "falta la línea que explica «aprobada para vos»");
        // Lo que se marcó para esta prueba se deja como estaba.
        await page.evaluate(
          ([ks, vs]) => ks.forEach((k, i) => (vs[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, vs[i]))),
          [claves, antes],
        );
        const queAprobo = tramo.length
          ? `${textoTramo(tr, "avance.tramo.evaluacion", tramo)} ${restoPublicado ? `Con las otras ${resto.length} clases terminadas: materia aprobada` : "La materia, en curso (hay clases del programa sin publicar)"}`
          : "aprobada para vos";
        hecho.push(`casos ${primero.id} y ${variante.id} en días distintos${plan.desafios?.length ? `, con ${plan.desafios.length} desafío(s) sin marcar` : ""}, en Mi avance: ${queAprobo}`);
      }
      await page.goBack({ waitUntil: "load" });
    }
  }
  const link = page.locator(".gufa-vf-link a.gufa-boton").first();
  if (await link.count()) {
    const href = (await link.getAttribute("href")).split("?")[0];
    assert.ok(conVerdaderoFalso.includes(href), `el link a la prueba de la materia (${href}) no lleva a una página del sitio`);
    hecho.push("link a la prueba de la materia");
  }
  // La evaluación estaba en la página de la materia: un enlace viejo a un caso lleva a esta página, con el caso abierto.
  const materiaHref = await page.locator("main p a").first().getAttribute("href");
  const caso = await page.locator("details.gufa-caso").first().getAttribute("data-caso").catch(() => null);
  if (caso) {
    const aqui = new URL(page.url());
    await page.goto(new URL(`${materiaHref}#caso-${caso}`, aqui).href, { waitUntil: "load" });
    await page.waitForURL((u) => u.pathname === aqui.pathname && u.hash === `#caso-${caso}`, { timeout: 5000 });
    await page.locator(`details#caso-${caso}[open]`).waitFor({ timeout: 5000 });
    hecho.push("enlace viejo a un caso redirigido");
  }
  return hecho.join(", ");
}

/**
 * El verdadero o falso. Si el tramo todavía no tiene todas las clases que cubre, la página ofrece dos pruebas: la de lo que
 * ya se enseñó y, con ?completa, la entera. Se prueban las dos.
 */
async function probarVerdaderoFalso(page) {
  const { parcial, hecho } = await probarIntentosVf(page);
  if (!parcial) return hecho;
  await page.evaluate(() => localStorage.clear());
  await page.goto(new URL("?completa", page.url()).href, { waitUntil: "load" });
  const completa = await probarIntentosVf(page);
  assert.equal(completa.parcial, false);
  return `lo que ya se enseñó: ${hecho}; completa: ${completa.hecho}`;
}

/**
 * Ninguna afirmación del banco, toque o no en el sorteo, se sale de su tarjeta ni corre la página de costado en el celular,
 * con su explicación a la vista. Primero con sus textos y después con una palabra sin espacios más larga que el renglón, por
 * si el contenido de hoy no trae ninguna. El texto se ve entero: nada lo recorta.
 */
async function probarVfSinDesborde(page) {
  await page.locator("#vf.listo").waitFor({ state: "attached" });
  const cuantas = await page.evaluate(() => {
    const todas = document.querySelectorAll(".gufa-vf-afirmacion");
    for (const li of todas) for (const el of [li, li.querySelector(".gufa-devolucion")]) el.hidden = false;
    return todas.length;
  });
  assert.ok(cuantas > 0, "la prueba no tiene afirmaciones");
  const medir = async (cuando) => {
    for (const width of [320, 390, 430]) {
      await page.setViewportSize({ width, height: 844 });
      const { pagina, salidas, recortes, bajas } = await page.evaluate(() => {
        const raiz = document.documentElement;
        const lis = [...document.querySelectorAll(".gufa-vf-afirmacion")];
        const partes = lis.flatMap((li) => [li, ...li.querySelectorAll("fieldset, legend, legend span:not(:empty), .gufa-opciones, .gufa-devolucion")]);
        return {
          pagina: [raiz.scrollWidth, raiz.clientWidth],
          salidas: lis.filter((li) => li.scrollWidth !== li.clientWidth).map((li) => `${li.dataset.id} (${li.scrollWidth} en ${li.clientWidth} px)`),
          recortes: partes.filter((el) => getComputedStyle(el).overflowX !== "visible").map((el) => `${el.localName}.${el.className}`),
          bajas: lis.flatMap((li) => [...li.querySelectorAll("label")]).filter((x) => x.getBoundingClientRect().height < 44).length,
        };
      });
      assert.deepEqual(salidas, [], `a ${width} px, ${cuando}, hay afirmaciones que se salen de su tarjeta`);
      assert.equal(pagina[0], pagina[1], `a ${width} px, ${cuando}, la página se corre de costado`);
      assert.deepEqual(recortes, [], `a ${width} px, ${cuando}, algo recorta el texto en vez de acomodarlo`);
      assert.equal(bajas, 0, `a ${width} px, ${cuando}, hay opciones de menos de 44 px de alto`);
    }
  };
  await medir("con sus textos");
  await page.evaluate(() => {
    const larga = "CapabilityBoundingSet=CAP_NET_BIND_SERVICE_".repeat(2);
    const [conCodigo, sinCodigo] = document.querySelectorAll(".gufa-vf-afirmacion legend > span:last-child");
    conCodigo.innerHTML = `Antes <code>${larga}</code> y después.`;
    sinCodigo.textContent = `Antes https://ejemplo.example/${larga} y después.`;
  });
  await medir("con una palabra larga");
  return `${cuantas} afirmaciones a 320, 390 y 430 px`;
}

/**
 * El resultado de la prueba tampoco corre la página de costado en el celular, con todo mal (cada criterio flojo y sus clases
 * para repasar), todo bien y mezclado: ninguna celda se sale ni se recorta, y sigue siendo una tabla para el lector de pantalla.
 * Los enlaces de qué repasar se tocan en 44 px o más en cada renglón que ocupan, sin pisarse entre ellos.
 */
async function probarResultadoSinDesborde(page) {
  let filas = 0;
  let enlaces = 0;
  for (const como of ["todo mal", "todo bien", "mezclado"]) {
    await corregirTodo(page, page.url(), como);
    filas = await page.locator("#vf-criterios tr").count();
    assert.equal(await page.locator("#vf-resultado").getByRole("rowheader").count(), filas, `${como}: la tabla no dice sus filas`);
    assert.equal(await page.locator("#vf-resultado").getByRole("columnheader").count(), 3, `${como}: la tabla no dice sus columnas`);
    for (const width of [320, 390, 430]) {
      await page.setViewportSize({ width, height: 844 });
      const cuantos = await medirResultado(page, `a ${width} px, con ${como}`);
      if (como === "todo mal") enlaces = cuantos;
    }
  }
  await estanTodos(page, enlaces);
  return `resultado con todo mal, todo bien y mezclado: ${filas} criterios y ${enlaces} enlaces para repasar a 320, 390 y 430 px`;
}

/** Abre la prueba, contesta todas las afirmaciones del intento («todo mal», «todo bien» o «mezclado») y la corrige. */
async function corregirTodo(page, url, como) {
  await page.goto(url, { waitUntil: "load" });
  await page.locator("#vf.listo").waitFor({ state: "attached" });
  await page.evaluate((como) => {
    for (const [i, li] of document.querySelectorAll(".gufa-vf-afirmacion:not([hidden])").entries()) {
      const bien = Number(li.dataset.correcta);
      const opcion = como === "todo mal" ? 1 - bien : como === "todo bien" ? bien : [bien, 1 - bien, 2][i % 3]; // 2: «No sé»
      li.querySelector(`input[value="${opcion}"]`).click();
    }
  }, como);
  await page.locator("#vf-corregir").click();
  await page.locator("#vf-resultado").waitFor({ state: "visible" });
}

/** El resultado entra en la página, nada se recorta y cada enlace de qué repasar se toca en 44 px o más, a 2,5 px o más del de otro renglón: más cerca, un toque en el borde puede abrir ese. Dice cuántos hay. */
async function medirResultado(page, cuando) {
  const { pagina, salidas, recortes, cuantos, bajos, pisados } = await page.evaluate(() => {
    const raiz = document.documentElement;
    const zonas = [...document.querySelectorAll("#vf-criterios .gufa-vf-repasar a")].flatMap((a) => [...a.getClientRects()].map((r) => ({ a, r })));
    const sePisan = (p, q) => p.a !== q.a && p.r.left < q.r.right && q.r.left < p.r.right && p.r.top < q.r.bottom + 2.5 && q.r.top < p.r.bottom + 2.5;
    const resultado = document.querySelector("#vf-resultado");
    const estilo = getComputedStyle(resultado);
    const tope = resultado.getBoundingClientRect().right - parseFloat(estilo.paddingRight) + 0.5;
    const todo = [resultado, ...resultado.querySelectorAll("*")].filter((el) => el.getClientRects().length);
    return {
      pagina: [raiz.scrollWidth, raiz.clientWidth],
      salidas: todo.slice(1).filter((el) => el.getBoundingClientRect().right > tope).map((el) => `${el.localName}: ${el.textContent.trim().slice(0, 40)}`),
      recortes: todo.filter((el) => getComputedStyle(el).overflowX !== "visible").map((el) => el.localName),
      cuantos: new Set(zonas.map((z) => z.a)).size,
      bajos: zonas.filter((z) => z.r.height < 44).map((z) => `${z.a.textContent} (${Math.round(z.r.height)} px)`),
      pisados: zonas.filter((p, i) => zonas.slice(i + 1).some((q) => sePisan(p, q))).map((z) => z.a.textContent),
    };
  });
  assert.equal(pagina[0], pagina[1], `${cuando}, el resultado corre la página de costado`);
  assert.deepEqual(salidas, [], `${cuando}, algo se sale del resultado`);
  assert.deepEqual(recortes, [], `${cuando}, algo recorta el texto en vez de acomodarlo`);
  assert.deepEqual(bajos, [], `${cuando}, hay enlaces de qué repasar de menos de 44 px de alto`);
  assert.deepEqual(pisados, [], `${cuando}, hay enlaces de qué repasar que se pisan o quedan a menos de 2,5 px`);
  return cuantos;
}

/** Con todo mal, cada criterio enlaza sus clases ya escritas. */
async function estanTodos(page, enlaces) {
  const escritas = await page.locator("#vf").evaluate((el) => JSON.parse(el.dataset.criterios).flatMap((c) => c.repasar).filter((c) => c.href).length);
  assert.ok(enlaces >= escritas, `con todo mal, hay ${enlaces} enlaces para repasar y ${escritas} clases escritas`);
}

/**
 * Los enlaces de qué repasar en un celular (320, 390 y 430 px) y, a 768, 840 y 1280 px, en una tableta y en una compu con
 * pantalla táctil y mouse: 44 px o más, sin pisarse ni correr la página, con el foco a la vista, y un toque en cada borde abre ese
 * enlace y no el de al lado. Con las tres columnas, las otras dos se alinean con su primer renglón. En una compu que solo tiene
 * mouse, con esos mismos anchos, miden lo de siempre.
 */
async function probarRepasarTactil(ruta) {
  // Lo que miden sin el ajuste. Si el diseño cambia a propósito también con mouse, cambian acá.
  const soloMouse = { alto: 21, relleno: "0px", renglon: "26.86px", rellenoCelda: "7.2px", alineadas: "top" };
  // El segundo Chromium dice que tiene dedo y mouse, y que el principal es el mouse: any-pointer da coarse y pointer, fine.
  const hibrido = await chromium.launch({ args: ["--blink-settings=availablePointerTypes=6,primaryPointerType=4"] });
  try {
    let enlaces = 0;
    for (const [equipo, motor, opciones, principal, alguno, anchos] of [
      ["celular", navegador, { hasTouch: true }, true, true, [320, 390, 430]],
      ["tableta", navegador, { hasTouch: true }, true, true, [768, 840, 1280]],
      ["compu con pantalla táctil", hibrido, {}, false, true, [768, 840, 1280]],
      ["compu con mouse", navegador, {}, false, false, [768, 840, 1280]],
    ]) {
      const contexto = await motor.newContext({ viewport: { width: anchos[0], height: 900 }, ...opciones });
      try {
        await contexto.route("**/*", apiFalsa().atender);
        const page = await contexto.newPage();
        page.setDefaultTimeout(10_000);
        await corregirTodo(page, base + ruta, "todo mal");
        assert.deepEqual(await page.evaluate(() => ["(pointer: coarse)", "(any-pointer: coarse)"].map((m) => matchMedia(m).matches)), [principal, alguno], `${equipo}: el navegador no dice ese puntero`);
        for (const width of anchos) {
          await page.setViewportSize({ width, height: 900 });
          const medidas = await page.locator("#vf-criterios .gufa-vf-repasar a").evaluateAll((as) => as.map((a) => {
            const enlace = getComputedStyle(a), celda = getComputedStyle(a.closest("td"));
            const alineadas = [...new Set([...a.closest("tr").cells].map((c) => getComputedStyle(c).verticalAlign))].join(" ");
            return { alto: Math.round(a.getClientRects()[0].height), relleno: enlace.paddingBlock, renglon: enlace.lineHeight, rellenoCelda: celda.paddingBlock, alineadas };
          }));
          if (!alguno) {
            for (const m of medidas) assert.deepEqual(m, soloMouse, `${equipo}, a ${width} px, cambian los enlaces de qué repasar`);
            continue;
          }
          if (width > 640) for (const m of medidas) assert.equal(m.alineadas, "baseline", `${equipo}, a ${width} px, las columnas no se alinean con el primer renglón de los enlaces`);
          enlaces = await medirResultado(page, `${equipo}, a ${width} px`);
          await estanTodos(page, enlaces);
          await probarBordes(page, `${equipo}, a ${width} px`, principal);
        }
      } finally {
        await contexto.close();
      }
    }
    console.log(`ok ${ruta} (${enlaces} enlaces para repasar con el dedo a 320, 390, 430, 768, 840 y 1280 px, también con mouse; solo con mouse, como siempre)`);
  } catch (e) {
    fallas.push(ruta);
    console.error(`FALLA ${ruta}: ${e.message}`);
  } finally {
    await hibrido.close();
  }
}

/** Toca (o, sin eso, apunta) cerca de las cuatro esquinas de cada renglón de los enlaces de qué repasar: responde ese enlace. Y con el teclado, el foco se ve. */
async function probarBordes(page, cuando, tocar) {
  const enlaces = page.locator("#vf-criterios .gufa-vf-repasar a");
  await page.evaluate(() => {
    window.tocados = [];
    document.querySelector("#vf-criterios").onclick = (ev) => {
      ev.preventDefault();
      window.tocados.push(ev.target.closest("a")?.href ?? "nada");
    };
  });
  // Tocar es lento: con el dedo, la fila con más enlaces, que es donde están pegados; las demás, por lo que hay en cada punto.
  const masLarga = await page.evaluate(() => {
    const filas = [...document.querySelectorAll("#vf-criterios tr")].map((tr) => tr.querySelectorAll(".gufa-vf-repasar a").length);
    return filas.indexOf(Math.max(...filas));
  });
  for (const [i, enlace] of (await enlaces.all()).entries()) {
    await enlace.scrollIntoViewIfNeeded();
    const { puntos, href, fila } = await enlace.evaluate((a) => {
      const puntos = [...a.getClientRects()].flatMap((r) => [r.left + 1.5, r.right - 1.5].flatMap((x) => [r.top + 1.5, r.bottom - 1.5].map((y) => ({ x, y, bien: document.elementFromPoint(x, y)?.closest("a") === a }))));
      return { puntos, href: a.href, fila: a.closest("tr").rowIndex - 1 };
    });
    assert.ok(puntos.every((p) => p.bien), `${cuando}, un borde del enlace ${i + 1} no es de ese enlace`);
    if (!tocar || fila !== masLarga) continue;
    for (const { x, y } of puntos) {
      await page.touchscreen.tap(x, y);
      assert.equal(await page.evaluate(() => window.tocados.pop()), href, `${cuando}, un toque en el borde del enlace ${i + 1} abre otra cosa`);
    }
  }
  if (!(await enlaces.count())) return;
  await page.locator("#vf-resultado").focus();
  await page.keyboard.press("Tab");
  const foco = await enlaces.first().evaluate((a) => ({ es: document.activeElement === a, ancho: parseFloat(getComputedStyle(a).outlineWidth), estilo: getComputedStyle(a).outlineStyle }));
  assert.ok(foco.es && foco.ancho >= 3 && foco.estilo !== "none", `${cuando}, el foco no se ve en el primer enlace para repasar`);
}

/**
 * Los criterios que la prueba tiene que dejar afuera, sin creerle a la página: salen del plan del tramo que lleva Mi avance
 * (qué clases cubre la evaluación y cuáles están escritas). Con todas o ninguna escrita la prueba es una sola, la completa;
 * si no, queda afuera cada criterio sin clases o con alguna sin escribir. Es la regla de site/src/lib/cobertura.ts.
 */
function fueraDeLaPrueba(page, { ambito, materia, criterios }) {
  const prefijo = new URL(page.url()).pathname.startsWith("/en/") ? "en" : "";
  const plan = Object.values(datosDeMiAvance(prefijo).planes).flat().find((m) => m.ambito === ambito && m.id === materia);
  const escritas = new Set(plan.clases.map((c) => c.numero));
  const tramo = [...new Set(plan.evaluacion?.clases ?? [])];
  const cubiertas = tramo.length || plan.clasesEnPrograma;
  const deEsas = tramo.length ? tramo.filter((n) => escritas.has(n)).length : escritas.size;
  if (deEsas === 0 || deEsas >= cubiertas) return [];
  return criterios.filter((c) => !c.clases.length || c.clases.some((n) => !escritas.has(n))).map((c) => c.prefijo);
}

/**
 * Los datos de Mi avance («», «en» o «/en»), leídos del sitio armado: la página dice en qué archivos están
 * (site/src/lib/datos-avance.ts). Ningún texto de adentro del <script> puede traer un «<» sin escapar, y ni la lista de
 * archivos ni un archivo pueden volver a crecer con el contenido.
 */
function datosDeMiAvance(prefijo) {
  const html = readFileSync(join(DIST, prefijo, "mi-avance/index.html"), "utf8");
  const [, json] = /<script[^>]* data-avance-datos[^>]*>([^]*?)<\/script>/.exec(html);
  assert.ok(!json.includes("<"), `los datos de ${prefijo}/mi-avance/ no van escapados`);
  const { trozos } = JSON.parse(json);
  return juntarDatos(
    trozos.map((url) => {
      assert.match(url, /^\/medios\/avance\/[0-9a-f]{16}\.json$/, "la dirección de un archivo de datos no lleva nada más que su huella");
      const texto = readFileSync(join(DIST, url), "utf8");
      assert.ok(Buffer.byteLength(texto) <= TOPE_TROZO_KB * 1024, `${url} pasa los ${TOPE_TROZO_KB} KB`);
      return JSON.parse(texto);
    }),
  );
}

/**
 * Mi avance con lo guardado de antes: lo de una versión anterior del sitio (también con las claves viejas,
 * gufa:<clase>) se lee igual. Los pedidos de datos son los mismos con avance y sin avance, y no llevan nada de quien
 * estudia. Y si un archivo de datos no llega: lo dice en un role="alert", no dibuja progreso en cero, no toca lo
 * guardado, la llave sigue a mano y «Probar de nuevo» lo dibuja.
 */
async function probarDatosDeMiAvance(prefijo) {
  const nombre = `${prefijo}/mi-avance/ datos`;
  const api = apiFalsa();
  const errores = [];
  try {
    const { catalogo, planes } = datosDeMiAvance(prefijo);
    // La primera y otra que antes se guardaba con el camino (un tramo que pasó a ser común), las dos con su clave vieja.
    const elegidas = [catalogo.find((c) => !c.antes), catalogo.find((c) => c.antes)].filter(Boolean);
    assert.ok(elegidas.length, "no hay clases en el catálogo");
    const paso = (id) => ({ completos: [id], fechas: { [id]: "2026-11-02T12:00:00.000Z" }, entregas: { [id]: "lo mío" }, autoev: {} });
    const claves = elegidas.map((c) => (c.antes ? `gufa:${c.antes}:${c.clase}` : `gufa:${c.clase}`));
    const guardado = Object.fromEntries(claves.map((k, i) => [k, JSON.stringify(paso(`paso-${i + 1}`))]));
    const leer = (page) => page.evaluate(() => Object.fromEntries(Object.entries({ ...localStorage }).filter(([k]) => k.startsWith("gufa:")).sort()));
    const visita = async (conAvance, alAbrir) => {
      const { contexto, page } = await abrirConApi(api, errores);
      try {
        await page.goto(`${base}/`, { waitUntil: "load" });
        if (conAvance) await page.evaluate((g) => Object.entries(g).forEach(([k, v]) => localStorage.setItem(k, v)), guardado);
        const pedidos = [];
        page.on("request", (r) => pedidos.push(`${r.method()} ${r.url()} ${r.postData() ?? ""}`));
        await alAbrir(page);
        // Todos, también los repetidos: pedir algo de más solo con avance ya lo delata.
        return pedidos.sort();
      } finally {
        await contexto.close();
      }
    };
    const dibujada = (page) => page.locator(".gufa-avance-carrera a.gufa-cuadro:not(.cargando)").first().waitFor({ timeout: 5000 });
    const conLoGuardado = async (page) => {
      await dibujada(page);
      const pintadas = await page.locator(".gufa-avance-carrera a.gufa-cuadro.en-curso, .gufa-avance-carrera a.gufa-cuadro.aprobada").evaluateAll((xs) => xs.map((x) => x.dataset.id));
      for (const c of elegidas) assert.ok(pintadas.includes(c.clase.split("/")[0]), `${c.clase} no aparece empezada`);
      const ahora = await leer(page);
      assert.deepEqual(Object.values(ahora).sort(), Object.values(guardado).sort(), "lo guardado cambió");
      elegidas.forEach((c, i) => assert.equal(ahora[`gufa:${c.ambito}:${c.clase}`], guardado[claves[i]], `${claves[i]} no pasó a la clave nueva`));
    };

    const sin = await visita(false, async (page) => {
      await page.goto(`${base}${prefijo}/mi-avance/`, { waitUntil: "load" });
      await dibujada(page);
    });
    const con = await visita(true, async (page) => {
      await page.goto(`${base}${prefijo}/mi-avance/`, { waitUntil: "load" });
      await conLoGuardado(page);
    });
    const deDatos = sin.filter((x) => x.includes("/medios/avance/"));
    assert.ok(deDatos.length > 0, "no pidió ningún archivo de datos");
    assert.equal(new Set(deDatos).size, deDatos.length, "pide dos veces un archivo de datos");
    assert.deepEqual(con, sin, "los pedidos cambian según el avance");
    const erroresAntes = errores.length;
    const trozo = new URL(deDatos.at(-1).split(" ")[1]).pathname;

    // Mientras llegan, quien ya empezó no lee que no completó nada.
    await visita(true, async (page) => {
      let soltar;
      const espera = new Promise((ok) => (soltar = ok));
      await page.setViewportSize({ width: 390, height: 844 });
      await page.route("**/medios/avance/**", (r) => espera.then(() => r.continue()));
      await page.goto(`${base}${prefijo}/mi-avance/`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(300);
      const arriba = page.locator("#avance-seguir-texto");
      const empezar = await arriba.getAttribute("data-empezar");
      assert.ok(empezar && (await arriba.textContent()) !== empezar, "mientras carga, dice que no completó ningún paso");
      assert.ok(await page.locator("#avance-seguir").isHidden(), "mientras carga, ofrece empezar");
      // Con la letra que haya: la fuente llega después de pintar y puede cambiar en cuántos renglones entra.
      for (const letra of [null, "0.12em"]) {
        if (letra) await page.addStyleTag({ content: `#avance-seguir-texto, #avance-seguir-texto ~ p { letter-spacing: ${letra} }` });
        const [alto, antes] = await arriba.evaluate((p) => {
          const otro = p.cloneNode();
          delete otro.dataset.empezar;
          otro.removeAttribute("style");
          otro.textContent = p.dataset.empezar;
          p.after(otro);
          const altos = [p.offsetHeight, otro.offsetHeight];
          otro.remove();
          return altos;
        });
        assert.ok(Math.abs(alto - antes) <= 1, `mientras carga, el texto de arriba cambia de alto (${antes} → ${alto} px${letra ? ", con otra letra" : ""}) y corre lo de abajo`);
      }
      soltar();
      await conLoGuardado(page);
      assert.notEqual(await arriba.textContent(), empezar, "con los datos, no dice dónde dejó");
    });

    // La página es de antes de un despliegue y sus archivos ya no están: «Probar de nuevo» trae la nueva.
    await visita(true, async (page) => {
      let nueva = false;
      await page.route(`**${trozo}`, (r) => (nueva ? r.continue() : r.fulfill({ status: 404, headers: { "cache-control": "public, max-age=31536000, immutable" }, body: "" })));
      await page.goto(`${base}${prefijo}/mi-avance/`, { waitUntil: "load" });
      const boton = page.locator("[data-sin-datos] button");
      await boton.waitFor({ timeout: 5000 });
      assert.deepEqual(await leer(page), guardado, "con un 404: cambió lo guardado");
      page.on("request", (r) => r.isNavigationRequest() && (nueva = true));
      await Promise.all([page.waitForEvent("load"), boton.click()]);
      await conLoGuardado(page);
    });

    // Un archivo no llega (el último), llega con error, o llega otra cosa (la página de un portal de wifi).
    for (const [como, falla] of [
      ["sin red", (r) => r.abort()],
      ["con un 503", (r) => r.fulfill({ status: 503, body: "" })],
      ["con un JSON vacío", (r) => r.fulfill({ status: 200, contentType: "application/json", body: "{}" })],
      ["con otra página", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><p>wifi</p>" })],
    ]) {
      await visita(true, async (page) => {
        await page.route(`**${trozo}`, falla);
        await page.goto(`${base}${prefijo}/mi-avance/`, { waitUntil: "load" });
        const aviso = page.locator("[data-sin-datos] [role=alert]");
        const boton = aviso.locator("button");
        await boton.waitFor({ state: "visible", timeout: 5000 });
        const nada = async (cuando) => {
          assert.deepEqual(await leer(page), guardado, `${como}, ${cuando}: cambió lo guardado`);
          assert.equal(await page.locator("a.gufa-cuadro:not(.cargando), .gufa-tira [role=gridcell]").count(), 0, `${como}, ${cuando}: dibujó progreso sin los datos`);
          const estados = await page.locator("[data-total], [data-repaso-estado], [data-demostrado], [data-resumen], .gufa-avance-lista [data-estado]").allTextContents();
          assert.ok(await page.locator("#avance-seguir").isHidden(), `${como}, ${cuando}: ofrece empezar como si no hubiera avance`);
          assert.ok(estados.every((x) => !/\d/.test(x)), `${como}, ${cuando}: muestra un número sin los datos: ${estados.find((x) => /\d/.test(x))}`);
        };
        await nada("al abrir");
        assert.ok(await page.locator("#guardar [data-crear]").isVisible(), `${como}: no se puede guardar el avance`);
        // Otra vez sin suerte: el aviso sigue, con el foco en el botón.
        await boton.focus();
        await page.keyboard.press("Enter");
        await page.waitForFunction(() => document.activeElement?.matches("[data-sin-datos] button:not([aria-disabled])"), null, { timeout: 5000 });
        await nada("al reintentar");
        await page.unroute(`**${trozo}`);
        // Una vez vuelve sola, con la señal; las otras, con el botón.
        if (como === "sin red") await page.evaluate(() => dispatchEvent(new Event("online")));
        else await page.keyboard.press("Enter");
        await conLoGuardado(page);
        assert.ok(await page.locator("#avance-seguir").isVisible(), `${como}: después de cargar no ofrece seguir`);
        assert.equal(await boton.count(), 0, `${como}: el aviso queda después de cargar`);
        assert.ok(await page.evaluate(() => document.activeElement !== document.body), `${como}: se perdió el foco al sacar el aviso`);
      });
    }
    // Los errores de la red provocada se ven en la consola; ningún otro.
    const raros = errores.slice(erroresAntes).filter((e) => !/Failed to load resource|ERR_FAILED/.test(e));
    assert.deepEqual([...errores.slice(0, erroresAntes), ...raros], [], "errores en la consola");
    assert.deepEqual(api.afuera, [], "pidió cosas a otro sitio");
    console.log(`ok ${nombre} (${deDatos.length} archivos para ${catalogo.length} clases y ${Object.keys(planes).length} camino(s), iguales con avance y sin avance; lo guardado antes se lee; sin un archivo, avisa y no toca nada)`);
  } catch (e) {
    fallas.push(nombre);
    console.error(`FALLA ${nombre}: ${e.message}`);
  }
}

/** Una de las dos pruebas: sorteo, corrección, puntaje, explicaciones, otro intento y el resultado guardado. */
async function probarIntentosVf(page) {
  const raiz = page.locator("#vf");
  await page.locator("#vf.listo").waitFor({ state: "attached" });
  const datos = await raiz.evaluate((el) => ({ ...el.dataset, criterios: JSON.parse(el.dataset.criterios) }));
  const minimo = Number(datos.minimoPorCriterio);
  const fuera = JSON.parse(datos.fuera ?? "[]");
  assert.deepEqual(fuera, fueraDeLaPrueba(page, datos), "lo que queda afuera no coincide con las clases escritas");
  const ensenados = datos.criterios.filter((c) => !fuera.includes(c.prefijo));
  const parcial = fuera.length > 0 && ensenados.length > 0 && !new URL(page.url()).searchParams.has("completa");
  const criterios = parcial ? ensenados : datos.criterios;
  // Cuántas afirmaciones de cada criterio: las de la prueba completa o, en la parcial, hasta POR_CRITERIO_PARCIAL de las
  // que haya. Para que alcance, la parcial pide la misma proporción del total.
  const enElBanco = (prefijo) => page.locator(`.gufa-vf-afirmacion[data-criterio="${prefijo}"]`).count();
  const cuantas = {};
  for (const { prefijo } of criterios) cuantas[prefijo] = parcial ? Math.min(POR_CRITERIO_PARCIAL, await enElBanco(prefijo)) : Number(datos.porCriterio);
  const total = Object.values(cuantas).reduce((a, n) => a + n, 0);
  const aprueba = parcial ? (Number(datos.aprueba) * total) / (Number(datos.porCriterio) * datos.criterios.length) : Number(datos.aprueba);
  const requisito = parcial ? datos.requisitoParcial : datos.requisito;
  if (parcial) assert.deepEqual([Number(datos.apruebaParcial), Number(datos.totalParcial)], [aprueba, total], "la parcial no pide la misma proporción que la completa");
  // El requisito es el mismo texto en esta página y en la de la materia, y lo dice con el total y el mínimo por criterio.
  const enPalabras = new Intl.NumberFormat(await page.evaluate(() => document.documentElement.lang), { maximumFractionDigits: 2 }).format(aprueba);
  for (const n of [enPalabras, String(total), String(minimo)]) assert.ok(requisito.includes(n), `el requisito «${requisito}» no dice ${n}`);
  const literal = (x) => new RegExp(x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  await assertTexto(page.locator("#vf-requisito"), literal(requisito));
  {
    const vuelta = page.url();
    await page.goto(new URL(datos.evaluarte, vuelta).href, { waitUntil: "load" });
    assert.equal(await page.locator(".gufa-vf-link").getAttribute("data-requisito"), datos.requisito, "la página de la evaluación dice otro requisito");
    // Con dos pruebas, la de la materia dice lo que pide la parcial y enlaza las dos. Para aprobar vale la completa.
    await assertTexto(page.locator(".gufa-vf-link"), literal(fuera.length && ensenados.length ? datos.requisitoParcial : datos.requisito));
    if (fuera.length && ensenados.length) assert.equal(await page.locator('.gufa-vf-link a[href$="?completa"]').count(), 1, "falta el link a la prueba completa");
    if (await page.locator(".gufa-regla").count()) await assertTexto(page.locator(".gufa-regla"), literal(datos.requisito));
    await page.goto(vuelta, { waitUntil: "load" });
    await page.locator("#vf.listo").waitFor({ state: "attached" });
  }
  const visibles = page.locator(".gufa-vf-afirmacion:not([hidden])");
  const sorteo = async () => {
    const ids = await visibles.evaluateAll((lis) => lis.map((li) => ({ id: li.dataset.id, criterio: li.dataset.criterio, correcta: Number(li.dataset.correcta) })));
    assert.equal(ids.length, total, `el intento muestra ${ids.length} afirmaciones y tendría ${total}`);
    for (const { prefijo } of criterios) assert.equal(ids.filter((x) => x.criterio === prefijo).length, cuantas[prefijo], `del criterio ${prefijo}`);
    return ids;
  };
  const primero = await sorteo();

  // Sin responder todo no corrige: avisa cuántas faltan y lleva a la primera.
  await visibles.nth(0).locator("input[type=radio]").first().check();
  await page.locator("#vf-corregir").click();
  await assertTexto(page.locator("#vf-faltan"), new RegExp(`\\b${total - 1}\\b`));
  assert.ok(await page.locator("#vf-resultado").isHidden(), "corrigió sin responder todo");

  // Todo bien menos una mal y una «No sé»: total − 2 aciertos − 1 error.
  for (const [i, q] of primero.entries()) {
    const k = i === 0 ? 1 - q.correcta : i === 1 ? 2 : q.correcta;
    await page.locator(`.gufa-vf-afirmacion[data-id="${q.id}"] input[value="${k}"]`).check();
  }
  await page.locator("#vf-corregir").click();
  await page.locator("#vf-resultado").waitFor({ state: "visible" });
  const puntaje = total - 3;
  const porCrit = { ...cuantas };
  porCrit[primero[0].criterio] -= 2;
  porCrit[primero[1].criterio] -= 1;
  const flojos = criterios.filter((c) => porCrit[c.prefijo] < minimo);
  const alcanza = puntaje >= aprueba && flojos.length === 0;
  const aprobado = alcanza && !parcial; // la parcial es para practicar: no aprueba
  const t = textosDe(await page.evaluate(() => document.documentElement.lang));
  await assertTexto(page.locator("#vf-puntaje"), literal(tituloResultado(t, { puntaje, total, aprueba, minimoPorCriterio: minimo, alcanza, alcanzaTotal: puntaje >= aprueba, parcial }).titulo));
  assert.equal(await page.locator("#vf-puntaje").evaluate((el, clase) => el.classList.contains(clase), alcanza ? "ok" : "mal"), true, "alcanza o no, según el total y el mínimo por criterio");
  assert.equal(await page.locator("#vf-criterios tr").count(), criterios.length, "falta el puntaje por criterio");
  // Cada criterio flojo lleva su marca y qué repasar: sus clases, con link si están escritas.
  assert.deepEqual(await page.locator("#vf-criterios tr.repasar").evaluateAll((trs) => trs.map((tr) => tr.dataset.criterio)), flojos.map((c) => c.prefijo).sort((a, b) => porCrit[a] - porCrit[b]));
  assert.equal(await page.locator("#vf-flojos").isVisible(), flojos.length > 0 || puntaje < aprueba, "el aviso de qué hacer después no coincide");
  for (const c of flojos) {
    const celda = page.locator(`#vf-criterios tr[data-criterio="${c.prefijo}"] .gufa-vf-repasar`);
    for (const r of c.repasar) {
      await assertTexto(celda, literal(r.texto));
      if (r.href) assert.equal(await celda.locator(`a[href="${r.href}"]`).count(), 1, `falta el link a ${r.href}`);
    }
    if (!c.repasar.length) assert.equal(await celda.locator("a").count(), 1, "sin clases, el link a la materia");
  }
  // La explicación, solo de la errada y de la «No sé»; las acertadas quedan marcadas, sin explicación.
  assert.equal(await page.locator(".gufa-vf-afirmacion:not([hidden]) .gufa-devolucion:not([hidden])").count(), total, "falta la devolución de alguna afirmación");
  const conExplicacion = await page.locator(".gufa-vf-afirmacion:not([hidden]) .gufa-devolucion:not([hidden]) .gufa-explicacion:not([hidden])").evaluateAll((els) => els.map((e) => e.closest("li").dataset.id));
  assert.deepEqual(conExplicacion.sort(), [primero[0].id, primero[1].id].sort(), "la explicación va solo en la errada y en la «No sé»");
  assert.equal(await page.locator(".gufa-vf-afirmacion:not([hidden]) input:not([disabled])").count(), 0, "después de corregir no se puede cambiar la respuesta");
  assert.equal(await page.evaluate(() => document.activeElement?.id), "vf-resultado", "el foco va al resultado");
  const clave = `gufa:${datos.ambito}:${datos.materia}/evaluacion`;
  const local = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "{}"), clave);
  assert.equal(local.intentos?.length, 1, "el intento no quedó guardado en el navegador");
  assert.deepEqual([local.intentos[0].puntaje, local.intentos[0].total, local.intentos[0].aprobado], [puntaje, total, aprobado]);
  assert.equal(!!local.intentos[0].parcial, parcial, "el intento no dice si fue parcial");
  await assertTexto(page.locator("#vf-guardado"), /navegador|browser/);
  await assertTexto(page.locator("#vf-ultimo"), new RegExp(`\\b${puntaje}\\b`));

  // Otro intento: vuelve a sortear, sin respuestas, y el resultado queda en el navegador.
  await page.locator("#vf-resultado [data-accion=otro]").click();
  assert.ok(await page.locator("#vf-resultado").isHidden());
  await sorteo();
  assert.equal(await page.locator(".gufa-vf-afirmacion:not([hidden]) input:checked").count(), 0, "el intento nuevo arranca sin respuestas");
  for (const li of await visibles.all()) await li.locator("input[type=radio]").nth(2).check();
  await page.locator("#vf-corregir").click();
  await assertTexto(page.locator("#vf-puntaje"), literal(enPuntos(t, 0)));
  await page.waitForFunction(() => document.querySelector("#vf-guardado")?.textContent?.trim());
  const intentos = (await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), clave)).intentos;
  assert.equal(intentos.length, 2);
  assert.deepEqual([intentos[1].puntaje, intentos[1].aprobado], [0, false]);
  // Cada intento guarda cómo le fue en cada afirmación, para la cola de repaso.
  const respuestas = (await page.evaluate((k) => JSON.parse(localStorage.getItem(`${k}:respuestas`) ?? "{}"), clave)).respuestas ?? [];
  assert.equal(respuestas.length, 2, "las respuestas de cada intento no quedaron en el navegador");
  assert.deepEqual([respuestas[0].respuestas[primero[0].id], respuestas[0].respuestas[primero[1].id], respuestas[0].respuestas[primero[2].id]], ["mal", "no-se", "bien"]);
  assert.equal(respuestas[1].repaso, false);
  // Todos flojos: el aviso los cuenta (con uno solo, en palabras).
  assert.equal(await page.locator("#vf-flojos").textContent(), t("vf.flojos", { n: criterios.length }));
  const hecho = `${total} afirmaciones, ${[...new Set(Object.values(cuantas))].join(" o ")} por criterio, mínimo ${minimo} en cada uno; ${puntaje} de ${total} con ${flojos.length} flojo(s) y otro intento`;
  return { parcial, hecho };
}

/** El traductor de la interfaz en un idioma. */
function textosDe(idioma) {
  return crearTraductor(idioma, JSON.parse(readFileSync(join(raizRepo, `site/src/textos/${idioma}.json`), "utf8")));
}

/**
 * Lo que el resultado dice del puntaje, en la prueba completa: el título según el caso, la cuenta, qué hacer después y la tabla de
 * menos a más puntos. Con todo bien, todo mal, todo «No sé», una «No sé» en cada criterio, errores repartidos de distinta manera
 * y los errores juntos en un criterio con el total alcanzado. Los textos enteros están en tools/puntaje.test.mjs.
 */
async function probarPuntaje(ruta) {
  const contexto = await navegador.newContext({ viewport: { width: 390, height: 844 } });
  try {
    await contexto.route("**/*", apiFalsa().atender);
    const page = await contexto.newPage();
    page.setDefaultTimeout(10_000);
    // Para el último caso, el total que pide la prueba se baja a lo que queda con esos errores: así se puede dar en cualquier prueba.
    let otroAprueba;
    await page.route(base + ruta, async (r) => {
      const res = await r.fetch();
      const html = await res.text();
      return r.fulfill({ response: res, body: otroAprueba === undefined ? html : html.replace(/ data-aprueba="[^"]*"/, ` data-aprueba="${otroAprueba}"`) });
    });
    const abrir = async () => {
      await page.goto(base + ruta, { waitUntil: "load" });
      await page.locator("#vf.listo").waitFor({ state: "attached" });
      return page.locator("#vf").evaluate((el) => ({ ...el.dataset, criterios: JSON.parse(el.dataset.criterios).map((c) => c.prefijo), idioma: document.documentElement.lang }));
    };
    let datos = await abrir();
    const t = textosDe(datos.idioma);
    const por = Number(datos.porCriterio), min = Number(datos.minimoPorCriterio), total = por * datos.criterios.length;
    const regla = await page.locator("#vf-requisito").textContent();
    assert.equal(regla, textoRegla(t, "vf.reglas.aprueba", { aprueba: Number(datos.aprueba), total, minimoPorCriterio: min }), "la regla para aprobar");
    const juntos = Math.floor((por - min) / 2) + 1; // los errores que dejan flojo a un criterio
    const casos = {
      "todo bien": () => "bien",
      "todo mal": () => "mal",
      "todo «No sé»": () => "nose",
      "una «No sé» por criterio": (c, i) => (i === 0 ? "nose" : "bien"),
      "errores repartidos": (c, i) => (i < (c * 2 + 1) % (por + 1) ? "mal" : "bien"),
      "un criterio flojo y el total alcanza": (c, i) => (c === datos.criterios.length - 1 && i < juntos ? "mal" : "bien"),
    };
    for (const [caso, como] of Object.entries(casos)) {
      if (caso.startsWith("un criterio flojo")) {
        otroAprueba = Math.min(Number(datos.aprueba), total - 2 * juntos);
        datos = await abrir();
        assert.equal(Number(datos.aprueba), otroAprueba);
      }
      const reglas = { aprueba: Number(datos.aprueba), minimoPorCriterio: min, criterios: datos.criterios.map((prefijo) => ({ prefijo })) };
      const preguntas = await page.locator(".gufa-vf-afirmacion:not([hidden])").evaluateAll((lis) => lis.map((li) => ({ id: li.dataset.id, correcta: Number(li.dataset.correcta) })));
      const respuestas = Object.fromEntries(datos.criterios.flatMap((prefijo, c) => preguntas.filter((q) => criterioDe(q.id) === prefijo).map((q, i) => [q.id, { bien: q.correcta, mal: 1 - q.correcta, nose: 2 }[como(c, i)]])));
      await page.evaluate((rs) => { for (const [id, k] of Object.entries(rs)) document.querySelector(`.gufa-vf-afirmacion[data-id="${id}"] input[value="${k}"]`).click(); }, respuestas);
      await page.locator("#vf-corregir").click();
      await page.locator("#vf-resultado").waitFor({ state: "visible" });
      const r = puntuar(preguntas, respuestas), e = evaluar(reglas, r);
      if (caso.startsWith("un criterio flojo")) assert.deepEqual([e.alcanzaTotal, e.aprobado, e.flojos.length], [true, false, 1], "el caso no es el que tiene que ser");
      const dice = await page.evaluate(() => {
        const texto = (sel) => { const el = document.querySelector(sel); return el.checkVisibility() ? el.textContent : ""; };
        return {
          titulo: texto("#vf-puntaje"), sigue: texto("#vf-puntaje-sigue"), detalle: texto("#vf-detalle"), resta: texto("#vf-resta"), despues: texto("#vf-flojos"), nota: texto("#vf-repasar-nota"),
          columna: texto(".gufa-vf-resultado thead th:nth-child(2)"),
          filas: [...document.querySelectorAll("#vf-criterios tr")].map((tr) => [tr.dataset.criterio, tr.cells[1].firstChild.textContent, tr.querySelector(".gufa-vf-cuenta").textContent]),
        };
      });
      assert.deepEqual(dice, {
        ...tituloResultado(t, { ...reglas, total, puntaje: r.puntaje, alcanza: e.aprobado, alcanzaTotal: e.alcanzaTotal, parcial: false }),
        detalle: t("vf.detalle", r),
        resta: r.errores ? t("vf.resta", { ...r, puntaje: numeroVf(t, r.puntaje) }) : "",
        despues: e.flojos.length ? t("vf.flojos", { n: e.flojos.length }) : e.alcanzaTotal ? "" : t("vf.sinFlojos"),
        nota: t("vf.repasarNota", { puntosMin: enPuntos(t, min) }),
        columna: t("vf.puntos"),
        filas: filasPorCriterio(datos.criterios, preguntas, respuestas).map((f) => [f.prefijo, enPuntos(t, f.puntos), t(f.noSe ? "vf.deCriterioNoSe" : "vf.deCriterio", f)]),
      }, caso);
      assert.doesNotMatch(await page.locator("#vf-resultado").innerText(), /-\d/, `${caso}: un puntaje negativo va con «−»`);
      // En letra grande, solo la primera oración.
      const letra = (sel) => page.locator(sel).evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      if (dice.sigue) assert.ok((await letra("#vf-puntaje")) > (await letra("#vf-puntaje-sigue")), `${caso}: lo que sigue al título también va en grande`);
      for (const width of [390, 1280]) {
        await page.setViewportSize({ width, height: 844 });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${caso}: el resultado corre la página a ${width} px`);
      }
      // El intento guarda lo de siempre, con el puntaje como número.
      const ultimo = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).intentos.at(-1), `gufa:${datos.ambito}:${datos.materia}/evaluacion`);
      assert.deepEqual([ultimo.puntaje, ultimo.total, ultimo.aprueba, ultimo.minimo, ultimo.aprobado], [r.puntaje, total, reglas.aprueba, min, e.aprobado], `${caso}: lo guardado`);
      const fecha = new Intl.DateTimeFormat(datos.idioma, { dateStyle: "long" }).format(new Date(ultimo.fecha));
      assert.equal(await page.locator("#vf-ultimo").textContent(), t(e.aprobado ? "vf.ultimo.aprobado" : "vf.ultimo.todaviaNo", { fecha, ...varsPuntaje(t, r.puntaje, total) }), `${caso}: el último intento`);
      await page.locator("#vf-resultado [data-accion=otro]").click();
    }
    console.log(`ok ${ruta} (el puntaje explicado en ${Object.keys(casos).length} casos)`);
  } catch (e) {
    fallas.push(ruta);
    console.error(`FALLA ${ruta}: ${e.message}`);
  } finally {
    await contexto.close();
  }
}

/**
 * El repaso diferido: un error de hace dos días en el verdadero o falso aparece en «Para repasar hoy» de Mi avance, con un
 * enlace que abre un repaso de ese criterio (afirmaciones distintas de la que tuvo mal) que no cuenta como intento.
 */
async function probarRepaso(page) {
  await page.locator("#vf.listo").waitFor({ state: "attached" });
  const datos = await page.locator("#vf").evaluate((el) => ({ ...el.dataset, criterios: JSON.parse(el.dataset.criterios) }));
  const { prefijo, nombre } = datos.criterios[0];
  const delCriterio = await page.locator(`.gufa-vf-afirmacion[data-criterio="${prefijo}"]`).evaluateAll((lis) => lis.map((li) => ({ id: li.dataset.id, correcta: Number(li.dataset.correcta) })));
  const fallada = delCriterio[0].id;
  const clave = `gufa:${datos.ambito}:${datos.materia}/evaluacion`;
  const haceDos = new Date(Date.now() - 2 * 86_400_000).toISOString();
  await page.evaluate(([k, r]) => localStorage.setItem(`${k}:respuestas`, JSON.stringify({ respuestas: [r] })), [clave, { id: "prueba-repaso-0001", fecha: haceDos, repaso: false, respuestas: { [fallada]: "mal" } }]);

  const prefijoIdioma = new URL(page.url()).pathname.startsWith("/en/") ? "/en" : "";
  await page.goto(`${base}${prefijoIdioma}/mi-avance/`, { waitUntil: "load" });
  const enlace = page.locator(`[data-repaso-hoy] a[href*="?repaso=${prefijo}"]`);
  await enlace.waitFor({ timeout: 5000 });
  assert.ok((await enlace.textContent()).includes(nombre), "el enlace al repaso no nombra el criterio");
  // Con −1 en un intento completo quedó flojo (debajo del mínimo por criterio): lo dice, como la corrección.
  assert.equal(await page.locator(`[data-repaso-hoy] li:has(a[href*="?repaso=${prefijo}"]) .gufa-etiqueta`).count(), 1, "el criterio flojo no está marcado");
  assert.ok(await page.locator(".gufa-repaso").evaluate((s) => s.compareDocumentPosition(document.querySelector(".gufa-actividad")) & Node.DOCUMENT_POSITION_FOLLOWING), "«Para repasar hoy» no está arriba");
  await assertTexto(page.locator("[data-demostrado]"), new RegExp(nombre.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  // La tabla de «Lo que demostraste» entra en un celu: ahí cada dato lleva el nombre de su columna.
  const antes = page.viewportSize();
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 800 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Mi avance se desborda a ${width} px con «Lo que demostraste»`);
    assert.match(await page.locator("[data-demostrado] td").first().evaluate((x) => getComputedStyle(x, "::before").content), /\S: /, "falta el nombre de la columna");
  }
  await page.setViewportSize(antes);

  await enlace.click();
  await page.locator("#vf.listo").waitFor({ state: "attached" });
  assert.ok(await page.locator("#vf-repaso").isVisible(), "el repaso no se presenta como tal");
  assert.ok(await page.locator(".gufa-vf-reglas").isHidden());
  const visibles = await page.locator(".gufa-vf-afirmacion:not([hidden])").evaluateAll((lis) => lis.map((li) => ({ id: li.dataset.id, criterio: li.dataset.criterio, correcta: Number(li.dataset.correcta) })));
  assert.equal(visibles.length, Math.min(2, delCriterio.length), "el repaso trae otra cantidad de afirmaciones");
  assert.ok(visibles.every((q) => q.criterio === prefijo), "el repaso trae afirmaciones de otro criterio");
  if (delCriterio.length > 2) assert.ok(!visibles.some((q) => q.id === fallada), "el repaso repite la afirmación que tuvo mal habiendo otras");
  for (const q of visibles) await page.locator(`.gufa-vf-afirmacion[data-id="${q.id}"] input[value="${q.correcta}"]`).check();
  await page.locator("#vf-corregir").click();
  await page.locator("#vf-resultado").waitFor({ state: "visible" });
  await assertTexto(page.locator("#vf-puntaje"), new RegExp(`${visibles.length}\\D+${visibles.length}`));
  await assertTexto(page.locator("#vf-detalle"), /\b7\b/);
  const local = await page.evaluate((k) => ({ intentos: localStorage.getItem(k), respuestas: JSON.parse(localStorage.getItem(`${k}:respuestas`)).respuestas }), clave);
  assert.equal(local.intentos, null, "el repaso se guardó como intento del verdadero o falso");
  assert.equal(local.respuestas.length, 2);
  assert.equal(local.respuestas[1].repaso, true);

  await page.goto(`${base}${prefijoIdioma}/mi-avance/`, { waitUntil: "load" });
  await page.locator("[data-repaso-despues]:not([hidden])").waitFor({ timeout: 5000 });
  assert.equal(await page.locator("[data-repaso-hoy] a").count(), 0, "el repaso hecho sigue para hoy");
  return `repaso de ${prefijo} desde Mi avance: ${visibles.length} afirmación(es) nuevas, vuelve en 7 días`;
}

/** «Pasé las pruebas» en la página de un desafío: marcar, desmarcar y lo que muestra Mi avance. */
async function probarPruebasDesafio(page) {
  const raiz = page.locator("#pruebas-desafio");
  const { ambito, materia, desafio } = await raiz.evaluate((el) => ({ ...el.dataset }));
  const numero = Number(desafio);
  const clave = `gufa:${ambito}:${materia}/desafios`;
  const leer = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "null"), clave);
  const formulario = raiz.locator("[data-marcar]");
  const hecho = raiz.locator("[data-hecho]");
  const salida = "ok 1 - cuenta\nok 2 - intactos";
  assert.ok(await formulario.isVisible() && (await hecho.isHidden()), "arranca sin marcar");
  assert.ok(((await raiz.locator("label[for=prueba-salida]").textContent()) ?? "").trim().length > 5, "el campo de la salida no tiene label");

  // Queda en el navegador, con la salida.
  await raiz.locator("#prueba-salida").fill(salida);
  await formulario.locator("button[type=submit]").click();
  await hecho.waitFor({ state: "visible" });
  assert.ok(await formulario.isHidden());
  await assertTexto(raiz.locator("[data-aviso]"), /navegador|browser/);
  const guardado = await leer();
  assert.deepEqual(guardado.pasadas.map((p) => [p.desafio, p.salida]), [[numero, salida]]);
  await page.reload({ waitUntil: "load" });
  await hecho.waitFor({ state: "visible" });
  assert.equal(await raiz.locator("[data-evidencia] pre").textContent(), salida, "no muestra la salida pegada");

  // Desmarcar.
  await raiz.locator("[data-desmarcar]").click();
  await formulario.waitFor({ state: "visible" });
  // Queda la marca de que se desmarcó, con fecha, para que viaje con la llave (llevar.ts); la prueba ya no está.
  const desmarcado = await leer();
  assert.deepEqual(desmarcado?.pasadas, [], "desmarcar no lo borró del navegador");
  assert.deepEqual(desmarcado?.desmarcadas?.map((d) => d.desafio), [numero], "desmarcar no dejó la marca que viaja a los otros dispositivos");

  // Marcado otra vez, sin salida: Mi avance muestra la materia empezada y el desafío contado.
  await page.reload({ waitUntil: "load" });
  await formulario.locator("button[type=submit]").click();
  await hecho.waitFor({ state: "visible" });
  assert.ok(await raiz.locator("[data-evidencia]").isHidden(), "sin salida pegada no hay nada que mostrar");
  const prefijo = new URL(page.url()).pathname.startsWith("/en/") ? "/en" : "";
  await page.goto(`${base}${prefijo}/mi-avance/`, { waitUntil: "load" });
  await page.locator(".gufa-avance-carrera a.gufa-cuadro:not(.cargando)").first().waitFor({ timeout: 5000 });
  const idioma = await page.evaluate(() => document.documentElement.lang);
  const textos = (i) => JSON.parse(readFileSync(join(raizRepo, "site/src/textos", `${i}.json`), "utf8"));
  const t = crearTraductor(idioma, textos(idioma), textos("es"));
  const enMapa = await page.evaluate(
    ([materia, ambito, planes]) => {
      return [...document.querySelectorAll(".gufa-avance-carrera")]
        .filter((s) => planes[s.dataset.carrera].some((m) => m.id === materia && m.ambito === ambito))
        .map((s) => {
          const m = planes[s.dataset.carrera].find((m) => m.id === materia);
          return { total: m.desafios?.length ?? 0, clases: s.querySelector(`.gufa-cuadro[data-id="${materia}"]`)?.className ?? "", estado: s.querySelector(`li[data-id="${materia}"] [data-estado]`)?.textContent ?? "" };
        });
    },
    [materia, ambito, datosDeMiAvance(prefijo).planes],
  );
  assert.ok(enMapa.length > 0, `Mi avance no muestra ${materia}`);
  for (const { total, clases, estado } of enMapa) {
    assert.match(clases, /\ben-curso\b/, `marcar el desafío no empieza ${materia}: «${clases}»`);
    assert.ok(estado.includes(t("avance.largo.desafios", { n: total, pasados: 1 })), `Mi avance no cuenta el desafío: «${estado}»`);
  }
  return `desafío ${numero} marcado y desmarcado, contado en Mi avance`;
}

// --- Imágenes, fórmulas y diagramas (tools/medios.mjs)

/**
 * Una página con imágenes, fórmulas o diagramas: cada imagen carga desde /medios/img/ con su ancho y alto y carga
 * diferida, las fórmulas tienen la hoja de estilos de KaTeX (y sus fuentes), los diagramas se dibujan como SVG con
 * nombre, y nada de eso pide algo a otro sitio.
 */
async function probarMedios(page, api) {
  // En una clase, el script de la página cierra los pasos que no son el actual (y los tramos lejanos) al arrancar y cada
  // vez que se vuelve a dibujar: se espera a que arranque y, antes de mirar cada cosa, se abre todo lo que la tapa.
  if (await page.locator("#clase").count()) await page.locator(".gufa-paso.actual").first().waitFor({ timeout: 5000 });
  const mostrar = async (loc) => {
    await loc.evaluate((el) => {
      for (let x = el.closest("[hidden]"); x; x = el.closest("[hidden]")) x.hidden = false;
    });
    await loc.scrollIntoViewIfNeeded();
  };
  const imagenes = page.locator('.gufa-md img[src^="/medios/img/"]');
  for (const img of await imagenes.all()) {
    await mostrar(img);
    assert.equal(await img.getAttribute("loading"), "lazy");
    assert.ok(Number(await img.getAttribute("width")) > 0 && Number(await img.getAttribute("height")) > 0, "una imagen sin medidas");
    assert.ok((await img.getAttribute("alt"))?.trim(), "una imagen sin texto alternativo");
    await page.waitForFunction((el) => el.complete && el.naturalWidth > 0, await img.elementHandle(), { timeout: 5000 });
  }
  const formulas = await page.locator(".katex").count();
  if (formulas) {
    const hoja = await page.evaluate(() => [...document.styleSheets].find((s) => s.href?.includes("/medios/katex/"))?.cssRules.length ?? 0);
    assert.ok(hoja > 0, "la página tiene fórmulas y no cargó la hoja de estilos de KaTeX");
    await mostrar(page.locator(".katex").first());
    await page.waitForFunction(() => document.fonts.check('16px "KaTeX_Main"') || document.fonts.check('16px "KaTeX_Math"'), null, { timeout: 5000 });
  }
  const diagramas = page.locator("figure.gufa-diagrama > svg");
  for (const svg of await diagramas.all()) {
    assert.equal(await svg.getAttribute("role"), "img");
    assert.ok((await svg.getAttribute("aria-label"))?.trim(), "un diagrama sin nombre");
    await mostrar(svg);
    const caja = await svg.boundingBox();
    assert.ok(caja && caja.width > 50 && caja.height > 20, "un diagrama que no se ve");
  }
  // En celu la letra de los diagramas no baja de 12 px (la figura se desplaza de costado), y en claro y en oscuro cada
  // texto del diagrama llega a 4,5:1 contra el fondo.
  let contrasteMinimo = Infinity;
  if (await diagramas.count()) {
    await page.setViewportSize({ width: 360, height: 800 });
    const letra = await diagramas.first().evaluate((svg) => {
      const escala = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
      return Math.min(...[...svg.querySelectorAll("text")].map((t) => Number(t.getAttribute("font-size")) * escala));
    });
    assert.ok(letra >= 11.99, `en celu la letra del diagrama se ve a ${letra.toFixed(1)} px`);
    for (const tema of ["light", "dark"]) {
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), tema);
      const ratio = await diagramas.first().evaluate((svg) => {
        const rgb = (c) => {
          const n = c.match(/[\d.]+/g).map(Number);
          return { v: n.slice(0, 3), a: n[3] ?? 1 };
        };
        const lum = ([r, g, b]) => {
          const f = (x) => ((x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
          return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
        };
        let fondo = null;
        for (let el = svg; el && !fondo; el = el.parentElement) {
          const c = rgb(getComputedStyle(el).backgroundColor);
          if (c.a > 0.5) fondo = c.v;
        }
        fondo ??= [255, 255, 255];
        return Math.min(
          ...[...svg.querySelectorAll("text")].map((t) => {
            const [a, b] = [lum(rgb(getComputedStyle(t).fill).v), lum(fondo)];
            return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          }),
        );
      });
      assert.ok(ratio >= 4.5, `en tema ${tema === "light" ? "claro" : "oscuro"} un texto del diagrama tiene contraste ${ratio.toFixed(2)}:1`);
      contrasteMinimo = Math.min(contrasteMinimo, ratio);
    }
  }
  const ampliados = await probarAmpliar(page, mostrar);
  assert.deepEqual(api.afuera, [], "pidió cosas a otro sitio");
  return `${await imagenes.count()} imagen(es), ${formulas} fórmula(s) y ${await diagramas.count()} diagrama(s)${contrasteMinimo < Infinity ? ` (contraste ${contrasteMinimo.toFixed(1)}:1 o más)` : ""}, ${ampliados} para ampliar en celu, sin pedir nada afuera`;
}

/**
 * Lo que se desplaza de costado (tablas, diagramas, código y fórmulas): al principio, en el medio y al final, la sombra
 * está solo del lado donde queda algo por ver. Si no entra, es una parada de teclado con nombre; si entra, ninguna de las
 * dos cosas. Devuelve lo que no entra, por tipo.
 */
async function probarSombras(page) {
  await page.evaluate(() => {
    for (const x of document.querySelectorAll(".gufa-md [hidden], main [hidden]:has(.gufa-md)")) x.hidden = false;
    for (const x of document.querySelectorAll("main details")) x.open = true;
  });
  const CAJAS = ".gufa-tabla, .gufa-diagrama, .katex-display, pre";
  let desbordan = [];
  for (const donde of [0, 0.5, 1]) {
    const cajas = await page.evaluate(async ([CAJAS, donde, minimo]) => {
      const cuadros = async (n) => { while (n--) await new Promise((r) => requestAnimationFrame(r)); };
      const lista = [...document.querySelectorAll(CAJAS)].filter((el) => el.getClientRects().length);
      // Lo que estaba oculto recién ahora pide sus fuentes.
      await cuadros(3);
      await document.fonts.ready;
      await cuadros(3);
      for (const el of lista) el.scrollLeft = donde * (el.scrollWidth - el.clientWidth);
      await cuadros(3);
      const noEntra = (el) => el.scrollWidth - el.clientWidth >= minimo;
      return lista.map((el) => {
        const { backgroundImage, backgroundSize, overflowY } = getComputedStyle(el);
        // Lo que se pinta, no las variables: dos degradados, a la izquierda y a la derecha, con su ancho.
        const anchos = backgroundImage.split("radial-gradient").length === 3 ? backgroundSize.split(",").map((x) => parseFloat(x)) : [];
        let afuera = el.parentElement;
        while (afuera && !(noEntra(afuera) && /auto|scroll/.test(getComputedStyle(afuera).overflowX))) afuera = afuera.parentElement;
        return {
          que: `${el.className || el.localName}: ${el.textContent.trim().slice(0, 40)}`, falta: el.scrollWidth - el.clientWidth, alto: overflowY !== "hidden" && el.scrollHeight - el.clientHeight, tipo: el.matches("pre") ? "pre" : el.classList[0],
          izq: anchos[0] > 0, der: anchos[1] > 0, foco: el.getAttribute("tabindex"), nombre: el.getAttribute("aria-label"), rol: el.getAttribute("role"),
          figura: el.matches("figure"), doble: noEntra(el) && !!afuera,
        };
      });
    }, [CAJAS, donde, MINIMO]);
    for (const c of cajas) {
      const donde_ = `«${c.que}», con ${c.falta} px por ver, desplazado ${donde * 100} %`;
      const falta = seDesplaza(c.falta);
      const alto = c.alto !== false && seDesplaza(c.alto);
      assert.deepEqual([c.izq, c.der], [falta && donde > 0, falta && donde < 1], `la sombra de ${donde_}`);
      assert.equal(c.foco, falta || alto ? "0" : null, `la parada de teclado de ${donde_}`);
      if (falta) assert.ok(c.nombre && (c.rol || c.figura), `sin nombre: ${donde_}`);
      else if (!alto && !c.figura) assert.deepEqual([c.nombre, c.rol], [null, null], `con nombre y sin nada que desplazar: ${donde_}`);
      assert.ok(!c.doble, `dos cajas que se desplazan, una adentro de la otra: ${donde_}`);
    }
    desbordan = cajas.filter((c) => seDesplaza(c.falta)).map((c) => c.tipo);
  }
  return desbordan;
}

/** Con el teclado: a un bloque de código o a una fórmula que no entra se llega una vez, las flechas lo desplazan y Tab sigue de largo. */
async function probarDesplazarConTeclado(page) {
  for (const tipo of ["pre", ".katex-display"]) {
    const caja = page.locator(`${tipo}[tabindex="0"]`).first();
    if (!(await caja.count())) continue;
    await caja.evaluate((el) => {
      el.scrollLeft = 0;
      el.focus();
    });
    const tiene = () => caja.evaluate((el) => el.contains(document.activeElement));
    await page.keyboard.press("ArrowRight");
    await page.waitForFunction((el) => el.scrollLeft > 0, await caja.elementHandle(), { timeout: 5000 });
    await page.keyboard.press("Tab");
    assert.equal(await tiene(), false, `${tipo} tiene más de una parada de teclado`);
    await page.keyboard.press("Shift+Tab");
    assert.equal(await tiene(), true, `Mayús+Tab no vuelve a ${tipo}`);
    await page.keyboard.press("Shift+Tab");
    assert.equal(await tiene(), false, `${tipo} tiene más de una parada de teclado hacia atrás`);
  }
}

/**
 * Los campos de un renglón (site/src/lib/en-linea.ts) en la clase del ejemplo, que tiene a propósito código, HTML y un
 * enlace en la pregunta previa, un título, la pista y las opciones: ninguna comilla invertida a la vista, el HTML se lee
 * como está escrito y no hay un control adentro de otro. Y elegir una opción con código guarda lo mismo de siempre.
 */
async function probarFormatoEnLinea(page) {
  const r = await page.evaluate(() => {
    const main = document.querySelector("main").cloneNode(true);
    for (const x of main.querySelectorAll("script, style, template, noscript, pre, code, textarea")) x.remove();
    const barra = document.querySelector("#contenidos").cloneNode(true);
    for (const x of barra.querySelectorAll("script, code")) x.remove();
    const consigna = document.querySelector(".gufa-consigna"), opciones = [...document.querySelectorAll(".gufa-opciones label")];
    return {
      invertidas: [main, barra].flatMap((x) => x.textContent.match(/.{0,20}`.{0,20}/g) ?? []),
      anidados: [...document.querySelectorAll("label :is(a, button, label), label input ~ input, a :is(a, button, input), button :is(a, button, input)")].map((x) => x.parentElement.outerHTML.slice(0, 160)),
      previa: { texto: consigna.textContent, etiquetas: [...consigna.querySelectorAll("*")].map((x) => x.localName) },
      opciones: opciones.map((x) => ({ texto: x.textContent.trim(), codigo: x.querySelectorAll("code").length, sueltas: x.querySelectorAll("b, a, button, img").length })),
      pista: document.querySelector(".gufa-pista p").innerHTML,
      inyectado: "inyectado" in window,
      titulos: document.querySelectorAll(".gufa-paso-titulo code, .gufa-indice-pasos code, #contenidos code").length,
    };
  });
  assert.deepEqual(r.invertidas, [], "se ven comillas invertidas");
  assert.deepEqual(r.anidados, [], "hay un control adentro de otro");
  assert.deepEqual(r.previa.etiquetas, ["code"]);
  assert.ok(r.previa.texto.includes("<b>dos</b>") && r.previa.texto.includes("/proc/<PID> &amp; https://ejemplo.invalid/."), `la previa no se lee como está escrita: ${r.previa.texto}`);
  const [con, literal] = [r.opciones.find((x) => x.texto.startsWith("renglones - 1")), r.opciones.find((x) => x.texto.includes("<button>x</button><img src=x onerror=window.inyectado=1>"))];
  assert.ok(con?.codigo === 3 && /a --\w+--> b$/.test(con.texto), JSON.stringify(r.opciones));
  assert.ok(literal?.texto.includes("<b>") && literal.sueltas === 0, JSON.stringify(r.opciones));
  assert.equal(r.inyectado, false, "el HTML de una opción se ejecutó");
  assert.match(r.pista, /<code>uno\.txt<\/code>.*<em>/);
  assert.equal(r.titulos, 3, "el título con código: en el paso, en el índice y en la barra");
  // Responder con la opción que lleva código guarda su número, no su texto.
  const guardado = await page.evaluate(async () => {
    const c = document.querySelector("#clase"), clave = `gufa:${c.dataset.carrera}:${c.dataset.clase}`;
    const pasos = [...document.querySelectorAll(".gufa-paso")].map((x) => x.dataset.paso);
    localStorage.setItem(clave, JSON.stringify({ completos: pasos.slice(0, pasos.indexOf("autoevaluacion")), fechas: {}, entregas: {}, autoev: {} }));
    return clave;
  });
  await page.reload({ waitUntil: "load" });
  await page.locator("#clase[data-listo]").waitFor({ state: "attached", timeout: 5000 });
  await irAlActual(page);
  const q = page.locator('.gufa-pregunta[data-pregunta="ultimo"]');
  await q.locator("label code").first().click(); // en el código también se elige
  assert.ok(await q.locator("input").first().isChecked());
  await q.locator(".gufa-responder").click();
  await q.and(page.locator(".respondida")).waitFor({ state: "attached", timeout: 5000 });
  const autoev = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).autoev.ultimo, guardado);
  assert.deepEqual([autoev.respuesta, autoev.correcta], ["0", true]);
  return "código con formato, HTML literal y ningún control anidado";
}

/**
 * La lectura del ejemplo, que tiene a propósito un bloque de código y una fórmula que no entran en celu: si dejan de
 * desbordar, las pruebas de la sombra y del teclado no prueban nada. Y la fuente que llega tarde.
 */
async function probarDesplazar(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  const noEntran = await probarSombras(page);
  for (const tipo of ["pre", "katex-display"]) assert.ok(noEntran.includes(tipo), `en el ejemplo ya no desborda ningún ${tipo}: ${noEntran}`);
  await probarDesplazarConTeclado(page);
  // Una fórmula que entra a lo ancho y a la que se le recorta el alto: no hay nada que recorrer, así que no suma una parada.
  const baja = await page.locator(".katex-display").first().evaluate(async (el) => {
    el.style.height = `${el.clientHeight - 12}px`;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
    return { ancho: el.scrollWidth - el.clientWidth, alto: el.scrollHeight - el.clientHeight, foco: el.getAttribute("tabindex") };
  });
  assert.ok(baja.ancho <= 0 && baja.alto > 1, `la primera fórmula del ejemplo tiene que entrar a lo ancho: ${JSON.stringify(baja)}`);
  assert.equal(baja.foco, null, "una fórmula que entra a lo ancho suma una parada de teclado");
  await page.locator(".katex-display").first().evaluate((el) => (el.style.height = ""));
  // El borde del umbral, con la sombra del CSS y con la del respaldo: justo debajo no se desplaza nada; justo en él, sí.
  assert.equal(MINIMO, 4, "si cambia el umbral, hay que volver a mirar qué queda sin leer debajo de él");
  for (const reducedMotion of ["reduce", "no-preference"]) {
    await page.emulateMedia({ reducedMotion });
    for (const px of [1, 3, 4, 5]) {
      for (const tipo of ["pre", ".katex-display"]) {
        const caja = await page.locator(tipo).evaluateAll(async (lista, px) => {
          const el = lista.find((x) => x.scrollWidth > x.clientWidth + 20 || x.dataset.justo);
          el.dataset.justo ??= el.scrollWidth + el.offsetWidth - el.clientWidth;
          el.style.maxWidth = "none";
          el.style.width = `${el.dataset.justo - px}px`;
          for (let n = 0; n < 3; n++) await new Promise((r) => requestAnimationFrame(r));
          return { falta: el.scrollWidth - el.clientWidth, recorta: getComputedStyle(el).overflowX !== "visible" };
        }, px);
        assert.equal(caja.falta, px, `la prueba no pudo dejar ${tipo} con ese desborde`);
        // Lo que se pasa de una fórmula es texto: sin sombra ni parada, tiene que verse.
        assert.equal(caja.recorta, tipo === "pre" || px >= MINIMO, `${tipo} con ${px} px de más`);
      }
      await probarSombras(page);
    }
  }
  await probarFuenteTardia(page);
  return `${noEntran.length} bloques que no entran, con sombra y una parada de teclado, también si la fuente llega tarde`;
}

/** Una fórmula que entra con la letra de reserva y no con la suya: cuando la fuente llega, se vuelve a medir. */
async function probarFuenteTardia(page) {
  let soltar;
  const sueltas = new Promise((listo) => (soltar = listo));
  await page.route("**/medios/katex/**/fonts/**", async (r) => {
    await sueltas;
    await r.continue();
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  if (await page.locator("#clase").count()) await page.locator("#clase[data-listo]").waitFor({ state: "attached", timeout: 5000 });
  const caja = page.locator(".katex-display").last();
  const falta = () => caja.evaluate((el) => el.scrollWidth - el.clientWidth);
  await caja.evaluate(async (el) => {
    for (let x = el.closest("[hidden]"); x; x = el.closest("[hidden]")) x.hidden = false;
    // Con el alto fijo cambia solo el ancho de las letras, que ResizeObserver no ve.
    el.firstElementChild.style.height = `${el.firstElementChild.clientHeight}px`;
    el.style.width = "0";
    el.style.width = `${el.scrollWidth}px`;
    // Oculta ya decía que entra: se espera a que se mida a la vista, antes de soltar la fuente.
    for (let n = 0; n < 4; n++) await new Promise((r) => requestAnimationFrame(r));
  });
  assert.equal(await caja.getAttribute("data-desborda"), "no");
  assert.equal(await falta(), 0, "la fórmula de la prueba no entra ni con la letra de reserva");
  soltar();
  await page.evaluate(() => document.fonts.ready);
  assert.ok((await falta()) > 1, "la fórmula de la prueba mide lo mismo con las dos letras: no prueba nada");
  await page.waitForFunction((el) => el.getAttribute("tabindex") === "0" && el.getAttribute("aria-label"), await caja.elementHandle(), { timeout: 5000 });
}

/**
 * En celu: la sombra de lo que se desplaza está solo si queda algo de ese lado, y cada diagrama que no entra o cuya letra
 * queda chica tiene su enlace, que abre el diagrama a tamaño natural en un diálogo, con su texto alternativo, y al cerrar
 * con Escape devuelve el foco. Devuelve cuántos enlaces se ven.
 */
async function probarAmpliar(page, mostrar) {
  await page.setViewportSize({ width: 360, height: 800 });
  // Con «menos movimiento» no hay animaciones y la sombra la pone desplazar-cliente.ts.
  for (const reducedMotion of ["reduce", "no-preference"]) {
    await page.emulateMedia({ reducedMotion });
    await probarSombras(page);
  }
  // Donde el navegador tiene animation-timeline, la sombra la hace el CSS solo, sin el respaldo.
  if (await page.evaluate(() => CSS.supports("animation-timeline: scroll(self inline)"))) assert.equal(await page.locator("[data-mas]").count(), 0, "queda el respaldo de la sombra donde no hace falta");
  await probarDesplazarConTeclado(page);
  let vistos = 0;
  for (const enlace of await page.locator(".gufa-ampliar > a:not(.gufa-ampliar-cerrar)").all()) {
    await mostrar(enlace.locator("..").locator("xpath=preceding-sibling::*[1]"));
    const [ancho, desde] = await enlace.evaluate((a) => [a.parentElement.clientWidth, Number(a.parentElement.dataset.desde)]);
    assert.equal(await enlace.isVisible(), ancho < desde, `el enlace para ampliar, en ${ancho} px, con un diagrama que se lee desde ${desde}`);
    if (ancho >= desde) continue;
    vistos++;
    assert.ok((await enlace.boundingBox()).height >= 44, "el enlace para ampliar mide menos de 44 px");
    const trazos = (svg) => [...new Set([...svg.querySelectorAll("rect, polygon, polyline, path, line")].map((x) => getComputedStyle(x).stroke))].join(" ");
    const original = page.locator(`[id="${(await enlace.getAttribute("href")).slice(1)}"]`);
    const colores = (await original.count()) ? await original.first().evaluate(trazos) : null;
    await enlace.focus();
    await page.keyboard.press("Enter");
    const dialogo = page.locator("dialog.gufa-ampliado[open]");
    await dialogo.waitFor({ timeout: 5000 });
    const vista = await dialogo.evaluate((d) => {
      const x = d.querySelector("img, svg");
      const boton = d.querySelector("button").getBoundingClientRect();
      return { nombre: (x.getAttribute("alt") ?? x.getAttribute("aria-label"))?.trim(), ancho: x.getBoundingClientRect().width, foco: d.contains(document.activeElement), boton: Math.min(boton.width, boton.height) };
    });
    assert.ok(vista.nombre, "el diagrama ampliado perdió su texto alternativo");
    assert.ok(vista.ancho >= desde - 1, `el diagrama ampliado mide ${vista.ancho} px y se lee desde ${desde}`);
    assert.ok(vista.foco && vista.boton >= 44, "el foco entra en la vista ampliada y su botón mide 44 px");
    if (colores !== null) assert.equal(await dialogo.locator("svg").evaluate(trazos), colores, "el diagrama ampliado cambia de colores");
    await page.keyboard.press("Escape");
    await dialogo.waitFor({ state: "detached", timeout: 5000 });
    assert.ok(await enlace.evaluate((a) => a === document.activeElement), "al cerrar, el foco vuelve al enlace");
  }
  return vistos;
}

/**
 * La decisión antes de leer: se elige sin ver la respuesta, se guarda como antes-<pregunta> con correcta en null (en este
 * navegador y, con sesión, en la API), se puede cambiar, y se cierra cuando la pregunta ya se respondió en su chequeo,
 * que recuerda qué se había elegido.
 */
async function probarDecision(page) {
  const caja = page.locator("#decision");
  // Va después de la pregunta previa y del repaso, antes de la apertura o de la primera lectura.
  const orden = await page.evaluate(() => [...document.querySelectorAll(".gufa-pantalla")].map((p) => (p.id === "decision" ? "decision" : p.dataset.tipo)));
  const k = orden.indexOf("decision");
  assert.ok(orden.slice(0, k).every((t) => t === "pregunta_previa" || t === "autoevaluacion"), `la decisión no va después de la previa y el repaso: ${orden.join(", ")}`);
  assert.ok(k === orden.length - 1 || !["pregunta_previa", "autoevaluacion"].includes(orden[k + 1]), `la decisión no va antes de la apertura o la lectura: ${orden.join(", ")}`);
  // Es una pantalla, con su dirección (la usa Mi avance). Se abre con la previa y el repaso hechos.
  await page.locator("#clase[data-listo]").waitFor({ state: "attached", timeout: 5000 });
  await page.evaluate(() => {
    const c = document.querySelector("#clase");
    const pantallas = [...document.querySelectorAll(".gufa-pantalla")];
    const antes = pantallas.slice(0, pantallas.indexOf(document.querySelector("#decision"))).map((p) => p.dataset.paso);
    localStorage.setItem(`gufa:${c.dataset.carrera}:${c.dataset.clase}`, JSON.stringify({ completos: antes, fechas: {}, entregas: {}, autoev: {} }));
  });
  await page.reload({ waitUntil: "load" });
  await page.locator("#clase[data-listo]").waitFor({ state: "attached", timeout: 5000 });
  await page.evaluate(() => (location.hash = "decision"));
  await caja.waitFor({ state: "visible", timeout: 5000 });
  const { id, pregunta, clave } = await caja.evaluate((el) => {
    const c = document.querySelector("#clase");
    return { id: el.dataset.decision, pregunta: el.dataset.pregunta, clave: `gufa:${c.dataset.carrera}:${c.dataset.clase}` };
  });
  assert.equal(id, `antes-${pregunta}`);
  const radios = caja.locator("input[name=decision]");
  assert.ok((await radios.count()) >= 2, "la decisión tiene que tener al menos dos opciones");
  assert.equal(await caja.locator(".gufa-decision-elegida").textContent(), "", "antes de elegir no dice nada");
  // La respuesta correcta no está en la tarjeta: solo en el chequeo, que se abre después de leer.
  assert.equal(await caja.locator(".correcta, .gufa-devolucion").count(), 0);
  const leer = () => page.evaluate(([k, id]) => JSON.parse(localStorage.getItem(k) ?? "{}").autoev?.[id] ?? null, [clave, id]);

  await radios.nth(1).check();
  await assertTexto(caja.locator(".gufa-decision-elegida"), /\S/);
  assert.deepEqual(await leer(), { respuesta: "1", correcta: null });
  // La opción elegida se repite como se ve en la tarjeta: si dice «<b>», se lee «<b>», y una fórmula sale una sola vez.
  const repetida = (donde, k) => donde.evaluate((el, k) => {
    const opcion = document.querySelectorAll("#decision input[name=decision]")[k].parentElement.querySelector("span");
    return { igual: el.innerHTML.includes(opcion.innerHTML), formulas: [el, opcion].map((x) => x.querySelectorAll(".katex").length), sueltas: el.querySelectorAll("b, img, button").length, html: el.innerHTML.slice(0, 300) };
  }, k);
  const elegida = await repetida(caja.locator(".gufa-decision-elegida"), 1);
  assert.ok(elegida.igual && elegida.formulas[0] === elegida.formulas[1] && elegida.sueltas === 0, `la tarjeta no repite la opción como está escrita: ${JSON.stringify(elegida)}`);
  // La del ejemplo tiene a propósito HTML en el enunciado y en una opción, y una fórmula en esa opción.
  const delEjemplo = /\/ejemplo\/tramos\/contar\/01\//.test(page.url());
  if (delEjemplo) {
    assert.equal(elegida.formulas[0], 1);
    assert.match(await caja.locator(".gufa-decision-enunciado").textContent(), /<b>\w+<\/b>/, "el HTML del enunciado se lee como está escrito");
  }

  // Al volver sigue marcada, y se puede cambiar mientras no se respondió el chequeo.
  await page.reload({ waitUntil: "load" });
  await page.locator("#clase[data-listo]").waitFor({ state: "attached", timeout: 5000 });
  assert.ok(await radios.nth(1).isChecked(), "al volver, la elección sigue marcada");
  await radios.nth(0).check();
  for (let i = 0; i < 50 && (await leer())?.respuesta !== "0"; i++) await page.waitForTimeout(100);
  assert.deepEqual(await leer(), { respuesta: "0", correcta: null });

  // Ya respondida en su chequeo: la decisión se cierra y el chequeo recuerda lo elegido.
  // Antes eligió la 0; después responde la correcta. El chequeo dice si lo de antes era la correcta.
  const correcta = await page.locator(`.gufa-pregunta[data-pregunta="${pregunta}"]`).getAttribute("data-correcta");
  await page.evaluate(([k, q, c]) => {
    const v = JSON.parse(localStorage.getItem(k));
    v.autoev[q] = { respuesta: c, correcta: true };
    localStorage.setItem(k, JSON.stringify(v));
  }, [clave, pregunta, correcta]);
  await page.reload({ waitUntil: "load" });
  await assertTexto(caja.locator(".gufa-decision-elegida"), /\S/);
  assert.ok(await radios.nth(0).isDisabled(), "respondida en el chequeo, la decisión ya no se cambia");
  const antes = page.locator(`.gufa-pregunta[data-pregunta="${pregunta}"] .gufa-antes`);
  await assertTexto(antes, /\S/);
  const t = JSON.parse(readFileSync(join(raizRepo, `site/src/textos/${new URL(page.url()).pathname.startsWith("/en/") ? "en" : "es"}.json`), "utf8")).decision;
  const esperado = correcta === "0" ? t.bienBien : t.malBien;
  assert.equal(await antes.textContent(), esperado.replace("{opcion}", await radios.nth(0).evaluate((r) => r.parentElement.textContent.trim())), "el chequeo no dice si lo elegido antes era la correcta");
  assert.ok((await repetida(antes, 0)).igual, "el chequeo repite la opción con su formato");

  // Mi avance la muestra entre las decisiones tomadas, ya comparada, con un link a la clase; y la clase, para seguir.
  const ruta = new URL(page.url()).pathname;
  await page.goto(new URL(`${ruta.startsWith("/en/") ? "/en" : ""}/mi-avance/`, page.url()).href, { waitUntil: "load" });
  const tarjeta = page.locator(`[data-decisiones-lista] a[href="${ruta}#decision"]`);
  await tarjeta.waitFor({ state: "attached", timeout: 5000 });
  assert.equal(await tarjeta.locator("xpath=ancestor::li").locator(".num.ok").count(), 1, "ya comparada en su chequeo, y bien respondida después");
  if (delEjemplo) assert.match(await tarjeta.textContent(), /<b>\w+<\/b>/, "en Mi avance, el HTML del enunciado se lee como está escrito");
  await assertTexto(page.locator("#avance-seguir-texto"), /\S/);
  return `decisión ${id}, también en Mi avance`;
}

// --- Cursos en cápsulas

/** Contesta todas las preguntas de una tarjeta: en las de opción, la primera opción; en las abiertas, «La sabía». */
/**
 * Contesta las preguntas de una tarjeta. En una cápsula, primero «Ya leí, preguntame»: el texto se pliega mientras
 * contesta y vuelve, con «Siguiente», al terminar. bien: elegir la correcta (o «La sabía»); si no, una incorrecta.
 */
async function contestarTarjeta(tarjeta, bien = true) {
  const boton = tarjeta.locator("[data-preguntame]");
  const esCapsula = (await boton.count()) > 0;
  if (esCapsula) {
    assert.ok(await boton.isVisible(), "antes de contestar, se ofrece «Ya leí, preguntame»");
    assert.ok(!(await boton.evaluate((b) => b.closest(".cap-tarjeta").matches("[data-pregunta-tarjeta]"))), "la pregunta va en su propia tarjeta, no debajo del texto");
    assert.ok(!(await tarjeta.locator(".cap-siguiente").isVisible()), "«Siguiente» aparece recién al contestar");
    await boton.click();
    assert.ok(!(await tarjeta.locator("[data-texto]").first().isVisible()), "al pasar a las preguntas, el texto se pliega");
    assert.ok(await tarjeta.locator("[data-plegado]").isVisible(), "y lo dice");
    await tarjeta.page().waitForFunction(() => document.activeElement?.matches("[data-pregunta-tarjeta] h3"), null, { timeout: 3000 });
  }
  for (const form of await tarjeta.locator("form.cap-pregunta").all()) {
    if ((await form.getAttribute("data-tipo")) === "opcion") {
      const correcta = Number(await form.getAttribute("data-correcta"));
      await form.locator("input[type=radio]").nth(bien ? correcta : correcta === 0 ? 1 : 0).check();
      await form.locator("[type=submit]").click();
    } else {
      await form.locator("textarea").fill("Lo que recuerdo.");
      await form.locator("[type=submit]").click();
      await form.locator(`[data-sabia="${bien ? "si" : "no"}"]`).click();
    }
    await assertTexto(form.locator("[data-devolucion]"), /\S/);
    await form.locator("[data-devolucion]").evaluate((d) => new Promise((ok, mal) => { let n = 0; const ver = () => (document.activeElement === d ? ok() : ++n > 30 ? mal(new Error(`al contestar, el foco va a la devolución (está en ${document.activeElement?.outerHTML.slice(0, 80)})`)) : setTimeout(ver, 50)); ver(); }));
    assert.ok(await form.locator(".cap-respuesta").evaluate((d) => d.open), "contestada, se ve la respuesta");
  }
  if (esCapsula) {
    await tarjeta.locator("[data-texto]").first().waitFor({ state: "visible", timeout: 3000 });
    assert.ok(await tarjeta.locator(".cap-siguiente").isVisible(), "contestada, aparece «Siguiente»");
  }
}

/**
 * Una unidad: sin elegir, «Comprobar» pide elegir; contestada, devuelve bien o mal y abre la respuesta; contestadas todas,
 * la cápsula queda leída (el ✓, el hilo y gufa:<curso>:<id> en el navegador) y, con sesión, la API recibe el paso «leida»
 * y cada respuesta con el id del curso. Al volver, la página lleva a la primera sin leer.
 */
async function probarCapsulas(page) {
  const datos = JSON.parse(await page.locator("[data-capsulas-datos]").textContent());
  const tarjetas = page.locator(".cap-mazo > li[data-id]");
  const primera = tarjetas.first();
  const id = await primera.getAttribute("data-id");
  // Sin elegir nada: pide elegir y no muestra la respuesta.
  const opcion = primera.locator('form.cap-pregunta[data-tipo="opcion"]').first();
  if (await opcion.count()) {
    await primera.locator("[data-preguntame]").click();
    await opcion.locator("[type=submit]").click();
    await assertTexto(opcion.locator("[data-devolucion]"), new RegExp(datos.textos.elegi.slice(0, 10)));
    assert.ok(!(await opcion.locator(".cap-respuesta").evaluate((d) => d.open)), "sin contestar, la respuesta sigue cerrada");
    assert.ok(!(await opcion.locator(".cap-respuesta > summary").isVisible()), "con JS, la respuesta no se ofrece antes de contestar");
  }
  // Sin llave, el aviso de que queda en este navegador lleva a guardarlo, en Mi avance.
  const aviso = page.locator(".cap-sesion[data-sesion]");
  await aviso.waitFor({ state: "visible" });
  assert.match(await aviso.locator("a").getAttribute("href"), /\/mi-avance\/#guardar$/);
  await page.reload({ waitUntil: "load" });
  await avanceDibujado(page);
  await contestarTarjeta(tarjetas.first());
  await page.waitForFunction(([c, i]) => JSON.parse(localStorage.getItem(`gufa:${c}:${i}`) ?? "{}").completos?.includes("leida"), [datos.curso, id]);
  assert.ok(await primera.locator("[data-leida]").isVisible(), "la cápsula leída muestra su ✓");
  await assertTexto(page.locator("[data-progreso-texto]"), /\b1\b/);
  const preguntas = (await primera.getAttribute("data-preguntas")).split(" ");
  const autoev = await page.evaluate(([c, i]) => JSON.parse(localStorage.getItem(`gufa:${c}:${i}`)).autoev, [datos.curso, id]);
  for (const q of preguntas) assert.ok(q in autoev, `la respuesta ${q} no quedó en el navegador`);
  // Al volver sin dirección, la página lleva a la primera sin leer (si hay otra).
  if ((await tarjetas.count()) > 1) {
    await page.goto(page.url().split("#")[0], { waitUntil: "load" });
    await page.waitForFunction(() => scrollY > 100, null, { timeout: 5000 });
  }
  return `${await tarjetas.count()} cápsula(s), ${id} leída, en el navegador`;
}

/**
 * Una cápsula del curso leída hace 3 días trae su tarjeta de repaso, que se contesta (mal) y queda guardada como
 * repaso-3-1-<pregunta>. No vuelve el mismo día; al otro día vuelve la misma pregunta como repaso-3-2-<pregunta>.
 */
async function probarRepasoCapsulas(page) {
  const datos = JSON.parse(await page.locator("[data-capsulas-datos]").textContent());
  const continuas = page.locator("[data-continua] > li[data-id]:not(.cap-aparte)");
  // Reproducir el avance del mazo anterior, sin depender del guardado de la vista nueva.
  const heredado = (await continuas.count()) >= 2;
  const id = heredado ? await continuas.first().getAttribute("data-id") : datos.catalogo[0].id;
  const respuestas = heredado ? await continuas.first().locator("form.cap-pregunta").evaluateAll((forms) =>
    Object.fromEntries(forms.map(({ dataset }) => [dataset.pregunta, { respuesta: dataset.correcta ?? "OK", correcta: true }]))) : {};
  const anterior = await page.evaluate(([c, i, autoev]) => {
    const clave = `gufa:${c}:${i}`;
    const estado = { completos: ["leida"], fechas: {}, entregas: {}, autoev, repasos: {} };
    const fecha = new Date();
    fecha.setDate(fecha.getDate() - 3);
    estado.fechas.leida = fecha.toISOString();
    localStorage.setItem(clave, JSON.stringify(estado));
    return estado;
  }, [datos.curso, id, respuestas]);
  await page.reload({ waitUntil: "load" });
  const repaso = page.locator(".cap-repaso").first();
  await repaso.waitFor({ timeout: 5000 });
  if (heredado) {
    assert.ok(await continuas.first().locator("[data-leida]").isVisible());
    assert.ok(await continuas.nth(1).locator("[data-leida]").isHidden());
    // Las optativas y los cierres a elección no son pendientes: se saltean, salvo que en la etapa no quede otra cosa.
    const [segunda, ...resto] = await continuas.evaluateAll((lis) => lis.slice(1).map((li) => ({ id: li.dataset.id, libre: "libre" in li.dataset })));
    assert.equal(await page.locator("[data-continua] > li[data-id] + .cap-repaso + li[data-id]").getAttribute("data-id"),
      ([segunda, ...resto].find((x) => !x.libre) ?? segunda).id, "el repaso va entre la leída y la primera pendiente");
  }
  assert.match((await repaso.locator("[data-repaso-titulo]").textContent()) ?? "", /3/, "dice hace cuántos días la leyó");
  await contestarTarjeta(repaso, false);
  const guardado = await page.evaluate(([c, i]) => JSON.parse(localStorage.getItem(`gufa:${c}:${i}`)), [datos.curso, id]);
  if (heredado) {
    assert.equal(guardado.fechas.leida, anterior.fechas.leida);
    for (const [pregunta, respuesta] of Object.entries(anterior.autoev)) assert.deepEqual(guardado.autoev[pregunta], respuesta);
  }
  const primera = Object.keys(guardado.autoev).find((k) => k.startsWith("repaso-3-1-"));
  assert.ok(primera, "el repaso queda guardado como repaso-3-1-<pregunta>");
  await page.reload({ waitUntil: "load" });
  await avanceDibujado(page);
  await new Promise((ok) => setTimeout(ok, 300));
  assert.equal(await page.locator(".cap-repaso").count(), 0, "contestado, no vuelve el mismo día");
  // Un día después (todo corrido un día para atrás): el que salió mal vuelve, con la misma pregunta.
  await page.evaluate(([c, i]) => {
    const e = JSON.parse(localStorage.getItem(`gufa:${c}:${i}`));
    const antes = (f) => new Date(new Date(f).getTime() - 86_400_000).toISOString();
    e.fechas.leida = antes(e.fechas.leida);
    for (const k of Object.keys(e.repasos)) e.repasos[k] = antes(e.repasos[k]);
    localStorage.setItem(`gufa:${c}:${i}`, JSON.stringify(e));
  }, [datos.curso, id]);
  await page.reload({ waitUntil: "load" });
  await page.locator(".cap-repaso").first().waitFor({ timeout: 5000 });
  await contestarTarjeta(page.locator(".cap-repaso").first(), true);
  const despues = await page.evaluate(([c, i]) => JSON.parse(localStorage.getItem(`gufa:${c}:${i}`)), [datos.curso, id]);
  assert.ok(primera.replace("repaso-3-1-", "repaso-3-2-") in despues.autoev, "al otro día vuelve la misma pregunta, segundo intento");
  return "repaso de hace 3 días intercalado; mal contestado, vuelve al otro día";
}

/** La página de repaso: sin nada leído, dice que no hay; con una cápsula leída hace un día, trae su repaso. */
async function probarPaginaRepaso(page) {
  const datos = JSON.parse(await page.locator("[data-capsulas-datos]").textContent());
  await page.locator("[data-sin-repasos]").waitFor({ state: "visible", timeout: 5000 });
  const id = datos.catalogo[0].id;
  await page.evaluate(([c, i]) => {
    const hace = new Date(Date.now() - 86_400_000).toISOString();
    localStorage.setItem(`gufa:${c}:${i}`, JSON.stringify({ completos: ["leida"], fechas: { leida: hace }, entregas: {}, autoev: {}, repasos: {} }));
  }, [datos.curso, id]);
  // El inicio del curso lo ofrece: «Hoy tenés 1 para repasar», a esta página.
  const repasoUrl = page.url();
  await page.goto(new URL(datos.preguntas.replace("preguntas.json", ""), page.url()).href, { waitUntil: "load" });
  const repasar = page.locator("[data-repasar]");
  await repasar.waitFor({ state: "visible", timeout: 5000 });
  assert.match((await repasar.textContent()) ?? "", /1/);
  assert.ok((await repasar.getAttribute("href")).endsWith("/repaso/"));
  await page.goto(repasoUrl, { waitUntil: "load" });
  await page.locator(".cap-repaso").first().waitFor({ timeout: 5000 });
  assert.ok(!(await page.locator("[data-con-repasos]").isVisible()), "«Listo el repaso de hoy» no aparece antes de contestar");
  assert.ok(!(await page.locator("[data-sin-repasos]").isVisible()));
  await contestarTarjeta(page.locator(".cap-repaso").first());
  await page.locator("[data-con-repasos]").waitFor({ state: "visible", timeout: 3000 });
  return "repaso de hoy, solo, ofrecido desde el inicio del curso";
}

/** Con el navegador parado no queda nada más por probar: dice lo que ya falló y termina. */
function noSeguir(e) {
  console.error(`${e.message}\nNo sigo con las demás pruebas.${fallas.length ? ` Fallaron:\n  ${fallas.join("\n  ")}` : ""}`);
  process.exit(1);
}
/** Abren y cierran la página de una prueba de desplazamiento, con tope. */
function abrir(contexto) {
  return abrirPagina(navegador, contexto).catch(noSeguir);
}
function cerrar(page) {
  return cerrarPagina(page).catch(noSeguir);
}

/**
 * El feed en un celular de 390 × 844: cada tarjeta entra entera en la pantalla (debajo del hilo), antes y después de
 * contestar, y un gesto fuerte de la rueda avanza una sola tarjeta.
 */
async function probarFeed(ruta) {
  const page = await abrir({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const contexto = page.context();
  await contexto.route("**/api/**", (r) => r.fulfill({ status: 401, contentType: "application/json", body: "{}" }));
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  try {
    await page.goto(base + ruta, { waitUntil: "load" });
    await avanceDibujado(page);
    const noEntran = () =>
      medir(page, () => {
        const disponible = innerHeight - parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);
        return [...document.querySelectorAll(".cap-mazo .cap-tarjeta")]
          .filter((t) => !t.hidden && t.offsetParent !== null)
          .map((t) => ({ id: `${t.closest("li").id}${t.matches("[data-texto]") ? " texto" : " pregunta"} ${[...t.parentElement.children].filter((x) => !x.hidden).indexOf(t) + 1}`, alto: Math.round(t.getBoundingClientRect().height), disponible }))
          .filter((x) => x.alto > x.disponible + 1);
      });
    const antes = await noEntran();
    assert.deepEqual(antes, [], `tarjetas que no entran en 390 × 844: ${JSON.stringify(antes)}`);
    // Contestadas (la respuesta y su explicación a la vista), siguen entrando.
    for (const li of await conTope(page, "contar las cápsulas", () => page.locator(".cap-mazo > li[data-id]").all())) await contestarTarjeta(li);
    const despues = await noEntran();
    assert.deepEqual(despues, [], `contestadas, tarjetas que no entran: ${JSON.stringify(despues)}`);
    // Un gesto fuerte avanza una tarjeta: desde la primera, un desplazamiento de tres pantallas de una vez (el gesto de
    // Chromium que imita la rueda o el trackpad; el del dedo no anda en el navegador sin pantalla) deja la segunda arriba.
    await desplazar(page, () => page.evaluate(() => document.querySelector(".cap-mazo .cap-tarjeta").scrollIntoView({ block: "start" })));
    await medir(page, () => {
      const lista = [...document.querySelectorAll(".cap-mazo .cap-tarjeta")].filter((t) => t.offsetParent !== null);
      lista[1].dataset.prueba = "siguiente";
    });
    await desplazar(page, async () => (await contexto.newCDPSession(page)).send("Input.synthesizeScrollGesture", { x: 195, y: 600, yDistance: -3 * 844, speed: 6000, gestureSourceType: "mouse" }));
    const quedo = await medir(page, () => {
      const hilo = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);
      const arriba = [...document.querySelectorAll(".cap-mazo .cap-tarjeta")].find((t) => t.offsetParent !== null && Math.abs(t.getBoundingClientRect().top - hilo) < 4);
      return arriba?.dataset.prueba ?? `${arriba?.className} ${arriba?.closest("li")?.id} [${[...document.querySelectorAll(".cap-mazo .cap-tarjeta")].map((t) => Math.round(t.getBoundingClientRect().top))}] y=${scrollY}`;
    });
    assert.equal(quedo, "siguiente", `un gesto fuerte avanza una sola tarjeta (quedó arriba: ${quedo})`);
    assert.deepEqual(errores, []);
    console.log(`ok ${ruta} (feed en 390 × 844: cada tarjeta entra, de a una)`);
  } catch (e) {
    fallas.push(`${ruta} (feed)`);
    console.error(`FALLA ${ruta} feed: ${e.message}`);
  } finally {
    await cerrar(page);
  }
}

/**
 * El encaje con el dedo, en los celus comunes y con movimiento reducido: con una tarjeta llena hasta el borde, que entra
 * justo, arrastrar despacio unos 335 px deja una tarjeta entera, y no dos a medias. Con una que de verdad no entra, el
 * encaje se afloja.
 */
async function probarEncaje(ruta) {
  for (const [ancho, alto] of [[360, 740], [390, 745], [393, 727], [430, 739]]) await probarEncajeEn(ruta, ancho, alto, "no-preference");
  await probarEncajeEn(ruta, 390, 745, "reduce");
}
async function probarEncajeEn(ruta, ancho, alto, movimiento) {
  const cuando = `encaje en ${ancho} × ${alto}${movimiento === "reduce" ? ", con movimiento reducido" : ""}`;
  const page = await abrir({ viewport: { width: ancho, height: alto }, hasTouch: true, isMobile: true, reducedMotion: movimiento });
  const contexto = page.context();
  await contexto.route("**/api/**", (r) => r.fulfill({ status: 401, contentType: "application/json", body: "{}" }));
  try {
    await page.goto(base + ruta, { waitUntil: "load" });
    await avanceDibujado(page);
    const llena = await llenarTarjeta(page, 0);
    assert.equal(llena.alto, 0, "la tarjeta llena llega justo al borde");
    await desplazar(page, () => page.evaluate(() => document.querySelector(".cap-mazo .cap-tarjeta").scrollIntoView({ block: "start", behavior: "instant" })));
    const cdp = await conTope(page, "preparar el dedo", () => contexto.newCDPSession(page));
    const dedo = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: ancho / 2, y }] });
    const mirada = await observar(page);
    await mirada.hacer(async () => {
      await dedo("touchStart", alto * 0.85);
      for (let i = 1; i <= 20; i++) {
        await dedo("touchMove", alto * 0.85 - (i * 335) / 20);
        await page.waitForTimeout(16);
      }
      await page.waitForTimeout(150); // Quieto antes de soltar: sin impulso.
    });
    assert.ok(await mirada.corrio(200), "el dedo no arrastró la página");
    await mirada.hacer(() => dedo("touchEnd"));
    await mirada.quieta();
    await comprobarEncaje(page);
    assert.equal(llena.suave, false, "una tarjeta que entra justo no afloja el encaje");
    assert.deepEqual(await llenarTarjeta(page, 40), { alto: 40, suave: true }, "una tarjeta que no entra sí afloja el encaje");
    console.log(`ok ${ruta} (${cuando}: arrastrar con el dedo deja una tarjeta entera)`);
  } catch (e) {
    fallas.push(`${ruta} (${cuando})`);
    console.error(`FALLA ${ruta} ${cuando}: ${e.message}`);
  } finally {
    await cerrar(page);
  }
}

/**
 * Cómo se ven las tarjetas (docs/capsulas.md): cada cápsula abre con su portada (el número y el título), cada tarjeta
 * lleva la barra de la cápsula con un segmento por tarjeta, lleno hasta la suya, y las marcas del texto no quedan a la
 * vista (los diagramas están dibujados, la frase clave resaltada, los títulos sin {tipo}). El color de la unidad llega a
 * 4,5:1 contra el fondo de la portada y el texto del cierre contra el acento, en claro y en oscuro. Con
 * prefers-reduced-motion no hay animaciones; sin él, el texto entra y la frase clave se resalta al llegar. Un chat de un
 * solo globo se rotula «Mensaje».
 */
async function probarTarjetas(ruta) {
  for (const tema of ["light", "dark"]) {
    const contexto = await navegador.newContext({ viewport: { width: 390, height: 844 }, colorScheme: tema, reducedMotion: "reduce" });
    const page = await contexto.newPage();
    await contexto.route("**/api/**", (r) => r.fulfill({ status: 401, contentType: "application/json", body: "{}" }));
    try {
      await page.goto(base + ruta, { waitUntil: "load" });
      await avanceDibujado(page);
      const r = await page.evaluate(() => {
        const problemas = [];
        const rgb = (c) => (c.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
        const lum = (c) => {
          const [r, g, b] = rgb(c).map((v) => {
            v /= 255;
            return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const contraste = (a, b) => {
          const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
          return (x + 0.05) / (y + 0.05);
        };
        let minimo = Infinity;
        for (const li of document.querySelectorAll(".cap-mazo > li[data-id]")) {
          const tarjetas = [...li.querySelectorAll(".cap-tarjeta")];
          if (!tarjetas[0].matches(".cap-t-portada") || !tarjetas[0].querySelector(".cap-numero") || !tarjetas[0].querySelector("h2")) problemas.push(`${li.id}: no abre con su portada`);
          if (![...li.classList].some((c) => c.startsWith("cap-u-"))) problemas.push(`${li.id}: sin el color de la unidad`);
          tarjetas.forEach((t, i) => {
            const barra = t.querySelector(".cap-pasos");
            const [llenos, segmentos] = barra ? ["--i", "--n"].map((v) => Number(getComputedStyle(barra).getPropertyValue(v))) : [0, 0];
            if (segmentos !== tarjetas.length || llenos !== i + 1) problemas.push(`${li.id}, tarjeta ${i + 1}: la barra dice ${llenos} de ${segmentos}`);
            if (!t.querySelector(".cap-pasos .sr-only")?.textContent.includes(String(tarjetas.length))) problemas.push(`${li.id}, tarjeta ${i + 1}: la barra no se lee`);
          });
          const texto = [...li.querySelectorAll("[data-texto]")].map((t) => t.textContent).join(" ");
          if (/==|\{(idea|ejemplo|dialogo|llevarte)\}/.test(texto)) problemas.push(`${li.id}: quedan marcas del texto a la vista`);
          if (li.querySelector("code.language-argumento, code.language-condicional")) problemas.push(`${li.id}: un diagrama sin dibujar`);
          for (const d of li.querySelectorAll(".cap-t-dialogo")) {
            const globos = d.querySelectorAll(".cap-globo").length;
            const rotulo = d.querySelector(".cap-tipo use")?.getAttribute("href");
            if (rotulo !== (globos > 1 ? "#cap-i-dialogo" : "#cap-i-mensaje")) problemas.push(`${li.id}: un chat de ${globos} globo(s) rotulado ${rotulo}`);
          }
          const portada = tarjetas[0];
          const fondo = getComputedStyle(portada).backgroundColor;
          minimo = Math.min(minimo, contraste(getComputedStyle(portada.querySelector(".cap-numero")).color, fondo));
          const llevarte = li.querySelector(".cap-t-llevarte");
          if (llevarte) minimo = Math.min(minimo, contraste(getComputedStyle(llevarte.querySelector(".cap-texto")).color, getComputedStyle(llevarte).backgroundColor));
          const clave = li.querySelector(".cap-t-portada .cap-clave, .cap-t-idea .cap-clave");
          if (clave) minimo = Math.min(minimo, contraste(getComputedStyle(clave).color, getComputedStyle(clave).backgroundImage.match(/rgba?\([^)]*\)/)?.[0] ?? fondo));
        }
        const animada = [...document.querySelectorAll(".cap-panel > *, .cap-texto > *, .cap-clave")].find((x) => getComputedStyle(x).animationName !== "none");
        return { problemas, minimo, animada: animada?.className ?? null };
      });
      assert.deepEqual(r.problemas, []);
      assert.ok(r.minimo >= 4.5, `el color de la unidad llega a ${r.minimo.toFixed(2)}:1 en algún lugar, y tiene que llegar a 4,5:1`);
      assert.equal(r.animada, null, "con prefers-reduced-motion no hay animaciones");
      console.log(`ok ${ruta} (tarjetas en ${tema === "light" ? "claro" : "oscuro"}: portada, barra de la cápsula, marcas dibujadas y contraste ${r.minimo.toFixed(1)}:1 o más)`);
    } catch (e) {
      fallas.push(`${ruta} (tarjetas)`);
      console.error(`FALLA ${ruta} tarjetas (${tema}): ${e.message}`);
    } finally {
      await contexto.close();
    }
  }
  // Sin prefers-reduced-motion, las transiciones de llegada tienen que estar en el CSS armado tal como las lee el
  // navegador: si el armado junta animation y animation-timeline en un atajo, Chrome lo descarta y no queda ninguna.
  const contexto = await navegador.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "no-preference" });
  const page = await contexto.newPage();
  await contexto.route("**/api/**", (r) => r.fulfill({ status: 401, contentType: "application/json", body: "{}" }));
  try {
    await page.goto(base + ruta, { waitUntil: "load" });
    await avanceDibujado(page);
    const r = await page.evaluate(() => {
      const de = (sel) => {
        const x = document.querySelector(sel);
        if (!x) return null;
        const c = getComputedStyle(x);
        return { nombre: c.animationName, linea: c.animationTimeline, corriendo: x.getAnimations().filter((a) => a.timeline instanceof ViewTimeline).length };
      };
      return { soporta: CSS.supports("animation-timeline: view()"), texto: de(".cap-mazo .cap-texto > *"), clave: de(".cap-mazo .cap-clave") };
    });
    assert.ok(r.soporta, "el navegador de la prueba entiende animation-timeline");
    assert.deepEqual(r.texto, { nombre: "cap-entra", linea: "view()", corriendo: 1 }, "el texto de las tarjetas entra al llegar");
    if (r.clave) assert.deepEqual(r.clave, { nombre: "cap-resalta", linea: "view()", corriendo: 1 }, "la frase clave se resalta al llegar");
    console.log(`ok ${ruta} (transiciones de llegada en el CSS armado${r.clave ? ", con la frase clave" : ""})`);
  } catch (e) {
    fallas.push(`${ruta} (transiciones)`);
    console.error(`FALLA ${ruta} transiciones: ${e.message}`);
  } finally {
    await contexto.close();
  }
}

/** Con zoom 200 % en un celu de 390 (195 px de ancho), el rótulo de la unidad de cada portada sigue en un renglón. */
async function probarChipConZoom(ruta) {
  const contexto = await navegador.newContext({ viewport: { width: 195, height: 422 } });
  const page = await contexto.newPage();
  await contexto.route("**/api/**", (r) => r.fulfill({ status: 401, contentType: "application/json", body: "{}" }));
  try {
    await page.goto(base + ruta, { waitUntil: "load" });
    await avanceDibujado(page);
    const problemas = await page.evaluate(async () => {
      await document.fonts.ready;
      const chips = [...document.querySelectorAll(".cap-mazo .cap-chip")];
      if (!chips.length) return ["faltan los rótulos"];
      return chips.flatMap((c) => {
        // Medir el texto, no inferir renglones del alto de la pastilla. Una línea puede tener varios fragmentos.
        const rango = document.createRange();
        rango.selectNodeContents(c);
        const rects = [...rango.getClientRects()].filter((r) => r.width && r.height);
        const caja = c.getBoundingClientRect();
        const id = `${c.closest("li").id}: ${c.textContent}`;
        if (!rects.length) return [`${id} sin texto visible`];
        if (rects.some((r) => r.top >= rects[0].bottom || r.bottom <= rects[0].top)) return [`${id} en varios renglones`];
        if (c.scrollWidth > c.clientWidth || c.scrollHeight > c.clientHeight ||
            rects.some((r) => r.left < caja.left || r.right > caja.right || r.top < caja.top || r.bottom > caja.bottom))
          return [`${id} texto fuera de la pastilla`];
        if (caja.left < 0 || caja.right > document.documentElement.clientWidth) return [`${id} fuera del ancho visible`];
        return [];
      });
    });
    assert.deepEqual(problemas, [], "rótulos de unidad con zoom 200 %");
    console.log(`ok ${ruta} (zoom 200 %: el rótulo de la unidad en un renglón)`);
  } catch (e) {
    fallas.push(`${ruta} (zoom 200 %)`);
    console.error(`FALLA ${ruta} zoom 200 %: ${e.message}`);
  } finally {
    await contexto.close();
  }
}

/**
 * El texto se pliega solo con «Ya leí» o al pararse en la primera pregunta después de haber parado en la última tarjeta
 * de texto: un gesto fuerte desde la última pregunta de una cápsula no pliega la siguiente ni la saltea, y la tecla Fin
 * llega al final sin plegar nada.
 */
async function probarPlegado(ruta) {
  const page = await abrir({ viewport: { width: 390, height: 844 } });
  const contexto = page.context();
  await contexto.route("**/api/**", (r) => r.fulfill({ status: 401, contentType: "application/json", body: "{}" }));
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  const plegadas = () => medir(page, () => [...document.querySelectorAll(".cap-mazo [data-texto][hidden]")].map((t) => t.closest("li").id));
  try {
    await page.goto(base + ruta, { waitUntil: "load" });
    await avanceDibujado(page);
    const capsulas = page.locator(".cap-mazo > li[data-id]");
    if ((await conTope(page, "contar las cápsulas", () => capsulas.count())) < 2) {
      console.log(`ok ${ruta} (plegado: una sola cápsula, nada que probar)`);
      return;
    }
    // La tecla Fin, desde arriba: al final de la página, sin plegar nada en el camino.
    // El desplazamiento suave de una página larga (en inglés, más) puede seguir en marcha un rato: se mide cuando para.
    await desplazar(page, () => page.locator("body").press("End"));
    const fin = await medir(page, () => ({ y: Math.ceil(scrollY), alto: innerHeight, total: document.documentElement.scrollHeight }));
    assert.ok(fin.y + fin.alto >= fin.total - 2, `la tecla Fin llega al final de la página (scrollY ${fin.y}, innerHeight ${fin.alto}, scrollHeight ${fin.total})`);
    assert.deepEqual(await plegadas(), [], "la tecla Fin no pliega los textos que cruza");
    await desplazar(page, () => page.locator("body").press("Home"));
    // Contestada la primera, un gesto fuerte desde su última pregunta deja la siguiente sin plegar, en su texto.
    const primera = capsulas.nth(0);
    const segunda = capsulas.nth(1);
    await contestarTarjeta(primera);
    await desplazar(page, () => primera.locator("[data-pregunta-tarjeta]").last().evaluate((t) => t.scrollIntoView({ block: "start" })));
    await desplazar(page, async () => (await contexto.newCDPSession(page)).send("Input.synthesizeScrollGesture", { x: 195, y: 600, yDistance: -4 * 844, speed: 8000, gestureSourceType: "mouse" }));
    assert.deepEqual(await plegadas(), [], "un gesto fuerte no pliega el texto de la cápsula siguiente");
    assert.equal(await segunda.getAttribute("data-fase"), "leyendo");
    const arriba = await medir(page, () => {
      const hilo = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);
      const t = [...document.querySelectorAll(".cap-mazo .cap-tarjeta")].find((x) => x.offsetParent !== null && Math.abs(x.getBoundingClientRect().top - hilo) < 4);
      return t ? `${t.closest("li")?.id} ${t.matches("[data-texto]") ? "texto" : "otra"}` : "ninguna";
    });
    assert.equal(arriba, `${await segunda.getAttribute("id")} texto`, "aterriza en el texto de la siguiente, no en su pregunta");
    // Leyendo de a una: parado en la última tarjeta de texto y después en la primera pregunta, el texto se pliega.
    await desplazar(page, () => segunda.locator("[data-ya]").evaluate((x) => x.closest(".cap-tarjeta").scrollIntoView({ block: "start" })));
    assert.deepEqual(await plegadas(), [], "en la última tarjeta de texto, todavía no se pliega");
    await desplazar(page, () => segunda.locator("[data-pregunta-tarjeta]").first().evaluate((x) => x.scrollIntoView({ block: "start" })));
    assert.equal(await segunda.getAttribute("data-fase"), "preguntas", "al pararse en la pregunta después de leer, el texto se pliega");
    assert.deepEqual(errores, []);
    console.log(`ok ${ruta} (plegado: ni un gesto fuerte ni la tecla Fin pliegan texto sin leer)`);
  } catch (e) {
    fallas.push(`${ruta} (plegado)`);
    console.error(`FALLA ${ruta} plegado: ${e.message}`);
  } finally {
    await cerrar(page);
  }
}

/**
 * Pantallas bajas: en 360 × 740 y en 390 × 664 cada tarjeta contestada entra; con la barra del navegador a la vista (360 × 684), al
 * terminar cada cápsula «Seguir» queda a la vista.
 */
async function probarPantallaBaja(ruta) {
  for (const [ancho, alto, todo] of [[360, 740, true], [390, 664, true], [360, 684, false]]) {
    const contexto = await navegador.newContext({ viewport: { width: ancho, height: alto } });
    const page = await contexto.newPage();
    await contexto.route("**/api/**", (r) => r.fulfill({ status: 401, contentType: "application/json", body: "{}" }));
    const errores = [];
    page.on("pageerror", (e) => errores.push(e.message));
    try {
      await page.goto(base + ruta, { waitUntil: "load" });
      await avanceDibujado(page);
      for (const li of await page.locator(".cap-mazo > li[data-id]").all()) {
        await contestarTarjeta(li, false);
        const seguir = li.locator(".cap-siguiente");
        const caja = await seguir.boundingBox();
        const hilo = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop));
        assert.ok(caja && caja.y >= hilo - 1 && caja.y + caja.height <= alto + 1, `${await li.getAttribute("id")}: contestada, «Seguir» queda a la vista (y=${caja?.y}, alto=${caja?.height})`);
      }
      if (todo) {
        const noEntran = await page.evaluate(() => {
          const disponible = innerHeight - parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);
          return [...document.querySelectorAll(".cap-mazo .cap-tarjeta")].filter((t) => t.offsetParent !== null && t.scrollHeight > disponible + 1).map((t) => t.closest("li").id);
        });
        assert.deepEqual(noEntran, [], `contestadas, tarjetas que no entran en ${ancho} × ${alto}`);
      }
      assert.deepEqual(errores, []);
      console.log(`ok ${ruta} (${ancho} × ${alto}: contestadas, ${todo ? "todas entran" : "Seguir a la vista"})`);
    } catch (e) {
      fallas.push(`${ruta} (${ancho} × ${alto})`);
      console.error(`FALLA ${ruta} ${ancho} × ${alto}: ${e.message}`);
    } finally {
      await contexto.close();
    }
  }
}

/**
 * Con el dedo, a 320, 390 y 430 px: los enlaces del índice del curso, el nombre del curso en la línea fija y el del sitio en
 * el pie miden 44 px o más, sin pisar a otro, y tocar a 1 px de cada borde abre el suyo y no el de al lado. La línea fija no
 * crece, el foco se ve entero, sin tapar el texto del enlace ni el de al lado o de abajo, y la página no se corre de costado.
 * En un atajo, los suyos: el título en el plan y «Plan».
 */
async function probarCapsulasTactil(ruta) {
  const curso = ruta.replace(/[^/]+\/$/, "");
  const [indice, barra] = ruta.includes("/atajos/") ? ["a.fila-titulo[href]", ".recorrido-plan"] : [".cap-unidad-lista a", ".cap-hilo-curso"];
  for (const ancho of [320, 390, 430])
    for (const [pagina, selector] of [[curso, indice], [ruta, barra], [ruta, ".gufa-pie .nombre a"]]) {
      const cuando = `${pagina} «${selector}» a ${ancho} px`;
      const contexto = await navegador.newContext({ viewport: { width: ancho, height: 664 }, hasTouch: true, isMobile: true });
      const page = await contexto.newPage();
      await contexto.route("**/api/**", (r) => r.fulfill({ status: 401, contentType: "application/json", body: "{}" }));
      try {
        await page.goto(base + pagina, { waitUntil: "load" });
        const enlaces = await page.evaluate(async (selector) => {
          for (const d of document.querySelectorAll("details")) d.open = true;
          document.documentElement.style.scrollSnapType = "none"; // Acá se mide y se toca; el encaje va en su prueba.
          await document.fonts.ready;
          // Se anota qué enlace recibe cada toque, sin salir de la página.
          window.tocado = null;
          addEventListener("click", (e) => { e.preventDefault(); window.tocado = e.target.closest("a")?.dataset.toque ?? "otro"; }, true);
          const suyos = [...document.querySelectorAll(selector)].filter((e) => e.checkVisibility());
          suyos.forEach((e, i) => (e.dataset.toque = String(i)));
          const cajas = (e) => [...e.getClientRects()];
          // Sin margen: una fracción de píxel ya le roba el toque al vecino. La centésima es por el redondeo de las cuentas.
          const pisa = (a, b) => a.left < b.right - 0.01 && b.left < a.right - 0.01 && a.top < b.bottom - 0.01 && b.top < a.bottom - 0.01;
          const todos = [...document.querySelectorAll("a, button, summary, select")].filter((e) => e.checkVisibility() && !(document.querySelector(".cap-hilo")?.contains(e) && !suyos.includes(e)));
          return suyos.map((e) => ({
            texto: e.textContent.trim().slice(0, 40),
            alto: Math.min(...cajas(e).map((r) => r.height)),
            ancho: Math.max(...cajas(e).map((r) => r.width)),
            pisa: selector === ".cap-hilo-curso" ? [] : todos.filter((x) => x !== e && cajas(e).some((a) => cajas(x).some((b) => pisa(a, b)))).map((x) => x.textContent.trim().slice(0, 40)),
          }));
        }, selector);
        assert.ok(enlaces.length > 0, "no encontré el enlace");
        assert.deepEqual(enlaces.filter((e) => e.alto < 44 || e.ancho < 44 || e.pisa.length), [], "miden menos de 44 px o pisan a otro");
        for (const i of new Set([0, Math.min(1, enlaces.length - 1), enlaces.length - 1])) {
          const enlace = page.locator(`[data-toque="${i}"]`);
          const r = await enlace.evaluate((e, fijo) => {
            // El de la línea fija, pegado arriba, como se lo encuentra al leer.
            if (fijo) document.querySelector(".cap-mazo").scrollIntoView({ block: "start", behavior: "instant" });
            else e.scrollIntoView({ block: "center", behavior: "instant" });
            const { left, top, right, bottom } = e.getClientRects()[0];
            return { left: Math.ceil(left) + 1, top, arriba: Math.ceil(top) + 1, right: Math.floor(right) - 1, bottom: Math.floor(bottom) - 1 };
          }, selector === ".cap-hilo-curso");
          assert.ok(r.top >= -0.5, `la zona queda ${-r.top}px afuera de la pantalla`);
          for (const [x, y] of [[0.5, 0], [0, 1], [0.5, 1], [0, 0.5], [1, 0.5]]) {
            await page.evaluate(() => (window.tocado = null));
            await page.touchscreen.tap(r.left + x * (r.right - r.left), r.arriba + y * (r.bottom - r.arriba));
            await page.waitForFunction(() => window.tocado !== null, null, { timeout: 2000 });
            assert.equal(await page.evaluate(() => window.tocado), String(i), `tocar el borde (${x}, ${y}) de «${enlaces[i].texto}» abre otro`);
          }
        }
        const m = await page.evaluate(() => ({ corrida: document.documentElement.scrollWidth - document.documentElement.clientWidth, hilo: document.querySelector(".cap-hilo")?.offsetHeight, previsto: Math.round(parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)) }));
        assert.ok(m.corrida <= 0, `la página se corre ${m.corrida} px de costado`);
        if (m.hilo) assert.equal(m.hilo, m.previsto, "la línea fija cambió de alto");
        // El foco, llegando con el teclado: el borde de 3 px entra entero en la pantalla y no tapa ningún texto, propio ni ajeno.
        await page.keyboard.press("Tab");
        for (let i = 0; i < enlaces.length; i++) {
          const foco = await page.locator(`[data-toque="${i}"]`).evaluate((e, fijo) => {
            e.focus({ focusVisible: true, preventScroll: true });
            if (!fijo) e.scrollIntoView({ block: "center", behavior: "instant" });
            // Lo dibuja el enlace, el texto de adentro o su ::after.
            const conBorde = (s) => s.outlineStyle === "solid" && s.outlineWidth === "3px";
            const despues = getComputedStyle(e, "::after");
            const suyo = [e, ...e.querySelectorAll("*")].find((x) => conBorde(getComputedStyle(x)));
            let cajas;
            if (suyo) cajas = [...suyo.getClientRects()].map((r) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom }));
            else if (despues.content !== "none" && conBorde(despues)) {
              const r = e.getBoundingClientRect();
              cajas = [{ left: r.left + parseFloat(despues.left), top: r.top + parseFloat(despues.top), right: r.right - parseFloat(despues.right), bottom: r.bottom - parseFloat(despues.bottom) }];
            } else return { falta: true };
            const lejos = parseFloat((suyo ? getComputedStyle(suyo) : despues).outlineOffset);
            // Un enlace partido en renglones lleva un borde alrededor de cada uno: tapa lo que cae en su grosor.
            const crecer = (r, n) => ({ left: r.left - n, top: r.top - n, right: r.right + n, bottom: r.bottom + n });
            const cruza = (a, b) => a.left < b.right - 0.01 && b.left < a.right - 0.01 && a.top < b.bottom - 0.01 && b.top < a.bottom - 0.01;
            const adentro = (a, b) => a.left >= b.left - 0.01 && a.right <= b.right + 0.01 && a.top >= b.top - 0.01 && a.bottom <= b.bottom + 0.01;
            const tapados = [];
            const textos = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
            for (let n; (n = textos.nextNode()); ) {
              if (!n.data.trim() || !n.parentElement.checkVisibility()) continue;
              if (n.parentElement.offsetWidth === 1 && n.parentElement.offsetHeight === 1) continue; // Solo para lectores de pantalla.
              // La línea fija tapa lo que pasa por debajo: con uno de adentro, solo cuenta lo de adentro, y al revés.
              if (!!n.parentElement.closest(".cap-hilo, .recorrido") !== !!e.closest(".cap-hilo, .recorrido")) continue;
              const rango = document.createRange();
              rango.setStart(n, n.data.length - n.data.trimStart().length);
              rango.setEnd(n, n.data.trimEnd().length);
              // Lo que se corta con «…» llega hasta donde se corta.
              const corte = getComputedStyle(n.parentElement).textOverflow === "ellipsis" ? n.parentElement : null;
              const tope = corte ? corte.getBoundingClientRect().right - parseFloat(getComputedStyle(corte).paddingRight) : Infinity;
              for (const { left, top, right, bottom } of rango.getClientRects()) {
                const texto = { left, top, right: Math.min(right, tope), bottom };
                if (texto.right <= left) continue;
                if (cajas.some((c) => cruza(texto, crecer(c, lejos + 3)) && !adentro(texto, crecer(c, lejos)))) tapados.push(n.data.trim().slice(0, 40));
              }
            }
            return { arriba: Math.min(...cajas.map((c) => c.top)) - lejos - 3, tapados };
          }, selector === ".cap-hilo-curso");
          assert.ok(!foco.falta && foco.arriba >= -0.5, `el foco de «${enlaces[i].texto}» no se ve entero: ${JSON.stringify(foco)}`);
          assert.deepEqual(foco.tapados, [], `el borde de foco de «${enlaces[i].texto}» tapa texto`);
        }
        console.log(`ok ${cuando} (${enlaces.length} de 44 px o más, hasta el borde)`);
      } catch (e) {
        fallas.push(cuando);
        console.error(`FALLA ${cuando}: ${e.message}`);
      } finally {
        await contexto.close();
      }
    }
}

/** Sin JS: todas las cápsulas en fila, cada pregunta con su respuesta en un plegable. */
async function probarCapsulasSinJs(ruta) {
  const contexto = await navegador.newContext({ javaScriptEnabled: false });
  const page = await contexto.newPage();
  try {
    await page.goto(base + ruta, { waitUntil: "load" });
    const tarjetas = await page.locator(".cap-mazo > li[data-id]").count();
    assert.ok(tarjetas > 0);
    for (const t of await page.locator(".cap-mazo > li[data-id]").all()) assert.ok(await t.isVisible(), "sin JS se ven todas");
    assert.ok(await page.locator(".cap-respuesta > summary").first().isVisible(), "sin JS, la respuesta está en un plegable");
    assert.ok(await page.locator(".cap-preguntas").first().isVisible(), "sin JS, las preguntas se ven debajo del texto");
    assert.ok(!(await page.locator("[data-preguntame]").first().isVisible()), "sin JS no hay «Ya leí, preguntame»");
    console.log(`ok ${ruta} (sin JS: ${tarjetas} cápsulas en fila)`);
  } catch (e) {
    fallas.push(`${ruta} (sin JS)`);
    console.error(`FALLA ${ruta} sin JS: ${e.message}`);
  } finally {
    await contexto.close();
  }
}

/**
 * El orden y Seguir alrededor de la decisión: previa → repaso → decisión → lo demás. Mientras falte la previa o el repaso,
 * la decisión está cerrada (ni Seguir ni su dirección llevan ahí), así Seguir nunca lleva a una pantalla que vuelve
 * atrás. Desde la decisión, Seguir dice «Seguir: <título del paso siguiente>» y lleva a ese paso. Desde una lectura o un
 * recurso, Seguir lo da por hecho: el contador y la barra suben, el tiempo que queda baja y queda así al recargar, sin
 * en el navegador. Un doble toque en Seguir cuenta un solo paso.
 */
async function probarSeguirDesdeDecision(page) {
  const idioma = new URL(page.url()).pathname.startsWith("/en/") ? "en" : "es";
  const textos = JSON.parse(readFileSync(join(raizRepo, `site/src/textos/${idioma}.json`), "utf8"));
  const visible = () => page.locator(".gufa-pantalla:not([hidden])").getAttribute("id");
  const seguir = page.locator("#paso-seguir");
  const cifras = () =>
    page.evaluate(() => ({
      hechos: Number(document.querySelector("#progreso-hechos").textContent.match(/\d+/)[0]),
      // Los minutos que quedan: los de los pasos sin hacer (el texto los redondea).
      minutos: [...document.querySelectorAll(".gufa-paso:not(.completo)")].reduce((a, p) => a + Number(p.dataset.min ?? 0), 0),
      resta: document.querySelector("#progreso-resta").textContent,
      barra: document.querySelectorAll(".gufa-progreso-barra span.hecho").length,
    }));
  await page.locator("#clase[data-listo]").waitFor({ state: "attached", timeout: 5000 });
  const { antes, despues, tituloDespues, tipoDespues } = await page.evaluate(() => {
    const pantallas = [...document.querySelectorAll(".gufa-pantalla")];
    const k = pantallas.findIndex((p) => p.id === "decision");
    const sig = pantallas[k + 1];
    return { antes: pantallas.slice(0, k).map((p) => p.id), despues: sig?.id ?? null, tituloDespues: sig?.dataset.titulo || sig?.dataset.tipoNombre, tipoDespues: sig?.dataset.tipo };
  });
  assert.ok(antes.length > 0, "la decisión no tiene una pregunta previa antes");

  // Con la previa sin hacer: Seguir no se ofrece (no hay adónde avanzar), y la decisión no se abre por su dirección ni por el índice.
  assert.equal(await visible(), antes[0], "la clase no arranca en la pregunta previa");
  assert.ok(await seguir.isHidden(), `con la previa sin hacer, Seguir se ofrece: «${await seguir.textContent()}»`);
  assert.ok(await page.locator("#paso-falta").isVisible(), "con la previa sin hacer, no dice que falta terminarla");
  assert.equal(await page.locator(".gufa-indice-decision a").getAttribute("aria-disabled"), "true", "en el índice, la decisión se abre antes de la previa");
  await page.evaluate(() => (location.hash = "decision"));
  await page.waitForFunction(() => location.hash !== "#decision", null, { timeout: 5000 });
  assert.equal(await visible(), antes[0], "la decisión se abrió por su dirección antes de la previa");

  // Previa y repaso hechos, con su botón: recién ahí aparece la decisión, y el contador cuenta cada uno.
  for (let i = 0; i < antes.length; i++) {
    const id = antes[i];
    assert.equal(await visible(), id, `el paso ${id} no se ve en su turno`);
    assert.ok(await seguir.isHidden(), `con ${id} sin hacer, Seguir se ofrece: «${await seguir.textContent()}»`);
    assert.ok(await completarActual(page), `no sé completar ${id}`);
    await page.locator(`#${id}.completo`).waitFor({ state: "attached", timeout: 5000 });
    assert.equal((await cifras()).hechos, i + 1, `el contador no subió al hacer ${id}`);
    // Un chequeo se queda en su devolución: Seguir lleva a lo que viene.
    if ((await visible()) === id) await seguir.click();
  }
  await page.locator("#decision:not([hidden])").waitFor({ timeout: 5000 });
  assert.ok(await page.locator("#decision input[name=decision]").first().isEnabled(), "con la previa y el repaso hechos, la decisión sigue cerrada");

  // Desde la decisión: Anterior vuelve al último paso de antes y Seguir dice adónde avanza, sin rótulos de pasos de antes.
  assert.equal(await page.locator("#paso-anterior").getAttribute("href"), `#${antes.at(-1)}`);
  // Sin elegir, Seguir no aparece (como en cualquier paso con algo para contestar) y dice qué falta. «Todavía no sé»
  // cuenta como elección: se guarda así, sin nota, y abre Seguir.
  assert.ok(await seguir.isHidden(), "en la decisión sin elegir, Seguir se ofrece");
  assert.equal(await page.locator("#paso-falta").textContent(), textos.recorrido.faltaDecision, "en la decisión sin elegir, no dice que falta elegir");
  const nose = page.locator('#decision input[name=decision][value="nose"]');
  assert.equal((await nose.locator("xpath=..").textContent()).trim(), textos.decision.noSe);
  await nose.check();
  await seguir.waitFor({ timeout: 5000 });
  const guardada = await page.evaluate(() => {
    const c = document.querySelector("#clase");
    const d = document.querySelector("#decision");
    return JSON.parse(localStorage.getItem(`gufa:${c.dataset.carrera}:${c.dataset.clase}`)).autoev[d.dataset.decision];
  });
  assert.deepEqual(guardada, { respuesta: "nose", correcta: null }, "«Todavía no sé» no se guardó como elección sin nota");
  // La devolución invita a arriesgar ahora: si alguna parece más probable, elegirla (equivocarse antes de leer también ayuda).
  const n = await page.locator("#decision").evaluate((d) => Number(document.querySelector(`.gufa-paso[data-paso="${d.dataset.paso}"]`).dataset.i) + 1);
  assert.equal(await page.locator("#decision .gufa-decision-elegida").textContent(), textos.decision.elegisteNoSe.replace("{n}", n), "al elegir «Todavía no sé», la devolución no invita a arriesgar");
  if (despues) {
    const esperado = `${textos.recorrido.seguirA.replace("{paso}", tituloDespues)} →`;
    assert.equal((await seguir.textContent()).trim().replace(/\s+/g, " "), esperado, "Seguir desde la decisión no nombra el paso siguiente");
    assert.equal(await seguir.getAttribute("href"), `#${despues}`, "Seguir desde la decisión no lleva al paso siguiente");
    assert.ok(!(await seguir.textContent()).includes(textos.tipo.pregunta_previa), "Seguir desde la decisión nombra la pregunta previa");
    await seguir.click();
    await page.locator(`#${despues}:not([hidden])`).waitFor({ timeout: 5000 });
  }

  // Seguir en una lectura o un recurso lo da por hecho, al momento y después de recargar.
  if (despues && (tipoDespues === "lectura" || tipoDespues === "recurso")) {
    const antesDe = await cifras();
    assert.ok(await seguir.isVisible(), `en ${tipoDespues}, Seguir no se ofrece`);
    await seguir.click();
    await page.locator(`#${despues}.completo`).waitFor({ state: "attached", timeout: 5000 });
    const ahora = await cifras();
    assert.equal(ahora.hechos, antesDe.hechos + 1, "Seguir en una lectura no subió el contador");
    assert.equal(ahora.barra, antesDe.barra + 1, "Seguir en una lectura no avanzó la barra");
    const min = Number(await page.locator(`#${despues}`).getAttribute("data-min"));
    assert.equal(ahora.minutos, antesDe.minutos - min, "Seguir en una lectura no bajó el tiempo que queda");
    await page.reload({ waitUntil: "load" });
    await page.locator("#clase[data-listo]").waitFor({ state: "attached", timeout: 5000 });
    assert.deepEqual(await cifras(), ahora, "al recargar, el progreso no quedó");

    // Un doble toque en Seguir, en la lectura siguiente: un solo paso más.
    const otra = await page.evaluate(() => {
      const a = document.querySelector(".gufa-paso.actual");
      return a && (a.dataset.tipo === "lectura" || a.dataset.tipo === "recurso") ? a.id : null;
    });
    if (otra) {
      await irAlActual(page);
      await seguir.dblclick();
      await page.locator(`#${otra}.completo`).waitFor({ state: "attached", timeout: 5000 });
      await page.waitForTimeout(300);
      assert.equal((await cifras()).hechos, ahora.hechos + 1, "Seguir con doble toque no contó un solo paso");
    }
  }

  // En el chequeo donde vuelve la pregunta, «Todavía no sé» se compara como «no sabías»; Mi avance también lo dice.
  const { pregunta, correcta, textoCorrecta } = await page.evaluate(() => {
    const d = document.querySelector("#decision");
    const q = document.querySelector(`.gufa-pregunta[data-pregunta="${d.dataset.pregunta}"]`);
    const r = d.querySelector(`input[name=decision][value="${q.dataset.correcta}"]`);
    const opcion = r.parentElement.cloneNode(true);
    for (const f of opcion.querySelectorAll(".katex")) f.replaceWith("\0"); // en Mi avance, una fórmula se lee como está escrita: $…$
    return { pregunta: d.dataset.pregunta, correcta: q.dataset.correcta, textoCorrecta: opcion.textContent.trim() };
  });
  await page.evaluate(([q, c]) => {
    const k = `gufa:${document.querySelector("#clase").dataset.carrera}:${document.querySelector("#clase").dataset.clase}`;
    const v = JSON.parse(localStorage.getItem(k));
    v.autoev[q] = { respuesta: c, correcta: true };
    localStorage.setItem(k, JSON.stringify(v));
  }, [pregunta, correcta]);
  await page.reload({ waitUntil: "load" });
  await page.locator("#clase[data-listo]").waitFor({ state: "attached", timeout: 5000 });
  const antesDeLeer = page.locator(`.gufa-pregunta[data-pregunta="${pregunta}"] .gufa-antes`);
  await assertTexto(antesDeLeer, /\S/);
  assert.equal(await antesDeLeer.textContent(), textos.decision.noSabiaBien, "el chequeo no compara «Todavía no sé» como «no sabías»");
  const ruta = new URL(page.url()).pathname;
  await page.goto(new URL(`${ruta.startsWith("/en/") ? "/en" : ""}/mi-avance/`, page.url()).href, { waitUntil: "load" });
  const tarjeta = page.locator(`[data-decisiones-lista] a[href="${ruta}#decision"]`).locator("xpath=ancestor::li");
  await tarjeta.waitFor({ state: "attached", timeout: 5000 });
  const dice = textos.avance.decisiones.noSabiaBien.replace("{despues}", () => textoCorrecta).split("\0").map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\$[^$]+\\$");
  assert.match(await tarjeta.locator(".tarjeta-texto").textContent(), new RegExp(`^${dice}$`), "Mi avance no dice «no sabías»");
  assert.equal(await tarjeta.locator(".num.ok").count(), 1, "respondida bien después, Mi avance no la marca bien");
  return `orden ${antes.length} paso(s) → decisión → ${despues}, Seguir aparece al elegir y nombra lo que viene`;
}

async function assertTexto(locator, re, como = "texto") {
  await locator.waitFor({ state: "attached" });
  const leer = () => (como === "html" ? locator.innerHTML() : locator.textContent());
  for (let i = 0; i < 50 && !re.test((await leer()) ?? ""); i++) await new Promise((ok) => setTimeout(ok, 100));
  assert.match((await leer()) ?? "", re);
}

if (opciones.registro) {
  writeFileSync(opciones.registro, JSON.stringify({ parte: Number(opciones.parte), de: Number(opciones.de), huella: huella(ids), segundos: Math.round((performance.now() - inicio) / 1000), hechas, fallas }, null, 1));
}
if (fallas.length) {
  console.error(`\nFallaron ${fallas.length} de ${mias.length} pruebas:\n  ${fallas.join("\n  ")}`);
  process.exit(1);
}
if (mias.length < pruebas.length) {
  console.log(`\nParte ${opciones.parte} de ${opciones.de}: ${mias.length} de las ${pruebas.length} pruebas, sin errores.`);
  process.exit(0);
}
console.log(`\n${lista.length} clases recorridas sin errores${comunes ? `, ${comunes} de tramos comunes` : ""}.`);
if (conEvaluarte.length) console.log(`${conEvaluarte.length} páginas de tramo con «Evaluarte» y ${conVerdaderoFalso.length} de verdadero o falso, sin errores.`);
if (conDesafio.length) console.log(`${conDesafio.length} páginas de desafío con «Pasé las pruebas», sin errores.`);
if (conDecision.length) console.log(`${conDecision.length} clase(s) con decisión antes de leer, sin errores.`);
if (conMedios.length) console.log(`${conMedios.length} página(s) con imágenes, fórmulas o diagramas, sin errores.`);
if (conCapsulas.length) console.log(`${conCapsulas.length} unidad(es) de cursos en cápsulas y ${conRepasoCapsulas.length} página(s) de repaso, sin errores.`);
