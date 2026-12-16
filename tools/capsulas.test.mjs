// Cursos en cápsulas (docs/capsulas.md): el validador contra tools/ejemplo-capsulas, un curso ficticio, y el repaso
// espaciado del navegador (site/src/lib/capsulas-repaso.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { validarContenido } from "./validar.mjs";
import { capsulas, faltaCapsulas, RESERVADAS } from "./carrera.mjs";
import { avisosDeOpciones, avisosDeRitmo, contarPalabras, PALABRAS_CAPSULA, PALABRAS_TARJETA, partesDe, REPASO } from "./capsulas.mjs";
import { estadoTraducciones, unidadesDeTraduccion } from "./idiomas.mjs";
import { claveRepaso, dia, leerClaveRepaso, etapa, intercalar, juntar, leerEstado, pendientes, retomar, todasRespondidas, vacio } from "../site/src/lib/capsulas-repaso.ts";

const tools = dirname(fileURLToPath(import.meta.url));
const ejemplo = join(tools, "ejemplo-capsulas");
const capsula1 = "unidades/01-mirar/01-una-sola-idea";

function copia() {
  const dir = mkdtempSync(join(tmpdir(), "gufa-capsulas-"));
  cpSync(ejemplo, dir, { recursive: true });
  return dir;
}
function editar(dir, ruta, fn) {
  const p = join(dir, ruta);
  writeFileSync(p, JSON.stringify(fn(JSON.parse(readFileSync(p, "utf8")))));
}
const errores = (dir) => validarContenido(dir).errores.join("\n");
const conCopia = (fn) => {
  const dir = copia();
  try {
    fn(dir);
  } finally {
    rmSync(dir, { recursive: true });
  }
};

// --- El validador

test("el curso en cápsulas de ejemplo es válido", () => {
  assert.deepEqual(validarContenido(ejemplo).errores, []);
});

test("rechaza una cápsula de más de 450 palabras, y una integración puede ser más larga", () =>
  conCopia((dir) => {
    // En secciones de 100 palabras, para que cada tarjeta entre en la pantalla: 5 × 100 = 500.
    const secciones = (n) => Array.from({ length: n }, (_, i) => `## Parte ${i}\n\n${"palabra ".repeat(98)}`).join("\n\n");
    writeFileSync(join(dir, capsula1, "texto.md"), secciones(5));
    assert.match(errores(dir), /tiene 500 palabras y una cápsula tiene como mucho 450/);
    editar(dir, "capsulas.json", (c) => {
      c.unidades[0].capsulas[0].tipo = "integracion";
      return c;
    });
    assert.doesNotMatch(errores(dir), /palabras/);
  }));

test("cada tarjeta de texto (una sección «## ») entra en una pantalla de celular", () =>
  conCopia((dir) => {
    writeFileSync(join(dir, capsula1, "texto.md"), `Comienzo corto.\n\n## Larga\n\n${"palabra ".repeat(PALABRAS_TARJETA + 5)}`);
    assert.match(errores(dir), /la tarjeta 2 \(«Larga»\) tiene \d+ palabras/);
    assert.deepEqual(
      partesDe("Uno.\n\n## Dos\n\nTexto.").map((p) => p.titulo),
      [null, "Dos"],
    );
  }));

test("rechaza más de dos preguntas en una cápsula", () =>
  conCopia((dir) => {
    editar(dir, `${capsula1}/capsula.json`, (c) => {
      const q = c.preguntas[0];
      c.preguntas = [q, { ...q, id: "otra" }, { ...q, id: "y-otra" }];
      return c;
    });
    assert.match(errores(dir), /tiene 3 preguntas y una cápsula lleva como mucho 2/);
  }));

test("rechaza una cápsula sin fuentes o con una fuente que no está en recursos.json", () =>
  conCopia((dir) => {
    editar(dir, `${capsula1}/capsula.json`, (c) => ({ ...c, fuentes: [{ ref: "fantasma" }] }));
    assert.match(errores(dir), /cita la fuente fantasma, que no está en recursos\.json/);
    editar(dir, `${capsula1}/capsula.json`, (c) => ({ ...c, fuentes: [] }));
    assert.match(errores(dir), /fuentes: must NOT have fewer than 1 items/);
  }));

