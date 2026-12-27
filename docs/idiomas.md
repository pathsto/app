# Idiomas

Todo el material está en castellano y en inglés, en el mismo repo del camino y en los mismos archivos: cada traducción vive al lado de su original. No hay un sitio por idioma ni traducción automática: si una parte no está traducida, el sitio muestra el original con un aviso.

- El castellano es el idioma original. Ahí se escribe todo primero y ahí vive la estructura: ids, orden de los pasos, archivos, respuestas correctas.
- Una traducción tiene solo texto, y anota la **huella** del original del que sale. Si el original cambia, la huella deja de coincidir y el validador avisa.
- El progreso de quien estudia va por id de clase, de paso y de pregunta, que son los mismos en todos los idiomas: cambiar de idioma no pierde nada.

## Qué idiomas tiene un camino

`camino.json` puede decirlo; si no lo dice, son castellano e inglés. Una base de tramos comunes lo dice igual en su `base.json`, y su original tiene que estar en el mismo idioma que el de los caminos. Los tramos comunes se traducen en el repo de la base, no en el de cada camino (ver [tramos-comunes.md](tramos-comunes.md)):

```json
"idiomas": ["es", "en"]
```

El primero es el original. Sumar un idioma es agregarlo a esa lista y traducir los archivos, sin tocar código: el sitio arma `/<idioma>/` para cada uno (por ejemplo `/en/ciberseguridad/tramos/intro-seguridad/01/`) y el selector lo muestra. Los textos de la interfaz salen de `site/src/textos/<idioma>.json` en el repo de la app (pathsto/app); si un idioma todavía no tiene ese archivo, la interfaz se ve en castellano (sumarlo es copiar `es.json` y traducir los valores).

## Markdown: el archivo entero, con la huella en el frontmatter

`lectura.md` → `lectura.en.md`, `consigna.md` → `consigna.en.md`, `INICIO.md` → `INICIO.en.md`, y así con cada `.md` que muestra el sitio.

```markdown
---
original: d23f951a1d3b
---
# Counting lines (7 min)

The `wc -l` command counts the line breaks in a file.
```

`original` es la huella de `lectura.md` en el momento de traducirla: los primeros 12 caracteres del SHA-256 del archivo. No hace falta calcularla a mano: `npm run traducir` la muestra.

### Lecciones de atajos

