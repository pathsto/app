// El borrador de la lista de Evaluarte, cuando el avance va de un dispositivo a otro (docs/llevar-avance.md, «Vaciar la lista»).
// Vaciar es una acción que viaja: deja una marca en una clave propia, y esa marca saca el borrador vaciado y sus copias
// anteriores, por lista y por versión. No se guía por la hora. Cada borrador dice quién es (id), cuántas ediciones tiene de cada
// página abierta (ediciones) y qué vaciados ya conocía cuando se empezó (vio). Con eso, frente a un vaciado que no conocía:
//   - si el vaciado ya había visto todas sus ediciones, es una copia anterior y se saca;
//   - si no, es una edición concurrente: queda guardada aparte, y quien estudia decide si la recupera o la descarta.
// Uno sin id es de una versión vieja del sitio: se saca solo si es idéntico al que se vació; si no, queda aparte.
// También queda aparte lo que otra pestaña dejó en la lista, si esta página no lo había visto cuando escribe.
// Las claves de los vaciados, de lo apartado y de lo ya resuelto no se reescriben nunca. Una versión vieja del sitio conserva las
// claves que no conoce, y de una misma clave con dos valores se queda con uno solo.
// Por eso el borrador de la lista lleva una copia en una clave propia: una versión vieja sube el suyo encima, y la copia queda.
// Sin DOM: se prueba con node --test (tools/borrador.test.mjs).

/** Lo que va armando quien estudia antes de guardar el intento: el caso, la confianza y las casillas con su frase. */
export interface Borrador {
  caso: string;
  /**
   * Por caso elegido, la huella del texto que se veía al elegirlo la primera vez; vacía si no se sabe. Sin esto, lo escrito es de antes
   * de que se guardara, y ningún caso toma una hasta que se vacíe la lista: no se sabe qué texto respondía.
   */
  consignas?: Record<string, string>;
  confianza: (number | null)[];
  marcadas: number[];
  frases: Record<string, string>;
  /** Frases de casillas o de casos que ya no están: se muestran aparte, para no perderlas. */
  sueltas?: string[];
  /** Quién es. Nace al empezar a escribir. */
  id?: string;
  /** Página abierta → cuántas veces lo cambió. */
  ediciones?: Record<string, number>;
  /** Los vaciados de esta lista que ya se conocían cuando se empezó. */
  vio?: string[];
  /**
   * Página abierta → qué medía la evaluación que mostraba (medida.ts). Una versión vieja del sitio suma su página a ediciones y no acá: así
   * se nota. Con su id en lugar de una página: lo que ya estaba escrito cuando empezó a tener ese id; vacío si no se sabe. Una versión
   * vieja que lo restaura o lo recupera le pone otro id y ninguna edición, y deja esto como estaba: también se nota.
   */
  midio?: Record<string, string>;
}

/** Hasta dónde llega un vaciado, o algo que ya se resolvió: de qué borrador y hasta qué ediciones. huella: la de su contenido, para reconocer una copia sin id. Nunca el texto. por: si la lista no se vació a mano, sino al guardar un intento o al cambiarla por algo que estaba aparte. */
interface Vaciado {
  id?: string;
  ediciones?: Record<string, number>;
  huella: string;
  por?: "intento" | "cambio";
}
/**
 * Algo que ya se resolvió. en: el id del borrador donde sigue, si se recuperó. Vale mientras ese borrador esté en algún lado; sin en, se
 * descartó. paso: era el de la lista y sigue en una versión posterior; en la suya queda como estaba, para una página que todavía la use.
 */
interface Resuelto extends Vaciado {
  en?: string;
  paso?: boolean;
}

/**
 * Algo que quedó aparte. de: si son cambios que no se habían visto, o lo que había en la lista cuando se recuperó otra cosa. vaciada: si
 * alguien vació la lista a mano sin haber visto esos cambios; para de «lista», si los que se recuperaron en su lugar eran así.
 */
export interface Aparte {
  clave: string;
  de: "otro" | "lista";
  vaciada: boolean;
  /** Si es lo que había en la lista, el id de lo que se recuperó en su lugar. */
  por?: string;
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
  const v = objeto(x), { id: _id, ediciones: _e, vio: _v, sueltas: _s, consignas: _c, midio: _m, ...resto } = v;
  const b: Borrador = {
    ...resto,
    caso: typeof v.caso === "string" ? v.caso : "",
    confianza: Array.isArray(v.confianza) ? v.confianza.map((c) => (Number.isInteger(c) ? (c as number) : null)) : [],
    marcadas: Array.isArray(v.marcadas) ? v.marcadas.filter((n) => Number.isInteger(n)) : [],
    frases: Object.fromEntries(Object.entries(objeto(v.frases)).filter((e): e is [string, string] => typeof e[1] === "string")),
    ...(Array.isArray(v.sueltas) ? { sueltas: v.sueltas.filter((s) => typeof s === "string") } : {}),
    ...(typeof v.id === "string" && v.id ? { id: v.id, ediciones: cuentas(v.ediciones), vio: Array.isArray(v.vio) ? v.vio.filter((s) => typeof s === "string") : [] } : {}),
  };
  if (v.midio && typeof v.midio === "object") b.midio = Object.fromEntries(Object.entries(objeto(v.midio)).filter((e): e is [string, string] => typeof e[1] === "string"));
  // Sin nada escrito, lo que se escriba responde al texto de hoy.
  if (v.consignas && typeof v.consignas === "object") b.consignas = Object.fromEntries(Object.entries(objeto(v.consignas)).filter((e): e is [string, string] => typeof e[1] === "string" && /^([0-9a-f]{8})?$/.test(e[1])));
  else if (sinNada({ ...b, sueltas: [] })) b.consignas = {};
  return b;
}

