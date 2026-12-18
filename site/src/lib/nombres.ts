// El nombre corto de una llave de «Llevar mi avance» (llave.ts): dos palabras de estas listas y un número
// («condor-cobalto-37»), sacados del hash de la llave. Se muestra en el menú de arriba para reconocer la llave sin
// mostrarla. La persona no lo elige.
//
// Las listas son propias y cortas a propósito: animales de América y cosas de la naturaleza o del cielo, en castellano,
// en inglés o que se escriben igual en los dos, sin tildes ni eñes (así se leen y se
// dictan igual en cualquier teclado). Se sacaron las que en el habla de acá se usan como insulto o tienen doble sentido
// (burro, vaca, foca, rata, gallina, pato, loro, nabo, zapallo, concha, pajaro…). tools/nombres.test.mjs revisa que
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
const NUMEROS_EXCLUIDOS = new Set([13, 14, 18, 28, 69, 88]);

/**
 * El nombre de una llave: dos palabras y un número de dos cifras, sacados de unos bytes del hash de la llave (su id), así
 * es siempre el mismo para la misma llave y no dice nada de ella. Sirve para reconocerla («puma-cobalto-42»), no para
 * identificar a nadie: dos llaves pueden tocar el mismo nombre.
 */
export function nombreDeBytes(b: Uint8Array): string {
  const n16 = ((b[2] ?? 0) << 8) | (b[3] ?? 0);
  let numero = 10 + (n16 % 90);
  while (NUMEROS_EXCLUIDOS.has(numero)) numero = numero === 99 ? 10 : numero + 1;
  return `${SERES[(b[0] ?? 0) % SERES.length]}-${COSAS[(b[1] ?? 0) % COSAS.length]}-${numero}`;
}

export const RE_NOMBRE = /^[a-z]+-[a-z]+-[0-9]{2}$/;
