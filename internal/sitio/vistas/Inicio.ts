import { vista, elemento } from "../modelo";

import { REPO_APP } from "../../../tools/pie.mjs";
import Pagina from "./Pagina";
import { idiomas, parametroIdioma, prefijo, urlEn } from "../../../site/src/lib/contenido";
import { planesDeCarreras, clasesDelPlan, ejemploCompartido } from "../../../site/src/lib/indice";
import { visibles } from "../../../site/src/lib/niveles";
import ProfundizarElegido from "./ProfundizarElegido";
import { traductor } from "../traductor";
import { agruparPorVertical } from "../../../tools/verticales.mjs";
import {
  cursos,
  textosDe,
  tieneLecciones,
  catalogoDelCurso,
  textoDePortada,
  urlCurso,
} from "../../../site/src/lib/capsulas";

export function getStaticPaths() {
  return idiomas().map((idioma) => ({ params: { idioma: parametroIdioma(idioma) }, propiedades: { idioma } }));
}
export default function producir(contexto, propiedades, slots = {}) {
  const { idioma } = propiedades as { idioma: string };
  const t = traductor(idioma);
  const ir = urlEn(idioma);
  const planes = planesDeCarreras(idioma);
  const ejemplo = ejemploCompartido(planes, idioma);
  const grupos = agruparPorVertical(planes);
  const conTitulo = grupos.length > 1 || grupos[0]?.id !== null;
  const HCarrera = elemento(conTitulo ? "h5" : "h4");
  const todos = cursos(idioma);
  const colecciones = (["atajos", "capsulas"] as const)
    .map((id) => ({
      id,
      temas: todos
        .filter((c) => c.coleccion === id)
        .map((c) => ({
          titulo: c.titulo,
          texto: id === "atajos" ? textoDePortada(c, idioma) : undefined,
          borrador: c.borrador,
          href: urlCurso(idioma, c),
          partes: tieneLecciones(c) && textosDe(c, idioma)("atajos.partes", { n: catalogoDelCurso(c, idioma).length }),
          lecturas: catalogoDelCurso(c, idioma),
        })),
    }))
    .filter(({ temas }) => temas.length);
  return vista("Inicio", {
    Pagina: Pagina(
      contexto,
      {
        titulo: t("portada.h1"),
        tituloPestana: t("portada.titulo"),
        idioma: idioma,
        descripcion: t("portada.bajada"),
        cabecera: false,
        sinVecinas: true,
      },
      {
        default: vista("Inicio-1", {
          portadaH1: t("portada.h1"),
          portadaBajada: t("portada.bajada"),
          portadaVerOferta: t("portada.verOferta"),
          portadaRitmo: t("portada.ritmo"),
          portadaAbierto: t("portada.abierto"),
          portadaComoTitulo: t("portada.como.titulo"),
          portadaComoTexto: t("portada.como.texto"),
          valor: ["intento", "contraste", "practica", "repaso"].map((paso) =>
            vista("Inicio-2", { t: t(`portada.como.${paso}`) }),
          ),
          href: t("portada.como.url"),
          barraAcerca: t("barra.acerca"),
          href10: t("portada.como.urlDatos"),
          portadaComoDatos: t("portada.como.datos"),
          portadaOferta: t("portada.oferta"),
          href13: `${prefijo(idioma)}/explorar/`,
          portadaExplorar: t("portada.explorar"),
          portadaCarrerasTitulo: t("portada.carreras.titulo"),
          portadaCarrerasTexto: t("portada.carreras.texto"),
          gruposMap: grupos.map((g) =>
            vista("Inicio-3", {
              id: conTitulo ? `area-${g.id ?? "otras"}` : undefined,
              conTitulo: conTitulo && vista("Inicio-4", { gNombre: g.nombre ?? t("portada.carreras.otras") }),
              gCarrerasMap: g.carreras.map((c) => {
                const todas = clasesDelPlan(c, idioma);
                const aLaVista = visibles(todas);
                const versiones =
                  aLaVista.length === todas.length
                    ? [{ clase: undefined, clases: todas }]
                    : [
                        { clase: "con-profundizar", clases: todas },
                        { clase: "sin-profundizar", clases: aLaVista },
                      ];
                return vista("Inicio-5", {
                  id: versiones.length > 1 ? `camino-${c.id}` : undefined,
                  HCarrera: HCarrera(
                    contexto,
                    { class: "tarjeta-titulo" },
                    { default: vista("Inicio-6", { href: ir(c), cTitulo: c.titulo }) },
                  ),
                  versionesLength:
                    versiones.length > 1 &&
                    vista("Inicio-7", {
                      ProfundizarElegido: ProfundizarElegido(contexto, { camino: c.id, en: `camino-${c.id}` }, {}),
                    }),
                  versionesMap: versiones.map(({ clase, clases }) =>
                    clases.length
                      ? vista("Inicio-8", {
                          class: clase,
                          portadaCarrerasDisponibles: t("portada.carreras.disponibles", { n: clases.length }),
                          class2: clase,
                          href: (aLaVista[0] ?? clases[0]).href,
                          ariaLabel: t("portada.primeraClase", { tema: c.titulo }),
                          portadaClase: t("portada.clase"),
                        })
                      : vista("Inicio-9", {
                          class: clase,
                          t: t(clase ? "profundizar.caminoOculto" : "portada.carreras.sinClases"),
                        }),
                  ),
                });
              }),
            }),
          ),
          coleccionesMap: colecciones.map(({ id, temas }) =>
            vista("Inicio-10", {
              id: id,
              ariaLabelledby: `${id}-titulo`,
              id2: `${id}-titulo`,
              t: t(`portada.${id}.titulo`),
              t4: t(`portada.${id}.texto`),
              temasMap: temas.map(({ titulo, texto, borrador, href, lecturas, partes }) =>
                vista("Inicio-11", {
                  href: href,
                  titulo: titulo,
                  texto: texto && vista("Inicio-12", { texto: texto }),
                  lecturasLength:
                    lecturas.length > 0 &&
                    vista("Inicio-13", {
                      borrador: borrador && vista("Inicio-14", { atajosBorrador: t("atajos.borrador") }),
                      partes:
                        partes ||
                        t(id === "atajos" ? "portada.atajos.duracion" : "portada.duracion", {
                          n: lecturas.length,
                          min: lecturas.reduce((s, l) => s + l.minutos, 0),
                        }),
                      href: lecturas[0].href,
                      ariaLabel: t(id === "atajos" ? "portada.atajos.inicio" : "portada.primeraCapsula", { tema: titulo }),
                      t: t(id === "atajos" ? "portada.atajos.empezar" : "portada.capsula"),
                    }),
                }),
              ),
              id6: id === "atajos" && vista("Inicio-15", { href: `${prefijo(idioma)}/atajos/`, atajosVer: t("atajos.ver") }),
            }),
          ),
          portadaAportarTitulo: t("portada.aportar.titulo"),
          portadaAportarTexto: t("portada.aportar.texto"),
          valor21: (["base", "planes", "sitio"] as const).map((paso, i) =>
            vista("Inicio-16", {
              i: i > 0 && vista("Inicio-17", { t: t(i === 1 ? "portada.aportar.compartir" : "portada.aportar.armar") }),
              paso: paso === "base" && vista("Inicio-18", {}),
              paso2: paso === "planes" && vista("Inicio-19", {}),
              paso3: paso === "sitio" && vista("Inicio-20", {}),
              t: t(`portada.aportar.${paso}`),
              paso5:
                paso === "base" && ejemplo
                  ? t("portada.aportar.baseEjemplo", { clase: ejemplo.titulo })
                  : t(`portada.aportar.${paso}Detalle`),
            }),
          ),
          pieContribuir: t("pie.contribuir"),
          portadaAportarEjemplo: t("portada.aportar.ejemplo"),
          portadaAportarLicencias: t("portada.aportar.licencias"),
          portadaAportarAntes: t("portada.aportar.antes"),
          portadaAportarConfusa: t("portada.aportar.confusa"),
          portadaAportarDespues: t("portada.aportar.despues"),
          portadaAportarClara: t("portada.aportar.clara"),
          ejemplo:
            ejemplo &&
            vista("Inicio-21", {
              href: ejemplo.href,
              portadaAportarMaterial: t("portada.aportar.material", { clase: ejemplo.titulo }),
            }),
          href30: `https://github.com/${REPO_APP}`,
          portadaAportarCodigo: t("portada.aportar.codigo"),
          href32: `https://github.com/pathsto/.github/blob/main/CONTRIBUTING.md#${idioma === "es" ? "español" : "english"}`,
          portadaAportarGuia: t("portada.aportar.guia"),
          href34: t("portada.aportar.url"),
          portadaAportarMas: t("portada.aportar.mas"),
          portadaFuentes: t("portada.fuentes"),
        }),
      },
    ),
  });
}
