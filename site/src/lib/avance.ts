// El avance de una persona en una carrera, materia por materia: aprobada, en curso, para cursar ya o bloqueada.
// Lo usa la página Mi avance en el navegador, con los pasos que guardó la cuenta o este navegador.
// Sin dependencias, así se prueba con node --test (tools/avance.test.mjs).
//
// El avance de una clase se guarda con el ámbito de su materia: la carrera o, si la materia es común, su base. Por eso
// una materia común aprobada en una carrera aparece aprobada en todas las que la usan: las dos piden el mismo ámbito.

export interface MateriaDelPlan {
  id: string;
  titulo: string;
  paso: number;
  /** Las correlativas dentro de la carrera. */
  requiere: string[];
  /** A dónde lleva su cuadrado: la materia o, si todavía no tiene material, su lugar en las correlatividades. */
  href: string;
  /** Con qué id se guarda su avance (carrera o base). Sin material, no hay. */
  ambito?: string;
  /** Cuántas clases tiene su programa, publicadas o no. */
  clasesEnPrograma: number;
  /** Las clases publicadas y cuántos pasos tiene cada una. */
  clases: { id: string; pasos: number }[];
}

export type Estado = "aprobada" | "en-curso" | "disponible" | "bloqueada";

export interface AvanceMateria {
  estado: Estado;
  /** Clases con todos sus pasos completos. */
  clasesHechas: number;
  /** Clases del programa (publicadas o no). */
  clasesTotal: number;
  clasesPublicadas: number;
  /** Correlativas que todavía no aprobó, en el orden del plan. */
  faltan: string[];
}

/** Pasos completos de una clase según dónde esté guardado el avance (la cuenta o el navegador). */
export type Hechos = (ambito: string, clase: string) => number;

/**
 * Aprobada: terminó todas las clases del programa (todas publicadas y con todos sus pasos). No hay notas: aprobar es terminar.
 * En curso: completó algún paso y todavía no la aprobó.
 * Disponible: no empezó y tiene aprobadas sus correlativas.
 * Bloqueada: no empezó y le falta alguna correlativa.
 */
export function avanceDeCarrera(plan: MateriaDelPlan[], hechos: Hechos): Map<string, AvanceMateria> {
  const propio = new Map(
    plan.map((m) => {
      const pasos = (c: { id: string; pasos: number }) => (m.ambito ? Math.min(hechos(m.ambito, c.id), c.pasos) : 0);
      const clasesHechas = m.clases.filter((c) => c.pasos > 0 && pasos(c) >= c.pasos).length;
      const algo = m.clases.some((c) => pasos(c) > 0);
      const aprobada = m.clasesEnPrograma > 0 && m.clases.length >= m.clasesEnPrograma && clasesHechas === m.clases.length;
      return [m.id, { aprobada, algo, clasesHechas }];
    }),
  );
  const resultado = new Map<string, AvanceMateria>();
  for (const m of plan) {
    const p = propio.get(m.id)!;
    const faltan = m.requiere.filter((r) => !propio.get(r)?.aprobada);
    const estado: Estado = p.aprobada ? "aprobada" : p.algo ? "en-curso" : faltan.length === 0 ? "disponible" : "bloqueada";
    resultado.set(m.id, { estado, clasesHechas: p.clasesHechas, clasesTotal: m.clasesEnPrograma, clasesPublicadas: m.clases.length, faltan });
  }
  return resultado;
}

/** Cuántas materias hay en cada estado. */
export function contar(avance: Map<string, AvanceMateria>): Record<Estado, number> {
  const n: Record<Estado, number> = { aprobada: 0, "en-curso": 0, disponible: 0, bloqueada: 0 };
  for (const a of avance.values()) n[a.estado]++;
  return n;
}

/** Lo que este navegador guardó de una clase (ver clase.ts): pasos completos, entregas y respuestas. */
export interface EstadoLocal {
  completos: string[];
  entregas: Record<string, string>;
  autoev: Record<string, { respuesta: string; correcta: boolean | null }>;
}

/** Lee lo guardado de una clase, tolerando lo que no tenga forma. null si no hay nada. */
export function leerEstadoLocal(texto: string | null): EstadoLocal | null {
  if (!texto) return null;
  try {
    const e = JSON.parse(texto);
    if (!e || typeof e !== "object") return null;
    const completos = Array.isArray(e.completos) ? e.completos.filter((x: unknown) => typeof x === "string") : [];
    const entregas = e.entregas && typeof e.entregas === "object" ? e.entregas : {};
    const autoev = e.autoev && typeof e.autoev === "object" ? e.autoev : {};
    if (!completos.length && !Object.keys(entregas).length && !Object.keys(autoev).length) return null;
    return { completos: [...new Set<string>(completos)], entregas, autoev };
  } catch {
    return null;
  }
}

/** El cuerpo para POST /api/progreso/fusionar: cada clase con algo guardado en el navegador, con su versión. */
export function cuerpoFusion(
  catalogo: { ambito: string; clase: string; version: string }[],
  local: (ambito: string, clase: string) => EstadoLocal | null,
): { clases: ({ carrera: string; clase: string; version: string } & EstadoLocal)[] } {
  const clases = [];
  const vistas = new Set<string>();
  for (const { ambito, clase, version } of catalogo) {
    if (vistas.has(`${ambito} ${clase}`)) continue;
    vistas.add(`${ambito} ${clase}`);
    const e = local(ambito, clase);
    if (e) clases.push({ carrera: ambito, clase, version, ...e });
  }
  return { clases };
}
