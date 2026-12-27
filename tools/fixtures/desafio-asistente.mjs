// Pasa el desafío 1 de una copia de la carrera de ejemplo (tools/ejemplo) a uno que se valida con un asistente. Texto ficticio.
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { raiz } from "../carrera.mjs";
import { parEn } from "../desafios.mjs";
import { huellaJson, huellaMd } from "../idiomas.mjs";

export const DESAFIO = "tramos/contar/desafios/01-contar-registros";
const leer = (ruta) => JSON.parse(readFileSync(ruta, "utf8"));

export const pregunta = (id, mas) => ({ id, tipo: "opcion", enunciado: "¿Cuántos registros hay?", explicacion: "Son tres registros.", opciones: ["Dos", "Tres"], correcta: 1, ...mas });

export const enIngles = { enunciado: "How many records are there?", explicacion: "There are three.", opciones: ["Two", "Three"] };

/** Copia la carrera a dir y deja el desafío bien hecho, sin archivos de trabajo ni preguntas. Devuelve con qué cambiarlo. */
export function desafioConAsistente(dir) {
  cpSync(join(raiz, "tools/ejemplo"), dir, { recursive: true });
  const en = (f) => join(dir, DESAFIO, f);
  const x = {
    en,
    escribir: (f, texto) => writeFileSync(en(f), texto),
    json: (f, fn) => { const datos = leer(en(f)); fn(datos); writeFileSync(en(f), JSON.stringify(datos)); },
    borrar: (f) => rmSync(en(f), { recursive: true }),
    texto: (f, es, ingles = "Text.") => { x.escribir(f, es); x.escribir(parEn(f, "en"), `---\noriginal: ${huellaMd(es)}\n---\n${ingles}`); },
    preguntas: (preguntas, ingles = Object.fromEntries(preguntas.map((q) => [q.id, enIngles]))) => {
      x.escribir("autoevaluacion.json", JSON.stringify({ preguntas }));
      x.escribir("autoevaluacion.en.json", JSON.stringify({ original: huellaJson("autoevaluacion", { preguntas }), preguntas: ingles }));
    },
  };
  for (const f of ["entorno", "pruebas", "solucion", "trampas", "rubrica.md"]) x.borrar(f);
  x.json("desafio.json", (j) => { for (const k of ["red", "semillas_ci", "escrita", "pruebas"]) delete j[k]; j.validacion = "agente"; });
  const datos = leer(en("desafio.json"));
  x.escribir("desafio.en.json", JSON.stringify({ original: huellaJson("desafio", datos), titulo: "Count a workshop’s records (made up)", objetivos: ["Count the lines of several files and say which has the most", "Explain how you checked the count"] }));
  for (const f of ["consigna.md", "validador.md", "comparar.md"]) x.texto(f, `Texto ficticio de ${f}.\n`);
  return x;
}
