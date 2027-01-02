// Cursos en cápsulas (docs/capsulas.md): el validador contra tools/ejemplo-capsulas, un curso ficticio, y el repaso
// espaciado del navegador (site/src/lib/capsulas-repaso.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { validarContenido } from "./validar.mjs";
import { cursos, capsulas, faltaCapsulas, RESERVADAS } from "./carrera.mjs";
import { avisosDeOpciones, avisosDeRitmo, colorDe, COLORES_UNIDAD, contarPalabras, iconoDe, ICONOS_UNIDAD, leerDiagrama, PALABRAS_CAPSULA, PALABRAS_TARJETA, partesDe, REPASO, revisarTarjetas } from "./capsulas.mjs";
import { lineaSegura, problemasDeLinea } from "./linea.mjs";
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

test("un original sin permiso de lectura avisa que no se puede leer", { skip: process.getuid?.() === 0 }, () =>
  conCopia((dir) => {
    chmodSync(join(dir, "INICIO.md"), 0);
    assert.match(validarContenido(dir).avisos.join("\n"), /no se puede leer el original INICIO.md/);
  }));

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

// --- Los tipos de tarjeta, la frase clave, los diagramas y el color de la unidad

test("partesDe: la primera es la portada; las demás, idea salvo la marca de su título, que no queda en el título", () => {
  const md = "Comienzo.\n\n## Una idea\n\nTexto.\n\n## Dos ejemplos {ejemplo}\n\nA.\n\n## Charla {dialogo}\n\n**Ana:** Hola.\n\n## Para llevarte {llevarte}\n\nEso.";
  assert.deepEqual(
    partesDe(md).map((p) => [p.titulo, p.tipo]),
    [[null, "portada"], ["Una idea", "idea"], ["Dos ejemplos", "ejemplo"], ["Charla", "dialogo"], ["Para llevarte", "llevarte"]],
  );
  // Sin marcas, el texto se corta como siempre: el contenido que ya había no cambia.
  assert.deepEqual(partesDe("Uno.\n\n## Dos\n\nTexto.").map((p) => p.tipo), ["portada", "idea"]);
  // Una marca desconocida queda como idea, y el validador la rechaza.
  assert.deepEqual(partesDe("Uno.\n\n## Dos {escena}\n\nT.").map((p) => [p.titulo, p.tipo, p.marca]).at(-1), ["Dos", "idea", "escena"]);
});

test("revisarTarjetas: marcas que no existen, el cierre que no es el último, frases clave sin cerrar y diagramas mal armados", () => {
  const r = (md) => revisarTarjetas(partesDe(md));
  assert.deepEqual(r("Uno ==clave==.\n\n## Dos {ejemplo}\n\nT.\n\n## Fin {llevarte}\n\nEso."), { errores: [], avisos: [] });
  assert.match(r("Uno.\n\n## Dos {escena}\n\nT.").errores.join(), /dice \{escena\}/);
  assert.match(r("Uno.\n\n## Fin {llevarte}\n\nEso.\n\n## Otra\n\nT.").errores.join(), /tiene que ser la última/);
  assert.match(r("Uno ==sin cerrar.").errores.join(), /no la cierra/);
  assert.match(r("Uno.\n\n```argumento\nA.\nB.\n```").errores.join(), /le falta la línea «---»/);
  assert.match(r("Uno.\n\n```condicional\nA\nB\n---\nC\n```").errores.join(), /una línea antes de «---»/);
  assert.match(r("Uno.\n\n## Charla {dialogo}\n\nNadie habla.").avisos.join(), /no tiene ningún párrafo/);
  assert.deepEqual(r("Uno.\n\n## Chat {dialogo}\n\n> **Ana:** Hola.").avisos, [], "un chat citado con «>» también vale");
});

test("leerDiagrama: premisas y conclusión, o si y entonces", () => {
  assert.deepEqual(leerDiagrama("argumento", "- Llueve.\nLa calle se inunda.\n---\nNo vengas."), { antes: ["Llueve.", "La calle se inunda."], despues: ["No vengas."] });
  assert.deepEqual(leerDiagrama("condicional", "está desenchufado\n---\nno arranca\n"), { antes: ["está desenchufado"], despues: ["no arranca"] });
  assert.match(leerDiagrama("argumento", "A\nB\nC\nD\nE\n---\nF").error, /de 1 a 4 premisas/);
  assert.match(leerDiagrama("argumento", "A\n---\nB\nC").error, /una conclusión/);
});

