// Una copia del camino y de la base de ejemplo con las instrucciones que cambian con los niveles (tools/marcas.mjs, docs/formato.md) en
// todos sus lugares, en castellano y en inglés. Texto ficticio.
//   · leer (común): los casos, la lista con «Qué repasar», el examinador con una sección entera, validar-proyecto.md, los dos párrafos del
//     tramo y la consigna de su desafío, que es todo para profundizar.
//   · contar: el desafío 1, con asistente: consigna, comparar.md y validador.md, y un objetivo para profundizar de dos.
import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { extraer, frontmatter, huellaJson, huellaMd } from "../idiomas.mjs";
import { DESAFIO, desafioConAsistente } from "./desafio-asistente.mjs";

const tools = join(import.meta.dirname, "..");
const leer = (ruta) => JSON.parse(readFileSync(ruta, "utf8"));

const con = (x) => `<!-- con-niveles ${x}-->`, sin = (x) => `<!-- sin-niveles -->${x}<!-- /sin-niveles -->`;
/** Un párrafo aparte: [marcado, prendido, apagado], para poner adelante de otro. */
const bloque = (x) => [`<!-- con-niveles\n${x}\n-->\n\n`, `${x}\n\n`, ""];

/** Lo que se le cambia a cada archivo: [lo que busca, marcado, prendido, apagado]. Lo último está escrito a mano: es lo que tiene que quedar. */
const CAMBIOS = {
  "casos.md": [
    ["Un caso y su variante.", `Un caso y su variante.${con(" Son esenciales.")}`, "Un caso y su variante. Son esenciales.", "Un caso y su variante."],
    ["1. Respondé el caso A", ...bloque("**Si hacés solo lo esencial, usá el caso A y su variante, A2.**").map((x) => `${x}1. Respondé el caso A`)],
    ["> Casos ficticios escritos para probar la app.", `${sin("\n> Casos sin niveles.\n")}\n\n> Casos ficticios escritos para probar la app.`, "> Casos ficticios escritos para probar la app.", "> Casos sin niveles.\n\n> Casos ficticios escritos para probar la app."],
  ],
  "casos.en.md": [
    ["A case and its variant.", `A case and its variant.${con(" They are essential.")}`, "A case and its variant. They are essential.", "A case and its variant."],
    ["1. Answer case A", ...bloque("**If you only do the essential classes, use case A and its variant, A2.**").map((x) => `${x}1. Answer case A`)],
    ["> Fictional cases written to test the app.", `${sin("\n> Cases without levels.\n")}\n\n> Fictional cases written to test the app.`, "> Fictional cases written to test the app.", "> Cases without levels.\n\n> Fictional cases written to test the app."],
  ],
  "lista.md": [
    ["## 1. ", ...bloque("## Qué lista hacés\n\nSi hacés solo lo esencial, son los dos criterios.").map((x) => `${x}## 1. `)],
    ["Dije qué dato la descartaría.\n", ...[[`${con("Para profundizar:")}${sin("También:")}`, `${con("Para profundizar: la")}${sin("La")}`], ["Para profundizar:", "Para profundizar: la"], ["También:", "La"]].map(([medio, comienzo]) => `Dije qué dato la descartaría.\n\n## Qué repasar\n\n| Criterio | Clases |\n|---|---|\n| 2. Verificar | clase 1. ${medio} 3. |\n\n${comienzo} clase 4 mezcla los dos.\n`)],
  ],
  "lista.en.md": [
    ["## 1. ", ...bloque("## Which checklist you do\n\nIf you only do the essential classes, it is both criteria.").map((x) => `${x}## 1. `)],
    ["I said what evidence would rule it out.\n", ...[[`${con("For going deeper:")}${sin("Also:")}`, `${con("For going deeper: class")}${sin("Class")}`], ["For going deeper:", "For going deeper: class"], ["Also:", "Class"]].map(([medio, comienzo]) => `I said what evidence would rule it out.\n\n## What to review\n\n| Criterion | Classes |\n|---|---|\n| 2. Checking | class 1. ${medio} 3. |\n\n${comienzo} 4 mixes both.\n`)],
  ],
  "examinador.md": [
    ["## Cómo tomás el oral", ...bloque("## Qué versión hago\n\nVersión que hago: ______ (escribí acá «esencial» o «completa»)\n\n- En la esencial, no me preguntes lo optativo.").map((x) => `${x}## Cómo tomás el oral`)],
    ["esperá la respuesta.", `esperá la respuesta. ${con("Decí si es esencial.")}${sin("Decí de qué parte es.")}`, "esperá la respuesta. Decí si es esencial.", "esperá la respuesta. Decí de qué parte es."],
  ],
  "examinador.en.md": [
    ["## How you run the oral exam", ...bloque("## Which version I do\n\nVersion I do: ______ (write “essential” or “full” here)\n\n- In the essential one, don’t ask me about the optional parts.").map((x) => `${x}## How you run the oral exam`)],
    ["wait for my answer.", `wait for my answer. ${con("Say if it is essential.")}${sin("Say which part it is from.")}`, "wait for my answer. Say if it is essential.", "wait for my answer. Say which part it is from."],
  ],
  "validar-proyecto.md": [
    ["Decime, objetivo por objetivo", ...bloque("Versión que hice: ______ (esencial o completa)").map((x) => `${x}Decime, objetivo por objetivo`)],
    ["Marcá una casilla solo si", `${con("Si hiciste solo lo esencial, alcanza con la primera. ")}Marcá una casilla solo si`, "Si hiciste solo lo esencial, alcanza con la primera. Marcá una casilla solo si", "Marcá una casilla solo si"],
  ],
  "validar-proyecto.en.md": [
    ["Tell me, objective by objective", ...bloque("Version I did: ______ (essential or full)").map((x) => `${x}Tell me, objective by objective`)],
    ["Tick a box only if", `${con("If you only did the essential classes, the first one is enough. ")}Tick a box only if`, "If you only did the essential classes, the first one is enough. Tick a box only if", "Tick a box only if"],
  ],
  "promesas.md": [["No modifiques", ...bloque("Este desafío es optativo.").map((x) => `${x}No modifiques`)]],
};
const poner = (f, i) => (texto) => CAMBIOS[f].reduce((x, [busca, ...modos]) => {
  if (x.split(busca).length !== 2) throw new Error(`${f}: «${busca}» tendría que estar una vez`);
  return x.replace(busca, () => modos[i]);
}, texto);
/** Por archivo, qué le hace al texto de ejemplo cada modo. */
export const ESCRITOS = Object.fromEntries(Object.keys(CAMBIOS).map((f) => [f, { marcado: poner(f, 0), prendido: poner(f, 1), apagado: poner(f, 2) }]));

