// El índice del explorador (/explorar/): lee el mismo contenido que las páginas y lo pasa por Pagefind al armar el sitio.
// Sale como archivos estáticos (src/pages/medios/pagefind); el navegador baja solo los pedazos que necesita cada búsqueda.
// No hay servidor, base ni pedidos a GitHub. Qué se indexa y qué no: docs/explorar.md.
import { createIndex } from "pagefind";
import { capsula, conMaterial, cursos, escritas, inicio as inicioCurso, leccionesDe, textosDe, urlCurso, urlParte } from "./capsulas.ts";
import {
  carreras, desafio, estadoCarrera, estadoTraduccion, archivosDeClase, archivosDeDesafio, estadoMateria, clase as leerClase, html, htmlDesafio, idiomas, inicio, numero,
  numeroDesafio, original, todasLasMaterias, urlEn, type Materia,
} from "./contenido.ts";
import { paginaDeRegistro, type Registro } from "./explorar-registro.ts";
import { sinFuentes, sinPlantilla } from "./explorar-texto.ts";
import { enLista } from "./traductor.ts";

const lista = (x: (string | undefined)[]) => x.filter((y): y is string => !!y);

/** Todo lo que se puede encontrar en un idioma, en el orden de los planes. Solo páginas que existen: nada planificado. */
export function registros(idioma = original()): Registro[] {
  let r = leidos.get(idioma);
  if (!r) leidos.set(idioma, (r = leer(idioma)));
  return r;
}
const leidos = new Map<string, Registro[]>(); // los usan el índice y la página: se leen una vez por proceso

function leer(idioma: string): Registro[] {
  const ir = urlEn(idioma);
  const sinTraducir = (cobertura: string) => (cobertura === "ninguna" ? { sinTraducir: original() } : {});
  const salida: Registro[] = [];
  const caminos = carreras(idioma);

  for (const c of caminos)
    salida.push({
      tipo: "camino", href: ir(c), titulo: c.titulo, lugar: c.vertical?.nombre, capacidades: lista([c.objetivo]), temas: lista([c.descripcion]),
      cuerpo: inicio(c, idioma)?.html ?? "", ...sinTraducir(estadoCarrera(c, idioma).cobertura),
    });

  // Un tramo común está en varios caminos y su avance es uno solo: va una vez, con la dirección del primero que lo usa.
  const tramos = new Map<string, { m: Materia; en: string[] }>();
  for (const m of todasLasMaterias(idioma)) {
    const clave = `${m.ambito}/${m.id}`;
    const titulo = caminos.find((c) => c.id === m.carrera)!.titulo;
    const ya = tramos.get(clave);
    if (ya) ya.en.push(titulo);
    else tramos.set(clave, { m, en: [titulo] });
  }
  for (const { m, en } of tramos.values()) {
    const lugar = enLista(idioma, en);
    salida.push({
      tipo: "tramo", href: ir(m.carrera, "tramos", m.id), titulo: m.titulo, lugar, capacidades: lista([m.objetivo, m.construir?.que]),
      temas: [...(m.contenidos ?? []), ...(m.entender ?? [])], cuerpo: "", ...sinTraducir(estadoMateria(m, idioma).cobertura),
    });
    for (const k of m.clases.filter((x) => x.carpeta)) {
      const c = leerClase(m, k, idioma);
      const lecturas = c.pasos.filter((p) => p.tipo === "lectura" && typeof p.archivo === "string");
      salida.push({
        tipo: "clase", href: ir(m.carrera, "tramos", m.id, numero(k)), titulo: c.titulo, lugar: `${m.titulo} · ${lugar}`,
        capacidades: lista([...c.objetivos, c.construir?.que]), temas: c.entender ?? [], cuerpo: lecturas.map((p) => html(c, p.archivo as string).html).join("\n"),
        ...sinTraducir(estadoTraduccion(c.dir, archivosDeClase(c), idioma).cobertura),
      });
    }
    for (const u of (m.desafios ?? []).filter((x) => x.carpeta)) {
      const d = desafio(m, u, idioma);
      salida.push({
        tipo: "desafio", href: ir(m.carrera, "tramos", m.id, "desafios", numeroDesafio(d)), titulo: d.titulo, lugar: `${m.titulo} · ${lugar}`,
        capacidades: d.objetivos, temas: [], cuerpo: htmlDesafio(d, "consigna.md").html, ...sinTraducir(estadoTraduccion(d.dir, archivosDeDesafio(d), idioma).cobertura),
      });
    }
  }

  for (const c of cursos(idioma)) {
    const tipo = c.coleccion === "atajos" ? "atajo" : "capsula";
    const t = textosDe(c, idioma);
    const borrador = c.borrador ? { borrador: true } : {};
    const partes = conMaterial(c).flatMap((u) => {
      const lecciones = leccionesDe(c, u, idioma);
      return escritas(u).map((k): Registro => {
        const x = capsula(c, u, k, idioma);
        return {
          tipo, href: urlParte(idioma, c, u, k), titulo: x.titulo, lugar: `${c.titulo} · ${t("capsulas.hilo", { n: u.numero, titulo: u.titulo })}`,
          capacidades: [], temas: [], cuerpo: lecciones?.de(k.numero).lectura ?? x.partes.map((p) => `${p.titulo ? `<h2>${p.titulo}</h2>` : ""}${p.html}`).join("\n"), ...sinTraducir(x.cobertura), ...borrador,
        };
      });
    });
    salida.push({
      tipo, href: urlCurso(idioma, c), titulo: c.titulo, lugar: t(tipo === "atajo" ? "atajos.rotulo" : "capsulas.rotuloCurso"), capacidades: [],
      temas: lista([c.descripcion]), cuerpo: inicioCurso(c, idioma)?.html ?? "", ...borrador,
    }, ...partes);
  }
  const cuerpos = sinPlantilla(salida.map((r) => sinFuentes(r.cuerpo)));
  return salida.map((r, i) => ({ ...r, cuerpo: cuerpos[i] }));
}

// De lo que escribe Pagefind solo van la búsqueda y sus datos: la interfaz es la del sitio, y la búsqueda corre sin su
// worker (explorar-cliente.ts), que repite el mismo código.
const NECESARIO = /^(pagefind\.js|pagefind-entry\.json|wasm\.[\w-]+\.pagefind|(fragment|index|filter)\/.+|pagefind\.[\w-]+\.pf_meta)$/;

async function armar(): Promise<Map<string, Uint8Array>> {
  const sinErrores = (errores: string[], que: string) => {
    if (errores.length) throw new Error(`explorar: ${que}: ${errores.join("; ")}`);
  };
  // Una fórmula está dos veces en el HTML (la que se ve y la del lector de pantalla) y un diagrama trae su hoja de estilos.
  const { index, errors } = await createIndex({ excludeSelectors: [".katex", ".gufa-diagrama", "svg"] });
  sinErrores(errors, "no arrancó Pagefind");
  try {
    for (const idioma of idiomas())
      for (const [i, r] of registros(idioma).entries())
        sinErrores((await index!.addHTMLFile({ url: r.href, content: paginaDeRegistro(r, idioma, i) })).errors, r.href);
    const { files, errors } = await index!.getFiles();
    sinErrores(errors, "no se armó el índice");
    return new Map(files.filter((f) => NECESARIO.test(f.path)).map((f) => [f.path, f.content]));
  } finally {
    await index!.deleteIndex();
  }
}

let hecho: Promise<Map<string, Uint8Array>> | undefined;
/** Los archivos del índice, por su ruta en /medios/pagefind/. Se arman una vez por proceso. */
export const archivosDelIndice = () => (hecho ??= armar());
