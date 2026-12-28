// Grafo de correlatividades de la carrera, calculado en el build sin dependencias.
// Filas = pasos (de arriba hacia abajo), columnas = bloques. Devuelve coordenadas listas para dibujar en SVG.
// Solo usa tipos de contenido.ts, así se puede probar con node --test sin leer archivos.
import type { Carrera, ConNiveles, MateriaEnCarrera } from "./contenido";

export const MEDIDAS = {
  izquierda: 64, // columna con "Paso N"
  cabecera: 60, // fila con el nombre de cada bloque, en hasta dos renglones
  hueco: 164, // ancho de un lugar para una materia
  ancho: 150, // ancho de la caja de una materia
  alto: 74, // alto de la caja
  fila: 104, // alto de una fila (paso)
  abajo: 8,
  letras: 20, // letras por renglón del título, aproximado para 13px
  renglones: 3,
} as const;

export interface Nodo {
  id: string;
  titulo: string;
  renglones: string[];
  bloque: string;
  paso: number;
  x: number;
  y: number;
  ancho: number;
  alto: number;
  conContenido: boolean;
  final: boolean;
  requiere: string[]; // vacío en el proyecto final, salvo que haya optativas o recomendadas
  /** Lo que necesita de verdad: en lugar de uno que nadie exige, lo que pide ese (avance.ts). Igual a requiere con los niveles apagados. */
  necesita: string[];
  /** Los que pide y no espera, porque nadie los exige. */
  ayuda: string[];
  habilita: string[]; // los que la necesitan, sin contar al proyecto final
  juntoCon?: string;
  /** Los optativos o recomendados que se pueden sumar al mismo tiempo, lo diga este tramo o el otro. */
  siQueres: string[];
  /** Con los niveles prendidos, si ningún otro lo exige. */
  conNiveles?: ConNiveles;
}
export interface Flecha {
  de: string;
  a: string;
  d: string;
  /** Sale de uno que no hace falta esperar. */
  ayuda?: true;
}
export interface Carril {
  bloque: string;
  renglones: string[];
  x: number;
  ancho: number;
}
export interface Fila {
  paso: number;
  y: number;
}
export interface Grafo {
  ancho: number;
  alto: number;
  nodos: Nodo[];
  flechas: Flecha[]; // correlativas: de la que se necesita a la que la necesita
  juntas: Flecha[]; // pares que se cursan juntas, una vez por par
  carriles: Carril[];
  filas: Fila[];
  final?: Nodo;
}

const SIN_BLOQUE = "Otras materias";

/**
 * La materia que pide todas las demás (el proyecto final). Se dibuja sin flechas entrantes. Las que con los niveles prendidos son
 * optativas o recomendadas no cuentan, y ninguna de esas es la final.
 */
export function esFinal(m: MateriaEnCarrera, carrera: Carrera): boolean {
  if (m.con_niveles) return false;
  const otras = carrera.materias.filter((x) => x.id !== m.id && !x.con_niveles);
  return otras.length > 1 && otras.every((x) => m.requiere.includes(x.id));
}

/** Corta un título en renglones de hasta `letras` caracteres, sin partir palabras. Si sobra, termina en "…". */
export function cortar(texto: string, letras: number = MEDIDAS.letras, maximo: number = MEDIDAS.renglones): string[] {
  const renglones: string[] = [];
  for (const palabra of texto.split(/\s+/)) {
    const ultimo = renglones.at(-1);
    if (ultimo !== undefined && (ultimo + " " + palabra).length <= letras) renglones[renglones.length - 1] = `${ultimo} ${palabra}`;
    else renglones.push(palabra);
  }
  if (renglones.length <= maximo) return renglones;
  const recorte = renglones.slice(0, maximo);
  recorte[maximo - 1] = `${recorte[maximo - 1].replace(/[\s,.;:]+$/, "")}…`;
  return recorte;
}

const r = (n: number) => Math.round(n * 10) / 10;

