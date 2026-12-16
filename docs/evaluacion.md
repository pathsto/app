# Evaluarte: verdadero o falso, casos, lista, examinador y pruebas de los desafíos

En el sitio, el verdadero o falso se llama **«Prueba de la materia»** (en inglés, «Subject quiz»), y donde hace falta se aclara en chico que son «afirmaciones para marcar como verdaderas o falsas». En el código y en `materia.json` sigue siendo `verdadero_falso`, y su página sigue en `…/evaluacion/`.

Una materia puede traer piezas para que quien estudia compruebe lo que aprendió y se valide sin profesor. Siguen el kit de validación del autoestudio de la guía (DESAFIOS.md de la carrera, sección 10). El sitio no usa IA ni pide nada a servicios externos.

Con verdadero o falso o casos, Mi avance da la materia por **aprobada para vos** cuando se cumple la regla de más abajo. Es para uno mismo, sin supervisión: dice si estás listo para seguir. No es un título ni la aprobación de la carrera, que sigue pidiendo desafíos, proyecto y una evaluación final con personas.

## Cómo la declara la materia

En `materia.json`, el campo opcional `evaluacion` dice en qué carpeta de la materia están las piezas. Tiene que haber al menos una:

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
| `verdadero_falso` | Un banco de afirmaciones con el formato de autoevaluación (`autoevaluacion.schema.json`). | Un link a su página, `/<carrera>/materias/<materia>/evaluacion/`. |
| `casos` | Casos nuevos para resolver sin apuntes, cada uno con su variante para otro día. | En la página de la evaluación, cada caso con sus preguntas y la confianza de 1 a 5 por pregunta. «Para comparar» queda oculto hasta que quien estudia anota la confianza y dice que respondió. |
| `lista` | La rúbrica como casillas (`- [ ] …`), para cotejar uno mismo o con otra persona. | Cada casilla con un campo para la frase propia que la prueba. Se guarda por intento (ver abajo). Los criterios esenciales llevan su marca. |
| `esenciales` | Qué criterios de la lista son esenciales, por su número (desde 1). Si falta, todos. | La marca «esencial» en el título del criterio. Si el título ya dice « · esencial» (o « · essential»), no se repite. |
| `clases` | **Opcional.** El tramo: los números de las clases del plan que cubre la evaluación, cuando el kit no cubre la materia entera. Si falta, la cubre entera. | La regla dice «Qué tenés que hacer para aprobar las clases 1 a 7» y, cumplida, «Clases 1 a 7: aprobadas para vos» (ver «Un tramo de clases»). |
| `examinador` | **Opcional.** Un Markdown para pegar como primer mensaje en el chat del asistente propio (sirve cualquiera, también uno gratis). | Al final de la página de la evaluación, como «Un oral de práctica (opcional)», presentado en una línea («Un texto para pegar en tu propio asistente si querés que te tome un oral de práctica. Es opcional y no decide si aprobaste.») y, cerrado debajo, el cuadro de solo lectura con un botón Copiar, sin el frontmatter. No cuenta para aprobar. |

Los links relativos de la lista y de los casos entre sí y al examinador llevan a su sección en la misma página; uno al `README.md` de la carpeta de la evaluación, a la regla de la página (`#regla`), que ya la dice; los demás, al archivo en el repo.

## Dónde se ve

- La evaluación tiene su página: `/<carrera>/materias/<materia>/evaluarte/`. Arriba, la regla (una sola vez) y, debajo, qué falta para cumplirla, como lista con un enlace a cada cosa. Después la prueba de la materia (un link a su página), los casos, la lista y el examinador. La barra lateral la nombra «Evaluación», después de las clases y los desafíos.
- La página de la materia muestra primero el programa y, después, «Cómo se aprueba»: una lista corta de lo que pide y el link a la evaluación. Lo que el sitio todavía no permite hacer (el proyecto y la evaluación final de `materia.json`) va al final, bajo «Más adelante».
- Los enlaces viejos a la evaluación dentro de la página de la materia (`#evaluarte`, `#casos`, `#caso-A2`, `#lista-cotejo`, `#examinador`) llevan a la página de la evaluación, con el caso abierto.
- Una materia sin clases publicadas no muestra la evaluación como un paso ni en la barra lateral: al final de su página, cerrado, queda «¿Ya sabés de este tema? Podés probarte igual», con el link. Ahí la prueba es la completa y, si se aprueba todo, cuenta.

