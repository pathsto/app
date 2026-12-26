// La barra de contenidos de una clase o un desafío (contenidosDePagina en site/src/lib/barra.ts): solo la materia de la
// página, con sus clases publicadas en orden, sus desafíos y su evaluación, y la página actual marcada. En cualquier otra
// página, ninguna. Node corre el .ts sacándole los tipos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

process.env.GUFA_IDIOMAS = '["es","en"]';
const { anteriorYSiguiente, barraDePagina, contenidosDePagina } = await import("../site/src/lib/barra.ts");
const { crearTraductor } = await import("../site/src/lib/traductor.ts");
const es = JSON.parse(readFileSync(new URL("../site/src/textos/es.json", import.meta.url), "utf8"));
const t = crearTraductor("es", es, es);

const materia = (id, extra = {}) => ({ id, titulo: `Materia ${id}`, paso: 1, requiere: [], conMaterial: true, ambito: "huerta", evaluacion: false, clases: [], desafios: [], ...extra });
const planes = [
  {
    id: "huerta",
    titulo: "Huerta",
    idiomas: ["es", "en"],
    dir: "/x",
    commit: null,
    materias: [
      materia("regar", {
        evaluacion: true,
        clases: [
          { numero: 1, carpeta: "01-agua", titulo: "Cuánta agua: medir la maceta", pasos: 6 },
          { numero: 2, carpeta: "02-cuando", titulo: "Cuándo regar", pasos: 4 },
          { numero: 3, titulo: "Riego por goteo (planificada)" },
        ],
        desafios: [{ numero: 1, carpeta: "01-balde", titulo: "El balde" }, { numero: 2, titulo: "Sin escribir" }],
      }),
      materia("podar", { clases: [{ numero: 1, carpeta: "01-tijera", titulo: "La tijera", pasos: 3 }] }),
      materia("leer", { ambito: "comunes", desde: "ejemplo/comunes", clases: [{ numero: 1, carpeta: "01-leer", titulo: "Leer", pasos: 2 }] }),
      { id: "cosechar", titulo: "Cosechar", paso: 2, requiere: [], conMaterial: false, evaluacion: false, clases: [], desafios: [] },
    ],
  },
];

test("en una clase: solo su materia, las clases publicadas en orden y la actual marcada", () => {
  const c = contenidosDePagina("/huerta/tramos/regar/02/", "es", planes, t);
  assert.deepEqual(c.materia, { titulo: "Materia regar", href: "/huerta/tramos/regar/" }, "arriba, el enlace a la materia");
  assert.equal(c.ambito, "huerta");
  assert.equal(c.antes, undefined);
  assert.deepEqual(
    c.clases.map((x) => [x.id, x.numero, x.titulo, x.href, x.pasos, x.actual]),
    [
      ["regar/01", 1, "Cuánta agua", "/huerta/tramos/regar/01/", 6, false],
      ["regar/02", 2, "Cuándo regar", "/huerta/tramos/regar/02/", 4, true],
    ],
    "sin la clase planificada ni las de otras materias",
  );
  assert.deepEqual(c.desafios, [{ titulo: "Desafío 1", href: "/huerta/tramos/regar/desafios/01/", actual: false }], "solo los desafíos escritos");
  assert.deepEqual(c.evaluacion, { titulo: "Evaluación", href: "/huerta/tramos/regar/evaluarte/", actual: false });
  const todo = JSON.stringify(c);
  assert.doesNotMatch(todo, /podar|leer|cosechar|Huerta/, "nada de otras materias ni de la carrera");
});

test("en un desafío, el desafío es el actual; sin barra en la materia, la carrera y las demás páginas", () => {
  const c = contenidosDePagina("/huerta/tramos/regar/desafios/01", "es", planes, t);
  assert.equal(c.desafios[0].actual, true);
  assert.ok(c.clases.every((x) => !x.actual));
  for (const ruta of ["/huerta/tramos/regar/", "/huerta/tramos/regar/evaluarte/", "/huerta/tramos/regar/evaluacion/", "/huerta/", "/huerta/correlatividades/", "/mi-avance/", "/huerta/tramos/cosechar/01/", "/otra/materias/regar/01/"]) {
    assert.equal(contenidosDePagina(ruta, "es", planes, t), null, ruta);
  }
});

test("en inglés, con el prefijo; en una materia común, el avance va con el id de la base", () => {
  const en = contenidosDePagina("/en/huerta/tramos/regar/01/", "en", planes, t);
  assert.equal(en.materia.href, "/en/huerta/tramos/regar/");
  assert.deepEqual(en.clases.map((x) => [x.href, x.actual]), [["/en/huerta/tramos/regar/01/", true], ["/en/huerta/tramos/regar/02/", false]]);
  const comun = contenidosDePagina("/huerta/tramos/leer/01/", "es", planes, t);
  assert.equal(comun.ambito, "comunes");
  assert.equal(comun.antes, "huerta", "la clave vieja del navegador era la de la carrera");
  assert.equal(comun.evaluacion, undefined);
});

test("sin las clases para profundizar, anterior y siguiente las saltean; desde una de ellas, van las que se ven", () => {
  const con = structuredClone(planes);
  con[0].materias[0].clases = [1, 2, 3].map((numero) => ({ numero, carpeta: `0${numero}-x`, titulo: `Clase ${numero}`, pasos: 1, ...(numero === 2 ? { nivel: "profundizar" } : {}) }));
  const vecinas = (n, sin) => {
    const { prev, next } = anteriorYSiguiente(barraDePagina(`/huerta/tramos/regar/0${n}/`, "es", con, t).recorrido, sin);
    return [prev.href, next.href].map((h) => h.split("/").at(-2));
  };
  assert.deepEqual([vecinas(1, false)[1], vecinas(1, true)[1], vecinas(3, true)[0]], ["02", "03", "01"]);
  assert.deepEqual(vecinas(2, true), ["01", "03"]);
  assert.deepEqual(contenidosDePagina("/huerta/tramos/regar/01/", "es", con, t).clases.map((c) => !!c.profunda), [false, true, false]);
});
