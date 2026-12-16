// La barra lateral de cada página, armada para esa página con el índice de su carrera (src/lib/indice.ts). Es liviana: no
// repite en cada página el árbol de todas las carreras, que crece con cada materia y cada clase.
//   · En una materia, una clase, un desafío o la evaluación: la carrera (su presentación y el mapa) y la materia actual,
//     abierta, con su programa, sus clases publicadas, sus desafíos y su evaluación.
//   · En la presentación y el mapa de una carrera: sus materias con material, agrupadas por paso (del primero al último y,
//     dentro de cada paso, primero las que tienen clases). Las clases de cada una están en la página de la carrera.
//   · En el resto (Entrar, Mi avance, Mi cuenta, Cómo funciona): ninguna barra (barra vacía); se llega desde el encabezado.
// También da el recorrido completo de la carrera (todas sus páginas en el orden de antes) para los enlaces de página
// anterior y siguiente, que así no cambian aunque la barra muestre menos.
// La usa la plantilla de las páginas (src/layouts/Pagina.astro): el encabezado, la navegación de la carrera y los enlaces
// a la página anterior y la siguiente.
import { prefijo, url } from "./contenido.ts";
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
  const ir = (...partes: string[]) => prefijo(idioma) + url(c, "materias", m.id, ...partes);
  return [
    enlace(t("barra.programa"), ir()),
    ...m.clases.filter((x) => x.carpeta).map((x) => enlace(`${x.numero}. ${x.titulo.split(":")[0]}`, ir(dos(x.numero)))),
    ...m.desafios.filter((d) => d.carpeta).map((d) => enlace(t("barra.desafio", { numero: d.numero }), ir("desafios", dos(d.numero)))),
    ...(m.evaluacion && conClases(m) ? [enlace(t("barra.evaluacion"), ir("evaluarte"))] : []),
  ];
}

/** Una materia sin clases lo dice en su rótulo. */
const rotulo = (m: MateriaDelPlanIndice, t: T) => (conClases(m) ? m.titulo : t("barra.sinClases", { t: m.titulo }));

/** Los pasos de la carrera con sus materias con material; en cada paso, primero las que tienen clases. */
function porPaso(c: PlanDeCarrera): { paso: number; primero: boolean; materias: MateriaDelPlanIndice[] }[] {
  const orden = enOrden(c.materias).filter((m) => m.conMaterial);
  const primero = Math.min(...c.materias.map((m) => m.paso));
  return [...new Set(orden.map((m) => m.paso))].map((paso) => ({
    paso,
    primero: paso === primero,
    materias: orden.filter((m) => m.paso === paso).sort((a, b) => Number(conClases(b)) - Number(conClases(a))),
  }));
}

const rotuloPaso = (p: { paso: number; primero: boolean }, t: T) => t(p.primero ? "barra.primer_paso" : "barra.paso", { paso: p.paso });

/** Lo que va arriba y abajo de la barra en todas las páginas. */
const delSitio = (idioma: string, t: T) => ({
  arriba: [enlace(t("barra.inicio"), `${prefijo(idioma)}/`)],
  abajo: [enlace(t("barra.cuenta"), `${prefijo(idioma)}/cuenta/`), enlace(t("barra.acerca"), `${prefijo(idioma)}/acerca/`)],
});

/** De qué carrera y qué materia es una dirección: /<carrera>/…, /<carrera>/materias/<materia>/… (con /en delante en inglés). */
export function ubicacion(ruta: string, idioma: string, planes: PlanDeCarrera[]): { carrera?: PlanDeCarrera; materia?: MateriaDelPlanIndice } {
  const sinPrefijo = prefijo(idioma) && ruta.startsWith(prefijo(idioma)) ? ruta.slice(prefijo(idioma).length) : ruta;
  const [id, seccion, materia] = sinPrefijo.split("/").filter(Boolean);
  const carrera = planes.find((c) => c.id === id);
  if (!carrera) return {};
  const m = seccion === "materias" ? carrera.materias.find((x) => x.id === materia && x.conMaterial) : undefined;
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
  const pasos = porPaso(c);
  const contenido: Entrada[] = materia
    ? [...deLaCarrera(), grupo(rotulo(materia, t), enlacesMateria(c, materia, idioma, t))]
    : [...deLaCarrera(), ...pasos.map((p) => grupo(rotuloPaso(p, t), p.materias.map((m) => enlace(rotulo(m, t), ir("materias", m.id)))))];
  const barra = [...arriba, grupo(c.titulo, contenido), ...abajo];
  // El recorrido: todas las páginas de la carrera, en el orden en que estaban en la barra completa.
  const recorrido = [...arriba, ...deLaCarrera(), ...pasos.flatMap((p) => p.materias.flatMap((m) => enlacesMateria(c, m, idioma, t))), ...delSitio(idioma, t).abajo];
  marcar(barra, actual);
  marcar(recorrido, actual);
  return { barra, recorrido };
}

/** Página anterior y siguiente según el recorrido. Sin la página en el recorrido, ninguna. */
export function anteriorYSiguiente(recorrido: Enlace[]): { prev?: Enlace; next?: Enlace } {
  const i = recorrido.findIndex((e) => e.isCurrent);
  if (i < 0) return {};
  return { prev: recorrido[i - 1], next: recorrido[i + 1] };
}
