import { paginas } from "./vistas/registro";
import { idiomaDeArchivo, nombreDeIdioma } from "../../site/src/lib/contenido";
import { traductor } from "./traductor";

const entradas = [];
export function parametros() {
  entradas.length = 0;
  for (const [patron, modulo] of paginas) {
    for (const { params, propiedades } of modulo.getStaticPaths?.() ?? [{ params: {}, propiedades: {} }]) {
      entradas.push({ patron, params, propiedades, producir: modulo.default });
    }
  }
  return entradas.map(({ patron, params }) => ({ patron, params }));
}

function documento(clase, archivo, materia, indice = "") {
  const idioma = idiomaDeArchivo(clase.dir, archivo, clase.idioma);
  return { idioma, html: { dirClase: clase.dir, archivo, repo: materia.repo, rutaMateria: materia.ruta, indice } };
}

function markdown(html, idioma, pagina) {
  const original = nombreDeIdioma(idioma, pagina);
  const nota = idioma === pagina ? "" : traductor(pagina)("idioma.sinTraducir", { original });
  return { html, idioma, pagina, nota };
}

export function valores({ rutas, inicio, ...recursos }) {
  return rutas.map((pathname, i) => {
    const { producir, propiedades } = entradas[inicio + i];
    try {
      return producir(
        {
          ...recursos,
          site: process.env.SITE_URL,
          url: { pathname: pathname === "/404.html" ? "/404/" : pathname },
          markdown,
          documento,
        },
        propiedades,
      );
    } catch (e) {
      throw new Error(pathname + ": " + e.stack);
    }
  });
}
