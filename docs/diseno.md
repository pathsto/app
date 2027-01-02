# Diseño del sitio: Taller

El sitio usa plantillas propias de Go, sin Starlight, con el estilo «Taller»: la portada dice qué es y en qué es distinto, muestra cómo se aprende, la oferta y cómo se comparte el material, el tramo ofrece casos para resolver, la clase arranca con una decisión antes de leer y Mi avance vuelve a lo que decidiste y a lo que conviene repasar. La idea sale de [How To Remember Anything Forever-ish](https://ncase.me/remember/), de Nicky Case, que intercala ilustración y participación, y de la práctica de recuperación: responder antes de mirar.

## Dónde está cada cosa

| Pieza | Archivo |
|---|---|
| La plantilla de todas las páginas: cabeza, encabezado, navegación del camino, título, anterior y siguiente, pie | `internal/sitio/plantillas/Pagina.html` |
| Encabezado: marca, Explorar, Mi avance y los otros idiomas; dónde estás lo dicen las migas, no la cabecera. Una línea en compu; en celu, dos prolijas | `internal/sitio/plantillas/Encabezado.html` |
| Navegación del camino: dónde estás y, plegadas, las otras páginas del tramo (o los tramos del camino) | `internal/sitio/plantillas/Navegacion.html`, con `internal/sitio/marco_barra.go` |
| Barra de contenidos de una clase o un desafío: solo su tramo | `internal/sitio/plantillas/Contenidos.html`, con el índice de `internal/sitio/marco_barra.go` y `site/src/lib/contenidos-cliente.ts` |
| Pie: en la portada, qué es Paths To, las páginas sueltas, el listado de repos y las licencias; en el resto, la versión sobria: licencias, un único enlace contextual a GitHub («Ver o proponer mejora de esta página») y el tema | `internal/sitio/plantillas/Pie.html` |
| Tokens (color, letra, espacio) y componentes que se repiten | `site/src/styles/taller.css` |
| Componentes de la clase, los desafíos y la evaluación | `site/src/styles/gufa.css`, `site/src/styles/lectura.css` |

## Tokens

Los colores son variables CSS con el mismo nombre en claro y en oscuro; `data-theme` en `<html>` elige el juego. Lo pone un script corto en la cabeza de cada página, antes de dibujar, con lo que la persona eligió en el pie (`gufa-tema` en el navegador) o, si no eligió, con el tema del sistema. Sin JavaScript manda el tema del sistema.

| Token | Para qué |
|---|---|
| `--tinta`, `--suave`, `--tenue` | Texto: principal, secundario y apagado (todos llegan a 4,5:1 contra el fondo) |
| `--fondo`, `--panel`, `--panel-2`, `--linea` | Fondo, el panel de arriba y las cajas, uno más leve, y las líneas |
| `--acento`, `--acento-hondo`, `--sobre-acento` | Enlaces (azul acero apagado), su estado al pasar (más profundo) y el texto sobre el acento lleno |
| `--btn-fondo`, `--btn-texto` | El botón principal: carbón con texto blanco en claro, salvia con texto oscuro en Estudio nocturno |
| `--sol`, `--sobre-sol` | El resaltado neutro: la selección, el paso actual en la barra de progreso, la pastilla de la clase actual en la barra de contenidos |
| `--borde-control` | El contorno de lo que se toca o se completa: 3:1 o más; en oscuro lo usan también los controles que piden `--linea` |
| `--sombra` | El color (r g b) del velo y la sombra de los contenidos abiertos en el celu |
| `--marca-sol` | El sol de la marca, en el encabezado (`#b45309` en claro, `#d9a05b` en oscuro) |
| `--ok`, `--ok-fondo`, `--mal`, `--mal-fondo`, `--aviso` | Bien, mal y atención |
| `--t-xs` … `--t-2xl` | Tamaños de letra (13, 15, 17, 20, 24 y 32 px) |
| `--t-lectura`, `--interlineado-lectura` | Cuerpo e interlineado compartidos entre clases y atajos: 1,0625rem (17 px) y 1,65; hasta 50rem, 1rem (16 px). El tamaño de letra no se toca en la página: cada uno usa el zoom de su navegador. |
| `--ancho`, `--ancho-lectura`, `--margen` | El ancho del sitio (92rem, el mismo en todas las páginas: el encabezado, el pie y el contenido arrancan donde el logo), la medida de una lectura, que va centrada adentro de ese ancho (una clase, un desafío, una cápsula, Cómo funciona; también Anterior / Siguiente), y el margen a los costados (0.75rem hasta 22rem, para que entre el encabezado en un renglón, y el logo sigue alineado con el contenido) |

### Claro: Monocromo suizo

Blanco puro, grises minerales y un solo acento: los enlaces en azul acero apagado (`#2b4c7e`, hover más profundo) y el botón principal en carbón con texto blanco. Sin amarillos ni azules eléctricos: el estado queda para el verde bosque del «bien» y los rojos cobrizos del «mal» y de la atención. Contraste mínimo de WCAG 2.2 AA y el medido (sobre el fondo `#ffffff`):

| Qué | Color | Mínimo | Medido |
|---|---|---:|---:|
| Texto (`--tinta`) | `#111111` | 4,5 | 18,9 |
| Texto secundario (`--suave`) | `#52525b` | 4,5 | 7,7 |
| Texto apagado (`--tenue`) | `#71717a` | 4,5 | 4,8 |
| Enlaces (`--acento`) y foco | `#2b4c7e` | 4,5 y 3 | 8,6 |
| Enlaces al pasar (`--acento-hondo`) | `#1e3a63` | 4,5 | 11,4 |
| Bien (`--ok`) | `#166534` | 4,5 | 6,6 |
| Mal (`--mal`) | `#991b1b` | 4,5 | 8,3 |
| Atención (`--aviso`) | `#92400e` | 4,5 | 7,1 |
| Contorno de controles (`--borde-control`) | `#87878f` | 3 (sobre fondo y paneles) | 3,5 |
| Texto sobre un botón (`--btn-texto` sobre `--btn-fondo`) | `#ffffff` sobre `#111111` | 4,5 | 18,9 |

### Oscuro: Estudio nocturno

Carbón (`#141517`), superficies gris azulado muy bajas (`#1c1e22`, `#22252b`), texto gris claro sin blanco puro y un acento salvia desaturado (`#7fa99b`), con texto oscuro sobre los botones. Hay tres escalones: el fondo, `--panel-2` (código, tarjetas) y `--panel` (cajas, la solución, la portada de una cápsula). El color queda para los acentos: `--ok-fondo`, `--mal-fondo` y `--u-fondo` son la misma caja gris, y lo que distingue a cada una es el borde, el ícono y el texto.

Los valores están dos veces en `site/src/styles/taller.css` (tema elegido en el pie y tema del sistema sin JavaScript) y tienen que ser iguales; los de cada unidad, igual, en `site/src/styles/capsulas.css`. Contraste mínimo de WCAG 2.2 AA y el medido:

| Qué | Color | Mínimo | Fondo `#141517` | `--panel-2` `#22252b` | `--panel` `#1c1e22` |
|---|---|---:|---:|---:|---:|
| Texto (`--tinta`), código y tablas | `#e6e7ea` | 4,5 | 14,9 | 12,5 | 13,6 |
| Texto secundario (`--suave`) | `#9ca3af` | 4,5 | 7,2 | 6,1 | 6,6 |
| Texto apagado (`--tenue`), flechas de un diagrama | `#8a93a1` | 4,5 | 5,9 | 5,0 | 5,4 |
| Enlaces y foco (`--acento`) | `#7fa99b` | 4,5 y 3 | 7,0 | 5,9 | 6,4 |
| Bien (`--ok`) | `#7fb98a` | 4,5 | 7,3 | 6,2 | 6,7 |
| Mal (`--mal`) | `#ef9a93` | 4,5 | 8,4 | 7,1 | 7,7 |
| Atención (`--aviso`) | `#e3b341` | 4,5 | 9,4 | 8,0 | 8,6 |
| Contorno de controles y de cajas de un diagrama (`--borde-control`) | `#646c7c` | 3 (sobre fondo y paneles) | 3,5 | 3,2 | 3,2 |
| Texto sobre un botón (`--btn-texto` sobre `--btn-fondo`) | `#141517` sobre `#7fa99b` | 4,5 | 7,0 | | |

`--linea` (`#e4e4e7` en claro, `#2c3038` en oscuro) solo separa: renglones de una tabla, el borde de una caja. No lleva información, así que no tiene mínimo. Los enlaces, además del color, van subrayados dentro del texto.

## Marca

Sendero: un camino que se angosta hacia un sol, la meta a la vista desde el primer paso. La curva va en el acento (`#2b4c7e` en claro, `#7fa99b` en oscuro) y el sol en `--marca-sol`: `#b45309` en claro y `#d9a05b` en oscuro, un ocre apagado que no compite con el acento. El nombre va al lado, en Commissioner.

| Dónde | Archivo |
|---|---|
| Los dibujos de referencia: el símbolo solo y la marca con el nombre en trazados, para fondo claro y oscuro | `docs/marca/` |
| Encabezado: el símbolo en línea, con `--acento` y `--marca-sol`, así sigue al tema elegido en el pie | `internal/sitio/plantillas/Encabezado.html` |
| Favicon: el símbolo, con los colores del oscuro cuando el sistema está en oscuro; a 16 px se distinguen la curva y el sol | `site/public/favicon.svg` |
| Favicon de respaldo (32 × 32) para los navegadores que no leen SVG | `site/public/favicon.ico`, dibujado con `npm run marca` |
| Ícono de la pantalla de inicio (180 px, sobre blanco) y vista previa al compartir (1200 × 630, `og:image`, con la marca de 560 px en el medio para que entre entera en los recortes cuadrados) | `site/public/apple-touch-icon.png`, `site/public/og.png`, dibujados con `npm run marca` (`tools/marca.mjs`) |

## Letra

Commissioner, un solo archivo variable del 400 al 800, con el latín básico y el de Europa occidental: 34 KB, servido por el sitio (`site/src/fuentes/`, licencia SIL OFL 1.1 al lado). No se pide a ningún servicio de afuera. Se baja una vez y queda en caché.

## Componentes

- **Panel de arriba** (`.hero`): rótulo chico (`.k`), título, bajada y, en compu, una ilustración al lado. La plantilla lo dibuja con `cabecera="hero"`.
- **Tarjetas de caso** (`.tarjetas`, `.tarjeta`, `.num`): un número en su pastilla (neutra, `.num.sol`, la que toca ahora), título, bajada y la flecha si lleva a algún lado.
- **Filas** (`.filas`, `.fila`): una lista con una línea arriba de cada renglón, para el plan y las clases.
- **Plegables** (`.plegable`): un `+` que pasa a `−`, para lo que no hace falta ver de entrada.
- **Caso o decisión** (`.caso`): la tarjeta sobria de la decisión antes de leer: superficie neutra, borde fino en el acento a la izquierda, sin amarillo.
- **Lo que se desplaza de costado** (`.gufa-tabla`, `.gufa-diagrama`, `pre` y `.katex-display`): una sombra marca solo el lado donde queda algo por ver. Es un fondo que sigue a la posición con `animation-timeline`, sin tapar con un color, así que sirve en los dos temas y dentro de cualquier recuadro; en los navegadores que no la tienen, y con «menos movimiento», lo hace `site/src/lib/desplazar-cliente.ts` (sin JavaScript, ahí no hay sombra). Ese archivo también agrega la parada de teclado (`tabindex`) y el nombre, y solo si el bloque no entra: uno que entra no se recorre con Tab. Pasarse por 3 px o menos cuenta como entrar (`site/src/lib/desplazar.ts`): en una tabla o en el código es relleno, y una fórmula se muestra sin recorte. Sin JavaScript, las tablas conservan la parada con la que se arman. Un diagrama que no entra lleva además «Ver diagrama completo» ([medios.md](medios.md#ampliar)).
- **Botones** (`.btn`, `.btn.secundario`), avisos (`.gufa-aviso`), etiquetas (`.gufa-etiqueta`).
- **Mi avance** (`/mi-avance/`), al final: «Tu apodo», «Guardar tu avance» (o «Tu llave») y «Recuperar tu avance», en tres columnas iguales en compu (de la misma altura, con los botones al pie), dos entre el celu y la compu y una en el celu.
- **Tarjetas de un curso en cápsulas** (`site/src/styles/capsulas.css`): una pantalla por tarjeta, con un tipo que se reconoce (portada con el número grande, idea con la frase clave resaltada, ejemplo en recuadro, diálogo en globos, diagramas de premisas → conclusión y si… entonces, cierre «para llevarte» sobre el acento lleno, pregunta con su devolución), un color por unidad con contraste AA en claro y oscuro y la barra de la cápsula arriba. Los dibujos de la portada siguen el trazo de las ilustraciones de abajo y están una vez por página, como símbolos (`internal/sitio/plantillas/CapsulasDibujos.html`). Ver [capsulas.md](capsulas.md#las-tarjetas).
- **Unidades de un atajo** (`.cap[data-atajo]` en `site/src/styles/atajos.css`), en tarjetas y en lectura continua: las migas («Atajos › nombre del atajo»), en el mismo lugar que en el plan, y como `h1` «Unidad N · título», una vez cada uno. Todo va en el ancho del sitio, con los bordes del encabezado. Desde 80rem, el índice de la unidad (`RecorridoAtajo.html`) es un riel fijo de 15rem que arranca donde el logo: «← Plan del atajo», las partes y, debajo de la que se lee, sus secciones (lectura, práctica, solución, de memoria), con la actual marcada (`aria-current`). Por debajo, el mismo `nav` es un hilo fijo y compacto con «← Plan», dónde estás, con la sección primero para que el recorte se coma el final, y «Contenidos», que abre el índice con la API Popover, también sin JavaScript (ahí ocupa hasta media pantalla, deja el destino a la vista debajo y se cierra con el botón, con Escape o tocando afuera). Usan la escala de lectura de las clases; los subtítulos del material (`h3` a `h6`) bajan de a un paso y ninguno queda por debajo del cuerpo. Con la letra del navegador al doble, a 320 px nada se corre de costado. Un curso en cápsulas no cambia.
- **«Seguir»** (`Seguir.html`): un solo enlace a lo que sigue al final de la lectura (a la práctica o a la pregunta de memoria), de la práctica con su solución (a la pregunta), de las preguntas (a la parte que sigue) y de la unidad (a la que sigue o al plan). De la práctica a la solución se pasa por su plegable, «Ya lo intenté, ver solución». El índice enlaza la solución cerrada: abrirla es decisión de quien lee.
- **Plan y repaso de un atajo** (`[data-atajo]` en `Curso.html` y `repaso.html`, estilos en `atajos.css`): comparten las migas, el cuerpo y el interlineado de las unidades. El plan lista las unidades con sus partes y, en cada una, sus secciones enlazadas, sin la solución. Marca lo leído y, si ya empezaste, «Seguí por acá» con la sección donde quedaste. La columna del costado va solo si hay fuentes u otros atajos. En el repaso, «Repaso de hoy» va una vez, en la primera tarjeta, y al final «Seguir» lleva al plan.
- **Lectura continua de atajos** (`.cap-continua` en `atajos.css`): la unidad declarada en [lecciones.json](capsulas.md#lectura-continua-por-unidad-piloto-de-atajos) se lee con desplazamiento natural y un título por cápsula. La prosa, los títulos, las listas, el código, las tablas, las tarjetas y los botones comparten el borde izquierdo. La prosa no pasa de `--prosa-atajo` (36rem, medido: una mediana de 71 a 73 caracteres por renglón y el 90 % por debajo de 78; 45 a 390 px); el código, las tablas y «Seguir» crecen solo hacia la derecha, hasta el borde del sitio. Una pantalla más grande no agranda la letra. El caso, la práctica y su solución en `details` preceden a los mismos formularios de memoria. Al saltar a una sección, empieza justo bajo el hilo (`--alto-hilo`). Las anclas son `#c-NN`, `#c-NN-practica`, `#c-NN-solucion`, `#c-NN-pregunta-N` y `#cap-fin`.
- **Ilustraciones** (`site/public/ilustraciones/`): `portada.svg` (la página de un camino; la portada va sin ilustración: arriba importa decir qué es), `bici.svg` (tramo y Mi avance) y `decision.svg` (la decisión antes de leer). Son decorativas (`alt=""`) y en celu van arriba, más chicas.

## Qué muestra cada página

- **Portada**: la presentación y «Cómo se aprende» van lado a lado en compu y en secuencia en móvil. Después de la primera frase, un enlace visible entero en la primera pantalla del celular, con y sin JS, salta a «¿Qué querés estudiar?», que abre el catálogo (`#oferta`). En compu, una columna por formato y, en celu, una debajo de otra. Los caminos (`#carreras`) se agrupan por vertical y dicen cuántas clases se pueden abrir. Los atajos (`#atajos`) y las cápsulas (`#capsulas`) aparecen si hay material en el catálogo. Las cápsulas y los atajos sin lecciones ampliadas muestran los minutos de lectura y preguntas. Los atajos con `lecciones.json` muestran la cantidad de partes sin estimar la duración, igual que en el índice y el plan. La práctica adicional lleva más tiempo. Cada atajo muestra su pregunta si el catálogo la incluye en el idioma de la portada, su estado si es borrador, la cantidad de partes y «Empezar». El pie nombra los atajos solo cuando hay alguno. Los nombres llevan al plan y, si hay material publicado, cada tema enlaza también su primera clase o cápsula. Después del catálogo, «Cómo se arma Paths To» (`#como-contribuir`) muestra con una lista ilustrada cómo se comparte una clase. El ejemplo enlaza la primera clase publicada del tramo común con más clases disponibles entre los que usan los caminos. Si falta la clase o su título en el idioma de la portada, se explica el mecanismo sin nombrar ni enlazar una clase. Incluye una propuesta ficticia de mejora y enlaces al material, al código y a la guía de contribución.
- **Tramo**: las primeras clases, con su decisión debajo del título si la declaran y el programa, los contenidos y lo que viene más adelante, plegados. Sin clases, el programa queda abierto y la evaluación al final, para probarse igual.
- **Clase**: lectura continua, todos los pasos seguidos en una sola página. Cada paso tiene su dirección (`#paso-<id>`); arriba, el resumen del recorrido (pasos hechos, tiempo que queda) y un único control de audio («Escuchar / Detener») que lee solo el contenido de lectura. Los pasos se completan con su acción (escribir y guardar, responder el chequeo, elegir la decisión); una lectura o un recurso se completan al llegar a ellos. Las soluciones de la práctica y del error planteado quedan ocultas hasta anotar el intento (escribir la entrega o «Ya anoté mi intento», persistente en el navegador). La decisión antes de leer va donde la declara la clase, después de la previa y del repaso ([decision.md](decision.md)). En escritorio ancho (desde 90rem), un índice discreto al costado («En esta clase») marca la sección que se lee. El cierre («Sobre esta clase» y la clase siguiente) va antes de las fuentes, que cierran la lectura abiertas, en Fuentes base y Para profundizar. Los pasos, el resumen del recorrido y los chequeos están en `gufa.css`.
- **Barra de contenidos** (en una clase o un desafío): lo contrario del árbol de un manual. Muestra solo el tramo de la página: arriba, «← Volver al tramo»; después sus clases en orden, cada una con su número en una pastilla (neutra la actual, verde con tilde la hecha) y, al final, sus desafíos y su evaluación. Se arma al armar el sitio; el navegador solo marca lo hecho (lo guardado en el navegador y, con sesión, lo de la cuenta): la clase actual queda hecha apenas se completa su último paso. Desde 80rem (1280 px) es una columna angosta (14rem) a la izquierda que acompaña al bajar, y la lectura conserva su ancho de siempre (el de `lectura.css`): solo desde ahí entran las dos con los márgenes del sitio. «Esconder» la saca y deja el botón «Contenidos» para volver a abrirla, con el foco en el paso o la clase actual; el navegador lo recuerda (`gufa:contenidos`, aplicado en la cabeza antes de pintar). Más angosto, en celu o en una compu chica, no hay nada fijo: el botón «Contenidos», al lado de las migas, está desde el HTML (es un enlace a la lista, así no empuja la página cuando carga el JS) y con JS abre un panel a la izquierda que se cierra con «Cerrar», Escape, tocando el fondo (solo cierra: no toca lo de atrás) o eligiendo un enlace; mientras está abierto, lo de atrás queda inerte, y al cerrarse el foco vuelve al botón. Es un `<nav>` con nombre y la página actual lleva `aria-current="page"` (el paso que se ve, `aria-current="step"`). Sin JS se ve la lista entera (en pantallas angostas, al final de la página) y al imprimir no sale. Su CSS (`site/src/styles/contenidos.css`) lo cargan solo las clases y los desafíos. Pide el progreso de la cuenta solo con sesión: si este navegador la vio (`gufa:sesion`, que anota cada respuesta de `/api/yo`) o cuando la clase, que sí pregunta, se entera de que hay una.
- **Mi avance**: «Seguí donde dejaste» y «Decisiones para revisar» arriba; después repaso, actividad, lo demostrado y el mapa de cada camino.
- **Explorar**: el campo, los tipos como opciones con su cantidad (la elegida, llena con el acento; cada una es un radio nativo) y los resultados como filas: el tipo de rótulo, el título enlazado, dónde está, «Para poder:» y el fragmento con lo encontrado sobre `--sol`. Antes de buscar muestra los caminos y los cursos. Ver [explorar.md](explorar.md).

Todo lo que se toca mide 44 px o más. El foco se ve con un borde de 3 px del acento.
