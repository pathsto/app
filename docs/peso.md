# Cuánto pesa cada página

El sitio se cuida de ser liviano: mucha gente lo va a leer en celu, con datos móviles. `tools/peso.mjs` mide el sitio armado, dice qué ocupa cada página y falla si alguna pasa el tope. El CI lo corre en cada pull request, con el camino de ejemplo y con las de `caminos.json`, e imprime el tiempo de armado y el total del sitio.

```sh
npm run peso                                   # mide site/dist (armalo antes con npm run build)
npm run peso -- --armar                        # arma el sitio (validador y sitio), dice cuánto tardó y lo mide
npm run peso -- --pagina /ciberseguridad/      # el desglose de otra página
npm run peso -- --tope 200                     # otro tope para la página entera, en KB (también PESO_TOPE_KB)
npm run peso -- --tope-marco 20                # otro tope para el marco (también PESO_TOPE_MARCO_KB)
```

El peso es el del HTML sin comprimir: es el que crece con el contenido y con lo que se repite en cada página. Los archivos compartidos (las hojas de estilo, los scripts, los íconos) se bajan una vez y quedan en caché. Las redirecciones de las direcciones viejas no cuentan.

## Los topes: 32 KB de marco y 176 KB la página entera

**El marco** es lo que rodea el contenido y se repite en todas las páginas: el `<head>`, el encabezado, la navegación de la carrera y la barra de contenidos, el pie y los scripts fuera de `<main>`. Hoy pesa como mucho unos 15 KB. Es lo que no tiene que volver a pasar, y con 32 KB lo cruza enseguida: una barra lateral con todos los caminos sumaba 85 KB a cada clase de un camino de 30 tramos con 10 clases cada una. El número está en `TOPE_MARCO_KB`, en `tools/peso.mjs`.

**La página entera** tiene un tope de 176 KB (`TOPE_KB`). Hasta diciembre de 2026 era uno solo, de 128 KB, que cuidaba las dos cosas, cuando la clase más pesada pesaba 100 KB. La más larga de ahora, `arquitectura-so/01`, pesa 156 KB, y 146 KB son la clase misma: unos 62 KB de texto (el doble de la que era la más larga) y 46 fórmulas. Bajarla de 128 KB era sacarle contenido. Con 176 KB entra una lectura más, y una página de datos que crece con el camino (las correlatividades) lo sigue cruzando.

Si una página pasa un tope, el CI dice cuál, cuánto pesa y cuál de los dos pasó; con `--pagina` se ve qué la ocupa.

## Las fórmulas

KaTeX arma cada fórmula dos veces: en HTML, la que se ve, y en MathML, la que leen el lector de pantalla y «Escuchar». En `logica/01`, con 80 fórmulas, eran 65 KB de los 153 de la página. Al armar el sitio, `compactarKatex` (`tools/medios.mjs`) les saca lo que no cambia nada en la pantalla ni en el lector: el `xmlns` de `<math>`, el TeX original en `<annotation>`, el `<mrow>` de afuera, `stretchy="false"`, y pasa los estilos en línea que se repiten en casi cada fórmula (los espacios, la altura de los renglones, la corrección de itálica de las letras más usadas) a clases cortas de la hoja de estilos de KaTeX, que se baja una vez y queda en caché. Un operador con el mismo espacio a cada lado, que eran tres elementos, queda en uno. Las fórmulas pesan un 41 % menos y se ven igual: comparadas píxel a píxel en Chromium, las 113 fórmulas distintas de los repos, a 900 y a 260 px de ancho. `logica/01` pasó de 153,3 KB a 124,5 KB, `logica/02` de 153,0 KB a 126,0 KB y `arquitectura-so/01`, de 170,6 KB a 156,0 KB (en inglés, de 162,1 KB a 147,3 KB) (`ciberseguridad` en `8339d4c`, `base` en `9bf6142`).

## Los diagramas

