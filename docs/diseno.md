# Diseño del sitio: Taller

El sitio usa plantillas propias de Astro, sin Starlight, con el estilo «Taller»: la portada dice qué es y en qué es distinto, muestra enseguida la oferta y después cómo se aprende, el tramo ofrece casos para resolver, la clase arranca con una decisión antes de leer y Mi avance vuelve a lo que decidiste y a lo que conviene repasar. La idea sale de [How To Remember Anything Forever-ish](https://ncase.me/remember/), de Nicky Case, que intercala ilustración y participación, y de la práctica de recuperación: responder antes de mirar.

## Dónde está cada cosa

| Pieza | Archivo |
|---|---|
| La plantilla de todas las páginas: cabeza, encabezado, navegación del camino, título, anterior y siguiente, pie | `site/src/layouts/Pagina.astro` |
| Encabezado: marca, el tramo o el camino de la página, Mi avance y los otros idiomas | `site/src/components/Encabezado.astro` |
| Navegación del camino: dónde estás y, plegadas, las otras páginas del tramo (o los tramos del camino) | `site/src/components/Navegacion.astro`, con `site/src/lib/barra.ts` |
| Barra de contenidos de una clase o un desafío: solo su tramo | `site/src/components/Contenidos.astro`, con `contenidosDePagina` en `site/src/lib/barra.ts` y `site/src/lib/contenidos-cliente.ts` |
| Pie: qué es Paths To, Cómo funciona, Guardar mi avance, los repos, las licencias y el tema | `site/src/components/Pie.astro` |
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
| `--marca-sol` | El sol de la marca, en el encabezado (`#e56a00` en claro, `#ffc35c` en oscuro) |
| `--ok`, `--ok-fondo`, `--mal`, `--mal-fondo`, `--aviso` | Bien, mal y atención |
| `--t-xs` … `--t-2xl` | Tamaños de letra (13, 15, 17, 20, 24 y 32 px) |
| `--ancho`, `--ancho-lectura`, `--margen` | El ancho del sitio (92rem, el mismo en todas las páginas: el encabezado, el pie y el contenido arrancan donde el logo), la medida de una lectura, que va centrada adentro de ese ancho (una clase, un desafío, una cápsula, Cómo funciona; también Anterior / Siguiente), y el margen a los costados (0.75rem hasta 22rem, para que entre el encabezado en un renglón, y el logo sigue alineado con el contenido) |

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
- **Botones** (`.btn`, `.btn.secundario`), avisos (`.gufa-aviso`), etiquetas (`.gufa-etiqueta`).
- **Mi avance** (`/mi-avance/`), al final: «Cómo te llamamos», «Guardar tu avance» (o «Tu llave») y «Recuperar tu avance», en tres columnas iguales en compu (de la misma altura, con los botones al pie), dos entre el celu y la compu y una en el celu.
- **Tarjetas de un curso en cápsulas** (`site/src/styles/capsulas.css`): una pantalla por tarjeta, con un tipo que se reconoce (portada con el número grande, idea con la frase clave resaltada, ejemplo en recuadro, diálogo en globos, diagramas de premisas → conclusión y si… entonces, cierre «para llevarte» sobre el acento lleno, pregunta con su devolución), un color por unidad con contraste AA en claro y oscuro y la barra de la cápsula arriba. Los dibujos de la portada siguen el trazo de las ilustraciones de abajo y están una vez por página, como símbolos (`site/src/components/CapsulasDibujos.astro`). Ver [capsulas.md](capsulas.md#las-tarjetas).
- **Ilustraciones** (`site/public/ilustraciones/`): `portada.svg` (la página de un camino; la portada va sin ilustración: arriba importa decir qué es), `bici.svg` (tramo y Mi avance) y `decision.svg` (la decisión antes de leer). Son decorativas (`alt=""`) y en celu van arriba, más chicas.

## Qué muestra cada página

- **Portada**: primero, qué es Paths To. Usa el ancho del sitio y, en compu, grillas; los párrafos guardan un largo de línea de hasta unos 70 caracteres. El panel de arriba lleva a la izquierda el título y la bajada, sin ilustración, y a la derecha «En qué es distinto» en tres cajas (muchas clases empiezan con una pregunta, sin fechas, notas ni títulos, abierta y con licencia libre); por debajo de unos 900 px va a una columna, y en celu el título y la bajada se achican para que la primera caja asome en el primer pantallazo. Enseguida, «Qué se puede estudiar» (`#oferta`): los caminos por vertical (`#carreras`), los atajos si hay (`#atajos`, con el enlace a su índice) y los cursos en cápsulas (`#capsulas`), en dos columnas en compu, todo leído de `caminos.json` y del índice de cada repo, sin prometer más de lo que hay (cada tarjeta dice cuánto material tiene hoy). Debajo de su bajada y antes de todas las tarjetas, «Por dónde empezar», en un recuadro a todo el ancho, igual en celu y en compu: sin inscripción, por la primera clase o la primera cápsula (y, si hay atajos, cómo se empieza uno: elegirlo en «Ver los atajos» y seguir por su primera cápsula), y el avance en el navegador, con el enlace a «Tus datos» de Cómo funciona. Después, «Cómo se aprende»: sobre todo tres técnicas (práctica de recuperación, práctica espaciada con los intervalos reales, devolución que explica), cada una con el enlace a su fuente, al lado, en la tarjeta amarilla, el comienzo de una clase real (la primera con decisión declarada), y debajo una línea sobre escuchar y agrandar la letra. Al final, «Cómo contribuir»: el material no es un temario fijo, cualquiera propone y comenta, tiene que poder adaptarse a cómo cambia el trabajo con los agentes, y proponer cambios en GitHub es público; con dos esquemas hechos con cajas de HTML, con el texto traducido y los colores del sitio: cómo se arma (un repo de camino, uno de cápsulas y el repo base, que el sitio lee) y cómo cambia (pull request; pruebas automáticas, comentarios y la decisión de quien cuida el repo; entra; el sitio se vuelve a armar; y copiarlo entero, el fork).
- **Tramo**: las primeras clases, con su decisión debajo del título si la declaran y el programa, los contenidos y lo que viene más adelante, plegados. Sin clases, el programa queda abierto y la evaluación al final, para probarse igual.
- **Clase**: un paso por pantalla, como la maqueta. Cada paso tiene su dirección (`#paso-<id>`), Anterior y Seguir; «Ver todo junto» muestra todos seguidos para imprimir o buscar, y sin JS se ven todos seguidos. La decisión antes de leer es un paso más, en la tarjeta amarilla, después de la previa y del repaso ([decision.md](decision.md)). Los pasos, el resumen del recorrido y los chequeos están en `gufa.css`.
- **Barra de contenidos** (en una clase o un desafío): lo contrario del árbol de un manual. Muestra solo el tramo de la página: arriba, «← Volver al tramo»; después sus clases en orden, cada una con su número en una pastilla (amarilla la actual, verde con tilde la hecha) y, debajo de la actual, sus pasos colgados de una línea, con el que se ve resaltado; al final, sus desafíos y su evaluación. Se arma al armar el sitio; el navegador solo marca lo hecho (lo guardado en el navegador y, con sesión, lo de la cuenta) y copia de la clase el estado de cada paso. Los pasos que todavía no se abrieron llevan un candado en lugar del número y, para el lector de pantalla, «bloqueado». Desde 80rem (1280 px) es una columna angosta (14rem) a la izquierda que acompaña al bajar, y la lectura conserva su ancho de siempre (el de `lectura.css`): solo desde ahí entran las dos con los márgenes del sitio. «Esconder» la saca y deja el botón «Contenidos» para volver a abrirla, con el foco en el paso o la clase actual; el navegador lo recuerda (`gufa:contenidos`, aplicado en la cabeza antes de pintar). Más angosto, en celu o en una compu chica, no hay nada fijo: el botón «Contenidos», al lado de las migas, está desde el HTML (es un enlace a la lista, así no empuja la página cuando carga el JS) y con JS abre un panel a la izquierda que se cierra con «Cerrar», Escape, tocando el fondo (solo cierra: no toca lo de atrás) o eligiendo un enlace; mientras está abierto, lo de atrás queda inerte, y al cerrarse el foco vuelve al botón. Es un `<nav>` con nombre y la página actual lleva `aria-current="page"` (el paso que se ve, `aria-current="step"`). Sin JS se ve la lista entera (en pantallas angostas, al final de la página) y al imprimir no sale. Su CSS (`site/src/styles/contenidos.css`) lo cargan solo las clases y los desafíos. Pide el progreso de la cuenta solo con sesión: si este navegador la vio (`gufa:sesion`, que anota cada respuesta de `/api/yo`) o cuando la clase, que sí pregunta, se entera de que hay una.
- **Mi avance**: «Seguí donde dejaste» y «Decisiones para revisar» arriba; después repaso, actividad, lo demostrado y el mapa de cada camino.

Todo lo que se toca mide 44 px o más. El foco se ve con un borde de 3 px del acento.
