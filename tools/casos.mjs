// Los casos y la lista de la evaluación de una materia (evaluacion en materia.json), leídos del Markdown sin dependencias:
// lo usan el validador, el build del sitio y los tests.
//
// casos.md: cada caso es una sección ## cuyo título termina en su id antes de « · » («## Caso A · Los accidentes del
// barrio» es el caso A, «## Caso A2 · Variante (otro día)» es el A2). Las preguntas son la lista numerada (1. …) antes del
// primer ### de la sección, y desde ese ### hasta el final de la sección es «Para comparar»: el sitio lo muestra recién
// cuando quien estudia dice que respondió. Una sección termina en el próximo ## o en una línea ---. Lo que no es un caso
// declarado (la introducción, el cierre) se muestra tal cual.
//
// lista.md: cada criterio es una sección ## con casillas (- [ ] …). La primera lista de casillas de la sección es la de
// «logrado» y la siguiente, si hay, la de «destacado». Las casillas se numeran en orden en todo el archivo, como en la
// página (data-casilla), así un intento guardado dice qué casillas marcó por su número.
// Cada casilla puede llevar un id en un comentario al final de su renglón (<!-- c01 -->), igual en todos los idiomas. No
// cambia cuando la casilla se mueve o se retoca, y no se reutiliza: con eso, un intento sigue apuntando a su casilla aunque
// cambie la lista (tools/versiones.mjs). El sitio no lo muestra.

const VALLA = /^\s*(```|~~~)/;
export const CASILLA = /^\s{0,3}[-*+] \[[ xX]\] /;
const SEPARADOR = /^\s{0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/;

const ID_CASILLA = /[ \t]*<!--[ \t]*(c\d{2,})[ \t]*-->[ \t]*$/;

/** La lista sin los ids de sus casillas: lo que se muestra, y lo que cuenta para la huella de su traducción. */
export const sinIds = (md) => md.split("\n").map((x) => (CASILLA.test(x) ? x.replace(/\r$/, "").replace(ID_CASILLA, "") + (x.endsWith("\r") ? "\r" : "") : x)).join("\n");

/** Las líneas de un Markdown con una marca de si están dentro de un bloque de código (``` o ~~~). Saca el frontmatter. */
function lineas(md) {
  const todas = md.replace(/\r\n?/g, "\n").replace(/^---\n[\s\S]*?\n---\n/, "").split("\n");
  let enCodigo = false;
  return todas.map((texto) => {
    const valla = VALLA.test(texto);
    const r = { texto, codigo: enCodigo || valla };
    if (valla) enCodigo = !enCodigo;
    return r;
  });
}