test("las palabras de un diagrama cuentan (se leen en la tarjeta); las de otro bloque de código, no", () => {
  assert.equal(contarPalabras("Hola.\n\n```argumento\nUna premisa.\n---\nLa conclusión.\n```"), 5);
  assert.equal(contarPalabras("Hola.\n\n```mermaid\ngraph TD; A-->B\n```"), 1);
});

test("el validador revisa las marcas de las tarjetas, y el cierre «para llevarte» no cuenta como tarjeta de más", () =>
  conCopia((dir) => {
    writeFileSync(join(dir, capsula1, "texto.md"), "Uno.\n\n## Dos {escena}\n\nT.");
    assert.match(errores(dir), /texto\.md: la tarjeta 2 \(«Dos»\) dice \{escena\}/);
    writeFileSync(join(dir, capsula1, "texto.md"), "Uno.\n\n## Dos\n\nT.\n\n## Tres\n\nT.\n\n## Para llevarte {llevarte}\n\nEso.");
    const { errores: e, avisos } = validarContenido(dir);
    assert.deepEqual(e, []);
    assert.doesNotMatch(avisos.join("\n"), /tarjetas de texto/);
    assert.match(avisos.join("\n"), /texto\.en\.md: sus tarjetas no tienen los mismos tipos/);
    writeFileSync(join(dir, capsula1, "texto.md"), "Uno.\n\n```condicional\nsolo una línea\n```");
    assert.match(errores(dir), /el diagrama condicional le falta la línea/);
  }));

test("el color y el ícono de una unidad: los de capsulas.json, o por su número; el esquema acepta solo los que dibuja el sitio", () => {
  assert.equal(colorDe({ numero: 1 }), "azul");
  assert.equal(colorDe({ numero: 3 }), "coral");
  assert.equal(colorDe({ numero: COLORES_UNIDAD.length + 1 }), "azul");
  assert.equal(colorDe({ numero: 1, color: "verde" }), "verde");
  assert.equal(iconoDe({ numero: 2 }), "flechas");
  const esquema = JSON.parse(readFileSync(join(tools, "../schemas/capsulas.schema.json"), "utf8")).properties.unidades.items.properties;
  assert.deepEqual(esquema.color.enum, COLORES_UNIDAD);
  assert.deepEqual(esquema.icono.enum, ICONOS_UNIDAD);
  // Cada color y cada ícono existen en el sitio: el CSS de la unidad y el dibujo de la portada.
  const css = readFileSync(join(tools, "../site/src/styles/capsulas.css"), "utf8");
  const dibujos = readFileSync(join(tools, "../internal/sitio/plantillas/CapsulasDibujos.html"), "utf8");
  for (const c of COLORES_UNIDAD) assert.equal((css.match(new RegExp(`\\.cap-u-${c} \\{`, "g")) ?? []).length, 3, `el color ${c}, en claro y en oscuro (con y sin data-theme)`);
  for (const i of ICONOS_UNIDAD) assert.match(dibujos, new RegExp(`id="cap-d-${i}"`));
  conCopia((dir) => {
    editar(dir, "capsulas.json", (c) => {
      c.unidades[0].color = "fucsia";
      return c;
    });
    assert.match(errores(dir), /color: must be equal to one of the allowed values/);
  });
});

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

