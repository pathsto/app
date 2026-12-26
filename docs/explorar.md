# Explorar: buscar en todo el material

`/explorar/` (y `/en/explorar/`) busca por tema o por lo que se quiere poder hacer, con un filtro por tipo. Cada resultado es un enlace directo a su página. Nada pide haber hecho algo antes.

La búsqueda usa [Pagefind](https://pagefind.app/) (MIT, versión fija en `site/package.json`). El índice se arma con el sitio y se sirve como archivos estáticos. No hay servidor de búsqueda, base de datos ni pedidos a GitHub.

## Dónde está cada cosa

| Pieza | Archivo |
|---|---|
| Qué se indexa: los registros, leídos con los mismos lectores que las páginas | `site/src/lib/explorar.ts` |
| La forma de un registro, la búsqueda en la dirección y las palabras que se buscan | `site/src/lib/explorar-registro.ts` |
| Los archivos del índice, en `/medios/pagefind/` | `site/src/pages/medios/pagefind/[...archivo].ts` |
| La página y su script | `site/src/pages/[...idioma]/explorar.astro`, `site/src/lib/explorar-cliente.ts` |
| Pruebas | `tools/explorar.test.mjs` y «explorar» en `tools/probar-navegador.mjs` |
| Medición | `tools/medir-explorar.mjs` |

## Qué se indexa

Un índice por idioma. El navegador baja solo el del idioma de la página.

| Tipo | Lo que se puede hacer | Los temas | El texto |
|---|---|---|---|
| Camino | su objetivo | su descripción | `INICIO.md` |
| Tramo | su objetivo y qué se construye | sus contenidos y qué se entiende | |
| Clase | sus objetivos y qué se construye | qué se entiende | sus lecturas |
| Desafío | sus objetivos | | su consigna |
| Atajo y cápsulas, enteros | | su descripción | `INICIO.md` |
| Cada parte de un atajo y cada cápsula | | | su lectura |

- **Quedan afuera** las soluciones, las preguntas con sus respuestas, los errores plantados y todo lo planificado que todavía no tiene página.
- **Un tramo común va una sola vez**, aunque lo usen varios caminos: el resultado lleva al primero y nombra a todos. Su avance es el mismo en cualquiera.
- **Lo que falta traducir** aparece en inglés con el texto original, y el resultado lo dice.
- Lo que se puede hacer y los temas pesan más que una palabra suelta en una lectura.

Sumar un camino, una base o un curso a `caminos.json` lo suma al índice. No hay nada para escribir a mano.

## Cómo busca

- **Nada se baja hasta usarlo.** Al tocar el campo llega Pagefind; con cada búsqueda, los trozos del índice de esas palabras y los 10 resultados que se ven.
- **Se sacan las palabras que no dicen qué se busca** («quiero», «aprender», «a»), porque Pagefind pide que estén todas. Si queda una sola, lo que diga la frase exacta va primero («Cuándo parar») y después el resto. Entre comillas, la frase va tal cual.
- **Un parecido de pocas letras no cuenta.** Si una palabra no está, Pagefind le saca letras del final hasta encontrar algo. Sirve para «contrasenia», pero «kubernetes» terminaba en páginas que dicen «k». `encontroLoPedido` lo controla y, en ese caso, la página dice que no hay nada.
- **Sin red no dice «0 resultados».** Pagefind no avisa si un trozo no llegó. La página cuenta los pedidos del índice que fallan; si falta alguno, avisa y deja probar de nuevo. Si lo que falta es un trozo de las palabras, antes prueba una vez más por su cuenta.
- **Sin palabras y con un tipo elegido**, muestra todo lo de ese tipo en el orden de los planes.
- **La búsqueda queda en la dirección, después del `#`**: se comparte y vuelve con Atrás, y el texto no viaja al servidor. Los trozos del índice sí se piden, como cualquier archivo del sitio.
- **Sin JavaScript** no hay buscador: quedan los enlaces a cada camino y cada curso.

## Cuánto pesa

`node tools/medir-explorar.mjs`, después de armar el sitio. Medido el 26 de diciembre de 2026 con los repos de ese día (482 resultados posibles por idioma), a 390 px, con la CPU 4 veces más lenta, sin red lenta y con el caché vacío al empezar:

| Paso | Castellano | Inglés |
|---|---:|---:|
| Abrir la página, con la letra, los estilos y los scripts del sitio | 55 KB | 55 KB |
| Tocar el campo por primera vez | 79 KB | 79 KB |
| Cada búsqueda nueva, con sus 10 resultados | 62 a 103 KB | 78 a 112 KB |
| Lo que tarda cada búsqueda | 81 a 134 ms | 85 a 155 ms |

El HTML de la página pesa 9,7 KB. Con una sola palabra clave y otras cortas («qué es una API») se busca también la frase exacta, y esa búsqueda llega a 158 KB. Los tiempos dependen de la computadora: con ella ocupada en otros trabajos, una búsqueda llegó a 660 ms. El índice entero son 7 MB en 1084 archivos: suma un 6 % al sitio, y nadie lo baja completo. Pagefind corre sin su worker, que es otro archivo de 43 KB con el mismo código.

## En desarrollo

`npm run dev -w site` arma el índice la primera vez que se pide y no lo rehace al cambiar el contenido: para verlo al día, reiniciá el servidor.
