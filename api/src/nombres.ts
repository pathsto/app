// Nombres de usuario que pone el sistema: dos palabras de estas listas y, si hace falta para que sea único, un número
// («condor-cobalto», «condor-cobalto-37»). La persona no lo elige: puede pedir otro al azar.
//
// Las listas son propias y cortas a propósito: animales de América y cosas de la naturaleza o del cielo, en castellano,
// en inglés o que se escriben igual en los dos, sin tildes ni eñes (van en la dirección de nada, pero así se leen y se
// dictan igual en cualquier teclado). Se sacaron las que en el habla de acá se usan como insulto o tienen doble sentido
// (burro, vaca, foca, rata, gallina, pato, loro, nabo, zapallo, concha, pajaro…). api/test/nombres.test.ts revisa que
// ninguna tenga una palabra fea adentro, ni en castellano ni en inglés.

export const SERES = [
  "alpaca", "benteveo", "carpincho", "chaja", "chinchilla", "colibri", "condor", "cardenal", "coati", "delfin",
  "flamenco", "garza", "guanaco", "halcon", "hornero", "jaguar", "koala", "lince", "llama", "mara", "mulita",
  "nutria", "ocelote", "pinguino", "puma", "quetzal", "tapir", "tero", "tucan", "vicuna", "yacare", "zorzal",
  "albatros", "cisne", "calandria", "ciervo", "corzo", "gaviota", "golondrina", "grulla", "huemul", "ibis",
  "lechuza", "jilguero", "mirlo", "panda", "pelicano", "petrel", "pudu", "tortuga", "vencejo", "yaguarete",
];

export const COSAS = [
  "ambar", "arce", "aurora", "bambu", "brisa", "cedro", "ceibo", "cobalto", "cobre", "cometa", "coral", "cosmos",
  "cuarzo", "delta", "duna", "eclipse", "faro", "galaxia", "glaciar", "granito", "helecho", "indigo", "jade",
  "jacaranda", "lago", "laurel", "lavanda", "lirio", "lluvia", "magnolia", "menta", "musgo", "niebla", "nogal",
  "nova", "olivo", "onix", "opalo", "orion", "pampa", "perla", "pino", "prisma", "quebracho", "radar", "roble",
  "romero", "sauce", "sendero", "sierra", "tilo", "topacio", "trebol", "trueno", "valle", "vega", "volcan", "zafiro",
];

// Números que no se usan aunque toque: los que se leen como otra cosa.
const NUMEROS_EXCLUIDOS = new Set([13, 14, 18, 28, 69, 88, 420, 666, 911]);

/** Un entero al azar en [0, n), con el generador criptográfico (anda igual en Node y en Workers). */
function azar(n: number): number {
  const limite = Math.floor(0x1_0000_0000 / n) * n;
  const x = new Uint32Array(1);
  do crypto.getRandomValues(x);
  while (x[0] >= limite);
  return x[0] % n;
}

/**
 * Un nombre al azar. intento: cuántas veces ya chocó con uno que existía. Los primeros intentos son solo dos palabras;
 * después, con un número de dos cifras, y más adelante de tres, así siempre termina habiendo uno libre.
 */
export function nombreAlAzar(intento = 0): string {
  const base = `${SERES[azar(SERES.length)]}-${COSAS[azar(COSAS.length)]}`;
  if (intento < 3) return base;
  const [desde, hasta] = intento < 8 ? [10, 99] : [100, 999];
  let n: number;
  do n = desde + azar(hasta - desde + 1);
  while (NUMEROS_EXCLUIDOS.has(n));
  return `${base}-${n}`;
}

export const RE_NOMBRE = /^[a-z]+-[a-z]+(?:-[0-9]{2,3})?$/;
