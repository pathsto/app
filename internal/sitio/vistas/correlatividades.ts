import { vista } from "../modelo";

import Pagina from "./Pagina";
import { idiomas, parametroIdioma, urlEn } from "../../../site/src/lib/contenido";
import { planesDeCarreras, type PlanDeCarrera } from "../../../site/src/lib/indice";
import { calcularGrafo, type Nodo } from "../../../site/src/lib/grafo";
import { esProfunda, visibles } from "../../../site/src/lib/niveles";
import { traductor } from "../traductor";
import { jsonEnScript } from "../../../site/src/lib/json-en-script";

export function getStaticPaths() {
  return idiomas().flatMap((idioma) =>
    planesDeCarreras(idioma).map((c) => ({
      params: { idioma: parametroIdioma(idioma), carrera: c.id },
      propiedades: { carrera: c, idioma },
    })),
  );
}
export default function producir(contexto, propiedades, slots = {}) {
  const { carrera, idioma } = propiedades as { carrera: PlanDeCarrera; idioma: string };
  const t = traductor(idioma);
  const ir = urlEn(idioma);
  const conMaterial = carrera.materias.filter((m) => m.conMaterial);
  const grafo = calcularGrafo(carrera, new Set(conMaterial.map((m) => m.id)), t("grafo.sinBloque"));
  const porId = new Map(grafo.nodos.map((n) => [n.id, n]));
  // Las materias comunes: id → repo de la base de donde salen.
  const comunes = new Map(carrera.materias.filter((m) => m.desde).map((m) => [m.id, m.desde!]));
  const pasos = grafo.filas.map((f) => f.paso);

  // Para el avance en el navegador: cada clase publicada y cuántos pasos tiene (lo dice el índice, sin abrir cada clase). Las
  // para profundizar van marcadas: si están ocultas en este camino, no cuentan (lib/niveles.ts).
  const avance = Object.fromEntries(
    conMaterial.map((m) => [
      m.id,
      {
        ambito: m.ambito,
        clasesEnPrograma: m.clases.length,
        ...(m.clases.some(esProfunda) ? { aLaVista: visibles(m.clases).length } : {}),
        clases: m.clases
          .filter((c) => c.carpeta)
          .map((c) => ({
            id: `${m.id}/${String(c.numero).padStart(2, "0")}`,
            pasos: c.pasos,
            ...(esProfunda(c) ? { profunda: true } : {}),
          })),
      },
    ]),
  );

  const href = (n: Nodo) => (n.conContenido ? ir(carrera, "tramos", n.id) : `#materia-${n.id}`);
  const titulo = (id: string) => porId.get(id)!.titulo;
  // Con los niveles prendidos, lo que ningún otro exige lleva su etiqueta, y el final no dice «todos los anteriores»: dice cuántos pide y,
  // al lector de pantalla, cuáles no. Los que pide están en la lista.
  const conNivel = (n: Nodo) => (n.conNiveles ? `${n.titulo} (${t(`correl.${n.conNiveles}`)})` : n.titulo);
  const noPide = grafo.nodos.filter((n) => n.conNiveles);
  const pideTodos = !noPide.length;
  const menos =
    noPide.length > 1
      ? t("correl.menosVarios", {
          lista: noPide
            .slice(0, -1)
            .map((n) => n.titulo)
            .join(", "),
          ultimo: noPide.at(-1)!.titulo,
        })
      : noPide[0]?.titulo;
  const etiqueta = (n: Nodo) =>
    n.final
      ? pideTodos
        ? t("correl.etiquetaFinal", { t: n.titulo })
        : t("correl.etiquetaFinalCon", { t: n.titulo, lista: menos, donde: t("correl.lista") })
      : t("correl.etiqueta", {
          t: conNivel(n),
          n: n.paso,
          estado: t(n.conContenido ? "correl.tienePrograma" : "correl.planificadaSin"),
        });
  // Habilita: lo que se abre al aprobarla; si no abre otra, el proyecto final. Una que no se exige no abre nada: en su lugar dice que se puede saltear.
  const habilita = (n: Nodo) =>
    n.conNiveles ? [] : n.habilita.length ? n.habilita : grafo.final && !n.final ? [grafo.final.id] : [];

  const LINEA = 15;
  const primerRenglon = (n: Nodo) => {
    const area = n.conContenido || n.final ? n.alto - 22 : n.alto;
    return n.y + area / 2 - ((n.renglones.length - 1) * LINEA) / 2 + 5;
  };
  return vista("correlatividades", {
    Pagina: Pagina(
      contexto,
      { titulo: t("correl.titulo"), idioma: idioma, descripcion: t("correl.descripcion", { carrera: carrera.titulo }) },
      {
        bajada: vista("correlatividades-1", { correlLead: t("correl.lead") }),
        default: vista("correlatividades-2", {
          dataCarrera: carrera.id,
          correlMapa: t("correl.mapa"),
          correlSrMapa: t("correl.srMapa", { n: grafo.nodos.length }),
          correlAyuda: t("correl.ayuda"),
          valor: " ",
          correlSaltar: t("correl.saltar"),
          ariaLabel: t("correl.referencias"),
          correlLeyCon: t("correl.leyCon"),
          correlLeySin: t("correl.leySin"),
          correlLeyFlecha: t("correl.leyFlecha"),
          grafoFlechasSome:
            grafo.flechas.some((e) => e.ayuda) && vista("correlatividades-3", { correlLeyAyuda: t("correl.leyAyuda") }),
          valor11:
            (pideTodos || grafo.juntas.length > 0) && vista("correlatividades-4", { correlLeyJunta: t("correl.leyJunta") }),
          viewBox: `0 0 ${grafo.ancho} ${grafo.alto}`,
          width: grafo.ancho,
          height: grafo.alto,
          grafoCarrilesMap: grafo.carriles.map((c, i) =>
            vista("correlatividades-5", {
              i: i % 2 === 0 && vista("correlatividades-6", { x: c.x, width: c.ancho, height: grafo.alto }),
              x: c.x + c.ancho / 2,
              y: c.renglones.length === 1 ? 36 : 28,
              cRenglonesMap: c.renglones.map((t, j) =>
                vista("correlatividades-7", { x: c.x + c.ancho / 2, dy: j === 0 ? 0 : 16, t: t }),
              ),
            }),
          ),
          grafoFilasMap: grafo.filas.map((f) =>
            vista("correlatividades-8", { y: f.y + 56, correlPaso: t("correl.paso", { n: f.paso }) }),
          ),
          grafoFlechasMap: grafo.flechas.map((e) =>
            vista("correlatividades-9", { clases: ["flecha", e.ayuda && "ayuda"], dataDe: e.de, dataA: e.a, d: e.d }),
          ),
          grafoJuntasMap: grafo.juntas.map((e) => vista("correlatividades-10", { dataDe: e.de, dataA: e.a, d: e.d })),
          grafoNodosMap: grafo.nodos.map((n) =>
            vista("correlatividades-11", {
              href: href(n),
              clases: ["nodo", n.conContenido ? "con" : "sin", n.final && "final"],
              dataId: n.id,
              ariaLabel: etiqueta(n),
              dataEtiqueta: etiqueta(n),
              x: n.x - 4,
              y: n.y - 4,
              width: n.ancho + 8,
              height: n.alto + 8,
              x9: n.x,
              y10: n.y,
              width11: n.ancho,
              height12: n.alto,
              x13: n.x + n.ancho / 2,
              y14: primerRenglon(n),
              nRenglonesMap: n.renglones.map((t, i) =>
                vista("correlatividades-12", { x: n.x + n.ancho / 2, dy: i === 0 ? 0 : LINEA, t: t }),
              ),
              valor:
                (n.conContenido || n.final) &&
                vista("correlatividades-13", {
                  x: n.x + n.ancho / 2,
                  y: n.y + n.alto - 12,
                  nFinal:
                    n.final && !pideTodos
                      ? t("correl.requiereTramos", { n: n.requiere.length })
                      : t(n.final ? "correl.requiereTodas" : "correl.verPrograma"),
                }),
              nConNiveles:
                n.conNiveles &&
                vista("correlatividades-14", { x: n.x + n.ancho / 2, y: n.y + n.alto + 13, t: t(`correl.${n.conNiveles}`) }),
            }),
          ),
          correlLista: t("correl.lista"),
          correlIrPaso: t("correl.irPaso"),
          pasosMap: pasos.map((p) =>
            vista("correlatividades-15", { href: `#paso-${p}`, ariaLabel: t("correl.paso", { n: p }), p: p }),
          ),
          pasosMap23: pasos.map((p) =>
            vista("correlatividades-16", {
              ariaLabelledby: `paso-${p}`,
              id: `paso-${p}`,
              correlPaso: t("correl.paso", { n: p }),
              grafoNodos: grafo.nodos
                .filter((n) => n.paso === p)
                .map((n) =>
                  vista("correlatividades-17", {
                    id: `materia-${n.id}`,
                    clases: ["gufa-correl-materia", n.conContenido ? "con" : "sin"],
                    dataId: n.id,
                    nConContenido: n.conContenido
                      ? vista("correlatividades-18", { href: ir(carrera, "tramos", n.id), nTitulo: n.titulo })
                      : vista("correlatividades-19", { nTitulo: n.titulo }),
                    valor:
                      !n.conContenido && vista("correlatividades-20", { etiquetaPlanificada: t("etiqueta.planificada") }),
                    nConNiveles: n.conNiveles && vista("correlatividades-21", { t: t(`correl.${n.conNiveles}`) }),
                    nBloque: n.bloque,
                    comunesHas:
                      comunes.has(n.id) &&
                      vista("correlatividades-22", { correlComun: t("correl.comun", { base: comunes.get(n.id)! }) }),
                    nFinal:
                      n.final && pideTodos
                        ? vista("correlatividades-23", {
                            correlNecesita: t("correl.necesita"),
                            correlTodasAnteriores: t("correl.todasAnteriores"),
                          })
                        : vista("correlatividades-24", {
                            nFinal:
                              n.final &&
                              vista("correlatividades-25", {
                                correlNoHaceFalta: t("correl.noHaceFalta", { n: noPide.length }),
                                valor: " ",
                                noPideMap: noPide.map((x, i) =>
                                  vista("correlatividades-26", {
                                    i: i > 0 && ", ",
                                    href: href(x),
                                    xTitulo: x.titulo,
                                    valor: ` (${t(`correl.${x.conNiveles}`)})${i === noPide.length - 1 ? "." : ""}`,
                                  }),
                                ),
                              }),
                            correlNecesita: t("correl.necesita"),
                            valor: " ",
                            nNecesitaLength:
                              n.necesita.length === 0
                                ? t("correl.ninguna")
                                : n.necesita.map((id, i) =>
                                    vista("correlatividades-27", {
                                      i: i > 0 && ", ",
                                      href: href(porId.get(id)!),
                                      titulo: titulo(id),
                                    }),
                                  ),
                            nAyudaLength:
                              n.ayuda.length > 0 &&
                              vista("correlatividades-28", {
                                correlAyudaHaber: t("correl.ayudaHaber"),
                                valor: " ",
                                nAyudaMap: n.ayuda.map((id, i) =>
                                  vista("correlatividades-29", {
                                    i: i > 0 && ", ",
                                    href: href(porId.get(id)!),
                                    titulo: titulo(id),
                                    valor: ` (${t(`correl.${porId.get(id)!.conNiveles}`)})`,
                                  }),
                                ),
                              }),
                            nConNiveles:
                              n.conNiveles &&
                              vista("correlatividades-30", {
                                t: t(n.conNiveles === "optativo" ? "correl.salteaOptativo" : "correl.salteaRecomendado"),
                              }),
                            valor6:
                              (pideTodos || habilita(n).length > 0) &&
                              vista("correlatividades-31", {
                                correlHabilita: t("correl.habilita"),
                                valor: " ",
                                habilita: habilita(n).map((id, i) =>
                                  vista("correlatividades-32", {
                                    i: i > 0 && ", ",
                                    href: href(porId.get(id)!),
                                    titulo: titulo(id),
                                  }),
                                ),
                              }),
                            nJuntoCon:
                              n.juntoCon &&
                              !n.conNiveles &&
                              !porId.get(n.juntoCon)!.conNiveles &&
                              vista("correlatividades-33", {
                                correlJunto: t("correl.junto"),
                                href: href(porId.get(n.juntoCon)!),
                                titulo: titulo(n.juntoCon),
                              }),
                            nSiQueresLength:
                              n.siQueres.length > 0 &&
                              vista("correlatividades-34", {
                                correlJuntoSiQueres: t("correl.juntoSiQueres"),
                                valor: " ",
                                nSiQueresMap: n.siQueres.map((id, i) =>
                                  vista("correlatividades-35", {
                                    i: i > 0 && ", ",
                                    href: href(porId.get(id)!),
                                    titulo: titulo(id),
                                    valor: ` (${t(`correl.${porId.get(id)!.conNiveles}`)})`,
                                  }),
                                ),
                              }),
                          }),
                  }),
                ),
            }),
          ),
          jsonEnScript: jsonEnScript(avance),
        }),
      },
    ),
  });
}
