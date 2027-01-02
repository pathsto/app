// La barra lateral de cada página, armada para esa página con el índice de su carrera (src/lib/indice.ts). Es liviana: no
// repite en cada página el árbol de todas las carreras, que crece con cada materia y cada clase.
//   · En una materia, una clase, un desafío o la evaluación: la carrera (su presentación y el mapa) y la materia actual,
//     abierta, con su programa, sus clases publicadas, sus desafíos y su evaluación.
//   · En la presentación y el mapa de un camino: sus tramos con material, en el orden del camino y numerados por su lugar
//     en él, sin agrupar por paso (el camino es uno solo). Las clases de cada uno están en la página del camino.
//   · En el resto (Mi avance, Cómo funciona): ninguna barra (barra vacía); se llega desde el encabezado.
// También da el recorrido completo de la carrera (todas sus páginas en el orden de antes) para los enlaces de página
// anterior y siguiente, que así no cambian aunque la barra muestre menos.
// La usa la plantilla de las páginas (internal/sitio/plantillas/Pagina.html): el encabezado, la navegación de la carrera y los enlaces
// a la página anterior y la siguiente.
import { prefijo, url } from "./contenido.ts";
import { esProfunda } from "./niveles.ts";
import { enOrden, conClases, type PlanDeCarrera, type MateriaDelPlanIndice } from "./indice.ts";
import type { T } from "./traductor.ts";

/** Un enlace y un grupo de la navegación. */
export interface Enlace {
  type: "link";
  label: string;
  href: string;
  isCurrent: boolean;
  badge: undefined;
  attrs: Record<string, string>;
  /** Es una clase para profundizar: se puede ocultar (lib/niveles.ts). */
  profunda?: true;
}
export interface Grupo {
  type: "group";
  label: string;
  entries: Entrada[];
  collapsed: boolean;
  badge: undefined;
}
export type Entrada = Enlace | Grupo;

const dos = (n: number) => String(n).padStart(2, "0");
const enlace = (label: string, href: string): Enlace => ({ type: "link", label, href, isCurrent: false, badge: undefined, attrs: {} });
const grupo = (label: string, entries: Entrada[], collapsed = false): Grupo => ({ type: "group", label, entries, collapsed, badge: undefined });

/** Las páginas de una materia: su programa, sus clases publicadas, sus desafíos escritos y su evaluación (si tiene clases). */
function enlacesMateria(c: PlanDeCarrera, m: MateriaDelPlanIndice, idioma: string, t: T): Enlace[] {
  const ir = (...partes: string[]) => prefijo(idioma) + url(c, "tramos", m.id, ...partes);
  return [
    enlace(t("barra.programa"), ir()),
    ...m.clases.filter((x) => x.carpeta).map((x) => ({ ...enlace(`${x.numero}. ${x.titulo.split(":")[0]}`, ir(dos(x.numero))), ...(esProfunda(x) ? { profunda: true as const } : {}) })),
    ...m.desafios.filter((d) => d.carpeta).map((d) => enlace(t("barra.desafio", { numero: d.numero }), ir("desafios", dos(d.numero)))),
    ...(m.evaluacion && conClases(m) ? [enlace(t("barra.evaluacion"), ir("evaluarte"))] : []),
  ];
}

/** Una materia sin clases lo dice en su rótulo. */
const rotulo = (m: MateriaDelPlanIndice, t: T) => (conClases(m) ? m.titulo : t("barra.sinClases", { t: m.titulo }));

/** Los tramos con material del camino, en su orden, cada uno con su número de lugar en el camino (1, 2, 3…). */
function enOrdenDelCamino(c: PlanDeCarrera): { n: number; materia: MateriaDelPlanIndice }[] {
  return enOrden(c.materias)
    .map((materia, i) => ({ n: i + 1, materia }))
    .filter(({ materia }) => materia.conMaterial);
}

/** Lo que va arriba y abajo de la barra en todas las páginas. */
const delSitio = (idioma: string, t: T) => ({
  arriba: [enlace(t("barra.inicio"), `${prefijo(idioma)}/`)],
  abajo: [enlace(t("barra.cuenta"), `${prefijo(idioma)}/mi-avance/#guardar`), enlace(t("barra.acerca"), `${prefijo(idioma)}/acerca/`)],
});

/** De qué carrera y qué materia es una dirección: /<carrera>/…, /<carrera>/materias/<materia>/… (con /en delante en inglés). */
export function ubicacion(ruta: string, idioma: string, planes: PlanDeCarrera[]): { carrera?: PlanDeCarrera; materia?: MateriaDelPlanIndice } {
  const sinPrefijo = prefijo(idioma) && ruta.startsWith(prefijo(idioma)) ? ruta.slice(prefijo(idioma).length) : ruta;
  const [id, seccion, materia] = sinPrefijo.split("/").filter(Boolean);
  const carrera = planes.find((c) => c.id === id);
  if (!carrera) return {};
  const m = seccion === "tramos" ? carrera.materias.find((x) => x.id === materia && x.conMaterial) : undefined;
  return { carrera, ...(m ? { materia: m } : {}) };
}

/** Marca como actual el enlace de la dirección, en la barra y en el recorrido. */
function marcar(entradas: Entrada[], ruta: string) {
  for (const e of entradas) {
    if (e.type === "link") e.isCurrent = e.href === ruta;
    else marcar(e.entries, ruta);
  }
}

