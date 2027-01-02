// Adaptador transitorio: los productores TS entregan datos, no escriben archivos.
// Mantener el orden de las propiedades de cada trozo hasta calcular su huella.
import { readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { carreras, bases, cursos as configurados, esBorrador, faltaBase, renombres } from "../../tools/carrera.mjs";
import { idiomasDe } from "../../tools/idiomas.mjs";
import { planDeCurso, rutaPlan } from "../../tools/formato.mjs";
import { enOrden } from "../../tools/capsulas.mjs";
import { descargasDe } from "../../tools/lecciones.mjs";

function configurar() {
  const caminos = carreras();
  const comunes = bases().filter(({ dir, repo }) => !faltaBase(dir, repo));
  const cursos = configurados();
  const leer = (ruta) => JSON.parse(readFileSync(ruta, "utf8"));
  const planes = cursos.map(({ dir }) => leer(join(dir, planDeCurso(dir))));
  const dirs = (xs) => xs.map((x) => x.dir);
  const lenguas = caminos.map(({ dir }) => idiomasDe(leer(rutaPlan(dir))));
  const original = lenguas[0]?.[0] ?? "es";
  const entorno = {
    CARRERAS: dirs(caminos), BASES: dirs(comunes), CON_NIVELES: dirs(caminos.filter((c) => c.niveles)),
    REPOS: [...caminos, ...comunes, ...cursos].filter((x) => x.repo).map(({ dir, repo }) => ({ dir, repo })),
    RENOMBRES: [...renombres()],
    IDIOMAS: [...new Set([original, ...lenguas.flat(), ...planes.flatMap((p) => idiomasDe(p))])],
    CAPSULAS: cursos.map((entrada, i) => ({
      dir: entrada.dir, atajo: entrada.atajo,
      borrador: esBorrador(entrada, planes[i]) ?? enOrden(planes[i], entrada.dir).some((c) => !c.dir || leer(join(c.dir, "capsula.json")).estado !== "publicada"),
    })),
  };
  for (const [clave, valor] of Object.entries(entorno)) process.env["GUFA_" + clave] = JSON.stringify(valor);
  return [...entorno.CARRERAS, ...entorno.BASES];
}

export async function catalogos() {
  const dirs = configurar();
  const { idiomas, parametroIdioma, planesPublicados, descargasDeDesafios, carreras, materias, numero, url } = await import("../../site/src/lib/contenido.ts");
  const { cursos, preguntasDelCurso } = await import("../../site/src/lib/capsulas.ts");
  const { datosAvance } = await import("../../site/src/lib/datos-avance-sitio.ts");
  const { partirDatos } = await import("../../site/src/lib/datos-avance.ts");
  const { registros } = await import("../../site/src/lib/explorar.ts");
  const lenguas = idiomas().map((idioma) => ({
    idioma, prefijo: parametroIdioma(idioma), trozos: partirDatos(datosAvance(idioma)),
    preguntas: cursos(idioma).map((c) => ({ coleccion: c.coleccion, curso: c.id, banco: preguntasDelCurso(c, idioma) })),
    registros: registros(idioma),
  }));
  const atajos = cursos().filter((c) => c.etapas).flatMap((c) =>
    descargasDe(c).map(({ ruta }) => ({ curso: c.id, dir: c.dir, ruta })));
  const desafios = [...descargasDeDesafios()].map(([href, archivo]) => {
    const dir = dirs.find((base) => archivo.startsWith(base + sep));
    if (!dir) throw new Error("Descarga fuera de los repos: " + archivo);
    return { href, dir, ruta: relative(dir, archivo).split(sep).join("/") };
  });
  const caminos = carreras().map((c) => ({
    id: c.id, correlativas: url(c, "correlatividades"),
    tramos: materias(c).map((m) => ({
      id: m.id, clases: m.clases.filter((x) => x.carpeta).map(numero),
      desafios: (m.desafios ?? []).filter((x) => x.carpeta).map((d) => String(d.numero).padStart(2, "0")),
      evaluarte: !!m.evaluacion, evaluacion: !!m.evaluacion?.verdadero_falso,
    })),
  }));
  return { dirs, lenguas, atajos, desafios, caminos, planes: planesPublicados() };
}