/** Los textos del desafío con asistente: [marcado, prendido, apagado], en cada idioma. */
const deDesafio = (titulo, es, en) => [0, 1, 2].map((i) => [es, en].map((x) => `# ${titulo}\n\n${x.map((y) => (Array.isArray(y) ? y[i] : y)).join("")}`));
export const DEL_DESAFIO = {
  "consigna.md": deDesafio("Contar", ["Contá los registros.\n\n", bloque("Si hacés solo lo esencial, alcanza con un archivo."), "Anotá el total.\n"], ["Count the records.\n\n", bloque("If you only do the essential classes, one file is enough."), "Write down the total.\n"]),
  "comparar.md": deDesafio("Comparar", ["Son tres", [con(", y uno en la esencial"), ", y uno en la esencial", ""], ".\n"], ["There are three", [con(", and one in the essential version"), ", and one in the essential version", ""], ".\n"]),
  "validador.md": deDesafio("Validar", ["Revisá mi trabajo.\n\n", bloque("## Versión que hice\n\nEscribí acá: ______"), "## Qué mirar\n\nEl total.\n"], ["Check my work.\n\n", bloque("## Version I did\n\nWrite here: ______"), "## What to check\n\nThe total.\n"]),
};
/** Con formato en el renglón, como cualquier otro texto de un tramo. */
export const PARRAFOS_DE_PRUEBA = {
  proyecto_con_niveles: ["Si hacés solo las clases esenciales, alcanza con *un* aviso en `aviso.txt`.", "If you only do the essential classes, *one* notice in `notice.txt` is enough."],
  evaluacion_sin_ia_con_niveles: ["Con las clases esenciales, el aviso tiene **un solo** supuesto.", "With the essential classes, the notice has a **single** assumption."],
};

