# Evaluarte: verdadero o falso, casos, lista, examinador y pruebas de los desafíos

En el sitio, el verdadero o falso se llama **«Prueba del tramo»** (en inglés, «Stage quiz»), y donde hace falta se aclara en chico que son «afirmaciones para marcar como verdaderas o falsas». En el código y en `tramo.json` sigue siendo `verdadero_falso`, y su página sigue en `…/evaluacion/`.

Un tramo puede traer piezas para que quien estudia compruebe lo que aprendió y se valide sin profesor. Siguen el kit de validación del autoestudio de la guía (DESAFIOS.md del camino, sección 10). El sitio no usa IA ni pide nada a servicios externos.

Con verdadero o falso o casos, Mi avance da el tramo por **aprobado para vos** cuando se cumple la regla de más abajo. Es para uno mismo, sin supervisión: dice si estás listo para seguir. No es un título ni un certificado.

## Cómo la declara el tramo

En `tramo.json`, el campo opcional `evaluacion` dice en qué carpeta del tramo están las piezas. Tiene que haber al menos una:

```json
"evaluacion": {
  "carpeta": "evaluacion",
  "examinador": "examinador.md",
  "casos": { "archivo": "casos.md", "pares": [{ "caso": "A", "variante": "A2" }, { "caso": "B", "variante": "B2" }] },
  "lista": "lista.md",
  "esenciales": [1, 2, 3, 4, 5],
  "verdadero_falso": {
    "archivo": "verdadero-falso.json",
    "por_criterio": 4,
    "aprueba": 16,
    "minimo_por_criterio": 1,
    "criterios": [{ "prefijo": "vf-rec", "nombre": "Reconstruir un argumento", "clases": [1, 2] }]
  }
}
```

