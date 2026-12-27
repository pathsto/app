// El borrador de la lista de Evaluarte, cuando el avance va de un dispositivo a otro (docs/llevar-avance.md, «Vaciar la lista»).
// Vaciar es una acción que viaja: deja una marca en una clave propia, y esa marca saca el borrador vaciado y sus copias
// anteriores, por lista y por versión. No se guía por la hora. Cada borrador dice quién es (id), cuántas ediciones tiene de cada
// página abierta (ediciones) y qué vaciados ya conocía cuando se empezó (vio). Con eso, frente a un vaciado que no conocía:
//   - si el vaciado ya había visto todas sus ediciones, es una copia anterior y se saca;
//   - si no, es una edición concurrente: queda guardada aparte, y quien estudia decide si la recupera o la descarta.
// Uno sin id es de una versión vieja del sitio: se saca solo si es idéntico al que se vació; si no, queda aparte.
// Las claves de los vaciados, de lo apartado y de lo ya resuelto no se reescriben nunca. Una versión vieja del sitio conserva las
// claves que no conoce, y de una misma clave con dos valores se queda con uno solo.
// Sin DOM: se prueba con node --test (tools/borrador.test.mjs).

/** Lo que va armando quien estudia antes de guardar el intento: el caso, la confianza y las casillas con su frase. */
export interface Borrador {
  caso: string;
  confianza: (number | null)[];
  marcadas: number[];
  frases: Record<string, string>;
  /** Frases de casillas que ya no están en la lista: se muestran aparte, para no perderlas. */
  sueltas?: string[];
  /** Quién es. Nace al empezar a escribir. */
  id?: string;
  /** Página abierta → cuántas veces lo cambió. */
  ediciones?: Record<string, number>;
  /** Los vaciados de esta lista que ya se conocían cuando se empezó. */
  vio?: string[];
}

/** Un vaciado: de qué borrador y hasta qué ediciones. huella: la de su contenido, para reconocer una copia sin id. Nunca el texto. */
interface Vaciado {
  id?: string;
  ediciones?: Record<string, number>;
  huella: string;
}

/** Algo que quedó aparte. de: si llegó de otro dispositivo, o si es lo que había en la lista cuando se recuperó otra cosa. */
export interface Aparte {
  clave: string;
  de: "otro" | "lista";
  borrador: Borrador;
}

type Avance = Record<string, string>;
type Vaciados = Map<string, Vaciado>;

const objeto = (x: unknown): Record<string, unknown> => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
const leer = (texto: string | null | undefined): unknown => {
  try {
    return JSON.parse(texto ?? "null");
  } catch {
    return null;
  }
};

/** Un id que no se repite entre navegadores. */
export const nuevoId = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);

const cuentas = (x: unknown): Record<string, number> => Object.fromEntries(Object.entries(objeto(x)).filter((e): e is [string, number] => Number.isInteger(e[1])));

/** Lo guardado, con la forma de un borrador. Los campos que no se conocen quedan como estaban. */
export function leerBorrador(x: unknown): Borrador {
  const v = objeto(x), { id: _id, ediciones: _e, vio: _v, sueltas: _s, ...resto } = v;
  return {
    ...resto,
    caso: typeof v.caso === "string" ? v.caso : "",
    confianza: Array.isArray(v.confianza) ? v.confianza.map((c) => (Number.isInteger(c) ? (c as number) : null)) : [],
    marcadas: Array.isArray(v.marcadas) ? v.marcadas.filter((n) => Number.isInteger(n)) : [],
    frases: Object.fromEntries(Object.entries(objeto(v.frases)).filter((e): e is [string, string] => typeof e[1] === "string")),
    ...(Array.isArray(v.sueltas) ? { sueltas: v.sueltas.filter((s) => typeof s === "string") } : {}),
    ...(typeof v.id === "string" && v.id ? { id: v.id, ediciones: cuentas(v.ediciones), vio: Array.isArray(v.vio) ? v.vio.filter((s) => typeof s === "string") : [] } : {}),
  };
}

export const VACIO: Borrador = { caso: "", confianza: [], marcadas: [], frases: {} };
export const sinNada = (b: Borrador) => !b.caso && !b.marcadas.length && !b.sueltas?.length && !Object.values(b.frases).some((f) => f.trim());

/** Su contenido, sin quién es. */
export const contenidoDe = ({ id: _id, ediciones: _e, vio: _v, ...contenido }: Borrador): Borrador => contenido;

