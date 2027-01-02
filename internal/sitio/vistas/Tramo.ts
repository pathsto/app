import { vista } from "../modelo";

import Pagina from "./Pagina";
import ClaseDelPlan from "./ClaseDelPlan";
import TresPreguntas from "./TresPreguntas";
import AvisoIdioma from "./AvisoIdioma";
import Foro from "./Foro";
import {
  idiomas,
  parametroIdioma,
  urlEn,
  todasLasMaterias,
  desafio as leerDesafio,
  unidades,
  estadoMateria,
  idiomasDeClase,
  carrerasQueUsan,
  reglaEvaluacion,
  validarProyecto,
  tieneClases,
  clase as leerClase,
  correlativasDeTramo,
  type Materia,
  type ClaseEnMateria,
} from "../../../site/src/lib/contenido";
import { enLinea } from "../../../site/src/lib/en-linea";
import { esProfunda, horasSinProfundizar, visibles } from "../../../site/src/lib/niveles";
import FiltroProfundizar from "./FiltroProfundizar";
import MostrarProfundizar from "./MostrarProfundizar";
import { alrededor } from "../../../site/src/lib/recorrido";
import { traductor } from "../traductor";
import { enLista } from "../../../site/src/lib/traductor";
import { textoTramo } from "../../../site/src/lib/aprobacion";
import { fuentesDeTramo } from "../../../site/src/lib/bibliografia-tramo";
import { planDeCarrera, enOrden } from "../../../site/src/lib/indice";

