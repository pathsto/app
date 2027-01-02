import { vista } from "../modelo";

// Mi avance. Arriba, «Para repasar hoy»: los criterios que tuvo mal o con «No sé» (verdadero o falso) o en «todavía no»
// (casos) vuelven otro día con una afirmación o un caso distinto (lib/repaso.ts), con un enlace directo a cada repaso.
// Después, lo recorrido y lo demostrado, por separado: los pasos completados (actividad) no dicen qué puede demostrar.
// Lo recorrido, al estilo de un gráfico de contribuciones: los cuadrados se pintan más fuerte cuantos más pasos.
// Arriba, la tira de actividad del último año: una columna por semana, un cuadrado por día, según cuántos pasos hiciste.
// Abajo, en cada carrera, el mapa del plan (el de la portada): un cuadrado por materia, según cuántos pasos de sus clases
// publicadas completaste. Los cinco niveles y sus cortes están en lib/avance.ts (nivel()). Lo que falta de correlativas
// (bloqueada, «más adelante») y lo que ya se puede cursar no son un tono: se ven con borde punteado, o con borde lleno.
// Sin candado: nada se bloquea, todo se puede abrir y leer.
// No hay perfil ni cuenta: el avance sale de lo que guardó este navegador (gufa:<ámbito>:<clase>, ver clase.ts). Con una
// llave de «Llevar mi avance» (docs/llevar-avance.md), lo de los otros dispositivos ya se juntó acá; si llega algo nuevo
// mientras la página está abierta, se vuelve a dibujar.
// Una materia con evaluación (verdadero o falso o casos) se aprueba con la regla de lib/aprobacion.ts y se muestra como
// «aprobada para vos»: para eso se leen el verdadero o falso y los intentos de la lista. Las demás se aprueban terminando
// todas sus clases.
// Arriba de todo, «Seguí donde dejaste» (la última clase con un paso completado) y «Decisiones para revisar»: lo que eligió
// antes de leer en cada clase (docs/decision.md) y si ya lo comparó con lo que respondió en el chequeo (lib/decisiones.ts).
// Al final, en tres columnas en compu: tu apodo (el alias, PreguntaAlias.astro), guardar y llevar tu avance con una
// llave (crearla, mostrar el link y el QR, sincronizar, bajar el archivo, salir, borrar) y recuperarlo (pegar el link o
// subir el archivo). La lógica está en lib/llevar-pagina.ts y lib/sesion-cliente.ts; el porqué, en docs/llevar-avance.md.
// El link de una llave es esta página con la clave después del #.
// El build deja el plan, las clases y sus pasos en archivos aparte (lib/datos-avance.ts), los mismos para todos: la página
// no crece con cada clase nueva. El navegador los trae, calcula y dibuja. Si falta alguno, no dibuja nada a medias: lo
// dice, con un botón para probar de nuevo, y no toca lo guardado.
import Pagina from "./Pagina";
import MapaPlan from "./MapaPlan";
import PreguntaAlias from "./PreguntaAlias";
import { idiomas, parametroIdioma, prefijo } from "../../../site/src/lib/contenido";
import { planesDeCarreras } from "../../../site/src/lib/indice";
import { datosAvance, trozosDeAvance } from "../../../site/src/lib/datos-avance-sitio";
import { esProfunda } from "../../../site/src/lib/niveles";
import { jsonEnScript } from "../../../site/src/lib/json-en-script";
import { traductor } from "../traductor";

