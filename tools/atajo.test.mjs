// El contrato de atajo.json (tools/atajo.mjs): qué acepta el validador y con qué error corta cada caso.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { unidadesDeTraduccion } from "./idiomas.mjs";
import { informe, plantilla, sinTraducir } from "./traducir.mjs";
import { validarContenido } from "./validar.mjs";

const pregunta = (id, extra) => ({ id, tipo: "opcion", enunciado: "¿Cuántas entregas salieron tarde?", opciones: ["Una", "Dos"], correcta: 1, explicacion: "La regla cuenta las que pasan de 10 minutos.", ...extra });
const PLAN = {
  formato: 1, id: "taller-de-prueba", repo: "ejemplo/taller", titulo: "Taller de prueba", descripcion: "Un taller ficticio para el validador.",
  version: "0.1.0", idiomas: ["es", "en"], licencia: "CC-BY-SA-4.0",
  archivos: ["datos/entregas.csv", "datos/contar.py", "datos/__init__.py"],
  etapas: [
    { id: "pedido", titulo: "El pedido", lecciones: [
      { numero: 7, titulo: "Preguntar primero", minutos: 12, lectura: "uno/lectura.md", practica: "uno/practica.md", solucion: "uno/solucion.md", preguntas: [pregunta("tarde")] },
      { numero: 2, titulo: "Solo leer", minutos: 5, lectura: "dos/lectura.md" },
    ] },
  ],
};
// Más de 900 palabras, el tope del formato anterior: una lección no tiene límite.
const ARCHIVOS = { "INICIO.md": "# Taller", "uno/lectura.md": "palabra ".repeat(2000), "uno/practica.md": "Probá.", "uno/solucion.md": "Así.", "dos/lectura.md": "Leé.", "datos/entregas.csv": "a,b\n", "datos/contar.py": "print(1)\n", "datos/__init__.py": "" };

