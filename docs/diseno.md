# Diseño del sitio: Taller

El sitio usa plantillas propias de Astro, sin Starlight, con el estilo «Taller»: la portada plantea problemas, la materia ofrece casos para resolver, la clase arranca con una decisión antes de leer y Mi avance vuelve a lo que decidiste y a lo que conviene repasar. La idea sale de [How To Remember Anything Forever-ish](https://ncase.me/remember/), de Nicky Case, que intercala ilustración y participación, y de la práctica de recuperación: responder antes de mirar.

## Dónde está cada cosa

| Pieza | Archivo |
|---|---|
| La plantilla de todas las páginas: cabeza, encabezado, navegación de la carrera, título, anterior y siguiente, pie | `site/src/layouts/Pagina.astro` |
| Encabezado: marca, la materia o la carrera de la página, Mi avance y los otros idiomas | `site/src/components/Encabezado.astro` |
| Navegación de la carrera: dónde estás y, plegadas, las otras páginas de la materia (o las materias de la carrera) | `site/src/components/Navegacion.astro`, con `site/src/lib/barra.ts` |
| Pie: qué es GUFA, Cómo funciona, Mi cuenta, los repos, las licencias y el tema | `site/src/components/Pie.astro` |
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
| `--ok`, `--ok-fondo`, `--mal`, `--mal-fondo`, `--aviso` | Bien, mal y atención |
| `--t-xs` … `--t-2xl` | Tamaños de letra (13, 15, 17, 20, 24 y 32 px) |
| `--ancho`, `--ancho-lectura`, `--margen` | El ancho del sitio, el de una lectura y el margen a los costados |

## Letra

Commissioner, un solo archivo variable del 400 al 800, con el latín básico y el de Europa occidental: 34 KB, servido por el sitio (`site/src/fuentes/`, licencia SIL OFL 1.1 al lado). No se pide a ningún servicio de afuera. Se baja una vez y queda en caché.

## Componentes

- **Panel de arriba** (`.hero`): rótulo chico (`.k`), título, bajada y, en compu, una ilustración al lado. La plantilla lo dibuja con `cabecera="hero"`.
- **Tarjetas de caso** (`.tarjetas`, `.tarjeta`, `.num`): un número en su pastilla (amarilla, `.num.sol`, la que toca ahora), título, bajada y la flecha si lleva a algún lado.
- **Filas** (`.filas`, `.fila`): una lista con una línea arriba de cada renglón, para el plan y las clases.
- **Plegables** (`.plegable`): un `+` que pasa a `−`, para lo que no hace falta ver de entrada.
- **Caso o decisión** (`.caso`): la tarjeta amarilla.
- **Botones** (`.btn`, `.btn.secundario`), avisos (`.gufa-aviso`), etiquetas (`.gufa-etiqueta`).
- **Trámite** (`.gufa-tramite`): la tarjeta de Entrar y Mi cuenta, con el formulario.
- **Ilustraciones** (`site/public/ilustraciones/`): `portada.svg` (portada y carrera), `bici.svg` (materia y Mi avance) y `decision.svg` (la decisión antes de leer). Son decorativas (`alt=""`) y en celu van arriba, más chicas.

## Qué muestra cada página

- **Portada**: la carrera (o la guía, con varias), «¿Qué querés resolver?» con un caso por materia: la primera clase con decisión declarada, con su título y la pregunta debajo, el plan completo plegado, las carreras por vertical, cómo funciona y cómo contribuir.
- **Materia**: las primeras clases, con su decisión debajo del título si la declaran y el programa, los contenidos y lo que viene más adelante, plegados. Sin clases, el programa queda abierto y la evaluación al final, para probarse igual.
- **Clase**: un paso por pantalla, como la maqueta. Cada paso tiene su dirección (`#paso-<id>`), Anterior y Seguir; «Ver todo junto» muestra todos seguidos para imprimir o buscar, y sin JS se ven todos seguidos. La decisión antes de leer es un paso más, en la tarjeta amarilla, después de la previa y del repaso ([decision.md](decision.md)). Los pasos, el resumen del recorrido y los chequeos están en `gufa.css`.
- **Mi avance**: «Seguí donde dejaste» y «Decisiones para revisar» arriba; después repaso, actividad, lo demostrado y el mapa de cada carrera.

Todo lo que se toca mide 44 px o más. El foco se ve con un borde de 3 px del acento.