export function getStaticPaths() {
  return idiomas().map((idioma) => ({ params: { idioma: parametroIdioma(idioma) }, propiedades: { idioma } }));
}
export default function producir(contexto, propiedades, slots = {}) {
  const { idioma } = propiedades as { idioma: string };
  const t = traductor(idioma);
  const ir = prefijo(idioma);
  const datos = datosAvance(idioma);
  const lista = planesDeCarreras(idioma).map((carrera) => ({ carrera, plan: datos.planes[carrera.id] }));
  // Por dónde empezar: la primera clase que no es para profundizar (esas traen caminos), o la primera si no hay otra.
  const primeraClase = Object.values(datos.clases).find((c) => !c.caminos) ?? Object.values(datos.clases)[0];
  // Lo que lee el script de abajo: dónde están los datos. jsonEnScript evita que algún texto cierre el <script>.
  const trozos = trozosDeAvance(datos).map((x) => x.url);
  const datosAvanceJson = jsonEnScript({ trozos });
  const etiqueta = (m: { titulo: string; paso: number }) => t("avance.cargando", { t: m.titulo, n: m.paso });
  const niveles = t.lista("avance.ley.niveles");
  // Lo que necesita lib/llevar-pagina.ts: los textos, con las dos formas de un plural ({n} y {nombre} se llenan en el navegador).
  const plural = (k: string) => ({ one: t(k, { n: 1, nombre: "{nombre}" }), other: t(k, { n: "{n}", nombre: "{nombre}" }) });
  const datosLlevar = {
    textos: {
      ...Object.fromEntries(
        [
          "crear.creando",
          "crear.lista",
          "crear.robot",
          "recuperar.invalido",
          "recuperar.cortado",
          "recuperar.trayendo",
          "recuperar.si",
          "recuperar.otraLlave",
          "llave.nombre",
          "llave.mostrar",
          "llave.ocultar",
          "llave.copiado",
          "sincro.ultima",
          "sincro.alDia",
          "sincro.subido",
          "archivo.nada",
          "archivo.invalido",
          "salir.pregunta",
          "salir.sinSincronizar",
          "salir.pudoVencer",
          "salir.sinCopia",
          "salir.igual",
          "salir.hecho",
          "borrar.pregunta",
          "borrar.hecho",
          "noDisponible",
        ].map((k) => [k, t(`llevar.${k}`)]),
      ),
      "recuperar.deNuevo": t("avance.sinDatos.boton"),
      ...Object.fromEntries(
        ["no-existe", "red", "limite", "turnstile", "grande", "llave", "version", "servidor"].map((k) => [
          `errores.${k}`,
          t(`llevar.errores.${k}`),
        ]),
      ),
    },
    hecho: plural("llevar.recuperar.hecho"),
    sumado: plural("llevar.archivo.sumado"),
    prefijo: ir,
  };
  const tilde =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  return vista("mi-avance", {
    Pagina: Pagina(
      contexto,
      {
        titulo: t("avance.titulo"),
        idioma: idioma,
        descripcion: t("avance.descripcion"),
        cabecera: "hero",
        rotulo: t("avance.arriba.rotulo"),
        avisos: false,
      },
      {
        bajada: vista("mi-avance-1", {
          primeraClase: primeraClase
            ? t("avance.arriba.empezar", { clase: primeraClase.titulo })
            : t("avance.arriba.sinClases"),
          primeraClase1:
            primeraClase &&
            vista("mi-avance-2", { href: primeraClase.href, avanceArribaBotonEmpezar: t("avance.arriba.botonEmpezar") }),
          valor: { buscando: t("avance.cargandoCorto") },
        }),
        arte: vista("mi-avance-3", {}),
        default: vista("mi-avance-4", {
          datosAvanceJson: datosAvanceJson,
          JSONStringify: JSON.stringify(datosLlevar),
          avanceDondeCargando: t("avance.dondeCargando"),
          valor: { conLlave: t("avance.dondeLlave"), sinLlave: t("avance.dondeNavegador") },
          llevarRecuperarDesdeLink: t("llevar.recuperar.desdeLink"),
          llevarRecuperarSi: t("llevar.recuperar.si"),
          avanceSinJs: t("avance.sinJs"),
          dataTexto: t("avance.sinDatos.texto"),
          dataBoton: t("avance.sinDatos.boton"),
          dataCorto: t("avance.sinDatos.corto"),
          dataArriba: t("avance.sinDatos.arriba"),
          dataBuscando: t("avance.cargandoCorto"),
          datosDecisionesLength:
            datos.decisiones.length > 0 &&
            vista("mi-avance-5", {
              avanceDecisionesTitulo: t("avance.decisiones.titulo"),
              avanceDecisionesLead: t("avance.decisiones.lead"),
              avanceDecisionesCargando: t("avance.decisiones.cargando"),
            }),
          avanceRepasoTitulo: t("avance.repaso.titulo"),
          avanceRepasoCargando: t("avance.repaso.cargando"),
          avanceRepasoComo: t("avance.repaso.como"),
          avanceActividadTitulo: t("avance.actividad.titulo"),
          avanceActividadLead: t("avance.actividad.lead"),
          avanceActividadCargando: t("avance.actividad.cargando"),
          ariaLabel: t("avance.actividad.grilla"),
          avanceActividadDetalleAyuda: t("avance.actividad.detalleAyuda"),
          avanceLeyMenos: t("avance.ley.menos"),
          ariaLabel22: t("avance.ley.escala"),
          valor23: [0, 1, 2, 3, 4].map((n) => vista("mi-avance-6", { class: `gufa-dia nivel-${n}` })),
          avanceLeyMas: t("avance.ley.mas"),
          avanceActividadTeclado: t("avance.actividad.teclado"),
          avanceDemostradoTitulo: t("avance.demostrado.titulo"),
          avanceDemostradoLead: t("avance.demostrado.lead"),
          avanceCargandoCorto: t("avance.cargandoCorto"),
          avanceMaterias: t("avance.materias"),
          avanceLead: t("avance.lead"),
          listaLength:
            lista.length > 1 &&
            vista("mi-avance-7", {
              ariaLabel: t("avance.carreras"),
              listaMap: lista.map(({ carrera }) =>
                vista("mi-avance-8", { href: `#carrera-${carrera.id}`, carreraTitulo: carrera.titulo }),
              ),
            }),
          avanceReferencias: t("avance.referencias"),
          avanceLeyMenos33: t("avance.ley.menos"),
          valor34: [0, 1, 2, 3, 4].map((n) =>
            vista("mi-avance-9", { class: `gufa-cuadro chico nivel-${n}`, ariaLabel: niveles[n], title: niveles[n] }),
          ),
          avanceLeyMas35: t("avance.ley.mas"),
          tilde: tilde,
          avanceEstadoAprobada: t("avance.estado.aprobada"),
          avanceLeyAprobadaMarca: t("avance.ley.aprobada.marca"),
          avanceLeyAprobadaTexto: t("avance.ley.aprobada.texto"),
          avanceEstadoDisponible: t("avance.estado.disponible"),
          avanceLeyDisponibleMarca: t("avance.ley.disponible.marca"),
          avanceLeyDisponibleTexto: t("avance.ley.disponible.texto"),
          avanceEstadoSinClases: t("avance.estado.sin-clases"),
          avanceLeySinClasesMarca: t("avance.ley.sinClases.marca"),
          avanceLeySinClasesTexto: t("avance.ley.sinClases.texto"),
          avanceEstadoBloqueada: t("avance.estado.bloqueada"),
          avanceLeyBloqueadaMarca: t("avance.ley.bloqueada.marca"),
          avanceLeyBloqueadaTexto: t("avance.ley.bloqueada.texto"),
          avanceParaVos: t("avance.paraVos"),
          listaMap: lista.map(({ carrera, plan }) =>
            vista("mi-avance-10", {
              id: `carrera-${carrera.id}`,
              dataCarrera: carrera.id,
              ariaLabelledby: `titulo-${carrera.id}`,
              id3: `titulo-${carrera.id}`,
              carreraTitulo: carrera.titulo,
              carreraMateriasSome:
                carrera.materias.some((m) => m.clases.some(esProfunda)) &&
                vista("mi-avance-11", {
                  profundizarAvance: t("profundizar.avance"),
                  href: `${ir}/${carrera.id}/#profundizar`,
                  profundizarCambiar: t("profundizar.cambiar"),
                }),
              avanceAyuda: t("avance.ayuda"),
              MapaPlan: MapaPlan(
                contexto,
                { carrera: carrera, idioma: idioma, paso: (n) => t("inicio.paso", { n }), avance: { plan, etiqueta } },
                {},
              ),
              avanceDetalleAyuda: t("avance.detalleAyuda"),
              avanceLista: t("avance.lista"),
              valor: [...new Set(plan.map((m) => m.paso))].map((p) =>
                vista("mi-avance-12", {
                  inicioPaso: t("inicio.paso", { n: p }),
                  plan: plan
                    .filter((m) => m.paso === p)
                    .sort((a, b) => Number(b.clases.length > 0) - Number(a.clases.length > 0))
                    .map((m) =>
                      vista("mi-avance-13", {
                        dataId: m.id,
                        href: m.href,
                        mTitulo: m.titulo,
                        avanceCargandoCorto: t("avance.cargandoCorto"),
                      }),
                    ),
                }),
              ),
            }),
          ),
          PreguntaAlias: PreguntaAlias(contexto, { idioma: idioma, modo: "editar" }, {}),
          llevarCrearTitulo: t("llevar.crear.titulo"),
          llevarLlaveTitulo: t("llevar.llave.titulo"),
          llevarCrearIntro: t("llevar.crear.intro"),
          valor55: { plantilla: t("llevar.llave.nombre") },
          llevarSaberLink: t("llevar.saber.link"),
          llevarSaberVence: t("llevar.saber.vence"),
          llevarSaberPerder: t("llevar.saber.perder"),
          llevarSaberArchivo: t("llevar.saber.archivo"),
          llevarLlaveSinCopia: t("llevar.llave.sinCopia"),
          llevarLlaveForoAnterior: t("llevar.llave.foroAnterior"),
          llevarCrearBoton: t("llevar.crear.boton"),
          llevarLlaveRenovar: t("llevar.llave.renovar"),
          llevarLlaveMostrar: t("llevar.llave.mostrar"),
          llevarSincroBoton: t("llevar.sincro.boton"),
          llevarArchivoBajar: t("llevar.archivo.bajar"),
          llevarLlaveLink: t("llevar.llave.link"),
          llevarLlaveCopiar: t("llevar.llave.copiar"),
          ariaLabel69: t("llevar.llave.qr"),
          llevarSalirBoton: t("llevar.salir.boton"),
          llevarBorrarBoton: t("llevar.borrar.boton"),
          valor72: ["salir", "borrar"].map((cual) =>
            vista("mi-avance-14", {
              ariaLabelledby: `${cual}-pregunta`,
              dataConfirmar: cual,
              id: `${cual}-pregunta`,
              t: t(`llevar.${cual}.si`),
              t4: t(`llevar.${cual}.no`),
            }),
          ),
          llevarRecuperarTitulo: t("llevar.recuperar.titulo"),
          llevarRecuperarIntro: t("llevar.recuperar.intro"),
          llevarRecuperarIntroConLlave: t("llevar.recuperar.introConLlave"),
          llevarRecuperarCampo: t("llevar.recuperar.campo"),
          llevarRecuperarQr: t("llevar.recuperar.qr"),
          llevarRecuperarBoton: t("llevar.recuperar.boton"),
          llevarArchivoSubir: t("llevar.archivo.subir"),
        }),
      },
    ),
  });
}
