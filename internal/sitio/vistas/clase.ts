import { vista } from "../modelo";

import Pagina from "./Pagina";
import {
  idiomas,
  original,
  parametroIdioma,
  todasLasMaterias,
  linkError,
  clase as leerClase,
  recursos as leerRecursos,
  numero,
  html,
  texto,
  md,
  preguntas,
  linkRepo,
  idiomaDeArchivo,
  estadoTraduccion,
  archivosDeClase,
  correlativasDeClase,
  terminadosDe,
  type Clase,
  type Materia,
  type Paso,
} from "../../../site/src/lib/contenido";
import { alrededorDeClase, armarRecorrido, duracion, quedan } from "../../../site/src/lib/recorrido";
import { barraDePagina } from "../barra";
import { anteriorYSiguiente } from "../../../site/src/lib/barra";
import { planesDeCarreras } from "../../../site/src/lib/indice";
import { decisionDe } from "../../../site/src/lib/decision";
import { altoSolucion, urlSolucion } from "../../../site/src/lib/soluciones";
import { NO_SE } from "../../../site/src/lib/decisiones";
import { esProfunda } from "../../../site/src/lib/niveles";
import MostrarProfundizar from "./MostrarProfundizar";
import { ampliadas, urlEn } from "../../../site/src/lib/contenido";
import { pisoSinRegistrar } from "../../../site/src/lib/clase-terminada";
import { enLinea, sinFormato } from "../../../site/src/lib/en-linea";

import { traductor } from "../traductor";
import { tramoVideo } from "../../../site/src/lib/video";
import Video from "./Video";
import Md from "./Md";
import AvisoIdioma from "./AvisoIdioma";
import FichaRecurso from "./FichaRecurso";
import TresPreguntas from "./TresPreguntas";
import SaberAntes from "./SaberAntes";
import Foro from "./Foro";