export const VACIO: Borrador = { caso: "", consignas: {}, confianza: [], marcadas: [], frases: {} };
export const sinNada = (b: Borrador) => !b.caso && !b.marcadas.length && !b.sueltas?.length && !Object.values(b.frases).some((f) => f.trim());

/** Su contenido, sin quién es. */
export const contenidoDe = ({ id: _id, ediciones: _e, vio: _v, midio: _m, ...contenido }: Borrador): Borrador => contenido;

/** Qué medía la evaluación mientras se escribió, si todas las páginas que lo cambiaron mostraban lo mismo. Si no, o si alguna no lo dice, no se sabe. */
export function midioDe(b: Borrador): string | undefined {
  const midio = b.midio ?? {}, [una, ...otras] = [...new Set(Object.values(midio))];
  const paginas = b.ediciones ?? {}, completo = Object.keys(paginas).every((p) => p in midio) && Object.keys(midio).every((p) => p === b.id || p in paginas);
  return una && !otras.length && completo ? una : undefined;
}
/** Lo que se lleva a un borrador con otro id. Si no decía qué medía sigue sin decirlo, y al seguirlo queda anotado que no se sabe (conMidio). */
const loDeAntes = (b: Borrador, id: string): Pick<Borrador, "midio"> => (b.midio ? { midio: { [id]: midioDe(b) ?? "" } } : {});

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
const RE_PROPIA = /^(gufa:.+\/evaluacion):(vaciado|aparte|resuelto|copia):([^:]*):([^:]+)$/;
/** La lista de la clave de un borrador. */
export const listaDe = (claveBorrador: string): Lista => {
  const m = RE_BORRADOR.exec(claveBorrador)!;
  return { base: m[1], version: m[2] ?? "" };
};
const claveBorrador = ({ base, version }: Lista) => `${base}:borrador${version ? `:${version}` : ""}`;
const claveDe = ({ base, version }: Lista, que: "vaciado" | "aparte" | "resuelto" | "copia", id: string) => `${base}:${que}:${version}:${id}`;
/** Cómo se llama algo que queda aparte: sale de qué borrador es, así dos dispositivos que apartan lo mismo escriben la misma clave. */
const nombreAparte = (b: Borrador) => (b.id ? `${b.id}~${resumen(JSON.stringify(parejo(b.ediciones ?? {})))}` : `~${huellaDe(b)}`);
/** Si una clave es solo para ordenar (un vaciado, algo ya resuelto, la copia de la lista), y no algo que se sumó al avance de quien estudia. */
export const esDeOrden = (clave: string) => /^(vaciado|resuelto|copia)$/.test(RE_PROPIA.exec(clave)?.[2] ?? "");

/** Lo que hay que escribir antes que nada: si después no entra algo, no se perdió. */
export const esAparte = (clave: string) => RE_PROPIA.exec(clave)?.[2] === "aparte";
/** La copia de la lista: si no entra en este navegador igual viaja, así que no hace falta frenar. */
export const esCopia = (clave: string) => RE_PROPIA.exec(clave)?.[2] === "copia";

const alcanceDe = (b: Borrador): Vaciado => ({ ...(b.id ? { id: b.id, ediciones: b.ediciones ?? {} } : {}), huella: huellaDe(b) });

/** Lo que hay de una lista. otros: borradores suyos que no están en el avance, para saber si sigue en algún lado lo que se recuperó. */
function propias(avance: Avance, l: Lista, otros: Borrador[] = []) {
  const vaciados: Vaciados = new Map(), apartes: Aparte[] = [], copias: { clave: string; borrador: Borrador }[] = [], marcas: (Resuelto & { version: string })[] = [];
  // De todas las versiones: lo de una puede haberse recuperado en la de hoy.
  const estan = new Set(otros.map((x) => x.id));
  for (const [k, texto] of Object.entries(avance)) {
    const m = RE_PROPIA.exec(k);
    if (!m) {
      if (RE_BORRADOR.test(k) && listaDe(k).base === l.base) estan.add(leerBorrador(leer(texto)).id);
      continue;
    }
    if (m[1] !== l.base) continue;
    const v = objeto(leer(texto)), suya = m[3] === l.version;
    if (m[2] !== "resuelto") estan.add(m[2] === "vaciado" ? (v.id as string) : leerBorrador(v.borrador).id);
    if (!suya && m[2] !== "resuelto") continue;
    if (m[2] === "aparte") apartes.push({ clave: k, de: v.de === "lista" ? "lista" : "otro", vaciada: v.vaciada === true, ...(typeof v.por === "string" ? { por: v.por } : {}), borrador: leerBorrador(v.borrador) });
    else if (m[2] === "copia") copias.push({ clave: k, borrador: leerBorrador(v.borrador) });
    else if (typeof v.huella === "string") {
      const x = { huella: v.huella, ...(typeof v.id === "string" ? { id: v.id, ediciones: cuentas(v.ediciones) } : {}), ...(v.por === "intento" || v.por === "cambio" ? { por: v.por as Vaciado["por"] } : {}) };
      if (m[2] === "vaciado") vaciados.set(m[4], x);
      else marcas.push({ ...x, version: m[3], ...(typeof v.en === "string" ? { en: v.en } : {}), ...(v.paso === true ? { paso: true } : {}) });
    }
  }
  for (const a of apartes) if (a.de === "otro") a.vaciada ||= sinVerlo(a.borrador, vaciados);
  const porClave = (a: { clave: string }, b: { clave: string }) => (a.clave < b.clave ? -1 : 1);
  apartes.sort(porClave);
  copias.sort(porClave);
  // Lo recuperado sigue resuelto solo si el borrador donde quedó está en algún lado, o si después se vació o se resolvió. Una versión vieja del sitio pudo pisarlo.
  const valen = new Set(marcas.filter((x) => !x.en));
  for (let antes = -1; antes !== valen.size; ) {
    antes = valen.size;
    for (const x of marcas) if (x.en && (estan.has(x.en) || [...valen].some((y) => y.id === x.en))) valen.add(x);
  }
  const resueltos = [...valen].filter((x) => x.version === l.version);
  // Ya se resolvió, se vació después, o es una copia anterior de otra cosa que está aparte.
  const yaNo = (b: Borrador) => resueltos.some((x) => cubre(x, b)) || queEs(b, vaciados) === "anterior";
  const sobran = apartes.filter(({ clave, borrador: b }) => yaNo(b) || apartes.some((o) => o.clave !== clave && (b.id ? cubre(alcanceDe(o.borrador), b) : incluye(o.borrador, b) && (!incluye(b, o.borrador) || o.clave < clave))));
  return { vaciados, resueltos, copias, apartes: apartes.filter((a) => !sobran.includes(a)), sobran: sobran.map((a) => a.clave) };
}