test("rechaza un id que no es el de su lugar en el plan, y una pregunta con el prefijo de los repasos", () =>
  conCopia((dir) => {
    editar(dir, `${capsula1}/capsula.json`, (c) => ({ ...c, id: "mirar/07", preguntas: [{ ...c.preguntas[0], id: "repaso-1-x" }] }));
    const e = errores(dir);
    assert.match(e, /el id debería ser mirar\/01 y es mirar\/07/);
    assert.match(e, /empieza con «repaso-»/);
  }));

test("rechaza carpetas que el plan no nombra y números fuera de orden", () =>
  conCopia((dir) => {
    mkdirSync(join(dir, "unidades/01-mirar/09-suelta"));
    mkdirSync(join(dir, "unidades/05-otra"));
    editar(dir, "capsulas.json", (c) => {
      c.unidades[1].numero = 3;
      return c;
    });
    const e = errores(dir);
    assert.match(e, /existe unidades\/01-mirar\/09-suelta, pero ninguna cápsula de mirar la nombra/);
    assert.match(e, /existe unidades\/05-otra, pero ninguna unidad se llama así/);
    assert.match(e, /la unidad juntar tiene el número 3 y es la 2\.ª/);
  }));

test("rechaza un id de curso que es una dirección de la app o un idioma", () =>
  conCopia((dir) => {
    assert.ok(RESERVADAS.includes("capsulas"));
    editar(dir, "capsulas.json", (c) => ({ ...c, id: "capsulas" }));
    assert.match(errores(dir), /es una dirección de la app/);
    editar(dir, "capsulas.json", (c) => ({ ...c, id: "en" }));
    assert.match(errores(dir), /parece un código de idioma/);
  }));

test("avisa si una integración no llega cada 5 a 7 cápsulas", () => {
  const plan = (n) => ({ unidades: [{ id: "u", numero: 1, titulo: "U", capsulas: [...Array.from({ length: n }, (_, i) => ({ numero: i + 1, titulo: `C${i}` })), { numero: n + 1, tipo: "integracion", titulo: "I" }] }] });
  assert.deepEqual(avisosDeRitmo(plan(6)), []);
  assert.match(avisosDeRitmo(plan(3)).join(), /después de 3 cápsula\(s\)/);
  assert.match(avisosDeRitmo(plan(8)).join(), /después de 8 cápsula\(s\)/);
  assert.match(avisosDeRitmo({ unidades: [{ id: "u", numero: 1, titulo: "U", capsulas: Array.from({ length: 9 }, (_, i) => ({ numero: i + 1, titulo: "C" })) }] }).join(), /últimas 9 cápsulas/);
});

test("cuenta las palabras como se leen: sin frontmatter, direcciones, comentarios ni diagramas", () => {
  assert.equal(contarPalabras("---\noriginal: abc\n---\nUna [palabra](https://es.wikipedia.org/wiki/Palabra) más.\n<!-- nota -->"), 3);
  assert.equal(contarPalabras("Dos palabras\n\n```mermaid\ngraph TD; A-->B\n```"), 2);
  assert.equal(contarPalabras("«Sí», dijo: no-lo-sé."), 3);
});

test("las traducciones van por cápsula: capsula.json y texto.md, con su huella", () => {
  const unidades = unidadesDeTraduccion(ejemplo);
  assert.deepEqual(unidades.map((u) => u.id), ["capsulas", "mirar/01", "mirar/02"]);
  const en = estadoTraducciones(ejemplo, ["es", "en"]);
  assert.deepEqual(en.map((u) => [u.id, u.alDia, u.faltan]), [["capsulas", 3, 0], ["mirar/01", 2, 0], ["mirar/02", 1, 1]]);
  // Cambiar el original deja vieja la traducción.
  conCopia((dir) => {
    editar(dir, `${capsula1}/capsula.json`, (c) => ({ ...c, titulo: "Otra idea" }));
    const u = estadoTraducciones(dir, ["es", "en"]).find((x) => x.id === "mirar/01");
    assert.equal(u.desactualizadas, 1);
  });
});