/** Un resumen corto de un texto (cyrb53). No es criptográfico: dice si dos contenidos son iguales. */
function resumen(texto: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < texto.length; i++) {
    const c = texto.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${texto.length.toString(36)}-${(4294967296 * (2097151 & b) + (a >>> 0)).toString(36)}`;
}
/** El mismo JSON aunque las claves estén en otro orden. */
const parejo = (x: unknown): unknown => (Array.isArray(x) ? x.map(parejo) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, parejo(v)])) : x);
export const huellaDe = (b: Borrador) => resumen(JSON.stringify(parejo({ ...contenidoDe(b), marcadas: [...b.marcadas].sort((x, y) => x - y) })));

// --- Las claves. Van por lista (el ámbito y el tramo) y por versión; la versión vacía es la del borrador sin número.

/** De qué lista y versión es una clave: base termina en «/evaluacion». */
export interface Lista {
  base: string;
  version: string;
}
const RE_BORRADOR = /^(gufa:.+\/evaluacion):borrador(?::([^:]+))?$/;
const RE_VIEJA = /^(gufa:.+\/evaluacion):lista$/;
const RE_PROPIA = /^(gufa:.+\/evaluacion):(vaciado|aparte|resuelto):([^:]*):([^:]+)$/;
/** La lista de la clave de un borrador. */
export const listaDe = (claveBorrador: string): Lista => {
  const m = RE_BORRADOR.exec(claveBorrador)!;
  return { base: m[1], version: m[2] ?? "" };
};
const claveBorrador = ({ base, version }: Lista) => `${base}:borrador${version ? `:${version}` : ""}`;
const claveDe = ({ base, version }: Lista, que: "vaciado" | "aparte" | "resuelto", id: string) => `${base}:${que}:${version}:${id}`;
/** Cómo se llama algo que queda aparte: sale de qué borrador es, así dos dispositivos que apartan lo mismo escriben la misma clave. */
const nombreAparte = (b: Borrador) => (b.id ? `${b.id}~${resumen(JSON.stringify(parejo(b.ediciones ?? {})))}` : `~${huellaDe(b)}`);
/** Si una clave es solo para ordenar (un vaciado, algo ya resuelto), y no algo que se sumó al avance de quien estudia. */
export const esDeOrden = (clave: string) => /^(vaciado|resuelto)$/.test(RE_PROPIA.exec(clave)?.[2] ?? "");

function propias(avance: Avance, l: Lista) {
  const vaciados: Vaciados = new Map(), apartes: Aparte[] = [], resueltos = new Set<string>();
  for (const [k, texto] of Object.entries(avance)) {
    const m = RE_PROPIA.exec(k);
    if (!m || m[1] !== l.base || m[3] !== l.version) continue;
    const v = objeto(leer(texto));
    if (m[2] === "resuelto") resueltos.add(m[4]);
    else if (m[2] === "vaciado" && typeof v.huella === "string") vaciados.set(m[4], { huella: v.huella, ...(typeof v.id === "string" ? { id: v.id, ediciones: cuentas(v.ediciones) } : {}) });
    else if (m[2] === "aparte") apartes.push({ clave: k, de: v.de === "lista" ? "lista" : "otro", borrador: leerBorrador(v.borrador) });
  }
  return { vaciados, apartes: apartes.filter((a) => !resueltos.has(RE_PROPIA.exec(a.clave)![4])).sort((a, b) => (a.clave < b.clave ? -1 : 1)), resueltos };
}

// --- Cuál es anterior a cuál

const hasta = (a: Record<string, number> = {}, b: Record<string, number> = {}) => Object.entries(a).every(([k, n]) => n <= (b[k] ?? 0));
/** Si el vaciado ya había visto todo lo de ese borrador. */
const cubre = (v: Vaciado, b: Borrador) => (b.id ? v.id === b.id && hasta(b.ediciones, v.ediciones) : v.huella === huellaDe(b));
/** Si ese borrador se empezó conociendo un vaciado, o conociendo otro que vació lo mismo. */
const conocia = (b: Borrador, k: string, v: Vaciado, todos: Vaciados) =>
  (b.vio ?? []).some((y) => y === k || (todos.has(y) && (v.id ? todos.get(y)!.id === v.id && hasta(v.ediciones, todos.get(y)!.ediciones) : !todos.get(y)!.id && todos.get(y)!.huella === v.huella)));

function queEs(b: Borrador, vaciados: Vaciados): "vale" | "anterior" | "concurrente" {
  const nuevos = [...vaciados].filter(([k, v]) => !conocia(b, k, v, vaciados)).map(([, v]) => v);
  return !nuevos.length ? "vale" : nuevos.some((v) => cubre(v, b)) ? "anterior" : "concurrente";
}

/**
 * Los borradores de un avance ya junto: los que se vaciaron se sacan y los concurrentes quedan aparte. junto se cambia. local y
 * remoto: los dos lados. En una lista que nadie vació no cambia nada: cada dispositivo sigue con el suyo.
 */
export function ordenarBorradores(junto: Avance, local: Avance, remoto: Avance): void {
  const listas = new Map<string, Lista>();
  for (const k of Object.keys(junto)) {
    const m = RE_PROPIA.exec(k);
    if (m) listas.set(`${m[1]} ${m[3]}`, { base: m[1], version: m[3] });
  }
  for (const l of listas.values()) {
    const { vaciados, resueltos } = propias(junto, l), clave = claveBorrador(l);
    for (const id of resueltos) delete junto[claveDe(l, "aparte", id)];
    if (!vaciados.size) continue;
    const apartar = (b: Borrador) => {
      const id = nombreAparte(b), suya = claveDe(l, "aparte", id);
      if (!resueltos.has(id) && !(suya in junto)) junto[suya] = JSON.stringify({ de: "otro", borrador: b });
    };
    /** El borrador de un lado, si sigue valiendo. */
    const deUnLado = (lado: Avance): { texto: string; b: Borrador } | undefined => {
      if (!(clave in lado)) return undefined;
      const b = leerBorrador(leer(lado[clave]));
      if (sinNada(b)) return b.id && queEs(b, vaciados) === "vale" ? { texto: lado[clave], b } : undefined;
      const es = queEs(b, vaciados);
      if (es === "vale") return { texto: lado[clave], b };
      if (es === "concurrente") apartar(b);
      return undefined;
    };
    const aca = deUnLado(local), alla = deUnLado(remoto);
    // Uno que quedó sin nada a mano sigue así solo frente a sus copias anteriores.
    const quedaElDeAca = aca && (!sinNada(aca.b) || !alla || (alla.b.id === aca.b.id && hasta(alla.b.ediciones, aca.b.ediciones)));
    const queda = quedaElDeAca ? aca : alla;
    if (queda) junto[clave] = queda.texto;
    // Uno vacío de una versión queda escrito: si no, volvería a aparecer el de la versión anterior.
    else if (l.version) junto[clave] = JSON.stringify(VACIO);
    else delete junto[clave];
    // La lista de antes de que hubiera borradores guardaba solo las casillas: es una copia sin id.
    const vieja = l.version ? undefined : `${l.base}:lista`;
    if (vieja && vieja in junto) {
      for (const lado of [local, remoto]) {
        const b = deListaVieja(lado[vieja]);
        if (b && !sinNada(b) && queEs(b, vaciados) === "concurrente") apartar(b);
      }
      delete junto[vieja];
    }
  }
}

const deListaVieja = (texto: string | undefined): Borrador | null => {
  const x = leer(texto);
  return Array.isArray(x) ? { ...VACIO, marcadas: x.filter((n) => Number.isInteger(n)) } : null;
};

/**
 * Los borradores de un archivo de respaldo, que se restaura a propósito: donde la lista está vacía se ponen aunque se hayan vaciado,
 * con un id nuevo, así un vaciado de antes no los saca. junto es el avance ya junto con lo demás del archivo, y se cambia.
 */
export function restaurarBorradores(junto: Avance, archivo: Avance, id = nuevoId): void {
  for (const [k, texto] of Object.entries(archivo)) {
    const m = RE_BORRADOR.exec(k), vieja = m ? null : RE_VIEJA.exec(k);
    if (!m && !vieja) continue;
    const l = { base: (m ?? vieja)![1], version: m?.[2] ?? "" }, clave = claveBorrador(l);
    if (vieja && clave in archivo) continue;
    const b = m ? leerBorrador(leer(texto)) : deListaVieja(texto);
    if (!b || sinNada(b) || (clave in junto && !sinNada(leerBorrador(leer(junto[clave])))) || (!l.version && `${l.base}:lista` in junto)) continue;
    junto[clave] = JSON.stringify({ ...contenidoDe(b), id: id(), ediciones: { archivo: 1 }, vio: [...propias(junto, l).vaciados.keys()] });
  }
}

/** Un archivo sin sus borradores, que tienen su propia regla (restaurarBorradores). */
export const sinBorradores = (archivo: Avance): Avance => Object.fromEntries(Object.entries(archivo).filter(([k]) => !RE_BORRADOR.test(k) && !RE_VIEJA.test(k)));

// --- En la página: lo que hace quien estudia

/** El borrador de una lista en este navegador. sesion: esta página abierta; cada una cuenta sus propias ediciones. */
export function borradorLocal(claveSuya: string, sesion = nuevoId().slice(0, 8), guardado: Pick<Storage, "getItem" | "setItem" | "removeItem"> & { claves(): string[] } = deLocalStorage) {
  const l = listaDe(claveSuya);
  const hoy = () => propias(Object.fromEntries(guardado.claves().filter((k) => k.startsWith(`${l.base}:`)).map((k) => [k, guardado.getItem(k) ?? ""])), l);
  const poner = (que: "vaciado" | "aparte" | "resuelto", id: string, x: unknown) => guardado.setItem(claveDe(l, que, id), JSON.stringify(x));
  /** Que no vuelva a aparecer: se recuperó, se descartó o sigue en la lista. */
  const resolver = (id: string) => {
    poner("resuelto", id, 1);
    guardado.removeItem(claveDe(l, "aparte", id));
  };
  const resolverSiEsta = (b: Borrador) => {
    const id = nombreAparte(b);
    if (guardado.getItem(claveDe(l, "aparte", id)) !== null) resolver(id);
  };
  const marcarVaciado = (b: Borrador) => poner("vaciado", nuevoId(), { ...(b.id ? { id: b.id, ediciones: b.ediciones ?? {} } : {}), huella: huellaDe(b) } satisfies Vaciado);
  const escribir = (b: Borrador) => (sinNada(b) && !b.id && !l.version ? guardado.removeItem(claveSuya) : guardado.setItem(claveSuya, JSON.stringify(b)));
  /** Con id nuevo: conoce todos los vaciados de hoy. */
  const nacer = (b: Borrador): Borrador => ({ ...contenidoDe(b), id: nuevoId(), ediciones: { [sesion]: 1 }, vio: [...hoy().vaciados.keys()] });

  return {
    /** Lo que quedó aparte y todavía no se resolvió. */
    apartes: () => hoy().apartes,
    /** Guarda una edición. Devuelve el borrador como quedó, con quién es. Tira si no se pudo guardar. */
    editar(b: Borrador): Borrador {
      if (sinNada(b) && !l.version) {
        guardado.removeItem(claveSuya);
        return contenidoDe(b);
      }
      const { vaciados } = hoy();
      let nuevo: Borrador;
      if (b.id && queEs(b, vaciados) === "vale") nuevo = { ...b, ediciones: { ...b.ediciones, [sesion]: (b.ediciones?.[sesion] ?? 0) + 1 } };
      else {
        nuevo = nacer(b);
        // Lo vaciaron en otro lado y acá se siguió escribiendo: sigue en la lista, y no también aparte.
        if (b.id) resolverSiEsta(b);
      }
      escribir(nuevo);
      return nuevo;
    },
    /** Vacía la lista a propósito. queda: lo que sigue a la vista (las frases sueltas). Tira si no se pudo guardar, sin haber borrado nada. */
    vaciar(b: Borrador, queda: Borrador = VACIO): Borrador {
      if (!sinNada(b)) {
        marcarVaciado(b);
        resolverSiEsta(b);
      }
      const nuevo = sinNada(queda) ? contenidoDe(queda) : nacer(queda);
      escribir(nuevo);
      return nuevo;
    },
    /** Pone en la lista algo que estaba aparte. Si había algo escrito, queda aparte. Devuelve el borrador nuevo. */
    recuperar(a: Aparte, actual: Borrador): Borrador {
      if (!sinNada(actual)) {
        poner("aparte", nombreAparte(actual), { de: a.de === "lista" ? "otro" : "lista", borrador: actual });
        // Las copias que tengan los otros dispositivos ya están aparte.
        marcarVaciado(actual);
      }
      const nuevo = nacer(a.borrador);
      escribir(nuevo);
      resolver(RE_PROPIA.exec(a.clave)![4]);
      return nuevo;
    },
    descartar: (a: Aparte) => resolver(RE_PROPIA.exec(a.clave)![4]),
  };
}

const deLocalStorage = {
  getItem: (k: string) => localStorage.getItem(k),
  setItem: (k: string, v: string) => localStorage.setItem(k, v),
  removeItem: (k: string) => localStorage.removeItem(k),
  claves: () => Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!),
};
