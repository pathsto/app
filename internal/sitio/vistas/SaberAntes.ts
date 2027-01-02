import { vista, elemento } from "../modelo";

// «Qué conviene saber antes» de un tramo o de una clase (docs/formato.md). Si está escrito (saber_antes), se muestra tal
// cual: una lista de capacidades. Si no, se arma con las correlativas: un enlace a cada una y, si la correlativa escribe
// su «qué vas a entender», eso; si no, «Lo que se ve en …». Sin nada para decir, no se muestra.
// En una clase va arriba, antes de la previa, en una línea (estilo "linea"): es lo único de las tres preguntas que sirve
// antes de hacerla. En la página del tramo va abierto, con las otras dos.
import { traductor } from "../traductor";
import { cosasParaSaber, unaLinea } from "../../../site/src/lib/saber-antes";
import type { Correlativa } from "../../../site/src/lib/contenido";

interface Props {
  idioma: string;
  /** Lo escrito a mano (saber_antes). */
  escrito?: string[];
  /** Si no hay nada escrito: las correlativas, con su dirección y su «qué vas a entender» si los tienen. */
  correlativas?: Correlativa[];
  estilo?: "linea" | "tramo" | "objetivos";
}
export default function producir(contexto, propiedades, slots = {}) {
  const { idioma, escrito = [], correlativas = [], estilo = "linea" } = propiedades;
  const t = traductor(idioma);
  const cosas = cosasParaSaber(t, idioma, escrito, correlativas, estilo === "tramo" ? "plegable" : estilo);
  const Bloque = elemento(estilo === "tramo" ? "section" : "details");
  const Titulo = elemento(estilo === "tramo" ? "h2" : "summary");
  const clase = estilo === "tramo" ? "gufa-pregunta" : "gufa-objetivos gufa-pregunta";
  return vista("SaberAntes", {
    cosasLength:
      cosas.length > 0 &&
      estilo === "linea" &&
      vista("SaberAntes-1", { preguntasTitulo: t("preguntas.titulo"), unaLinea: unaLinea(cosas) }),
    cosasLength1:
      cosas.length > 0 &&
      estilo !== "linea" &&
      vista("SaberAntes-2", {
        Bloque: Bloque(
          contexto,
          { class: clase, "data-pregunta": "saber-antes" },
          {
            default: vista("SaberAntes-3", {
              Titulo: Titulo(
                contexto,
                {},
                { default: vista("SaberAntes-4", { preguntasSaberAntes: t("preguntas.saberAntes") }) },
              ),
              cosasMap: cosas.map((x) =>
                vista("SaberAntes-5", { xCharAt: x.charAt(0).toLocaleUpperCase(idioma) + x.slice(1) }),
              ),
            }),
          },
        ),
      }),
  });
}
