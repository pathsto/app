import { vista } from "../modelo";

// La línea de datos de un recurso: autoría, tipo, idioma del recurso, subtítulos, duración y, en el paso de recurso,
// la licencia en palabras y, si es el video entero, cuánto dura (el tramo parcial lo dice la página, junto al para qué). Los idiomas se nombran en el idioma de la página ("en inglés · subtítulos en español e inglés").
import { nombreDeIdioma, type Recurso } from "../../../site/src/lib/contenido";
import { traductor } from "../traductor";
import { enLista } from "../../../site/src/lib/traductor";
import { licenciaEnPalabras } from "../../../site/src/lib/licencia";
import { tramoVideo } from "../../../site/src/lib/video";

interface Props {
  ficha: Recurso;
  /** El idioma de la página. */
  idioma: string;
  /** En el paso de recurso: también licencia, y cuánto dura si se mira entero. */
  completa?: boolean;
  desde?: string;
  hasta?: string;
}
export default function producir(contexto, propiedades, slots = {}) {
  const { ficha: r, idioma, completa = false, desde, hasta } = propiedades;
  const t = traductor(idioma);
  const nombre = (codigo: string) => nombreDeIdioma(codigo, idioma);
  const tipo = t.hay(`recurso.tipo.${r.tipo}`) ? t(`recurso.tipo.${r.tipo}`) : r.tipo;
  const tramo = completa ? tramoVideo(desde, hasta, r.minutos, idioma) : null;
  const partes = [
    r.autor,
    tipo,
    t("recurso.idioma", { idioma: nombre(r.idioma) }),
    r.subtitulos?.length ? t("recurso.subtitulos", { idiomas: enLista(idioma, r.subtitulos.map(nombre)) }) : null,
    tramo?.entero ? tramo.texto : r.minutos ? `${r.minutos} min` : null,
  ].filter(Boolean);
  return vista("FichaRecurso", {
    partesJoin: partes.join(" · "),
    completa: completa && vista("FichaRecurso-1", { licenciaEnPalabras: licenciaEnPalabras(r.licencia, idioma) }),
  });
}
