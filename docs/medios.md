# Imágenes, fórmulas y diagramas

Los Markdown de una clase (y de un desafío) pueden traer imágenes, fórmulas en LaTeX y diagramas escritos en texto. Todo se arma al construir el sitio: en el navegador no corre JavaScript para dibujar fórmulas ni diagramas, y nada se pide a otro sitio. Funciona igual en las traducciones (`lectura.en.md`): cada una usa las mismas imágenes de la carpeta, con su propio texto alternativo.

El código está en `tools/medios.mjs`, que comparten el validador y el sitio. La clase de prueba `contar/03` del camino de ejemplo (`tools/ejemplo/tramos/contar/clases/03-figuras-y-formulas/`) usa los tres.

## Imágenes

Van en la carpeta de la clase, por ejemplo en `img/`, y se nombran con la sintaxis de Markdown, con el texto alternativo entre corchetes:

```markdown
![Tres barras que crecen: un archivo de 1, de 2 y de 3 renglones](img/renglones.svg)
```

Qué controla el validador (`npm run validar`), con error:

| Regla | Por qué |
|---|---|
| Texto alternativo obligatorio, que diga qué muestra la imagen | Para quien usa lector de pantalla, y para quien no la ve cargar |
| La imagen está en la carpeta de la clase (o del desafío), no en otro sitio ni en otra carpeta | El sitio la sirve él mismo: sin pedidos afuera y sin rastro de quien lee |
| Formatos: `.webp`, `.svg`, `.png`, `.jpg` o `.jpeg` | GIF, BMP y TIFF pesan de más para lo que muestran |
| Hasta **300 KB** por archivo | Una foto en WebP de 1440 px de ancho entra con holgura; un PNG que no entra conviene pasarlo a WebP |
| Las medidas se pueden leer (un SVG dice `viewBox`, o `width` y `height`) | El sitio reserva el lugar de la imagen y la página no salta al cargarla |
| Un SVG no trae elementos `script`, `foreignObject`, `handler` ni `listener`, atributos `on…`, links `javascript:` o `data:text/html`, ni pide cosas a otro sitio, con o sin prefijo (`svg:script`, `ev:onclick`, `xlink:href`) y aunque esté escrito con entidades (`java&#x09;script:`) | Se sirve desde el mismo origen que el sitio: abierto suelto, correría su código |

Avisa, sin fallar, si una imagen de la carpeta no la usa ningún Markdown (ni el original ni las traducciones).

Cómo la sirve el sitio: en `/medios/img/<huella>.<formato>`, un nombre que sale del contenido del archivo (si la imagen cambia, cambia la dirección, así se puede guardar en caché para siempre). Las que no son SVG salen en WebP (los PNG sin pérdida, para que el texto de una captura no se borronee; las fotos con calidad 80) y, si miden más de 1440 px de ancho, achicadas a ese ancho. La etiqueta lleva `width` y `height`, `loading="lazy"` y `decoding="async"`.

