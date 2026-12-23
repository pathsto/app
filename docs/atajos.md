# Atajos con lecciones

Un atajo con lecciones se escribe en un solo plan, `atajo.json`, con etapas y lecciones en el orden en que se muestran. Reemplaza a `capsulas.json` y `lecciones.json`, y no puede estar junto a ellos. Los atajos que ya usan esos archivos siguen igual ([capsulas.md](capsulas.md#atajos)).

Por ahora la app lo valida y dice qué falta traducir, si le pasás la carpeta. El sitio todavía no lo muestra: no lo sumes a `atajos.json`, porque `npm run validar` sin carpeta y el armado cortan ahí.

El plan va en `atajos/<id>/atajo.json` dentro de una colección, o en la raíz de un repo propio. Hay un ejemplo completo en `tools/fixtures/atajo-lecciones`:

```sh
npm run validar -- tools/fixtures/atajo-lecciones/atajos/entregas-a-tiempo
npm run traducir -- tools/fixtures/atajo-lecciones/atajos/entregas-a-tiempo --todo
```

## El plan

El esquema es `schemas/atajo.schema.json`. Son obligatorios `formato` (siempre `1`), `id`, `repo`, `titulo`, `descripcion`, `version`, `idiomas` (`["es", "en"]`), `licencia` y `etapas`. Al lado pueden ir `INICIO.md`, la presentación, y `recursos.json`, las fuentes. El `id` no puede tener dos o tres letras, como un idioma, ni ser una dirección de la app.

Cada etapa tiene `id` (ni `repaso` ni `preguntas`), `titulo` y `lecciones`. Un Markdown se usa en una sola lección. Cada lección tiene:

| Campo | Qué es |
|---|---|
| `numero` | De 1 a 99, único en la etapa. No es la posición: el orden lo da la lista. No lo cambies después de publicar, porque es la clave del avance. |
| `titulo`, `minutos` | El título y cuánto lleva. |
| `lectura` | El Markdown de la lección, sin límite de largo. |
| `practica`, `solucion` | Opcionales. La solución necesita una práctica. |
| `preguntas` | Opcionales, con el formato de una autoevaluación. |

## Archivos para bajar

`archivos` es la lista de lo que se puede bajar: `.md`, `.txt`, `.csv`, `.json`, `.jsonl` y `.py`. Son archivos de texto, sin permiso de ejecución, y nada se ejecuta. No van enlaces simbólicos, rutas que salgan de la carpeta ni nombres que empiecen con punto, como `.gitignore`. En los nombres van letras sin acento, números, `-`, `_` y `.`.

Declará solo el original de un Markdown: su `.en.md` se busca al lado. Si otro archivo tiene versión en inglés, declará los dos:

```json
"archivos": ["proyecto/LEEME.md", "datos/entregas.csv", "datos/entregas.en.csv"]
```

## Idiomas

Cada Markdown tiene su par `.en.md`, y `atajo.json` y `recursos.json`, su `.en.json`, con la huella del original ([idiomas.md](idiomas.md)). Si falta un par, es un error. En `atajo.en.json` las etapas van por `id`, las lecciones por `numero` sin ceros adelante y las preguntas por `id`.