## Lo que todavía no se enseñó

No se evalúa lo que ninguna clase publicada enseña todavía (`site/src/lib/cobertura.ts`). Las clases que cubre la evaluación son las de `clases` (el tramo) o, si no está, todas las del plan:

- **Todas publicadas**: como siempre.
- **Ninguna publicada**: la evaluación queda cerrada al final de la página de la materia (ver arriba), y la prueba es la completa.
- **Algunas publicadas**: la página de la evaluación dice qué clases cubre, cuáles ya están escritas y qué criterios quedan afuera. Un criterio de la prueba está enseñado si `criterios[].clases` dice sus clases y todas están publicadas; sin `clases`, queda afuera hasta que estén todas. Un criterio de la lista está enseñado si tiene el mismo nombre que uno de la prueba enseñado (sin el número ni la marca « · esencial»).
  - La prueba de la materia sortea solo de los criterios enseñados: 8 afirmaciones de cada uno (`POR_CRITERIO_PARCIAL`), o todas si tiene menos. Para que alcance pide la misma proporción del total que la completa, sin redondear (con 16 de 20 en la completa y 13 afirmaciones, 10,4), y el mismo mínimo por criterio. Es práctica: un intento así se guarda con `parcial: true` y `aprobado: false`, y no aprueba. La prueba completa (`…/evaluacion/?completa`) sigue a mano para quien ya sabe todo, y esa sí aprueba.
  - En la lista, los criterios afuera llevan la marca «todavía sin clases», la devolución de un intento no los cuenta y el repaso no los trae. Los casos avisan qué preguntas todavía no cuentan.
  - Aprobar la materia sigue pidiendo todo: la prueba completa aprobada y los casos con todos los criterios esenciales. Practicar lo dado no aprueba lo que todavía no se dio.

## Cuándo cuenta como aprobada para vos

Las tres cosas a la vez, sin promediar (`site/src/lib/aprobacion.ts`):

1. **El verdadero o falso aprobado**, si la materia tiene: un intento con el total y el mínimo en cada criterio (ver abajo). Alcanza con haberlo aprobado una vez.
2. **Un caso y su variante, en días distintos**, si la materia tiene casos. Cada uno, un intento de la lista con todos los criterios esenciales en «logrado» o «destacado». Una casilla cuenta solo con su frase. Los días se comparan en la zona horaria del navegador.
3. **Las pruebas de cada desafío escrito**, si la materia tiene (los de `desafios` en `materia.json` con `carpeta`). Quien estudia las corre en su máquina y marca en la página del desafío que pasaron (ver abajo).

Un criterio en «todavía no» no se compensa con otro en «destacado» ni con el puntaje del verdadero o falso, y los desafíos no compensan lo demás. El examinador no cuenta.

Una materia sin verdadero o falso ni casos sigue con la regla de siempre: aprobada cuando terminó todas las clases de su programa. En una con evaluación, terminar las clases no alcanza ni hace falta. Hacer algo de la evaluación la pone «en curso». El cuadrado de Mi avance mide lo recorrido (los pasos de las clases publicadas) y se pinta completo solo si está aprobada; lo demostrado se ve aparte, por criterio (ver «Repaso y lo demostrado en Mi avance»). Las correlativas se desbloquean con esta aprobación. Mi avance muestra solo esta aprobación y la explica en una línea.

## Un tramo de clases

Una materia puede tener un kit que cubre solo algunas clases, por ejemplo las de la primera mitad. Entonces `evaluacion.clases` dice cuáles (`"clases": [1, 2, 3, 4, 5, 6, 7]`), y la regla de arriba aprueba esas clases, no la materia entera:

