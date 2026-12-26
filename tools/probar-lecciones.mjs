// Revisa el HTML de un atajo con lecciones (docs/atajos.md) ya armado como borrador: lo que se ve sale de su plan.
// Uso: node tools/probar-lecciones.mjs <carpeta del sitio armado> <carpeta del atajo>
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { enlaceArchivo } from "./lecciones.mjs";
import { rutaTraduccion } from "./idiomas.mjs";
import { partesDelPlan } from "../site/src/lib/plan-atajo.ts";
import { duracion } from "../site/src/lib/recorrido.ts";

const [DIST, ATAJO] = process.argv.slice(2).map((p) => resolve(p));
const plan = JSON.parse(readFileSync(join(ATAJO, "atajo.json"), "utf8"));
const partes = partesDelPlan(plan);
const veces = (texto, parte) => texto.split(parte).length - 1;
const TEXTOS = { es: { etapa: "Etapa", borrador: "Borrador", optativa: "Optativa · Podés saltearla · ", eleccion: "A elección · ", vieja: /c[aá]psula|\bunidad(es)?\b/i }, en: { etapa: "Stage", borrador: "Draft", optativa: "Optional · You can skip it · ", eleccion: "Your choice · ", vieja: /capsule|\bunits?\b/i } };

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
  const guia = enlaceArchivo(plan, "proyecto/LEEME.md", idioma);
  assert.ok(guia.endsWith(idioma === "en" ? rutaTraduccion("proyecto/LEEME.md", "en") : "proyecto/LEEME.md") && portada.includes(`href="${guia}"`), "enlace de INICIO");
  // En el plan, cada etapa con sus lecciones y, después de todas, las que son a elección, juntas. Cada una con su ficha, si tiene.
  const filas = portada.split('<li class="fila" data-id="').slice(1).map((f) => f.split("</li></ul></div></li>")[0]);
  assert.deepEqual(filas.map((f) => f.split('"')[0]), [...partes.filter((p) => !p.grupo), ...partes.filter((p) => p.grupo)].map((p) => p.id));
  assert.equal(portada.split('id="eleccion-')[0].split('data-id="').length - 1, partes.filter((p) => !p.grupo).length);
  const traducido = JSON.parse(readFileSync(join(ATAJO, idioma === "es" ? "atajo.json" : "atajo.en.json"), "utf8"));
  for (const f of filas) {
    const [etapa, nn] = f.split('"')[0].split("/");
    const { optativa, grupo_eleccion, minutos, ficha = {} } = plan.etapas.find((e) => e.id === etapa).lecciones.find((l) => l.numero === Number(nn));
    // Todas dicen cuánto llevan; las que no son obligatorias, además qué son.
    assert.equal(f.split('atajo-tipo">')[1]?.split("</p>")[0].split(/<[^>]+>/).join(""), (optativa ? t.optativa : grupo_eleccion ? t.eleccion : "") + duracion(minutos), `${etapa}/${nn}`);
    assert.deepEqual([veces(f, "<dl"), veces(f, "<dd>")], [Object.keys(ficha).length ? 1 : 0, Object.keys(ficha).length], `ficha de ${etapa}/${nn}`);
  }
  // El tiempo total es fijo y lleva la aclaración del plan.
  const resumen = portada.split("atajo-resumen")[1].split("</p>")[0];
  assert.match(resumen, idioma === "es" ? /Unas \d+ horas, con un cierre\. Lo optativo suma/ : /About \d+ hours, including one final project\. The optional/);
  if (traducido.nota_tiempo) assert.ok(resumen.endsWith(traducido.nota_tiempo));
  // La portada del sitio y la lista de atajos lo presentan con la misma descripción.
  for (const lista of ["", "atajos"]) {
    const html = readFileSync(join(DIST, idioma === "es" ? "" : idioma, lista, "index.html"), "utf8");
    const enlace = `href="${idioma === "es" ? "" : "/en"}/atajos/${plan.id}/"`;
    const tarjeta = html.split("<li").find((li) => li.includes(enlace) && li.includes("tarjeta-titulo"));
    assert.ok(tarjeta?.includes(`>${traducido.descripcion}</p>`), `${idioma} /${lista}: falta la descripción`);
  }
  pagina("repaso");
  // Los enlaces de las lecciones llevan a algo que existe, también desde la página de un cierre y hacia ella.
  const revisarEnlaces = (ruta, html) => {
    for (const [, href] of html.split("<main")[1].split("</main>")[0].matchAll(/href="([^"]+)"/g)) {
      const { origin, pathname, hash } = new URL(href, `https://x/${ruta}/`);
      if (origin !== "https://x" || pathname.includes("/archivos/")) continue;
      const destino = readFileSync(join(DIST, pathname, "index.html"), "utf8");
      assert.ok(!hash || destino.includes(`id="${hash.slice(1)}"`), `${ruta}: ${href} no existe`);
    }
  };
  for (const [i, etapa] of plan.etapas.entries()) {
    const html = pagina(etapa.id);
    revisarEnlaces(`${idioma === "es" ? "" : "en/"}atajos/${plan.id}/${etapa.id}`, html);
    assert.ok(html.includes(`${t.etapa} ${i + 1}`));
    // Lo que solo sirve con JavaScript no viaja en la página, y de los dibujos van los que se usan.
    assert.doesNotMatch(html, /data-(acciones|devolucion|autoevaluo)/, `${etapa.id}: los controles de las preguntas los arma el navegador`);
    const dibujos = (re) => [...new Set([...html.matchAll(re)].map((m) => m[1]))].sort();
    assert.deepEqual(dibujos(/<symbol id="([^"]+)"/g), dibujos(/<use href="#([^"]+)"/g), `${etapa.id}: dibujos que van y que se usan`);
    const partes = html.split('<li class="cap-capsula').slice(1);
    assert.equal(partes.length, etapa.lecciones.length);
    // «Siguiente» va por las obligatorias, también desde un cierre en el medio del atajo: al final de la etapa y de ahí a la otra.
    const obligatoria = (l) => !l.optativa && !l.grupo_eleccion;
    const otra = plan.etapas.slice(i + 1).find((e) => e.lecciones.some(obligatoria));
    const siguiente = (parte) => /href="([^"]*)"/.exec(parte.split("<a ").findLast((a) => a.split(">")[0].includes("cap-siguiente") && !a.split(">")[0].includes("solo-rapido")))[1];
    for (const [j, parte] of partes.entries()) {
      const sig = etapa.lecciones.slice(j + 1).find(obligatoria);
      if ((sig || otra) && !etapa.lecciones[j].grupo_eleccion) assert.equal(siguiente(parte), sig ? `#c-${String(sig.numero).padStart(2, "0")}` : "#cap-fin", `siguiente de ${etapa.id}, ${j + 1}`);
    }
    if (otra) assert.match(html.split('id="cap-fin"')[1], new RegExp(`href="[^"]*/atajos/${plan.id}/${otra.id}/"`));
    for (const [j, l] of etapa.lecciones.entries()) {
      const nn = String(l.numero).padStart(2, "0");
      assert.ok(partes[j].includes(`id="c-${nn}" data-id="${etapa.id}/${nn}"`), "el número va en el ancla y en el avance");
      assert.match(partes[j], new RegExp(`id="c-${nn}-titulo">${j + 1}\\. `), "se muestra la posición");
      // Un cierre tiene su propia página; en la etapa, una tarjeta que lleva ahí.
      let aca = html;
      if (l.grupo_eleccion) {
        const ruta = `${etapa.id}/${nn}`;
        assert.ok(partes[j].includes(`class="btn secundario" href="${idioma === "es" ? "" : "/en"}/atajos/${plan.id}/${ruta}/"`), `la tarjeta de ${ruta}`);
        assert.doesNotMatch(partes[j], /<form|cap-practica|<details/, "la lección no viaja dos veces");
        aca = pagina(ruta);
        revisarEnlaces(`${idioma === "es" ? "" : "en/"}atajos/${plan.id}/${ruta}`, aca);
        partes[j] = aca.split('<li class="cap-capsula')[1];
        assert.equal(siguiente(partes[j]), "#cap-fin");
        assert.ok(aca.split('id="cap-fin"')[1].includes(`class="btn" href="${idioma === "es" ? "" : "/en"}/atajos/${plan.id}/"`), "del cierre se vuelve al plan");
      }
      assert.equal(veces(partes[j], `id="c-${nn}-practica"`), l.practica ? 1 : 0);
      assert.equal(veces(partes[j], `id="c-${nn}-solucion"`), l.solucion ? 1 : 0);
      if (!l.solucion) continue;
      // La solución está una sola vez, plegada.
      const md = readFileSync(join(ATAJO, idioma === "es" ? l.solucion : rutaTraduccion(l.solucion, idioma)), "utf8");
      const frase = md.replace(/^---[\s\S]*?---\n/, "").match(/[\wáéíóúñ ]+/g).sort((a, b) => b.length - a.length)[0].trim();
      const plegada = partes[j].split(`<details id="c-${nn}-solucion"`)[1].split("</details>")[0];
      assert.deepEqual([veces(plegada, frase), veces(aca, frase)], [1, 1], `la solución de ${etapa.id}/${nn}, solo plegada`);
    }
  }
  console.log(`ok ${idioma} ${plan.id} (${plan.etapas.length} etapas)`);
}