export function calcularGrafo(carrera: Carrera, conContenido: Set<string>, sinBloque = SIN_BLOQUE): Grafo {
  const M = MEDIDAS;
  const final = carrera.materias.find((m) => esFinal(m, carrera));
  const comunes = carrera.materias.filter((m) => m !== final);
  const ids = new Set(carrera.materias.map((m) => m.id));
  const bloque = (m: MateriaEnCarrera) => m.bloque ?? sinBloque;

  // Filas: un paso por fila, en orden.
  const pasos = [...new Set(carrera.materias.map((m) => m.paso))].sort((a, b) => a - b);
  const filas: Fila[] = pasos.map((paso, i) => ({ paso, y: M.cabecera + i * M.fila }));
  const yDe = new Map(filas.map((f) => [f.paso, f.y]));

  // Carriles: un bloque por columna, en el orden en que aparecen; tan anchos como la celda más llena.
  const bloques = [...new Set(comunes.map(bloque))];
  const celda = (b: string, p: number) => comunes.filter((m) => bloque(m) === b && m.paso === p);
  const carriles: Carril[] = [];
  let x = M.izquierda;
  for (const b of bloques) {
    const lugares = Math.max(1, ...pasos.map((p) => celda(b, p).length));
    carriles.push({ bloque: b, renglones: cortar(b, Math.floor((lugares * M.hueco) / 8.5), 2), x, ancho: lugares * M.hueco });
    x += lugares * M.hueco;
  }
  const ancho = x;

  const materia = new Map(carrera.materias.map((m) => [m.id, m])), pide = (m: MateriaEnCarrera) => m.requiere.filter((id) => ids.has(id));
  const ayuda = (m: MateriaEnCarrera) => pide(m).filter((id) => materia.get(id)!.con_niveles);
  const necesita = (m: MateriaEnCarrera, vistos = new Set<string>()): string[] =>
    [...new Set(pide(m).flatMap((id) => {
      if (!materia.get(id)!.con_niveles) return [id];
      if (vistos.has(id)) return [];
      vistos.add(id);
      return necesita(materia.get(id)!, vistos);
    }))];
  const habilita = new Map<string, string[]>(carrera.materias.map((m) => [m.id, []])), ayudaA = new Map<string, string[]>(carrera.materias.map((m) => [m.id, []]));
  for (const m of comunes) {
    for (const id of necesita(m)) habilita.get(id)!.push(m.id);
    for (const id of ayuda(m)) ayudaA.get(id)!.push(m.id);
  }
  const siQueres = (m: MateriaEnCarrera) => (m.con_niveles ? [] : carrera.materias.filter((x) => x.con_niveles && (m.junto_con === x.id || x.junto_con === m.id)).map((x) => x.id));

  const nodos: Nodo[] = [];
  for (const c of carriles) {
    for (const p of pasos) {
      const enCelda = celda(c.bloque, p);
      const inicio = c.x + (c.ancho - enCelda.length * M.hueco) / 2;
      enCelda.forEach((m, i) => {
        nodos.push({
          id: m.id,
          titulo: m.titulo,
          renglones: cortar(m.titulo),
          bloque: c.bloque,
          paso: m.paso,
          x: r(inicio + i * M.hueco + (M.hueco - M.ancho) / 2),
          y: yDe.get(p)! + (M.fila - M.alto) / 2,
          ancho: M.ancho,
          alto: M.alto,
          conContenido: conContenido.has(m.id),
          final: false,
          requiere: pide(m),
          necesita: necesita(m),
          ayuda: ayuda(m),
          habilita: habilita.get(m.id)!,
          siQueres: siQueres(m),
          juntoCon: m.junto_con && ids.has(m.junto_con) ? m.junto_con : undefined,
          ...(m.con_niveles ? { conNiveles: m.con_niveles } : {}),
        });
      });
    }
  }

  let nodoFinal: Nodo | undefined;
  if (final) {
    const anchoFinal = Math.min(ancho - M.izquierda, M.hueco * 3 - (M.hueco - M.ancho));
    nodoFinal = {
      id: final.id,
      titulo: final.titulo,
      renglones: cortar(final.titulo, M.letras * 3, 1),
      bloque: bloque(final),
      paso: final.paso,
      x: r(M.izquierda + (ancho - M.izquierda - anchoFinal) / 2),
      y: yDe.get(final.paso)! + (M.fila - M.alto) / 2,
      ancho: anchoFinal,
      alto: M.alto,
      conContenido: conContenido.has(final.id),
      final: true,
      // Con todas las demás no hace falta nombrarlas. Si hay optativas o recomendadas, la lista dice cuáles pide, sin esas.
      requiere: carrera.materias.some((m) => m.con_niveles) ? carrera.materias.filter((m) => !m.con_niveles && final.requiere.includes(m.id)).map((m) => m.id) : [],
      necesita: carrera.materias.filter((m) => !m.con_niveles && final.requiere.includes(m.id)).map((m) => m.id),
      ayuda: [],
      habilita: [],
      siQueres: siQueres(final),
    };
    nodos.push(nodoFinal);
  }

  // Orden de lectura (y de Tab): por paso y, dentro del paso, de izquierda a derecha.
  nodos.sort((a, b) => a.y - b.y || a.x - b.x);
  const porId = new Map(nodos.map((n) => [n.id, n]));

  // Puertos: las flechas que salen o llegan a una caja se reparten a lo ancho, ordenadas por posición del otro extremo.
  const puerto = (n: Nodo, otros: string[], otro: string) => {
    const orden = [...otros].sort((a, b) => porId.get(a)!.x - porId.get(b)!.x || porId.get(a)!.y - porId.get(b)!.y);
    const i = orden.indexOf(otro);
    const margen = 18;
    return orden.length === 1 ? n.x + n.ancho / 2 : n.x + margen + ((n.ancho - 2 * margen) * i) / (orden.length - 1);
  };

  const flechas: Flecha[] = [];
  for (const n of nodos) {
    if (n.final) continue;
    for (const req of [...n.necesita, ...n.ayuda]) {
      const o = porId.get(req)!;
      if (o.final) continue;
      const x1 = puerto(o, [...o.habilita, ...ayudaA.get(req)!], n.id), y1 = o.y + o.alto;
      const x2 = puerto(n, [...n.necesita, ...n.ayuda], req), y2 = n.y - 6; // deja lugar a la punta
      let d: string;
      if (y2 > y1) {
        const curva = Math.min(48, (y2 - y1) / 2 + 12);
        d = `M${r(x1)} ${r(y1)} C${r(x1)} ${r(y1 + curva)} ${r(x2)} ${r(y2 - curva)} ${r(x2)} ${r(y2)}`;
      } else {
        // Misma fila (o hacia arriba): de costado.
        const derecha = o.x < n.x;
        const sx = derecha ? o.x + o.ancho : o.x, tx = derecha ? n.x - 6 : n.x + n.ancho + 6;
        const sy = o.y + o.alto / 2, ty = n.y + n.alto / 2;
        d = `M${r(sx)} ${r(sy)} C${r((sx + tx) / 2)} ${r(sy)} ${r((sx + tx) / 2)} ${r(ty)} ${r(tx)} ${r(ty)}`;
      }
      flechas.push({ de: req, a: n.id, d, ...(n.ayuda.includes(req) ? { ayuda: true as const } : {}) });
    }
  }

  const juntas: Flecha[] = [];
  const vistos = new Set<string>();
  for (const n of nodos) {
    // Con uno que nadie exige no es «se cursan juntos»: lo dice la lista, como una opción.
    if (!n.juntoCon || n.conNiveles || porId.get(n.juntoCon)!.conNiveles) continue;
    const clave = [n.id, n.juntoCon].sort().join("|");
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    const o = porId.get(n.juntoCon)!;
    const [a, b] = n.x <= o.x ? [n, o] : [o, n];
    let d: string;
    if (a.y === b.y) {
      d = `M${r(a.x + a.ancho)} ${r(a.y + a.alto / 2)} L${r(b.x)} ${r(b.y + b.alto / 2)}`;
    } else if (b.x - a.x >= a.ancho) {
      // En diagonal: de esquina a esquina.
      const [sy, ty] = a.y < b.y ? [a.y + a.alto - 10, b.y + 10] : [a.y + 10, b.y + b.alto - 10];
      d = `M${r(a.x + a.ancho)} ${r(sy)} L${r(b.x)} ${r(ty)}`;
    } else {
      const [arriba, abajo] = a.y <= b.y ? [a, b] : [b, a];
      const sx = arriba.x + arriba.ancho - 12, sy = arriba.y + arriba.alto, tx = abajo.x + abajo.ancho - 12, ty = abajo.y;
      d = `M${r(sx)} ${r(sy)} L${r(tx)} ${r(ty)}`;
    }
    juntas.push({ de: a.id, a: b.id, d });
  }

  return {
    ancho,
    alto: M.cabecera + pasos.length * M.fila + M.abajo,
    nodos,
    flechas,
    juntas,
    carriles,
    filas,
    final: nodoFinal,
  };
}