test("capsulas() lee carreras.json o CAPSULAS; con carreras sueltas y sin CAPSULAS no hay ninguno", () => {
  assert.deepEqual(capsulas({ CAPSULAS: "" }), []);
  assert.deepEqual(capsulas({ CAPSULAS: "tools/ejemplo-capsulas" }).map((c) => c.dir), [ejemplo]);
  assert.deepEqual(capsulas({ CONTENT_DIR: "tools/ejemplo" }), []);
  assert.equal(faltaCapsulas(ejemplo), null);
  assert.match(faltaCapsulas(join(tmpdir(), "no-existe-gufa-capsulas"), "x/y"), /git clone https:\/\/github\.com\/x\/y/);
});

// --- El repaso espaciado

const leidaHace = (dias, hoy) => {
  const e = vacio();
  e.completos.push("leida");
  e.fechas.leida = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - dias, 10).toISOString();
  return e;
};
const HOY = new Date(2026, 11, 16, 12);

test("el repaso de una cápsula toca al día siguiente, a los 3 días y a la semana", () => {
  const dias = [1, 3, 7];
  assert.equal(etapa(leidaHace(0, HOY).fechas.leida, dias, HOY), null);
  assert.equal(etapa(leidaHace(1, HOY).fechas.leida, dias, HOY), 1);
  assert.equal(etapa(leidaHace(2, HOY).fechas.leida, dias, HOY), 1);
  assert.equal(etapa(leidaHace(3, HOY).fechas.leida, dias, HOY), 3);
  assert.equal(etapa(leidaHace(30, HOY).fechas.leida, dias, HOY), 7);
});

test("pendientes: uno por cápsula, el del último día que pasó, rotando la pregunta, de la más vieja a la más nueva", () => {
  const entradas = [
    { id: "u/02", estado: leidaHace(3, HOY), preguntas: ["a", "b"] },
    { id: "u/01", estado: leidaHace(8, HOY), preguntas: ["a", "b"] },
    { id: "u/03", estado: leidaHace(0, HOY), preguntas: ["a"] },
    { id: "u/04", estado: vacio(), preguntas: ["a"] },
  ];
  assert.deepEqual(
    pendientes(entradas, [1, 3, 7], HOY).map((p) => [p.id, p.dias, p.pregunta]),
    [
      ["u/01", 7, "a"],
      ["u/02", 3, "b"],
    ],
  );
});

test("pendientes: no repite un repaso contestado ni dos repasos de la misma cápsula el mismo día", () => {
  const e = leidaHace(3, HOY);
  e.autoev[claveRepaso(3, 1, "a")] = { respuesta: "0", correcta: true };
  assert.deepEqual(pendientes([{ id: "u/01", estado: e, preguntas: ["a"] }], [1, 3, 7], HOY), []);
  const f = leidaHace(3, HOY);
  f.autoev[claveRepaso(1, 1, "a")] = { respuesta: "0", correcta: true };
  f.repasos[claveRepaso(1, 1, "a")] = HOY.toISOString(); // el del día 1 lo contestó recién, hoy
  assert.deepEqual(pendientes([{ id: "u/01", estado: f, preguntas: ["a"] }], [1, 3, 7], HOY), []);
  assert.equal(pendientes([{ id: "u/01", estado: f, preguntas: ["a"] }], [1, 3, 7], new Date(2026, 11, 17, 9)).length, 1, "al otro día sí");
});

