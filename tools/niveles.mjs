// El nivel de una clase en tramo.json: «esencial» o «profundizar» (docs/formato.md). Sin nivel, la clase se ve siempre, como
// una esencial. Como quien estudia puede ocultar las de profundizar, una que se ve siempre no puede requerir una de esas.

// Los niveles se prenden camino por camino, con "niveles": true en su línea de caminos.json, y vienen apagados. Apagados, el
// sitio no ve nada de esto: ni el nivel de las clases, ni la declaración del tramo, ni su objetivo_con_niveles, ni los previos
// alternativos (requiere_con_niveles), ni los tramos optativos o recomendados (con_niveles). Un tramo común puede estar prendido en un camino y apagado en otro: se decide al leerlo para un camino.

/** Los valores de nivel, para el mensaje de uno que no vale. */
export const NIVELES = ["esencial", "profundizar"];

/** Lo que dice el plan de un camino, en "con_niveles", de un tramo que con los niveles prendidos no exige ningún otro. */
export const CON_NIVELES = ["optativo", "recomendado"];

/** Lo que declara un tramo en "niveles": todas sus clases tienen nivel, o ninguna, a propósito. */
export const DECLARACIONES = ["marcados", "sin-cambios"];

/**
 * Si se puede prender algún camino en caminos.json (tools/carrera.mjs). La prueba de cada tramo ya aplica los niveles (preguntasSegun),
 * pero falta el contenido: el nivel de las clases y la clase de cada pregunta. Hasta entonces va en false.
 */
export const EXAMEN_CON_NIVELES = false;

/** Lo que requiere un tramo del plan o una clase: con los niveles prendidos, requiere_con_niveles reemplaza entero a requiere. */
export const requiereCon = (x, prendidos) => (prendidos && x.requiere_con_niveles !== undefined ? x.requiere_con_niveles : x.requiere);

/** Un tramo del plan o una clase, con lo que requiere según los niveles y sin el campo alternativo. con_niveles queda solo con los niveles prendidos. */
export function requisitosSegun(x, prendidos) {
  if (!x || typeof x !== "object" || !("requiere_con_niveles" in x || "con_niveles" in x)) return x;
  const { requiere_con_niveles: _, con_niveles, ...resto } = x;
  return { ...resto, requiere: requiereCon(x, prendidos), ...(prendidos && con_niveles ? { con_niveles } : {}) };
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

/** Las preguntas de un banco sin su nivel ni su clase: las de una clase, y las de la prueba de un tramo con los niveles apagados. */
export const sinNivel = (preguntas) => preguntas.map(({ nivel: _, clase: _c, ...p }) => p);

/** Si un tramo es todo para profundizar. */
const todoProfundizar = (clases) => clases.length > 0 && clases.every((c) => c.nivel === "profundizar");

/** Los números de las clases que cuentan para la prueba: las que no son para profundizar o, si lo son todas, todas. */
export const clasesQueCuentan = (clases) => new Set(clases.filter((c) => c.nivel !== "profundizar" || todoProfundizar(clases)).map((c) => c.numero));

/**
 * Las preguntas de la prueba de un tramo. Con los niveles apagados, todas y como siempre. Prendidos, solo las esenciales: las de una
 * clase que cuenta y sin "nivel": "profundizar". De una que no dice su clase no se supone nada, y no entra. No depende de si quien
 * estudia muestra u oculta las clases para profundizar. clases: las del tramo, con su nivel.
 */
export function preguntasSegun(preguntas, prendidos, clases) {
  if (!prendidos) return sinNivel(preguntas);
  const cuentan = clasesQueCuentan(clases);
  return preguntas.filter((q) => q.nivel !== "profundizar" && cuentan.has(q.clase)).map(({ nivel: _, ...q }) => q);
}

/**
 * Los tramos que hoy pide algún otro y que con los niveles nadie pediría, o que no frenarían a nadie por ser todo para profundizar.
 * Prender los niveles hace optativas algunas clases, no tramos enteros. materias: el plan, sin leer según los niveles. clases: id de
 * clase («contar/01») → { nivel }. → [{ id, motivo }], con motivo "nadie-lo-pide" o "todo-profundizar".
 */
export function salenDelEsquema(materias, clases) {
  const pedidos = (prendidos) => new Set(materias.flatMap((m) => requiereCon(m, prendidos)));
  const con = pedidos(true), de = new Map();
  for (const [id, clase] of clases) de.set(id.split("/")[0], [...(de.get(id.split("/")[0]) ?? []), clase]);
  return materias.flatMap(({ id }) => {
    if (!pedidos(false).has(id)) return [];
    if (!con.has(id)) return [{ id, motivo: "nadie-lo-pide" }];
    return todoProfundizar(de.get(id) ?? []) ? [{ id, motivo: "todo-profundizar" }] : [];
  });
}

/**
 * Los errores de con_niveles en el plan de un camino con los niveles prendidos: un tramo que deja de pedirse lo dice, y lo dice solo ese.
 * «optativo» es uno con todas sus clases para profundizar; «recomendado», uno con alguna que no lo es y que ningún otro pide. Uno que
 * no se pide tampoco con los niveles apagados no cambia con ellos: no lo lleva. Los argumentos son los de salenDelEsquema. → frases.
 */
export function erroresDeConNiveles(materias, clases) {
  const salen = new Map(salenDelEsquema(materias, clases).map((x) => [x.id, x.motivo])), pedidos = new Set(materias.flatMap((m) => m.requiere)), con = new Set(materias.flatMap((m) => requiereCon(m, true)));
  return materias.flatMap(({ id, con_niveles: dice }) => {
    const suyas = [...clases].filter(([clase]) => clase.split("/")[0] === id).map(([, c]) => c), profundiza = todoProfundizar(suyas), va = profundiza ? "optativo" : "recomendado";
    if (!dice) {
      if (!salen.has(id)) return [];
      const porque = salen.get(id) === "nadie-lo-pide" ? "hoy otro tramo lo pide y, con requiere_con_niveles, no lo pide ninguno" : "todas sus clases son para profundizar, y no frenaría a los tramos que lo piden";
      return [`con los niveles prendidos ${id} deja de ser parte del camino: ${porque}. Si es a propósito, ponele "con_niveles": "${va}"`];
    }
    const mal = `${id} dice "con_niveles": "${dice}"`;
    if (!pedidos.has(id)) return [`${mal}, y ningún tramo lo pide tampoco con los niveles apagados: sacalo`];
    if (dice === "optativo") return profundiza ? [] : [`${mal}, y no todas sus clases son para profundizar: ${con.has(id) ? "sacalo" : 'va "recomendado"'}`];
    if (profundiza) return [`${mal}, y todas sus clases son para profundizar: va "optativo"`];
    return con.has(id) ? [`${mal}, y con los niveles prendidos lo pide otro tramo: sacalo, o sacalo de los previos (requiere_con_niveles) de quien lo pide`] : [];
  });
}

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