beautiful-mermaid escribe las coordenadas con hasta 16 decimales (`442.88749999999993`) y sangra cada elemento. `compactarSvg` (`tools/medios.mjs`) deja cinco decimales, saca los espacios entre etiquetas y la sangría y los comentarios de la hoja de estilos de adentro: un 14 % menos, y los 18 diagramas de los repos se ven igual, píxel a píxel en Chromium. Con dos o tres decimales ya cambia el suavizado de algunos bordes y letras.

Con esto y los estilos de subíndices, superíndices y fracciones sumados a `ESTILOS_KATEX` (las 193 fórmulas de los repos siguen idénticas), `arquitectura-so/02` pasa de 205,8 KB a 198,3 KB (`ciberseguridad` en `a6a6f67`).

## Las soluciones

Las dos soluciones de una clase, la de la práctica con entrega y la del error plantado, venían dentro de la página, ocultas hasta entregar. En `arquitectura-so/02` eran 48 KB de 198: la de la práctica, 40 KB, con 23 fórmulas y un diagrama de flujo. Ahora cada una tiene su página estática, `…/tramos/<tramo>/<clase>/solucion/<paso>/` (`site/src/lib/soluciones.ts`), y la clase deja en su lugar un enlace:

- el navegador la trae cuando está libre (`requestIdleCallback`) y la mete en la clase, oculta: al entregar se ve al momento, también si después se cortó la señal;
- si se entrega antes de que llegue (red lenta), dice «Trayendo la solución…» en el alto que va a ocupar: el build lo estima desde el HTML de la solución, en líneas (`lh`) para compu y para celu (`altoSolucion`, unos 5 % de error con las de los caminos), así al llegar no corre lo de abajo;
- si no se pudo traer, al mostrarla lo intenta otra vez y, si tampoco, dice qué pasó (sin señal, que la entrega quedó guardada y que se trae sola al volver), con «Probar de nuevo» y el enlace a su página; al volver la señal (`online`) la vuelve a pedir;
- sin JS, el enlace va en un `<noscript>`;
- la página de la solución lleva `<meta name="robots" content="noindex">` y no entra en `sitemap.xml`.

La prueba en navegador mira que cada solución exista como archivo, que la clase no tenga ninguna en línea, que se vea con su texto en cada clase, que entregar sin señal la muestre igual, que con la red lenta (la solución tarda 2 s) se vea «Trayendo…» sin el enlace suelto y el CLS quede por debajo de 0,1, y que sin señal desde antes de precargar avise y «Probar de nuevo» la traiga.

Pesos con los repos de hoy (`ciberseguridad` en `a6a6f67`, `base` en `06d0d64`), en castellano y en inglés:

| Clase | Antes de este cambio | Ahora |
|---|---:|---:|
| `arquitectura-so/01` | 155,2 / 146,4 KB | 139,2 / 130,6 KB |
| `arquitectura-so/02` | 198,3 / 196,3 KB | 150,1 / 148,7 KB |
| `arquitectura-so/03` | 132,0 / 132,7 KB | 117,4 / 117,9 KB |
| `logica/01` | 123,8 / 124,3 KB | 103,3 / 103,6 KB |
| `logica/02` | 126,1 / 126,6 KB | 107,1 / 107,4 KB |
| `logica/03` | 108,4 / 108,2 KB | 99,8 / 99,4 KB |

La página de solución más pesada es la de la práctica de `arquitectura-so/02`, con 46,5 KB.

## Los datos de Mi avance

Mi avance calcula en el navegador, con el catálogo de todas las clases: sus títulos, los planes, las preguntas de «Decisiones para revisar» y los criterios de cada evaluación. Iban dentro de la página, cerca de 1 KB por clase y por idioma, y con 117 clases la pasaron del tope (185 KB, 131 de datos). Ahora están en archivos aparte, `/medios/avance/<huella>.json` (`site/src/lib/datos-avance.ts`):

