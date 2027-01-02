import { vista } from "../modelo";

// Un renglón del programa de la materia: el número, la clase con su link si está escrita (o su título y «por escribir»),
// su práctica y, si alguno está a medias, en qué idiomas se lee (que esté en todos no hace falta repetirlo en cada clase).
import { decisionDe, quitarRotulo } from "../../../site/src/lib/decision";
import { clase, numero, urlEn, type ClaseEnMateria, type Cobertura, type Materia } from "../../../site/src/lib/contenido";
import { enLinea } from "../../../site/src/lib/en-linea";
import { esProfunda } from "../../../site/src/lib/niveles";
import { traductor } from "../traductor";
import { autonimo } from "../../../tools/idiomas.mjs";

interface Props {
  materia: Materia;
  primera: boolean;
  clase: ClaseEnMateria;
  /** El idioma de la página. */
  idioma: string;
  /** En qué idiomas se puede leer, si está escrita. */
  idiomas?: { idioma: string; cobertura: Cobertura }[];
}
export default function producir(contexto, propiedades, slots = {}) {
  const { materia, clase: c, primera, idioma, idiomas = [] } = propiedades;
  const decision = primera ? decisionDe(clase(materia, c, idioma)) : null;
  const t = traductor(idioma);
  const enIdiomas = idiomas
    .map((x) => (x.cobertura === "parcial" ? `${autonimo(x.idioma)} (${t("idioma.enParte")})` : autonimo(x.idioma)))
    .join(" · ");
  return vista("ClaseDelPlan", {
    value: c.numero,
    clases: ["fila", esProfunda(c) && "con-profundizar", c.carpeta ? "disponible" : "planificada"],
    clases2: ["num", { sol: primera }],
    numero: numero(c),
    cCarpeta: c.carpeta
      ? vista("ClaseDelPlan-1", {
          dataInicio: primera || undefined,
          href: urlEn(idioma)(materia.carrera, "tramos", materia.id, numero(c)),
          cTitulo: c.titulo,
        })
      : vista("ClaseDelPlan-2", { cTitulo: c.titulo }),
    decision:
      decision &&
      vista("ClaseDelPlan-3", {
        materiaAntesDeLeer: t("materia.antesDeLeer"),
        lang: decision.idioma,
        enLinea: enLinea(quitarRotulo(decision.enunciado)),
      }),
    cPractica: c.practica && vista("ClaseDelPlan-4", { planPractica: t("plan.practica", { p: enLinea(c.practica) }) }),
    idiomasSome:
      idiomas.some((x) => x.cobertura === "parcial") &&
      vista("ClaseDelPlan-5", { idiomaDisponible: t("idioma.disponible"), enIdiomas: enIdiomas }),
    esProfunda: esProfunda(c) && vista("ClaseDelPlan-6", { profundizarEtiqueta: t("profundizar.etiqueta") }),
    valor: !c.carpeta && vista("ClaseDelPlan-7", { etiquetaPorEscribir: t("etiqueta.porEscribir") }),
  });
}
