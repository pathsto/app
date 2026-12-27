// Las evaluaciones que se publicaron diciendo que cubrían más clases de las que cubrían (evaluaciones-historicas.json). La
// corrección va al leer: lo que está en el navegador, en la llave o en un respaldo no se toca (docs/evaluacion.md). Lo usan el
// sitio, también en el navegador (conAlcance en site/src/lib/aprobacion.ts), y el validador.
import historicas from "../evaluaciones-historicas.json" with { type: "json" };

/** Lo que cubría de verdad la evaluación de ese tramo, si se publicó diciendo otra cosa. */
export const alcanceHistorico = (ambito, tramo) => (Object.hasOwn(historicas, `${ambito}/${tramo}`) ? historicas[`${ambito}/${tramo}`] : undefined);

/**
 * Si la evaluación de ese tramo tiene que decir siempre sus clases, también cuando son todas. Es lo que distingue un intento de
 * la evaluación ampliada, que guarda sus clases, de los históricos, que dicen «todo».
 */
export const exigeClases = (ambito, tramo) => !!alcanceHistorico(ambito, tramo);