test("rechaza una unidad con el nombre de las descargas de un atajo", () =>
  conCopia((dir) => {
    editar(dir, "capsulas.json", (c) => {
      c.unidades[0].id = "archivos";
      return c;
    });
    assert.match(errores(dir), /no puede llamarse archivos/);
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

test("una colección puede estar vacía y solo se leen las carpetas con plan en atajos/", () => {
  const dir = mkdtempSync(join(tmpdir(), "atajos-"));
  try {
    const config = join(dir, "caminos.json");
    writeFileSync(config, JSON.stringify({ atajos: [{ repo: "ejemplo/cortos", dir }] }));
    const env = { CAMINOS_JSON: config };
    assert.deepEqual(cursos(env), []);
    cpSync(ejemplo, join(dir, "atajos", ".oculto"), { recursive: true });
    cpSync(ejemplo, join(dir, "atajos", "docs", "modelo"), { recursive: true });
    cpSync(ejemplo, join(dir, "atajos", "visible"), { recursive: true });
    assert.deepEqual(cursos(env), [{ dir: join(dir, "atajos", "visible"), repo: "ejemplo/cortos", atajo: "borrador" }]);
    const indice = join(dir, "atajos.json");
    writeFileSync(indice, JSON.stringify({ atajos: [{ id: "visible", carpeta: "visible", estado: "publicado" }] }));
    assert.equal(cursos(env)[0].atajo, "publicado");
    writeFileSync(indice, JSON.stringify({ atajos: [{ id: "otro", carpeta: "otro", estado: "publicado" }] }));
    assert.throws(() => cursos(env), /falta atajos\/otro\/atajo.json/);
    assert.deepEqual(cursos({ ...env, ATAJOS: "" }), []);
    assert.deepEqual(cursos({ ...env, CONTENT_DIR: "tools/ejemplo" }), []);
    assert.ok(RESERVADAS.includes("atajos"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// --- El caso en cuatro pasos (comparacion.json)

const conComparacion = (fn) =>
  conCopia((dir) => {
    cpSync(join(tools, "fixtures/comparacion"), join(dir, capsula1), { recursive: true });
    fn(dir, (cambio, f = "comparacion.json") => editar(dir, `${capsula1}/${f}`, (c) => ({ ...c, ...cambio })));
  });

test("una cápsula puede traer un caso en cuatro pasos, con su traducción al día", () =>
  conComparacion((dir) => {
    const { errores, avisos } = validarContenido(dir);
    assert.deepEqual(errores, []);
    assert.doesNotMatch(avisos.join("\n"), /comparacion/);
    // Si cambia un texto del original, la traducción queda vieja. «despues_de» no se traduce y no la toca.
    editar(dir, `${capsula1}/comparacion.json`, (c) => ({ ...c, despues_de: "En una charla" }));
    assert.doesNotMatch(validarContenido(dir).avisos.join("\n"), /comparacion/);
    editar(dir, `${capsula1}/comparacion.json`, (c) => ({ ...c, pide: "«Otra cosa»." }));
    assert.match(validarContenido(dir).avisos.join("\n"), /comparacion\.en\.json/);
  }));

test("en el caso en cuatro pasos pasa uno solo de los dos resultados, en cada idioma", () =>
  conComparacion((dir, cambiar) => {
    cambiar({ esperado: { estado: "3 filas" } });
    assert.match(errores(dir), /en uno solo de los dos resultados/);
    cambiar({ esperado: { estado: "2 filas" } });
    cambiar({ esperado: { estado: "two rows" } }, "comparacion.en.json");
    assert.match(errores(dir), /comparacion\.en\.json: «esperado» y «real» no coinciden/);
  }));

test("el caso en cuatro pasos va después de una tarjeta que existe y que no es la última, en cada idioma", () =>
  conComparacion((dir, cambiar) => {
    cambiar({ despues_de: "Una que no está" });
    assert.match(errores(dir), /«Una que no está», que no está en texto\.md/);
    cambiar({ despues_de: "Para llevarte" });
    assert.match(errores(dir), /la última tarjeta/);
    cambiar({ despues_de: "En una charla" });
    assert.equal(errores(dir), "");
    const trad = join(dir, capsula1, "texto.en.md");
    writeFileSync(trad, readFileSync(trad, "utf8").replace("## In a chat {dialogo}\n", ""));
    assert.match(errores(dir), /texto\.en\.md: tiene otra cantidad de tarjetas/);
  }));

test("el caso en cuatro pasos sigue su esquema, con dos resultados distintos, y no va en una unidad que se lee de corrido", () =>
  conComparacion((dir, cambiar) => {
    const { resultados } = JSON.parse(readFileSync(join(dir, capsula1, "comparacion.json"), "utf8"));
    cambiar({ resultados: resultados.slice(1) });
    assert.match(errores(dir), /comparacion\.json\/resultados/);
    cambiar({ resultados: resultados.map((r) => ({ ...r, id: "igual" })) });
    assert.match(errores(dir), /los dos resultados tienen el mismo id/);
    cambiar({ resultados });
    writeFileSync(join(dir, "lecciones.json"), JSON.stringify({ mirar: {} }));
    assert.match(errores(dir), /la unidad mirar se lee de corrido/);
  }));

test("el esquema del caso en cuatro pasos: cada campo obligatorio, ninguno de más, dos resultados y textos que digan algo", () =>
  conComparacion((dir, cambiar) => {
    const ruta = join(dir, capsula1, "comparacion.json");
    const original = JSON.parse(readFileSync(ruta, "utf8"));
    const probar = (datos, espera) => {
      writeFileSync(ruta, JSON.stringify(datos));
      assert.match(errores(dir), espera, JSON.stringify(datos)?.slice(0, 200));
    };
    const sin = (o, k) => Object.fromEntries(Object.entries(o).filter(([x]) => x !== k));
    const [uno, dos] = original.resultados;
    for (const k of ["titulo", "despues_de", "pide", "inicial", "responde", "esperado", "resultados"]) probar(sin(original, k), new RegExp(`comparacion\\.json: must have required property '${k}'`));
    for (const k of ["id", "nombre", "actuo", "hizo", "real"]) probar({ ...original, resultados: [sin(uno, k), dos] }, new RegExp(`/resultados/0: must have required property '${k}'`));
    for (const k of ["inicial", "esperado"]) probar({ ...original, [k]: { texto: "Sin estado." } }, new RegExp(`/${k}: must have required property 'estado'`));
    const deMas = /must NOT have additional properties/;
    for (const datos of [{ ...original, otro: 1 }, { ...original, rotulos: { otro: "Otro" } }, { ...original, textos: { otro: "Otro" } }, { ...original, inicial: { estado: "0 filas", otro: 1 } }, { ...original, resultados: [{ ...uno, otro: 1 }, dos] }]) probar(datos, deMas);
    probar({ ...original, resultados: [uno, dos, { ...uno, id: "tercero", nombre: "Tercero" }] }, /must NOT have more than 2 items/);
    probar({ ...original, pide: "   " }, /\/pide: must match pattern/);
    probar({ ...original, inicial: { estado: "  " } }, /\/inicial\/estado: must match pattern/);
    probar({ ...original, resultados: [{ ...uno, real: { estado: " " } }, dos] }, /\/resultados\/0\/real\/estado: must match pattern/);
    probar({ ...original, resultados: [uno, { ...dos, nombre: uno.nombre }] }, /los dos resultados tienen el mismo nombre/);
    for (const nada of [null, false, 0, "", []]) probar(nada, /comparacion\.json: must be object/);
    // Un estado puede ser un solo carácter.
    writeFileSync(ruta, JSON.stringify(original));
    cambiar({ inicial: { estado: "0" } });
    assert.equal(errores(dir), "");
  }));

test("la traducción del caso en cuatro pasos va completa, y si está mal armada lo dice sin cortarse", () =>
  conComparacion((dir, cambiar) => {
    const ruta = join(dir, capsula1, "comparacion.en.json");
    const en = JSON.parse(readFileSync(ruta, "utf8"));
    for (const [cambio, espera] of [
      [{ resultados: null }, /comparacion\.en\.json: falta traducir resultados\.vacia\.nombre/],
      [{ resultados: { ...en.resultados, vacia: null } }, /falta traducir resultados\.vacia\.nombre/],
      [{ inicial: null }, /falta traducir inicial\.estado/],
      [{ pide: " " }, /falta traducir pide/],
      [{ resultados: { ...en.resultados, anotada: { ...en.resultados.anotada, nombre: en.resultados.vacia.nombre } } }, /comparacion\.en\.json: los dos resultados tienen el mismo nombre/],
    ]) {
      cambiar({ ...en, ...cambio }, "comparacion.en.json");
      assert.match(errores(dir), espera);
    }
    writeFileSync(ruta, "null");
    assert.match(errores(dir), /comparacion\.en\.json: falta traducir titulo/);
    rmSync(ruta);
    assert.match(errores(dir), /comparacion\.en\.json: falta, y sin ella/);
  }));

// Lo que no puede llegar a la página como HTML, y qué dice el validador de cada uno.
const MALICIOSOS = [
  ['<img src=x onerror="window.inyectado=1">hola', /una etiqueta HTML/],
  ["<script>window.inyectado=1</script>", /una etiqueta HTML/],
  ["<script>hola <img src=x onerror=window.inyectado=1 ", /una etiqueta HTML/],
  ["**<svg onload=\"window.inyectado=1\">**", /una etiqueta HTML/],
  ["[a](javascript:window.inyectado=1)", /un enlace a «javascript:/],
  ["[a](java&#x73;cript:window.inyectado=1)", /un enlace a «/],
  ["<javascript:window.inyectado=1>", /un enlace a «javascript:/],
  ["[a](data:text/html,hola)", /un enlace a «data:/],
  ["[a](mailto:ana@example.org)", /un enlace a «mailto:.*solo se admiten/],
  ["![a](x.png)", /una imagen \(«!\[a\]\(x\.png\)»\)/],
];

test("en el caso en cuatro pasos se puede escribir un «<» o un correo, y los textos cortos van sin Markdown", () => {
  for (const [texto, html] of [
    ["si x<y, sigue", "si x&lt;y, sigue"],
    ["menos de 3 <4 filas> y <", "menos de 3 &lt;4 filas&gt; y &lt;"],
    ["<svg onload=window.inyectado=1>", "&lt;svg onload=window.inyectado=1&gt;"], // mal escrita: no es una etiqueta
    ["Escribile a ana@example.org", "Escribile a ana@example.org"],
    ["`<b>`", "<code>&lt;b&gt;</code>"],
  ]) {
    assert.deepEqual(problemasDeLinea(texto), [], texto);
    assert.equal(lineaSegura(texto), html);
  }
  for (const bien of ["0 filas", "x<y", "ana@example.org", "https://example.org/", "2 * 3 * 4", "Marta & Ana"]) assert.deepEqual(problemasDeLinea(bien, { sinMarkdown: true }), [], bien);
  for (const mal of ["[Sigue vacía](https://example.org)", "Sigue **vacía**", "_Sigue_", "`0 filas`"]) assert.match(problemasDeLinea(mal, { sinMarkdown: true }).join(), /Markdown \(«.*se muestra tal cual/, mal);
  // El consejo para nombrar una etiqueta vale en el campo que lo da: con él, el texto pasa.
  assert.match(problemasDeLinea("Falta <b>").join(), /«<b>».*comillas invertidas/);
  assert.deepEqual(problemasDeLinea("Falta `<b>`"), []);
  const corto = problemasDeLinea("Falta <b>", { sinMarkdown: true }).join();
  assert.match(corto, /«<b>».*sin los signos < y >/);
  assert.doesNotMatch(corto, /comillas invertidas/);
  assert.deepEqual(problemasDeLinea("Falta b", { sinMarkdown: true }), []);
  conComparacion((dir, cambiar) => {
    const { resultados: [uno, dos] } = JSON.parse(readFileSync(join(dir, capsula1, "comparacion.json"), "utf8"));
    cambiar({ pide: "**Anotá** [esto](https://example.org/) si x<y y avisale a ana@example.org" });
    assert.equal(errores(dir), "");
    const M = "[a](https://example.org/)";
    cambiar({ titulo: M, rotulos: { pide: M }, inicial: { estado: M }, resultados: [{ ...uno, nombre: M }, dos] });
    for (const donde of ["titulo", "rotulos.pide", "inicial.estado", "resultados.0.nombre"]) assert.ok(errores(dir).includes(`comparacion.json: «${donde}» trae Markdown («${M}»)`), donde);
  });
});

test("ningún texto del caso en cuatro pasos llega como HTML: el validador lo rechaza y la página lo escapa", () => {
  for (const [malo, problema] of MALICIOSOS) {
    assert.match(problemasDeLinea(malo).join(), problema, malo);
    const html = lineaSegura(malo).replace(/<\/?strong>/g, "");
    assert.doesNotMatch(html, /</, `${malo} sale como ${html}`);
  }
  // Lo que sí va: Markdown, un enlace a la web y un «menor que».
  assert.deepEqual(problemasDeLinea("**2** < 3 & `a<b>` y [esto](https://example.org/?a=1&b=2)"), []);
  assert.equal(lineaSegura("**2** < 3 & `a<b>` y [esto](https://example.org/)"), '<strong>2</strong> &lt; 3 &amp; <code>a&lt;b&gt;</code> y <a href="https://example.org/">esto</a>');
  assert.equal(lineaSegura('[a](https://example.org/ "x\\" onclick=\\"y")').match(/onclick=\S/)?.[0] ?? "", "onclick=&");
  conComparacion((dir) => {
    for (const f of ["comparacion.json", "comparacion.en.json"]) {
      const ruta = join(dir, capsula1, f);
      const bueno = readFileSync(ruta, "utf8");
      const datos = JSON.parse(bueno);
      // En cada lugar que tiene un texto, y no solo en los que hoy se muestran con Markdown.
      const lugares = [];
      const recorrer = (o, camino) => { for (const [k, v] of Object.entries(o)) if (typeof v === "string") { if (!["id", "original", "despues_de"].includes(k)) lugares.push([...camino, k]); } else if (v && typeof v === "object") recorrer(v, [...camino, k]); };
      recorrer(datos, []);
      assert.ok(lugares.length > 10);
      for (const lugar of lugares) {
        const copia = structuredClone(datos);
        lugar.slice(0, -1).reduce((o, k) => o[k], copia)[lugar.at(-1)] = MALICIOSOS[0][0];
        writeFileSync(ruta, JSON.stringify(copia));
        assert.ok(errores(dir).includes(`${f}: «${lugar.join(".")}» trae una etiqueta HTML`), `${f} ${lugar.join(".")}`);
      }
      writeFileSync(ruta, bueno);
    }
  });
});
