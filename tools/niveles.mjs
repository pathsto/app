// El nivel de una clase en tramo.json: «esencial» o «profundizar» (docs/formato.md). Sin nivel, la clase se ve siempre, como
// una esencial. Como quien estudia puede ocultar las de profundizar, una que se ve siempre no puede requerir una de esas.

// Los niveles se prenden camino por camino, con "niveles": true en su línea de caminos.json, y vienen apagados. Apagados, el
// sitio no ve nada de esto: ni el nivel de las clases, ni la declaración del tramo, ni su objetivo_con_niveles, ni los previos
// alternativos (requiere_con_niveles). Un tramo común puede estar prendido en un camino y apagado en otro: se decide al leerlo para un camino.

/** Los valores de nivel, para el mensaje de uno que no vale. */
export const NIVELES = ["esencial", "profundizar"];

/** Lo que declara un tramo en "niveles": todas sus clases tienen nivel, o ninguna, a propósito. */
export const DECLARACIONES = ["marcados", "sin-cambios"];

/**
 * Si la prueba de cada tramo ya aplica los niveles. Mientras no, no se puede prender ningún camino (tools/carrera.mjs): la
 * prueba seguiría preguntando por las clases que el sitio dice que no hacen falta.
 */
export const EXAMEN_CON_NIVELES = false;

/** Lo que requiere un tramo del plan o una clase: con los niveles prendidos, requiere_con_niveles reemplaza entero a requiere. */
export const requiereCon = (x, prendidos) => (prendidos && x.requiere_con_niveles !== undefined ? x.requiere_con_niveles : x.requiere);

/** Un tramo del plan o una clase, con lo que requiere según los niveles y sin el campo alternativo. */
export function requisitosSegun(x, prendidos) {
  if (!x || typeof x !== "object" || !("requiere_con_niveles" in x)) return x;
  const { requiere_con_niveles: _, ...resto } = x;
  return { ...resto, requiere: requiereCon(x, prendidos) };
}

/** El plan de un camino (o su índice), ya normalizado, según los niveles. */
export const planSegun = (plan, prendidos) => ({ ...plan, materias: plan.materias.map((m) => requisitosSegun(m, prendidos)) });

/** Las clases de un tramo según los niveles: apagados, ninguna tiene nivel. */
export const clasesSegun = (clases, prendidos) => (prendidos ? clases : clases.map(({ nivel: _, ...c }) => c));

/** Un tramo (tramo.json) según los niveles, sin su declaración, que es solo para el validador. */
export function tramoSegun(tramo, prendidos) {
  const { niveles: _, objetivo_con_niveles, ...resto } = tramo;
  return { ...resto, ...(prendidos && objetivo_con_niveles ? { objetivo_con_niveles } : {}), clases: clasesSegun(tramo.clases, prendidos) };
}

/**
 * Los errores de objetivo_con_niveles: está en el tramo y en todas sus traducciones, o en ninguno. Vale también con los niveles
 * apagados, para que se vea al escribirlo. traducciones: [{ ruta, datos }], con datos null si el archivo no existe.
 */
export function erroresDeObjetivo(tramo, ruta, traducciones) {
  const tiene = (x) => typeof x?.objetivo_con_niveles === "string" && x.objetivo_con_niveles.trim() !== "";
  return traducciones.flatMap(({ ruta: otra, datos }) => {
    if (tiene(tramo) && !tiene(datos)) return [`${otra}: ${datos ? "le falta" : "no existe, y tiene que traducir"} "objetivo_con_niveles", que está en ${ruta}`];
    if (!tiene(tramo) && datos && "objetivo_con_niveles" in datos) return [`${ruta}: le falta "objetivo_con_niveles", que está en ${otra}`];
    return [];
  });
}

/** Las preguntas de un banco sin su nivel, que el sitio todavía no usa. */
export const sinNivel = (preguntas) => preguntas.map(({ nivel: _, ...p }) => p);

/** Los errores de la declaración de un tramo. Que falte es un error solo en un camino con los niveles prendidos. */
export function erroresDeDeclaracion(tramo, ruta, prendidos = false) {
  const con = tramo.clases.filter((c) => c.nivel).map((c) => c.numero), sin = tramo.clases.filter((c) => !c.nivel).map((c) => c.numero);
  const cuales = (xs) => (xs.length === 1 ? `la clase ${xs[0]}` : `las clases ${xs.join(", ")}`);
  if (tramo.niveles === "marcados" && sin.length) return [`${ruta}: dice "niveles": "marcados" y a ${cuales(sin)} le falta su nivel`];
  if (tramo.niveles === "sin-cambios" && con.length) return [`${ruta}: dice "niveles": "sin-cambios" y tiene nivel en ${cuales(con)}`];
  if (tramo.niveles === undefined && prendidos) return [`${ruta}: a ${tramo.id} le falta decir "niveles": "marcados" (todas sus clases tienen nivel) o "sin-cambios" (ninguna, a propósito). El camino tiene los niveles prendidos`];
  return [];
}

/** El camino más corto de un id hasta él mismo por lo que requiere cada uno (Map id → ids), con las dos puntas, o null. */
export function vuelta(requiere, id) {
  const vistos = new Set();
  const cola = [[id]];
  for (const camino of cola) {
    for (const r of requiere.get(camino.at(-1)) ?? []) {
      if (r === id) return [...camino, r];
      if (vistos.has(r)) continue;
      vistos.add(r);
      cola.push([...camino, r]);
    }
  }
  return null;
}

/**
 * Los errores de nivel. clases: id («contar/01») → { nivel, requiere, ruta, base }. base es el repo de una clase de un
 * tramo común, y falta en las del repo que se valida. Si toda la cadena de una clase común queda en su base, el error lo
 * da la validación de esa base; si sale de ella (al camino o a otra base), solo se ve desde el camino, y va acá.
 */
export function erroresDeNivel(clases) {
  const errores = [];
  for (const [id, clase] of clases) {
    if (clase.nivel === "profundizar") continue;
    const cadena = haciaProfundizar(clases, id);
    if (!cadena) continue;
    const ultima = cadena.at(-1);
    const directa = cadena.length === 2;
    const como = directa ? `requiere ${ultima}` : `requiere ${ultima} a través de otras (${cadena.join(" → ")})`;
    const es = clase.nivel ? "es esencial" : "no tiene nivel, así que se ve siempre,";
    const arreglo = directa ? `cambiá el nivel de una de las dos o sacá ese requisito de su clase.json` : `cambiá el nivel de ${ultima} o sacá uno de los requisitos de la cadena, en el clase.json de quien lo pide`;
    errores.push(`${clase.ruta}: ${id} ${es} y ${como}, que es para profundizar y se puede ocultar: ${arreglo}`);
  }
  return errores;
}

/**
 * La cadena de requisitos más corta desde una clase hasta una de profundizar, con las dos puntas, o null. Un ciclo no la
 * cuelga. Desde una clase común, la que queda entera en su base no cuenta, y se sigue buscando otra que salga.
 */
function haciaProfundizar(clases, desde) {
  const { base } = clases.get(desde);
  const vistas = new Set([desde]);
  const cola = [[desde]];
  for (const cadena of cola) {
    for (const id of clases.get(cadena.at(-1))?.requiere ?? []) {
      if (vistas.has(id)) continue;
      vistas.add(id);
      const hasta = [...cadena, id];
      if (clases.get(id)?.nivel !== "profundizar") cola.push(hasta);
      else if (!base || hasta.some((x) => clases.get(x).base !== base)) return hasta;
    }
  }
  return null;
}
