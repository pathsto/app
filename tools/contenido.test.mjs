// Lo que el sitio calcula del contenido sin leer archivos. Node corre el .ts sacándole los tipos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { embedYoutube } from "../site/src/lib/contenido.ts";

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
