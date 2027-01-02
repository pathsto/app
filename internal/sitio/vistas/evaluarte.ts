import { vista } from "../modelo";

// La evaluación de una materia (evaluacion en materia.json), en una página propia: la regla para aprobarla (una sola vez),
// el link a la prueba de la materia, los casos prácticos con «Para comparar» oculto hasta que quien estudia dice que
// respondió, la lista que se guarda por intento (con la frase de cada casilla) y el examen opcional para pegar en un chat.
// Si las clases que cubre todavía no están todas publicadas, dice qué queda afuera (ver lib/cobertura.ts).
import Pagina from "./Pagina";
import Md from "./Md";
import {
  idiomas,
  parametroIdioma,
  urlEn,
  todasLasMaterias,
  examinador as leerExaminador,
  listaDeCasillas,
  verdaderoFalso,
  casosDeMateria,
  reglaEvaluacion,
  titulosDeCriterios,
  nombreDeIdioma,
  coberturaDe,
  terminadosDe,
  loQueMideLaLista,
  type Materia,
} from "../../../site/src/lib/contenido";
import { traductor } from "../traductor";
import { textoRequisito } from "../../../site/src/lib/verdadero-falso";
import { textoTramo } from "../../../site/src/lib/aprobacion";
import { sinRepetirRegla } from "../../../site/src/lib/evaluacion-en-pagina";
import { jsonEnScript } from "../../../site/src/lib/json-en-script";
import { esProfunda } from "../../../site/src/lib/niveles";
import { conPractica, pruebaParcial, nombreLimpio } from "../../../site/src/lib/cobertura";
import { criterioDe } from "../../../tools/verdadero-falso.mjs";
import { enLista } from "../../../site/src/lib/traductor";