- **Ningún archivo pasa 32 KB** (`TOPE_TROZO_KB`): el build los llena hasta ahí y abre otro. Con más contenido hay más archivos, no archivos más grandes. Si un solo elemento no entrara, el armado falla. En la página queda la lista de sus direcciones, unos 40 bytes por archivo. Como el nombre sale del contenido, se guardan en caché para siempre (`site/public/_headers`).
- **Son los mismos para todos, y se piden todos siempre**, con avance o sin avance. Pedir solo los de los tramos empezados bajaría menos, pero le diría al servidor qué estudia cada persona, que es lo que [llevar-avance.md](llevar-avance.md) promete que no puede saber. El costo es que lo que se baja sigue creciendo con el catálogo (unos 250 bytes comprimidos por clase).
- **Si uno no llega**, la página no dibuja nada: con una parte del catálogo, lo que falta se vería como sin empezar. Avisa (`role="alert"`) que no pudo cargar los datos y que lo guardado sigue intacto, con «Probar de nuevo»; también prueba sola al volver la señal, y si los archivos ya no existen porque el sitio se volvió a armar, después de reintentar recarga la página. Mientras llegan, a quien ya empezó no le dice que no completó nada. Guardar, llevar y recuperar el avance andan igual, porque no usan esos datos.
- **Los mapas y las listas de tramos siguen en el HTML**, para que se vean sin JavaScript. Son lo que todavía crece en la página: de 8 a 21 KB por camino, según cuántos tramos tenga, y nada por cada clase.

Medido con los repos del 22 de diciembre de 2026 (2 caminos, 117 clases) y con los caminos y la base copiados (4 caminos, 234 clases), en castellano; en inglés cambia menos de 1 KB:

| | Antes | Ahora | Antes, el doble | Ahora, el doble |
|---|---:|---:|---:|---:|
| La página, sin comprimir | 185,2 KB | 55,5 KB | 347,4 KB | 85,5 KB |
| Archivos de datos | 0 | 4, el mayor de 32,0 KB | 0 | 9, el mayor de 32,0 KB |
| Página y datos, sin comprimir | 185,2 KB | 180,8 KB | 347,4 KB | 337,4 KB |
| Página y datos, con gzip | 38,1 KB | 39,6 KB | 62,6 KB | 68,2 KB |
| Pedidos de una visita sin caché | 24 | 27 | 24 | 32 |

La prueba en navegador mira que los pedidos sean los mismos con avance y sin avance, que lo guardado con claves viejas se siga leyendo, que mientras cargan no diga que no hay avance, y que sin red, con un 503 o con otra cosa en lugar de un archivo, avise, no muestre ningún número y no cambie lo guardado.

## Qué ocupaba una clase y qué se sacó

Medido con `tools/peso.mjs` sobre la clase más pesada, `intro-seguridad/02` en inglés, armada con los caminos de `caminos.json` (`ciberseguridad` en `232d5cd`, `base` en `eae3fb6`), antes (`main` en `4808b8f`) y después de este cambio:

| Parte | Antes | Después | Qué cambió |
|---|---:|---:|---|
| **Total** | **118,5 KB** | **100,0 KB** | |
| Contenido (`<main>`) | 85,4 KB | 84,8 KB | Es la clase: no se tocó |
| Barra lateral | 16,7 KB | 5,5 KB | Solo el camino y el tramo actuales; sin los selectores de tema e idioma del menú de celu |
| Encabezado | 7,3 KB | 4,4 KB | Íconos compartidos |
| Pie | 4,4 KB | 3,3 KB | Íconos compartidos |
| `<head>` | 3,4 KB | 1,5 KB | La hoja de estilos chica va en su archivo |
| Íconos SVG fuera del contenido (cuántos) | 12,9 KB (28) | 3,9 KB (15) | Ahora cada uno es un `<use>` de un archivo compartido; quedan sus atributos |
| Scripts en línea | 5,3 KB | 2,6 KB | Los módulos van en su archivo; quedan los que tienen que correr antes de pintar (el tema) |
| Estilos en línea | 2,0 KB | 0 | En su archivo |

