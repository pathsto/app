# La decisión antes de leer

Una clase puede pedir, antes de la primera lectura, que quien estudia elija la respuesta de una pregunta con lo que sabe hoy, sin buscar y sin nota. Después lee, y la misma pregunta vuelve en un chequeo: ahí ve si había elegido bien y la devolución le recuerda qué había elegido.

Es opcional. **La pregunta la elige quien escribe la clase, nunca el sitio**: si `clase.json` no la declara, la clase no tiene decisión. Antes había una regla automática (la primera pregunta de opción del primer chequeo después de una lectura), pero en 5 de 14 clases elegía preguntas que no se entienden sin haber leído, así que se sacó.

## Qué dice la evidencia

Intentar responder una pregunta antes de estudiar el tema mejora lo que después se recuerda de ese tema, aun cuando el primer intento falla, siempre que después llegue la respuesta correcta (la lectura y el chequeo). Es el efecto del pretest o de las preguntas previas.

- Richland, Kornell y Kao (2009), «The pretesting effect: Do unsuccessful retrieval attempts enhance learning?», *Journal of Experimental Psychology: Applied*, 15(3), 243–257. Quienes intentaron responder antes de leer un texto, y en su mayoría fallaron, recordaron mejor ese contenido en la prueba final que quienes usaron ese tiempo en estudiarlo.
- Pan y Carpenter (2023), «Prequestioning and pretesting effects: A review of empirical research, theory, and recommendations», *Educational Psychology Review*, 35, artículo 97. Revisan décadas de estudios: el beneficio es firme para la información por la que se preguntó, y más chico o variable para el resto del material. Por eso importa qué pregunta se elige.

De ahí salen dos reglas del sitio: la pregunta vuelve después de leer, con su respuesta (si no, el intento no se corrige), y tiene que tocar la idea central de la clase (si toca un detalle, se recuerda mejor solo el detalle).

## Cómo elegir la pregunta

Una pregunta de opción de un chequeo de la clase (un paso `autoevaluacion` que viene después de una lectura) que:

1. **Se pueda pensar sin haber leído.** Un caso o una situación que se entiende con lo que trae cualquiera, no una pregunta de vocabulario o de un término que todavía no se presentó.
2. **Toque la idea central de la clase**, la del primer objetivo, y no un detalle.
3. **Tenga distractores razonables**: errores que una persona comete de verdad, no trampas ni opciones absurdas.
4. **No cite la lectura** («según el texto», «como vimos», «en el ejemplo de arriba»): antes de leer no hay texto.

Si ninguna pregunta de la clase cumple las cuatro, la clase va sin decisión; `"decision": false` deja dicho que se pensó y no hubo una que sirviera.

**La Prueba de la materia no puede reutilizar la pregunta de una decisión.** La prueba mide lo aprendido; si trae la misma pregunta, mide si la persona se acuerda de esa respuesta. El validador da error si una afirmación del verdadero o falso de la materia tiene el mismo id que la pregunta de una decisión, el mismo texto o un texto que contiene al otro (sin contar mayúsculas, signos, Markdown ni el rótulo «Caso ficticio.»).

## Cómo se declara

En `clase.json`, con el id del paso y el de la pregunta:

```json
{
  "titulo": "Qué se protege",
  "decision": { "paso": "chequeo-1", "pregunta": "c1-2" },
  "pasos": [ ... ]
}
```

- Sin el campo: la clase no tiene decisión.
- `"decision": false`: tampoco tiene, y queda dicho que se consideró.

El campo va en `clase.json`, no en la traducción (`clase.en.json`): la pregunta es la misma en todos los idiomas y el sitio muestra la del chequeo traducido, o el original con su aviso si no está traducido.

El validador (`npm run validar`) falla si `decision` apunta a un paso que no existe o que no es un chequeo, a una pregunta que no está en su archivo, a una pregunta abierta, a un chequeo que no viene después de ninguna lectura, a una pregunta con un id de más de 58 caracteres (la elección se guarda como `antes-<id>` y la API acepta ids de hasta 64), o si la Prueba de la materia la repite. El esquema está en `schemas/clase.schema.json`; la regla, en `tools/decision.mjs`, que usan el validador y el sitio (`site/src/lib/decision.ts`). Las pruebas, en `tools/decision.test.mjs` y en `tools/probar-navegador.mjs`.

## Qué muestra el sitio

- **En la clase**, una pantalla propia después de la pregunta previa y del repaso, y antes de la apertura o de la primera lectura (`#decision`): la tarjeta amarilla con la pregunta, sus opciones y en qué paso vuelve. Se abre cuando la previa y el repaso están hechos: antes, ni Seguir ni su dirección ni el índice llevan ahí (en «Ver todo junto» se ve cerrada, con «Se abre al terminar el anterior»). Así Seguir nunca lleva a una pantalla de la que solo se puede volver atrás. Como en cualquier paso con algo para contestar, Seguir aparece recién al elegir; antes, abajo dice que falta elegir. Después dice adónde avanza: «Seguir: <título del paso siguiente>». Además de las opciones de la pregunta, la tarjeta ofrece «Todavía no sé»: cuenta como elección, se guarda así (`nose`, sin nota) y en el chequeo, al comparar, se lee «no sabías» (lo mismo en Mi avance). Pero lo que ayuda es arriesgar (Kornell, Hays y Bjork, 2009, «Unsuccessful retrieval attempts enhance subsequent learning», *Journal of Experimental Psychology: Learning, Memory, and Cognition*, 35(4), 989–998: equivocarse antes de estudiar no perjudica y mejora lo que se recuerda después). Por eso, mientras no se eligió, el aviso pide elegir la más probable y deja «Todavía no sé» para cuando de verdad no hay idea, y al elegirla la devolución invita a arriesgar ahora: si alguna parece más probable, elegirla. En «Ver todo junto», si la decisión está cerrada porque falta el repaso, el aviso de lo que viene después dice el tipo del paso que falta («Falta: Repaso», no su título) y enlaza a ese paso. No muestra cuál es la correcta. Se puede cambiar la elección hasta responder la pregunta en su chequeo; desde ahí queda cerrada y la tarjeta lleva a ese paso. En el chequeo, junto a la devolución, una línea dice qué se había elegido antes de leer y si era la correcta.
- **En la portada y en la materia**, solo las decisiones declaradas, como casos: el titular es el título de la clase y la pregunta va debajo, sin el rótulo «Caso ficticio.» del principio. La pregunta nunca va sola como titular.
- **En Mi avance**, «Decisiones para revisar» junta las elecciones hechas antes de leer: primero las que todavía no se compararon con su chequeo, para volver a la clase. Las comparadas dicen si la respuesta de antes era la correcta y si la de después lo fue.

## Dónde se guarda

Como una respuesta más de la clase, con lo que ya existe: en el navegador (`gufa:<carrera o base>:<clase>`, dentro de `autoev`) y, con sesión, en la API (`POST /api/autoevaluaciones`) con `pregunta: "antes-<id>"` y `correcta: null`, porque no es nota. No hizo falta una migración ni una tabla nueva. Al entrar con el mail, lo elegido sin sesión se suma a la cuenta como cualquier otra respuesta.