// --- Cuál es anterior a cuál

const hasta = (a: Record<string, number> = {}, b: Record<string, number> = {}) => Object.entries(a).every(([k, n]) => n <= (b[k] ?? 0));
/** Si ya había visto todo lo de ese borrador. */
const cubre = (v: Vaciado, b: Borrador) => (b.id ? v.id === b.id && hasta(b.ediciones, v.ediciones) : v.huella === huellaDe(b));
/** Si a tiene escrito todo lo de b, que no tiene id: el sitio de antes escribe uno nuevo cada vez, y el último trae lo de los anteriores. */
function incluye(a: Borrador, b: Borrador): boolean {
  const { caso, consignas, confianza, marcadas, frases, sueltas = [], ...resto } = contenidoDe(b);
  const mismoTexto = consignas ? !!a.consignas && Object.entries(consignas).every(([k, h]) => a.consignas![k] === h) : !a.consignas;
  return !Object.keys(resto).length && mismoTexto && (!caso || caso === a.caso) && (!confianza.length || JSON.stringify(confianza) === JSON.stringify(a.confianza)) && marcadas.every((n) => a.marcadas.includes(n)) &&
    Object.entries(frases).every(([k, f]) => (a.frases[k] ?? "").includes(f.trim())) && sueltas.every((x) => a.sueltas?.includes(x));
}
/** Si ese borrador se empezó conociendo un vaciado, o conociendo otro que vació lo mismo. */
const conocia = (b: Borrador, k: string, v: Vaciado, todos: Vaciados) =>
  (b.vio ?? []).some((y) => y === k || (todos.has(y) && (v.id ? todos.get(y)!.id === v.id && hasta(v.ediciones, todos.get(y)!.ediciones) : !todos.get(y)!.id && todos.get(y)!.huella === v.huella)));

/** Si alguien vació la lista a mano sin haber visto ese borrador. */
const sinVerlo = (b: Borrador, vaciados: Vaciados) => [...vaciados].some(([k, v]) => !v.por && !conocia(b, k, v, vaciados));

function queEs(b: Borrador, vaciados: Vaciados): "vale" | "anterior" | "concurrente" {
  const nuevos = [...vaciados].filter(([k, v]) => !conocia(b, k, v, vaciados)).map(([, v]) => v);
  return !nuevos.length ? "vale" : nuevos.some((v) => cubre(v, b)) ? "anterior" : "concurrente";
}

/**
 * Los borradores de un avance ya junto. junto se cambia. local y remoto: los dos lados. Los que se vaciaron se sacan. En la lista queda
 * el de acá, o una edición posterior suya; si acá no hay ninguno, el de allá. Lo que no entra en ese queda aparte: nada se pisa.
 *
 * El de la lista lleva además una copia en una clave propia. Una versión vieja del sitio sube su lista sobre la del servidor, pero esa
 * clave la conserva: con la copia, quien había salido lo encuentra al volver. Hay una sola, la de la última edición: la reemplaza una
 * que ya la incluye, nunca por la hora ni por el orden en que llegan.
 */
