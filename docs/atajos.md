# Atajos con lecciones

Un atajo con lecciones se escribe en un solo plan, `atajo.json`, con etapas y lecciones en el orden en que se muestran. Reemplaza a `capsulas.json` y `lecciones.json`, y no puede estar junto a ellos. Los atajos que ya usan esos archivos siguen igual ([capsulas.md](capsulas.md#atajos)).

El plan va en `atajos/<id>/atajo.json` dentro de una colección, o en la raíz de un repo propio. Cada etapa se lee en una página, con sus lecciones una abajo de la otra. Hay un ejemplo completo en `tools/fixtures/atajo-lecciones`:

```sh
npm run validar -- tools/fixtures/atajo-lecciones/atajos/entregas-a-tiempo
npm run traducir -- tools/fixtures/atajo-lecciones/atajos/entregas-a-tiempo --todo
```

## Publicarlo

En una colección, lo publica `atajos.json`, como a los demás. Un repo propio lleva `estado` en su línea de `caminos.json`, `borrador` o `publicado`. Si falta, el sitio no se arma. El repo de contenido no puede publicarse solo:

```json
"atajos": [{ "repo": "pathsto/mi-atajo", "estado": "publicado" }]
```

## El plan

El esquema es `schemas/atajo.schema.json`. Son obligatorios `formato` (siempre `1`), `id`, `repo`, `titulo`, `descripcion`, `version`, `idiomas` (`["es", "en"]`), `licencia` y `etapas`. Al lado pueden ir `INICIO.md`, la presentación, y `recursos.json`, las fuentes. Para llevar desde `INICIO.md` a la lista de etapas, enlazá `#etapas`; a los cierres, `#eleccion-<grupo>`; a las fuentes, `#fuentes`. Son iguales en `INICIO.en.md`. El `id` no puede tener dos o tres letras, como un idioma, ni ser una dirección de la app.

Cada etapa tiene `id` (ni `repaso`, ni `preguntas`, ni `archivos`), `titulo` y `lecciones`. Un Markdown se usa en una sola lección. Cada lección tiene:

| Campo | Qué es |
|---|---|
| `numero` | De 1 a 99, único en la etapa. No es la posición: el orden lo da la lista. No lo cambies después de publicar, porque es la clave del avance. |
| `titulo`, `minutos` | El título y cuánto lleva. |
| `lectura` | El Markdown de la lección, sin límite de largo. |
| `practica`, `solucion` | Opcionales. La solución necesita una práctica. |
| `preguntas` | Opcionales, con el formato de una autoevaluación. |
| `optativa` | `true` si no hace falta para terminar el atajo. |
| `grupo_eleccion` | Un nombre, en minúsculas y con guiones. De las lecciones con el mismo nombre alcanza con completar una. No va junto con `optativa`. |
| `ficha` | Opcional: textos cortos para decidir antes de abrirla. `para_que` y `requisitos` van en cualquier lección; `elegilo_si`, solo con `grupo_eleccion`. No repitas los minutos: salen de `minutos`. |

## Optativas y grupos de elección

Sin `optativa` ni `grupo_eleccion`, una lección es obligatoria. Un grupo tiene dos lecciones o más, que pueden estar en distintas etapas. No pueden ser optativas todas las lecciones del atajo.

```json
{ "numero": 6, "titulo": "Presentar el proyecto", "minutos": 300, "lectura": "…", "grupo_eleccion": "cierre" }
```

Los dos campos van solo en `atajo.json`, no en la traducción. Nada sale del título: decir «optativa» ahí no la hace optativa.

- **Seguir** lleva a donde quedó la persona o a la primera obligatoria sin leer. Vuelve a una optativa, o a una de un grupo, solo si la empezó: completó un paso o guardó una respuesta. Abrirla no cuenta. Desde ahí se puede volver al recorrido, y «Seguir» deja de proponerla sin borrar lo hecho.
- **Cada lección de un grupo tiene su página**, `/atajos/<atajo>/<etapa>/<NN>/`. En la etapa queda una tarjeta con lo necesario para decidir y el enlace. Los enlaces de antes, `<etapa>/#c-NN` y sus secciones, llevan a esa página; sin JavaScript muestran la tarjeta.
- **Elegir**: sin obligatorias pendientes, ofrece las lecciones del grupo. Si ya empezó una, vuelve a esa y ofrece las otras. Una de la que se volvió al recorrido se propone de nuevo solo si no hay otra empezada. Con varios grupos, va de a uno.
- **Terminado** es tener completas todas las obligatorias y al menos una de cada grupo, en cualquier orden.
- **El tiempo** suma las obligatorias y la más larga de cada grupo. No cambia con lo hecho. Las optativas se muestran aparte. Si hace falta una aclaración, como que lleva más al empezar, va en `nota_tiempo`, en la raíz del plan.
- **Lo leído de cada etapa** cuenta las obligatorias y las optativas que se completaron. Lo que se salteó no se muestra como algo que falta.
- **El repaso** trae solo lo que se completó, también de una optativa.

Las reglas están en `site/src/lib/plan-atajo.ts`.

Una ficha ayuda a decidir. Si falta, el sitio no deja un hueco:

```json
"ficha": { "elegilo_si": "Preferís dejarlo por escrito.", "para_que": "Practicar un informe de una página.", "requisitos": "La cuenta de la etapa 2." }
```

## Recorrido rápido

Es opcional: una parte del atajo para quien no puede hacerlo completo. Son las mismas lecciones, en el mismo orden y con el mismo avance. Marcá cada una con `"rapida": true`, también el cierre:

```json
{ "numero": 4, "titulo": "Mirar los datos", "minutos": 75, "lectura": "…", "rapida": true,
  "preparacion": { "de": "pedido/02", "minutos": 5, "texto": "lecciones/pedido/04/preparacion.md" } }
```

- El rápido tiene que saltear alguna lección que no sea optativa, no puede incluir optativas y necesita una lección de cada grupo de elección.
- **`preparacion`** va en una lección del rápido que necesita algo de otra anterior que el rápido saltea. `de` es esa lección y `texto`, un Markdown propio, con su `.en.md` al lado. Sus minutos suman solo en el rápido. No marca la otra lección como hecha.
- **`nota_rapida`**, en la raíz, dice para quién es, y se traduce como `nota_tiempo`. Los minutos y la cantidad de lecciones los calcula el sitio.
- Lo que no es del rápido cuenta ahí como optativo. Con un solo cierre, «Seguir» va directo, sin elegir.
- **Se elige en el plan**, y se puede cambiar en cualquier momento sin perder lo hecho. La elección queda en ese navegador (`gufa-recorrido-<atajo>`) y no viaja con el avance. Sin JavaScript se ve el completo.
- El selector nombra el cierre del rápido con lo que su título tiene antes de `·` o `:`. Que sea un nombre que entre en «con el …»: «Cierre con código · Segundo caso» da «con el cierre con código». Sin `·` ni `:`, no lo nombra.

## Archivos para bajar

`archivos` es la lista de lo que se puede bajar: `.md`, `.txt`, `.csv`, `.json`, `.jsonl` y `.py`. Son archivos de texto, sin permiso de ejecución, y nada se ejecuta. No van enlaces simbólicos, rutas que salgan de la carpeta ni nombres que empiecen con punto, como `.gitignore`. En los nombres van letras sin acento, números, `-`, `_` y `.`.

Declará solo el original de un Markdown: su `.en.md` se busca al lado. Si otro archivo tiene versión en inglés, declará los dos:

```json
"archivos": ["proyecto/LEEME.md", "datos/entregas.csv", "datos/entregas.en.csv"]
```

Las lecciones enlazan estos archivos con una ruta relativa, como en GitHub. En el sitio, el enlace los baja como texto desde `/atajos/<id>/archivos/`. No hay una lista de descargas ni un `.zip`: enlazá cada archivo donde se usa, y los de una solución, dentro de la solución. En inglés, el enlace lleva a la versión en inglés si está declarada; si no, al original.

## Idiomas

Cada Markdown tiene su par `.en.md`, y `atajo.json` y `recursos.json`, su `.en.json`, con la huella del original ([idiomas.md](idiomas.md)). Si falta un par, es un error. En `atajo.en.json` las etapas van por `id`, las lecciones por `numero` sin ceros adelante y las preguntas por `id`. `ficha`, `nota_tiempo` y `nota_rapida` se traducen ahí, con los mismos nombres.
