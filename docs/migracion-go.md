# Migración del sitio a Go

## Hito 1: contratos

Desde la raíz, con Go 1.25, usar `go run ./cmd/pathsto` (o `npm run pathsto --`) seguido de:

- `traer ..` para obtener los repos, o `traer destino --local carpeta` para copiar los disponibles. Para preparar una versión hacen falta clones con historial Git.
- `validar` para leer los originales y controlar esquemas, referencias, evaluaciones y traducciones; `planes` para emitir el JSON por stdout.
- `validar-html site/dist`, `peso` y `desplegar revisar` para revisar el sitio armado. `desplegar preparar` escribe `version.json`; no publica.

El armado oficial usa Go. Se mantiene `npm run validar` antes de generar el sitio: conserva los controles editoriales e históricos de ampliaciones, reversiones, niveles, medios e índices que no cubre el validador Go. Si cambia el contrato de textos de `tools/idiomas.mjs`, regenerar su descripción ordenada con `go generate ./internal/contenido`.

Con `npm ci` y los siete repos, `go test -race ./...` contrasta el resultado con las funciones reales de `contenido.ts` y `tools/idiomas.mjs`. Sin los repos se omite el caso real; sin dependencias de Node se omite la comparación externa. CI también pasa el ejecutable en `PATHSTO_BIN` a los casos de rechazo de `tools/validar.test.mjs`.

## Hito 2: salida estática

Enumerar rutas antes de renderizar, rechazar colisiones y escribir en un directorio temporal. Usar `html/template` con datos tipados, un marco común y parciales compartidos. Mantener barras finales, anclas, atributos de datos, redirecciones históricas, `_headers` y `_redirects`. Comparar el árbol de salida y los contratos de navegación antes de reemplazar el armado actual.

Mapa de las **19 plantillas** de rutas públicas en `internal/sitio/plantillas`. Se indican las rutas, no los nombres de archivo; `I` es `[...idioma]` (vacío o en), `C` es `I/[carrera]`, `T` es `C/tramos/[materia]` y `U` es `I/[coleccion]/[curso]`.

| Prefijo | Plantillas |
| --- | --- |
| raíz (1) | `404` |
| I (5) | `index`, `acerca`, `atajos`, `explorar`, `mi-avance` |
| C (2) | `index`, `correlatividades` |
| T (7) | `index`, `bibliografia`, `[clase]`, `[clase]/solucion/[paso]`, `desafios/[desafio]`, `evaluacion`, `evaluarte` |
| U (4) | `index`, `[unidad]`, `[unidad]/[parte]`, `repaso` |

Los **8 endpoints** se materializan como archivos, sin servidor:

| Ruta | Productor |
| --- | --- |
| `medios/planes.json` | Catálogo de pasos por ámbito y clase |
| `medios/avance/[trozo].json` | Trozos de avance deduplicados por huella entre idiomas |
| `U/preguntas.json` | Banco de cada curso e idioma |
| `atajos/[curso]/archivos/[...ruta]` | Descargas declaradas, sin seguir enlaces |
| `medios/desafios/[...archivo]` | Archivos de trabajo y sus traducciones declaradas |
| `medios/img/[archivo]` | SVG revisado o WebP con sharp, nombrado por huella |
| `medios/katex/[...archivo]` | CSS y fuentes de la versión instalada |
| `medios/pagefind/[...archivo]` | Índice, fragmentos, filtros, módulo y WASM |

### Salidas y corte del despliegue

Copiar `site/public/*` sin alterar las rutas. Si hay `SITE_URL`, generar `sitemap.xml` sin redirecciones, 404 ni soluciones. Leer la caché de Wikipedia de `site/wikipedia.json` o de `WIKIPEDIA_CACHE` si está definida. Conservar el prefijo `/_astro/*` de los recursos compilados: lo usan `run_worker_first` de `wrangler.toml` y `site/public/_headers` para mantener el enrutamiento y la caché.