export function ordenarBorradores(junto: Avance, local: Avance, remoto: Avance): void {
  const listas = new Map<string, Lista>();
  for (const k of Object.keys(junto)) {
    const m = RE_PROPIA.exec(k), l = m ? { base: m[1], version: m[3] } : RE_BORRADOR.test(k) ? listaDe(k) : undefined;
    if (l) listas.set(`${l.base} ${l.version}`, l);
  }
  for (const [lado, otro] of [[local, remoto], [remoto, local]]) {
    marcarPasados(junto, lado);
    apartarTapados(junto, lado, otro);
  }
  for (const l of listas.values()) {
    const clave = claveBorrador(l), lado = (x: Avance) => (clave in x ? { texto: x[clave], b: leerBorrador(leer(x[clave])) } : undefined);
    const L = lado(local), R = lado(remoto), deLosDos = [L, R].flatMap((x) => (x ? [x.b] : []));
    const { vaciados, resueltos, apartes, copias } = propias(junto, l, deLosDos), vale = (b: Borrador) => queEs(b, vaciados) === "vale", resuelto = (b: Borrador) => resueltos.find((x) => cubre(x, b));
    const guardadas = copias.map(({ borrador: b }) => ({ texto: JSON.stringify(b), b })).filter(({ b }) => vale(b) && !resuelto(b));
    /** Si puede ir en la lista. Uno sin nada y sin id no dice nada cuando hubo vaciados. */
    const sirve = (x: typeof L) => (x && (!vaciados.size || ((x.b.id || !sinNada(x.b)) && vale(x.b))) ? x : undefined);
    let aca = sirve(L);
    const deAlla = R && !sinNada(R.b) ? resuelto(R.b) : undefined, alla = deAlla && !deAlla.paso ? undefined : sirve(R);
    // El de acá se recuperó en otro dispositivo: sigue en aquel.
    const sigue = aca && !sinNada(aca.b) && resuelto(aca.b)?.en;
    if (sigue) aca = [alla, ...guardadas].find((x) => x?.b.id === sigue) ?? aca;
    // Uno que quedó sin nada a mano sigue así solo frente a sus copias anteriores. Si no hubo vaciados y ninguno tiene id, son de una versión vieja del sitio: queda el de acá, como siempre.
    const quedaElDeAca = aca && (!sinNada(aca.b) || !alla || (!vaciados.size && ((!aca.b.id && !alla.b.id) || sinNada(alla.b))) || cubre(alcanceDe(aca.b), alla.b));
    let queda = quedaElDeAca ? aca : alla;
    if (!queda || (sinNada(queda.b) && !queda.b.id)) queda = guardadas.find(({ b }) => !sinNada(b) && (b.id || !quedaElDeAca)) ?? queda;
    // Una edición posterior de lo mismo ya trae todo lo que hay.
    for (const x of [alla, ...guardadas]) if (x && queda?.b.id && x.b.id === queda.b.id && !cubre(alcanceDe(queda.b), x.b) && cubre(alcanceDe(x.b), queda.b)) queda = x;
    if (queda) junto[clave] = queda.texto;
    // Uno vacío de una versión queda escrito: si no, volvería a aparecer el de la versión anterior.
    else if (l.version && (L || R || vaciados.size)) junto[clave] = JSON.stringify(VACIO);
    else delete junto[clave];

    const enLista = queda?.b, ya = [...(enLista ? [enLista] : []), ...apartes.map((a) => a.borrador)];
    const apartar = (b: Borrador) => {
      if (sinNada(b) || ya.some((o) => cubre(alcanceDe(o), b) || huellaDe(o) === huellaDe(b) || (!b.id && incluye(o, b)))) return;
      junto[claveDe(l, "aparte", nombreAparte(b))] ??= JSON.stringify({ de: "otro", borrador: b });
      ya.push(b);
    };
    // Lo ya resuelto, lo vaciado y una edición anterior de otra cosa sobran: se sacan al final.
    for (const b of [...deLosDos, ...copias.map((c) => c.borrador)]) apartar(b);
    // La lista de antes de que hubiera borradores guardaba solo las casillas: es una copia sin id.
    const vieja = l.version || !vaciados.size ? undefined : `${l.base}:lista`;
    if (vieja && vieja in junto) {
      for (const x of [local, remoto]) {
        const b = deListaVieja(x[vieja]);
        if (b && queEs(b, vaciados) === "concurrente") apartar(b);
      }
      delete junto[vieja];
    }
    for (const c of copias) delete junto[c.clave];
    if (enLista && (enLista.id || !sinNada(enLista))) junto[claveDe(l, "copia", nombreAparte(enLista))] = JSON.stringify({ borrador: enLista });
    for (const k of propias(junto, l, deLosDos).sobran) delete junto[k];
  }
}

/**
 * Lo que dejó un sitio que no ponía marcas: un borrador sin id y, en una versión posterior de la misma lista, otro sin id o vacío. El
 * primero pudo seguir en el segundo. Se marca ahora: lo que llegue del otro lado puede tener id, y después no se distinguirían.
 */
function marcarPasados(junto: Avance, lado: Avance): void {
  const suyas = Object.keys(lado), conMarcas = new Set(suyas.filter((k) => RE_PROPIA.test(k)).map((k) => RE_PROPIA.exec(k)![1]));
  const viejos = suyas.filter((k) => RE_BORRADOR.test(k)).map((k) => ({ l: listaDe(k), b: leerBorrador(leer(lado[k])) })).filter(({ l, b }) => !b.id && !conMarcas.has(l.base));
  // La del borrador sin número es la primera; las otras se numeran en orden.
  for (const { l, b } of viejos) if (!sinNada(b) && viejos.some((x) => x.l.base === l.base && Number(x.l.version) > Number(l.version))) junto[claveDe(l, "resuelto", nombreAparte(b))] ??= JSON.stringify({ ...alcanceDe(b), paso: true });
}

/**
 * Un borrador sin id que en su lado era el último, cuando del otro llega el de una versión posterior: la página pasa a mostrar ese, así
 * que queda aparte. Si el otro lado ya lo tenía, lo dicen sus marcas; si tenía uno que lo incluye, es una copia anterior de ese.
 */
