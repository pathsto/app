import { vista } from "../modelo";

// La plantilla de todas las páginas del sitio: la cabeza, el encabezado (marca, la materia o la carrera de la página,
// Mi avance y los idiomas), la navegación de la carrera (dónde estás y las otras páginas de la materia, plegadas), el
// contenido, los enlaces a la página anterior y la siguiente, y el pie. El estilo está en src/styles/taller.css.
//
// Cada página dice su título y su idioma. Con `cabecera`, la plantilla dibuja arriba el título de la página: en un panel
// (hero, con su rótulo, la bajada y, si hay, una ilustración) o simple, sin panel; sin `cabecera` la página dibuja el suyo.

import Encabezado from "./Encabezado";
import Navegacion from "./Navegacion";
import Migas, { type Miga } from "./Migas";
import Pie from "./Pie";
import Contenidos, { type PasoContenidos } from "./Contenidos";
import PreguntaAlias from "./PreguntaAlias";
import AvisoGuardar from "./AvisoGuardar";
import { ampliadas, idiomas, prefijo } from "../../../site/src/lib/contenido";
import { jsonEnScript } from "../../../site/src/lib/json-en-script";
import { traductor } from "../traductor";
import { MARCA } from "../../../site/src/lib/marca";
import { barraDePagina } from "../barra";
import { anteriorYSiguiente, contenidosDePagina, ubicacion } from "../../../site/src/lib/barra";
import { esProfunda } from "../../../site/src/lib/niveles";
import ProfundizarElegido from "./ProfundizarElegido";
import { planesDeCarreras } from "../../../site/src/lib/indice";

interface Props {
  titulo: string;
  idioma: string;
  descripcion?: string;
  /** El título en la pestaña, si no es «<titulo> · Paths To» (MARCA, src/lib/marca.ts; si el título ya la nombra, va solo). */
  tituloPestana?: string;
  /** Cómo dibuja la plantilla el título: en un panel («hero»), simple o nada (la página lo dibuja). */
  cabecera?: "hero" | "simple" | false;
  /** El rótulo chico arriba del título. Acepta HTML (un enlace a la materia, por ejemplo). */
  rotulo?: string;
  /** El ancho del contenido: el del sitio o el de una lectura. */
  ancho?: "sitio" | "lectura";
  /** Sin los enlaces a la página anterior y la siguiente. */
  sinVecinas?: boolean;
  /** Dónde estás, en una página que no es de un camino (un atajo): en el lugar de la navegación del camino. */
  migas?: Miga[];
  /** En una clase: sus pasos, para la barra de contenidos (debajo de la clase actual). */
  pasos?: PasoContenidos[];
  /**
   * Arriba del contenido, el aviso para guardar el avance (AvisoGuardar.astro: sin llave y después del primer logro). Sin
   * él, las páginas que lo ponen en otro lugar (una clase) o que ya hablan del avance (Mi avance).
   */
  avisos?: boolean;
  /** Arriba del contenido, la pregunta del alias (PreguntaAlias.astro): en la página de un camino, al empezar. */
  preguntarAlias?: boolean;
  /** Fuera de los buscadores (<meta name="robots" content="noindex">): una página que no tiene que salir sola, como una solución. */
  sinIndexar?: boolean;
  /** Enlace contextual del pie a GitHub («Ver o proponer mejora de esta página»): el archivo o carpeta real. */
  mejora?: string;
}
function sinEtiquetas(texto: string): string {
  let plano = "";
  let enEtiqueta = false;
  for (const caracter of texto) {
    if (caracter === "<") enEtiqueta = true;
    else if (caracter === ">") enEtiqueta = false;
    else if (!enEtiqueta) plano += caracter;
  }
  return plano;
}

