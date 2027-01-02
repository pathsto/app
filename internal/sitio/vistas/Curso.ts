import { vista, elemento } from "../modelo";

// La página de un curso en cápsulas (docs/capsulas.md): qué es, por dónde seguir y sus unidades en orden, cada una
// plegada con sus cápsulas. Sale de capsulas.json e INICIO.md del repo del curso. El navegador cambia «Empezar» por la
// primera cápsula sin leer, cuenta las leídas de cada unidad y, si hoy toca repasar, lleva a la página de repaso. En un
// atajo, el plan son filas con los enlaces a cada sección, y se retoma en la sección donde se dejó (lib/lugar.ts).
import Pagina from "./Pagina";
import Md from "./Md";

import { idiomas, mdLinea, parametroIdioma, prefijo } from "../../../site/src/lib/contenido";
import { SECCIONES } from "../../../site/src/lib/lugar";
import { enElRapido, minutosDelPlan, partesDelPlan } from "../../../site/src/lib/plan-atajo";
import { redondear } from "../../../site/src/lib/recorrido";
import Fila from "./FilaAtajo";
import ElegirRecorrido from "./ElegirRecorrido";
import RecorridoElegido from "./RecorridoElegido";
import {
  textosDe,
  cursos,
  leccionesDe,
  tieneLecciones,
  conMaterial,
  escritas,
  inicio,
  recursos,
  urlCurso,
  ancla,
  idCapsula,
  tipoDe,
  catalogoDelCurso,
  repasoDe,
  type Curso,
} from "../../../site/src/lib/capsulas";

