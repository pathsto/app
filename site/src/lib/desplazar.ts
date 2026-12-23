// Cuándo algo se desplaza de costado. Lo usan el navegador (desplazar-cliente.ts) y su prueba (tools/probar-navegador.mjs).

/** De un lado, un píxel escondido no cuenta: es lo que suman el redondeo de los anchos y el de la posición. */
export const REDONDEO = 1;
/**
 * Desde cuántos píxeles de más una caja se considera desplazable. Con 4, a mitad de camino quedan 2 de cada lado, más que
 * el redondeo, y la sombra se ve en los dos. Con 3 o menos, ni sombra ni parada de teclado: en una tabla o en el código lo
 * que se pasa es relleno; una fórmula no tiene, así que se muestra entera, sin recorte (gufa.css, data-entra).
 */
export const MINIMO = 2 * (REDONDEO + 1);
export const seDesplaza = (falta: number) => falta >= MINIMO;
