# Cuánto pesa cada página

El sitio se cuida de ser liviano: mucha gente lo va a leer en celu, con datos móviles. `tools/peso.mjs` mide el sitio armado, dice qué ocupa cada página y falla si alguna pasa el tope. El CI lo corre en cada pull request, con la carrera de ejemplo y con las de `carreras.json`, e imprime el tiempo de armado y el total del sitio.

```sh
npm run peso                                   # mide site/dist (armalo antes con npm run build)
npm run peso -- --armar                        # arma el sitio (validador y sitio), dice cuánto tardó y lo mide
npm run peso -- --pagina /ciberseguridad/      # el desglose de otra página
npm run peso -- --tope 90                      # otro tope, en KB (también PESO_TOPE_KB)
```

El peso es el del HTML sin comprimir: es el que crece con el contenido y con lo que se repite en cada página. Los archivos compartidos (las hojas de estilo, los scripts, los íconos) se bajan una vez y quedan en caché. Las redirecciones de las direcciones viejas no cuentan.

## El tope: 128 KB por página

La clase más pesada de hoy pesa 100 KB (casi todo, su contenido; ver abajo). 128 KB deja lugar para clases más largas, y lo que no tiene que volver a pasar lo cruza enseguida: una barra lateral con todas las carreras sumaba 85 KB a cada clase de una carrera de 30 materias con 10 clases cada una. Si una página pasa el tope, el CI dice cuál y cuánto pesa; con `--pagina` se ve qué la ocupa. El número está en `TOPE_KB`, en `tools/peso.mjs`.

## Qué ocupaba una clase y qué se sacó

Medido con `tools/peso.mjs` sobre la clase más pesada, `intro-seguridad/02` en inglés, armada con las carreras de `carreras.json` (`gufa_ciberseguridad` en `232d5cd`, `gufa_base` en `eae3fb6`), antes (`main` en `4808b8f`) y después de este cambio:

| Parte | Antes | Después | Qué cambió |
|---|---:|---:|---|
| **Total** | **118,5 KB** | **100,0 KB** | |
| Contenido (`<main>`) | 85,4 KB | 84,8 KB | Es la clase: no se tocó |
| Barra lateral | 16,7 KB | 5,5 KB | Solo la carrera y la materia actuales; sin los selectores de tema e idioma del menú de celu |
| Encabezado | 7,3 KB | 4,4 KB | Íconos compartidos |
| Pie | 4,4 KB | 3,3 KB | Íconos compartidos |
| `<head>` | 3,4 KB | 1,5 KB | La hoja de estilos chica va en su archivo |
| Íconos SVG fuera del contenido (cuántos) | 12,9 KB (28) | 3,9 KB (15) | Ahora cada uno es un `<use>` de un archivo compartido; quedan sus atributos |
| Scripts en línea | 5,3 KB | 2,6 KB | Los módulos van en su archivo; quedan los que tienen que correr antes de pintar (el tema) |
| Estilos en línea | 2,0 KB | 0 | En su archivo |

(Las filas de íconos, scripts y estilos se superponen con las de arriba: cuentan lo que hay de eso en toda la página.) Comprimida con gzip, como la sirve Caddy, la página pasa de 26,6 KB a 22,8 KB. El sitio entero pasó de 3469 KB a 2683 KB.

**El contenido** son 85 KB porque la clase es larga: unos 39 KB de texto visible (cuatro lecturas, la práctica, el error plantado, la entrega, unas 20 preguntas de autoevaluación con sus explicaciones y la bibliografía con lo que hay que leer de cada obra) y el resto, el marcado que les da forma (los atributos `class` suman 14 KB). Es lo que la persona vino a leer.

**Lo repetido** era lo demás, igual o casi igual en cada página:

- **La barra lateral** traía el árbol de todas las carreras, con todas sus materias y sus clases, y crecía con cada clase nueva. Ahora cada página arma la suya con el índice de su carrera ([indice.md](indice.md)): en una clase, la carrera y la materia actual. El árbol completo está en la página de la carrera. En Entrar, Mi avance, Mi cuenta y Cómo funciona no hay barra.
- **Los íconos de la interfaz** (el triángulo de cada grupo de la barra, los del selector de tema, el del idioma, el menú de celu, las flechas de página anterior y siguiente) iban dibujados enteros cada vez que aparecían: el selector de tema, con sus tres íconos, estaba tres veces por página. Ahora están en un solo archivo, `/medios/iconos/<huella>.svg`, que el navegador baja una vez; cada ícono es un `<svg>` con un `<use>` que apunta a su símbolo (`site/src/lib/iconos.ts`, aplicado por `site/src/middleware.ts`). Los SVG del contenido (los diagramas de una clase) no se tocan.
- **El pie del menú de celu** repetía el selector de tema y el de idioma en cada página. En celu los idiomas ya están en el encabezado y el tema en el pie del sitio: ese pie del menú quedó vacío (`site/src/components/MenuCelu.astro`).
- **Los scripts y las hojas de estilo chicas** (menos de 4 KB) Astro los copiaba dentro de cada página. Ahora van siempre en su archivo (`vite.build.assetsInlineLimit` en `site/astro.config.mjs`). Quedan en línea solo los que tienen que correr antes de pintar la página, para que no parpadee el tema.

## La barra de contenidos de una clase

En una clase o un desafío, la barra de contenidos muestra solo su materia: sus clases, los pasos de la actual, sus desafíos y su evaluación. Reemplaza la lista plegada «En esta materia» de la navegación y cuenta en la fila de la barra del desglose. En la clase más pesada (`intro-seguridad/08` en inglés, `gufa_ciberseguridad` en `f5d2067`, `gufa_base` en `cc959cf`) la página pasó de 100,1 KB a 103,7 KB: la navegación con la barra pesa 4,9 KB. Crece con las clases de la materia y los pasos de la clase, no con la carrera. Su script (marcar lo hecho, esconder y el panel de celu) y su CSS (5 KB) van en sus archivos, que cargan solo las clases y los desafíos.

## Cómo escala

Con una carrera sintética de 30 materias y 10 clases cada una (copias de la clase de ejemplo, sin contenido real), armada antes y después:

| | Antes | Después |
|---|---:|---:|
| Una clase | 121,2 KB, 84,7 KB de barra | 35,2 KB, 5,9 KB de barra |
| Sitio entero (675 páginas) | 80,8 MB | 23,5 MB |
| Tiempo de armado | 11,2 s | 10,4 s |

Antes, cada clase nueva sumaba su enlace a la barra de todas las páginas del sitio: el peso total crecía con el cuadrado del contenido. Ahora la barra de una página depende solo de su materia.

Lo que más pesa en esa carrera grande son Mi avance (109 KB) y el mapa de correlatividades (91 KB): llevan los datos de todas las materias para dibujar el avance en el navegador. Con más carreras van a ser las primeras en acercarse al tope.