- En la página de la evaluación, la regla se titula «Qué tenés que hacer para aprobar las clases 1 a 7», con una nota que dice que aprobarlas no aprueba la materia. Cumplida, dice «Clases 1 a 7: aprobadas para vos».
- En Mi avance, el detalle de la materia empieza con «Clases 1 a 7: aprobadas para vos.» o dice qué falta para aprobarlas, como lista.
- La materia entera cuenta como aprobada para vos (con el tilde, y desbloquea sus correlativas) cuando además terminó las demás clases del programa, todas publicadas y con todos sus pasos, como en una materia sin evaluación. Las clases del tramo no hace falta terminarlas.
- Las clases se nombran en rangos: «Clases 1 a 7», «Clase 4», «Clases 1 a 3 y 5». Lo arma `textoTramo` de `site/src/lib/aprobacion.ts`; el cálculo está en `avanceDeCarrera` de `site/src/lib/avance.ts`.
- Si `clases` nombra todas las del plan, es como no tenerlo: el validador avisa.

## Los casos (`casos.md`)

- Cada caso es una sección `##` cuyo título termina en su id antes de « · »: `## Caso A · Los accidentes del barrio` es el caso `A`, y `## Caso A2 · Variante (otro día)`, el `A2`. Los ids son los de `pares`.
- Las preguntas son la lista numerada (`1. …`) antes del primer `###` de la sección. Desde ese `###` hasta el final de la sección es «Para comparar».
- Una sección termina en el próximo `##` o en una línea `---`. Lo que no es un caso (la introducción, el cierre) se muestra tal cual.
- La lectura está en `tools/casos.mjs`, que usan el validador, el sitio y los tests.

## La lista (`lista.md`) y sus intentos

- Cada criterio es una sección `##` con casillas. La primera lista de casillas de la sección es la de **logrado** y la siguiente, si hay, la de **destacado** (un párrafo como «Destacado:» las separa). Las secciones sin casillas no son criterios.
- Un criterio queda en **logrado** con todas sus casillas de logrado marcadas y con frase, y en **destacado** si además tiene una de destacado. Si no, **todavía no**.
- Las casillas se numeran en orden en todo el archivo: un intento guarda las casillas por su número. La estructura sale del original; el validador avisa si una traducción tiene otras casillas.
- Un **intento** es: un `id` que pone el navegador, el caso (o `practica`, que no cuenta para aprobar), la fecha, la frase de cada casilla marcada y la confianza anotada antes de comparar (una por pregunta del caso). Escribir la frase marca la casilla; una casilla marcada sin frase no cuenta.
- Mientras se arma, el intento queda como borrador en el navegador (`gufa:<ámbito>:<materia>/evaluacion:borrador`). «Ya respondí» en un caso deja el borrador como de ese caso, con su confianza. Lo que guardaba la lista de antes (`…/evaluacion:lista`, solo las casillas marcadas) pasa al borrador y se borra.
- Al guardar, el intento va a `gufa:<ámbito>:<materia>/evaluacion:intentos` y, con sesión, a la cuenta (`POST /api/intentos`, tabla `intentos_lista`, migración `006_intentos_lista.sql`, que solo agrega la tabla). La página muestra el nivel de cada criterio, la confianza anotada y todos los intentos.
- Al entrar (y al abrir Mi avance), los intentos y el último verdadero o falso aprobado del navegador se suman a la cuenta con `POST /api/progreso/fusionar`, sin pisar ni duplicar. Mi avance lee los de la cuenta con `GET /api/evaluaciones`. `/api/exportar` los incluye y borrar la cuenta los borra.

## Las pruebas de los desafíos

Los desafíos corren en la máquina de quien estudia (`bash desafiar.sh` y `bash desafiar.sh --verificar`, ver DESAFIOS.md de la carrera). El sitio no corre nada ni comprueba la salida: alcanza con que la persona marque que pasó. Esta aprobación es para uno mismo, así que no se diseña contra quien hace trampa.

