# Palabras clave con su definición de Wikipedia

Quien escribe una clase puede marcar una palabra clave y su artículo de Wikipedia. En la página, la palabra se ve resaltada y, al tocarla, se abre una ficha con el resumen del artículo, de dónde sale, su licencia y el link para leerlo entero.

## Cómo se marca

Con un link común de Markdown al artículo. En GitHub se lee como cualquier link:

```markdown
Una [contraseña](https://es.wikipedia.org/wiki/Contrase%C3%B1a) es una prueba basada en algo que sabemos.
```

- En el original, el artículo de Wikipedia en castellano (`es.wikipedia.org`). En la traducción, el del idioma de la traducción: en `lectura.en.md`, `en.wikipedia.org`.
  ```markdown
  A [password](https://en.wikipedia.org/wiki/Password) is proof based on something we know.
  ```
- Sirve en cualquier Markdown que muestra el sitio: lecturas, prácticas, consignas de desafíos, `INICIO.md`, la evaluación.
- Cuentan los links con texto propio, también los de referencia (`[byte][b]` … `[b]: https://es.wikipedia.org/wiki/Byte`). Un link pelado, con la dirección como texto (`https://es.wikipedia.org/wiki/Bit`), queda como link.
- Conviene marcar pocas: los términos que la clase usa y no explica, la primera vez que aparecen.

## De dónde sale el resumen

Al validar (`npm run validar`, que corre también antes de cada build) se buscan los links a Wikipedia de todos los Markdown de cada carrera y cada base. Lo que no está en `site/wikipedia.json` se pide a la API REST de Wikipedia (`/api/rest_v1/page/summary/<artículo>`) y se guarda ahí: el título, el resumen, la dirección del artículo, la revisión y el día en que se consultó. El archivo va en el repo de la app, así la siguiente vez no se pide de nuevo. El pedido lleva un User-Agent del proyecto (`GUFA/1.0 (https://github.com/msenatori/gufa; validador del sitio)`), sin datos de nadie.

Nada se pide a Wikipedia cuando alguien lee: el resumen queda escrito en el HTML de la página.

- `node tools/wikipedia.mjs` hace solo esa parte (sin validar lo demás), de las carpetas que se le pasen o de las de `carreras.json`. Con `--renovar` vuelve a pedir todos los artículos enlazados, por ejemplo para traer resúmenes que cambiaron.
- Con `WIKIPEDIA=no`, o sin red, no se pide nada.
- `WIKIPEDIA_CACHE=<archivo>` usa otra caché en lugar de `site/wikipedia.json`, para el validador y para el sitio. La usa la prueba de sumar una carrera (`tools/fixtures/sumar-carrera/wikipedia.json`), que arma el sitio sin red y sin tocar la caché del sitio.
- Después de sumar palabras clave a una carrera, conviene validar y commitear `site/wikipedia.json` en este repo. Si no está, el build de Docker o de producción lo trae igual, si tiene red.

## Qué controla el validador

Avisa, sin fallar:

- si el artículo no existe (Wikipedia responde 404), si es una página de desambiguación o si no tiene resumen;
- si el link no es de la Wikipedia del idioma del archivo (un `es.wikipedia.org` en una `.en.md`, por ejemplo);
- si no pudo consultar Wikipedia, o cuántos artículos no se consultaron por estar sin red.

En todos esos casos el sitio muestra un link común.

## Qué hace el sitio

- La palabra es un botón con un subrayado punteado y un fondo apenas marcado. Se abre al tocarla o con Enter o Espacio.
- La ficha es un popover nativo del navegador (`popover` y `popovertarget`), sin JavaScript propio: se cierra con Escape, con su botón × o tocando afuera, y el foco vuelve a la palabra. En compu aparece pegada a la palabra; en celu, abajo y a lo ancho de la pantalla.
- La ficha tiene el título y el resumen del artículo, el link «Leer el artículo completo en Wikipedia» y la atribución: «Resumen del artículo «…» de Wikipedia, con licencia CC BY-SA 4.0», con links al artículo y a la licencia. El texto de Wikipedia se muestra sin cambios.
- El resumen va marcado con el idioma del artículo y los textos de la ficha con el de la página. «Escuchar» no lee la ficha.
- El código está en `tools/wikipedia.mjs` (links, caché y validador), `site/src/lib/wikipedia.ts` (la ficha), `site/src/styles/wikipedia.css` y `site/src/components/Md.astro`, que la aplica a cada Markdown.