/** Los errores de un atajo sano al que se le cambia algo: en el plan (cambiar) o en sus archivos (romper). */
function validar(t, cambiar = () => {}, romper = () => {}) {
  const dir = mkdtempSync(join(tmpdir(), "atajo-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const escribir = (ruta, texto) => {
    mkdirSync(dirname(join(dir, ruta)), { recursive: true });
    writeFileSync(join(dir, ruta), texto);
  };
  for (const [ruta, texto] of Object.entries(ARCHIVOS)) escribir(ruta, texto);
  const plan = structuredClone(PLAN);
  cambiar(plan, plan.etapas[0].lecciones);
  escribir("atajo.json", JSON.stringify(plan));
  // La plantilla de cada original hace de traducción: tiene su huella y todos los textos.
  for (const ruta of ["atajo.json", ...Object.keys(ARCHIVOS).filter((r) => r.endsWith(".md"))]) escribir(ruta.replace(/\.(\w+)$/, ".en.$1"), plantilla(join(dir, ruta)));
  romper(dir, escribir);
  return { ...validarContenido(dir), dir };
}

test("un plan completo es válido: lecciones largas, sin preguntas y en el orden del array", (t) => {
  const { errores, avisos, dir } = validar(t);
  assert.deepEqual(errores, []);
  assert.deepEqual(avisos, []);
  const r = spawnSync(process.execPath, ["tools/validar.mjs", dir], { cwd: join(import.meta.dirname, ".."), encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Contenido válido/);
});

test("lo opcional puede faltar: preguntas, práctica, archivos, INICIO.md y recursos.json", (t) => {
  const { errores, avisos } = validar(t, (p, l) => {
    delete p.archivos;
    p.etapas[0].lecciones = [l[1]];
  }, (dir) => rmSync(join(dir, "INICIO.md")));
  assert.deepEqual(errores, []);
  assert.match(avisos.join(), /falta INICIO.md/);
});

test("acepta un plan sin obligatorias si tiene un grupo", (t) => {
  assert.deepEqual(validar(t, (_, l) => l.forEach((x) => (x.grupo_eleccion = "ruta"))).errores, []);
});

test("acepta lecciones optativas y un grupo de elección entre dos etapas, que no van en la traducción", (t) => {
  const cambiar = (p, l) => {
    l[0].grupo_eleccion = "cierre";
    p.etapas.push({ id: "otra", titulo: "Otra etapa", lecciones: [{ ...l[1], lectura: "tres.md", grupo_eleccion: "cierre" }, { ...l[1], numero: 3, lectura: "cuatro.md", optativa: true }] });
  };
  const { errores, avisos, dir } = validar(t, cambiar, (dir, escribir) => {
    for (const n of ["tres", "cuatro"]) {
      escribir(`${n}.md`, "Leé.");
      escribir(`${n}.en.md`, plantilla(join(dir, `${n}.md`)));
    }
  });
  assert.deepEqual([errores, avisos], [[], []]);
  assert.doesNotMatch(readFileSync(join(dir, "atajo.en.json"), "utf8"), /optativa|grupo_eleccion/);
});

test("la ficha de una lección y la nota del tiempo son opcionales y se traducen en su lugar", (t) => {
  const cambiar = (p, l) => {
    p.nota_tiempo = "Puede llevar más.";
    l[1].ficha = { para_que: "Entender la cuenta." };
    for (const x of l) x.grupo_eleccion = "cierre";
    l[0].ficha = { elegilo_si: "Preferís escribir.", requisitos: "Nada." };
  };
  const { errores, avisos, dir } = validar(t, cambiar);
  assert.deepEqual([errores, avisos], [[], []]);
  const en = JSON.parse(readFileSync(join(dir, "atajo.en.json"), "utf8"));
  assert.equal(en.nota_tiempo, "Puede llevar más.");
  assert.deepEqual(en.etapas.pedido.lecciones["7"].ficha, { elegilo_si: "Preferís escribir.", requisitos: "Nada." });
  // Lo que falta traducir es un aviso, como cualquier texto.
  const sin = validar(t, cambiar, enIngles((en, pedido) => {
    delete en.nota_tiempo;
    delete pedido.lecciones["7"].ficha.requisitos;
  }));
  assert.deepEqual(sin.errores, []);
  assert.match(sin.avisos.join(), /sin traducir nota_tiempo, etapas.pedido.lecciones.7.ficha.requisitos/);
});

/** Un rápido sano: saltea pedido/7, y pedido/2 trae lo que le falta de ahí. */
const conRapido = (p, l) => {
  p.nota_rapida = "Si ya sabés preguntar.";
  Object.assign(l[1], { rapida: true, preparacion: { de: "pedido/07", minutos: 3, texto: "dos/preparacion.md" } });
};
const conPreparacion = (dir, escribir) => {
  escribir("dos/preparacion.md", "Lo que hace falta.");
  escribir("dos/preparacion.en.md", plantilla(join(dir, "dos/preparacion.md")));
};

test("acepta un recorrido rápido, también con el cierre de un grupo; las marcas no van en la traducción", (t) => {
  const { errores, avisos, dir } = validar(t, conRapido, conPreparacion);
  assert.deepEqual([errores, avisos], [[], []]);
  const en = readFileSync(join(dir, "atajo.en.json"), "utf8");
  assert.match(en, /nota_rapida/);
  assert.doesNotMatch(en, /"rapida"|preparacion/);
  assert.deepEqual(validar(t, (p, l) => { l[0].grupo_eleccion = l[1].grupo_eleccion = "cierre"; l[1].rapida = true; }).errores, []);
  assert.match(validar(t, conRapido, (dir, escribir) => escribir("dos/preparacion.md", "Lo que hace falta.")).errores.join(), /falta en inglés \(en\) dos\/preparacion.md/);
});

for (const [nombre, cambiar, esperado] of [
  ["falta un campo", (p) => delete p.licencia, /licencia/],
  ["otro formato", (p) => (p.formato = 2), /formato/],
  ["un campo que no existe", (p) => (p.repaso = [1]), /repaso/],
  ["un campo de más en una etapa", (p) => (p.etapas[0].optativa = true), /etapas\/0: .*optativa/],
  ["optativa que no es true", (_, l) => (l[0].optativa = false), /optativa: must be equal to constant/],
  ["un grupo sin nombre", (_, l) => l.forEach((x) => (x.grupo_eleccion = "")), /grupo_eleccion/],
  ["optativa y en un grupo a la vez", (_, l) => l.forEach((x) => Object.assign(x, { optativa: true, grupo_eleccion: "cierre" })), /grupo_eleccion: no puede ir junto con optativa/],
  ["un grupo con espacios", (_, l) => l.forEach((x) => (x.grupo_eleccion = "el cierre")), /grupo_eleccion/],
  ["un grupo de una sola lección", (_, l) => (l[0].grupo_eleccion = "cierre"), /cierre tiene una sola lección/],
  ["todas las lecciones optativas", (_, l) => l.forEach((x) => (x.optativa = true)), /todas las lecciones son optativas/],
  ["elegilo_si fuera de un grupo", (_, l) => Object.assign(l[0], { optativa: true, ficha: { elegilo_si: "Querés." } }), /pedido\/7: elegilo_si va solo/],
  ["elegilo_si en una obligatoria", (_, l) => (l[1].ficha = { elegilo_si: "Querés." }), /pedido\/2: elegilo_si va solo/],
  ["elegilo_si en blanco", (_, l) => l.forEach((x) => Object.assign(x, { grupo_eleccion: "cierre", ficha: { elegilo_si: "" } })), /elegilo_si/],
  ["requisitos que no son un texto", (_, l) => (l[0].ficha = { requisitos: ["Papel"] }), /requisitos/],
  ["una ficha vacía", (_, l) => (l[0].ficha = {}), /ficha/],
  ["una ficha con otro campo", (_, l) => (l[0].ficha = { minutos: "12" }), /ficha: .*minutos/],
  ["una ficha con un texto en blanco", (_, l) => (l[0].ficha = { para_que: " " }), /para_que/],
  ["una nota del tiempo en blanco", (p) => (p.nota_tiempo = " "), /nota_tiempo/],
  ["rápida y optativa a la vez", (_, l) => Object.assign(l[1], { rapida: true, optativa: true }), /rapida: no puede ir junto con optativa/],
  ["rápida que no es true", (_, l) => (l[1].rapida = false), /rapida: must be equal to constant/],
  ["un rápido que no saltea nada", (_, l) => l.forEach((x) => (x.rapida = true)), /tiene que saltear alguna/],
  ["un rápido que solo saltea optativas", (_, l) => { l[0].rapida = true; l[1].optativa = true; }, /tiene que saltear alguna/],
  ["un rápido sin cierre", (p, l) => { conRapido(p, l); p.etapas.push({ id: "fin", titulo: "El final", lecciones: [1, 2].map((numero) => ({ ...l[0], numero, grupo_eleccion: "cierre" })) }); }, /del grupo de elección cierre no hay ninguna/],
  ["nota_rapida sin rápido", (p) => (p.nota_rapida = "Si ya sabés."), /nota_rapida va solo si/],
  ["una preparación fuera del rápido", (p, l) => { conRapido(p, l); delete l[1].rapida; }, /rapida/],
  ...[["pedido/09", /no existe/], ["pedido/02", /ya está en el recorrido rápido/], ["pedido/7", /pattern/]].map(([de, error]) => [`una preparación que viene de ${de}`, (p, l) => { conRapido(p, l); l[1].preparacion.de = de; }, error]),
  ["una preparación de algo que va después", (p, l) => { conRapido(p, l); l.reverse(); }, /que va después/],
  ["una preparación con otro campo", (p, l) => { conRapido(p, l); l[1].preparacion.titulo = "Antes"; }, /titulo/],
  ["una preparación con el texto de otra parte", (p, l) => { conRapido(p, l); l[1].preparacion.texto = "uno/lectura.md"; }, /ya lo usa otra parte/],
  ["un tipo equivocado", (_, l) => (l[0].minutos = "12"), /minutos/],
  ["una versión sin semver", (p) => (p.version = "1.0"), /version/],
  ["otros idiomas", (p) => (p.idiomas = ["es"]), /idiomas/],
  ["un id reservado", (p) => (p.id = "atajos"), /dirección de la app/],
  ["un id de tres letras", (p) => (p.id = "fde"), /código de idioma/],
  ["número cero", (_, l) => (l[0].numero = 0), /numero/],
  ["número mayor que 99", (_, l) => (l[0].numero = 100), /numero/],
  ["número repetido", (_, l) => (l[1].numero = 7), /número repetido/],
  ["etapa repetida", (p, l) => p.etapas.push({ ...p.etapas[0], lecciones: [l[1]] }), /etapa repetida/],
  ["etapa reservada", (p) => (p.etapas[0].id = "repaso"), /no puede llamarse repaso/],
  ["etapa con el nombre de las descargas", (p) => (p.etapas[0].id = "archivos"), /no puede llamarse archivos/],
  ["solución sin práctica", (_, l) => delete l[0].practica, /practica/],
  ["un archivo en dos partes", (_, l) => (l[1].lectura = "uno/lectura.md"), /ya lo usa otra parte/],
  ["una traducción como original", (_, l) => (l[1].lectura = "dos/lectura.en.md"), /va el original/],
  ["la traducción de una lección para bajar", (p) => p.archivos.push("uno/solucion.en.md"), /sacalo de archivos/],
  ["pregunta repetida", (_, l) => l[0].preguntas.push(pregunta("tarde")), /pregunta repetida/],
  ["id de pregunta del repaso", (_, l) => (l[0].preguntas = [pregunta("repaso-1")]), /empieza con «repaso-»/],
  ["id de pregunta largo", (_, l) => (l[0].preguntas = [pregunta("a".repeat(60))]), /muy largo/],
  ["correcta fuera de las opciones", (_, l) => (l[0].preguntas = [pregunta("x", { correcta: 2 })]), /opción que no existe/],
  ["una lección para bajar", (p) => p.archivos.push("dos/lectura.md"), /sacalo de archivos/],
  ["un archivo que falta", (p) => p.archivos.push("falta.csv"), /falta el archivo/],
  ["una carpeta", (p) => p.archivos.push("datos"), /se esperaba un archivo/],
  ...["/etc/hosts", "../fuera.md", "datos/../../fuera.md", "datos\\contar.py", ".oculto.md", "https://a.org/a.md", "datos//contar.py"].map((r) => [`la ruta ${r}`, (p) => p.archivos.push(r), /inválida/]),
  ["una lección fuera de la carpeta", (_, l) => (l[1].lectura = "../lectura.md"), /inválida/],
]) test(`rechaza ${nombre}`, (t) => assert.match(validar(t, cambiar).errores.join("\n"), esperado));

test("para bajar, solo texto sin permiso de ejecución", (t) => {
  for (const n of ["a.sh", "a.html", "a.svg", "a.js", "a.PY", "sin-extension"])
    assert.match(validar(t, (p) => p.archivos.push(n), (_, escribir) => escribir(n, "x")).errores.join(), /no se puede ofrecer/, n);
  for (const bytes of [[0x61, 0, 0x62], [0xff]])
    assert.match(validar(t, undefined, (_, escribir) => escribir("datos/entregas.csv", Buffer.from(bytes))).errores.join(), /no es un archivo de texto/);
  assert.match(validar(t, undefined, (dir) => chmodSync(join(dir, "datos/contar.py"), 0o755)).errores.join(), /permiso de ejecución/);
});

test("sin enlaces simbólicos, tampoco en una carpeta o en el plan", (t) => {
  for (const ruta of ["datos/entregas.csv", "datos", "dos/lectura.md", "INICIO.md", "atajo.json"]) {
    const { errores } = validar(t, undefined, (dir) => {
      const afuera = mkdtempSync(join(tmpdir(), "afuera-"));
      t.after(() => rmSync(afuera, { recursive: true, force: true }));
      // El destino existe y sirve: lo que se rechaza es el enlace.
      renameSync(join(dir, ruta), join(afuera, "x"));
      symlinkSync(join(afuera, "x"), join(dir, ruta));
    });
    assert.match(errores.join(), /simbólico/, ruta);
  }
});

test("un solo plan por carpeta, y ni archivos vacíos ni recursos mal formados", (t) => {
  for (const n of ["capsulas.json", "lecciones.json", "base.json", "camino.json", "carrera.json"]) assert.match(validar(t, undefined, (_, escribir) => escribir(n, "{}")).errores.join(), /no pueden estar juntos/);
  for (const n of ["dos/lectura.md", "INICIO.md"]) assert.match(validar(t, undefined, (_, escribir) => escribir(n, " \n")).errores.join(), /está vacío/);
  assert.match(validar(t, undefined, (_, escribir) => escribir("recursos.json", '{"recursos":[{}]}')).errores.join(), /recursos.json/);
  for (const n of ["atajo.json", "recursos.json"])
    for (const roto of ["{", "null", "0", '""']) assert.ok(validar(t, undefined, (_, escribir) => escribir(n, roto)).errores.join().includes(n), `${n}: ${roto}`);
  // Con BOM, JSON.parse lo rechaza: no puede pasar por válido.
  assert.match(validar(t, undefined, (dir, escribir) => escribir("atajo.json", `\ufeff${readFileSync(join(dir, "atajo.json"), "utf8")}`)).errores.join(), /atajo.json/);
});

const enIngles = (cambiar) => (dir, escribir) => {
  const datos = JSON.parse(readFileSync(join(dir, "atajo.en.json"), "utf8"));
  cambiar(datos, datos.etapas.pedido);
  escribir("atajo.en.json", JSON.stringify(datos));
};

test("cada texto está en los dos idiomas, con la huella de su original", (t) => {
  for (const [nombre, romper, esperado] of [
    ["falta el plan en inglés", (dir) => rmSync(join(dir, "atajo.en.json")), /^atajo: falta .*atajo.json/m],
    ["falta una lección", (dir) => rmSync(join(dir, "uno/solucion.en.md")), /^pedido.07: falta .*uno\/solucion.md/m],
    ["falta la presentación", (dir) => rmSync(join(dir, "INICIO.en.md")), /^atajo: falta .*INICIO.md/m],
    ["faltan las fuentes", (_, escribir) => escribir("recursos.json", '{"recursos":[]}'), /^atajo: falta .*recursos.json/m],
    ["sin huella", (_, escribir) => escribir("dos/lectura.en.md", "Read."), /no dice de qué versión/],
    ["sin nada escrito", (_, escribir) => escribir("dos/lectura.en.md", "---\noriginal: 000000000000\n---\n"), /dos\/lectura.en.md está vacío/],
    ["un JSON roto", (_, escribir) => escribir("atajo.en.json", "{"), /no se puede leer como JSON/],
    ["etapas como lista", enIngles((d) => (d.etapas = [])), /etapas tendría que ser un objeto/],
    ["un enlace simbólico", (dir) => {
      renameSync(join(dir, "dos/lectura.en.md"), join(dir, "otro.md"));
      symlinkSync(join(dir, "otro.md"), join(dir, "dos/lectura.en.md"));
    }, /simbólico/],
  ]) assert.match(validar(t, undefined, romper).errores.join("\n"), esperado, nombre);
});

test("un Markdown para bajar también va en los dos idiomas; las otras descargas, no", (t) => {
  const con = (romper) => validar(t, (p) => p.archivos.push("guia.md", "datos/salida.txt", "datos/salida.en.txt"), (dir, escribir) => {
    for (const n of ["guia.md", "datos/salida.txt", "datos/salida.en.txt"]) escribir(n, "Texto.");
    romper(dir, escribir);
  }).errores;
  assert.match(con(() => {}).join(), /archivos: falta .*inglés/);
  assert.deepEqual(con((dir, escribir) => escribir("guia.en.md", plantilla(join(dir, "guia.md")))), []);
  assert.match(con((dir, escribir) => {
    escribir("guia.en.md", plantilla(join(dir, "guia.md")));
    chmodSync(join(dir, "guia.en.md"), 0o755);
  }).join(), /guia.en.md tiene permiso de ejecución/);
  assert.match(validar(t, (p) => p.archivos.push("sola.en.md"), (_, escribir) => escribir("sola.en.md", "Text.")).avisos.join(), /sola.en.md es una traducción; declará en archivos su original, sola.md/);
  assert.match(validar(t, (p) => p.archivos.push("sola.en.md"), (_, escribir) => ["sola.md", "sola.en.md"].forEach((n) => escribir(n, "Texto."))).avisos.join(), /declará en archivos su original, sola.md/);
  // La traducción de una lección no va en archivos: pedir además su original sería contradictorio.
  assert.deepEqual(validar(t, (p) => p.archivos.push("uno/solucion.en.md")).avisos, []);
  // Una ruta mala terminada en .en.md da su error, sin caerse ni pedir además el original.
  for (const ruta of ["../fuera.en.md", "a\u0000b.en.md", `${"a".repeat(300)}.en.md`]) {
    const { errores, avisos } = validar(t, (p) => p.archivos.push(ruta));
    assert.equal(errores.length, 1, ruta);
    assert.deepEqual(avisos, []);
  }
  // Declarar también la traducción no pide la traducción de la traducción. Una ruta que sale de la carpeta no se enumera, aunque exista.
  const { dir } = validar(t, (p) => p.archivos.push("guia.md", "guia.en.md", "datos/../guia.md"), (_, escribir) => ["guia.md", "guia.en.md"].forEach((n) => escribir(n, "Texto.")));
  assert.deepEqual(unidadesDeTraduccion(dir).find((u) => u.id === "archivos").archivos, ["guia.md"]);
});

test("una traducción vieja o con un número que no existe es un aviso, y traducir dice qué falta", (t) => {
  const vieja = validar(t, undefined, (_, escribir) => escribir("uno/lectura.md", "Otra cosa."));
  assert.deepEqual(vieja.errores, []);
  assert.match(vieja.avisos.join(), /uno\/lectura.md cambió después de traducirlo/);
  assert.equal(vieja.traducciones.find((u) => u.id === "pedido/07").desactualizadas, 1);
  // Las lecciones van por número, sin ceros adelante.
  const { errores, avisos, dir } = validar(t, undefined, enIngles((_, pedido) => {
    pedido.lecciones["02"] = pedido.lecciones["2"];
    delete pedido.lecciones["2"];
    pedido.lecciones["7"].preguntas.tarde.enunciado = " ";
    pedido.lecciones["7"].preguntas.tarde.opciones = ["One", ""];
  }));
  assert.deepEqual(errores, []);
  assert.match(avisos.join(), /lecciones.02: no hay numero 02/);
  assert.match(avisos.join(), /atajo.en.json: sin traducir .*pedido.lecciones.2.titulo/);
  const lineas = informe(dir).lineas.join("\n");
  assert.match(lineas, /sin traducir: .*pedido.lecciones.2.titulo/);
  assert.match(lineas, /pedido.lecciones.7.preguntas.tarde.enunciado/);
  assert.match(lineas, /pedido.lecciones.7.preguntas.tarde.opciones/);
  assert.deepEqual(sinTraducir({ opciones: ["Una", ""] }, { opciones: ["One", ""] }), [], "lo vacío en el original no falta");
  const r = spawnSync(process.execPath, ["tools/traducir.mjs", dir], { cwd: join(import.meta.dirname, ".."), encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
});

test("lo que está mal formado o no se puede leer da un error, sin caerse", (t) => {
  const recursos = (_, escribir) => ["recursos.json", "recursos.en.json"].forEach((n) => escribir(n, '{"original":"000000000000","recursos":[null]}'));
  assert.match(validar(t, undefined, recursos).errores.join(), /recursos.json/);
  for (const romper of [(p) => (p.etapas = [null]), (p) => (p.etapas[0].lecciones = [null]), (_, l) => (l[0].preguntas = [null])]) {
    const { errores, dir } = validar(t, undefined, (d, escribir) => {
      const plan = structuredClone(PLAN);
      romper(plan, plan.etapas[0].lecciones);
      escribir("atajo.json", JSON.stringify(plan));
    });
    assert.match(errores.join(), /must be object/);
    informe(dir);
  }
  if (process.getuid?.() !== 0) {
    assert.match(validar(t, undefined, (dir) => chmodSync(join(dir, "dos/lectura.en.md"), 0)).errores.join(), /no se puede leer .EACCES/);
    // El original sin permiso es un error, y no además «el original hoy es null».
    const { errores, avisos } = validar(t, undefined, (dir) => chmodSync(join(dir, "dos/lectura.md"), 0));
    assert.match(errores.join(), /EACCES.*dos\/lectura.md/);
    assert.deepEqual(avisos, []);
  }
  const { dir } = validar(t, undefined, (_, escribir) => escribir("atajo.json", "{"));
  const r = spawnSync(process.execPath, ["tools/traducir.mjs", dir], { cwd: join(import.meta.dirname, ".."), encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /no se puede leer .*atajo.json/);
});
