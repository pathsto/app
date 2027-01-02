import { vista } from "../modelo";

// Lo que sigue a las clases en la página de un desafío que se valida con un asistente (docs/formato.md): la consigna con sus
// archivos, «Compará tu solución», el texto para copiar, las preguntas optativas y «Lo logré». Sin JavaScript se lee todo y
// el texto se copia a mano; el botón de copiar y la marca no aparecen.
import Md from "./Md";
import {
  archivosDeTrabajo,
  htmlConAsistente,
  mdLinea,
  md,
  nombreDeIdioma,
  numeroDesafio,
  preguntasDeDesafio,
  textoParaAsistente,
  type Desafio,
  type Materia,
} from "../../../site/src/lib/contenido";
import { traductor } from "../traductor";

interface Props {
  materia: Materia;
  desafio: Desafio;
}
export default function producir(contexto, propiedades, slots = {}) {
  const { materia, desafio } = propiedades;
  const { idioma } = desafio;
  const t = traductor(idioma);
  const archivos = archivosDeTrabajo(materia, desafio);
  const validador = textoParaAsistente(desafio);
  const preguntas = preguntasDeDesafio(desafio);
  const lang = (en: string) => (en === idioma ? undefined : en);
  const sinTraducir = (en: string) => t("idioma.sinTraducir", { original: nombreDeIdioma(en, idioma) });
  return vista("DesafioConAsistente", {
    desafioConsigna: t("desafio.consigna"),
    archivosLength:
      archivos.length > 0 &&
      vista("DesafioConAsistente-1", {
        desafioAsistenteArchivos: t("desafio.asistente.archivos"),
        t: t(archivos.length === 1 ? "desafio.asistente.archivoNota" : "desafio.asistente.archivosNota"),
        archivosMap: archivos.map((a) =>
          vista("DesafioConAsistente-2", {
            href: a.href,
            download: a.nombre,
            desafioAsistenteBajar: t("desafio.asistente.bajar", { archivo: a.nombre }),
          }),
        ),
      }),
    Md: Md(contexto, { ...htmlConAsistente(materia, desafio, "consigna.md"), pagina: idioma }, {}),
    desafioAsistenteCompararTitulo: t("desafio.asistente.comparar.titulo"),
    desafioAsistenteCompararAlcanza: t("desafio.asistente.comparar.alcanza"),
    desafioAsistenteCompararAntes: t("desafio.asistente.comparar.antes"),
    desafioAsistenteCompararVer: t("desafio.asistente.comparar.ver"),
    Md7: Md(contexto, { ...htmlConAsistente(materia, desafio, "comparar.md"), pagina: idioma }, {}),
    desafioAsistenteValidarTitulo: t("desafio.asistente.validar.titulo"),
    desafioAsistenteValidarPistas: t("desafio.asistente.validar.pistas"),
    desafioAsistenteValidarInstrucciones: t("desafio.asistente.validar.instrucciones"),
    validadorIdioma:
      validador.idioma !== idioma && vista("DesafioConAsistente-3", { sinTraducir: sinTraducir(validador.idioma) }),
    desafioAsistenteValidarAviso: t("desafio.asistente.validar.aviso"),
    ariaLabel: t("desafio.asistente.validar.rotulo"),
    lang: lang(validador.idioma),
    valor: `\n${validador.texto}`,
    desafioAsistenteValidarCopiar: t("desafio.asistente.validar.copiar"),
    preguntas:
      preguntas &&
      vista("DesafioConAsistente-4", {
        desafioAsistentePreguntasTitulo: t("desafio.asistente.preguntas.titulo"),
        desafioAsistentePreguntasNota: t("desafio.asistente.preguntas.nota"),
        lang: lang(preguntas.idioma),
        preguntasPreguntasMap: preguntas.preguntas.map((q) =>
          vista("DesafioConAsistente-5", {
            md: md(q.enunciado),
            valor: q.opciones!.map((o) => vista("DesafioConAsistente-6", { mdLinea: mdLinea(o) })),
            lang: lang(preguntas.idioma) && idioma,
            desafioAsistentePreguntasVer: t("desafio.asistente.preguntas.ver"),
            desafioAsistentePreguntasRespuesta: t("desafio.asistente.preguntas.respuesta", {
              opcion: mdLinea(q.opciones![q.correcta!]),
            }),
            md5: md(q.explicacion),
          }),
        ),
      }),
    dataAmbito: materia.ambito,
    dataMateria: materia.id,
    dataDesafio: Number(numeroDesafio(desafio)),
    desafioAsistenteLogradoTitulo: t("desafio.asistente.logrado.titulo"),
    desafioAsistenteLogradoTexto: t("desafio.asistente.logrado.texto"),
    desafioAsistenteLogradoMarcar: t("desafio.asistente.logrado.marcar"),
    desafioAsistenteLogradoDesmarcar: t("desafio.asistente.logrado.desmarcar"),
  });
}
