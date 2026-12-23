// Revisa el HTML de un atajo con lecciones (docs/atajos.md) ya armado como borrador: lo que se ve sale de su plan.
// Uso: node tools/probar-lecciones.mjs <carpeta del sitio armado> <carpeta del atajo>
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { enlaceArchivo } from "./lecciones.mjs";
import { rutaTraduccion } from "./idiomas.mjs";

const [DIST, ATAJO] = process.argv.slice(2).map((p) => resolve(p));
const plan = JSON.parse(readFileSync(join(ATAJO, "atajo.json"), "utf8"));
const veces = (texto, parte) => texto.split(parte).length - 1;
const TEXTOS = { es: { etapa: "Etapa", borrador: "Borrador", vieja: /c[aá]psula|\bunidad(es)?\b/i }, en: { etapa: "Stage", borrador: "Draft", vieja: /capsule|\bunits?\b/i } };

for (const [idioma, t] of Object.entries(TEXTOS)) {
  const inicio = join(DIST, idioma === "es" ? "" : idioma, "atajos", plan.id);
  const pagina = (ruta) => {
    const html = readFileSync(join(inicio, ruta, "index.html"), "utf8");
    // La interfaz, sin lo que escribió el autor ni los datos para el navegador.
    let codigo = false;
    const interfaz = html.split("<main")[1].split("</main>")[0].split("<").map((x) => {
      const [, cierra, etiqueta] = /^(\/?)(\w*)/.exec(x);
      if (/^(script|style)$/.test(etiqueta)) codigo = !cierra;
      return codigo ? "" : x.slice(x.indexOf(">") + 1);
    }).join(" ");
    assert.doesNotMatch(interfaz, t.vieja, `${idioma} ${ruta}: texto de otro formato`);
    return html;
  };
  const portada = pagina("");
  assert.ok(portada.includes(`<strong>${t.borrador}`), "sin estado en caminos.json, es un borrador");
  // En inglés, INICIO lleva a la versión en inglés de cada archivo.
  const guia = enlaceArchivo(plan, "proyecto/LEEME.md", idioma, false);
  assert.ok(guia.endsWith(idioma === "en" ? rutaTraduccion("proyecto/LEEME.md", "en") : "proyecto/LEEME.md") && portada.includes(`href="${guia}"`), "enlace de INICIO");
  pagina("repaso");
  for (const [i, etapa] of plan.etapas.entries()) {
    const html = pagina(etapa.id);
    assert.ok(html.includes(`${t.etapa} ${i + 1}`));
    const partes = html.split('<li class="cap-capsula').slice(1);
    assert.equal(partes.length, etapa.lecciones.length);
    for (const [j, l] of etapa.lecciones.entries()) {
      const nn = String(l.numero).padStart(2, "0");
      assert.ok(partes[j].includes(`id="c-${nn}" data-id="${etapa.id}/${nn}"`), "el número va en el ancla y en el avance");
      assert.match(partes[j], new RegExp(`id="c-${nn}-titulo">${j + 1}\\. `), "se muestra la posición");
      assert.equal(veces(partes[j], `id="c-${nn}-practica"`), l.practica ? 1 : 0);
      assert.equal(veces(partes[j], `id="c-${nn}-solucion"`), l.solucion ? 1 : 0);
      if (!l.solucion) continue;
      // La solución está una sola vez, plegada.
      const md = readFileSync(join(ATAJO, idioma === "es" ? l.solucion : rutaTraduccion(l.solucion, idioma)), "utf8");
      const frase = md.replace(/^---[\s\S]*?---\n/, "").match(/[\wáéíóúñ ]+/g).sort((a, b) => b.length - a.length)[0].trim();
      const plegada = partes[j].split(`<details id="c-${nn}-solucion"`)[1].split("</details>")[0];
      assert.deepEqual([veces(plegada, frase), veces(html, frase)], [1, 1], `la solución de ${etapa.id}/${nn}, solo plegada`);
    }
  }
  console.log(`ok ${idioma} ${plan.id} (${plan.etapas.length} etapas)`);
}