function apartarTapados(junto: Avance, lado: Avance, otro: Avance): void {
  const posterior = (x: Avance, l: Lista) => Object.keys(x).some((k) => RE_BORRADOR.test(k) && listaDe(k).base === l.base && Number(listaDe(k).version) > Number(l.version));
  for (const k of Object.keys(lado)) {
    if (!RE_BORRADOR.test(k)) continue;
    const l = listaDe(k), b = leerBorrador(leer(lado[k])), suyo = k in otro ? leerBorrador(leer(otro[k])) : undefined;
    if (b.id || sinNada(b) || posterior(lado, l) || !posterior(otro, l) || (suyo && huellaDe(suyo) === huellaDe(b))) continue;
    if (suyo && incluye(suyo, b)) junto[claveDe(l, "resuelto", nombreAparte(b))] ??= JSON.stringify({ ...alcanceDe(b), paso: true });
    else junto[claveDe(l, "aparte", nombreAparte(b))] ??= JSON.stringify({ de: "otro", borrador: b });
  }
}

const deListaVieja = (texto: string | undefined): Borrador | null => {
  const x = leer(texto);
  return Array.isArray(x) ? { caso: "", confianza: [], frases: {}, marcadas: x.filter((n) => Number.isInteger(n)) } : null;
};

/** Con qué empieza el id de uno restaurado que puede haber seguido en otra versión. Ningún otro id empieza así. */
const DUDOSO = "viejo-";
const viejoRestaurado = (b: Borrador) => !!b.id?.startsWith(DUDOSO) && !Object.keys(b.ediciones ?? {}).length;

/**
 * Los borradores de un archivo de respaldo, que se restaura a propósito: donde la lista está vacía se ponen aunque se hayan vaciado,
 * con un id nuevo, así un vaciado de antes no los saca. Restaurado en dos dispositivos que conocen lo mismo, es el mismo borrador. junto es el avance ya junto con lo demás del archivo, y se cambia.
 */
export function restaurarBorradores(junto: Avance, archivo: Avance): void {
  for (const [k, texto] of Object.entries(archivo)) {
    const m = RE_BORRADOR.exec(k), vieja = m ? null : RE_VIEJA.exec(k);
    if (!m && !vieja) continue;
    const l = { base: (m ?? vieja)![1], version: m?.[2] ?? "" }, clave = claveBorrador(l);
    if (vieja && clave in archivo) continue;
    const b = m ? leerBorrador(leer(texto)) : deListaVieja(texto);
    if (!b || sinNada(b) || (clave in junto && !sinNada(leerBorrador(leer(junto[clave])))) || (!l.version && `${l.base}:lista` in junto)) continue;
    // En el archivo ya había pasado a una versión posterior: sigue allá.
    if (m && propias(archivo, l).resueltos.some((x) => x.paso && cubre(x, b))) continue;
    // Uno de antes, sin id, al lado del de otra versión: puede ser el que siguió en la otra.
    const dudoso = !b.id && Object.keys(archivo).some((x) => x !== k && RE_BORRADOR.test(x) && listaDe(x).base === l.base);
    const vio = [...propias(junto, l).vaciados.keys()].sort(), previo = leerBorrador(leer(junto[clave]));
    const id = `${dudoso ? DUDOSO : "f"}${resumen(`${huellaDe(b)} ${vio.join()} ${previo.id ? nombreAparte(previo) : ""}`)}`;
    junto[clave] = JSON.stringify({ ...contenidoDe(b), id, ediciones: {}, vio, ...loDeAntes(b, id) });
  }
}

/** Un archivo sin sus borradores, que tienen su propia regla (restaurarBorradores), ni la copia de cada uno. */
export const sinBorradores = (archivo: Avance): Avance => Object.fromEntries(Object.entries(archivo).filter(([k]) => !RE_BORRADOR.test(k) && !RE_VIEJA.test(k) && !esCopia(k)));

// --- En la página: lo que hace quien estudia

/**
 * El borrador de una lista en este navegador. anteriores: las versiones de antes de la lista, en orden, y cómo se pasa un borrador suyo a
 * la de hoy. Mientras la de hoy no tiene borrador, la página muestra el de la última que tenga: al escribir, vaciar o recuperar, ese
 * queda resuelto en su versión, así no vuelve a aparecer y lo que otro dispositivo le haya sumado se ve aparte. midio: qué mide la
 * evaluación que muestra esta página.
 */
