# Migración del sitio a Go

## Hito 1: contratos

Desde la raíz, con Go 1.25, usar `go run ./cmd/pathsto` (o `npm run pathsto --`) seguido de:

- `traer ..` para obtener los repos, o `traer destino --local carpeta` para copiar los disponibles. Para preparar una versión hacen falta clones con historial Git.
- `validar` para leer los originales y controlar esquemas, referencias, evaluaciones y traducciones; `planes` para emitir el JSON por stdout.
- `validar-html site/dist`, `peso` y `desplegar revisar` para revisar el sitio armado. Sólo `desplegar preparar` escribe `version.json`; no publica.

Astro sigue armando el sitio. No quitar todavía el control de Node del build: conserva los controles editoriales e históricos de ampliaciones, reversiones, niveles, medios e índices que no cubre el validador Go. Los comandos npm anteriores siguen disponibles. Si cambia el contrato de textos de `tools/idiomas.mjs`, regenerar su descripción ordenada con `go generate ./internal/contenido`.

Con `npm ci` y los siete repos, `go test -race ./...` contrasta el resultado con las funciones reales de `contenido.ts` y `tools/idiomas.mjs`. Sin los repos se omite el caso real; sin dependencias de Node se omite la comparación externa. CI también pasa el ejecutable en `PATHSTO_BIN` a los casos de rechazo de `tools/validar.test.mjs`.

## Hito 2: salida estática

Enumerar rutas antes de renderizar, rechazar colisiones y escribir en un directorio temporal. Usar `html/template` con datos tipados, un marco común y parciales compartidos. Mantener barras finales, anclas, atributos de datos, redirecciones históricas, `_headers` y `_redirects`. Comparar el árbol de salida y los contratos de navegación antes de reemplazar el armado actual.

Mapa de las **19 plantillas** bajo `site/src/pages`. Cada nombre lleva extensión `.astro`; `I` es `[...idioma]` (vacío o en), `C` es `I/[carrera]`, `T` es `C/tramos/[materia]` y `U` es `I/[coleccion]/[curso]`.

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

Copiar `site/public/*` sin alterar las rutas. Si hay `SITE_URL`, generar `sitemap.xml` sin redirecciones, 404 ni soluciones. Leer la caché de Wikipedia de `site/wikipedia.json` o de `WIKIPEDIA_CACHE` si está definida. Conservar el prefijo `/_astro/*` de los recursos compilados o cambiarlo en el mismo corte en el generador, `run_worker_first` de `wrangler.toml` y `site/public/_headers` para mantener el enrutamiento y la caché.

Tras verificar la paridad de ambos armados, cambiar `armar:cloudflare` y el flujo de `tools/desplegar.mjs` para usar el generador Go. Conservar la revisión de límites y la escritura de `version.json` antes de publicar.

### Cadena sin Astro ni Vite

1. Extraer los scripts de cliente a entradas TS explícitas. Empaquetar TS y CSS con la API Go de esbuild, ESM, división de módulos y nombres por contenido. Leer el metafile para enlazar cada entrada y su CSS desde el marco. Mantener el orden de los scripts iniciales y el ámbito de los estilos de componentes.
2. Enviar por lotes las fórmulas y diagramas únicos a un proceso Node de build por JSONL. Reutilizar el render y la compactación de `tools/medios.mjs` con KaTeX y beautiful-mermaid. Cachear por fuente, modo, opciones y versión. Enlazar la hoja de KaTeX sólo donde haya fórmulas, como hace el middleware actual.
3. Pasar los registros por idioma de `explorar.ts` al mismo proceso. Usar Pagefind con `createIndex`, `addHTMLFile` y `getFiles`; mantener las exclusiones y el filtro de archivos de ese módulo. Cerrar el índice y el proceso aun ante errores.
4. Comparar JSON estructuralmente, ejecutar los controles de HTML, peso y Workers y probar la interacción sobre los ejemplos antes del cambio.

### Presupuesto local

Una corrida en macOS arm64, Node 22.24.0 y Go 1.26.1, con repos locales. Astro informó **56 130 ms** para 3 049 páginas (sin prebuild). Los comandos Go midieron **1 940 ms** para validar contenido y **575 ms** para revisar 4 646 HTML, incluidas redirecciones, y 156 929 enlaces. No incluyen compilación. Objetivo del segundo hito: armado en menos de **28 065 ms** (mitad de la referencia), validación en menos de 2 500 ms y HTML en menos de 1 000 ms. Comparar medianas de cinco corridas con los mismos commits, sin descargas ni caché de salida. El tiempo del generador nuevo es una meta, no una medición.