- La página de cada desafío tiene la sección «Tus pruebas»: un campo opcional para pegar la salida de la verificación y el botón «Pasé las pruebas». Marcado, muestra la fecha y la salida pegada, y deja desmarcarlo.
- Se guarda por número de desafío en `gufa:<ámbito>:<materia>/desafios` (`{ pasadas: [{ desafio, fecha, salida }] }`, uno por desafío) y, con sesión, en la cuenta: `POST /api/desafios` con `{ carrera, materia, version, desafio, fecha, salida }` (la salida, hasta 20 000 caracteres) y `DELETE /api/desafios?carrera=…&materia=…&desafio=N` para desmarcar. Tabla `pruebas_desafios`, migración `007_pruebas_desafios.sql`, que solo agrega la tabla. Marcar de nuevo cambia la fecha y la salida.
- Al entrar (y al abrir Mi avance), lo del navegador se suma con `POST /api/progreso/fusionar` (`desafios: [...]`) sin pisar lo que la cuenta ya tiene. `GET /api/evaluaciones` las devuelve en `desafios`, `/api/exportar` las incluye y borrar la cuenta las borra.
- En una materia con verdadero o falso o casos, son parte de la regla de arriba. En una sin evaluación, aprobar sigue siendo terminar las clases: marcar un desafío la pone en curso y Mi avance lo cuenta.
- Mi avance muestra en cada materia con desafíos escritos cuántos tienen las pruebas pasadas.

## El verdadero o falso

- Cada afirmación es una pregunta de opción con tres opciones en este orden: verdadero, falso y no sé. La correcta es verdadero (0) o falso (1).
- El **criterio** de una afirmación es su id sin el número final: `vf-rec-01` es del criterio `vf-rec`. Con `criterios`, cada criterio tiene un nombre (que se traduce en `materia.en.json`, por prefijo) y un orden.
- Cada intento sortea `por_criterio` afirmaciones de cada criterio (4 si no dice), en orden mezclado. Suma +1 por acierto, −1 por error y 0 por «No sé».
- **El requisito para aprobar** pide dos cosas a la vez: sumar al menos `aprueba` en total (si no dice, el 80 % del intento) y al menos `minimo_por_criterio` en cada criterio (si no dice, 1: ningún criterio en 0 o menos). Así un tema flojo no queda escondido en el total: con cinco criterios de 4, 16 bien y las 4 de un criterio en «No sé» suman 16 de 20, pero ese criterio queda en 0 y no aprueba. `minimo_por_criterio` no puede superar `por_criterio`.
- El requisito se define en un solo lugar: `reglas()` y `evaluar()` de `tools/verdadero-falso.mjs`, con los datos de `materia.json`. La página de la evaluación (la regla de «aprobada para vos» y el link a la prueba) y la de la prueba lo dicen con el mismo texto (`vf.requisito`, armado en `site/src/lib/verdadero-falso.ts`), y la corrección del navegador usa `evaluar()`.
- Con `clases` en un criterio (números de clases del plan de la materia), el resultado dice qué repasar si ese criterio queda flojo: esas clases, con link a las que ya están escritas. Sin `clases`, manda a las clases de la materia.
- Se corrige en el navegador, que muestra el puntaje, si aprobó, la respuesta y la explicación de cada afirmación que erró o respondió con «No sé» y, por criterio, el puntaje, si quedó flojo (por debajo de `minimo_por_criterio`) y qué repasar. «Otro intento» vuelve a sortear. Las acertadas quedan marcadas como acertadas, sin explicación: así los reintentos no muestran resuelto todo el banco. Lo mismo en el repaso de un criterio. El repaso diferido usa lo errado y lo respondido con «No sé».
- El resultado se guarda en el navegador (`gufa:<ámbito>:<materia>/evaluacion`). Con sesión, también en la API, como una autoevaluación de la «clase» `<materia>/evaluacion`: la pregunta `verdadero-falso` guarda el último intento, y `verdadero-falso-aprobado`, el último aprobado (así reprobar después no borra la aprobación). `respuesta` es un JSON con fecha, puntaje, total, el mínimo por criterio, el puntaje por criterio, los criterios flojos y las respuestas, y `correcta` dice si aprobó con el requisito completo. Un intento aprobado antes de que existiera el mínimo por criterio sigue contando. No tiene pasos.
- Las respuestas viajan en la página. Alcanza para validarse uno mismo, que es lo que mide esta aprobación; si algún día cuenta para la carrera, la corrección tiene que ir al servidor.