/** El id de un caso a partir del título de su sección: la última palabra antes de « · ». «Caso A2 · Variante» → A2. */
export function idDeTitulo(titulo) {
  const antes = titulo.split(" · ")[0].replace(/[*_`]/g, "").trim();
  return antes.split(/\s+/).at(-1) ?? "";
}

/**
 * Parte casos.md en bloques, en orden: { tipo: "md", md } para lo que no es un caso declarado y
 * { tipo: "caso", id, titulo, enunciado, preguntas, comparar } para cada caso cuyo id está en ids.
 * enunciado y comparar son Markdown; preguntas es cuántas preguntas numeradas tiene antes de «Para comparar».
 */
export function partesDeCasos(md, ids) {
  const declarados = new Set(ids);
  const bloques = [];
  let suelto = [];
  let caso = null;
  const cerrarSuelto = () => {
    if (suelto.join("\n").trim()) bloques.push({ tipo: "md", md: suelto.join("\n").trim() });
    suelto = [];
  };
  const cerrarCaso = () => {
    if (!caso) return;
    bloques.push({
      tipo: "caso",
      id: caso.id,
      titulo: caso.titulo,
      enunciado: caso.enunciado.join("\n").trim(),
      preguntas: caso.preguntas,
      comparar: caso.comparar ? caso.comparar.join("\n").trim() : "",
      tieneComparar: caso.comparar !== null,
    });
    caso = null;
  };
  for (const { texto, codigo } of lineas(md)) {
    const h2 = !codigo && /^##\s+(.+?)\s*#*\s*$/.exec(texto);
    if (h2 && !texto.startsWith("###")) {
      cerrarCaso();
      const id = idDeTitulo(h2[1]);
      if (declarados.has(id)) {
        cerrarSuelto();
        caso = { id, titulo: h2[1].trim(), enunciado: [], preguntas: 0, comparar: null };
        continue;
      }
      suelto.push(texto);
      continue;
    }
    if (!codigo && SEPARADOR.test(texto) && caso) {
      cerrarCaso();
      continue;
    }
    if (!caso) {
      // Los separadores entre casos no se muestran sueltos.
      if (!(!codigo && SEPARADOR.test(texto))) suelto.push(texto);
      continue;
    }
    if (caso.comparar === null && !codigo && /^###\s+/.test(texto)) {
      caso.comparar = [];
      continue;
    }
    if (caso.comparar !== null) caso.comparar.push(texto);
    else {
      caso.enunciado.push(texto);
      if (!codigo && /^\d+[.)]\s+\S/.test(texto)) caso.preguntas++;
    }
  }
  cerrarCaso();
  cerrarSuelto();
  return bloques;
}

/**
 * Los criterios de una lista de casillas: [{ titulo, seccion, logrado: [número de casilla], destacado: [número de casilla] }],
 * en orden, uno por cada sección ## que tenga casillas (seccion: qué ## del archivo es, contando desde 0 también los que no
 * tienen casillas). Las casillas antes del primer ## no son de ningún criterio, pero
 * cuentan en la numeración. total: cuántas casillas hay en el archivo. casillas: el id (null si no tiene) y el texto de cada
 * una, en orden.
 */
export function estructuraDeLista(md) {
  const criterios = [];
  const casillas = [];
  let secciones = 0;
  let actual = null;
  let grupo = -1; // la lista de casillas dentro de la sección: 0 logrado, 1 o más destacado
  let enLista = false;
  let n = 0;
  for (const { texto, codigo } of lineas(md)) {
    if (codigo) {
      enLista = false;
      continue;
    }
    const h2 = /^##\s+(.+?)\s*#*\s*$/.exec(texto);
    if (h2 && !texto.startsWith("###")) {
      actual = { titulo: h2[1].trim(), seccion: secciones++, logrado: [], destacado: [] };
      criterios.push(actual);
      grupo = -1;
      enLista = false;
      continue;
    }
    if (CASILLA.test(texto)) {
      if (!enLista) grupo++;
      enLista = true;
      const i = n++;
      casillas.push({ id: ID_CASILLA.exec(texto)?.[1] ?? null, texto: texto.replace(ID_CASILLA, "").replace(CASILLA, "").trim() });
      if (actual) (grupo === 0 ? actual.logrado : actual.destacado).push(i);
      continue;
    }
    // Un renglón en blanco o la continuación de un ítem (con sangría) no corta la lista; otro texto, sí.
    if (texto.trim() && !/^\s/.test(texto)) enLista = false;
  }
  return { criterios: criterios.filter((c) => c.logrado.length + c.destacado.length > 0), total: n, casillas };
}

/**
 * Lo que un esquema no puede chequear de los casos. config es evaluacion de materia.json (con casos), md el texto de
 * casos.md y lista el de la lista (o null si no hay). Devuelve los errores como textos, sin la ruta del archivo.
 */
export function erroresDeCasos(config, md, lista) {
  const errores = [];
  const pares = config.casos.pares;
  const ids = pares.flatMap((p) => [p.caso, p.variante]);
  const vistos = new Set();
  for (const id of ids) {
    if (vistos.has(id)) errores.push(`el caso ${id} está en más de un par`);
    vistos.add(id);
  }
  for (const p of pares) {
    if (p.caso === p.variante) errores.push(`el caso ${p.caso} es su propia variante`);
    for (const id of p.consigna_incierta ?? []) if (id !== p.caso && id !== p.variante) errores.push(`consigna_incierta nombra el caso ${id}, que no es del par ${p.caso} y ${p.variante}`);
  }
  const casos = partesDeCasos(md, ids).filter((b) => b.tipo === "caso");
  for (const id of vistos) {
    const n = casos.filter((c) => c.id === id).length;
    if (n === 0) errores.push(`no tiene el caso ${id}: va una sección «## … ${id} · título»`);
    if (n > 1) errores.push(`tiene ${n} secciones del caso ${id}`);
  }
  for (const c of casos) {
    if (!c.preguntas) errores.push(`el caso ${c.id} no tiene preguntas numeradas (1. …) antes de «Para comparar»`);
    if (!c.tieneComparar) errores.push(`el caso ${c.id} no tiene «Para comparar»: va un ### después de las preguntas`);
    else if (!c.comparar) errores.push(`el «Para comparar» del caso ${c.id} está vacío`);
  }
  if (lista === null) errores.push("los casos se cotejan con la lista, y la evaluación no tiene lista");
  return errores;
}

/** Lo mismo de lista_revisiones: que sean de criterios de la lista. */
export function erroresDeRevisiones(revisiones, lista) {
  if (lista === null) return ["dice revisiones en lista_revisiones, y la evaluación no tiene lista"];
  const { criterios } = estructuraDeLista(lista);
  return Object.keys(revisiones).filter((n) => Number(n) > criterios.length).map((n) => `lista_revisiones nombra el criterio ${n}, que no existe: la lista tiene ${criterios.length} criterio(s) con casillas`);
}

/** Lo que un esquema no puede chequear de los criterios esenciales: que nombren criterios de la lista. */
export function erroresDeEsenciales(esenciales, lista) {
  if (lista === null) return ["marca criterios esenciales, y la evaluación no tiene lista"];
  const { criterios } = estructuraDeLista(lista);
  const errores = [];
  for (const n of esenciales) if (n > criterios.length) errores.push(`el criterio esencial ${n} no existe: la lista tiene ${criterios.length} criterio(s) con casillas`);
  if (new Set(esenciales).size !== esenciales.length) errores.push("repite un criterio esencial");
  return errores;
}
