import { vista, elemento } from "../modelo";

// Las tres preguntas de un tramo o de una clase (docs/formato.md): qué conviene saber antes, qué vas a entender y qué podés
// construir para mostrar que lo entendiste, con cómo comprobar que anda. Cada una va abierta en el tramo y plegada en la clase y solo si hay algo para decir.
// «Qué conviene saber antes» lo arma SaberAntes (escrito, o desde las correlativas); en una clase no va acá sino arriba,
// antes de la previa (conAntes={false}). Si «Qué vas a entender» no está escrito (el formato de antes), se muestra lo que
// haya, con un rótulo que se lea bien: los objetivos (de la clase, o de las clases del tramo), que van en infinitivo, con
// «Al terminar vas a poder».
import type { Correlativa, TresPreguntas } from "../../../site/src/lib/contenido";
import { enLinea } from "../../../site/src/lib/en-linea";
import { traductor } from "../traductor";
import SaberAntes from "./SaberAntes";

interface Props {
  preguntas: TresPreguntas;
  /** El idioma de la página. */
  idioma: string;
  /** Si no dice qué vas a entender: los objetivos de la clase o de las clases del tramo, en infinitivo. */
  objetivos?: (string | { texto: string; class?: string })[];
  /** Si no dice qué conviene saber antes: sus correlativas. */
  correlativas?: Correlativa[];
  /** Si muestra «Qué conviene saber antes» (en una clase va arriba, aparte). */
  conAntes?: boolean;
  /** Cómo se ven: como las secciones de la página del tramo o como la lista de «Sobre esta clase». */
  estilo?: "tramo" | "objetivos";
}
export default function producir(contexto, propiedades, slots = {}) {
  const { preguntas: p, idioma, objetivos = [], correlativas = [], conAntes = true, estilo = "objetivos" } = propiedades;
  const Bloque = elemento(estilo === "tramo" ? "section" : "details");
  const Titulo = elemento(estilo === "tramo" ? "h2" : "summary");
  const clase = estilo === "tramo" ? "gufa-pregunta" : "gufa-objetivos gufa-pregunta";
  const t = traductor(idioma);
  const [rotuloEntender, entender] = p.entender?.length
    ? [t("preguntas.entender"), p.entender]
    : [t("preguntas.alTerminar"), objetivos];
  const renglones = entender.map((x) => (typeof x === "string" ? { texto: x, class: undefined } : x));
  const construir = p.construir;
  return vista("TresPreguntas", {
    conAntes:
      conAntes &&
      vista("TresPreguntas-1", {
        SaberAntes: SaberAntes(
          contexto,
          { idioma: idioma, escrito: p.saber_antes, correlativas: correlativas, estilo: estilo },
          {},
        ),
      }),
    entenderLength:
      entender.length > 0 &&
      vista("TresPreguntas-2", {
        Bloque: Bloque(
          contexto,
          {
            class: renglones.every((x) => x.class === "con-profundizar") ? clase + " con-profundizar" : clase,
            "data-pregunta": "entender",
          },
          {
            default: vista("TresPreguntas-3", {
              Titulo: Titulo(contexto, {}, { default: vista("TresPreguntas-4", { rotuloEntender: rotuloEntender }) }),
              renglonesMap: renglones.map((x) => vista("TresPreguntas-5", { class: x.class, enLinea: enLinea(x.texto) })),
            }),
          },
        ),
      }),
    construir:
      construir &&
      vista("TresPreguntas-6", {
        Bloque: Bloque(
          contexto,
          { class: clase, "data-pregunta": "construir" },
          {
            default: vista("TresPreguntas-7", {
              Titulo: Titulo(
                contexto,
                {},
                { default: vista("TresPreguntas-8", { preguntasConstruir: t("preguntas.construir") }) },
              ),
              enLinea: enLinea(construir.que),
              preguntasComprobar: t("preguntas.comprobar"),
              enLinea3: enLinea(construir.comprobar),
            }),
          },
        ),
      }),
  });
}
