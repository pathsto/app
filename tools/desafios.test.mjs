// El contrato de los desafíos que se validan con un asistente (docs/formato.md), sobre una copia de la carrera de ejemplo.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { raiz } from "./carrera.mjs";
import { archivosParaBajar, conAsistente, TOPE_VALIDADOR } from "./desafios.mjs";
import { DESAFIO, desafioConAsistente, enIngles, pregunta } from "./fixtures/desafio-asistente.mjs";
import { validarContenido } from "./validar.mjs";
import { juntar } from "../site/src/lib/llevar.ts";
import { nuevoLogrado, ultimoLogrado } from "../site/src/lib/logrado.ts";

process.env.BASES = join(raiz, "tools/ejemplo-base");
const D = DESAFIO;

/** Los errores y avisos del desafío 1 del ejemplo, pasado a uno con asistente bien hecho y cambiado con «cambiar». */
function validar(t, cambiar = () => {}) {
  const dir = mkdtempSync(join(tmpdir(), "gufa-desafio-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cambiar(desafioConAsistente(dir));
  const r = validarContenido(dir);
  return { errores: r.errores.map((e) => e.replaceAll(`${dir}/`, "")), avisos: r.avisos };
}
const publicado = (x) => x.json("desafio.json", (d) => { d.estado = "publicada"; });

test("un desafío con asistente bien hecho no tiene errores", (t) => {
  for (const cambiar of [
    undefined,
    publicado,
    (x) => { x.escribir("datos.csv", "a,b\n"); x.escribir("papeles.txt", "Hola"); x.escribir("papeles.en.txt", "Hi"); x.json("desafio.json", (d) => { d.archivos = ["datos.csv", "papeles.txt"]; }); x.texto("consigna.md", "Usá [los datos](datos.csv), [la clase](../../clases/01-contar-renglones/) y [esto](https://example.org/x). `[no](es-un-enlace.md)`\n"); },
    (x) => { x.escribir(".DS_Store", "x"); x.escribir("datos.csv", "a"); x.json("desafio.json", (d) => { d.archivos = ["datos.csv"]; }); x.texto("consigna.md", "[Los datos](dat%6Fs.csv)\n"); },
    (x) => x.preguntas([pregunta("una")]),
    (x) => x.preguntas(["a", "b", "c", "d", "e"].map((id) => pregunta(id))),
    (x) => { x.escribir("mapa.svg", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>'); x.texto("comparar.md", "![Un mapa](mapa.svg)\n"); },
    (x) => x.texto("validador.md", `[Afuera](https://example.org/)${"á".repeat(TOPE_VALIDADOR - 30)}`),
  ]) assert.deepEqual(validar(t, cambiar).errores, [], String(cambiar));
});

test("los errores de un desafío con asistente", (t) => {
  const datos = (fn) => (x) => x.json("desafio.json", fn);
  const casos = [
    ...["consigna.md", "validador.md", "comparar.md"].map((f) => [(x) => x.borrar(f), new RegExp(`^${D}: falta ${f}$`)]),
    ...Object.entries({ red: false, semillas_ci: 3, escrita: { rubrica: "rubrica.md", palabras_max: 150, sin_ia: true }, pruebas: [] }).map(([k, v]) => [datos((d) => { d[k] = v; }), new RegExp(`desafio\\.json: se valida con un asistente y no lleva «${k}»$`)]),
    ...["entorno", "pruebas", "solucion", "trampas"].map((f) => [(x) => { mkdirSync(x.en(f)); x.escribir(`${f}/algo.sh`, ""); }, new RegExp(`: se valida con un asistente y trae ${f}/, que es de los desafíos con pruebas$`)]),
    [(x) => x.escribir("rubrica.md", "Hola"), /: se valida con un asistente y trae rubrica\.md, que es/],
    [datos((d) => { d.validacion = "ia"; }), /desafio\.json: «validacion» es "ia", y tiene que ser "pruebas" o "agente"$/],
    [(x) => x.escribir("datos.csv", "a"), /: hay datos\.csv y desafio\.json no lo nombra en archivos$/],
    [(x) => { mkdirSync(x.en("mas")); x.escribir("mas/datos.csv", "a"); }, /: hay mas\/datos\.csv, y los archivos de trabajo van sueltos/],
    [(x) => x.escribir("papeles.en.txt", "a"), /: hay papeles\.en\.txt, y falta papeles\.txt, del que es la traducción$/],
    [datos((d) => { d.archivos = ["datos.csv"]; }), /desafio\.json: archivos nombra datos\.csv, que no existe$/],
    [datos((d) => { d.archivos = ["validador.md"]; }), /archivos nombra validador\.md, que no es un archivo de trabajo$/],
    [datos((d) => { d.archivos = ["../tramo.json"]; }), /desafio\.json: archivos nombra "\.\.\/tramo\.json", y un archivo de trabajo va suelto/],
    [(x) => x.escribir("año 1.csv", "a"), /: hay año 1\.csv, y un archivo de trabajo va suelto en la carpeta y se llama/],
    [(x) => { x.escribir("papeles.en.txt", "a"); x.json("desafio.json", (d) => { d.archivos = ["papeles.en.txt"]; }); }, /archivos nombra papeles\.en\.txt, que es una traducción: se nombra papeles\.txt/],
    [(x) => { symlinkSync("/etc/hostname", x.en("datos.csv")); x.json("desafio.json", (d) => { d.archivos = ["datos.csv"]; }); }, /datos\.csv: es un enlace simbólico, y va el archivo$/],
    [(x) => { x.escribir("datos.csv", "a"); symlinkSync("../../tramo.json", x.en("datos.en.csv")); x.json("desafio.json", (d) => { d.archivos = ["datos.csv"]; }); }, /datos\.en\.csv: es un enlace simbólico/],
    [(x) => { x.escribir("datos.csv", Buffer.alloc(5 * 1024 * 1024 + 60_000)); x.json("desafio.json", (d) => { d.archivos = ["datos.csv"]; }); }, /datos\.csv: pesa 5\.1 MB, y el tope es 5$/],
    [(x) => { x.escribir("ver.html", "<p>"); x.json("desafio.json", (d) => { d.archivos = ["ver.html"]; }); }, /ver\.html: es una página web/],
    [(x) => { x.escribir("ver.htm", "<p>"); x.json("desafio.json", (d) => { d.archivos = ["ver.htm"]; }); }, /ver\.htm: es una página web/],
    [(x) => { x.escribir("datos.csv", "a"); x.json("desafio.json", (d) => { d.archivos = ["datos.csv"]; }); const c = resolve(x.en(".")), real = x.en("../../../../de-verdad"); renameSync(c, real); symlinkSync(real, c); }, /datos\.csv: la carpeta 01-contar-registros es un enlace simbólico/],
    [(x) => x.escribir("validador.md", " \n"), /validador\.md: está vacío$/],
    [(x) => x.texto("comparar.md", "Bien.\n", "\n"), /comparar\.en\.md: está vacío$/],
    [(x) => x.texto("consigna.md", "[Eso](/etc/hostname)\n"), /consigna\.md: enlaza a \/etc\/hostname, que queda fuera del repo$/],
    [(x) => x.texto("consigna.md", `[Eso](${"../".repeat(20)}etc/hostname)\n`), /consigna\.md: enlaza a .*, que queda fuera del repo$/],
    [(x) => { x.escribir("mapa.gif", "a"); x.texto("consigna.md", "![Un mapa](mapa.gif)\n"); }, /: hay mapa\.gif y desafio\.json no lo nombra/, 2],
    [(x) => x.texto("consigna.md", "[Eso](no-esta.md)\n"), /consigna\.md: enlaza a no-esta\.md, que no existe$/],
    [(x) => x.texto("comparar.md", "Bien.\n", "[That](not-here.md)\n"), /comparar\.en\.md: enlaza a not-here\.md, que no existe$/],
    [(x) => x.texto("validador.md", "[La consigna](consigna.md)\n"), /validador\.md: tiene un enlace relativo \(consigna\.md\), y se copia como texto/],
    [(x) => x.texto("validador.md", "Bien.\n", '<a href="consigna.md">x</a>\n'), /validador\.en\.md: tiene un enlace relativo \(consigna\.md\)/],
    [(x) => x.texto("validador.md", "![Algo](https://example.org/a.png)\n"), /validador\.md: tiene una imagen \(https:/, 2],
    [(x) => x.texto("validador.md", "a".repeat(TOPE_VALIDADOR + 1)), /validador\.md: tiene 25001 caracteres, y el tope es 25000/],
    [(x) => x.preguntas([]), /preguntas: must NOT have fewer than 1/],
    [(x) => x.preguntas(["a", "b", "c", "d", "e", "f"].map((id) => pregunta(id))), /preguntas: must NOT have more than 5/],
    [(x) => x.preguntas([{ id: "a", tipo: "abierta", enunciado: "¿Por qué son tres?", explicacion: "Porque hay tres.", respuesta_modelo: "Hay tres registros." }]), /autoevaluacion\.json: la pregunta a no es de opción$/],
    [(x) => x.preguntas([pregunta("a", { correcta: 2 })]), /la pregunta a marca como correcta una opción que no existe$/],
    [(x) => x.preguntas([pregunta("a"), pregunta("a")]), /la pregunta a está repetida$/],
  ];
  for (const [cambiar, dice, cuantos = 1] of casos) {
    const { errores } = validar(t, cambiar);
    assert.equal(errores.length, cuantos, `${dice}: ${errores.join("\n")}`);
    assert.match(errores.find((e) => dice.test(e)) ?? errores[0], dice);
  }
});

test("lo que falta o quedó viejo en inglés: un aviso en un borrador, un error si está publicado", (t) => {
  const faltas = [
    ...["consigna", "validador", "comparar"].map((f) => [(x) => x.borrar(`${f}.en.md`), new RegExp(`${f}\\.md: falta el inglés \\(${f}\\.en\\.md\\), y el desafío está publicado$`), new RegExp(`falta en inglés \\(en\\) ${f}\\.md`)]),
    [(x) => x.borrar("desafio.en.json"), /desafio\.json: falta el inglés/, /falta en inglés \(en\) desafio\.json/],
    [(x) => { x.preguntas([pregunta("una")]); x.borrar("autoevaluacion.en.json"); }, /autoevaluacion\.json: falta el inglés/, /falta en inglés \(en\) autoevaluacion\.json/],
    [(x) => x.escribir("validador.md", "Otro texto.\n"), /validador\.md: el inglés quedó viejo \(validador\.en\.md\)/, /validador\.en\.md: el original validador\.md cambió/],
  ];
  // Publicado, tampoco alcanza con que el archivo esté.
  for (const [cambiar, error] of [
    [(x) => x.json("desafio.en.json", (d) => { delete d.objetivos; }), /desafio\.json: el inglés está incompleto/],
    [(x) => x.json("desafio.en.json", (d) => { d.titulo = " "; }), /desafio\.json: el inglés está incompleto/],
    [(x) => x.preguntas([pregunta("una")], { una: {} }), /autoevaluacion\.json: el inglés está incompleto/],
  ]) {
    assert.deepEqual(validar(t, cambiar).errores, []);
    const { errores } = validar(t, (x) => { cambiar(x); publicado(x); });
    assert.equal(errores.length, 1, errores.join("\n"));
    assert.match(errores[0], error);
  }
  for (const [cambiar, error, aviso] of faltas) {
    const borrador = validar(t, cambiar);
    assert.deepEqual(borrador.errores, []);
    assert.match(borrador.avisos.join("\n"), aviso);
    assert.deepEqual(validar(t, (x) => { cambiar(x); x.json("desafio.json", (d) => { d.estado = "revisada"; }); }).errores, [], "revisada todavía no es publicada");
    const { errores } = validar(t, (x) => { cambiar(x); publicado(x); });
    assert.equal(errores.length, 1, errores.join("\n"));
    assert.match(errores[0], error);
  }
});

test("las preguntas en los dos idiomas tienen los mismos ids, también en un borrador", (t) => {
  const tres = ["una", "dos", "tres"].map((id) => pregunta(id)), con = (...ids) => (x) => x.preguntas(tres, Object.fromEntries(ids.map((id) => [id, enIngles])));
  for (const estado of ["borrador", "revisada", "publicada"]) {
    const errores = (cambiar) => validar(t, (x) => { cambiar(x); x.json("desafio.json", (d) => { d.estado = estado; }); }).errores;
    assert.deepEqual(errores(con("una", "dos", "tres")), [], estado);
    assert.deepEqual(errores(con("tres", "una", "dos")), [], `${estado}: el orden no importa`);
    for (const [ids, dice] of [
      [["una", "dos"], "faltan los ids tres"],
      [["una", "dos", "tres", "cuatro"], "no son del original los ids cuatro"],
      [["una", "dos", "otra"], "faltan los ids tres; no son del original los ids otra"],
      [[], "faltan los ids una, dos, tres"],
      // Se comparan tal cual: ni la mayúscula ni los espacios dan lo mismo.
      [["Una", "dos", "tres "], 'faltan los ids una, tres; no son del original los ids Una, "tres "'],
    ]) {
      const suyos = errores(con(...ids)).filter((e) => e.includes("no tiene las mismas preguntas"));
      assert.deepEqual(suyos, [`${D}/autoevaluacion.en.json: no tiene las mismas preguntas que autoevaluacion.json; ${dice}`], estado);
    }
  }
  assert.match(validar(t, (x) => { con("una")(x); x.json("autoevaluacion.en.json", (d) => { delete d.preguntas; }); }).errores.join(), /faltan los ids una, dos, tres/, "sin ninguna pregunta");
  // Se miran todas las traducciones, y no solo la primera.
  const conPortugues = (...ids) => validar(t, (x) => {
    con("una", "dos", "tres")(x);
    x.escribir("autoevaluacion.pt.json", readFileSync(x.en("autoevaluacion.en.json"), "utf8"));
    x.json("autoevaluacion.pt.json", (d) => { d.preguntas = Object.fromEntries(ids.map((id) => [id, enIngles])); });
    x.json("../../../../camino.json", (c) => { c.idiomas = ["es", "en", "pt"]; });
  }).errores;
  assert.deepEqual(conPortugues("tres", "dos", "una"), []);
  assert.deepEqual(conPortugues("una", "dos"), [`${D}/autoevaluacion.pt.json: no tiene las mismas preguntas que autoevaluacion.json; faltan los ids tres`]);
  // Un original que se lee y no es un objeto no pasa por válido.
  for (const mal of ["null", "0", "false", '""']) assert.deepEqual(validar(t, (x) => { con("una")(x); x.escribir("autoevaluacion.json", mal); }).errores.filter((e) => /autoevaluacion\.json: tendría que ser un objeto con las preguntas$/.test(e)).length, 1, mal);
  // Sin uno de los dos archivos, o sin ninguno, todo sigue como estaba. Si no se puede leer, el error es ese y uno solo.
  assert.deepEqual(validar(t, (x) => { con("una")(x); x.borrar("autoevaluacion.en.json"); }).errores, []);
  assert.deepEqual(validar(t, (x) => { con("una")(x); x.borrar("autoevaluacion.json"); }).errores, []);
  assert.deepEqual(validar(t).errores, []);
  for (const mal of ["{", '{"original":"x","preguntas":[]}']) {
    const { errores } = validar(t, (x) => { con("una")(x); x.escribir("autoevaluacion.en.json", mal); });
    assert.deepEqual([errores.length, /mismas preguntas/.test(errores.join())], [1, false], errores.join("\n"));
  }
});

test("el comando sale con error si los ids no son los mismos, y no dice que el contenido es válido", (t) => {
  const correr = (...ids) => {
    const dir = mkdtempSync(join(tmpdir(), "gufa-desafio-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    desafioConAsistente(dir).preguntas([pregunta("una"), pregunta("dos")], Object.fromEntries(ids.map((id) => [id, enIngles])));
    return spawnSync(process.execPath, [join(raiz, "tools/validar.mjs"), dir], { env: { ...process.env, CAPSULAS: "", ATAJOS: "" }, encoding: "utf8" });
  };
  const bien = correr("dos", "una");
  assert.deepEqual([bien.status, /Contenido válido/.test(bien.stdout)], [0, true], bien.stderr);
  for (const ids of [["una"], ["una", "dos", "tres"], ["una", "tres"]]) {
    const { status, stdout, stderr } = correr(...ids);
    assert.deepEqual([status, /Contenido válido/.test(stdout + stderr)], [1, false], ids.join());
    assert.match(stderr, /error: .*autoevaluacion\.en\.json: no tiene las mismas preguntas que autoevaluacion\.json; /);
  }
});

test("los desafíos con pruebas siguen igual: no se adivina por los archivos", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "gufa-desafio-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const ruta = join(dir, D, "desafio.json"), original = readFileSync(join(raiz, "tools/ejemplo", D, "desafio.json"), "utf8");
  const con = (fn, antes = () => {}) => {
    rmSync(dir, { recursive: true, force: true });
    cpSync(join(raiz, "tools/ejemplo"), dir, { recursive: true });
    antes();
    const d = JSON.parse(original);
    fn(d);
    writeFileSync(ruta, JSON.stringify(d));
    return validarContenido(dir).errores;
  };
  assert.deepEqual(con(() => {}), []);
  assert.deepEqual(con((d) => { d.validacion = "pruebas"; }), []);
  for (const validacion of [undefined, "pruebas"]) {
    const errores = con((d) => { d.validacion = validacion; }, () => { rmSync(join(dir, D, "entorno/Dockerfile")); writeFileSync(join(dir, D, "validador.md"), "x"); writeFileSync(join(dir, D, "comparar.md"), "x"); });
    assert.equal(errores.length, 1);
    assert.match(errores[0], /falta entorno\/Dockerfile$/);
  }
  assert.match(con((d) => { d.archivos = ["datos.csv"]; }).join("\n"), /desafio\.json: se valida con sus pruebas y no lleva «archivos»$/);
  assert.equal(con((d) => { delete d.red; }).length, 1, "un solo error, sin repetirlo por la condición del esquema");
  assert.deepEqual([undefined, {}, { validacion: "pruebas" }, { validacion: "agente" }].map(conAsistente), [false, false, false, true]);
});

test("«Lo logré»: vale lo último, y juntar no pierde ni pisa ninguna marca", () => {
  const A = "camino", T = "tramo", dia = (n) => new Date(Date.UTC(2026, 11, n));
  const poner = (avance, logrado, cuando, n = 1) => { const [k, v] = nuevoLogrado(ultimoLogrado(Object.entries(avance), A, T, n), A, T, n, logrado, cuando); return { ...avance, [k]: v }; };
  const vale = (avance, n = 1) => ultimoLogrado(Object.entries(avance), A, T, n)?.logrado;
  assert.equal(vale({}), undefined);
  const marcado = poner({}, true, dia(1));
  assert.deepEqual(marcado, { "gufa:camino:tramo/logrado:1:2026-12-01T00:00:00.000Z": "si" });
  const desmarcado = poner(marcado, false, dia(2)), otraVez = poner(desmarcado, true, dia(3));
  assert.deepEqual([marcado, desmarcado, otraVez].map((x) => vale(x)), [true, false, true]);
  // El que junta puede ser de una versión vieja, que no conoce la marca: llevar.ts no la nombra.
  for (const [a, b, fin] of [[marcado, desmarcado, false], [desmarcado, marcado, false], [otraVez, desmarcado, true], [{}, otraVez, true], [marcado, poner({}, false, dia(5)), false]]) {
    const { avance } = juntar(a, b);
    assert.equal(vale(avance), fin);
    assert.deepEqual(Object.keys(avance).sort(), [...new Set([...Object.keys(a), ...Object.keys(b)])].sort());
  }
  // Otro reloj adelantado no impide desmarcar, el 1 no es el 11 y lo que no se entiende se ignora.
  assert.equal(vale(poner(poner({}, true, dia(20)), false, dia(3))), false);
  // Dos dispositivos con la marca de un reloj adelantado: cada uno desmarca, y al juntarlos queda sin marcar en los dos.
  const adelantada = poner({}, true, dia(20)), uno = poner(adelantada, false, dia(3)), dos = poner(adelantada, false, dia(4));
  assert.equal(Object.keys(uno).length, 2, "la marca nueva no pisa la adelantada");
  assert.deepEqual([juntar(uno, dos), juntar(dos, uno), juntar(adelantada, uno)].map((x) => vale(x.avance)), [false, false, false]);
  assert.equal(vale(poner({}, true, dia(1), 11)), undefined);
  assert.equal(vale({ "gufa:camino:tramo/logrado:1:ayer": "si", "gufa:camino:tramo/logrado:1:2026-12-09T00:00:00.000Z": "quizás" }), undefined);
});

test("lo que se puede bajar de un desafío: lo declarado y su par en cada idioma, y nada más", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "desafio-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const f of ["comprobar.py", "comprobar.en.py", "comprobar.pt.py", "datos.csv", "consigna.md", "suelto.txt"]) writeFileSync(join(dir, f), f);
  const bajar = (archivos, idiomas = ["en"]) => archivosParaBajar(dir, { archivos }, idiomas).map((a) => a.nombre);
  assert.deepEqual(bajar(["comprobar.py", "datos.csv"]), ["comprobar.py", "comprobar.en.py", "datos.csv"]);
  assert.deepEqual([bajar(undefined), bajar(["comprobar.py"], [])], [[], ["comprobar.py"]]);
  // El armado no depende de que alguien haya validado antes.
  symlinkSync("/etc/hostname", join(dir, "afuera.txt"));
  for (const [f, error] of [["afuera.txt", /enlace simbólico/], ["../../etc/hostname", /va suelto en la carpeta/], [".oculto", /va suelto en la carpeta/]]) assert.throws(() => bajar([f]), error);
});