export default function producir(contexto, propiedades, slots = {}) {
  const fuente = contexto.fuente;
  const {
    titulo,
    idioma,
    descripcion,
    tituloPestana,
    cabecera = "simple",
    rotulo,
    ancho = "sitio",
    sinVecinas = false,
    migas,
    pasos,
    avisos = true,
    preguntarAlias = false,
    sinIndexar = false,
    mejora,
  } = propiedades;
  const t = traductor(idioma);
  const ruta = contexto.url.pathname;
  const { barra, recorrido } = barraDePagina(ruta, idioma, planesDeCarreras(idioma), t);
  // En una clase o un desafío, la barra de contenidos de su materia (a la izquierda en compu, en un panel en celu).
  const contenidos = contenidosDePagina(ruta, idioma, planesDeCarreras(idioma), t);
  // Las vecinas; si el camino tiene clases para profundizar cerca, también las que van cuando están ocultas.
  const { carrera: camino } = ubicacion(ruta, idioma, planesDeCarreras(idioma));
  const conProfundas = camino?.materias.some((m) => m.clases.some(esProfunda));
  const todas = sinVecinas ? {} : anteriorYSiguiente(recorrido);
  const visibles = sinVecinas ? {} : anteriorYSiguiente(recorrido, true);
  const iguales = todas.prev === visibles.prev && todas.next === visibles.next;
  const vecinas = [
    { ...todas, clase: iguales ? undefined : "con-profundizar" },
    ...(iguales ? [] : [{ ...visibles, clase: "sin-profundizar" }]),
  ].filter(({ prev, next }) => prev || next);
  const caja = ancho === "lectura" ? "caja-lectura" : "caja";
  // Las otras versiones de esta página, para los buscadores: la ruta sin el prefijo del idioma, con el de cada uno.
  const pref = prefijo(idioma);
  const sinPrefijo = pref && ruta.startsWith(pref) ? ruta.slice(pref.length) || "/" : ruta;
  // La página de error no tiene otras versiones.
  const alternas = /^\/404(\.html|\/)?$/.test(ruta)
    ? []
    : idiomas().map((i) => ({ idioma: i, href: `${prefijo(i)}${sinPrefijo}` }));
  const absoluta = (href: string) => (contexto.site ? new URL(href, contexto.site).href : href);
  const conArte = !!slots.arte;
  const pestana = tituloPestana ?? (titulo.includes(MARCA) ? titulo : `${titulo} · ${MARCA}`);
  // La descripción para buscadores y vistas previas: sale del contenido de cada página. Sin Markdown ni HTML, en una línea
  // y de hasta unos 160 caracteres, cortada en una palabra.
  const resumen = (() => {
    const plano = sinEtiquetas(descripcion ?? "")
      .replace(/[`*_]+/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (plano.length <= 160) return plano;
    const corte = plano.slice(0, 159);
    return `${corte.slice(0, corte.lastIndexOf(" ") > 100 ? corte.lastIndexOf(" ") : 159).replace(/[\s,;:.]+$/, "")}…`;
  })();
  return vista("Pagina", {
    lang: idioma,
    pestana: pestana,
    resumen: resumen && vista("Pagina-1", { content: resumen }),
    sinIndexar: sinIndexar && vista("Pagina-2", {}),
    contextoSite:
      contexto.site &&
      vista("Pagina-3", {
        content: MARCA,
        content1: pestana,
        resumen: resumen && vista("Pagina-4", { content: resumen }),
        content3: absoluta(ruta),
        content4: absoluta("/og.png"),
        content5: t("sitio.imagen"),
      }),
    href: fuente,
    contextoSite6: contexto.site && vista("Pagina-5", { href: absoluta(ruta) }),
    alternasLength:
      alternas.length > 1 && alternas.map((a) => vista("Pagina-6", { hreflang: a.idioma, href: absoluta(a.href) })),
    conProfundas:
      conProfundas && vista("Pagina-7", { ProfundizarElegido: ProfundizarElegido(contexto, { camino: camino!.id }, {}) }),
    ObjectKeys: Object.keys(ampliadas).length > 0 && vista("Pagina-8", { jsonEnScript: jsonEnScript(ampliadas) }),
    dataNombreCodigo: t("desplazar.codigo"),
    dataNombreFormula: t("desplazar.formula"),
    sitioSaltar: t("sitio.saltar"),
    Encabezado: Encabezado(contexto, { idioma: idioma, ruta: ruta }, {}),
    clases: { "con-contenidos": contenidos },
    contenidos:
      contenidos &&
      vista("Pagina-9", { Contenidos: Contenidos(contexto, { idioma: idioma, contenidos: contenidos, pasos: pasos }, {}) }),
    migas:
      migas &&
      vista("Pagina-10", {
        clases: ["gufa-navegacion", "caja"],
        Migas: Migas(contexto, { idioma: idioma, migas: migas }, {}),
      }),
    barraLength:
      barra.length > 0 &&
      vista("Pagina-11", {
        Navegacion: Navegacion(contexto, { idioma: idioma, barra: barra, caja: caja, conContenidos: !!contenidos }, {}),
      }),
    cabecera:
      cabecera === "hero" &&
      vista("Pagina-12", {
        clases: ["hero-dentro", caja, { "con-arte": conArte }],
        rotulo: rotulo && vista("Pagina-13", { rotulo: rotulo }),
        titulo: titulo,
        valor: slots["bajada"],
        valor4: slots["arte"],
      }),
    cabecera19:
      cabecera === "simple" &&
      vista("Pagina-14", {
        clases: ["cabecera", caja],
        rotulo: rotulo && vista("Pagina-15", { rotulo: rotulo }),
        titulo: titulo,
        valor: slots["bajada"],
      }),
    clases20: ["contenido", caja],
    preguntarAlias:
      preguntarAlias &&
      vista("Pagina-16", { PreguntaAlias: PreguntaAlias(contexto, { idioma: idioma, modo: "empezar" }, {}) }),
    avisos: avisos && vista("Pagina-17", { AvisoGuardar: AvisoGuardar(contexto, { idioma: idioma }, {}) }),
    valor: slots["default"],
    vecinasMap: vecinas.map(({ prev, next, clase }) =>
      vista("Pagina-18", {
        clases: ["gufa-pagina-vecinas", caja, clase],
        ariaLabel: t("sitio.vecinas"),
        prev: prev
          ? vista("Pagina-19", { href: prev.href, sitioAnterior: t("sitio.anterior"), prevLabel: prev.label })
          : vista("Pagina-20", {}),
        next: next && vista("Pagina-21", { href: next.href, sitioSiguiente: t("sitio.siguiente"), nextLabel: next.label }),
      }),
    ),
    Pie: Pie(contexto, { idioma: idioma, mejora: mejora }, {}),
  });
}
