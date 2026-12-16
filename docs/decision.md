# La decisión antes de leer

Cada clase puede arrancar con una pregunta para decidir antes de leer. Quien estudia elige una respuesta con lo que sabe hoy, sin buscar y sin nota. Después lee, y la misma pregunta vuelve en el chequeo del bloque: ahí ve la respuesta y el chequeo le recuerda qué había elegido. Es la idea de la práctica de recuperación y del efecto del pretest: intentar responder antes, aunque se falle, ayuda a fijarse en lo que importa al leer y a recordarlo después (Nicky Case lo cuenta en [How To Remember Anything Forever-ish](https://ncase.me/remember/)).

**La pregunta nunca la inventa el sitio.** Sale de la clase: es una pregunta de opción que la clase ya trae en un chequeo (un paso `autoevaluacion`). Si la clase no tiene ninguna que sirva, arranca normal, sin decisión.

## Cuál pregunta se usa

1. Si `clase.json` trae `"decision": { "paso": "<id de un paso>", "pregunta": "<id de una pregunta>" }`, es esa pregunta de ese chequeo.
2. Si trae `"decision": false`, la clase arranca sin decisión.
3. Si no trae el campo, es la **primera pregunta de opción del primer chequeo que viene después de una lectura**. Un chequeo que va antes de toda lectura no cuenta: la pregunta tiene que volver después de leer.
4. Si no hay ninguna así, no hay decisión.

La regla está en `tools/decision.mjs`; la usan el validador y el sitio (`site/src/lib/decision.ts`). Las pruebas, en `tools/decision.test.mjs` y en `tools/probar-navegador.mjs`.

## Cómo la usa un repo de carrera

No hace falta hacer nada: si la clase tiene un chequeo de opción después de su primera lectura, ya tiene decisión. El campo sirve para dos casos:

- **Elegir otra pregunta**, porque la primera no plantea un problema (por ejemplo, es de vocabulario) y otra sí. Conviene una pregunta que se pueda pensar sin haber leído, con opciones que sean errores razonables y no trampas:

  ```json
  {
    "titulo": "Qué se protege",
    "decision": { "paso": "chequeo-1", "pregunta": "caso-taller" },
    "pasos": [ ... ]
  }
  ```

- **Sacarla**, porque ninguna pregunta de la clase sirve para decidir antes de leer: `"decision": false`.

El campo va en `clase.json`, no en la traducción (`clase.en.json`): la pregunta es la misma en todos los idiomas y el sitio muestra la del chequeo traducido, o el original con su aviso si no está traducido.

El validador (`npm run validar`) falla si `decision` apunta a un paso que no existe o que no es un chequeo, a una pregunta que no está en su archivo, a una pregunta abierta, a un chequeo que no viene después de ninguna lectura, o a una pregunta con un id de más de 58 caracteres (la elección se guarda como `antes-<id>` y la API acepta ids de hasta 64). El esquema está en `schemas/clase.schema.json`.

## Qué muestra el sitio

- **En la clase**, arriba de los pasos, una tarjeta amarilla con la pregunta, sus opciones y en qué paso vuelve. No muestra cuál es la correcta. Se puede cambiar la elección hasta responder la pregunta en su chequeo; desde ahí queda cerrada y la tarjeta lleva a ese paso. En el chequeo, junto a la devolución, una línea dice qué se había elegido antes de leer y si coincide con lo que respondió después.
- **En la página de la materia**, cada clase aparece como un caso para resolver con su pregunta, si tiene.
- **En Mi avance**, «Decisiones para revisar» junta las elecciones hechas antes de leer cuya pregunta todavía no se respondió en su chequeo, para volver a la clase y comparar.

## Dónde se guarda

Como una respuesta más de la clase, con lo que ya existe: en el navegador (`gufa:<carrera o base>:<clase>`, dentro de `autoev`) y, con sesión, en la API (`POST /api/autoevaluaciones`) con `pregunta: "antes-<id>"` y `correcta: null`, porque no es nota. No hizo falta una migración ni una tabla nueva. Al entrar con el mail, lo elegido sin sesión se suma a la cuenta como cualquier otra respuesta.
