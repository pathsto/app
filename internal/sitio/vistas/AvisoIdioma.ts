import { vista } from "../modelo";

// Arriba de una clase, un desafío o una materia: si no está traducida (o solo en parte) al idioma de la página, o si el
// original cambió después de traducirla. En el idioma original no muestra nada.
import { nombreDeIdioma, original, type EstadoTraduccion } from "../../../site/src/lib/contenido";
import { traductor } from "../traductor";

interface Props {
  estado: EstadoTraduccion;
  idioma: string;
}
export default function producir(contexto, propiedades, slots = {}) {
  const { estado, idioma } = propiedades;
  const t = traductor(idioma);
  const nombres = { idioma: nombreDeIdioma(idioma, idioma), original: nombreDeIdioma(original(), idioma) };
  const texto =
    estado.cobertura === "ninguna"
      ? t("idioma.ninguna", nombres)
      : estado.cobertura === "parcial"
        ? t("idioma.parcial", nombres)
        : estado.desactualizada
          ? t("idioma.desactualizada", nombres)
          : null;
  return vista("AvisoIdioma", { texto: texto && vista("AvisoIdioma-1", { texto: texto }) });
}