Workers Builds y el despliegue manual comparten `tools/desplegar.mjs`: compilan una vez en una carpeta temporal, validan con Node, arman y miden con Go, revisan los límites y escriben `version.json` antes de publicar.

### Cadena sin Astro ni Vite

1. Extraer los scripts de cliente a entradas TS explícitas. Empaquetar TS y CSS con la API Go de esbuild, ESM, división de módulos y nombres por contenido. Leer el metafile para enlazar cada entrada y su CSS desde el marco. Mantener el orden de los scripts iniciales y el ámbito de los estilos de componentes.
2. Enviar por lotes las fórmulas y diagramas únicos a un proceso Node de build por JSONL. Reutilizar el render y la compactación de `tools/medios.mjs` con KaTeX y beautiful-mermaid. Cachear por fuente, modo, opciones y versión. Enlazar la hoja de KaTeX sólo donde haya fórmulas sin usar middleware.
3. Pasar los registros por idioma de `internal/modelo/explorar.go` al mismo proceso. Usar Pagefind con `createIndex`, `addHTMLFile` y `getFiles`; mantener las exclusiones y el filtro de archivos de ese módulo. Cerrar el índice y el proceso aun ante errores.
4. Comparar JSON estructuralmente, ejecutar los controles de HTML, peso y Workers y probar la interacción sobre los ejemplos antes del cambio.

### Presupuesto local

Una corrida en macOS arm64, Node 22.24.0 y Go 1.26.1, con repos locales. Astro informó **56 130 ms** para 3 049 páginas (sin prebuild). Los comandos Go midieron **1 940 ms** para validar contenido y **575 ms** para revisar 4 646 HTML, incluidas redirecciones, y 156 929 enlaces. No incluyen compilación. Objetivo del segundo hito: armado en menos de **28 065 ms** (mitad de la referencia), validación en menos de 2 500 ms y HTML en menos de 1 000 ms. Comparar medianas de cinco corridas con los mismos commits, sin descargas ni caché de salida.

## Hito 3A completado: corte a Go sin Astro ni Vite

`npm run build` y el prebuild del workspace conservan los controles editoriales de Node. Luego `tools/pathsto.mjs` ejecuta `pathsto armar` con `PATHSTO_BIN` o, si no está definido, `go run ./cmd/pathsto`. El workspace acepta `--outDir` y lo traduce a `--destino`. Las 24 entradas de `site/src/entradas` se asocian a las plantillas en `internal/sitio/plantillas/recursos.json`.

Para medir el generador por separado desde la raíz, con los repos locales, `npm ci` y Node 22.24.0 en el PATH:

```sh
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
go build -o "$tmp/pathsto" ./cmd/pathsto
SITE_URL=https://example.org "$tmp/pathsto" armar --destino "$tmp/sitio"
"$tmp/pathsto" validar-html "$tmp/sitio"
"$tmp/pathsto" peso "$tmp/sitio"
"$tmp/pathsto" desplegar revisar --dist "$tmp/sitio"
```

Sin `--destino` se usa `site/dist`. El generador escribe también `version.json`. Publica por cambio de nombre en el mismo volumen; en macOS y Linux puede intercambiar un armado previo sin dejar la ruta vacía. No reemplaza una carpeta ocupada que no reconoce como salida. Los controles editoriales siguen siendo un paso aparte.

**Reparto del trabajo.** Go expande los parámetros de las rutas, controla colisiones y ejecuta las plantillas de `internal/sitio/plantillas` con tantos trabajadores como indique `GOMAXPROCS`. El marco y los parciales consultan el manifiesto de esbuild; un módulo se enlaza una sola vez, después de los parciales que usa. El Markdown de clases y soluciones viene de `internal/contenido`; `internal/md` procesa los documentos y las fichas con las traducciones de `internal/textos`.

