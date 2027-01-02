import { vista } from "../modelo";

// El pie de todas las páginas, la portada incluida, fuera de <main>: es el contentinfo de la página.
// En la portada: qué es el sitio, las páginas sueltas, el listado de repos (tools/pie.mjs) con «Cómo contribuir», las
// licencias y el tema. En el resto de las páginas, la versión sobria: licencias + un único enlace contextual a GitHub
// («Ver o proponer mejora de esta página», al archivo o carpeta real: la página se lo pasa en `mejora`) + el tema
// (claro, oscuro o el del sistema), que se guarda en este navegador. En impresión no sale.
import { carreras, bases, prefijo } from "../../../site/src/lib/contenido";
import { cursos } from "../../../site/src/lib/capsulas";
import { traductor } from "../traductor";
import { MARCA } from "../../../site/src/lib/marca";
import { reposDelPie, licenciasDelMaterial, REPO_APP } from "../../../tools/pie.mjs";

interface Props {
  idioma: string;
  /** Enlace contextual a GitHub para «Ver o proponer mejora de esta página» (el archivo o carpeta real). */
  mejora?: string;
}
export default function producir(contexto, propiedades, slots = {}) {
  const { idioma, mejora } = propiedades;
  const t = traductor(idioma);
  const portada = contexto.url.pathname === `${prefijo(idioma)}/`;
  const inicio = `${prefijo(idioma)}/`;
  const { hayAtajos, repos, material } = datosPie(idioma, portada);
  const nombre = (r: (typeof repos)[number]) => (r.tipo === "app" ? t("pie.app") : r.titulo);
  const MIT = `https://github.com/${REPO_APP}/blob/main/LICENSE`;
  const mejorar = mejora ?? `https://github.com/${REPO_APP}`;
  return vista("Pie", {
    portada: portada
      ? vista("Pie-1", {
          href: inicio,
          MARCA: MARCA,
          t: t(hayAtajos ? "portada.pie" : "portada.pieSimple"),
          href3: `${inicio}explorar/`,
          encabezadoExplorar: t("encabezado.explorar"),
          hayAtajos: hayAtajos && vista("Pie-2", { href: `${inicio}atajos/`, atajosTitulo: t("atajos.titulo") }),
          href6: `${prefijo(idioma)}/acerca/`,
          barraAcerca: t("barra.acerca"),
          href8: `${prefijo(idioma)}/mi-avance/#guardar`,
          barraCuenta: t("barra.cuenta"),
          portadaFuentes: t("portada.fuentes"),
          reposMap: repos.map((r) => vista("Pie-3", { href: `https://github.com/${r.repo}`, nombre: nombre(r) })),
          href12: `${inicio}#como-contribuir`,
          pieContribuir: t("pie.contribuir"),
          pieLicencias: t("pie.licencias"),
          valor:
            (material.licencias.length > 0 || material.sinDato) &&
            vista("Pie-4", {
              pieMaterial: t("pie.material"),
              valor: " ",
              materialLicenciasMap: material.licencias.map((l, i) =>
                vista("Pie-5", {
                  i: i > 0 && " · ",
                  lUrl: l.url
                    ? vista("Pie-6", { href: l.url, hreflang: idioma, lNombre: l.nombre })
                    : vista("Pie-7", { lNombre: l.nombre }),
                }),
              ),
              materialSinDato:
                material.sinDato &&
                vista("Pie-8", {
                  materialLicenciasLength: material.licencias.length ? ` · ${t("portada.otras")}` : t("portada.licencia"),
                }),
            }),
          pieCodigo: t("pie.codigo"),
          href17: MIT,
          pieTema: t("pie.tema"),
          pieTemaAuto: t("pie.temaAuto"),
          pieTemaClaro: t("pie.temaClaro"),
          pieTemaOscuro: t("pie.temaOscuro"),
        })
      : vista("Pie-9", {
          pieMaterial: t("pie.material"),
          valor: " ",
          materialLicenciasMap: material.licencias.map((l, i) =>
            vista("Pie-10", {
              i: i > 0 && " · ",
              lUrl: l.url
                ? vista("Pie-11", { href: l.url, hreflang: idioma, lNombre: l.nombre })
                : vista("Pie-12", { lNombre: l.nombre }),
            }),
          ),
          materialSinDato:
            material.sinDato &&
            vista("Pie-13", {
              materialLicenciasLength: material.licencias.length ? ` · ${t("pie.materialOtras")}` : t("pie.materialRepo"),
            }),
          valor4: " ",
          pieCodigo: t("pie.codigo"),
          href: MIT,
          href7: mejorar,
          pieMejora: t("pie.mejora"),
          pieTema: t("pie.tema"),
          pieTemaAuto: t("pie.temaAuto"),
          pieTemaClaro: t("pie.temaClaro"),
          pieTemaOscuro: t("pie.temaOscuro"),
        }),
  });
}
const cache = new Map();
function datosPie(idioma: string, portada: boolean) {
  const clave = idioma + ":" + portada;
  if (cache.has(clave)) return cache.get(clave);
  const t = traductor(idioma);
  const cursosDelSitio = cursos(idioma);
  const hayAtajos = cursosDelSitio.some((c) => c.coleccion === "atajos");
  const cursosDelPie = cursosDelSitio.map((c) =>
    c.coleccion === "atajos" && !c.individual ? { ...c, titulo: t(portada ? "portada.coleccion" : "atajos.repo") } : c,
  );
  const repos = reposDelPie({
    carreras: carreras(idioma),
    bases: bases(idioma),
    capsulas: cursosDelPie,
    configuradas: JSON.parse(process.env.GUFA_REPOS ?? "[]"),
  });

  // La licencia del material es la de cada carrera y cada base (su json o su LICENSE): la app no supone ninguna.
  const material = licenciasDelMaterial([...carreras(idioma), ...bases(idioma), ...cursosDelSitio], idioma);

  const datos = { hayAtajos, repos, material };
  cache.set(clave, datos);
  return datos;
}