El piloto de [lectura continua](capsulas.md#lectura-continua-por-unidad-piloto-de-atajos) exige pares completos en español e inglés. Para cada ruta de `lecciones.json`, por ejemplo `hacer/reto.md`, creá `hacer/reto.en.md` con la huella del original completo. Podés empezar con `npm run traducir -- --plantilla tools/fixtures/atajo/hacer/reto.md` desde la app y adaptar la ruta a tu archivo. El informe agrupa los archivos bajo `lecciones`. Una traducción ausente, vacía o sin huella hexadecimal de 12 caracteres impide el build. Si la huella quedó vieja, el validador avisa para que revises el par. Los demás idiomas muestran el español con aviso. El manifiesto se comparte entre idiomas.

En un ejemplo inventado, traducí juntos los nombres de variables, los valores de muestra, los encabezados y las celdas de la tabla. Usá los mismos términos en la consigna y la solución. Por ejemplo, en Python `tamaño == "grande"` pasa a `size == "large"`. Conservá la sintaxis del lenguaje (`if`, `or`, `==`), los nombres de la API y cualquier clave o valor que exija un sistema real. Comprobá que el resultado sea el mismo en ambos idiomas.

Un [atajo con lecciones](atajos.md#idiomas) (`atajo.json`) también exige los pares completos.

## JSON: un archivo hermano solo con los textos

`clase.json` → `clase.en.json`, `autoevaluacion.json` → `autoevaluacion.en.json`, `tramo.json` → `tramo.en.json`, y también `camino.json`, `base.json`, `recursos.json` y `desafio.json`.

La traducción no repite la estructura: tiene `original` y los textos, con la misma forma que el original, salvo que las listas de cosas con id se escriben como un objeto por id. Así reordenar pasos o sumar uno no corre los textos de lugar.

```json
{
  "original": "c0dc64976718",
  "titulo": "Counting lines: an example class",
  "objetivos": ["Count the lines of a file and show how you checked it"],
  "bibliografia": {
    "articulo-ficticio": { "para_que": "The reading comes from here." }
  },
  "pasos": {
    "previa": { "titulo": "Before reading", "texto": "How would you count the lines of a very long file?" },
    "error": { "pista": "Count the lines of the example by hand." }
  }
}
```

```json
{
  "original": "a50fb0702fa7",
  "preguntas": {
    "opcion-uno": {
      "enunciado": "How many lines does a file with `uno` and `dos`, one per line, have?",
      "opciones": ["One", "Two"],
      "explicacion": "There is one line per word, so there are two."
    }
  }
}
```

Qué se traduce de cada archivo (lo demás queda como en el original):

| Archivo | Textos | Las listas con id van por |
|---|---|---|
| `camino.json` | `titulo`, `descripcion`, `vertical.nombre`, `materias.<id>.titulo`, `materias.<id>.bloque` | `id`, `vertical.id` |
| `base.json` (tramos comunes) | `titulo`, `descripcion`, `materias.<id>.titulo` | `id` |
| `tramo.json` | `titulo`, `objetivo`, `contenidos`, `proyecto`, `evaluacion_sin_ia`, `licencia.texto`, `licencia.codigo`, `clases.<numero>.titulo`, `clases.<numero>.practica`, `desafios.<numero>.titulo` | `numero` |
| `clase.json` | `titulo`, `objetivos`, `bibliografia.<ref>.para_que`, `pasos.<id>.titulo`, `.texto`, `.pista`, `.para_que` | `ref` y `id` |
| autoevaluaciones | `preguntas.<id>.enunciado`, `.opciones`, `.explicacion`, `.respuesta_modelo` | `id` |
| `recursos.json` | `recursos.<id>.titulo`, `recursos.<id>.por_que` | `id` |
| `desafio.json` | `titulo`, `objetivos` | |

Una lista de textos (`objetivos`, `contenidos`, `opciones`) se traduce por posición y tiene que tener el mismo largo que en el original; si no, el sitio usa la del original. La huella de un JSON se calcula solo sobre estos textos: cambiar la versión, el estado o un minuto no deja vieja la traducción.

Una traducción puede ser parcial: lo que no trae se muestra en el original. En la portada, un atajo con `atajo.json` muestra su descripción, igual que en `/atajos/`. En los demás se muestra solo si es una pregunta, y se omite si falta en el idioma elegido. El título y los enlaces se conservan.

Se eligió el archivo hermano y no `{ "es": "...", "en": "..." }` en cada campo porque así el original queda igual de legible, quien traduce toca un solo archivo por idioma, sumar un idioma no cambia ningún archivo existente y cada traducción tiene una sola huella para saber si está al día.

## Qué hay que traducir

```sh
npm run traducir                         # lo que falta o quedó viejo, por clase, con la huella a anotar
npm run traducir -- --todo               # también lo que está al día
npm run traducir -- --idioma en          # un solo idioma
npm run traducir -- --plantilla tramos/x/clases/01-y/clase.json > tramos/x/clases/01-y/clase.en.json
```

`--plantilla` imprime una traducción para empezar: el Markdown con su frontmatter, o el JSON solo con los textos y la huella. Se reemplaza el castellano y listo.

Cuando una traducción quedó vieja, `npm run traducir` dice qué huella tenía y cuál tiene hoy el original; con `git log -p <original>` se ve qué cambió. Se actualiza el texto y después `original`. En un JSON, además, lista los textos nuevos que la traducción todavía no tiene.

## Qué controla el validador

- Avisa, sin fallar, cuando falta una traducción o cuando el original cambió después de traducirla, y al final lista el estado por camino, tramo, clase y desafío.
- Avisa si una traducción de JSON trae un texto que el original no tiene (un id que cambió, por ejemplo): se ignora.
- Da error si las preguntas de un desafío están en los dos idiomas y los ids no son exactamente los mismos, también en un borrador. El orden no importa.
- Da error si una traducción no se puede leer o no tiene `original`: una traducción que nadie sabe si está al día no se publica.

Un camino sin ninguna traducción es válido: solo tiene avisos.

## Qué hace el sitio

- El castellano va en `/`, el inglés en `/en/` (y cada idioma nuevo en `/<idioma>/`): `/ciberseguridad/` y `/en/ciberseguridad/`. Con varios caminos, el sitio tiene los idiomas de todos; un camino que no declara un idioma igual se ve en `/<idioma>/`, en el original y con el aviso. Por eso el id de un camino no puede ser un código de idioma (`en`, `pt`): el validador lo rechaza. Hay un selector de idioma en el encabezado: el de Starlight en compu, y uno corto (ES · EN) en celu.
- Cada clase dice en qué idiomas está ("Disponible en Español · English (en parte)"). La página del tramo lo repite al lado de una clase solo si alguna traducción está a medias: que esté en todos no hace falta decirlo en cada renglón.
- Si a una clase, un desafío o un tramo le falta la traducción, se ve el original con un aviso arriba, y cada parte sin traducir lleva una nota y `lang="es"`. Si el original cambió después de traducirla, también avisa.
- «Escuchar» lee con una voz del idioma de la lectura: inglés en `/en/`, o castellano si esa lectura todavía no está traducida.

En una unidad de un atajo, con JavaScript, el selector conserva el ancla de la dirección si existe en la unidad y apunta a una lectura (`#c-03`), una pregunta (`#c-03-pregunta-1`), una práctica (`#c-03-practica`), su solución, que sigue cerrada (`#c-03-solucion`), o el final (`#cap-fin`). No copia parámetros ni otros fragmentos. Desplazarse sin cambiar el ancla no guarda una posición nueva. Sin JavaScript funcionan los enlaces directos con ancla en ambos idiomas. El selector estático lleva a la unidad porque el fragmento de la dirección solo lo conoce el navegador.

## Recursos: idioma y subtítulos

Cada ficha de `recursos.json` ya dice `idioma`, el del recurso. Un video puede decir además qué subtítulos tiene:

```json
{ "id": "charla", "tipo": "video", "idioma": "en", "subtitulos": ["en", "es"], … }
```

El sitio lo muestra en el idioma de la página: "en inglés · subtítulos en inglés y español".
