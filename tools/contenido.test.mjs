// Lo que el sitio calcula del contenido sin leer archivos. Node corre el .ts sacándole los tipos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { embedYoutube, unidades } from "../site/src/lib/contenido.ts";

const video = { id: "v", url: "https://www.youtube.com/watch?v=abcdef12345", tipo: "video", autor: "x", licencia: "youtube-estandar", idioma: "es", embebible: true, revisado: null, por_que: "Video de prueba." };

test("embedYoutube usa el modo privacidad y no agrega tramo si no hay", () => {
  assert.equal(embedYoutube(video), "https://www.youtube-nocookie.com/embed/abcdef12345");
});

test("embedYoutube arranca en desde", () => {
  assert.equal(embedYoutube(video, "1:30"), "https://www.youtube-nocookie.com/embed/abcdef12345?start=90");
});

test("embedYoutube corta en hasta", () => {
  assert.equal(embedYoutube(video, "1:30", "6:05"), "https://www.youtube-nocookie.com/embed/abcdef12345?start=90&end=365");
});

test("embedYoutube corta en hasta aunque no haya desde", () => {
  assert.equal(embedYoutube(video, undefined, "4:00"), "https://www.youtube-nocookie.com/embed/abcdef12345?end=240");
  assert.equal(embedYoutube({ ...video, url: "https://youtu.be/abcdef12345" }, "0:00", "2:10"), "https://www.youtube-nocookie.com/embed/abcdef12345?end=130");
});

test("embedYoutube no embebe lo que la ficha no permite", () => {
  assert.equal(embedYoutube({ ...video, embebible: false }, "1:00", "2:00"), null);
});

// Las unidades de la página de la materia: cada desafío agrupa sus clases donde aparece la primera.
const plan = [1, 2, 3, 4, 5, 6].map((numero) => ({ numero, titulo: `Clase ${numero}` }));
const resumen = (tramos) => tramos.map((t) => (t.tipo === "unidad" ? `D${t.desafio.numero}:${t.clases.map((c) => c.numero).join(",")}` : `-:${t.clases.map((c) => c.numero).join(",")}`));

test("unidades sin desafíos deja todas las clases en un tramo suelto", () => {
  assert.deepEqual(resumen(unidades(plan)), ["-:1,2,3,4,5,6"]);
});

test("unidades agrupa las clases de cada desafío y deja sueltas las que no son de ninguno", () => {
  const desafios = [{ numero: 1, titulo: "Uno", clases: [1, 2, 3] }, { numero: 2, titulo: "Dos", clases: [5, 6], carpeta: "02-dos" }];
  assert.deepEqual(resumen(unidades(plan, desafios)), ["D1:1,2,3", "-:4", "D2:5,6"]);
});

test("unidades pone cada unidad donde está su primera clase, aunque sus clases no sean seguidas", () => {
  const desafios = [{ numero: 1, titulo: "Uno", clases: [2, 5] }];
  assert.deepEqual(resumen(unidades(plan, desafios)), ["-:1", "D1:2,5", "-:3,4,6"]);
});