export function borradorLocal(claveSuya: string, { anteriores = [], guardado = deLocalStorage, midio }: { midio?: string; anteriores?: { version: string; pasar: (b: Borrador) => Borrador }[]; guardado?: Pick<Storage, "getItem" | "setItem" | "removeItem"> & { claves(): string[] } } = {}) {
  const l = listaDe(claveSuya);
  /**
   * Las ediciones con una más. Esta página sigue su cuenta solo si b es lo último que escribió: si tomó lo que dejó otra, empieza otra
   * cuenta. Así un borrador nunca dice que vio algo que no tiene.
   */
  let mia = { id: "", pagina: "", cuenta: 0 };
  const unaMas = (id: string, ediciones: Record<string, number> = {}) => {
    if (mia.id !== id || ediciones[mia.pagina] !== mia.cuenta) mia = { id, pagina: nuevoId().slice(0, 8), cuenta: 0 };
    mia.cuenta++;
    return { ...ediciones, [mia.pagina]: mia.cuenta };
  };
  const de = (lista: Lista) => propias(Object.fromEntries(guardado.claves().filter((k) => k.startsWith(`${l.base}:`)).map((k) => [k, guardado.getItem(k) ?? ""])), lista);
  const hoy = () => de(l);
  const poner = (que: "vaciado" | "aparte" | "resuelto", id: string, x: unknown, lista = l) => guardado.setItem(claveDe(lista, que, id), JSON.stringify(x));
  const limpiar = () => { for (const k of hoy().sobran) guardado.removeItem(k); };
  const crudo = () => guardado.getItem(claveSuya);
  /** El de una versión anterior que se ve en la lista, porque la de hoy todavía no tiene. */
  const origen = () => {
    if (leer(crudo())) return undefined;
    for (const { version } of [...anteriores].reverse()) {
      const lista = { base: l.base, version }, texto = guardado.getItem(claveBorrador(lista));
      if (leer(texto)) return { lista, texto: texto!, b: leerBorrador(leer(texto)) };
    }
    return undefined;
  };
  /** Cómo estaba guardado la última vez que esta página lo leyó o lo escribió, y de qué versión anterior venía. */
  let visto: string | null | undefined, viene: ReturnType<typeof origen>;
  const leido = () => {
    try {
      visto = crudo();
      viene = origen();
    } catch {
      // Sin localStorage no hay otra página que lo cambie.
    }
  };
  leido();
  const escribir = (b: Borrador) => {
    if (sinNada(b) && !b.id && !l.version) guardado.removeItem(claveSuya);
    else guardado.setItem(claveSuya, JSON.stringify(b));
    leido();
  };
  /** Antes de escribir b: si lo guardado cambió y esta página no lo había visto, queda aparte. */
  const conservar = (b: Borrador) => {
    const ahora = crudo(), g = leerBorrador(leer(ahora));
    if (ahora !== visto && !sinNada(g) && !cubre(alcanceDe(b), g) && huellaDe(g) !== huellaDe(b)) poner("aparte", nombreAparte(g), { de: "otro", borrador: g });
  };
  /**
   * Lo guardado, si es de una versión vieja del sitio y esta página lo había visto: lo que se escribe o se vacía es eso, aunque diga
   * otra cosa. Sin resolverlo, su copia en otro lado volvería como si fuera de otro.
   */
  const guardadoSinId = () => {
    const x = crudo(), g = leerBorrador(leer(x));
    return x === visto && !g.id && !sinNada(g) ? g : undefined;
  };
  /** Con id nuevo: conoce todos los vaciados de hoy. */
  const nacer = (b: Borrador): Borrador => {
    const id = nuevoId(), previo = b.id ? b : (viene?.b ?? leerBorrador(leer(crudo()))), ediciones = unaMas(id);
    // Lo que venía de una versión anterior de la lista, o sin decir qué medía, no se sabe qué medía.
    const antes = sinNada({ ...previo, sueltas: [] }) ? {} : { [id]: (!viene && midioDe(previo)) || "" };
    return { ...contenidoDe(b), id, ediciones, vio: [...hoy().vaciados.keys()], ...(midio ? { midio: { ...antes, [mia.pagina]: midio } } : {}) };
  };
  /** Con lo que mide esta página, si lo dice. Uno que nunca dijo qué medía sigue sin saberse, también si lo restauró o lo recuperó una versión vieja del sitio, que no lo anota. */
  const conMidio = (b: Borrador): Borrador => (midio ? { ...b, midio: { ...(b.midio ?? { [b.id!]: "" }), [mia.pagina]: midio } } : b);
  const marcarVaciado = (b: Borrador, por?: Vaciado["por"], lista = l) => poner("vaciado", nuevoId().replaceAll("-", "").slice(0, 16), { ...alcanceDe(b), ...(por ? { por } : {}) }, lista);
  /** Que eso y sus copias anteriores no vuelvan a aparecer: se descartó o, con en, sigue en ese borrador. */
  const resolver = (b: Borrador, en?: string, lista = l) => poner("resuelto", nombreAparte(b), { ...alcanceDe(b), ...(en ? { en } : {}) }, lista);
  /** Lo que se veía de una versión anterior sigue en la de hoy. Se marca lo que esta página vio, aunque después haya cambiado. */
  const pasar = (o: typeof viene) => o && !sinNada(o.b) && poner("resuelto", nombreAparte(o.b), { ...alcanceDe(o.b), paso: true }, o.lista);
  /** Saca el borrador de una versión anterior y su copia, si es ese. */
  const sacar = (lista: Lista, b: Borrador) => {
    const alcance = alcanceDe(b), clave = claveBorrador(lista);
    if (cubre(alcance, leerBorrador(leer(guardado.getItem(clave))))) guardado.removeItem(clave);
    for (const c of de(lista).copias) if (cubre(alcance, c.borrador)) guardado.removeItem(c.clave);
  };
  /** Si en una versión posterior a esa ya escribió o vació un sitio que deja marcas. */
  const conMarcas = (lista: Lista) => {
    const i = anteriores.findIndex((x) => x.version === lista.version);
    return [...anteriores.slice(i + 1).map(({ version }) => ({ base: l.base, version })), l].some((x) => !!leerBorrador(leer(guardado.getItem(claveBorrador(x)))).id || de(x).vaciados.size > 0);
  };
  /**
   * El borrador de una versión anterior, si tiene algo que nadie pasó a la de hoy ni vació: lo escribió otro dispositivo, o una pestaña
   * con la página de antes. Uno sin id puede ser el que siguió en la de hoy con un sitio que no dejaba marcas: no se muestra mientras
   * los de las versiones siguientes tampoco tengan id ni las haya. La clave dice además cuál es, porque el de la lista puede cambiar.
   */
  const deLaLista = (lista: Lista): Aparte | undefined => {
    const clave = claveBorrador(lista), b = leerBorrador(leer(guardado.getItem(clave)));
    if (sinNada(b) || viejoRestaurado(b)) return undefined;
    const { vaciados, resueltos, apartes } = de(lista), h = huellaDe(b);
    if ((!b.id && !vaciados.size && !resueltos.length && !apartes.some((a) => huellaDe(a.borrador) === h) && !conMarcas(lista)) || resueltos.some((x) => cubre(x, b)) || queEs(b, vaciados) === "anterior") return undefined;
    return { clave: `${clave}#${nombreAparte(b)}`, de: "otro", vaciada: sinVerlo(b, vaciados), borrador: b };
  };
  /**
   * Los de antes, sin id, que pudieron seguir en el que se ve, con un sitio que no dejaba marcas. Se marcan antes de que ese tenga id:
   * después no se distinguen de uno que nadie vio.
   */
  const pasarSinId = () => {
    const hasta = viene ? anteriores.findIndex((x) => x.version === viene!.lista.version) : leer(crudo()) ? anteriores.length : 0;
    for (const { version } of anteriores.slice(0, hasta)) {
      const lista = { base: l.base, version }, texto = guardado.getItem(claveBorrador(lista)), b = leerBorrador(leer(texto));
      if (!b.id && !sinNada(b) && !deLaLista(lista) && !de(lista).resueltos.some((x) => cubre(x, b))) pasar({ lista, texto: texto!, b });
    }
  };
  /** Resuelve algo de aparte, y lo que diga lo mismo. */
  const resolverAparte = ({ clave }: Aparte, en?: string) => {
    if (clave.includes("#")) {
      // Está en la lista de una versión anterior: es vaciarla. Si cambió desde que se mostró, lo nuevo sigue aparte.
      for (const { version } of anteriores) {
        const lista = { base: l.base, version }, este = deLaLista(lista);
        if (este?.clave !== clave) continue;
        marcarVaciado(este.borrador, "cambio", lista);
        sacar(lista, este.borrador);
      }
      return;
    }
    const m = RE_PROPIA.exec(clave)!, lista = { base: m[1], version: m[3] }, { apartes } = de(lista), este = apartes.find((a) => a.clave === clave);
    for (const a of apartes) if (este && huellaDe(a.borrador) === huellaDe(este.borrador)) {
      resolver(a.borrador, en, lista);
      guardado.removeItem(a.clave);
    }
  };

  return {
    /** Si otra página o una sincronización cambió lo guardado desde que esta lo leyó o lo escribió. */
    cambio: () => {
      try {
        const o = origen();
        return crudo() !== visto || o?.texto !== viene?.texto || o?.lista.version !== viene?.lista.version;
      } catch {
        return false;
      }
    },
    /** Esta página muestra lo que está guardado ahora. */
    leido,
    /** Lo que quedó aparte y todavía no se resolvió, también de una versión anterior de la lista. Lo que ya está en la lista no va, ni dos veces lo mismo. */
    apartes(): Aparte[] {
      const o = origen(); // El de una versión anterior que ya se ve en la lista.
      const enLista = o ? anteriores.find((x) => x.version === o.lista.version)!.pasar(o.b) : leerBorrador(leer(crudo())), dichas = new Set([huellaDe(enLista)]);
      const suyos = hoy().apartes.map((a) => ({ a, conId: !!a.borrador.id }));
      const deAntes = anteriores.flatMap(({ version, pasar }) => {
        const lista = { base: l.base, version }, enSuLista = deLaLista(lista);
        return [...de(lista).apartes, ...(enSuLista ? [enSuLista] : [])].map((a) => ({ a: { ...a, borrador: pasar(a.borrador) }, conId: !!a.borrador.id }));
      });
      return [...suyos, ...deAntes].filter(({ a: { borrador: b }, conId }) => {
        const h = huellaDe(b), va = !sinNada(b) && !dichas.has(h) && !(b.id && cubre(alcanceDe(enLista), b));
        dichas.add(h);
        return va && (conId || !incluye(enLista, b));
      }).map(({ a }) => a);
    },
    /** Guarda una edición. Devuelve el borrador como quedó, con quién es. Tira si no se pudo guardar. */
    editar(b: Borrador): Borrador {
      if (sinNada({ ...b, sueltas: [] })) b = { ...b, consignas: {}, ...(midio ? { midio: Object.fromEntries(Object.keys(b.ediciones ?? {}).map((p) => [p, midio])) } : {}) }; // Borrado a mano: lo que se escriba responde al texto de hoy.
      conservar(b);
      const sinId = guardadoSinId();
      // Algo aparte que dice lo mismo que la lista no se ve: se sigue acá, y no aparece de golpe con la primera letra.
      const igual = huellaDe(leerBorrador(leer(crudo()))), repetido = hoy().apartes.find((a) => huellaDe(a.borrador) === igual);
      const seguido = crudo() === visto ? repetido : undefined;
      let nuevo = b, vaciado = false;
      const antes = viene;
      try {
        pasarSinId();
      } catch {
        // Sin lugar para la marca, a lo sumo se ve aparte.
      }
      if (b.id && queEs(b, hoy().vaciados) === "vale") nuevo = conMidio({ ...b, ediciones: unaMas(b.id, b.ediciones) });
      else if (!sinNada(b) || l.version) {
        nuevo = nacer(b);
        vaciado = !!b.id;
      } else nuevo = contenidoDe(b);
      escribir(nuevo);
      try {
        if (seguido) resolverAparte(seguido, nuevo.id);
        // Lo vaciaron en otro lado y acá se siguió escribiendo: sigue en la lista, y no también aparte.
        if (vaciado) resolver(b, nuevo.id);
        if (sinId) resolver(sinId, nuevo.id);
        pasar(antes);
        limpiar();
      } catch {
        // Lo escrito ya quedó guardado. Sin lugar para la marca, a lo sumo lo anterior se ve aparte.
      }
      return nuevo;
    },
    /** Vacía la lista a propósito. queda: lo que sigue a la vista (las frases sueltas). por: si fue al guardar un intento. Tira si no se pudo guardar, sin haber borrado nada. */
    vaciar(b: Borrador, queda: Borrador = VACIO, por?: "intento"): Borrador {
      conservar(b);
      const sinId = guardadoSinId();
      let nuevo = contenidoDe(queda);
      // Sin nada que vaciar no se escribe nada: un borrador vacío taparía, al sincronizar, el que otro dispositivo tenga en una versión anterior.
      if (sinNada(b) && !b.id && sinNada(queda) && crudo() === null) return nuevo;
      // Primero se hace lugar para la marca.
      const o = viene, claves = new Set(guardado.claves()), copias = [...hoy().copias, ...(o ? de(o.lista).copias : [])];
      const antes = [claveSuya, ...copias.map((c) => c.clave), ...(o ? [claveBorrador(o.lista)] : [])].map((k) => [k, guardado.getItem(k)] as const);
      try {
        pasarSinId();
        if (!sinNada(b) || b.id) {
          for (const k of [claveSuya, ...hoy().copias.map((c) => c.clave)]) guardado.removeItem(k);
          if (o) sacar(o.lista, o.b);
          marcarVaciado(b, por);
          if (o && !sinNada(o.b)) marcarVaciado(o.b, por, o.lista);
        }
        if (sinId && huellaDe(sinId) !== huellaDe(b)) resolver(sinId);
        if (!sinNada(queda)) nuevo = nacer(queda); // Después de la marca: ya la conoce.
        escribir(nuevo);
      } catch (e) {
        for (const k of guardado.claves()) if (!claves.has(k)) guardado.removeItem(k);
        for (const [k, x] of antes) if (x !== null) guardado.setItem(k, x);
        throw e;
      }
      limpiar();
      return nuevo;
    },
    /** Vacía la lista solo acá, cuando no entra la marca: puede volver al sincronizar. */
    vaciarAca(queda: Borrador = VACIO) {
      try {
        if (viene) sacar(viene.lista, viene.b);
        escribir(contenidoDe(queda));
      } catch {
        // Sin localStorage no hay nada guardado.
      }
    },
    /**
     * Pone en la lista algo que estaba aparte. Si había algo escrito, queda aparte. Devuelve el borrador nuevo. Los ids salen de qué es cada
     * cosa: si se recupera lo mismo en dos dispositivos, es el mismo borrador.
     */
    recuperar(a: Aparte, actual: Borrador): Borrador {
      const id = `r${resumen(a.clave)}`;
      conservar(actual);
      const sinId = guardadoSinId(), antes = viene;
      pasarSinId();
      if (!sinNada(actual)) {
        const suId = `i${resumen(nombreAparte(actual))}`, suyo = { ...contenidoDe(actual), id: suId, ediciones: {}, vio: actual.vio ?? [], ...loDeAntes(actual, suId) };
        // Al volver a lo que había, lo recuperado sigue siendo lo que no se borró al vaciar. Otra cosa que se haya escrito después, no.
        const vuelve = a.de === "lista", vaciada = a.vaciada && (!vuelve || a.por === actual.id);
        poner("aparte", nombreAparte(suyo), { de: vuelve ? "otro" : "lista", ...(vaciada ? { vaciada } : {}), ...(vuelve ? {} : { por: id }), borrador: suyo });
        // Las copias que tengan los otros dispositivos ya están aparte, con ese otro id.
        marcarVaciado(actual, "cambio");
      }
      const nuevo = { ...contenidoDe(a.borrador), id, ediciones: {}, vio: [...hoy().vaciados.keys()], ...loDeAntes(a.borrador, id) };
      escribir(nuevo);
      if (sinId && huellaDe(sinId) !== huellaDe(actual)) resolver(sinId, sinNada(actual) ? undefined : `i${resumen(nombreAparte(actual))}`);
      resolverAparte(a, id);
      pasar(antes);
      limpiar();
      return nuevo;
    },
    descartar: (a: Aparte) => resolverAparte(a),
    /** Si lo que hay en la página ya está guardado tal cual. */
    aSalvo: (b: Borrador) => {
      try {
        return huellaDe(leerBorrador(leer(crudo()))) === huellaDe(b);
      } catch {
        return false;
      }
    },
  };
}

const deLocalStorage = {
  getItem: (k: string) => localStorage.getItem(k),
  setItem: (k: string, v: string) => localStorage.setItem(k, v),
  removeItem: (k: string) => localStorage.removeItem(k),
  claves: () => Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!),
};