(Las filas de íconos, scripts y estilos se superponen con las de arriba: cuentan lo que hay de eso en toda la página.) Comprimida con gzip, como la sirve Caddy, la página pasa de 26,6 KB a 22,8 KB. El sitio entero pasó de 3469 KB a 2683 KB.

**El contenido** son 85 KB porque la clase es larga: unos 39 KB de texto visible (cuatro lecturas, la práctica, el error plantado, la entrega, unas 20 preguntas de autoevaluación con sus explicaciones y la bibliografía con lo que hay que leer de cada obra) y el resto, el marcado que les da forma (los atributos `class` suman 14 KB). Es lo que la persona vino a leer.

**Lo repetido** era lo demás, igual o casi igual en cada página:

- **La barra lateral** traía el árbol de todos los caminos, con todos sus tramos y sus clases, y crecía con cada clase nueva. Ahora cada página arma la suya con el índice de su camino ([indice.md](indice.md)): en una clase, el camino y el tramo actual. El árbol completo está en la página del camino. En Entrar, Mi avance, Mi cuenta y Cómo funciona no hay barra.
- **Los íconos de la interfaz** (el triángulo de cada grupo de la barra, los del selector de tema, el del idioma, el menú de celu, las flechas de página anterior y siguiente) iban dibujados enteros cada vez que aparecían: el selector de tema, con sus tres íconos, estaba tres veces por página. Ahora están en un solo archivo, `/medios/iconos/<huella>.svg`, que el navegador baja una vez; cada ícono es un `<svg>` con un `<use>` que apunta a su símbolo (`site/src/lib/iconos.ts`, aplicado por `site/src/middleware.ts`). Los SVG del contenido (los diagramas de una clase) no se tocan.
- **El pie del menú de celu** repetía el selector de tema y el de idioma en cada página. En celu los idiomas ya están en el encabezado y el tema en el pie del sitio: ese pie del menú quedó vacío (`site/src/components/MenuCelu.astro`).
- **Los scripts y las hojas de estilo chicas** (menos de 4 KB) Astro los copiaba dentro de cada página. Ahora van siempre en su archivo (`vite.build.assetsInlineLimit` en `site/astro.config.mjs`). Quedan en línea solo los que tienen que correr antes de pintar la página, para que no parpadee el tema.

## La barra de contenidos de una clase

En una clase o un desafío, la barra de contenidos muestra solo su tramo: sus clases, los pasos de la actual, sus desafíos y su evaluación. Reemplaza la lista plegada «En este tramo» de la navegación y cuenta en la fila de la barra del desglose. En la clase más pesada (`intro-seguridad/08` en inglés, `ciberseguridad` en `f5d2067`, `base` en `cc959cf`) la página pasó de 100,1 KB a 103,7 KB: la navegación con la barra pesa 4,9 KB. Crece con las clases del tramo y los pasos de la clase, no con el camino. Su script (marcar lo hecho, esconder y el panel de celu) y su CSS (5 KB) van en sus archivos, que cargan solo las clases y los desafíos.

## Cómo escala

Con un camino sintética de 30 tramos y 10 clases cada una (copias de la clase de ejemplo, sin contenido real), armada antes y después:

| | Antes | Después |
|---|---:|---:|
| Una clase | 121,2 KB, 84,7 KB de barra | 35,2 KB, 5,9 KB de barra |
| Sitio entero (675 páginas) | 80,8 MB | 23,5 MB |
| Tiempo de armado | 11,2 s | 10,4 s |

Antes, cada clase nueva sumaba su enlace a la barra de todas las páginas del sitio: el peso total crecía con el cuadrado del contenido. Ahora la barra de una página depende solo de su tramo.

Lo que más pesa en ese camino grande son Mi avance (109 KB en esa medición) y el mapa de correlatividades (91 KB): llevan los datos de todos los tramos para dibujar el avance en el navegador. Después de esa medición, los de Mi avance pasaron a archivos aparte ([arriba](#los-datos-de-mi-avance)). Con más caminos, el mapa de correlatividades va a ser el primero en acercarse al tope.
