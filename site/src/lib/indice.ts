// El plan de cada carrera tal como lo dice su índice (tools/indice.mjs, docs/indice.md): títulos en el idioma pedido,
// materias en el orden del plan y, de cada una, si tiene material y sus clases. Las materias comunes («desde») se completan
// con el índice de su base. Con esto se arman la barra lateral, los mapas, el inicio de cada carrera y el catálogo sin
// abrir los archivos de cada clase. El ejemplo de la portada consulta solo el archivo de la clase elegida.
// Por ahora cada índice se genera al armar el sitio, una vez por repo; cuando los repos de contenido lo publiquen, se
// podrá leer el suyo en vez de generarlo.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { rutaTraduccion } from "../../../tools/idiomas.mjs";
import { generarIndice } from "../../../tools/indice.mjs";
import { carpetaTramos, planDeCamino } from "../../../tools/formato.mjs";
import { conReposVigentes } from "../../../tools/carrera.mjs";
import { clasesSegun, requiereCon } from "../../../tools/niveles.mjs";
import { prendidos } from "./niveles.ts";
import { enOrden, original, prefijo, url, type Carrera, type ConNiveles, type MateriaEnCarrera } from "./contenido.ts";

export { enOrden };

type Textos = Record<string, string>;
interface ClaseIndice {
  numero: number;
  nivel?: string;
  carpeta?: string;
  titulos: Textos;
  version?: string;
  pasos?: number;
  huella?: string;
}
interface MateriaIndiceArchivo {
  id: string;
  numero?: number;
  paso?: number;
  requiere: string[];
  requiere_con_niveles?: string[];
  con_niveles?: ConNiveles;
  junto_con?: string;
  titulos: Textos;
  bloques?: Textos;
  desde?: string;
  material?: true;
  version?: string;
  evaluacion?: true;
  clases?: ClaseIndice[];
  desafios?: { numero: number; carpeta?: string; titulos: Textos }[];
}
/** El índice de un repo, como lo escribe tools/indice.mjs. */
export interface Indice {
  formato: number;
  tipo: "carrera" | "base";
  id: string;
  repo: string | null;
  commit: string | null;
  idiomas: string[];
  titulos: Textos;
  descripciones?: Textos;
  vertical?: { id: string; nombres: Textos };
  materias: MateriaIndiceArchivo[];
}

export interface ClaseDelPlan {
  numero: number;
  nivel?: string;
  carpeta?: string;
  titulo: string;
  version?: string;
  pasos?: number;
}
/** Una materia del plan de una carrera, con lo que dice el índice (el suyo o, si es común, el de su base). */
export interface MateriaDelPlanIndice extends MateriaEnCarrera {
  /** Tiene carpeta con su materia.json (en la carrera o en su base). */
  conMaterial: boolean;
  /** Con qué id se guarda su avance: la carrera, o la base si es común. Solo si tiene material. */
  ambito?: string;
  evaluacion: boolean;
  clases: ClaseDelPlan[];
  desafios: { numero: number; carpeta?: string; titulo: string }[];
}
/** El plan de una carrera en un idioma. Sirve donde se pide una Carrera: tiene su carpeta y su plan. */
export interface PlanDeCarrera extends Carrera {
  commit: string | null;
  materias: MateriaDelPlanIndice[];
}

const carpetas = (): string[] => JSON.parse(process.env.GUFA_CARRERAS ?? "[]");
const carpetasBases = (): string[] => JSON.parse(process.env.GUFA_BASES ?? "[]");
const reposConfigurados = (): { dir: string; repo: string }[] => JSON.parse(process.env.GUFA_REPOS ?? "[]");

// Un índice por carpeta, generado una sola vez por proceso.
const indices = new Map<string, Indice>();
export function indiceDe(dir: string): Indice {
  let i = indices.get(dir);
  if (!i) {
    // El índice dice los repos como los escribe el contenido; la app usa siempre el nombre de ahora (caminos.json, "antes").
    i = conReposVigentes(generarIndice(dir, { repo: reposConfigurados().find((r) => r.dir === dir)?.repo })) as Indice;
    indices.set(dir, i);
  }
  return i;
}

/** Un texto del índice en un idioma: el de ese idioma o, si el repo no lo tiene, el del original. */
const en = (textos: Textos | undefined, idioma: string): string | undefined => textos?.[idioma] ?? textos?.[original()] ?? (textos ? Object.values(textos)[0] : undefined);

const clasesEn = (clases: ClaseIndice[] = [], idioma: string): ClaseDelPlan[] =>
  clases.map((c) => ({ numero: c.numero, ...(c.nivel ? { nivel: c.nivel } : {}), ...(c.carpeta ? { carpeta: c.carpeta, version: c.version, pasos: c.pasos } : {}), titulo: en(c.titulos, idioma)! }));

const planes = new Map<string, PlanDeCarrera[]>();

