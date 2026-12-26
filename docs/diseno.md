# Diseño del sitio: Taller

El sitio usa plantillas propias de Astro, sin Starlight, con el estilo «Taller»: la portada dice qué es y en qué es distinto, muestra cómo se aprende, la oferta y cómo se comparte el material, el tramo ofrece casos para resolver, la clase arranca con una decisión antes de leer y Mi avance vuelve a lo que decidiste y a lo que conviene repasar. La idea sale de [How To Remember Anything Forever-ish](https://ncase.me/remember/), de Nicky Case, que intercala ilustración y participación, y de la práctica de recuperación: responder antes de mirar.

## Dónde está cada cosa

| Pieza | Archivo |
|---|---|
| La plantilla de todas las páginas: cabeza, encabezado, navegación del camino, título, anterior y siguiente, pie | `site/src/layouts/Pagina.astro` |
| Encabezado: marca, el tramo o el camino de la página, Explorar (desde 47rem; en celu está en el pie y en la portada), Mi avance y los otros idiomas | `site/src/components/Encabezado.astro` |
| Navegación del camino: dónde estás y, plegadas, las otras páginas del tramo (o los tramos del camino) | `site/src/components/Navegacion.astro`, con `site/src/lib/barra.ts` |
| Barra de contenidos de una clase o un desafío: solo su tramo | `site/src/components/Contenidos.astro`, con `contenidosDePagina` en `site/src/lib/barra.ts` y `site/src/lib/contenidos-cliente.ts` |
| Pie: qué es Paths To, Explorar, Cómo funciona, Guardar mi avance, los repos, las licencias y el tema | `site/src/components/Pie.astro` |
| Tokens (color, letra, espacio) y componentes que se repiten | `site/src/styles/taller.css` |
| Componentes de la clase, los desafíos y la evaluación | `site/src/styles/gufa.css`, `site/src/styles/lectura.css` |

## Tokens

Los colores son variables CSS con el mismo nombre en claro y en oscuro; `data-theme` en `<html>` elige el juego. Lo pone un script corto en la cabeza de cada página, antes de dibujar, con lo que la persona eligió en el pie (`gufa-tema` en el navegador) o, si no eligió, con el tema del sistema. Sin JavaScript manda el tema del sistema.

| Token | Para qué |
|---|---|
| `--tinta`, `--suave`, `--tenue` | Texto: principal, secundario y apagado (todos llegan a 4,5:1 contra el fondo) |
| `--fondo`, `--panel`, `--panel-2`, `--linea` | Fondo, el panel de arriba y las cajas, uno más leve, y las líneas |
| `--acento`, `--acento-hondo`, `--sobre-acento` | Enlaces y botones, su estado al pasar, y el texto sobre un botón |
| `--sol`, `--sobre-sol` | La tarjeta amarilla de una decisión o un caso, y su texto |
| `--borde-control` | El contorno de lo que se toca o se completa: 3:1 o más; en oscuro lo usan también los controles que piden `--linea` |
| `--sombra` | El color (r g b) del velo y la sombra de los contenidos abiertos en el celu |
| `--marca-sol` | El sol de la marca, en el encabezado (`#e56a00` en claro, `#ffc35c` en oscuro) |
| `--ok`, `--ok-fondo`, `--mal`, `--mal-fondo`, `--aviso` | Bien, mal y atención |
| `--t-xs` … `--t-2xl` | Tamaños de letra (13, 15, 17, 20, 24 y 32 px) |
| `--t-lectura`, `--interlineado-lectura` | Cuerpo e interlineado compartidos entre clases y atajos: 1,0625rem (17 px) y 1,65; hasta 50rem, 1rem (16 px). El ajuste de letra de la clase multiplica ese cuerpo. |
| `--ancho`, `--ancho-lectura`, `--margen` | El ancho del sitio (92rem, el mismo en todas las páginas: el encabezado, el pie y el contenido arrancan donde el logo), la medida de una lectura, que va centrada adentro de ese ancho (una clase, un desafío, una cápsula, Cómo funciona; también Anterior / Siguiente), y el margen a los costados (0.75rem hasta 22rem, para que entre el encabezado en un renglón, y el logo sigue alineado con el contenido) |

### El modo oscuro

Grises neutros, sin tinte (rojo, verde y azul iguales), para leer un rato largo sin que el fondo moleste. Hay tres escalones: el fondo, `--panel-2` (código, tarjetas) y `--panel` (cajas, la solución, la portada de una cápsula). El texto es gris claro y no blanco puro. El color queda para los acentos: `--ok-fondo`, `--mal-fondo` y `--u-fondo` son la misma caja gris, y lo que distingue a cada una es el borde, el ícono y el texto.

Los valores están dos veces en `site/src/styles/taller.css` (tema elegido en el pie y tema del sistema sin JavaScript) y tienen que ser iguales; los de cada unidad, igual, en `site/src/styles/capsulas.css`. Contraste mínimo de WCAG 2.2 AA y el medido:

| Qué | Color | Mínimo | Fondo `#1a1a1a` | `--panel-2` `#242424` | `--panel` `#2e2e2e` |
|---|---|---:|---:|---:|---:|
| Texto (`--tinta`), código y tablas | `#e6e6e6` | 4,5 | 13,9 | 12,4 | 10,9 |
| Texto secundario (`--suave`) | `#c4c4c4` | 4,5 | 10,0 | 8,9 | 7,8 |
| Texto apagado (`--tenue`), flechas de un diagrama | `#a8a8a8` | 4,5 | 7,3 | 6,5 | 5,7 |
| Enlaces y foco (`--acento`) | `#93b1ff` | 4,5 y 3 | 8,3 | 7,4 | 6,4 |
| Bien (`--ok`) | `#74dca0` | 4,5 | 10,3 | 9,2 | 8,1 |
| Mal (`--mal`) | `#ff9b8f` | 4,5 | 8,6 | 7,6 | 6,7 |
| Atención (`--aviso`) | `#ffbe5c` | 4,5 | 10,6 | 9,4 | 8,3 |
| Contorno de controles y de cajas de un diagrama (`--borde-control`) | `#7d7d7d` | 3 | 4,2 | 3,8 | 3,3 |
| Texto sobre un botón (`--sobre-acento` sobre `--acento`) | `#1a1a1a` | 4,5 | 8,3 | | |

`--linea` (`#4d4d4d`) solo separa: renglones de una tabla, el borde de una caja. No lleva información, así que no tiene mínimo. Los enlaces, además del color, van subrayados dentro del texto.

## Marca

Sendero: un camino que se angosta hacia un sol, la meta a la vista desde el primer paso. La curva va en el acento (`#2349ce` en claro, `#93b1ff` en oscuro) y el sol en naranja: `#e56a00` en claro, que llega a 3:1 contra el blanco como pide un gráfico (WCAG 1.4.11), y `#ffc35c` en oscuro, más claro que la curva para que no se confundan en luminancia (1,3:1 entre los dos; 11:1 contra el fondo). El nombre va al lado, en Commissioner.

| Dónde | Archivo |
|---|---|
| Los dibujos de referencia: el símbolo solo y la marca con el nombre en trazados, para fondo claro y oscuro | `docs/marca/` |
| Encabezado: el símbolo en línea, con `--acento` y `--marca-sol`, así sigue al tema elegido en el pie | `site/src/components/Encabezado.astro` |
| Favicon: el símbolo, con los colores del oscuro cuando el sistema está en oscuro; a 16 px se distinguen la curva y el sol | `site/public/favicon.svg` |
| Favicon de respaldo (32 × 32) para los navegadores que no leen SVG | `site/public/favicon.ico`, dibujado con `npm run marca` |
| Ícono de la pantalla de inicio (180 px, sobre blanco) y vista previa al compartir (1200 × 630, `og:image`, con la marca de 560 px en el medio para que entre entera en los recortes cuadrados) | `site/public/apple-touch-icon.png`, `site/public/og.png`, dibujados con `npm run marca` (`tools/marca.mjs`) |

## Letra

Commissioner, un solo archivo variable del 400 al 800, con el latín básico y el de Europa occidental: 34 KB, servido por el sitio (`site/src/fuentes/`, licencia SIL OFL 1.1 al lado). No se pide a ningún servicio de afuera. Se baja una vez y queda en caché.

## Componentes

- **Panel de arriba** (`.hero`): rótulo chico (`.k`), título, bajada y, en compu, una ilustración al lado. La plantilla lo dibuja con `cabecera="hero"`.
- **Tarjetas de caso** (`.tarjetas`, `.tarjeta`, `.num`): un número en su pastilla (amarilla, `.num.sol`, la que toca ahora), título, bajada y la flecha si lleva a algún lado.
- **Filas** (`.filas`, `.fila`): una lista con una línea arriba de cada renglón, para el plan y las clases.
- **Plegables** (`.plegable`): un `+` que pasa a `−`, para lo que no hace falta ver de entrada.
- **Caso o decisión** (`.caso`): la tarjeta amarilla.
- **Lo que se desplaza de costado** (`.gufa-tabla`, `.gufa-diagrama`, `pre` y `.katex-display`): una sombra marca solo el lado donde queda algo por ver. Es un fondo que sigue a la posición con `animation-timeline`, sin tapar con un color, así que sirve en los dos temas y dentro de cualquier recuadro; en los navegadores que no la tienen, y con «menos movimiento», lo hace `site/src/lib/desplazar-cliente.ts` (sin JavaScript, ahí no hay sombra). Ese archivo también agrega la parada de teclado (`tabindex`) y el nombre, y solo si el bloque no entra: uno que entra no se recorre con Tab. Pasarse por 3 px o menos cuenta como entrar (`site/src/lib/desplazar.ts`): en una tabla o en el código es relleno, y una fórmula se muestra sin recorte. Sin JavaScript, las tablas conservan la parada con la que se arman. Un diagrama que no entra lleva además «Ver diagrama completo» ([medios.md](medios.md#ampliar)).
- **Botones** (`.btn`, `.btn.secundario`), avisos (`.gufa-aviso`), etiquetas (`.gufa-etiqueta`).
- **Mi avance** (`/mi-avance/`), al final: «Cómo te llamamos», «Guardar tu avance» (o «Tu llave») y «Recuperar tu avance», en tres columnas iguales en compu (de la misma altura, con los botones al pie), dos entre el celu y la compu y una en el celu.
- **Tarjetas de un curso en cápsulas** (`site/src/styles/capsulas.css`): una pantalla por tarjeta, con un tipo que se reconoce (portada con el número grande, idea con la frase clave resaltada, ejemplo en recuadro, diálogo en globos, diagramas de premisas → conclusión y si… entonces, cierre «para llevarte» sobre el acento lleno, pregunta con su devolución), un color por unidad con contraste AA en claro y oscuro y la barra de la cápsula arriba. Los dibujos de la portada siguen el trazo de las ilustraciones de abajo y están una vez por página, como símbolos (`site/src/components/CapsulasDibujos.astro`). Ver [capsulas.md](capsulas.md#las-tarjetas).
- **Unidades de un atajo** (`.cap[data-atajo]` en `site/src/styles/atajos.css`), en tarjetas y en lectura continua: las migas («Atajos › nombre del atajo»), en el mismo lugar que en el plan, y como `h1` «Unidad N · título», una vez cada uno. Todo va en el ancho del sitio, con los bordes del encabezado. Desde 80rem, el índice de la unidad (`RecorridoAtajo.astro`) es un riel fijo de 15rem que arranca donde el logo: «← Plan del atajo», las partes y, debajo de la que se lee, sus secciones (lectura, práctica, solución, de memoria), con la actual marcada (`aria-current`). Por debajo, el mismo `nav` es un hilo fijo y compacto con «← Plan», dónde estás, con la sección primero para que el recorte se coma el final, y «Contenidos», que abre el índice con la API Popover, también sin JavaScript (ahí ocupa hasta media pantalla, deja el destino a la vista debajo y se cierra con el botón, con Escape o tocando afuera). Usan la escala de lectura de las clases; los subtítulos del material (`h3` a `h6`) bajan de a un paso y ninguno queda por debajo del cuerpo. Con la letra del navegador al doble, a 320 px nada se corre de costado. Un curso en cápsulas no cambia.
- **«Seguir»** (`Seguir.astro`): un solo enlace a lo que sigue al final de la lectura (a la práctica o a la pregunta de memoria), de la práctica con su solución (a la pregunta), de las preguntas (a la parte que sigue) y de la unidad (a la que sigue o al plan). De la práctica a la solución se pasa por su plegable, «Ya lo intenté, ver solución». El índice enlaza la solución cerrada: abrirla es decisión de quien lee.
- **Plan y repaso de un atajo** (`[data-atajo]` en `index.astro` y `repaso.astro`, estilos en `atajos.css`): comparten las migas, el cuerpo y el interlineado de las unidades. El plan lista las unidades con sus partes y, en cada una, sus secciones enlazadas, sin la solución. Marca lo leído y, si ya empezaste, «Seguí por acá» con la sección donde quedaste. La columna del costado va solo si hay fuentes u otros atajos. En el repaso, «Repaso de hoy» va una vez, en la primera tarjeta, y al final «Seguir» lleva al plan.
- **Lectura continua de atajos** (`.cap-continua` en `atajos.css`): la unidad declarada en [lecciones.json](capsulas.md#lectura-continua-por-unidad-piloto-de-atajos) se lee con desplazamiento natural y un título por cápsula. La prosa, los títulos, las listas, el código, las tablas, las tarjetas y los botones comparten el borde izquierdo. La prosa no pasa de `--prosa-atajo` (36rem, medido: una mediana de 71 a 73 caracteres por renglón y el 90 % por debajo de 78; 45 a 390 px); el código, las tablas y «Seguir» crecen solo hacia la derecha, hasta el borde del sitio. Una pantalla más grande no agranda la letra. El caso, la práctica y su solución en `details` preceden a los mismos formularios de memoria. Al saltar a una sección, empieza justo bajo el hilo (`--alto-hilo`). Las anclas son `#c-NN`, `#c-NN-practica`, `#c-NN-solucion`, `#c-NN-pregunta-N` y `#cap-fin`.
- **Ilustraciones** (`site/public/ilustraciones/`): `portada.svg` (la página de un camino; la portada va sin ilustración: arriba importa decir qué es), `bici.svg` (tramo y Mi avance) y `decision.svg` (la decisión antes de leer). Son decorativas (`alt=""`) y en celu van arriba, más chicas.

## Qué muestra cada página

- **Portada**: la presentación y «Cómo se aprende» van lado a lado en compu y en secuencia en móvil. Después de la primera frase, un enlace visible entero en la primera pantalla del celular, con y sin JS, salta a «¿Qué querés estudiar?», que abre el catálogo (`#oferta`). En compu, una columna por formato y, en celu, una debajo de otra. Los caminos (`#carreras`) se agrupan por vertical y dicen cuántas clases se pueden abrir. Los atajos (`#atajos`) y las cápsulas (`#capsulas`) aparecen si hay material en el catálogo. Las cápsulas y los atajos sin lecciones ampliadas muestran los minutos de lectura y preguntas. Los atajos con `lecciones.json` muestran la cantidad de partes sin estimar la duración, igual que en el índice y el plan. La práctica adicional lleva más tiempo. Cada atajo muestra su pregunta si el catálogo la incluye en el idioma de la portada, su estado si es borrador, la cantidad de partes y «Empezar». El pie nombra los atajos solo cuando hay alguno. Los nombres llevan al plan y, si hay material publicado, cada tema enlaza también su primera clase o cápsula. Después del catálogo, «Cómo se arma Paths To» (`#como-contribuir`) muestra con una lista ilustrada cómo se comparte una clase. El ejemplo enlaza la primera clase publicada del tramo común con más clases disponibles entre los que usan los caminos. Si falta la clase o su título en el idioma de la portada, se explica el mecanismo sin nombrar ni enlazar una clase. Incluye una propuesta ficticia de mejora y enlaces al material, al código y a la guía de contribución.
- **Tramo**: las primeras clases, con su decisión debajo del título si la declaran y el programa, los contenidos y lo que viene más adelante, plegados. Sin clases, el programa queda abierto y la evaluación al final, para probarse igual.
- **Clase**: un paso por pantalla, como la maqueta. Cada paso tiene su dirección (`#paso-<id>`), Anterior y Seguir; «Ver todo junto» muestra todos seguidos para imprimir o buscar, y sin JS se ven todos seguidos. La decisión antes de leer es un paso más, en la tarjeta amarilla, después de la previa y del repaso ([decision.md](decision.md)). Los pasos, el resumen del recorrido y los chequeos están en `gufa.css`.
- **Barra de contenidos** (en una clase o un desafío): lo contrario del árbol de un manual. Muestra solo el tramo de la página: arriba, «← Volver al tramo»; después sus clases en orden, cada una con su número en una pastilla (amarilla la actual, verde con tilde la hecha) y, debajo de la actual, sus pasos colgados de una línea, con el que se ve resaltado; al final, sus desafíos y su evaluación. Se arma al armar el sitio; el navegador solo marca lo hecho (lo guardado en el navegador y, con sesión, lo de la cuenta) y copia de la clase el estado de cada paso. Los pasos que todavía no se abrieron llevan un candado en lugar del número y, para el lector de pantalla, «bloqueado». Desde 80rem (1280 px) es una columna angosta (14rem) a la izquierda que acompaña al bajar, y la lectura conserva su ancho de siempre (el de `lectura.css`): solo desde ahí entran las dos con los márgenes del sitio. «Esconder» la saca y deja el botón «Contenidos» para volver a abrirla, con el foco en el paso o la clase actual; el navegador lo recuerda (`gufa:contenidos`, aplicado en la cabeza antes de pintar). Más angosto, en celu o en una compu chica, no hay nada fijo: el botón «Contenidos», al lado de las migas, está desde el HTML (es un enlace a la lista, así no empuja la página cuando carga el JS) y con JS abre un panel a la izquierda que se cierra con «Cerrar», Escape, tocando el fondo (solo cierra: no toca lo de atrás) o eligiendo un enlace; mientras está abierto, lo de atrás queda inerte, y al cerrarse el foco vuelve al botón. Es un `<nav>` con nombre y la página actual lleva `aria-current="page"` (el paso que se ve, `aria-current="step"`). Sin JS se ve la lista entera (en pantallas angostas, al final de la página) y al imprimir no sale. Su CSS (`site/src/styles/contenidos.css`) lo cargan solo las clases y los desafíos. Pide el progreso de la cuenta solo con sesión: si este navegador la vio (`gufa:sesion`, que anota cada respuesta de `/api/yo`) o cuando la clase, que sí pregunta, se entera de que hay una.
- **Mi avance**: «Seguí donde dejaste» y «Decisiones para revisar» arriba; después repaso, actividad, lo demostrado y el mapa de cada camino.
- **Explorar**: el campo, los tipos como opciones con su cantidad (la elegida, llena con el acento; cada una es un radio nativo) y los resultados como filas: el tipo de rótulo, el título enlazado, dónde está, «Para poder:» y el fragmento con lo encontrado sobre `--sol`. Antes de buscar muestra los caminos y los cursos. Ver [explorar.md](explorar.md).

Todo lo que se toca mide 44 px o más. El foco se ve con un borde de 3 px del acento.
