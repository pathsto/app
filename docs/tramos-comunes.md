# Tramos comunes

Algunas tramos sirven para más de un camino: pensamiento crítico, lógica, escritura, programación. En vez de copiarlas en cada camino, viven en un repo aparte, una **base**, y cada camino las suma a su plan. La primera es [pathsto/base](https://github.com/pathsto/base).

## Qué hay en una base

Un repo de base tiene la misma forma que el de un camino, con `base.json` en lugar de `camino.json` y sin `INICIO.md`:

```
base.json                    las materias comunes y las correlativas entre ellas
base.en.json                 su traducción (titulo, descripcion, materias.<id>.titulo)
tramos/<id>/tramo.json, recursos.json, clases/, labs/, desafios/
```

```json
{
  "id": "base",
  "titulo": "Tramos comunes",
  "version": "0.1.0",
  "repo": "pathsto/base",
  "idiomas": ["es", "en"],
  "materias": [
    { "id": "pensamiento-critico", "titulo": "Pensamiento crítico y argumentación", "requiere": [], "junto_con": "escritura" },
    { "id": "escritura", "titulo": "Escritura y comunicación técnica", "requiere": ["pensamiento-critico"], "junto_con": "pensamiento-critico" }
  ]
}
```

- `id`: con este id se guarda el avance en sus tramos. No puede ser el de un camino.
- `repo`: el que nombran los caminos para usar sus tramos.
- `materias[].requiere`: las correlativas **dentro de la base**. No hay `paso`: el paso lo pone cada camino.

El esquema está en [`schemas/base.schema.json`](../schemas/base.schema.json). Los tramos, clases, laboratorios y desafíos de una base siguen las mismas reglas que los de un camino.

## Cómo la usa un camino

La app declara las bases en [`caminos.json`](../caminos.json), al lado de los caminos, con la misma forma (`repo` y, si hace falta, `dir` y `rama`):

```json
{
  "carreras": [{ "repo": "pathsto/ciberseguridad" }],
  "bases": [{ "repo": "pathsto/base" }]
}
```

Un camino nombra el tramo en su `camino.json` como cualquier otro, con su paso, su bloque y sus correlativas, y le agrega `desde` con el repo de la base:

```json
{ "id": "logica", "numero": 3, "titulo": "Lógica y matemática discreta", "bloque": "Base común", "paso": 2, "requiere": [], "desde": "pathsto/base" }
```

Con eso:

- El tramo aparece dentro del camino, en su paso, en el mapa de correlatividades y en la barra, con sus clases y desafíos en `/<camino>/tramos/<id>/…`. Su página dice que es común, de qué repo sale y qué caminos la usan.
- El material se lee del repo de la base. Los links al repo, a los laboratorios y para avisar un error van a ese repo.
- El camino no puede tener también `tramos/<id>/`: el material está en un solo lugar.
- Las correlativas que el tramo tiene en la base el camino también las tiene que pedir, directa o a través de otro tramo. Puede pedir más, y los demás tramos del camino pueden requerir la común.

## El avance cuenta en todos los caminos

El avance en un tramo común se guarda con el `id` de la base, no con el del camino: el navegador guarda `gufa:base:logica/01`. Por eso lo que alguien hizo en `logica/01` desde un camino aparece hecho en todas las que usan Lógica, en la clase, en el inicio de cada camino y en el mapa.

La migración `api/migrations/003_materias_comunes.sql` pasó a `base` lo guardado en los cuatro tramos que salieron de ciberseguridad (pensamiento-critico, logica, escritura y programacion), sin borrar filas. En el navegador, lo guardado como `gufa:ciberseguridad:logica/01` pasa solo a la clave nueva la primera vez que se abre la clase o el mapa.

Mi avance (`/mi-avance/`) lo muestra igual: el estado de un tramo común sale del avance guardado con el id de la base, así que si está aprobado en un camino aparece aprobado en todos los que lo usan, y lo que pide ese tramo se habilita en cada uno.

Si otro tramo pasa más adelante de un camino a una base, hace falta una migración igual, con su id y su camino.

## Qué controla el validador

`npm run validar` valida primero cada base y después cada camino. De una base, lo mismo que de un camino (esquemas, tramos, clases, laboratorios, desafíos, traducciones) más que sus correlativas existan y no tengan ciclos. De un camino que usa tramos comunes:

- que la base de `desde` esté entre las leídas y tenga ese tramo,
- que el camino no tenga carpeta para ese tramo,
- que pida las correlativas que el tramo tiene en la base,
- que el camino no se llame como la base y que su original esté en el mismo idioma,
- con los [niveles prendidos](formato.md#prender-los-niveles-de-un-camino), que el camino pida lo que la base pide en `requiere_con_niveles`, que todos sus tramos declaren sus niveles y que ninguna [clase que se ve siempre](formato.md#clases-esenciales-y-para-profundizar) requiera una de profundizar, también cuando la cadena sale de la base hacia el camino o hacia otra base.

Una base de `caminos.json` que no está clonada es solo un aviso: si un camino usa sus tramos, ese camino da el error y dice qué clonar.

Para probar con otras carpetas: `BASES=<carpeta>,<carpeta>` (vacía, ninguna), igual que `CARRERAS`. `npm run validar -- ../base` valida una base sola, y `npm run traducir` lista también lo que falta traducir en las bases.

El camino de ejemplo (`tools/ejemplo`) usa la base de ejemplo (`tools/ejemplo-base`): `CONTENT_DIR=tools/ejemplo BASES=tools/ejemplo-base npm run dev -w site`. El CI y la prueba de navegador las recorren juntas y comprueban que el avance de la clase común quede con el id de la base.
