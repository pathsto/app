// El contrato de atajo.json (tools/atajo.mjs): qué acepta el validador y con qué error corta cada caso.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { unidadesDeTraduccion } from "./idiomas.mjs";
import { informe, plantilla } from "./traducir.mjs";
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

for (const [nombre, cambiar, esperado] of [
  ["falta un campo", (p) => delete p.licencia, /licencia/],
  ["otro formato", (p) => (p.formato = 2), /formato/],
  ["un campo que no existe", (p) => (p.repaso = [1]), /repaso/],
  ["lecciones optativas, que el formato todavía no tiene", (_, l) => (l[0].optativa = true), /optativa/],
  ["grupos de elección, que el formato todavía no tiene", (_, l) => (l[0].grupo_eleccion = "cierre"), /grupo_eleccion/],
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
  // Declarar también la traducción no pide la traducción de la traducción.
  const { dir } = validar(t, (p) => p.archivos.push("guia.md", "guia.en.md", "../fuera.md"), (_, escribir) => ["guia.md", "guia.en.md"].forEach((n) => escribir(n, "Texto.")));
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
  }));
  assert.deepEqual(errores, []);
  assert.match(avisos.join(), /lecciones.02: no hay numero 02/);
  assert.match(avisos.join(), /atajo.en.json: sin traducir .*pedido.lecciones.2.titulo/);
  const lineas = informe(dir).lineas.join("\n");
  assert.match(lineas, /sin traducir: .*pedido.lecciones.2.titulo/);
  assert.match(lineas, /pedido.lecciones.7.preguntas.tarde.enunciado/);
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
  if (process.getuid?.() !== 0) assert.match(validar(t, undefined, (dir) => chmodSync(join(dir, "dos/lectura.en.md"), 0)).errores.join(), /no se puede leer .EACCES/);
  const { dir } = validar(t, undefined, (_, escribir) => escribir("atajo.json", "{"));
  const r = spawnSync(process.execPath, ["tools/traducir.mjs", dir], { cwd: join(import.meta.dirname, ".."), encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /no se puede leer .*atajo.json/);
});