## Repaso y lo demostrado en Mi avance

- **Para repasar hoy**, arriba en Mi avance: cada criterio del verdadero o falso con algo mal o «No sé», y cada criterio de la lista (los esenciales; si no hay, todos) que quedó en «todavía no» en un caso, entra en una cola. Vuelve a 1 día con una afirmación o un caso distinto (primero lo que nunca respondió); si lo acierta el día que toca, vuelve a 7 y después a 21, y sale; si no, vuelve al primer intervalo. Los intervalos están en `INTERVALOS_REPASO` (`site/src/lib/repaso.ts`) y son valores iniciales para probar, no óptimos.
- Los criterios que quedaron flojos en un intento completo (debajo de `minimo_por_criterio`, con `evaluar` de `tools/verdadero-falso.mjs`) van primero, marcados, con las clases que repasar de `criterios[].clases`.
- El repaso del verdadero o falso es la misma página con `?repaso=<criterio>`: trae `AFIRMACIONES_POR_REPASO` afirmaciones de ese criterio y no cuenta como intento. El de los casos lleva a `#caso-<id>` en la página de la evaluación; cuenta el intento que se guarda en la lista.
- La cola no se guarda aparte: se calcula con las respuestas del verdadero o falso afirmación por afirmación (`gufa:<ámbito>:<materia>/evaluacion:respuestas` en el navegador, `respuestas_vf` en la cuenta, migración `008`) y con los intentos de la lista. Con sesión, cada intento o repaso va a `POST /api/respuestas-vf`; lo del navegador se suma al entrar (`respuestasVf` en `POST /api/progreso/fusionar`). `GET /api/evaluaciones` las devuelve (las de los últimos 400 días), `/api/exportar` las incluye y borrar la cuenta las borra.
- **Lo que demostraste**, por criterio: la última vez que respondió cada criterio del verdadero o falso y en cuántos días distintos sin errores; en qué casos distintos quedó logrado cada criterio de la lista y cómo quedó la última vez; y los desafíos con las pruebas declaradas. Va separado de lo recorrido (los pasos), que no dice qué puede demostrar.

## Qué controla el validador

- Que las clases del tramo (`clases`), si está, sean del plan de la materia; avisa si las nombra todas. Con `clases` también tiene que haber al menos una pieza.
- Que la carpeta y los archivos declarados existan, que el examinador no esté vacío y que la lista tenga casillas.
- Que `esenciales` nombre criterios que la lista tiene.
- Que cada caso de `pares` tenga una sola sección, con preguntas numeradas y un «Para comparar» con contenido; que ningún caso esté en dos pares ni sea su propia variante, y que haya lista para cotejar.
- Que el banco cumpla el esquema de autoevaluación, sin ids repetidos, con todas las afirmaciones de opción, tres opciones y la correcta en verdadero o falso.
- Que cada id diga su criterio, que cada criterio tenga al menos `por_criterio` afirmaciones, que `aprueba` no supere el intento, que `minimo_por_criterio` esté entre −`por_criterio` y `por_criterio`, que `criterios`, si está, nombre exactamente los criterios del banco y que sus `clases` estén en el plan de la materia.
- Avisa, sin fallar, si una traducción de la lista no tiene las mismas casillas que el original.

Las piezas se traducen como las de una clase (`examinador.en.md`, `casos.en.md`, `lista.en.md`, `verdadero-falso.en.json`, ver [idiomas.md](idiomas.md)); `npm run traducir` las lista como la unidad `<materia>/evaluacion`. La materia de ejemplo `leer` (`tools/ejemplo-base`) trae una evaluación chica con un caso y su variante, y un desafío, que usan los tests y la prueba de navegador.