`go test -race ./internal/sitio` arma el ejemplo en una carpeta temporal y comprueba 77 páginas, 33 redirecciones, enlaces, módulos, datos JSON, metadatos, Pagefind en ambos idiomas, peso y límites de Workers.

**Medición con los siete repos** (macOS arm64, Go 1.26.1, Node 22.24.0, sin compilación ni prebuild). En cinco armados de desarrollo a destinos nuevos, Go tardó 19 209, 21 757, 17 882, 17 433 y 17 215 ms (mediana **17 882 ms**). Tras los últimos ajustes de paridad, el control final tardó **19 985 ms**, frente a **56 130 ms** de la referencia histórica y 41 940 ms de una corrida local de Astro. Son dos referencias individuales, no medianas de Astro. Coincidieron las 4 646 rutas HTML (3 049 páginas y 1 597 redirecciones), los 51 JSON comunes y las rutas del mapa del sitio. El control HTML de Go revisó 166 556 enlaces internos en 545 ms sin errores. La cantidad de enlaces incluye las hojas y los módulos, que se agrupan de otra manera.

## Hito 3B completado: productores y catálogos en Go

`internal/modelo` reúne los planes, clases, desafíos y cursos por idioma. `internal/armar` prepara las descargas, bancos de preguntas e índices y escribe los trozos de Mi avance **antes** de producir su página. Los trozos conservan el orden de los campos, el límite de 32 KiB y la huella que usa el navegador.

`tools/medios-lote.mjs` recibe solo tres tareas: renderizar fórmulas y diagramas únicos, preparar los recursos de KaTeX e imágenes con sharp y generar el índice de Pagefind. El proceso termina antes de producir la primera página. `internal/sitio/rutas.go` enumera las 19 familias de rutas; los trabajadores de Go construyen los fragmentos y ejecutan las plantillas sin intercambiar vistas por JSONL.

### Medición

Referencia: `6db5d645`. macOS arm64, Go 1.26.1, Node 22.24.0 y los mismos repos locales. Se compiló una vez por versión y se ejecutó cinco veces el comando de arriba con destinos nuevos, sin prebuild. Tiempos en milisegundos informados por `pathsto armar`.

| Contenido | Antes | Después | Mediana | Reducción |
| --- | --- | --- | --- | --- |
| Siete repos (3 049 páginas) | 18 231, 19 546, 18 303, 17 733, 19 294 | 10 498, 9 602, 9 751, 10 118, 10 178 | **18 303 → 10 118** | 44,7 % |
| Ejemplo (77 páginas) | 679, 680, 678, 694, 706 | 511, 487, 493, 490, 497 | **680 → 493** | 27,5 % |

Para el ejemplo se usó `CAMINOS=tools/ejemplo BASES=tools/ejemplo-base CAPSULAS=tools/ejemplo-capsulas ATAJOS=tools/fixtures/atajo,tools/fixtures/atajo-lecciones`.

### Paridad

| Salida | HTML (redirecciones incluidas) | Redirecciones | JSON | Bloques JSON en HTML | Pagefind ES / EN |
| --- | ---: | ---: | ---: | ---: | ---: |
| Siete repos | 4 646 | 1 597 | 52 | 168 | 638 / 638 |
| Ejemplo | 110 | 33 | 11 | 42 | 26 / 26 |

Coincidieron las rutas, `sitemap.xml`, `_headers`, `_redirects`, las descargas, las huellas de avance, los bloques JSON y los registros de Pagefind por URL y tipo. Los JSON se compararon por contenido, salvo la fecha y revisión de `version.json`. En el HTML solo cambia la huella del módulo de clase: las soluciones y opciones se insertan como nodos, sin volver a interpretar su HTML.

Los siete repos pasaron `validar-html`, `peso` y `desplegar revisar`. Sobre el ejemplo pasaron las 168 pruebas de navegador y las de Wikipedia, comparación, cierres y clase terminada.
