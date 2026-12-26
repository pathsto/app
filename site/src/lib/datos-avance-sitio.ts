// Los datos de Mi avance en el build: los junta del contenido, los parte (datos-avance.ts) y le da a cada trozo su
// dirección, /medios/avance/<huella>.json. La huella sale del contenido: la página siempre pide los trozos con los que
// se armó. Los escribe src/pages/medios/avance/[trozo].json.ts.
import { createHash } from "node:crypto";
import { catalogoAvance, catalogoEvaluaciones, catalogoRepaso, planConAvance } from "./contenido";
import { catalogoDecisiones } from "./decision";
import { clasesDelPlan, planesDeCarreras } from "./indice";
import { esProfunda } from "./niveles";
import { traductor } from "./textos";
import { partirDatos, type DatosAvance } from "./datos-avance";

export function datosAvance(idioma: string): DatosAvance {
  const t = traductor(idioma);
  const lista = planesDeCarreras(idioma);
  // Cada clase publicada, con el link del primer camino que la tiene.
  const clases: DatosAvance["clases"] = {};
  for (const carrera of lista)
    for (const c of clasesDelPlan(carrera, idioma)) {
      const x = (clases[`${c.ambito} ${c.id}`] ??= { titulo: c.titulo, materia: carrera.materias.find((m) => m.id === c.materia)!.titulo, href: c.href });
      if (esProfunda(c)) (x.caminos ??= []).push([carrera.id, c.href]);
    }
  return {
    catalogo: catalogoAvance(idioma),
    evaluaciones: catalogoEvaluaciones(idioma),
    clases,
    decisiones: catalogoDecisiones(idioma),
    repasos: catalogoRepaso(idioma, [...new Set(["es", "en"].map((i) => traductor(i)("evaluarte.lista.esencial")))], (n, titulo) => t("vf.clase", { n, titulo })),
    planes: Object.fromEntries(lista.map((carrera) => [carrera.id, planConAvance(carrera, idioma)])),
  };
}

/** Cada trozo de un idioma: su huella, su dirección y su JSON. */
export const trozosDeAvance = (datos: DatosAvance): { huella: string; url: string; json: string }[] =>
  partirDatos(datos).map((trozo) => {
    const json = JSON.stringify(trozo);
    const huella = createHash("sha256").update(json).digest("hex").slice(0, 16);
    return { huella, url: `/medios/avance/${huella}.json`, json };
  });