| Pieza | Qué es | Cómo la muestra el sitio |
|---|---|---|
| `verdadero_falso` | Un banco de afirmaciones con el formato de autoevaluación (`autoevaluacion.schema.json`). | Un link a su página, `/<camino>/tramos/<tramo>/evaluacion/`. |
| `casos` | Casos nuevos para resolver sin apuntes, cada uno con su variante para otro día. | En la página de la evaluación, cada caso con sus preguntas y la confianza de 1 a 5 por pregunta. «Para comparar» queda oculto hasta que quien estudia anota la confianza y dice que respondió. |
| `lista` | La rúbrica como casillas (`- [ ] …`), para cotejar uno mismo o con otra persona. | Cada casilla con un campo para la frase propia que la prueba. Se guarda por intento (ver abajo). Los criterios esenciales llevan su marca. |
| `esenciales` | Qué criterios de la lista son esenciales, por su número (desde 1). Si falta, todos. | La marca «esencial» en el título del criterio. Si el título ya dice « · esencial» (o « · essential»), no se repite. |
| `clases` | **Opcional.** El tramo: los números de las clases del plan que cubre la evaluación, cuando el kit no cubre el tramo entero. Si falta, la cubre entera. | La regla dice «Qué tenés que hacer para aprobar las clases 1 a 7» y, cumplida, «Clases 1 a 7: aprobadas para vos» (ver «Un tramo de clases»). |
| `lista_revisiones` y `verdadero_falso.criterios[].revision` | **Opcionales.** La revisión de un criterio que cambió de significado (ver [Qué midió cada intento](#qué-midió-cada-intento)). Si falta, es la 1. | No se muestra. |
| `examinador` | **Opcional.** Un Markdown para pegar como primer mensaje en el chat del asistente propio (sirve cualquiera, también uno gratis). | Al final de la página de la evaluación, como «Un oral de práctica (opcional)», presentado en una línea («Un texto para pegar en tu propio asistente si querés que te tome un oral de práctica. Es opcional y no decide si aprobaste.») y, cerrado debajo, el cuadro de solo lectura con un botón Copiar, sin el frontmatter. No cuenta para aprobar. |

Los links relativos de la lista y de los casos entre sí y al examinador llevan a su sección en la misma página; uno al `README.md` de la carpeta de la evaluación, a la regla de la página (`#regla`), que ya la dice; los demás, al archivo en el repo.

## Validar el proyecto

Si en la carpeta de la evaluación está `validar-proyecto.md`, el proyecto del tramo muestra dos cosas de ese archivo. Es opcional, no se declara en `tramo.json` y no cuenta para aprobar.

- **La sección que tiene las casillas** (`- [ ] …`), sin las citas (`> …`). Las marcas no se guardan. Si después de la última casilla no hay nada escrito, la página agrega qué hacer con lo que quedó sin marcar.
- **El primer recuadro de código**, para copiarlo y pegarlo en el asistente propio. El sitio solo lo copia: no envía nada.

En otro idioma sale de su traducción (`validar-proyecto.en.md`). Si no está traducido, no se muestra nada.

## Dónde se ve

- La evaluación tiene su página: `/<camino>/tramos/<tramo>/evaluarte/`. Arriba, la regla (una sola vez) y, debajo, qué falta para cumplirla, como lista con un enlace a cada cosa. Después la prueba del tramo (un link a su página), los casos, la lista y el examinador. La barra lateral la nombra «Evaluación», después de las clases y los desafíos.
- La página del tramo muestra primero el programa y, después, «Cómo se aprueba»: una lista corta de lo que pide y el link a la evaluación. Después va el proyecto y la evaluación final de `tramo.json`: con evaluación, como algo que se hace por cuenta propia; sin evaluación, como lo que todavía no se puede hacer en el sitio.
- Los enlaces viejos a la evaluación dentro de la página del tramo (`#evaluarte`, `#casos`, `#caso-A2`, `#lista-cotejo`, `#examinador`) llevan a la página de la evaluación, con el caso abierto.
- Un tramo sin clases publicadas no muestra la evaluación como un paso ni en la barra lateral: al final de su página, cerrado, queda «¿Ya sabés de este tema? Podés probarte igual», con el link. Ahí la prueba es la completa y, si se aprueba todo, cuenta.

## Lo que todavía no se enseñó

No se evalúa lo que ninguna clase publicada enseña todavía (`site/src/lib/cobertura.ts`). Las clases que cubre la evaluación son las de `clases` (el tramo) o, si no está, todas las del plan:

- **Todas publicadas**: como siempre.
- **Ninguna publicada**: la evaluación queda cerrada al final de la página del tramo (ver arriba), y la prueba es la completa.
- **Algunas publicadas**: la página de la evaluación dice qué clases cubre, cuáles ya están escritas y qué criterios quedan afuera. Un criterio de la prueba está enseñado si `criterios[].clases` dice sus clases y todas están publicadas; sin `clases`, queda afuera hasta que estén todas. Un criterio de la lista está enseñado si tiene el mismo nombre que uno de la prueba enseñado (sin el número ni la marca « · esencial»).
  - La prueba del tramo sortea solo de los criterios enseñados: 8 afirmaciones de cada uno (`POR_CRITERIO_PARCIAL`), o todas si tiene menos. Para que alcance pide la misma proporción del total que la completa, sin redondear (con 16 de 20 en la completa y 13 afirmaciones, 10,4), y el mismo mínimo por criterio. Es práctica: un intento así se guarda con `parcial: true` y `aprobado: false`, y no aprueba. La prueba completa (`…/evaluacion/?completa`) sigue a mano para quien ya sabe todo, y esa sí aprueba. Si todos los criterios de la prueba ya están enseñados, aunque falten publicar otras clases, o si todavía no lo está ninguno, no hay práctica aparte: la prueba es la completa, y el aviso de arriba dice solo qué clases cubre la evaluación y cuáles están escritas.
  - En la lista, los criterios afuera llevan la marca «todavía sin clases», la devolución de un intento no los cuenta y el repaso no los trae. Los casos avisan qué preguntas todavía no cuentan.
  - Aprobar el tramo sigue pidiendo todo: la prueba completa aprobada y los casos con todos los criterios esenciales. Practicar lo dado no aprueba lo que todavía no se dio.

## Cuándo cuenta como aprobado para vos

Las dos cosas a la vez, sin promediar (`site/src/lib/aprobacion.ts`):

1. **El verdadero o falso aprobado**, si el tramo tiene: un intento con el total y el mínimo en cada criterio (ver abajo). Alcanza con haberlo aprobado una vez.
2. **Un caso y su variante, en días distintos**, si el tramo tiene casos. Cada uno, un intento de la lista con todos los criterios esenciales en «logrado» o «destacado». Una casilla cuenta solo con su frase. Los días se comparan en la zona horaria del navegador.

Los desafíos, publicados o en borrador, son para practicar: no cuentan para aprobar, ni a favor ni en contra. No hace falta otra persona para nada.

Un criterio en «todavía no» no se compensa con otro en «destacado» ni con el puntaje del verdadero o falso. El examinador no cuenta.

Un tramo sin verdadero o falso ni casos sigue con la regla de siempre: aprobada cuando terminó todas las clases de su programa, sin contar las de profundizar ([formato.md](formato.md#clases-esenciales-y-para-profundizar)). Eso [también queda guardado](formato.md#prender-los-niveles-de-un-camino). En una con evaluación, terminar las clases no alcanza ni hace falta. La excepción es quien la había aprobado por sus clases antes de que tuviera evaluación: sigue aprobada en ese camino, y la evaluación es opcional. Hacer algo de la evaluación la pone «en curso». El cuadrado de Mi avance mide lo recorrido (los pasos de las clases publicadas) y se pinta completo solo si está aprobada; lo demostrado se ve aparte, por criterio (ver «Repaso y lo demostrado en Mi avance»). Las correlativas se desbloquean con esta aprobación. Mi avance muestra solo esta aprobación y la explica en una línea.

**Una vez aprobado, queda.** La primera vez que los intentos cumplen la regla, el navegador guarda cuándo en `gufa:<ámbito>:<tramo>/evaluacion:aprobada`: `{ marcas: [{ fecha, clases?, prueba?, sinCubre? }] }`, con las `clases` de la evaluación si no cubre el tramo entero.

- La fecha sale de los intentos: el día en que se completó lo que faltaba. Si no se puede leer, no se guarda ninguna marca, y cuentan los intentos como siempre.
- `prueba` es lo que dice el intento aprobado del verdadero o falso: `{ fecha, puntaje, total, aprueba, criterios?, minimo?, cubre?, version?, midio? }`. Sirve para saber con qué prueba se aprobó aunque se recorten los intentos. Los intentos de antes no guardaban `criterios` ni `minimo`: los criterios se cuentan de sus respuestas, si siguen guardadas; el mínimo falta. Lo que falta no se supone.
- Si un intento aprobó, lo dice el intento (`aprobado`). No se vuelve a calcular, aunque la prueba ahora pida otro total u otro mínimo por criterio.
- Una vez guardada, su fecha no cambia, salvo al juntar dos dispositivos: queda la más vieja.
- Vale para lo mismo que cubría o menos. Si la evaluación pasa a cubrir más clases, la marca no las da por aprobadas.
- Cada intento nuevo guarda qué cubría la evaluación (`cubre`: los números de sus clases, o `"todo"`). Una marca sale solo de intentos que cuentan para lo que cubre (ver [Qué cuenta si la evaluación cambió](#qué-cuenta-si-la-evaluación-cambió)). Si ninguno contradice que cubrían lo de hoy, pero alguno no lo dice, y todavía no hay ninguna marca, se guarda con `sinCubre: true`: el tramo está aprobado, y las páginas dicen que no quedó registrado qué clases cubría la evaluación. Si las versiones dicen qué clases medía su prueba, dicen esas. Al cumplir la regla con intentos que tienen `cubre`, se guarda otra marca, sin `sinCubre`, y el aviso deja de verse.
- Si la evaluación cubría el tramo entero y pasa a cubrir solo algunas clases, el tramo sigue aprobado, también con una marca `sinCubre`.
- Límites: con una evaluación de algunas clases, el resto del tramo se aprueba terminándolo. Si se suma una clase al programa, vuelve a faltar. Si se amplía la evaluación, ver [El aprobado combinado](#el-aprobado-combinado). Si al tramo se le saca la evaluación, rige la regla de terminar las clases.
- Si después cambia lo que pide la evaluación y cubre lo mismo o menos, el tramo sigue aprobado, y Evaluarte y Mi avance dicen cuándo se aprobó y que lo que se haya sumado no está evaluado.
- La escriben Mi avance y las dos páginas de la evaluación, con la misma función (`evaluacionLocal` en `site/src/lib/evaluarte-cliente.ts`). Lo aprobado antes de que existiera la marca se guarda la primera vez que se abre una de esas páginas.
- Es parte del avance: viaja con la llave y en el archivo de respaldo, y se borra con lo demás.

## Un tramo de clases

Un tramo puede tener un kit que cubre solo algunas clases, por ejemplo las de la primera mitad. Entonces `evaluacion.clases` dice cuáles (`"clases": [1, 2, 3, 4, 5, 6, 7]`), y la regla de arriba aprueba esas clases, no el tramo entero:

- En la página de la evaluación, la regla se titula «Qué tenés que hacer para aprobar las clases 1 a 7», con una nota que dice que aprobarlas no aprueba el tramo (salvo que afuera queden solo clases para profundizar, que no cuentan). Cumplida, dice «Clases 1 a 7: aprobadas para vos».
- En Mi avance, mientras falta algo de la evaluación, el detalle del tramo dice qué, como lista. Con la evaluación aprobada, dice por separado el estado del tramo, la evaluación y las clases terminadas:
  - Con el tramo aprobado: «Aprobado para vos · Aprobaste la evaluación de las clases 1 a 8.» Si además hubo que terminar otras clases, sigue «Terminaste las demás clases que pide el tramo.»
  - Con el tramo en curso, primero lo que logró, después lo que falta y al final la cuenta: «En curso · Aprobaste la evaluación de las clases 1 a 8. Para aprobar el tramo entero te falta terminar 5 clases más, que todavía no se publicaron. Por ahora no tenés nada pendiente en este tramo. Terminaste 0 de 8 clases (0 de 96 pasos): no hace falta terminarlas para aprobar el tramo.»
  - Si no aprobó alguna correlativa, sigue después de la cuenta: «Este tramo se apoya en otro que todavía no aprobaste: Redes de datos. No hace falta para aprobar este, pero te conviene hacerlo.» Con más de cuatro, dice solo cuántas son. Un tramo bloqueado sigue diciendo «te falta aprobar…».
  - Las que faltan son las que quedan fuera de la evaluación, sin las de profundizar ni las que ya terminó. Si algunas ya se publicaron, dice cuántas («Ya se publicaron 2.»); si están todas publicadas, solo cuántas faltan. Que no hace falta terminar las de la cuenta va solo si todas entran en la evaluación y le queda alguna sin terminar.
  - Los textos los arma `site/src/lib/estado-tramo.ts`, con lo que cuenta `avanceDeCarrera`, y los prueba `tools/estado-tramo.test.mjs`.
- El tramo entero cuenta como aprobado para vos (con el tilde, y desbloquea sus correlativas) cuando además terminó las demás clases del programa que no son para profundizar, todas publicadas y con todos sus pasos, como en un tramo sin evaluación. Las clases del tramo no hace falta terminarlas.
- Las clases se nombran en rangos: «Clases 1 a 7», «Clase 4», «Clases 1 a 3 y 5». Lo arma `textoTramo` de `site/src/lib/aprobacion.ts`; el cálculo está en `avanceDeCarrera` de `site/src/lib/avance.ts`.
- Si `clases` nombra todas las del plan, el sitio hace lo mismo que sin `clases`. Con todo publicado, sobra y el validador lo avisa.

Sin `clases`, la evaluación cubre el tramo entero. El validador da error si no están y todo hace pensar que faltan: todos los criterios dicen sus clases, todas esas están publicadas y al plan le quedan clases sin publicar, que no son para profundizar y que ningún criterio nombra. Se arregla con las clases que cubre. Si de verdad es para el tramo entero, por ejemplo porque solo falta publicar un repaso, van todas las del plan.

### Una evaluación que decía cubrir de más

Seguridad de agentes se publicó el 26 de diciembre de 2026 sin `clases`: la app tomó que cubría las 15 y cubría las clases 1 a 7. Los intentos quedaron con `cubre: "todo"`, y las aprobaciones, sin `clases`. Lo guardado no se corrige: se lee con lo que cubría de verdad (`evaluaciones-historicas.json` y `conAlcance` en `site/src/lib/aprobacion.ts`). Vale solo para ese tramo:

- Un intento de la prueba o de un caso que dice `"todo"`, o que no dice qué cubría, cuenta para las clases 1 a 7. No importa cuándo llegue ni qué cubra hoy la evaluación.
- Una aprobación sin `clases` conserva el tramo aprobado y lo que habilita. Si trae la prueba de entonces (28 afirmaciones, 7 criterios, 23 para aprobar), las páginas dicen que se evaluaron las clases 1 a 7, y Mi avance explica la corrección. La evaluación no les muestra la nota de que aprobar esas clases no aprueba el tramo. Si no la trae, o si salió de intentos que no cubrían lo mismo (`sinCubre`), las páginas dicen que no quedó registrado. En ningún caso aprueba una evaluación que cubra más.
- Los intentos sin esa aprobación aprueban las clases 1 a 7, y el tramo sigue en curso. La aprobación que se guarda es la de esas clases.
- Si después aprueba una evaluación que cubre más, se guarda otra aprobación, al lado de la anterior, y las páginas muestran esa. Si cubre más pero no todas (por ejemplo, 1 a 10), dicen esas clases, también después de ampliar la evaluación.
- Límite: una pestaña de aquella versión que quede abierta y termine todo después guarda la misma aprobación, y se lee igual.

En ese tramo la evaluación tiene que decir siempre `clases`, también cuando sean las 15: si falta, el validador da error. Es lo que distingue a la evaluación ampliada, porque los intentos y las aprobaciones guardan esos números. En los demás tramos, nombrarlas todas es lo mismo que no ponerlas. En este cuentan solo los intentos que cubren todo lo que pide la evaluación de hoy.

### El aprobado combinado

Quien aprueba una evaluación que cubre solo algunas clases y termina las demás que pide el tramo lo tiene aprobado. Si después esa evaluación se amplía, conserva el tramo y lo que habilita. No se da por aprobada la evaluación nueva: las páginas dicen qué se evaluó, qué se terminó y que hacer la nueva es opcional (`site/src/lib/combinada.ts`).

- **La marca.** Apenas cumple las dos cosas, el navegador guarda en `gufa:<camino>:<tramo>/combinada` la fecha de lo último que hizo, las clases que cubría la evaluación y las demás que terminó. La escriben la página de la clase, las dos de la evaluación, la del camino y Mi avance. No se escribe si falta terminar una clase, o si una que se pide no está publicada. Las de profundizar no se piden ni se nombran cuando el camino tiene los niveles prendidos: si afuera de la evaluación quedaban solo esas, alcanza con aprobarla. Si no está comprobado qué clases se evaluaron (`sinCubre`), la marca lo dice, y las páginas muestran el tramo aprobado sin nombrarlas.
- **Si se apagan los niveles.** Quien aprobó el tramo con los niveles prendidos no hizo las clases para profundizar que la evaluación no cubría, y sin niveles se vuelven a pedir. Por eso, además de esa marca, se guarda otra en `gufa:<camino>:<tramo>/esencial`, con lo mismo y con esas clases en `optativas`. Vale si hoy se pide alguna de ellas: el tramo sigue aprobado en ese camino, con lo que habilita, y las páginas nombran solo las clases que se evaluaron. No importa si esas clases están publicadas. Si alguna de las que cubre la evaluación es para profundizar, no se preguntó por ella: va en `optativas` y no en `evaluadas`, y `cubria` dice todas las que cubría. En ese caso se guarda solo esta marca. Eso lo dice la prueba que aprobó (`midio`), aunque después la clase haya cambiado de nivel; si la prueba no lo dice, cuentan los niveles de hoy. Si todas las clases del tramo son para profundizar, la evaluación pregunta por todas y todas las que cubre van en `evaluadas`. Si lo son solo todas las que cubre, `evaluadas` queda vacío: al ampliar la evaluación, las páginas dicen sobre qué clases era y que no cuentan como evaluadas. Si después se amplía la evaluación, vale con la misma condición que la otra: solo si es de antes del cambio. Si se suma al programa una clase que no estaba y que la evaluación no cubre, esa falta, como siempre. Con los niveles apagados se escribe solo si la prueba que aprobó dice que no preguntó por alguna. Esa va sin `optativas`, porque el tramo la pedía: dice qué se evaluó, y vale solo si después se amplía la evaluación. Un paso o una clase que se sume falta, como a cualquiera. Va en otra clave porque una versión vieja del sitio borra los campos que no conoce. La escribe una página con los niveles prendidos. Quien junta lo de dos dispositivos después de que se apagaron, y no la tenía en ninguno, la recupera si [el apagado está registrado](formato.md#apagar-los-niveles-de-un-camino) y todo es de antes.
- **Cuándo vale la marca combinada.** Solo si la evaluación de hoy cubre alguna clase que la anterior no cubría. Si la evaluación es la misma y se suma una clase al programa, esa clase falta, como siempre. Y si se amplía después, la marca vale solo si tiene todas las clases que se pedían en ese momento. Aprobar la evaluación nueva cambia lo que se muestra y no quita el tramo, aunque hoy falte otra clase; desaprobarla no cambia nada.
- **Sin la marca.** Si la primera visita es después del cambio, se recupera con lo guardado. Hace falta saber qué se pedía antes (`programas-historicos.json`) y que todo tenga fecha anterior al cambio: la aprobación de esa evaluación y cada paso de cada clase. Un paso sin fecha, o una aprobación que no dice qué cubría, no alcanza.
- **Una pestaña vieja** que quedó abierta y termina después del cambio guarda la marca con esa fecha, y la marca no vale.
- Es parte del avance: viaja con la llave y con el respaldo, y de dos iguales queda la más vieja, también si la evidencia de que se cumplió antes llega después.

Para ampliar una evaluación hay que registrar antes qué se pedía: ver [Ampliar una evaluación](#ampliar-una-evaluación).

**Límites.** La marca dice clases y no pasos: si una clase ganó un paso antes de ampliar la evaluación, la marca de antes vale igual.

Lo prueban `tools/combinada.test.mjs` y, en el navegador, `tools/probar-combinada.mjs` y, al apagar los niveles, `tools/probar-activacion.mjs`.

### Ampliar una evaluación

Va en tres pasos. El primero y el último son cambios de la app; el del medio, del contenido. El tramo tiene que tener ya su [mapa de versiones](#versiones).

1. **Antes de ampliar: qué se pide hoy, con una fecha provisoria.** Va una vez por cada camino que pide el tramo, con `--con-niveles` si ese camino los tiene prendidos:

   ```bash
   # La carpeta es la del tramo como está publicada. La fecha es la de ahora.
   node tools/programa-historico.mjs <carpeta del tramo> --camino ciberseguridad --provisoria "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
   ```

   No cambia nada para nadie: la evaluación sigue siendo la misma. La entrada vale para la versión que sigue y para lo que el tramo pide en ese momento. Si antes de ampliar sale otra versión de la evaluación, o cambian las clases, sus pasos o los niveles, se borra y se hace otra. El validador da error mientras la entrada no coincida; si la diferencia son solo los niveles, avisa. Conviene registrar y ampliar seguido. Para que el contenido no quede trabado, primero se borra la entrada en la app. Una clase sin publicar queda con la lista vacía: mientras falte, nadie puede tener aprobado el tramo, y con esa entrada no se le da por aprobado a nadie. Para publicar clases y ampliar a la vez no hace falta nada más; si se publican antes, la entrada se hace de nuevo.
2. **La ampliación**, con su versión nueva en el mapa. El validador no la deja pasar sin la entrada de cada camino.
3. **Cuando ya se ve publicada: la fecha efectiva.** Una vez por camino:

   ```bash
   curl -s https://pathsto.org/version.json -o version.json; date -u +%Y-%m-%dT%H:%M:%SZ
   # La carpeta es la del tramo ampliado, en el commit de su repo que dice version.json.
   node tools/programa-historico.mjs <carpeta del tramo> --camino ciberseguridad --efectiva <esa fecha> --publicado version.json
   ```

   Si mientras tanto ya salió otra versión, incluso volver atrás, el comando es el mismo, con la carpeta de lo que está publicado. Si hay dos ampliaciones con la fecha provisoria, `--a <versión>` dice cuál.

   La hora del merge no sirve, porque el sitio tarda en armarse y el armado puede fallar. El comando comprueba que el sitio haya salido con ese commit, que ese commit tenga la versión ampliada, y que la fecha no sea anterior al armado ni a la provisoria. Si se consulta más tarde, quien terminó en ese rato conserva el tramo: es para el lado de quien estudia.

**Entre la fecha provisoria y la efectiva** no se sabe si lo que alguien terminó fue antes o después del cambio.

| Cumplió lo que se pedía… | Con la provisoria | Con la efectiva |
|---|---|---|
| antes de la provisoria | aprobado | aprobado |
| después de la provisoria y antes de la efectiva | en suspenso | aprobado |
| en la efectiva o después | en suspenso | le falta lo que se sumó |

En suspenso, el tramo sigue en curso y no habilita otros. Evaluarte y Mi avance dicen que falta confirmar la fecha y que no hay que hacer nada, y la página del camino no dice que falta la evaluación (`enSuspenso` en `site/src/lib/combinada.ts`). No se borra ni se cambia nada de lo guardado. Con la fecha efectiva, el texto desaparece la próxima vez que se abre una página, para un lado o para el otro. Quien tiene el tramo aprobado de otra forma no lo ve.

**Una provisoria pendiente.** El validador avisa en cada corrida, también al armar el sitio, si la ampliación ya está en el mapa: «tiene una fecha provisoria». Todas, también las que esperan a la próxima versión, se encuentran con `grep -n provisoria programas-historicos.json`. Se cierra con el paso 3. Si al final no se amplió, se borra la entrada.

**Lo que controla el validador** (`tools/ampliaciones.mjs`), con error:

- **Una ampliación sin su entrada** en algún camino. Cada una se identifica por el camino, el tramo, la versión de origen y la de destino. Al validar una base sola no se sabe quién pide el tramo: ahí alcanza con que algún camino la tenga, y el armado del sitio mira todos.
- **Una ampliación registrada que ya no dice lo que pide hoy el tramo**, porque alguna clase cambió sus pasos, se publicó o se despublicó. Hay que borrar la entrada y registrarla de nuevo en la app, antes de publicar ese cambio. Lo ven el camino que tiene el tramo y también la base sola: cada entrada lleva en `ambito` el camino o la base donde está escrito el tramo, y la base mira las suyas. La base no sabe si un camino tiene los niveles prendidos: le vale la entrada con o sin ellos, y el armado del sitio mira cuál corresponde.
- **Un tramo ya ampliado que se muda, por ejemplo a la base.** Su entrada queda como está: solo cambia `ambito`, que pasa a decir dónde quedó, y no se toca la fecha. Registrarla de nuevo le daría la fecha de hoy, y quedaría aprobado quien terminó tarde. Mientras una parte está cambiada y otra no, es un aviso. La base va antes que el camino, como en cualquier mudanza, y la app, en cualquier momento. Si la ampliación registrada todavía no salió, la entrada se borra y se registra de nuevo con la carpeta nueva.
- **Una entrada que no es de ninguna ampliación del mapa ni de la que sigue.** Nadie le pondría la fecha efectiva, o tendría otra, y habría gente en suspenso para siempre. Se borra. Así, toda provisoria que queda es de una ampliación que ya está en el mapa, y esa se avisa, o de la próxima.
- **Una evaluación que cubre algunas clases y no tiene mapa ni está en `publicadas`** de `programas-historicos.json`. Si después se amplía, no quedaría rastro. Mientras se escribe, `npm run validar -- --borrador <carpeta>` la deja en un aviso. El armado del sitio y el control del repo de contenido corren sin esa opción.
- **Un primer mapa que contradice lo publicado.** `publicadas` dice qué clases cubre una evaluación que se publicó sin mapa. Su mapa tiene que empezar por esas, y lo que venga después es una ampliación nueva, diga lo que diga `sin_version`. Se saca de `publicadas` cuando el mapa ya está publicado. Si el tramo se muda, por ejemplo a la base, su registro va con la clave nueva: con la vieja da error. El mapa se copia como está, sin tocar `sin_version`: en otro repo no hay con qué compararlo.
- **Ampliar otra vez las mismas clases después de volver atrás.** Volver a la evaluación anterior se puede. Ampliarla de nuevo le daría otra fecha a lo mismo, y con esa valdría una aprobación que llegó tarde a la primera ampliación. Queda bloqueado hasta resolver ese caso.

No es una ampliación sumar el mapa, ni una versión con las mismas clases o con menos. Si una versión es la de `sin_version` o una anterior, su ampliación es historial, de antes de que el tramo tuviera mapa: pasa con un aviso, sin inventarle una fecha. Es el caso de Introducción a la seguridad.

**Un camino nuevo que suma un tramo ya ampliado** también necesita su entrada: va la misma que tiene otro camino, con la misma fecha efectiva, y no una de hoy. Con la de hoy quedaría aprobado ahí quien terminó tarde.

**Límites.**

- **El version.json.** El comando compara el archivo que se le da, no lo baja: tiene que ser el que sirve el sitio en ese momento.
- **El reloj.** Las fechas de lo que hizo cada persona las pone su dispositivo. Con el reloj atrasado, algo de después puede contar como de antes; adelantado, al revés. El sitio no lo puede saber.
- **Las pestañas viejas.** Una página abierta desde antes del cambio sigue mostrando la evaluación anterior y guarda la marca con la fecha en que se terminó. La página no se entera de la ampliación hasta que se recarga; al recargar, esa marca queda en suspenso o no vale.
- **La fecha provisoria tiene que estar publicada antes que la ampliación.** Lo asegura el validador con la app de `main`, no con la que ya está en línea: si las dos cosas salen en el mismo armado, llegan juntas y no hay problema.

Lo prueban `tools/ampliaciones.test.mjs`, `tools/combinada.test.mjs` y, en el navegador, `tools/probar-combinada.mjs`.

## Los casos (`casos.md`)

- Cada caso es una sección `##` cuyo título termina en su id antes de « · »: `## Caso A · Los accidentes del barrio` es el caso `A`, y `## Caso A2 · Variante (otro día)`, el `A2`. Los ids son los de `pares`.
- Las preguntas son la lista numerada (`1. …`) antes del primer `###` de la sección. Desde ese `###` hasta el final de la sección es «Para comparar».
- Una sección termina en el próximo `##` o en una línea `---`. Lo que no es un caso (la introducción, el cierre) se muestra tal cual.
- La lectura está en `tools/casos.mjs`, que usan el validador, el sitio y los tests.

### Si cambia el texto de un caso

- **Un caso que se reemplaza por otro lleva un id nuevo.** Así cada intento queda con el caso que se resolvió. Un borrador del caso que ya no está no pasa a ninguno de los de hoy: sus frases quedan a la vista, aparte, y no se guardan con otro intento.
- **Cada intento dice qué texto se resolvió.** Su `id` lleva una huella corta del caso, antes de la versión (`…~c1a2b3c4d~v2`). Sale del original (título, enunciado y «Para comparar»), así que es la misma en todos los idiomas. Con la traducción atrasada la página no la da, porque puede estar mostrando el texto de antes: ese intento queda sin huella. Un borrador guarda la del día en que se eligió cada caso, y volver a elegirlo no la cambia. Uno con cosas escritas antes de que hubiera huellas no toma ninguna hasta que se vacía la lista.
- **Si el texto ya se cambió por otro con el mismo id**, los intentos sin huella pueden ser de cualquiera de los dos. El par lo dice, con los casos que cambiaron:

  ```json
  { "caso": "A", "variante": "A2", "consigna_incierta": ["A2"] }
  ```

  La página de la evaluación, en «Tu último intento» y en «Tus intentos», y Mi avance avisan que no quedó registrado qué versión resolvió. No se deduce de la fecha ni de la versión de la evaluación.
- **Si el intento de un caso con la marca tiene una huella y no es la de hoy**, en esos mismos lugares se avisa que es de una versión distinta de la actual. También pasa con un borrador empezado con el texto de antes, aunque se guarde después. La página compara con la huella del original de hoy, en cualquier idioma. Una huella que no está entera no dice nada: ese intento es de los que no se sabe.
- **Los dos son solo un aviso.** Las huellas guardadas, las frases, los pares, los aprobados y los puntajes no cambian. Sin la marca no se avisa nada: un retoque también cambia la huella.
- La marca es para casos que siguen en su par. Si después ese caso se reemplaza por uno con id nuevo, se va con él, y sus intentos quedan en la lista sin el aviso.
- La marca no suma versión. Un retoque que no cambia lo que se pide no la necesita.

Lo prueban `tools/consigna.test.mjs` y, en el navegador, `tools/probar-consigna.mjs`.

## La lista (`lista.md`) y sus intentos

- Cada criterio es una sección `##` con casillas. La primera lista de casillas de la sección es la de **logrado** y la siguiente, si hay, la de **destacado** (un párrafo como «Destacado:» las separa). Las secciones sin casillas no son criterios.
- Un criterio queda en **logrado** con todas sus casillas de logrado marcadas y con frase, y en **destacado** si además tiene una de destacado. Si no, **todavía no**.
- Las casillas se numeran en orden en todo el archivo: un intento guarda las casillas por su número. La estructura sale del original; el validador avisa si una traducción tiene otras casillas.
- Un **intento** es: un `id` que pone el navegador, el caso (o `practica`, que no cuenta para aprobar), la fecha, la frase de cada casilla marcada y la confianza anotada antes de comparar (una por pregunta del caso), y qué cubría la evaluación (`cubre`). Escribir la frase marca la casilla; una casilla marcada sin frase no cuenta.
- Mientras se arma, el intento queda como borrador en el navegador (`gufa:<ámbito>:<tramo>/evaluacion:borrador`). «Ya respondí» en un caso deja el borrador como de ese caso, con su confianza. Lo que guardaba la lista de antes (`…/evaluacion:lista`, solo las casillas marcadas) pasa al borrador y se borra.
- Al guardar, el intento va a `gufa:<ámbito>:<tramo>/evaluacion:intentos` (y, con una llave, viaja cifrado a los otros dispositivos: [llevar-avance.md](llevar-avance.md)). La página muestra el nivel de cada criterio, la confianza anotada y todos los intentos.
- Se guardan los últimos 100 y, aunque sean más viejos, los que prueban que un caso se resolvió bien: el primero suficiente y el primero de otro día, de cada caso, versión, consigna y medida (`recortarLista` en `site/src/lib/versiones.ts`). Así se puede saber cuándo se cumplió, también si lo demás está en otro dispositivo.
- Al juntar el avance de dos dispositivos, los intentos se unen por `id`, sin duplicar.

## Qué midió cada intento

Cada intento nuevo guarda si el camino tenía los niveles prendidos, qué clases se evaluaron y la revisión de cada criterio (`site/src/lib/medida.ts`). Es un dato: no cambia qué cuenta para aprobar, no suma versión y no se muestra. `cubre` no alcanza para esto: dice qué cubre la evaluación, y con los niveles prendidos no se pregunta por todo.

- **En la prueba** va en `midio`: `{ niveles, clases, criterios }`, por ejemplo `{ "niveles": true, "clases": [5, 14, 15], "criterios": { "vf-ctx": 2 } }`. Las clases son las de las preguntas que podían tocar o, si alguna del criterio no dice la suya, las que nombra el criterio. Si no se saben las de algún criterio, falta `clases`. Una práctica parcial dice solo sus criterios. Pasa también a la `prueba` de la marca aprobada.
- **En la lista** va en el `id`, antes de la huella del caso y de la versión, porque una versión vieja del sitio descarta los campos que no conoce de esos intentos. `~ms5.14-15r1.1.2` es: con niveles (`s`; sin niveles, `n`), las clases 5, 14 y 15, y los criterios 1 y 2 en su primera revisión y el 3 en la segunda. Las clases son las que cubre la evaluación, sin las de profundizar si el camino tiene los niveles prendidos.
- **La revisión** distingue un criterio que pasó a evaluar otra cosa, aunque sea de las mismas clases. La sube el contenido: `"revision": 2` en el criterio de la prueba y `"lista_revisiones": { "3": 2 }` en la evaluación, con el número del criterio en la lista. No se sube por corregir la redacción. Son números, así que en `tramo.en.json` no van.
- **Un intento que no lo dice queda sin dato.** No se deduce de la fecha, de la versión ni de lo que cubría: no se sabe si fue con niveles ni sin ellos (`queMidio` devuelve `undefined`).
- **Un borrador** guarda qué medía la evaluación en cada página que lo cambió. Si todas medían lo mismo, y es lo que mide la de hoy, el intento lo dice. Si se empezó con otra, lo cambió una pestaña de una versión vieja o es de antes de que existiera este dato, el intento queda sin dato, también si se restauró de un respaldo o se recuperó de lo que había quedado aparte, en este sitio o en uno viejo. Borrar todo a mano y escribir otra vez es empezar de nuevo.

Lo prueban `tools/medida.test.mjs`, `tools/borrador.test.mjs` y, en el navegador, `tools/probar-activacion.mjs`.

## Qué cuenta si la evaluación cambió

Un intento de la prueba o de un caso cuenta para una evaluación si cubría todas las clases que ella cubre. Se comparan las clases, no cuántas son. Es la misma regla para la evaluación de hoy y para la de cada versión anterior (`loQueCuenta` en `site/src/lib/versiones.ts`).

- **Si dice qué cubría** (`cubre`) o de qué versión es, se usa eso. Si dice las dos cosas, tienen que alcanzar las dos. De 1 a 7 a 1 a 10, lo rendido antes no aprueba la nueva. De 1 a 10 a 1 a 7, sí cuenta. La prueba y los casos se miran por separado.
- **Si no dice su versión**, cuenta solo si vale con todas las que pudo ser. No se elige ninguna, ni por la fecha ni la que más conviene. Son las que coinciden con lo que el intento dice, hasta `sin_version`: desde ahí el sitio anota la versión siempre. A un caso se le piden además las frases que hagan falta leyéndolo con cada una. Una prueba que no coincide con ninguna no cuenta: no se sabe qué criterios tenía. Tampoco un intento que dice «tramo entero» si no es de ninguna entera de hasta `sin_version`.
- **Si no dice nada y el tramo no tiene versiones**, cuenta como siempre, salvo que otro intento o una marca de ese navegador muestren que la evaluación cambió: que cubría menos o, si hoy cubre algunas clases, que decía «tramo entero».
- **Si la evaluación cubría el tramo entero y el plan crece**, sigue contando mientras no haya otra versión. Si el tramo no tiene versiones y su evaluación nombra las clases de antes, al crecer el plan pasa a cubrir algunas, y los intentos que decían «tramo entero» dejan de contar, porque no dicen cuáles eran; lo guardado se conserva. No pasa si está anotada la versión de cuando cubría el tramo entero, porque nombra sus clases. Con otra versión, el tramo queda aprobado con la anterior, y el aviso de la prueba dice qué clases cubría. Haber cubierto el tramo entero cuando tenía 7 clases no vale para una evaluación que hoy cubre las clases 1 a 10 de 15: ahí cuentan las 7, si la versión las dice.
- **Si el plan se achica** hasta las clases que cubría la evaluación, quien la aprobó tiene aprobado el tramo entero, y así queda guardado. Al revés no: si el plan ya creció y la evaluación sigue cubriendo las de antes, aprobarla vale por esas clases y no por el tramo.
- **Si de una de las dos pruebas, o de las dos, no se sabe qué clases medía**, porque ni sus criterios ni su versión las dicen, vale por la otra solo si las dos evaluaciones cubrían el tramo entero y los criterios son idénticos: los mismos ids, no la misma cantidad. Si no se sabe de qué versión es la prueba, se pide de todas las que pudo ser: si una era parcial, no vale. La aprobación que se guarda no dice qué clases se evaluaron, y los casos se piden igual. Si no se sabe con cuál versión se aprobó, el aviso queda a la vista. Si se sabe, no se dice que hoy se sumó algo, porque no está comprobado: si el intento no decía qué cubría, queda dicho que no se registró qué cubría la aprobación. Si esa prueba no cuenta para la de hoy, el aviso dice que no quedó registrado qué clases cubría y que también hay que aprobar la actual.
- **Lo ya guardado se conserva**, con lo que habilita. Una marca no completa otra evaluación: ni la de más clases ni junto con intentos de otra versión.
- **El repaso no cambia.** «Para repasar hoy» y «Lo que demostraste» usan todos los intentos, también los que no cuentan para la evaluación de hoy.
- **Lo que llega tarde**, de otro dispositivo, de un respaldo o de una pestaña vieja, cuenta para lo que cubría.

**Que algo no cuente para la evaluación de hoy no quiere decir que esté desaprobado.** Los intentos, los resultados y las aprobaciones guardadas no se borran ni se cambian. Con el tramo aprobado, la prueba de hoy es opcional. Sin él, Evaluarte y Mi avance dicen qué falta y, al lado, que la prueba anterior está aprobada y qué clases cubría, o que no quedó registrado (`avisoDePrueba`; la excepción está en «Qué cubría la prueba aprobada»). Eso vale también en un tramo sin versiones.

**Quien cumplió entera una versión anterior conserva el tramo**, con lo que habilita, y no una aprobación de la evaluación parcial de hoy. Si no lo tiene guardado, hace falta que la prueba y los casos sean de esa versión sin ninguna duda: uno ambiguo, o uno que no es de ninguna versión, no alcanza.

**Límites.** Sin una versión compatible no se puede comprobar que los criterios de una prueba sean los mismos que los de hoy. Sin mapa, un intento que dice «tramo entero» no demuestra qué clases cubría si hoy se evalúa solo una parte del plan. Sin versiones no se puede saber que una prueba vieja, que no dice qué cubría, medía menos que la de hoy. Por eso conviene que el tramo las tenga antes de ampliar su evaluación. Tampoco da lo mismo el orden: si una página se abre antes de que llegue el intento que muestra el cambio, la aprobación ya quedó guardada y se conserva; si se abre después, no se guarda. Una versión que no nombra las clases de su evaluación cubría el tramo entero de ese día: se toman las que medía su prueba. Si tampoco las dice, sus intentos no valen para una evaluación que cubre solo algunas clases. Para una del tramo entero, la prueba vale solo si los criterios son idénticos, y un caso, solo si tiene con frase todas las casillas de «Logrado» de los criterios esenciales de hoy, que se comparan por su id. Sin versiones pasa lo mismo con un intento que dice «tramo entero» si hoy la evaluación cubre algunas clases: no cuenta para ella.

Lo prueban `tools/intentos-viejos.test.mjs`, `tools/mapas-historicos.test.mjs` y, en el navegador, `tools/probar-aprobacion.mjs`.

## Versiones de la evaluación

Un intento guarda las casillas por su número. Si después se suma, se saca o se mueve una casilla, ese número pasa a ser otra. `lista_posiciones`, en `evaluacion` de `tramo.json`, dice qué casilla era cada una y qué pedía la evaluación en cada versión. Es opcional: sin eso, todo funciona como antes.

**Los ids.** Cada casilla de `lista.md` y de sus traducciones termina con un comentario con su id: `- [ ] Dije qué dato lo confirmaría. <!-- c04 -->`. El id no cambia aunque la casilla se mueva o se retoque el texto. Una casilla que pide otra cosa lleva un id nuevo, y el de una que se saca no se vuelve a usar. El sitio no los muestra, y no cuentan para la huella de la traducción.

**Las versiones.** Las escribe un comando, no se editan a mano:

```bash
# Después de cambiar la evaluación. Si no hace falta otra versión, no toca nada. La primera vez empieza en la 1.
node tools/versionar-evaluacion.mjs <carpeta del tramo>
# La primera vez, si hubo otra evaluación antes: la de ese commit es la 1 y la de hoy, la 2.
node tools/versionar-evaluacion.mjs <carpeta del tramo> --antes <commit> --misma c14,c17 --sacadas 9
# Para el CI de contenido: falla si cambió o se borró una versión que ese commit ya tenía.
node tools/versionar-evaluacion.mjs comparar <carpeta del repo> --contra <commit>
```

- Si `clases` nombra todas las del plan, la versión lleva `entero`: cubría el tramo entero, aunque el plan crezca después. Por eso sumar una clase al plan también pide otra versión, aunque la evaluación no cambie.
- Suman versión: las casillas o su orden, los criterios, los esenciales, los pares de casos, las clases que cubre, y de la prueba, el total, el puntaje para aprobar, el mínimo y lo que mide. Retocar un texto, no.
- Con `--antes`, si una casilla vieja tiene otro texto, el comando muestra los dos y no escribe nada hasta que se confirme con `--misma` que pide lo mismo. Una que ya no está en la lista va en `--sacadas`, por su posición en la de antes: lleva un id nuevo.
- `sin_version` dice con qué versión se leen los intentos que no dicen la suya. No se cambia después.
- Una versión publicada no se cambia ni se borra: sin ella no se pueden leer los intentos de ese día. `comparar` se corre con la carpeta del repo, encuentra los tramos con cualquiera de sus nombres y falla si no tiene qué comparar.

**Los intentos** (`site/src/lib/versiones.ts`). Uno de la lista lleva su versión al final de su `id` (`…~v2`), porque una versión vieja del sitio descarta los campos que no conoce, pero conserva el `id`. Uno de la prueba la lleva en `version`. Lo guardado no se toca: se traduce al leerlo.

- Cada frase va a la casilla de hoy con el mismo id. Si a un criterio logrado se le sumó una casilla, nueva o que se pedía en otro lado, el intento dice cuántas casillas se le sumaron, o que el criterio es nuevo si ninguna estaba (y que su aprobado no cambia, si ya aprobó): no queda ni logrado ni flojo, y no entra al repaso.
- Quien cumplió la regla de una versión, con intentos de esa versión o de antes que cubrían lo que ella pedía, sigue aprobado. Un intento posterior no completa una regla vieja.
- El borrador es uno por versión: el de `sin_version` sigue en `…/evaluacion:borrador` y los demás van en `…/evaluacion:borrador:<versión>`. Así una pestaña vieja no escribe sobre el de hoy. El primero de una versión nueva sale del último que haya, aunque esté vacío. Las frases cuya casilla ya no está se muestran aparte, no entran en el intento y siguen ahí hasta vaciar la lista.

**Qué cubría la prueba aprobada.** Si una prueba no dice su versión, se busca por su total y su puntaje para aprobar, sin contradecir cuántos criterios tenía ni qué cubría, si lo dice. Si hace falta, también por su mínimo. Evaluarte y Mi avance avisan si ninguna de las aprobadas mide lo mismo que la de hoy: dicen qué clases cubría y que lo que se sumó no está evaluado, solo si se sabe que la de hoy sumó algo, o, si no se puede saber, que no se sabe. Con el tramo aprobado, dicen que la prueba de hoy es opcional; sin él, que la de antes se conserva y que para aprobar también hay que aprobar la de hoy. Si lo que falta es otra cosa (los casos, o clases que la evaluación no cubre), no dicen ninguna de las dos cosas (`avisoDeHoy`). Si desde entonces solo se sacaron cosas, dicen que no hace falta hacer la de hoy, y el acceso queda para repasar; si además no se sabe qué clases medía la de antes y falta aprobar la de hoy, dicen que se conserva y que no quedó registrado qué clases cubría. Si lo único que no se sabe es qué clases mide la de hoy, o si de otra prueba aprobada sí quedó registrado, no hay aviso. Si las versiones posibles miden lo mismo y solo cambia el mínimo, no hay duda y no va el aviso. Aprobar la prueba de hoy lo saca; desaprobarla no cambia nada.

**Límite.** Una página que quedó abierta desde antes de que el sitio leyera versiones no las conoce: si le llega un intento de una lista posterior, lo lee con la suya. Podría dar por cumplida la regla y guardar la aprobación. Hace falta que esa página siga abierta cuando se publique un cambio de lista. Las que ya leen versiones no lo hacen: un intento de una versión que no conocen no cuenta.

**Con una evaluación que decía cubrir de más.** En ese tramo, lo guardado se lee primero con lo que cubría de verdad y después con las versiones: cuenta como de la que cubría las clases 1 a 7. Ahí no se guardan aprobaciones `sinCubre`.

Lo prueban `tools/versiones.test.mjs`, `tools/versiones-sitio.test.mjs` y, en el navegador, `tools/probar-versiones.mjs`.

## Las pruebas de los desafíos

Los desafíos corren en la máquina de quien estudia (`bash desafiar.sh` y `bash desafiar.sh --verificar`, ver DESAFIOS.md del camino). El sitio no corre nada ni comprueba la salida: alcanza con que la persona marque que pasó. Esta aprobación es para uno mismo, así que no se diseña contra quien hace trampa.

- La página de cada desafío tiene la sección «Tus pruebas»: un campo opcional para pegar la salida de la verificación y el botón «Pasé las pruebas». Marcado, muestra la fecha y la salida pegada, y deja desmarcarlo.
- Se guarda por número de desafío en `gufa:<ámbito>:<tramo>/desafios` (`{ pasadas: [{ desafio, fecha, salida }] }`, uno por desafío); la salida, hasta 20 000 caracteres. Marcar de nuevo cambia la fecha y la salida.
- Al juntar el avance de dos dispositivos, las pruebas se unen por número de desafío. Desmarcar también viaja: gana lo más nuevo ([llevar-avance.md](llevar-avance.md)).
- No cambian si el tramo está aprobado, con evaluación o sin ella. Marcar un desafío pone el tramo en curso y Mi avance lo cuenta.
- La parte escrita la revisa quien estudia, con la rúbrica del desafío.
- Mi avance muestra en cada tramo con desafíos escritos cuántos tienen las pruebas pasadas.

## El verdadero o falso

- Cada afirmación es una pregunta de opción con tres opciones en este orden: verdadero, falso y no sé. La correcta es verdadero (0) o falso (1).
- El **criterio** de una afirmación es su id sin el número final: `vf-rec-01` es del criterio `vf-rec`. Con `criterios`, cada criterio tiene un nombre (que se traduce en `tramo.en.json`, por prefijo) y un orden.
- Cada intento sortea `por_criterio` afirmaciones de cada criterio (4 si no dice), en orden mezclado. Suma +1 por acierto, −1 por error y 0 por «No sé».
- **El requisito para aprobar** pide dos cosas a la vez: sumar al menos `aprueba` en total (si no dice, el 80 % del intento) y al menos `minimo_por_criterio` en cada criterio (si no dice, 1: ningún criterio en 0 o menos). Así un tema flojo no queda escondido en el total: con cinco criterios de 4, 16 bien y las 4 de un criterio en «No sé» suman 16 de 20, pero ese criterio queda en 0 y no aprueba. `minimo_por_criterio` no puede superar `por_criterio`.
- El requisito se define en un solo lugar: `reglas()` y `evaluar()` de `tools/verdadero-falso.mjs`, con los datos de `tramo.json`. La página de la evaluación (la regla de «aprobado para vos» y el link a la prueba) y la de la prueba lo dicen con el mismo texto (`vf.requisito`, armado en `site/src/lib/verdadero-falso.ts`), y la corrección del navegador usa `evaluar()`.
- El puntaje se dice en **puntos**, que no son aciertos: cada error resta 1. La regla de la prueba suma un ejemplo con cuántos aciertos hacen falta para llegar al total sin usar «No sé»: (afirmaciones + `aprueba`) / 2, redondeado para arriba. Con 32 afirmaciones y 26 puntos, son 29. No alcanza para aprobar si los errores caen juntos en un criterio, y la regla lo dice.
- **El resultado** dice en el título los puntos y si aprobó y, si no, qué faltó: el total o, con el total alcanzado, el mínimo de algún criterio. Después van la cuenta (aciertos menos errores) y qué hacer: por dónde empezar a repasar y esperar al menos un día, que es un consejo y no bloquea nada. La tabla va de menos a más puntos; los empates, en el orden de `criterios`. Una prueba parcial dice si alcanza en lo que ya se enseñó, qué faltó y que para aprobar vale la completa; los criterios que no se preguntaron no están en la tabla. Los textos los arma `site/src/lib/verdadero-falso.ts` y los prueban `tools/puntaje.test.mjs` y, en el navegador, `puntaje explicado`.
- Con `clases` en un criterio (números de clases del plan del tramo), el resultado dice qué repasar si ese criterio queda flojo: esas clases, con link a las que ya están escritas. Sin `clases`, manda a las clases del tramo.
- Se corrige en el navegador, que muestra el puntaje, si aprobó, la respuesta y la explicación de cada afirmación que erró o respondió con «No sé» y, por criterio, el puntaje, si quedó flojo (por debajo de `minimo_por_criterio`) y qué repasar. «Otro intento» vuelve a sortear. Las acertadas quedan marcadas como acertadas, sin explicación: así los reintentos no muestran resuelto todo el banco. Lo mismo en el repaso de un criterio. El repaso diferido usa lo errado y lo respondido con «No sé».
- El resultado se guarda en el navegador (`gufa:<ámbito>:<tramo>/evaluacion`): los últimos 20 intentos y, aunque sean más viejos, el primero aprobado de cada prueba distinta. Cada intento dice la fecha, el puntaje, el total, el puntaje para aprobar, cuántos criterios tenía la prueba, el mínimo de cada uno, qué cubría la evaluación y si aprobó. Con sesión, también en la API, como una autoevaluación de la «clase» `<tramo>/evaluacion`: la pregunta `verdadero-falso` guarda el último intento, y `verdadero-falso-aprobado`, el último aprobado (así reprobar después no borra la aprobación). `respuesta` es un JSON con fecha, puntaje, total, el mínimo por criterio, el puntaje por criterio, los criterios flojos y las respuestas, y `correcta` dice si aprobó con el requisito completo. Un intento aprobado antes de que existiera el mínimo por criterio sigue contando. No tiene pasos.
- Las respuestas viajan en la página. Alcanza para validarse uno mismo, que es lo que mide esta aprobación; si algún día cuenta para el camino, la corrección tiene que ir al servidor.

## Repaso y lo demostrado en Mi avance

- **Para repasar hoy**, arriba en Mi avance: cada criterio del verdadero o falso con algo mal o «No sé», y cada criterio de la lista (los esenciales; si no hay, todos) que quedó en «todavía no» en un caso, entra en una cola. Vuelve a 1 día con una afirmación o un caso distinto (primero lo que nunca respondió); si lo acierta el día que toca, vuelve a 7 y después a 21, y sale; si no, vuelve al primer intervalo. Los intervalos están en `INTERVALOS_REPASO` (`site/src/lib/repaso.ts`) y son valores iniciales para probar, no óptimos.
- Los criterios que quedaron flojos en un intento completo (debajo de `minimo_por_criterio`, con `evaluar` de `tools/verdadero-falso.mjs`) van primero, marcados, con las clases que repasar de `criterios[].clases`.
- El repaso del verdadero o falso es la misma página con `?repaso=<criterio>`: trae `AFIRMACIONES_POR_REPASO` afirmaciones de ese criterio y no cuenta como intento. El de los casos lleva a `#caso-<id>` en la página de la evaluación; cuenta el intento que se guarda en la lista.
- La cola no se guarda aparte: se calcula con las respuestas del verdadero o falso afirmación por afirmación (`gufa:<ámbito>:<tramo>/evaluacion:respuestas` en el navegador, las últimas 300 por tramo) y con los intentos de la lista.
- **Lo que demostraste**, por criterio: la última vez que respondió cada criterio del verdadero o falso y en cuántos días distintos sin errores; en qué casos distintos quedó logrado cada criterio de la lista y cómo quedó la última vez; y los desafíos con las pruebas declaradas. Va separado de lo recorrido (los pasos), que no dice qué puede demostrar.

## Qué controla el validador

- Que las clases del tramo (`clases`), si está, sean del plan del tramo; avisa si las nombra todas. Con `clases` también tiene que haber al menos una pieza.
- Que la carpeta y los archivos declarados existan, que el examinador no esté vacío y que la lista tenga casillas.
- Que `esenciales` nombre criterios que la lista tiene.
- Que cada caso de `pares` tenga una sola sección, con preguntas numeradas y un «Para comparar» con contenido; que ningún caso esté en dos pares ni sea su propia variante, que `consigna_incierta` nombre casos de su par, y que haya lista para cotejar.
- Que el banco cumpla el esquema de autoevaluación, sin ids repetidos, con todas las afirmaciones de opción, tres opciones y la correcta en verdadero o falso.
- Que cada id diga su criterio, que cada criterio tenga al menos `por_criterio` afirmaciones, que `aprueba` no supere el intento, que `minimo_por_criterio` esté entre −`por_criterio` y `por_criterio`, que `criterios`, si está, nombre exactamente los criterios del banco y que sus `clases` estén en el plan del tramo.
- Que los ids de las casillas, si hay, estén en todas, no se repitan y vayan en el mismo orden en las traducciones; y que la última versión de `lista_posiciones` diga lo mismo que la evaluación de hoy.
- Avisa, sin fallar, si una traducción de la lista no tiene las mismas casillas que el original.

Las piezas se traducen como las de una clase (`examinador.en.md`, `casos.en.md`, `lista.en.md`, `verdadero-falso.en.json`, ver [idiomas.md](idiomas.md)); `npm run traducir` las lista como la unidad `<tramo>/evaluacion`. El tramo de ejemplo `leer` (`tools/ejemplo-base`) trae una evaluación chica con un caso y su variante, y un desafío, que usan los tests y la prueba de navegador.