test("pendientes: un repaso que estuvo mal vuelve al otro día, con la misma pregunta y un intento más", () => {
  const e = leidaHace(4, HOY);
  e.autoev[claveRepaso(3, 1, "b")] = { respuesta: "2", correcta: false };
  e.repasos[claveRepaso(3, 1, "b")] = new Date(2026, 11, 15, 20).toISOString(); // ayer
  assert.deepEqual(
    pendientes([{ id: "u/01", estado: e, preguntas: ["a", "b"] }], [1, 3, 7], HOY).map((p) => [p.dias, p.intento, p.pregunta]),
    [[3, 2, "b"]],
  );
  e.autoev[claveRepaso(3, 2, "b")] = { respuesta: "1", correcta: true };
  e.repasos[claveRepaso(3, 2, "b")] = new Date(2026, 11, 15, 21).toISOString();
  assert.deepEqual(pendientes([{ id: "u/01", estado: e, preguntas: ["a", "b"] }], [1, 3, 7], HOY), [], "acertada, no vuelve");
  const f = leidaHace(3, HOY);
  f.autoev[claveRepaso(3, 1, "a")] = { respuesta: "no sé", correcta: false };
  f.repasos[claveRepaso(3, 1, "a")] = HOY.toISOString();
  assert.deepEqual(pendientes([{ id: "u/01", estado: f, preguntas: ["a"] }], [1, 3, 7], HOY), [], "el mismo día no");
});

test("el repaso por defecto suma uno a las tres semanas", () => {
  assert.deepEqual(REPASO, [1, 3, 7, 21]);
  assert.equal(etapa(leidaHace(25, HOY).fechas.leida, REPASO, HOY), 21);
  assert.equal(leerClaveRepaso("repaso-21-3-detectar")?.pregunta, "detectar");
  assert.equal(leerClaveRepaso("detectar"), null);
});

test("intercalar: un repaso antes de cada cápsula nueva y los que sobran al final", () => {
  assert.deepEqual(intercalar(["n1", "n2"], ["r1"]), ["r1", "n1", "n2"]);
  assert.deepEqual(intercalar(["n1"], ["r1", "r2", "r3"]), ["r1", "n1", "r2", "r3"]);
  assert.deepEqual(intercalar([], ["r1"]), ["r1"]);
});

test("retomar: la primera sin leer, en orden", () => {
  const orden = [{ id: "a" }, { id: "b" }, { id: "c" }];
  assert.equal(retomar(orden, (id) => id === "a")?.id, "b");
  assert.equal(retomar(orden, () => true), null);
});

test("el estado guardado: se lee aunque falten partes o esté roto, y se junta con el de la cuenta", () => {
  assert.deepEqual(leerEstado("no es json"), vacio());
  assert.deepEqual(leerEstado('{"completos":["leida",3]}').completos, ["leida"]);
  const local = leerEstado(JSON.stringify({ completos: ["leida"], fechas: { leida: "2026-12-10T10:00:00Z" }, autoev: { a: { respuesta: "1", correcta: false } } }));
  const junto = juntar(local, { completos: ["leida"], fechas: { leida: "2026-12-09T10:00:00Z" }, autoev: { a: { respuesta: "0", correcta: true } } });
  assert.deepEqual(junto.completos, ["leida"]);
  assert.equal(junto.fechas.leida, "2026-12-09T10:00:00Z", "la primera fecha");
  assert.deepEqual(junto.autoev.a, { respuesta: "0", correcta: true }, "la de la cuenta");
  assert.ok(todasRespondidas(junto, ["a"]));
  assert.ok(!todasRespondidas(junto, ["a", "b"]));
  assert.equal(dia(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
});

test("avisos de opciones: la correcta mucho más larga, o casi siempre en el mismo lugar", () => {
  const q = (id, correcta, opciones = ["Una opción corta.", "Otra opción corta.", "Una tercera corta."]) => ({ ruta: "c.json", q: { id, tipo: "opcion", opciones, correcta } });
  const larga = avisosDeOpciones({ id: "u" }, [q("a", 0, ["Esta es la correcta, con toda su explicación de por qué lo es.", "No.", "Tampoco."])]);
  assert.match(larga.join("\n"), /mucho más larga/);
  assert.deepEqual(avisosDeOpciones({ id: "u" }, [q("a", 0), q("b", 1), q("c", 2), q("d", 1)]), []);
  assert.match(avisosDeOpciones({ id: "u" }, [q("a", 1), q("b", 1), q("c", 1), q("d", 0)]).join("\n"), /la opción 2 en 3 de 4/);
  assert.deepEqual(avisosDeOpciones({ id: "u" }, [{ ruta: "c.json", q: { id: "x", tipo: "abierta" } }]), []);
});