/**
 * La barra de una página y el recorrido para página anterior y siguiente. ruta es la dirección de la página; idioma, el de
 * la página; planes, los de las carreras en ese idioma (planesDeCarreras).
 */
export function barraDePagina(ruta: string, idioma: string, planes: PlanDeCarrera[], t: T): { barra: Entrada[]; recorrido: Enlace[] } {
  const actual = ruta.endsWith("/") ? ruta : `${ruta}/`;
  const { arriba, abajo } = delSitio(idioma, t);
  const { carrera: c, materia } = ubicacion(actual, idioma, planes);
  if (!c) return { barra: [], recorrido: [] };
  const ir = (...partes: string[]) => prefijo(idioma) + url(c, ...partes);
  const deLaCarrera = () => [enlace(t("barra.carrera"), ir()), enlace(t("barra.correlatividades"), ir("correlatividades"))];
  const tramos = enOrdenDelCamino(c);
  const contenido: Entrada[] = materia
    ? [...deLaCarrera(), grupo(rotulo(materia, t), enlacesMateria(c, materia, idioma, t))]
    : [...deLaCarrera(), ...tramos.map(({ n, materia: m }) => enlace(`${n}. ${rotulo(m, t)}`, ir("tramos", m.id)))];
  const barra = [...arriba, grupo(c.titulo, contenido), ...abajo];
  // El recorrido: todas las páginas de la carrera, en el orden en que estaban en la barra completa.
  const recorrido = [...arriba, ...deLaCarrera(), ...tramos.flatMap(({ materia: m }) => enlacesMateria(c, m, idioma, t)), ...delSitio(idioma, t).abajo];
  marcar(barra, actual);
  marcar(recorrido, actual);
  return { barra, recorrido };
}

/**
 * Página anterior y siguiente según el recorrido. Sin la página en el recorrido, ninguna. Con sinProfundizar saltea esas
 * clases; desde una de ellas, abierta con un enlace directo, van las que se ven a cada lado.
 */
export function anteriorYSiguiente(todo: Enlace[], sinProfundizar = false): { prev?: Enlace; next?: Enlace } {
  const recorrido = sinProfundizar ? todo.filter((e) => !e.profunda || e.isCurrent) : todo;
  const i = recorrido.findIndex((e) => e.isCurrent);
  if (i < 0) return {};
  return { prev: recorrido[i - 1], next: recorrido[i + 1] };
}

/** Un renglón de la barra de contenidos: una clase, un desafío o la evaluación de la materia. */
export interface RenglonContenidos {
  titulo: string;
  href: string;
  actual: boolean;
}
/** Una clase en la barra de contenidos: con su id y cuántos pasos tiene, para marcarla hecha en el navegador. */
export interface ClaseContenidos extends RenglonContenidos {
  id: string;
  numero: number;
  pasos: number;
  /** Se puede ocultar (lib/niveles.ts). */
  profunda?: true;
}
/** La barra de contenidos de una clase o un desafío: solo su materia (docs/diseno.md). */
export interface Contenidos {
  materia: { titulo: string; href: string };
  /** Con qué id se guarda el avance (la carrera o, en una materia común, su base) y, si es otro, el de la carrera. */
  ambito: string;
  antes?: string;
  clases: ClaseContenidos[];
  desafios: RenglonContenidos[];
  evaluacion?: RenglonContenidos;
}

/**
 * La barra de contenidos de una página: en una clase o un desafío, las clases publicadas de su materia en orden, sus
 * desafíos y su evaluación, con la página actual marcada. En cualquier otra página, null: ni la materia, ni la carrera,
 * ni Mi avance la llevan. Los pasos de la clase actual los pone la página de la clase (los sabe ella).
 */
export function contenidosDePagina(ruta: string, idioma: string, planes: PlanDeCarrera[], t: T): Contenidos | null {
  const actual = ruta.endsWith("/") ? ruta : `${ruta}/`;
  const { carrera: c, materia: m } = ubicacion(actual, idioma, planes);
  if (!c || !m || !m.ambito) return null;
  const ir = (...partes: string[]) => prefijo(idioma) + url(c, "tramos", m.id, ...partes);
  const resto = actual.slice(ir().length);
  if (!/^(\d{2}|desafios\/\d{2})\/$/.test(resto)) return null;
  const renglon = (titulo: string, href: string): RenglonContenidos => ({ titulo, href, actual: href === actual });
  return {
    materia: { titulo: m.titulo, href: ir() },
    ambito: m.ambito,
    ...(m.ambito !== c.id ? { antes: c.id } : {}),
    clases: m.clases
      .filter((x) => x.carpeta)
      .map((x) => ({ ...renglon(x.titulo.split(":")[0], ir(dos(x.numero))), id: `${m.id}/${dos(x.numero)}`, numero: x.numero, pasos: x.pasos ?? 0, ...(esProfunda(x) ? { profunda: true as const } : {}) })),
    desafios: m.desafios.filter((d) => d.carpeta).map((d) => renglon(t("barra.desafio", { numero: d.numero }), ir("desafios", dos(d.numero)))),
    ...(m.evaluacion && conClases(m) ? { evaluacion: renglon(t("barra.evaluacion"), ir("evaluarte")) } : {}),
  };
}
