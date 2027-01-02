// Oráculo de paridad para internal/textos: ejecuta traductor.ts y recorrido.ts reales.
import { readFileSync } from "node:fs";
import { crearTraductor, enLista } from "../../site/src/lib/traductor.ts";
import {
  duracion,
  aprox,
  redondear,
  quedan,
  quedanDeLectura,
  alrededor,
  alrededorDeClase,
  minutosTitulo,
  tituloMd,
  minutosMd,
} from "../../site/src/lib/recorrido.ts";

const entrada = JSON.parse(readFileSync(0, "utf8"));
const es = JSON.parse(readFileSync("site/src/textos/es.json", "utf8"));
const en = JSON.parse(readFileSync("site/src/textos/en.json", "utf8"));
const traductores = {
  es: crearTraductor("es", es, es),
  en: crearTraductor("en", en, es),
  pt: crearTraductor("pt", {}, es),
};

const t0 = performance.now();

const traducciones = entrada.traducciones.map(({ idioma, clave, vars }) => {
  const t = traductores[idioma];
  try {
    return { valor: t(clave, vars) };
  } catch (e) {
    return { error: e.message };
  }
});

const listas = entrada.listas.map(({ idioma, clave }) => {
  const t = traductores[idioma];
  try {
    return { valor: t.lista(clave) };
  } catch (e) {
    return { error: e.message };
  }
});

const enListas = entrada.enListas.map(({ idioma, items }) => enLista(idioma, items));

const duraciones = {
  duracion: entrada.duracion.map((m) => duracion(m)),
  aprox: entrada.duracion.map((m) => aprox(m)),
  redondear: entrada.duracion.map((m) => redondear(m)),
  quedan: entrada.quedan.map(({ idioma, min, total }) => quedan(min, total, traductores[idioma])),
  quedanDeLectura: entrada.quedanLectura.map(({ idioma, min }) => quedanDeLectura(min, traductores[idioma])),
  alrededor: entrada.alrededor.map(({ idioma, min }) => alrededor(min, traductores[idioma])),
  alrededorDeClase: entrada.alrededor.map(({ idioma, min }) => alrededorDeClase(min, traductores[idioma])),
  minutosTitulo: entrada.titulosPaso.map((s) => minutosTitulo(s)),
  tituloMd: entrada.mds.map((s) => tituloMd(s)),
  minutosMd: entrada.mds.map((s) => minutosMd(s)),
};

const ms = performance.now() - t0;
console.log(JSON.stringify({ traducciones, listas, enListas, duraciones, ms }));