// Una página por clase y por idioma. Los ids de clase, paso y pregunta son los mismos en todos los idiomas:
// el progreso se guarda con ellos, así que no depende del idioma en que se estudie. La clase entera se lee seguida,
// en esta misma página: cada paso se completa con su acción (escribir, responder, decidir) y una lectura o un recurso
// al llegar a ellos.
export function getStaticPaths() {
  return idiomas().flatMap((idioma) =>
    todasLasMaterias(idioma).flatMap((m) =>
      m.clases
        .filter((c) => c.carpeta)
        .map((c) => ({
          params: { idioma: parametroIdioma(idioma), carrera: m.carrera, materia: m.id, clase: numero(c) },
          propiedades: { materia: m, clase: leerClase(m, c, idioma) },
        })),
    ),
  );
}
const porTramo = new Map();
export default function producir(contexto, propiedades, slots = {}) {
  const { materia, clase } = propiedades as { materia: Materia; clase: Clase };
  const idioma = clase.idioma;
  const t = traductor(idioma);
  const fichas = leerRecursos(materia, idioma);
  const bloques = armarRecorrido(
    clase.pasos,
    clase.minutos,
    {
      texto: (archivo) => texto(clase, archivo),
      preguntas: (archivo) => preguntas(clase, archivo),
      ficha: (ref) => fichas.get(ref),
    },
    t,
  );
  // Cada lectura con ids en sus encabezados, para el índice del bloque, y en qué idioma quedó.
  const lecturas = new Map(
    clase.pasos
      .filter((p) => p.tipo === "lectura")
      .map((p) => {
        const lectura = contexto.documento(clase, p.archivo, materia, p.id);
        return [p.id, lectura];
      }),
  );
  const total = clase.pasos.length;
  const tiempo = alrededorDeClase(clase.minutos, t);
  const s = (p: Paso, k: string) => p[k] as string;
  const ficha = (p: Paso) => fichas.get(s(p, "ref"))!;
  // «Qué conviene saber antes», si la clase no lo escribe: las clases que requiere (clase.json → requiere), con su enlace y
  // su «qué vas a entender». Va arriba, antes de la previa; las otras dos preguntas van al final, en «Sobre esta clase»,
  // porque arriba adelantarían la respuesta de la previa y de la decisión.
  const clave = JSON.stringify([materia.ambito, materia.id]);
  if (!porTramo.has(clave)) porTramo.set(clave, terminadosDe(materia));
  const terminados = porTramo.get(clave);
  const correlativas = correlativasDeClase(materia, clase.requiere ?? [], idioma);
  const obras = clase.bibliografia ?? [];
  const avisar = linkError(
    materia,
    clase.titulo,
    contexto.site ? new URL(contexto.url.pathname, contexto.site).href : contexto.url.pathname,
    `${materia.ruta}/clases/${clase.dir.split("/").at(-1)}/`,
  );
  const grupos = [
    { titulo: t("biblio.base"), obras: obras.filter((o) => o.grupo === "base") },
    { titulo: t("biblio.profundizar"), obras: obras.filter((o) => o.grupo === "profundizar") },
  ].filter((g) => g.obras.length);
  // El enlace del pie a GitHub: la carpeta real de la clase en el repo de su material.
  const mejora = linkRepo(materia, `clases/${clase.dir.split("/").at(-1)}`) ?? undefined;
  // El número de la clase para su conversación («01»); si no tiene esa forma, la clase no tiene una propia.
  const numeroClase = /^[0-9]{2}$/.test(clase.id.split("/")[1] ?? "") ? clase.id.split("/")[1] : undefined;
  const estado = estadoTraduccion(clase.dir, archivosDeClase(clase), idioma);
  // Un Markdown de la clase, con el idioma en que quedó.
  const doc = (archivo: string) => contexto.documento(clase, archivo, materia);
  // El tramo parcial de un video ("watch from 1:10 to 2:32") va junto al para qué; el entero lo dice la ficha.
  const tramo = (p: Paso) =>
    tramoVideo(p.desde as string | undefined, p.hasta as string | undefined, ficha(p).minutos, idioma);
  const mayuscula = (x: string) => x.charAt(0).toLocaleUpperCase(idioma) + x.slice(1);
  const langPreguntas = (archivo: string) =>
    idiomaDeArchivo(clase.dir, archivo, idioma) !== idioma ? original() : undefined;
  // La decisión antes de leer: una pregunta de opción de un chequeo de la clase (lib/decision.ts). Sin una, no hay.
  const decision = decisionDe(clase);
  // La solución de un paso: en su propia página (lib/soluciones.ts). Acá, el lugar donde la clase la mete al precargarla,
  // oculto hasta entregar o anotar el intento; sin JS, el enlace. Si se entrega antes de que llegue, «Trayendo la
  // solución…» con el alto que va a ocupar (en lh, en compu y en celu: lo de abajo no salta al llegar); si no llega, qué
  // pasó, «Probar de nuevo» y el enlace a su página.
  const lugarSolucion = (p: Paso) => {
    const href = urlSolucion(idioma, materia, clase, p);
    const doc = html(clase, p.solucion as string, materia);
    const alto = altoSolucion(doc.html);
    const nota = doc.idioma !== idioma ? 1.6 : 0; // el aviso de que falta la traducción
    return vista("solucionOculta", {
      dataSolucion: href,
      style: `--alto:${alto.compu + nota}lh;--alto-celu:${alto.celu + nota}lh`,
      intentoNota: t("intento.nota"),
      intentoBoton: t("intento.boton"),
      claseSolucionCargando: t("clase.solucionCargando"),
      claseSolucionReintentar: t("clase.solucionReintentar"),
      claseSolucionVer: t("clase.solucionVer"),
    });
  };
  const escapar = (x: string) =>
    x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  // Los pasos en orden, cada uno con el nombre de su bloque, y dónde va la decisión: después de la previa y del repaso.
  const enOrden = bloques.flatMap((b) => b.pasos.map((x) => ({ ...x, bloque: b.titulo })));
  const conDecision = (id: string) => decision !== null && decision.antesDe === id;
  const descripcion = clase.objetivos.length
    ? `${clase.titulo}: ${clase.objetivos.map(sinFormato).join("; ")}.`.replace(/\.\.$/, ".")
    : t("clase.bajada");
  // Las entradas del índice lateral («En esta clase»): la decisión antes de leer va donde va en la clase.
  const indice = [
    ...enOrden.flatMap((x) => [
      ...(conDecision(x.paso.id) ? [{ id: "decision", titulo: t("decision.rotulo") }] : []),
      { id: `paso-${x.paso.id}`, numero: x.i + 1, titulo: x.titulo, cantidad: x.cantidad },
    ]),
    ...(decision && decision.antesDe === null ? [{ id: "decision", titulo: t("decision.rotulo") }] : []),
  ];
  // Si es para profundizar, lo dice; y si están ocultas en este camino, un enlace directo la abre igual.
  const profunda = esProfunda(materia.clases.find((c) => numero(c) === clase.id.split("/")[1]) ?? {});
  // Las vecinas (la clase anterior y la siguiente, o el desafío o la evaluación que sigue): el cierre de la clase.
  // La página dibuja el nav acá, antes de las fuentes, en lugar de dejarlo al final (internal/sitio/plantillas/Pagina.html).
  const planes = planesDeCarreras(idioma);
  const { recorrido } = barraDePagina(contexto.url.pathname, idioma, planes, t);
  const todas = anteriorYSiguiente(recorrido);
  const visibles = anteriorYSiguiente(recorrido, true);
  const iguales = todas.prev === visibles.prev && todas.next === visibles.next;
  const vecinas = [
    { ...todas, claseProfunda: iguales ? undefined : "con-profundizar" },
    ...(iguales ? [] : [{ ...visibles, claseProfunda: "sin-profundizar" }]),
  ].filter(({ prev, next }) => prev || next);
  // El antetítulo no repite el tramo (está en las migas): la clase y cuánto tiempo lleva.
  const rotulo = `${escapar(t("clase.meta", { n: clase.id.split("/")[1] }))} · ${escapar(tiempo)}`;
  return vista("clase", {
    Pagina: Pagina(
      contexto,
      {
        titulo: clase.titulo,
        idioma: idioma,
        rotulo: rotulo,
        ancho: "lectura",
        descripcion: descripcion,
        avisos: false,
        sinVecinas: true,
        mejora: mejora,
      },
      {
        bajada: vista("clase-1", {
          claseBajada: t("clase.bajada"),
          profunda: profunda && vista("clase-2", { profundizarEtiqueta: t("profundizar.etiqueta") }),
          claseEstado: clase.estado !== "publicada" && vista("clase-3", { t: t(`estado.${clase.estado ?? "borrador"}`) }),
        }),
        default: vista("clase-4", {
          profunda:
            profunda &&
            vista("clase-5", {
              profundizarClase: t("profundizar.clase"),
              MostrarProfundizar: MostrarProfundizar(contexto, { idioma: idioma, camino: materia.carrera, foco: "h1" }, {}),
            }),
          dataCarrera: materia.ambito,
          dataAntes: materia.ambito !== materia.carrera ? materia.carrera : undefined,
          dataClase: clase.id,
          dataVersion: clase.version,
          dataPiso: pisoSinRegistrar(clase.pasos, ampliadas[`${materia.ambito}/${clase.id}`] ?? [], new Date()),
          dataTerminado: terminados.length ? JSON.stringify(terminados) : undefined,
          AvisoIdioma: AvisoIdioma(contexto, { estado: estado, idioma: idioma }, {}),
          valor: ampliadas[`${materia.ambito}/${clase.id}`] && vista("clase-6", {}),
          dataTotal: clase.minutos,
          ariaLabel: t("progreso.titulo"),
          progresoHechos: t("progreso.hechos", { hechos: 0, n: total }),
          quedan: quedan(clase.minutos, clase.minutos, t),
          enOrdenMap: enOrden.map((x) => vista("clase-7", { dataPaso: x.paso.id, style: `flex-grow: ${x.minutos}` })),
          vozEscuchar: t("voz.escuchar"),
          SaberAntes: SaberAntes(contexto, { idioma: idioma, escrito: clase.saber_antes, correlativas: correlativas }, {}),
          enOrdenMap16: enOrden.map(({ paso: p, i, tipo, titulo, cantidad, minutos, bloque }) =>
            vista("clase-8", {
              conDecision:
                conDecision(p.id) &&
                decision &&
                vista("clase-9", {
                  dataDecision: decision.id,
                  dataPregunta: decision.pregunta,
                  dataPaso: decision.paso.id,
                  decisionRotulo: t("decision.rotulo"),
                  lang: decision.idioma !== idioma ? decision.idioma : undefined,
                  enLinea: enLinea(decision.enunciado),
                  decisionAyuda: t("decision.ayuda", { n: decision.paso.numero }),
                  lang7: decision.idioma !== idioma ? decision.idioma : undefined,
                  decisionOpciones: t("decision.opciones"),
                  decisionOpcionesMap: decision.opciones.map((o, k) => vista("clase-10", { value: k, enLinea: enLinea(o) })),
                  lang10: decision.idioma !== idioma ? idioma : undefined,
                  value: NO_SE,
                  decisionNoSe: t("decision.noSe"),
                }),
              id: `paso-${p.id}`,
              dataPaso: p.id,
              dataTipo: p.tipo,
              dataI: i,
              dataMin: minutos,
              dataTipoNombre: tipo,
              dataTitulo: sinFormato(titulo),
              dataBloque: sinFormato(bloque),
              ariaLabelledby: `paso-${p.id}-titulo`,
              recorridoPasoDe: t("recorrido.pasoDe", { i: i + 1, n: total }),
              enLinea: enLinea(bloque),
              id12: `paso-${p.id}-titulo`,
              tipo: tipo,
              enLinea14: enLinea(titulo),
              cantidad: cantidad && ` · ${cantidad}`,
              pasoDuraUnos: t("paso.duraUnos"),
              duracion: duracion(minutos),
              id18: `paso-${p.id}-cuerpo`,
              pTipo:
                p.tipo === "pregunta_previa" &&
                vista("clase-11", {
                  enLinea: enLinea(s(p, "texto")),
                  valor: (p.sin_ia as boolean) && vista("clase-12", { previaNota: t("previa.nota") }),
                  placeholder: t("previa.placeholder"),
                  botonGuardarSeguir: t("boton.guardarSeguir"),
                }),
              pTipo20:
                p.tipo === "lectura" &&
                vista("clase-13", {
                  dataMin: minutos,
                  dataLang: lecturas.get(p.id)!.idioma,
                  Md: Md(
                    contexto,
                    { html: lecturas.get(p.id)!.html, idioma: lecturas.get(p.id)!.idioma, pagina: idioma },
                    {},
                  ),
                }),
              pTipo21:
                p.tipo === "recurso" &&
                vista("clase-14", {
                  href: ficha(p).url,
                  hreflang: ficha(p).idioma,
                  ficha: ficha(p).titulo ?? ficha(p).url,
                  FichaRecurso: FichaRecurso(
                    contexto,
                    { ficha: ficha(p), idioma: idioma, completa: true, desde: s(p, "desde"), hasta: s(p, "hasta") },
                    {},
                  ),
                  recursoParaQue: t("recurso.paraQue"),
                  enLinea: enLinea(s(p, "para_que")),
                  tramo: tramo(p) && !tramo(p)!.entero && vista("clase-15", { mayuscula: mayuscula(tramo(p)!.texto) }),
                  Video: Video(
                    contexto,
                    { ficha: ficha(p), desde: s(p, "desde"), hasta: s(p, "hasta"), minutos: minutos, idioma: idioma },
                    {},
                  ),
                  valor:
                    (p.transcripcion as string | undefined) &&
                    vista("clase-16", { videoAlternativa: t("video.alternativa"), md: md(s(p, "transcripcion")) }),
                }),
              pTipo22:
                p.tipo === "practica" &&
                vista("clase-17", {
                  Md: Md(contexto, { ...doc(s(p, "archivo")), pagina: idioma }, {}),
                  pLab:
                    p.lab &&
                    vista("clase-18", {
                      practicaLab: t("practica.lab"),
                      valor: " ",
                      linkRepo: linkRepo(materia, s(p, "lab"))
                        ? vista("clase-19", {
                            href: linkRepo(materia, s(p, "lab")),
                            materiaRuta: materia.ruta,
                            s: s(p, "lab"),
                          })
                        : vista("clase-20", { materiaRuta: materia.ruta, s: s(p, "lab") }),
                      practicaEnRepo: t("practica.enRepo"),
                      s: s(p, "verifica").split("/").at(-1),
                    }),
                  valor: (p.entrega as boolean)
                    ? vista("clase-21", {
                        practicaResultado: t("practica.resultado"),
                        placeholder: t("practica.placeholder"),
                        t: t(p.solucion ? "boton.guardarSolucion" : "boton.guardarSeguir"),
                        pSolucion: p.solucion && lugarSolucion(p),
                      })
                    : vista("clase-23", { botonLaHice: t("boton.laHice") }),
                }),
              pTipo23:
                p.tipo === "error_plantado" &&
                vista("clase-24", {
                  Md: Md(contexto, { ...doc(s(p, "archivo")), pagina: idioma }, {}),
                  pPista: p.pista && vista("clase-25", { errorPista: t("error.pista"), enLinea: enLinea(s(p, "pista")) }),
                  errorEncontraste: t("error.encontraste"),
                  placeholder: t("error.placeholder"),
                  botonGuardarSolucion: t("boton.guardarSolucion"),
                  lugarSolucion: lugarSolucion(p),
                }),
              pTipo24:
                p.tipo === "autoevaluacion" &&
                vista("clase-26", {
                  autoevConsigna: t("autoev.consigna"),
                  valor: (p.sin_ia as boolean) && vista("clase-27", { autoevNota: t("autoev.nota") }),
                  lang: langPreguntas(s(p, "archivo")),
                  preguntas: preguntas(clase, s(p, "archivo")).map((q) =>
                    vista("clase-28", {
                      dataPregunta: q.id,
                      dataTipo: q.tipo,
                      dataCorrecta: q.correcta,
                      md: md(q.enunciado),
                      qTipo:
                        q.tipo === "opcion"
                          ? vista("clase-29", {
                              valor: q.opciones!.map((o, k) =>
                                vista("clase-30", { name: `${p.id}-${q.id}`, value: k, enLinea: enLinea(o) }),
                              ),
                            })
                          : vista("clase-31", { placeholder: t("autoev.placeholder"), lang: idioma }),
                      lang: idioma,
                      autoevResponder: t("autoev.responder"),
                      decision: decision && q.id === decision.pregunta && vista("clase-32", { lang: idioma }),
                      qRespuesta_modelo:
                        q.respuesta_modelo &&
                        vista("clase-33", { lang: idioma, autoevModelo: t("autoev.modelo"), md: md(q.respuesta_modelo) }),
                      md9: md(q.explicacion),
                      qTipo10:
                        q.tipo === "abierta" &&
                        vista("clase-34", {
                          lang: idioma,
                          autoevComparada: t("autoev.comparada"),
                          autoevBien: t("autoev.bien"),
                          autoevAMedias: t("autoev.aMedias"),
                          autoevMal: t("autoev.mal"),
                        }),
                    }),
                  ),
                }),
              pTipo25:
                p.tipo === "entrega" &&
                vista("clase-35", {
                  entregaIntro: t("entrega.intro"),
                  lang: idiomaDeArchivo(clase.dir, s(p, "plantilla"), idioma),
                  texto: texto(clase, s(p, "plantilla")),
                  entregaBoton: t("entrega.boton"),
                }),
            }),
          ),
          decision:
            decision &&
            decision.antesDe === null &&
            vista("clase-36", {
              dataDecision: decision.id,
              dataPregunta: decision.pregunta,
              dataPaso: decision.paso.id,
              decisionRotulo: t("decision.rotulo"),
              lang: decision.idioma !== idioma ? decision.idioma : undefined,
              enLinea: enLinea(decision.enunciado),
              decisionAyuda: t("decision.ayuda", { n: decision.paso.numero }),
              lang7: decision.idioma !== idioma ? decision.idioma : undefined,
              decisionOpciones: t("decision.opciones"),
              decisionOpcionesMap: decision.opciones.map((o, k) => vista("clase-37", { value: k, enLinea: enLinea(o) })),
              lang10: decision.idioma !== idioma ? idioma : undefined,
              value: NO_SE,
              decisionNoSe: t("decision.noSe"),
            }),
          ariaLabel18: t("clase.indice"),
          claseIndice: t("clase.indice"),
          indiceMap: indice.map((x) =>
            vista("clase-38", {
              href: `#${x.id}`,
              xNumero: x.numero ? vista("clase-39", { xNumero: x.numero }) : vista("clase-40", {}),
              enLinea: enLinea(x.titulo),
              xCantidad: x.cantidad && ` · ${x.cantidad}`,
            }),
          ),
          claseFin: t("clase.fin"),
          claseSobre: t("clase.sobre"),
          TresPreguntas: TresPreguntas(
            contexto,
            { preguntas: clase, idioma: idioma, objetivos: clase.objetivos, conAntes: false },
            {},
          ),
          vecinasMap: vecinas.map(({ prev, next, claseProfunda }) =>
            vista("clase-41", {
              clases: ["gufa-pagina-vecinas", claseProfunda],
              ariaLabel: t("sitio.vecinas"),
              prev: prev
                ? vista("clase-42", { href: prev.href, sitioAnterior: t("sitio.anterior"), prevLabel: prev.label })
                : vista("clase-43", {}),
              next:
                next && vista("clase-44", { href: next.href, sitioSiguiente: t("sitio.siguiente"), nextLabel: next.label }),
            }),
          ),
          obrasLength:
            obras.length > 0 &&
            vista("clase-45", {
              claseBibliografia: t("clase.bibliografia"),
              claseObras: t("clase.obras", { n: obras.length }),
              gruposMap: grupos.map((g) =>
                vista("clase-46", {
                  gTitulo: g.titulo,
                  gObrasMap: g.obras.map((o) => {
                    const r = fichas.get(o.ref)!;
                    return vista("clase-47", {
                      href: r.url,
                      hreflang: r.idioma,
                      rTitulo: r.titulo ?? r.url,
                      FichaRecurso: FichaRecurso(contexto, { ficha: r, idioma: idioma }, {}),
                      enLinea: enLinea(o.para_que),
                    });
                  }),
                }),
              ),
            }),
          avisar: avisar && vista("clase-48", { href: avisar, errorLink: t("error.link") }),
          numeroClase:
            numeroClase &&
            vista("clase-49", {
              Foro: Foro(
                contexto,
                {
                  idioma: idioma,
                  ambito: materia.ambito,
                  materia: materia.id,
                  clase: numeroClase,
                  hrefTramo: urlEn(idioma)(materia.carrera, "tramos", materia.id),
                },
                {},
              ),
            }),
        }),
      },
    ),
  });
}