Un SVG con texto lleva debajo «Ver diagrama completo» si la columna es tan angosta que su letra más chica queda por debajo de 12 px (`anchoLegible`, desde los `font-size` del archivo). Ver [Ampliar](#ampliar).

## Fórmulas

En LaTeX, como en Pandoc: `$…$` dentro del renglón y `$$…$$` aparte (en uno o en varios renglones).

```markdown
Un archivo de $n$ renglones tiene $s = n$ saltos. Si el último no termina con salto:

$$
s = n - 1
$$
```

Las convierte KaTeX al armar el sitio, a HTML y a MathML (que leen los lectores de pantalla y «Escuchar»). La página que tiene alguna fórmula carga la hoja de estilos de KaTeX (`/medios/katex/<versión>/katex-<huella>.css`, unos 23 KB, y las fuentes WOFF2 que use; la huella cambia con su contenido). Al armar, el HTML de cada fórmula pierde lo que no se ve ni se lee y sus estilos repetidos pasan a esa hoja ([peso.md](peso.md#las-fórmulas)); las demás no la piden. El validador da error si una fórmula no es LaTeX que KaTeX entienda.

Las fórmulas y los diagramas andan en los Markdown y en los textos de las autoevaluaciones que el sitio muestra como Markdown (el enunciado, la explicación y la respuesta modelo). Las fórmulas andan también en los textos de un renglón (las opciones de un chequeo, el título de un paso o la pregunta previa) y en las preguntas y las opciones de una cápsula; no en las opciones del verdadero o falso, que se muestran tal cual. Los diagramas necesitan Markdown completo ([formato.md](formato.md#los-demás-textos-de-un-json)). Las imágenes de la carpeta andan solo en los archivos Markdown: en un texto de un renglón queda el texto alternativo, y en los demás textos de un JSON, también en las opciones de una cápsula, sale la imagen con la dirección tal como está escrita, sin buscarla en la carpeta.

Un precio no es una fórmula: `de $5 a $10` queda como está, porque después del primer `$` no puede ir un espacio y el segundo `$` no puede ir seguido de un número. Si un `$` igual se toma como fórmula (por ejemplo `$HOME/$USER` fuera de un bloque de código), escribilo `\$` o ponelo entre comillas invertidas como código.

## Diagramas

En un bloque `mermaid`, con la sintaxis de [Mermaid](https://mermaid.js.org/). El texto alternativo va en `accTitle` (un título corto) y `accDescr` (qué muestra), como en Mermaid; el validador pide al menos uno:

````markdown
```mermaid
flowchart LR
  accTitle: Cómo se cuenta un renglón
  accDescr: El archivo pasa por wc -l, que cuenta los saltos de línea y da un número.
  A[Archivo] --> B(wc -l)
  B -->|cuenta saltos| C[Número]
```
````

Se convierten a SVG al armar el sitio con [beautiful-mermaid](https://github.com/lukilabs/beautiful-mermaid), que entiende la sintaxis de Mermaid y dibuja sin navegador. El SVG va dentro de la página, con los colores del tema (claro u oscuro) y la letra del sitio. Todo su texto, también las etiquetas de las flechas, va con el color del texto de la página, que llega a contraste 4,5:1 en los dos temas. La letra no se ve nunca a menos de 12 px: el diagrama se muestra al ancho que hace falta para eso y, si no entra en la columna (en celu), se desplaza de costado, con una sombra del lado donde queda algo por ver y el enlace para [ampliarlo](#ampliar).

Tipos que se dibujan: `flowchart` (o `graph`), `stateDiagram`, `sequenceDiagram`, `classDiagram`, `erDiagram` y `xychart`. Otros (`pie`, `gantt`, `mindmap`…) dan error en el validador; en el sitio quedarían como código.

Por qué no Mermaid mismo: para dibujar necesita medir el texto en un navegador, y en el build eso es Chromium sin cabeza (Puppeteer o Playwright): más de 150 MB en la imagen de Docker y unos segundos por diagrama. beautiful-mermaid estima las medidas sin navegador, es JavaScript puro (con elkjs para ubicar los nodos) y dibuja un diagrama en milisegundos. Lo que se pierde son los tipos de diagrama de la lista de arriba que no soporta.

## Ampliar

«Ver diagrama completo» (`conAmpliar`, en `site/src/lib/lectura.ts`) aparece debajo de un diagrama solo cuando no entra en la columna o su letra queda chica; lo decide una consulta de contenedor, sin JavaScript. Abre el diagrama a tamaño natural en un `<dialog>` (`site/src/lib/ampliar-cliente.ts`), que se cierra con «Cerrar» o Escape y devuelve el foco al enlace. Lleva el mismo texto alternativo y, como lo de atrás queda inerte, se lee una sola vez. Sin JavaScript, el enlace de una imagen abre el archivo y el de un diagrama `mermaid` muestra la figura a pantalla completa, con «Cerrar».

Quien escribe no tiene que hacer nada: alcanza con que el SVG diga el tamaño de su letra (`font-size`) en px o sin unidad. Una imagen que ya es un enlace no lleva este.
