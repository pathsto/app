// La barra lateral: una sección por carrera y, adentro, las materias con material agrupadas por paso,
// del primero arriba al último abajo, y dentro de cada paso por número. Así se ve por dónde arrancar.
import { enOrden, numero, url, type Carrera, type Materia } from "./contenido.ts";
import { t } from "./textos.ts";

type Link = { label: string; link: string };
type Grupo = { label: string; collapsed?: boolean; items: Item[] };
type Item = Link | Grupo;

const dos = (n: number) => String(n).padStart(2, "0");

function grupoMateria(c: Carrera, m: Materia): Grupo {
  return {
    label: m.titulo,
    collapsed: true,
    items: [
      { label: t("barra.programa"), link: url(c, "materias", m.id) },
      ...m.clases.filter((x) => x.carpeta).map((x) => ({ label: `${x.numero}. ${x.titulo.split(":")[0]}`, link: url(c, "materias", m.id, numero(x)) })),
      ...(m.desafios ?? []).filter((d) => d.carpeta).map((d) => ({ label: t("barra.desafio", { numero: d.numero }), link: url(c, "materias", m.id, "desafios", dos(d.numero)) })),
    ],
  };
}

/** Los ítems de una carrera: su presentación, el mapa y un grupo por paso con las materias que ya tienen material. */
export function itemsCarrera(c: Carrera, conMaterial: Materia[]): Item[] {
  const porId = new Map(conMaterial.map((m) => [m.id, m]));
  const orden = enOrden(c.materias).filter((m) => porId.has(m.id));
  const pasos = [...new Set(orden.map((m) => m.paso))];
  const primero = Math.min(...c.materias.map((m) => m.paso));
  return [
    { label: t("barra.carrera"), link: url(c) },
    { label: t("barra.correlatividades"), link: url(c, "correlatividades") },
    ...pasos.map((p) => ({
      label: t(p === primero ? "barra.primer_paso" : "barra.paso", { paso: p }),
      items: orden.filter((m) => m.paso === p).map((m) => grupoMateria(c, porId.get(m.id)!)),
    })),
  ];
}

export function barraLateral(carreras: { carrera: Carrera; materias: Materia[] }[]): Item[] {
  return [
    { label: t("barra.inicio"), link: "/" },
    ...carreras.map(({ carrera, materias }) => ({ label: carrera.titulo, items: itemsCarrera(carrera, materias) })),
    { label: t("barra.cuenta"), link: "/cuenta/" },
    { label: t("barra.acerca"), link: "/acerca/" },
  ];
}