export function getStaticPaths() {
  return idiomas().flatMap((idioma) =>
    todasLasMaterias(idioma)
      .filter((m) => m.evaluacion)
      .map((m) => ({
        params: { idioma: parametroIdioma(idioma), carrera: m.carrera, materia: m.id },
        propiedades: { materia: m, idioma },
      })),
  );
}
export default function producir(contexto, propiedades, slots = {}) {
  const { materia, idioma } = propiedades as { materia: Materia; idioma: string };
  const t = traductor(idioma);
  const ir = urlEn(idioma);
  const volver = ir(materia.carrera, "tramos", materia.id);
  const marcasEsencial = [...new Set(idiomas().map((i) => traductor(i)("evaluarte.lista.esencial")))];
  const examinador = leerExaminador(materia, idioma);
  const lista = listaDeCasillas(materia, idioma, {
    rotuloFrase: (i) => t("evaluarte.lista.frase", { n: i + 1 }),
    marcaEsencial: t("evaluarte.lista.esencial"),
    quitarMarca: marcasEsencial,
  });
  const vf = verdaderoFalso(materia, idioma);
  const requisitoVf = vf ? textoRequisito(t, vf) : "";
  const casos = casosDeMateria(materia, idioma);
  const regla = reglaEvaluacion(materia);
  // Las clases que la evaluación no cubre: para aprobar el tramo hay que terminarlas, salvo las de profundizar (avance.ts).
  const fuera = materia.clases.filter((c) => !regla?.clases?.includes(c.numero));
  const conRegla = !!regla && (regla.verdaderoFalso || regla.pares.length > 0);
  const titulosCriterios = titulosDeCriterios(materia, idioma, marcasEsencial);
  const soloCasos = casos ? casos.bloques.filter((b) => b.tipo === "caso") : [];
  const datosCasos = soloCasos.map((c) => ({
    id: c.id,
    preguntas: c.preguntas,
    ...(c.tipo === "caso" ? { consigna: c.consigna, ...(c.de ? { de: c.de } : {}) } : {}),
  }));
  const sinTraducir = (en: string) => t("idioma.sinTraducir", { original: nombreDeIdioma(en, idioma) });
  const cob = coberturaDe(materia, idioma);
  const hrefVf = ir(materia.carrera, "tramos", materia.id, "evaluacion");
  // En una parcial, la prueba de lo dado: hasta 8 afirmaciones de cada criterio enseñado y la misma proporción para que alcance.
  const vfParcial =
    vf && conPractica(cob)
      ? (() => {
          const p = pruebaParcial(
            vf,
            vf.criterios
              .filter((c) => !cob.vfFuera.includes(c.prefijo))
              .map((c) => vf.preguntas.filter((q) => criterioDe(q.id) === c.prefijo).length),
          );
          return { n: p.total, requisito: textoRequisito(t, { ...p, minimoPorCriterio: vf.minimoPorCriterio }) };
        })()
      : null;
  const enPagina = sinRepetirRegla({
    regla,
    tramos: terminadosDe(materia, true),
    casos: datosCasos,
    criterios: titulosCriterios,
    midio: loQueMideLaLista(materia),
  });
  return vista("evaluarte", {
    Pagina: Pagina(
      contexto,
      {
        titulo: t("evaluarte.tituloPagina", { materia: materia.titulo }),
        idioma: idioma,
        descripcion: t("evaluarte.descripcion", { materia: materia.titulo, objetivo: materia.objetivo }),
      },
      {
        default: vista("evaluarte-1", {
          href: volver,
          evaluarteVolver: t("evaluarte.volver", { materia: materia.titulo }),
          ariaLabel: t("evaluarte.titulo"),
          dataAmbito: materia.ambito,
          dataMateria: materia.id,
          dataAntes: materia.ambito !== materia.carrera ? materia.carrera : undefined,
          dataCamino: materia.carrera,
          dataVersion: materia.version,
          dataFaltaTitulo: regla?.clases ? textoTramo(t, "evaluarte.tramo.falta", regla.clases) : t("evaluarte.regla.falta"),
          evaluarteIntro: t("evaluarte.intro"),
          cobModo: cob.modo === "sin-clases" && vista("evaluarte-2", { evaluarteSinClases: t("evaluarte.sinClases") }),
          conRegla:
            conRegla &&
            regla &&
            vista("evaluarte-3", {
              reglaClases: regla.clases
                ? textoTramo(t, "evaluarte.tramo.titulo", regla.clases)
                : t("evaluarte.regla.titulo"),
              evaluarteReglaIntro: t("evaluarte.regla.intro"),
              reglaVerdaderoFalso:
                regla.verdaderoFalso &&
                vf &&
                vista("evaluarte-4", { evaluarteReglaVf: t("evaluarte.regla.vf", { requisito: requisitoVf }) }),
              reglaParesLength:
                regla.pares.length > 0 && vista("evaluarte-5", { evaluarteReglaCasos: t("evaluarte.regla.casos") }),
              reglaClases4:
                regla.clases &&
                fuera.some((c) => !esProfunda(c)) &&
                vista("evaluarte-6", {
                  textoTramo: textoTramo(t, "evaluarte.tramo.nota", regla.clases),
                  fueraSome: fuera.some(esProfunda) && ` ${t("profundizar.noCuentan")}`,
                }),
              evaluarteReglaNota: t("evaluarte.regla.nota"),
              href: hrefVf,
              evaluarteReglaFaltaVf: t("evaluarte.regla.faltaVf"),
              evaluarteReglaFaltaCasos: t("evaluarte.regla.faltaCasos"),
            }),
          cobModo12:
            cob.modo === "parcial" &&
            vista("evaluarte-7", {
              evaluarteParcialTitulo: t("evaluarte.parcial.titulo"),
              evaluarteParcialClases: t("evaluarte.parcial.clases", {
                n: cob.publicadas.length,
                clases: textoTramo(t, "evaluarte.tramo.nombre", cob.cubiertas),
                escritas: textoTramo(t, "evaluarte.tramo.nombre", cob.publicadas),
              }),
              vfParcial:
                vfParcial &&
                vfParcial.n > 0 &&
                vista("evaluarte-8", {
                  evaluarteParcialFuera: t("evaluarte.parcial.fuera"),
                  cobNombresFueraMap: cob.nombresFuera.map((n) => vista("evaluarte-9", { n: n })),
                  evaluarteParcialAprobar: t("evaluarte.parcial.aprobar"),
                }),
            }),
          vf:
            vf &&
            vista("evaluarte-10", {
              dataRequisito: requisitoVf,
              evaluarteVfTitulo: t("evaluarte.vf.titulo"),
              evaluarteVfFormato: t("evaluarte.vf.formato"),
              vfParcial:
                vfParcial && vfParcial.n > 0
                  ? vista("evaluarte-11", {
                      evaluarteVfIntroParcial: t("evaluarte.vf.introParcial", {
                        n: vfParcial.n,
                        requisito: vfParcial.requisito,
                      }),
                      href: hrefVf,
                      evaluarteVfIr: t("evaluarte.vf.ir"),
                      valor: " ",
                      href4: `${hrefVf}?completa`,
                      vfParcialCompleta: t("vf.parcial.completa"),
                    })
                  : vista("evaluarte-12", {
                      evaluarteVfIntro: t("evaluarte.vf.intro", { n: vf.total, requisito: requisitoVf }),
                      href: vfParcial ? `${hrefVf}?completa` : hrefVf,
                      evaluarteVfIr: t("evaluarte.vf.ir"),
                    }),
            }),
          casos:
            casos &&
            vista("evaluarte-13", {
              evaluarteCasosTitulo: t("evaluarte.casos.titulo"),
              evaluarteCasosIntro: t("evaluarte.casos.intro"),
              cobModo:
                cob.modo === "parcial" && regla?.fuera?.length
                  ? vista("evaluarte-14", {
                      evaluarteCasosFuera: t("evaluarte.casos.fuera", {
                        lista: enLista(
                          idioma,
                          regla.fuera.map((i) => nombreLimpio(titulosCriterios[i] ?? String(i + 1))),
                        ),
                      }),
                    })
                  : null,
              casosIdioma: casos.idioma !== idioma && vista("evaluarte-15", { sinTraducir: sinTraducir(casos.idioma) }),
              evaluarteCasosSinJs: t("evaluarte.casos.sinJs"),
              casosBloquesMap: casos.bloques.map((b) =>
                b.tipo === "md"
                  ? vista("evaluarte-16", { Md: Md(contexto, { html: b.html, idioma: casos.idioma, pagina: idioma }, {}) })
                  : vista("evaluarte-17", {
                      dataCaso: b.id,
                      id: `caso-${b.id}`,
                      bTitulo: b.titulo,
                      bDe: b.de
                        ? t("evaluarte.casos.variante", { caso: b.de })
                        : b.variante
                          ? t("evaluarte.casos.tieneVariante", { variante: b.variante })
                          : "",
                      Md: Md(contexto, { html: b.enunciado, idioma: casos.idioma, pagina: idioma }, {}),
                      dataConfianza: b.id,
                      evaluarteCasosConfianza: t("evaluarte.casos.confianza"),
                      ArrayFrom: Array.from({ length: b.preguntas }, (_, q) =>
                        vista("evaluarte-18", {
                          ariaLabel: t("evaluarte.casos.pregunta", { n: q + 1 }),
                          evaluarteCasosPregunta: t("evaluarte.casos.pregunta", { n: q + 1 }),
                          valor: [1, 2, 3, 4, 5].map((v) => vista("evaluarte-19", { name: `${b.id}-${q}`, value: v, v: v })),
                        }),
                      ),
                      dataRevelar: b.id,
                      evaluarteCasosRevelar: t("evaluarte.casos.revelar"),
                      dataEstadoCaso: b.id,
                      dataComparar: b.id,
                      ariaLabel: t("evaluarte.casos.comparar"),
                      evaluarteCasosComparar: t("evaluarte.casos.comparar"),
                      Md14: Md(contexto, { html: b.comparar, idioma: casos.idioma, pagina: idioma }, {}),
                    }),
              ),
            }),
          lista:
            lista &&
            vista("evaluarte-20", {
              evaluarteListaTitulo: t("evaluarte.lista.titulo"),
              evaluarteListaIntro: t("evaluarte.lista.intro"),
              evaluarteListaCaso: t("evaluarte.lista.caso"),
              soloCasosLength:
                soloCasos.length > 0 && vista("evaluarte-21", { evaluarteListaElegir: t("evaluarte.lista.elegir") }),
              soloCasosMap: soloCasos.map((c) =>
                vista("evaluarte-22", {
                  value: c.id,
                  cTipo:
                    c.tipo === "caso" && c.de
                      ? t("evaluarte.lista.opcionVariante", { caso: c.id, de: c.de })
                      : t("evaluarte.lista.opcionCaso", { caso: c.id }),
                }),
              ),
              evaluarteListaPractica: t("evaluarte.lista.practica"),
              Md: Md(contexto, { html: lista.html, idioma: lista.idioma, pagina: idioma }, {}),
              evaluarteListaMarcadas: t("evaluarte.lista.marcadas", { n: 0, total: lista.casillas }),
              evaluarteListaGuardar: t("evaluarte.lista.guardar"),
              evaluarteListaVaciar: t("evaluarte.lista.vaciar"),
              evaluarteListaCriterio: t("evaluarte.lista.criterio"),
              evaluarteListaNivelTitulo: t("evaluarte.lista.nivel.titulo"),
              evaluarteListaConfianza: t("evaluarte.lista.confianza"),
              evaluarteListaIntentos: t("evaluarte.lista.intentos"),
            }),
          examinador:
            examinador &&
            vista("evaluarte-23", {
              evaluarteExaminadorTitulo: t("evaluarte.examinador.titulo"),
              evaluarteExaminadorInstrucciones: t("evaluarte.examinador.instrucciones"),
              examinadorIdioma:
                examinador.idioma !== idioma && vista("evaluarte-24", { sinTraducir: sinTraducir(examinador.idioma) }),
              evaluarteExaminadorRotulo: t("evaluarte.examinador.rotulo"),
              ariaLabel: t("evaluarte.examinador.rotulo"),
              lang: examinador.idioma !== idioma ? examinador.idioma : undefined,
              examinadorTexto: examinador.texto,
              evaluarteExaminadorCopiar: t("evaluarte.examinador.copiar"),
            }),
          jsonEnScript: jsonEnScript(enPagina),
        }),
      },
    ),
  });
}
