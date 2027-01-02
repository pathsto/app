import { vista } from "../modelo";

// Explorar: buscar en todo el material por tema o por lo que se quiere poder hacer, con un filtro por tipo. Cada resultado
// lleva derecho a su página: nada se bloquea ni pide algo antes. La búsqueda corre en el navegador con un índice armado
// con el sitio (lib/explorar.ts), que se baja recién al usarla (lib/explorar-cliente.ts). Ver docs/explorar.md.
import Pagina from "./Pagina";
import { carreras, idiomas, nombreDeIdioma, original, parametroIdioma, urlEn } from "../../../site/src/lib/contenido";
import { cursos, urlCurso } from "../../../site/src/lib/capsulas";
import { registros } from "../../../site/src/lib/explorar";
import { CARPETA_INDICE, TIPOS } from "../../../site/src/lib/explorar-registro";
import { traductor } from "../traductor";

export function getStaticPaths() {
  return idiomas().map((idioma) => ({ params: { idioma: parametroIdioma(idioma) }, propiedades: { idioma } }));
}
export default function producir(contexto, propiedades, slots = {}) {
  const { idioma } = propiedades as { idioma: string };
  const t = traductor(idioma);
  const todos = registros(idioma);
  // Solo los tipos que hay: un sitio sin atajos no ofrece filtrarlos.
  const tipos = TIPOS.map((id) => ({ id, n: todos.filter((r) => r.tipo === id).length })).filter(({ n }) => n);
  // Para recorrer sin buscar, también sin JavaScript: los caminos y los cursos enteros.
  const grupos = [
    { id: "camino", items: carreras(idioma).map((c) => ({ titulo: c.titulo, href: urlEn(idioma)(c) })) },
    ...(["atajos", "capsulas"] as const).map((coleccion) => ({
      id: coleccion === "atajos" ? "atajo" : "capsula",
      items: cursos(idioma)
        .filter((c) => c.coleccion === coleccion)
        .map((c) => ({ titulo: c.titulo, href: urlCurso(idioma, c) })),
    })),
  ].filter(({ items }) => items.length);
  const textos = {
    tipos: Object.fromEntries(tipos.map(({ id }) => [id, t(`explorar.tipos.${id}`)])),
    buscando: t("explorar.buscando"),
    encontrados: t.formas("explorar.encontrados"),
    original: t("explorar.original", { original: nombreDeIdioma(original(), idioma) }),
    borrador: t("atajos.borrador"),
  };
  return vista("explorar", {
    Pagina: Pagina(
      contexto,
      {
        titulo: t("explorar.titulo"),
        idioma: idioma,
        descripcion: t("explorar.descripcion"),
        cabecera: "simple",
        avisos: false,
      },
      {
        bajada: vista("explorar-1", { explorarDescripcion: t("explorar.descripcion") }),
        default: vista("explorar-2", {
          dataIndice: CARPETA_INDICE,
          dataTextos: JSON.stringify(textos),
          explorarSinJs: t("explorar.sinJs"),
          explorarEtiqueta: t("explorar.etiqueta"),
          explorarBuscar: t("explorar.buscar"),
          explorarAyuda: t("explorar.ayuda"),
          explorarTipo: t("explorar.tipo"),
          valor: [{ id: "", n: todos.length }, ...tipos].map(({ id, n }) =>
            vista("explorar-3", {
              value: id,
              checked: !id,
              t: t(id ? `explorar.filtros.${id}` : "explorar.todos"),
              dataCuantos: id,
              n: n,
            }),
          ),
          explorarError: t("explorar.error"),
          explorarReintentar: t("explorar.reintentar"),
          explorarResultados: t("explorar.resultados"),
          explorarMas: t("explorar.mas"),
          explorarNada: t("explorar.nada"),
          explorarNadaAyuda: t("explorar.nadaAyuda"),
          explorarNadaTipo: t("explorar.nadaTipo"),
          explorarVerTodos: t("explorar.verTodos"),
          explorarCapacidad: t("explorar.capacidad"),
          explorarRecorrer: t("explorar.recorrer"),
          gruposMap: grupos.map(({ id, items }) =>
            vista("explorar-4", {
              t: t(`explorar.filtros.${id}`),
              itemsMap: items.map(({ titulo, href }) => vista("explorar-5", { href: href, titulo: titulo })),
            }),
          ),
        }),
      },
    ),
  });
}