/**
 * Arma la copia en dir y devuelve sus carpetas. modo: "marcado", como la escribe el contenido, o "apagado", sin nada de los niveles: lo que
 * tiene que quedar con los niveles apagados.
 */
export function instrucciones(dir, modo = "marcado") {
  const camino = join(dir, "camino"), base = join(dir, "base"), i = { marcado: 0, apagado: 2 }[modo], marcado = modo === "marcado";
  const x = desafioConAsistente(camino);
  cpSync(join(tools, "ejemplo-base"), base, { recursive: true });
  const editar = (ruta, fn) => { const datos = leer(ruta); fn(datos); writeFileSync(ruta, JSON.stringify(datos, null, 2)); return datos; };

  for (const [f, textos] of Object.entries(DEL_DESAFIO)) x.texto(f, ...textos[i]);
  x.json("desafio.json", (d) => { d.estado = "publicada"; d.objetivos[1] += " con `wc`"; if (marcado) d.objetivos_para_profundizar = [2]; });
  x.json("desafio.en.json", (d) => { d.original = huellaJson("desafio", leer(x.en("desafio.json"))); d.objetivos[1] += " with `wc`"; });
  editar(join(camino, "tramos/contar/tramo.json"), (m) => { if (marcado) { m.niveles = "marcados"; for (const c of m.clases) c.nivel = c.numero === 3 ? "profundizar" : "esencial"; } });
  editar(join(camino, "tramos/medir/tramo.json"), (m) => { if (marcado) m.niveles = "sin-cambios"; });

  const comun = join(base, "materias/leer"), evaluacion = join(comun, "evaluacion");
  for (const f of ["casos", "lista", "examinador", "validar-proyecto"]) {
    const es = join(evaluacion, `${f}.md`), en = join(evaluacion, `${f}.en.md`);
    writeFileSync(es, ESCRITOS[`${f}.md`][modo](readFileSync(es, "utf8")));
    writeFileSync(en, `---\noriginal: ${huellaMd(readFileSync(es, "utf8"))}\n---\n${ESCRITOS[`${f}.en.md`][modo](frontmatter(readFileSync(en, "utf8")).cuerpo)}`);
  }
  const promesas = join(comun, "desafios/01-contar-promesas");
  writeFileSync(join(promesas, "consigna.md"), ESCRITOS["promesas.md"][modo](readFileSync(join(promesas, "consigna.md"), "utf8")));
  editar(join(promesas, "desafio.json"), (d) => { if (marcado) d.objetivos_para_profundizar = [1, 2]; });
  const tramo = editar(join(comun, "materia.json"), (m) => { if (marcado) { m.niveles = "marcados"; m.clases[0].nivel = "esencial"; for (const [campo, [es]] of Object.entries(PARRAFOS_DE_PRUEBA)) m[campo] = es; } });
  const enIngles = { ...extraer("materia", tramo), proyecto: "A real notice, read carefully.", evaluacion_sin_ia: "Without help, read a new notice.", ...(marcado ? Object.fromEntries(Object.entries(PARRAFOS_DE_PRUEBA).map(([campo, [, en]]) => [campo, en])) : {}) };
  writeFileSync(join(comun, "materia.en.json"), JSON.stringify({ original: huellaJson("materia", tramo), ...enIngles }, null, 2));
  return { camino, base, desafio: join(camino, DESAFIO) };
}