/** Las carreras configuradas con su plan, en el orden de carreras.json, en un idioma. */
export function planesDeCarreras(idioma = original()): PlanDeCarrera[] {
  const hechos = planes.get(idioma);
  if (hechos) return hechos;
  const bases = new Map(carpetasBases().map((dir) => indiceDe(dir)).map((b) => [b.repo, b]));
  const lista = carpetas().map((dir): PlanDeCarrera => {
    const c = indiceDe(dir);
    // El índice de una base lo comparten todos sus caminos: los niveles se miran acá, para este.
    const conNiveles = prendidos(dir);
    return {
      id: c.id,
      titulo: en(c.titulos, idioma)!,
      ...(c.descripciones ? { descripcion: en(c.descripciones, idioma) } : {}),
      ...(c.repo ? { repo: c.repo } : {}),
      ...(c.vertical ? { vertical: { id: c.vertical.id, nombre: en(c.vertical.nombres, idioma)! } } : {}),
      idiomas: c.idiomas,
      archivo: planDeCamino(dir) ?? "camino.json",
      dir,
      conNiveles,
      commit: c.commit,
      materias: c.materias.map((m): MateriaDelPlanIndice => {
        const base = m.desde ? bases.get(m.desde) : undefined;
        const fuente = base ? base.materias.find((x) => x.id === m.id) : m;
        const conMaterial = !!fuente?.material;
        return {
          id: m.id,
          ...(m.numero !== undefined ? { numero: m.numero } : {}),
          titulo: en(m.titulos, idioma)!,
          ...(m.bloques ? { bloque: en(m.bloques, idioma) } : {}),
          paso: m.paso!,
          requiere: requiereCon(m, conNiveles),
          ...(conNiveles && m.con_niveles ? { con_niveles: m.con_niveles } : {}),
          ...(m.junto_con ? { junto_con: m.junto_con } : {}),
          ...(m.desde ? { desde: m.desde } : {}),
          conMaterial,
          ...(conMaterial ? { ambito: base ? base.id : c.id } : {}),
          evaluacion: !!fuente?.evaluacion,
          clases: conMaterial ? clasesEn(clasesSegun(fuente!.clases ?? [], conNiveles), idioma) : [],
          desafios: conMaterial ? (fuente!.desafios ?? []).map((d) => ({ numero: d.numero, ...(d.carpeta ? { carpeta: d.carpeta } : {}), titulo: en(d.titulos, idioma)! })) : [],
        };
      }),
    };
  });
  planes.set(idioma, lista);
  return lista;
}

/** La misma clase en todos los idiomas. El índice completa los títulos ausentes con el
 * original, así que para este ejemplo opcional leemos el título del archivo localizado. */
export function ejemploCompartido(planes: PlanDeCarrera[], idioma: string) {
  const comunes = planes.flatMap((plan) => plan.materias)
    .filter((m) => m.desde)
    .map((m) => ({ tramo: m, clases: m.clases.filter((c) => c.carpeta) }))
    .sort((a, b) => b.clases.length - a.clases.length);
  const comun = comunes[0];
  const carpeta = comun?.clases[0]?.carpeta;
  if (!carpeta) return null;
  const repo = comun.tramo.desde;
  const dir = carpetasBases().find((d) => indiceDe(d).repo === repo);
  if (!dir || !repo) return null;
  const ruta = [carpetaTramos(dir), comun.tramo.id, "clases", carpeta];
  const archivo = idioma === original() ? "clase.json" : rutaTraduccion("clase.json", idioma);
  const fuente = join(dir, ...ruta, archivo);
  if (!existsSync(fuente)) return null;
  const titulo = JSON.parse(readFileSync(fuente, "utf8")).titulo?.trim();
  return titulo ? { titulo, href: `https://github.com/${repo}/tree/HEAD/${ruta.map(encodeURIComponent).join("/")}` } : null;
}

export function planDeCarrera(id: string, idioma = original()): PlanDeCarrera | undefined {
  return planesDeCarreras(idioma).find((c) => c.id === id);
}

/** Si la materia tiene alguna clase publicada (con carpeta). */
export const conClases = (m: { clases: { carpeta?: string }[] }) => m.clases.some((c) => c.carpeta);

const dos = (n: number) => String(n).padStart(2, "0");

/** Las clases publicadas de la carrera, en el orden del plan: la primera es por donde arrancar. */
export function clasesDelPlan(c: PlanDeCarrera, idioma = original()): { id: string; materia: string; ambito: string; titulo: string; href: string; nivel?: string }[] {
  return enOrden(c.materias)
    .filter((m) => m.conMaterial)
    .flatMap((m) =>
      m.clases
        .filter((x) => x.carpeta)
        .map((x) => ({ id: `${m.id}/${dos(x.numero)}`, materia: m.id, ambito: m.ambito!, titulo: x.titulo, href: prefijo(idioma) + url(c, "tramos", m.id, dos(x.numero)), ...(x.nivel ? { nivel: x.nivel } : {}) })),
    );
}