export function getStaticPaths() {
  return idiomas().flatMap((idioma) =>
    cursos(idioma).map((curso) => ({
      params: { idioma: parametroIdioma(idioma), coleccion: curso.coleccion, curso: curso.id },
      propiedades: { curso, idioma },
    })),
  );
}
export default function producir(contexto, propiedades, slots = {}) {
  const { curso, idioma } = propiedades as { curso: Curso; idioma: string };
  const t = textosDe(curso, idioma);
  const atajo = curso.coleccion === "atajos";
  const Principal = elemento(atajo ? "div" : "");
  const presentacion = inicio(curso, idioma);
  // INICIO.md enlaza #etapas en los dos idiomas (tools/lecciones.mjs lo valida): no depende del título.
  const anclaPlan = curso.etapas ? "etapas" : "unidades-titulo";
  const fuentes = atajo ? [...recursos(curso, idioma).values()] : [];
  const catalogo = catalogoDelCurso(curso, idioma);
  const tiempos = catalogo.map((c) => c.minutos);
  // En un atajo con lecciones: qué hace falta para terminar, los cierres a elección y cuánto lleva.
  const partes = curso.etapas ? partesDelPlan(curso) : undefined;
  const deParte = (id: string) => partes?.find((p) => p.id === id);
  const obligatoria = (id: string) => !deParte(id)?.optativa && !deParte(id)?.grupo;
  const obligatorias = (u: string) => catalogo.filter((c) => c.id.startsWith(`${u}/`) && obligatoria(c.id)).length;
  const primera = catalogo.find((c) => obligatoria(c.id)) ?? catalogo[0];
  const cierres = [...new Set(partes?.flatMap((p) => p.grupo ?? []))].map((grupo) => ({
    grupo,
    suyas: curso.unidades.flatMap((u) => u.capsulas.filter((k) => k.grupo === grupo).map((k) => ({ u, k }))),
  }));
  /** En el rápido no hay que elegir: le toca uno solo. */
  const unSolo = (grupo: string) => partes!.filter((p) => p.grupo === grupo && p.rapida).length === 1;
  /** «Ver los otros cierres»: en el rápido se ofrecen los suyos, que pueden ser menos. */
  const verOtras = (grupo: string, total: number) => {
    const n = partes!.filter((p) => p.grupo === grupo && p.rapida).length;
    const [completo, rapido] = [total, n > 1 ? n : total].map((x) => t("lecciones.otras", { n: x - 1 }));
    return completo === rapido
      ? [{ texto: completo }]
      : [
          { texto: completo, class: "solo-completo" },
          { texto: rapido, class: "solo-rapido" },
        ];
  };
  const minutos = partes && minutosDelPlan(partes);
  const rapidas = partes?.filter((p) => p.rapida) ?? [];
  const minutosRapido = rapidas.length > 0 && minutosDelPlan(enElRapido(partes!)).paraTerminar;
  /** Un texto en singular y en plural, para que el navegador ponga el número. */
  const cuantas = (clave: string) => ({ one: t(clave, { n: 1 }), other: t(clave, { n: "{n}" }) });
  const conTiempo = (clave: string, min: number) =>
    min < 60
      ? t(`lecciones.${clave}.minutos`, { n: redondear(min) })
      : t(`lecciones.${clave}.horas`, { n: Math.round(min / 60) });
  const conPreguntas = (id: string) => !catalogo.find((c) => c.id === id)?.sinPreguntas;
  const cantidad = t("capsulas.cuenta", { n: catalogo.length });
  const resumen = tieneLecciones(curso)
    ? t("atajos.partes", { n: catalogo.length })
    : !curso.individual && Math.max(...tiempos) - Math.min(...tiempos) === 1
      ? t("atajos.duracion", { cantidad, min: Math.min(...tiempos), max: Math.max(...tiempos) })
      : presentacion?.resumen || cantidad;
  const migas = atajo
    ? [{ texto: t("atajos.titulo"), href: `${prefijo(idioma)}/atajos/` }, { texto: curso.titulo }]
    : undefined;
  const datos = {
    secciones: atajo ? Object.fromEntries(SECCIONES.map((s) => [s, t(`atajos.secciones.${s}`)])) : undefined,
    curso: curso.id,
    repaso: repasoDe(curso),
    repasar: cuantas("capsulas.repasar"),
    ...(rapidas.length && {
      faltan: cuantas("recorridos.faltan"),
      masHechas: cuantas("recorridos.masHechas"),
      delRapido: t("recorridos.hechas", { n: "{n}", total: "{total}" }),
    }),
    catalogo: catalogo.map(({ id, titulo, href, sinPreguntas }) => ({ id, titulo, href, sinPreguntas, ...deParte(id) })),
    elegir: partes && t("lecciones.elegir"),
    seguir: atajo
      ? t("atajos.seguir", { titulo: "{titulo}", seccion: "{seccion}" })
      : t("capsulas.seguir", { titulo: "{titulo}" }),
    terminado: t("capsulas.terminado"),
    leidas: t("capsulas.leidas", { n: "{n}", total: "{total}" }),
  };
  return vista("Curso", {
    Pagina: Pagina(
      contexto,
      {
        titulo: curso.titulo,
        idioma: idioma,
        descripcion: curso.descripcion,
        cabecera: "hero",
        migas: migas,
        rotulo: t(atajo ? "atajos.rotulo" : "capsulas.rotuloCurso"),
      },
      {
        bajada: vista("Curso-1", {
          rapidasLength:
            rapidas.length > 0 &&
            vista("Curso-2", { RecorridoElegido: RecorridoElegido(contexto, { curso: curso.id }, {}) }),
          cursoDescripcion: curso.descripcion && vista("Curso-3", { cursoDescripcion: curso.descripcion }),
          atajo: atajo
            ? vista("Curso-4", {
                cursoBorrador: curso.borrador && vista("Curso-5", { atajosBorrador: t("atajos.borrador") }),
                minutos: minutos
                  ? vista("Curso-6", {
                      conTiempo: conTiempo("tiempo", minutos.paraTerminar),
                      cierresLength: cierres.length > 0 && t("lecciones.conCierre", { n: cierres.length }),
                      minutosOptativas: minutos.optativas > 0 && ` ${conTiempo("ademas", minutos.optativas)}`,
                      minutosRapido:
                        minutosRapido &&
                        vista("Curso-7", {
                          recorridosNombre: t("recorridos.nombre"),
                          t: t(minutosRapido < 60 ? "recorridos.minutos" : "recorridos.horas", {
                            n: minutosRapido < 60 ? redondear(minutosRapido) : Math.round(minutosRapido / 60),
                          }),
                        }),
                      cursoNota_tiempo: curso.nota_tiempo && ` ${curso.nota_tiempo}`,
                    })
                  : resumen,
              })
            : vista("Curso-8", {
                capsulasResumen: t("capsulas.resumen", { n: curso.unidades.length }),
                capsulasPublicadas: t("capsulas.publicadas", { n: catalogo.length }),
              }),
          partes:
            partes &&
            vista("Curso-9", {
              leccionesTerminaste: t("lecciones.terminaste"),
              rapidasLength: rapidas.length > 0 && vista("Curso-10", { recorridosTerminaste: t("recorridos.terminaste") }),
              leccionesSiQueres: t("lecciones.siQueres"),
              cierresMap: cierres.map(({ grupo, suyas }) =>
                vista("Curso-11", {
                  dataQuedan: grupo,
                  href: `#eleccion-${grupo}`,
                  leccionesIrOtras: t("lecciones.irOtras", { n: suyas.length - 1 }),
                }),
              ),
              valor: minutos!.optativas > 0 && vista("Curso-12", { leccionesIrOptativas: t("lecciones.irOptativas") }),
            }),
          rapidasLength4:
            rapidas.length > 0 &&
            vista("Curso-13", {
              recorridosYaCompleto: t("recorridos.yaCompleto"),
              recorridosAlCompleto: t("recorridos.alCompleto"),
            }),
          primera:
            primera &&
            vista("Curso-14", {
              href: primera.href,
              capsulasEmpezar: t("capsulas.empezar"),
              partes: partes && vista("Curso-15", { leccionesVolver: t("lecciones.volver") }),
              cierresMap: cierres.map(({ grupo, suyas }) =>
                vista("Curso-16", {
                  href: `#eleccion-${grupo}`,
                  dataOtras: grupo,
                  verOtras: verOtras(grupo, suyas.length).map((x) => vista("Curso-17", { class: x.class, xTexto: x.texto })),
                }),
              ),
              href4: `${urlCurso(idioma, curso)}repaso/`,
            }),
        }),
        default: vista("Curso-18", {
          JSONStringify: JSON.stringify(datos),
          clases: { "atajo-plan": atajo },
          dataAtajo: atajo ? true : undefined,
          Principal: Principal(
            contexto,
            { class: "atajo-principal" },
            {
              default: vista("Curso-19", {
                presentacion:
                  presentacion &&
                  vista("Curso-20", {
                    Md: Md(
                      contexto,
                      { html: presentacion.html, idioma: presentacion.idioma, pagina: idioma, class: "lectura" },
                      {},
                    ),
                  }),
                rapidasLength:
                  rapidas.length > 0 &&
                  vista("Curso-21", {
                    ElegirRecorrido: ElegirRecorrido(contexto, { curso: curso, idioma: idioma, partes: partes! }, {}),
                  }),
                ariaLabelledby: anclaPlan,
                id: anclaPlan,
                tabindex: curso.etapas ? "-1" : undefined,
                capsulasUnidades: t("capsulas.unidades"),
                rapidasLength6:
                  rapidas.length > 0 &&
                  vista("Curso-22", {
                    dataSoloRapido: t("recorridos.soloRapido"),
                    recorridosVerTodas: t("recorridos.verTodas", { n: catalogo.length }),
                  }),
                rapidasLength7: rapidas.length > 0 && vista("Curso-23", {}),
                valor: !atajo && vista("Curso-24", { capsulasUnidadesBajada: t("capsulas.unidadesBajada") }),
                atajo:
                  atajo &&
                  !curso.etapas &&
                  curso.unidades.length === 1 &&
                  !presentacion?.tieneIndice &&
                  vista("Curso-25", { atajosOrden: t("atajos.orden") }),
                cursoUnidadesMap: curso.unidades.map((u) => {
                  const hay = escritas(u).length > 0;
                  if (atajo) {
                    const lecciones = hay ? leccionesDe(curso, u, idioma) : null;
                    // Las de un grupo van juntas, después de todas las etapas.
                    const suyas = u.capsulas.filter((k) => !k.grupo);
                    return (
                      suyas.length > 0 &&
                      vista("Curso-26", {
                        ariaLabelledby: `unidad-${u.id}`,
                        dataFuera: rapidas.length > 0 && !suyas.some((k) => k.leccion?.rapida) ? "" : undefined,
                        id: `unidad-${u.id}`,
                        capsulasUnidad: t("capsulas.unidad", { n: u.numero }),
                        hay: hay ? vista("Curso-27", { href: urlCurso(idioma, curso, u.id), uTitulo: u.titulo }) : u.titulo,
                        dataUnidadLeidas: hay ? u.id : undefined,
                        hay6: hay
                          ? obligatorias(u.id) > 0 && t("capsulas.leidas", { n: 0, total: obligatorias(u.id) })
                          : t("capsulas.planificada"),
                        suyasMap: suyas.map((k) => {
                          return k.carpeta
                            ? vista("Curso-28", {
                                Fila: Fila(
                                  contexto,
                                  {
                                    curso: curso,
                                    unidad: u,
                                    parte: k,
                                    idioma: idioma,
                                    lecciones: lecciones,
                                    conPreguntas: conPreguntas(idCapsula(u, k)),
                                  },
                                  {},
                                ),
                              })
                            : vista("Curso-29", {
                                kNumero: k.numero,
                                kTitulo: k.titulo,
                                capsulasPlanificada: t("capsulas.planificada"),
                              });
                        }),
                      })
                    );
                  }
                  if (!hay) {
                    return vista("Curso-30", {
                      capsulasUnidad: t("capsulas.unidad", { n: u.numero }),
                      uTitulo: u.titulo,
                      capsulasPlanificada: t("capsulas.planificada"),
                    });
                  }
                  return vista("Curso-31", {
                    open: u.numero === (conMaterial(curso)[0]?.numero ?? 1),
                    capsulasUnidad: t("capsulas.unidad", { n: u.numero }),
                    uTitulo: u.titulo,
                    dataUnidadLeidas: u.id,
                    capsulasCuenta: t("capsulas.cuenta", { n: escritas(u).length }),
                    uCapsulasMap: u.capsulas.map((k) =>
                      vista("Curso-32", {
                        clases: { planificada: !k.carpeta, integracion: tipoDe(k) === "integracion" },
                        dataId: k.carpeta ? idCapsula(u, k) : undefined,
                        kCarpeta: k.carpeta
                          ? vista("Curso-33", {
                              href: `${urlCurso(idioma, curso, u.id)}#${ancla(k.numero)}`,
                              kTitulo: k.titulo,
                            })
                          : vista("Curso-34", { kTitulo: k.titulo }),
                        tipoDe:
                          tipoDe(k) === "integracion" &&
                          vista("Curso-35", { capsulasIntegracion: t("capsulas.integracion") }),
                        valor: !k.carpeta && vista("Curso-36", { capsulasPlanificada: t("capsulas.planificada") }),
                      }),
                    ),
                  });
                }),
                cierresMap: cierres.map(({ grupo, suyas }) =>
                  vista("Curso-37", {
                    dataEleccion: grupo,
                    ariaLabelledby: `eleccion-${grupo}`,
                    id: `eleccion-${grupo}`,
                    unSolo: unSolo(grupo)
                      ? vista("Curso-38", {
                          leccionesElegir: t("lecciones.elegir"),
                          recorridosCierre: t("recorridos.cierre"),
                        })
                      : t("lecciones.elegir"),
                    class: `gufa-nota ${unSolo(grupo) ? "solo-completo" : ""}`,
                    leccionesElegirNota: t("lecciones.elegirNota"),
                    suyasMap: suyas.map(({ u, k }) =>
                      vista("Curso-39", {
                        Fila: Fila(
                          contexto,
                          {
                            curso: curso,
                            unidad: u,
                            parte: k,
                            idioma: idioma,
                            lecciones: leccionesDe(curso, u, idioma),
                            conPreguntas: conPreguntas(idCapsula(u, k)),
                          },
                          {},
                        ),
                      }),
                    ),
                  }),
                ),
              }),
            },
          ),
          fuentesLength:
            fuentes.length > 0 &&
            vista("Curso-40", {
              capsulasFuentes: t("capsulas.fuentes"),
              fuentesMap: fuentes.map((r) =>
                vista("Curso-41", {
                  href: r.url,
                  hreflang: r.idioma,
                  rTitulo: r.titulo ?? r.url,
                  rAutor: r.autor,
                  mdLinea: mdLinea(r.por_que),
                }),
              ),
            }),
        }),
      },
    ),
  });
}
