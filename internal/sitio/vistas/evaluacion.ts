import { vista } from "../modelo";

// El verdadero o falso de una materia (evaluacion.verdadero_falso en materia.json). La página trae todo el banco; el
// navegador sortea cada intento, lo corrige y muestra las explicaciones (ver lib/verdadero-falso-cliente.ts).
import Pagina from "./Pagina";
import AvisoIdioma from "./AvisoIdioma";
import {
  idiomas,
  parametroIdioma,
  urlEn,
  todasLasMaterias,
  verdaderoFalso,
  estadoEvaluacion,
  md,
  mdLinea,
  nombreDeIdioma,
  numero,
  coberturaDe,
  reglaEvaluacion,
  terminadosDe,
  loQueMideLaPrueba,
  type Materia,
} from "../../../site/src/lib/contenido";
import { conPractica, pruebaParcial } from "../../../site/src/lib/cobertura";
import { traductor } from "../traductor";
import { enPuntos, partesRegla, textoRequisito } from "../../../site/src/lib/verdadero-falso";
import { sinRepetirRegla } from "../../../site/src/lib/evaluacion-en-pagina";
import { jsonEnScript } from "../../../site/src/lib/json-en-script";
import { criterioDe } from "../../../tools/verdadero-falso.mjs";

export function getStaticPaths() {
  return idiomas().flatMap((idioma) =>
    todasLasMaterias(idioma)
      .filter((m) => m.evaluacion?.verdadero_falso)
      .map((m) => ({
        params: { idioma: parametroIdioma(idioma), carrera: m.carrera, materia: m.id },
        propiedades: { materia: m, idioma },
      })),
  );
}
export default function producir(contexto, propiedades, slots = {}) {
  const { materia, idioma } = propiedades as { materia: Materia; idioma: string };
  const t = traductor(idioma);
  const vf = verdaderoFalso(materia, idioma)!;
  const otro = vf.idioma !== idioma;
  const volver = urlEn(idioma)(materia.carrera, "tramos", materia.id, "evaluarte");
  const requisito = textoRequisito(t, vf);
  const [destacado, explicacion] = partesRegla(t, "vf.reglas.aprueba", vf);
  // Lo que todavía no se enseñó (ver lib/cobertura.ts): una parcial pregunta solo lo demás, con el puntaje en proporción.
  const cob = coberturaDe(materia, idioma);
  const practica = conPractica(cob);
  const parcial = pruebaParcial(
    vf,
    vf.criterios
      .filter((c) => !cob.vfFuera.includes(c.prefijo))
      .map((c) => vf.preguntas.filter((q) => criterioDe(q.id) === c.prefijo).length),
  );
  const requisitoParcial = textoRequisito(t, { ...parcial, minimoPorCriterio: vf.minimoPorCriterio });
  // Qué repasar de cada criterio si queda flojo: sus clases de materia.json, con link si la clase ya está escrita.
  const criterios = vf.criterios.map((c) => ({
    ...c,
    repasar: c.clases.flatMap((n) => {
      const clase = materia.clases.find((x) => x.numero === n);
      if (!clase) return [];
      return [
        {
          texto: t("vf.clase", { n, titulo: clase.titulo }),
          href: clase.carpeta ? urlEn(idioma)(materia.carrera, "tramos", materia.id, numero(clase)) : undefined,
        },
      ];
    }),
  }));
  const enPagina = sinRepetirRegla({
    regla: reglaEvaluacion(materia),
    tramos: terminadosDe(materia),
    midio: loQueMideLaPrueba(materia),
  });
  return vista("evaluacion", {
    Pagina: Pagina(
      contexto,
      {
        titulo: t("vf.titulo", { materia: materia.titulo }),
        idioma: idioma,
        descripcion: t("vf.descripcion", { materia: materia.titulo, criterios: criterios.map((c) => c.nombre).join("; ") }),
      },
      {
        default: vista("evaluacion-1", {
          dataAmbito: materia.ambito,
          dataMateria: materia.id,
          dataAntes: materia.ambito !== materia.carrera ? materia.carrera : undefined,
          dataVersion: materia.version,
          dataPorCriterio: vf.porCriterio,
          dataAprueba: vf.aprueba,
          dataMinimoPorCriterio: vf.minimoPorCriterio,
          dataRequisito: requisito,
          dataVolver: urlEn(idioma)(materia.carrera, "tramos", materia.id),
          dataEvaluarte: volver,
          dataFuera: practica ? JSON.stringify(cob.vfFuera) : undefined,
          dataApruebaParcial: practica ? parcial.aprueba : undefined,
          dataPorCriterioParcial: practica ? parcial.porCriterio : undefined,
          dataTotalParcial: practica ? parcial.total : undefined,
          dataRequisitoParcial: practica ? requisitoParcial : undefined,
          dataCriterios: JSON.stringify(criterios),
          href: volver,
          vfVolver: t("vf.volver", { materia: materia.titulo }),
          AvisoIdioma: AvisoIdioma(contexto, { estado: estadoEvaluacion(materia, idioma), idioma: idioma }, {}),
          vfReglasSorteo: t("vf.reglas.sorteo", { n: vf.total, por: vf.porCriterio }),
          vfReglasPuntaje: t("vf.reglas.puntaje"),
          destacado: destacado,
          explicacion: explicacion,
          vfReglasDespues: t("vf.reglas.despues"),
          vfReglasValidarte: t("vf.reglas.validarte"),
          cobModo: cob.modo === "sin-clases" && vista("evaluacion-2", { vfSinClases: t("vf.sinClases") }),
          vfSinJs: t("vf.sinJs"),
          vfPorCriterio: t("vf.porCriterio"),
          vfCriterio: t("vf.criterio"),
          vfPuntos: t("vf.puntos"),
          vfRepasar: t("vf.repasar"),
          vfRepasarNota: t("vf.repasarNota", { puntosMin: enPuntos(t, vf.minimoPorCriterio) }),
          vfOtro: t("vf.otro"),
          otro:
            otro &&
            vista("evaluacion-3", {
              idiomaSinTraducir: t("idioma.sinTraducir", { original: nombreDeIdioma(vf.idioma, idioma) }),
            }),
          lang: otro ? vf.idioma : undefined,
          vfPreguntasMap: vf.preguntas.map((q) =>
            vista("evaluacion-4", {
              dataId: q.id,
              dataCriterio: criterioDe(q.id),
              dataCorrecta: q.correcta,
              dataClase: q.clase,
              lang: idioma,
              mdLinea: mdLinea(q.enunciado),
              valor: q.opciones!.map((o, k) => vista("evaluacion-5", { name: q.id, value: k, o: o })),
              lang7: idioma,
              md: md(q.explicacion),
            }),
          ),
          vfCorregir: t("vf.corregir"),
          vfOtro37: t("vf.otro"),
          jsonEnScript: jsonEnScript(enPagina),
        }),
      },
    ),
  });
}