export function getStaticPaths() {
  return idiomas().flatMap((idioma) =>
    todasLasMaterias(idioma).map((m) => ({
      params: { idioma: parametroIdioma(idioma), carrera: m.carrera, materia: m.id },
      propiedades: { materia: m, idioma },
    })),
  );
}
export default function producir(contexto, propiedades, slots = {}) {
  const { materia, idioma } = propiedades as { materia: Materia; idioma: string };
  const t = traductor(idioma);
  // Del desafío escrito se leen estado y minutos; uno planificado solo tiene lo que dice materia.json.
  const tramos = unidades(materia.clases, materia.desafios).map((t) => ({
    ...t,
    escrito: t.tipo === "unidad" && t.desafio.carpeta ? leerDesafio(materia, t.desafio, idioma) : null,
  }));

  const rango = (clases: ClaseEnMateria[]) => {
    const ns = clases.map((c) => c.numero);
    if (ns.length === 1) return t("rango.una", { n: ns[0] });
    const seguidas = ns.every((n, i) => i === 0 || n === ns[i - 1] + 1);
    return seguidas ? t("rango.seguidas", { a: ns[0], b: ns.at(-1)! }) : t("rango.lista", { lista: ns.join(", ") });
  };
  const enIdiomas = (c: ClaseEnMateria) => (c.carpeta ? idiomasDeClase(materia, c) : []);
  // Una materia común dice de qué repo sale y qué carreras la usan, con un link a cada una.
  const escapar = (x: string) =>
    x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const comun = materia.comun
    ? t("materia.comun", {
        carreras: enLista(
          idioma,
          carrerasQueUsan(materia, idioma).map(
            (c) => `<a href="${escapar(urlEn(idioma)(c, "tramos", materia.id))}">${escapar(c.titulo)}</a>`,
          ),
        ),
      })
    : null;
  const regla = reglaEvaluacion(materia);
  const conClases = tieneClases(materia);
  const hrefEvaluarte = materia.evaluacion ? urlEn(idioma)(materia.carrera, "tramos", materia.id, "evaluarte") : null;
  // Con evaluación, el proyecto y la evaluación final se hacen y se validan por cuenta propia: hay con qué.
  const introPropia = t(materia.evaluacion ? "materia.porTuCuenta" : "materia.masAdelanteIntro");
  const validar = materia.proyecto ? validarProyecto(materia, idioma) : null;
  const partesRegla = regla
    ? [regla.verdaderoFalso && t("materia.aprobar.vf"), regla.pares.length > 0 && t("materia.aprobar.casos")].filter(
        (x): x is string => !!x,
      )
    : [];
  const resumenRegla = partesRegla.length ? t("materia.aprobar.resumen") : null;
  const escritas = materia.clases.filter((c) => c.carpeta);
  // Las clases para profundizar se pueden ocultar (lib/niveles.ts): lo que depende de cuáles se ven va en las dos versiones.
  const profundas = materia.clases.filter(esProfunda).length;
  const aLaVista = visibles(materia.clases);
  const escritasALaVista = visibles(escritas);
  // Por dónde empezar: la primera que no es para profundizar, se vean o no. Si son todas para profundizar, la primera, cuando se ven.
  const primera = escritasALaVista[0] ?? escritas[0];
  // El número del tramo es su lugar en el camino, como en la página del camino.
  const plan = planDeCarrera(materia.carrera, idioma);
  const enElPlan = plan ? enOrden(plan.materias) : [];
  const lugar = enElPlan.findIndex((m) => m.id === materia.id);
  const numeroMateria = lugar >= 0 ? lugar + 1 : undefined;
  // «Qué conviene saber antes», si el tramo no lo escribe: sus correlativas en el camino, con su enlace y su «qué vas a entender».
  const correlativas = correlativasDeTramo(materia, enElPlan[lugar]?.requiere ?? [], idioma);
  // «Qué vas a entender», si el tramo no lo escribe (el formato de antes): los objetivos de sus clases escritas, en orden.
  const objetivosDeClases = escritas.flatMap((c) =>
    (leerClase(materia, c, idioma).objetivos ?? []).map((texto) => ({
      texto,
      class: esProfunda(c) ? "con-profundizar" : undefined,
    })),
  );
  const fuentes = fuentesDeTramo(materia, idioma).length;
  const minutosDe = (c: ClaseEnMateria) => (c.carpeta ? leerClase(materia, c, idioma).minutos : undefined);
  const rotuloDe = (clases: ClaseEnMateria[], horas?: number, ocultas = false) =>
    [
      numeroMateria !== undefined ? t("materia.numero", { n: numeroMateria }) : null,
      ocultas && !clases.length ? t("profundizar.tramoCorto") : t("materia.clasesN", { n: clases.length }),
      horas ? t("materia.horasCorto", { n: horas }) : null,
    ]
      .filter(Boolean)
      .join(" · ");
  const rotulo = profundas
    ? `<span class="con-profundizar">${escapar(rotuloDe(materia.clases, materia.horas))}</span><span class="sin-profundizar">${escapar(
        rotuloDe(
          aLaVista,
          horasSinProfundizar(
            materia.horas,
            materia.clases.map((c) => ({ nivel: c.nivel, minutos: minutosDe(c) })),
          ),
          true,
        ),
      )}</span>`
    : escapar(rotuloDe(materia.clases, materia.horas));
  return vista("Tramo", {
    Pagina: Pagina(
      contexto,
      { titulo: materia.titulo, idioma: idioma, ancho: "lectura", rotulo: rotulo, descripcion: materia.objetivo },
      {
        bajada: vista("Tramo-1", {
          materiaObjetivo: materia.objetivo,
          materiaObjetivo_con_niveles:
            materia.objetivo_con_niveles && vista("Tramo-2", { materiaObjetivo_con_niveles: materia.objetivo_con_niveles }),
        }),
        default: vista("Tramo-3", {
          hrefEvaluarte: hrefEvaluarte && vista("Tramo-4", { dataEvaluarte: hrefEvaluarte }),
          recorridoTramoClases: t("recorridoTramo.clases"),
          fuentes:
            fuentes > 0 &&
            vista("Tramo-5", {
              href: urlEn(idioma)(materia.carrera, "tramos", materia.id, "bibliografia"),
              recorridoTramoBibliografia: t("recorridoTramo.bibliografia"),
              recorridoTramoFuentes: t("recorridoTramo.fuentes", { n: fuentes }),
            }),
          profundas:
            profundas > 0 &&
            vista("Tramo-6", {
              FiltroProfundizar: FiltroProfundizar(
                contexto,
                { idioma: idioma, camino: materia.carrera, n: profundas, donde: "tramo" },
                {},
              ),
            }),
          valor: !escritas.length && vista("Tramo-7", { materiaSinClases: t("materia.sinClases") }),
          escritasLength:
            escritas.length > 0 &&
            !escritasALaVista.length &&
            vista("Tramo-8", {
              t: t(aLaVista.length ? "profundizar.soloPlan" : "profundizar.tramoOculto"),
              MostrarProfundizar: MostrarProfundizar(
                contexto,
                { idioma: idioma, camino: materia.carrera, foco: "#profundizar input" },
                {},
              ),
            }),
          tramosMap: tramos.map((tr) =>
            tr.tipo === "unidad"
              ? vista("Tramo-9", {
                  ariaLabelledby: `unidad-${tr.desafio.numero}`,
                  id: `unidad-${tr.desafio.numero}`,
                  materiaUnidad: t("materia.unidad", { n: tr.desafio.numero }),
                  trClasesSome: tr.clases.some(esProfunda)
                    ? vista("Tramo-10", {
                        rango: rango(tr.clases),
                        visibles: visibles(tr.clases).length ? rango(visibles(tr.clases)) : t("profundizar.unidad"),
                      })
                    : rango(tr.clases),
                  trClasesMap: tr.clases.map((c) =>
                    vista("Tramo-11", {
                      ClaseDelPlan: ClaseDelPlan(
                        contexto,
                        { materia: materia, clase: c, primera: c === primera, idioma: idioma, idiomas: enIdiomas(c) },
                        {},
                      ),
                    }),
                  ),
                  class: `fila gufa-unidad-desafio ${tr.escrito ? "disponible" : "planificada"}`,
                  trDesafioNumero: tr.desafio.numero,
                  materiaDesafio: t("materia.desafio", { n: tr.desafio.numero }),
                  trEscrito: tr.escrito
                    ? vista("Tramo-12", {
                        href: urlEn(idioma)(
                          materia.carrera,
                          "tramos",
                          materia.id,
                          "desafios",
                          String(tr.desafio.numero).padStart(2, "0"),
                        ),
                        trDesafioTitulo: tr.desafio.titulo,
                      })
                    : vista("Tramo-13", { trDesafioTitulo: tr.desafio.titulo }),
                  trEscrito9: tr.escrito && vista("Tramo-14", { alrededor: alrededor(tr.escrito.minutos, t) }),
                  valor: !tr.escrito && vista("Tramo-15", { etiquetaPorEscribir: t("etiqueta.porEscribir") }),
                  trEscrito11:
                    tr.escrito &&
                    tr.escrito.estado !== "publicada" &&
                    vista("Tramo-16", { t: t(`estado.${tr.escrito.estado ?? "borrador"}`) }),
                })
              : vista("Tramo-17", {
                  trClasesMap: tr.clases.map((c) =>
                    vista("Tramo-18", {
                      ClaseDelPlan: ClaseDelPlan(
                        contexto,
                        { materia: materia, clase: c, primera: c === primera, idioma: idioma, idiomas: enIdiomas(c) },
                        {},
                      ),
                    }),
                  ),
                }),
          ),
          AvisoIdioma: AvisoIdioma(contexto, { estado: estadoMateria(materia, idioma), idioma: idioma }, {}),
          comun: comun && vista("Tramo-19", { comun: comun }),
          TresPreguntas: TresPreguntas(
            contexto,
            {
              preguntas: materia,
              idioma: idioma,
              correlativas: correlativas,
              objetivos: objetivosDeClases,
              estilo: "tramo",
            },
            {},
          ),
          materiaProyecto:
            materia.proyecto &&
            vista("Tramo-20", {
              materiaProyecto: t("materia.proyecto"),
              introPropia: introPropia,
              enLinea: enLinea(materia.proyecto),
              validar:
                validar?.lista &&
                vista("Tramo-21", {
                  materiaValidarLista: t("materia.validar.lista"),
                  materiaValidarListaNota: t("materia.validar.listaNota"),
                  validarLista: validar.lista,
                  validarSinFinal:
                    validar.sinFinal && vista("Tramo-22", { materiaValidarListaFinal: t("materia.validar.listaFinal") }),
                }),
              validar4:
                validar?.prompt &&
                vista("Tramo-23", {
                  materiaValidarPrompt: t("materia.validar.prompt"),
                  materiaValidarInstrucciones: t("materia.validar.instrucciones"),
                  ariaLabel: t("evaluarte.examinador.rotulo"),
                  validarPrompt: validar.prompt,
                  dataSi: t("evaluarte.examinador.copiado"),
                  dataNo: t("evaluarte.examinador.noCopiado"),
                  evaluarteExaminadorCopiar: t("evaluarte.examinador.copiar"),
                }),
            }),
          materiaEvaluacion_sin_ia:
            materia.evaluacion_sin_ia &&
            vista("Tramo-24", {
              materiaEvaluacion: t("materia.evaluacion"),
              introPropia: introPropia,
              enLinea: enLinea(materia.evaluacion_sin_ia),
            }),
          hrefEvaluarte12:
            hrefEvaluarte &&
            !conClases &&
            vista("Tramo-25", {
              materiaProbarteTitulo: t("materia.probarte.titulo"),
              materiaProbarteTexto: t("materia.probarte.texto"),
              resumenRegla:
                resumenRegla &&
                vista("Tramo-26", {
                  resumenRegla: resumenRegla,
                  partesReglaMap: partesRegla.map((x) => vista("Tramo-27", { x: x })),
                }),
              href: hrefEvaluarte,
              materiaAprobarIr: t("materia.aprobar.ir"),
            }),
          hrefEvaluarte13:
            hrefEvaluarte &&
            conClases &&
            vista("Tramo-28", {
              materiaAprobarTitulo: t("materia.aprobar.titulo"),
              resumenRegla:
                resumenRegla &&
                vista("Tramo-29", {
                  resumenRegla: resumenRegla,
                  partesReglaMap: partesRegla.map((x) => vista("Tramo-30", { x: x })),
                }),
              regla:
                regla?.clases && vista("Tramo-31", { textoTramo: textoTramo(t, "materia.aprobar.tramo", regla.clases) }),
              href: hrefEvaluarte,
              materiaAprobarIr: t("materia.aprobar.ir"),
            }),
          Foro: Foro(contexto, { idioma: idioma, ambito: materia.ambito, materia: materia.id }, {}),
        }),
      },
    ),
  });
}
