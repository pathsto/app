// La barra lateral: una sección por carrera y, adentro, las materias con material agrupadas por paso,
// del primero arriba al último abajo, y dentro de cada paso por número. Así se ve por dónde arrancar.
// Se arma una vez por idioma con la misma forma (los ids y el orden salen del original) y se juntan:
// el rótulo del original va en label y los demás en translations, como pide Starlight, que agrega el prefijo /en a cada link.
import { enOrden, numero, url, type Carrera, type Materia } from "./contenido.ts";
import type { T } from "./traductor.ts";

type Link = { label: string; link: string; translations?: Record<string, string> };
type Grupo = { label: string; collapsed?: boolean; items: Item[]; translations?: Record<string, string> };
type Item = Link | Grupo;
export type Leidas = { carrera: Carrera; materias: Materia[] }[];

const dos = (n: number) => String(n).padStart(2, "0");

const conClases = (m: Materia) => m.clases.some((x) => x.carpeta);

function grupoMateria(c: Carrera, m: Materia, t: T): Grupo {
  return {
    // Una materia sin clases lo dice en su rótulo; su evaluación no aparece en la barra hasta que tenga clases.
    label: conClases(m) ? m.titulo : t("barra.sinClases", { t: m.titulo }),
    collapsed: true,
    items: [
      { label: t("barra.programa"), link: url(c, "materias", m.id) },
      ...m.clases.filter((x) => x.carpeta).map((x) => ({ label: `${x.numero}. ${x.titulo.split(":")[0]}`, link: url(c, "materias", m.id, numero(x)) })),
      ...(m.desafios ?? []).filter((d) => d.carpeta).map((d) => ({ label: t("barra.desafio", { numero: d.numero }), link: url(c, "materias", m.id, "desafios", dos(d.numero)) })),
      ...(m.evaluacion && conClases(m) ? [{ label: t("barra.evaluacion"), link: url(c, "materias", m.id, "evaluarte") }] : []),
    ],
  };
}

/**
 * Los ítems de una carrera: su presentación, el mapa y un grupo por paso con las materias que ya tienen material; en cada
 * paso, primero las que tienen clases.
 */
export function itemsCarrera(c: Carrera, conMaterial: Materia[], t: T): Item[] {
  const porId = new Map(conMaterial.map((m) => [m.id, m]));
  const orden = enOrden(c.materias).filter((m) => porId.has(m.id));
  const pasos = [...new Set(orden.map((m) => m.paso))];
  const primero = Math.min(...c.materias.map((m) => m.paso));
  return [
    { label: t("barra.carrera"), link: url(c) },
    { label: t("barra.correlatividades"), link: url(c, "correlatividades") },
    ...pasos.map((p) => ({
      label: t(p === primero ? "barra.primer_paso" : "barra.paso", { paso: p }),
      items: orden
        .filter((m) => m.paso === p)
        .map((m) => porId.get(m.id)!)
        .sort((a, b) => Number(conClases(b)) - Number(conClases(a)))
        .map((m) => grupoMateria(c, m, t)),
    })),
  ];
}

/** La barra en un idioma. */
export function barraEn(carreras: Leidas, t: T): Item[] {
  return [
    { label: t("barra.inicio"), link: "/" },
    ...carreras.map(({ carrera, materias }) => ({ label: carrera.titulo, items: itemsCarrera(carrera, materias, t) })),
    { label: t("barra.cuenta"), link: "/cuenta/" },
    { label: t("barra.acerca"), link: "/acerca/" },
  ];
}

/** Junta la barra del original con las de los otros idiomas: misma forma, rótulos en translations. */
function juntar(original: Item[], otras: [string, Item[]][]): Item[] {
  return original.map((item, i) => {
    const translations = Object.fromEntries(otras.map(([idioma, items]) => [idioma, items[i].label]).filter(([, l]) => l !== item.label));
    const conRotulos = Object.keys(translations).length ? { ...item, translations } : item;
    if (!("items" in item)) return conRotulos;
    return { ...conRotulos, items: juntar(item.items, otras.map(([idioma, items]) => [idioma, (items[i] as Grupo).items])) };
  });
}

/** La barra del sitio: idiomas[0] es el original; leer(idioma) da las carreras con sus textos en ese idioma. */
export function barraLateral(idiomas: string[], leer: (idioma: string) => Leidas, tDe: (idioma: string) => T): Item[] {
  const [original, ...otros] = idiomas;
  return juntar(
    barraEn(leer(original), tDe(original)),
    otros.map((i) => [i, barraEn(leer(i), tDe(i))]),
  );
}
