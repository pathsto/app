# Materias comunes

Algunas materias sirven para más de una carrera: pensamiento crítico, lógica, escritura, programación. En vez de copiarlas en cada carrera, viven en un repo aparte, una **base**, y cada carrera las suma a su plan. La primera es [msenatori/gufa_base](https://github.com/msenatori/gufa_base).

## Qué hay en una base

Un repo de base tiene la misma forma que el de una carrera, con `base.json` en lugar de `carrera.json` y sin `INICIO.md`:

```
base.json                    las materias comunes y las correlativas entre ellas
base.en.json                 su traducción (titulo, descripcion, materias.<id>.titulo)
materias/<id>/materia.json, recursos.json, clases/, labs/, desafios/
```

```json
{
  "id": "base",
  "titulo": "Materias comunes de GUFA",
  "version": "0.1.0",
  "repo": "msenatori/gufa_base",
  "idiomas": ["es", "en"],
  "materias": [
    { "id": "pensamiento-critico", "titulo": "Pensamiento crítico y argumentación", "requiere": [], "junto_con": "escritura" },
    { "id": "escritura", "titulo": "Escritura y comunicación técnica", "requiere": ["pensamiento-critico"], "junto_con": "pensamiento-critico" }
  ]
}
```

- `id`: con este id se guarda el avance en sus materias. No puede ser el de una carrera.
- `repo`: el que nombran las carreras para usar sus materias.
- `materias[].requiere`: las correlativas **dentro de la base**. No hay `paso`: el paso lo pone cada carrera.

El esquema está en [`schemas/base.schema.json`](../schemas/base.schema.json). Las materias, clases, laboratorios y desafíos de una base siguen las mismas reglas que los de una carrera.

## Cómo la usa una carrera

La app declara las bases en [`carreras.json`](../carreras.json), al lado de las carreras, con la misma forma (`repo` y, si hace falta, `dir` y `rama`):

```json
{
  "carreras": [{ "repo": "msenatori/gufa_ciberseguridad" }],
  "bases": [{ "repo": "msenatori/gufa_base" }]
}
```

Una carrera nombra la materia en su `carrera.json` como cualquier otra, con su paso, su bloque y sus correlativas, y le agrega `desde` con el repo de la base:

```json
{ "id": "logica", "numero": 3, "titulo": "Lógica y matemática discreta", "bloque": "Base común", "paso": 2, "requiere": [], "desde": "msenatori/gufa_base" }
```

Con eso:

- La materia aparece dentro de la carrera, en su paso, en el mapa de correlatividades y en la barra, con sus clases y desafíos en `/<carrera>/materias/<id>/…`. Su página dice que es común, de qué repo sale y qué carreras la usan.
- El material se lee del repo de la base. Los links al repo, a los laboratorios y para avisar un error van a ese repo.
- La carrera no puede tener también `materias/<id>/`: el material está en un solo lugar.
- Las correlativas que la materia tiene en la base la carrera también las tiene que pedir, directa o a través de otra materia. Puede pedir más, y las demás materias de la carrera pueden requerir la común.

## El avance cuenta en todas las carreras

El avance en una materia común se guarda con el `id` de la base, no con el de la carrera: la API recibe `"carrera": "base"` para sus clases. Por eso lo que alguien hizo en `logica/01` desde una carrera aparece hecho en todas las que usan Lógica, en la clase, en el inicio de cada carrera y en el mapa. Sin cuenta, el navegador guarda igual: `gufa:base:logica/01`.

La migración `api/migrations/003_materias_comunes.sql` pasó a `base` lo guardado en las cuatro materias que salieron de ciberseguridad (pensamiento-critico, logica, escritura y programacion), sin borrar filas. En el navegador, lo guardado como `gufa:ciberseguridad:logica/01` pasa solo a la clave nueva la primera vez que se abre la clase o el mapa.

Mi avance (`/mi-avance/`) lo muestra igual: el estado de una materia común sale del avance guardado con el id de la base, así que si está aprobada en una carrera aparece aprobada en todas las que la usan, y lo que pide esa materia se habilita en cada una.

Si otra materia pasa más adelante de una carrera a una base, hace falta una migración igual, con su id y su carrera.

## Qué controla el validador

`npm run validar` valida primero cada base y después cada carrera. De una base, lo mismo que de una carrera (esquemas, materias, clases, laboratorios, desafíos, traducciones) más que sus correlativas existan y no tengan ciclos. De una carrera que usa materias comunes:

- que la base de `desde` esté entre las leídas y tenga esa materia,
- que la carrera no tenga carpeta para esa materia,
- que pida las correlativas que la materia tiene en la base,
- que la carrera no se llame como la base y que su original esté en el mismo idioma.

Una base de `carreras.json` que no está clonada es solo un aviso: si una carrera usa sus materias, esa carrera da el error y dice qué clonar.

Para probar con otras carpetas: `BASES=<carpeta>,<carpeta>` (vacía, ninguna), igual que `CARRERAS`. `npm run validar -- ../gufa_base` valida una base sola, y `npm run traducir` lista también lo que falta traducir en las bases.

La carrera de ejemplo (`tools/ejemplo`) usa la base de ejemplo (`tools/ejemplo-base`): `CONTENT_DIR=tools/ejemplo BASES=tools/ejemplo-base npm run dev -w site`. El CI y la prueba de navegador las recorren juntas y comprueban que el avance de la clase común quede con el id de la base.
