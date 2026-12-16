// La licencia de cada ficha, en palabras. Node corre el .ts sacándole los tipos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { licenciaEnPalabras } from "../site/src/lib/licencia.ts";

// Todos los valores que usan las fichas de pathsto/ciberseguridad (main y ramas abiertas) y los del esquema.
const esperado = {
  "sin-licencia-abierta": "Sin licencia abierta conocida: solo se enlaza",
  "sin-licencia-abierta-verificada": "Sin licencia abierta: solo se enlaza",
  "youtube-estandar": "Licencia estándar de YouTube: se enlaza o se mira con el reproductor de YouTube",
  "dominio-publico": "Dominio público: se puede copiar y adaptar",
  "dominio-publico-eeuu": "Dominio público en Estados Unidos: se puede copiar y adaptar",
  "CC-BY-4.0": "CC BY 4.0: se puede copiar y adaptar citando la fuente",
  "CC-BY-SA-4.0": "CC BY-SA 4.0: se puede copiar y adaptar citando la fuente y con la misma licencia",
  "CC-BY-SA-3.0-or-later": "CC BY-SA 3.0 o posterior: se puede copiar y adaptar citando la fuente y con la misma licencia",
  "CC-BY-ND-4.0": "CC BY-ND 4.0: sin cambios, solo se enlaza",
  "CC-BY-NC-4.0": "CC BY-NC 4.0: uso no comercial, solo se enlaza",
  "CC-BY-NC-SA-3.0": "CC BY-NC-SA 3.0: uso no comercial, solo se enlaza",
  "CC-BY-NC-SA-4.0": "CC BY-NC-SA 4.0: uso no comercial, solo se enlaza",
  "CC-BY-NC-ND-4.0": "CC BY-NC-ND 4.0: uso no comercial y sin cambios, solo se enlaza",
  CC0: "CC0, dominio público: se puede copiar y adaptar",
  OpenContent: "Licencia OpenContent: se puede copiar y adaptar citando la fuente",
  "PSF-2.0": "Licencia de la Python Software Foundation (PSF 2.0): se puede copiar y adaptar citando la fuente",
  "GPL-3.0-or-later (aviso de la ficha; solo enlace)": "Licencia libre GPL 3.0 o posterior: solo se enlaza",
};

test("cada licencia conocida se dice en palabras", () => {
  for (const [id, texto] of Object.entries(esperado)) assert.equal(licenciaEnPalabras(id), texto, id);
});

test("una licencia desconocida o vacía nunca muestra el identificador", () => {
  for (const id of ["licencia-rara-1.0", "MIT", "", undefined, null]) {
    const texto = licenciaEnPalabras(id);
    assert.match(texto, /solo se enlaza$/);
    if (id) assert.ok(!texto.includes(id), `${id} → ${texto}`);
  }
});

test("en inglés, las mismas licencias en palabras", () => {
  assert.equal(licenciaEnPalabras("CC-BY-SA-4.0", "en"), "CC BY-SA 4.0: can be copied and adapted with attribution and under the same license");
  assert.equal(licenciaEnPalabras("youtube-estandar", "en"), "Standard YouTube license: linked or watched with YouTube's player");
  assert.equal(licenciaEnPalabras("GPL-3.0-or-later", "en"), "Free license GPL 3.0 or later: linked only");
  assert.equal(licenciaEnPalabras("rara", "en"), "Other license: linked only");
  assert.equal(licenciaEnPalabras("CC-BY-4.0", "pt"), "CC BY 4.0: se puede copiar y adaptar citando la fuente", "un idioma sin textos usa el castellano");
});
