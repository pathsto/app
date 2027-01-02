import { vista } from "../modelo";

// Video de un recurso: YouTube o Vimeo detrás de una portada que carga el reproductor recién al tocarla
// (no pide nada al proveedor hasta entonces), o un archivo con el reproductor del navegador.
// Al imprimir se oculta: el paso de recurso ya muestra el link con su dirección.
import { embedYoutube, type Recurso } from "../../../site/src/lib/contenido";
import { embedVimeo, archivoVideo } from "../../../site/src/lib/video";
import { traductor } from "../traductor";

interface Props {
  ficha: Recurso;
  desde?: string;
  hasta?: string;
  minutos?: number;
  /** El idioma de la página. */
  idioma: string;
}
export default function producir(contexto, propiedades, slots = {}) {
  const { ficha, desde, hasta, minutos, idioma } = propiedades;
  const t = traductor(idioma);
  const titulo = ficha.titulo ?? t("video.sinTitulo");
  const youtube = embedYoutube(ficha, desde, hasta);
  const vimeo = ficha.embebible ? embedVimeo(ficha.url, desde) : null;
  const archivo = ficha.embebible ? archivoVideo(ficha.url, desde, hasta) : null;
  const iframe = youtube ?? vimeo;
  const proveedor = youtube ? "YouTube" : "Vimeo";
  return vista("Video", {
    valor:
      (iframe || archivo) &&
      vista("Video-1", {
        iframe: iframe
          ? vista("Video-2", {
              dataSrc: iframe,
              dataTitulo: t("video.titulo", { titulo }),
              videoReproducir: t("video.reproducir"),
              minutos: minutos ? ` · ${minutos} min` : "",
              titulo: titulo,
              videoCarga: t("video.carga", { proveedor }),
            })
          : vista("Video-3", {
              src: archivo!,
              title: t("video.titulo", { titulo }),
              href: ficha.url,
              videoDescargar: t("video.descargar"),
            }),
      }),
  });
}
