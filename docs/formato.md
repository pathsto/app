# Caminos y tramos: el formato del contenido

Paths To ordena el material en una escalera: **camino → tramo → clase → paso**. Un camino es un recorrido en orden hacia un objetivo; sus tramos van numerados, uno detrás de otro, y nada se bloquea: cualquier tramo se puede abrir y leer. Antes se llamaban «carrera» y «materia». El sitio ya usa los nombres nuevos y los repos de contenido pueden pasarse cuando quieran: los nombres de antes se aceptan por ahora, con un aviso del validador.

## Equivalencias

| Ahora | Antes | Dónde |
| --- | --- | --- |
| `camino.json` | `carrera.json` | raíz del repo de un camino |
| `"tramos": [...]` | `"materias": [...]` | dentro de `camino.json` y de `base.json` |
| `tramos/<id>/` | `materias/<id>/` | carpeta de cada tramo, en un camino o en una base |
| `tramo.json` | `materia.json` | dentro de la carpeta de cada tramo |
| `camino.en.json`, `tramo.en.json` | `carrera.en.json`, `materia.en.json` | traducciones, al lado del original |
| `caminos.json`, clave `"caminos"` | `carreras.json`, clave `"carreras"` | la config de esta app |
| `CAMINOS`, `CAMINOS_JSON` | `CARRERAS`, `CARRERAS_JSON` | variables de entorno |
| `schemas/camino.schema.json`, `schemas/tramo.schema.json` | `carrera.schema.json`, `materia.schema.json` | esquemas |
| `/<camino>/tramos/<tramo>/…` | `/<camino>/materias/<tramo>/…` | direcciones del sitio |

Si un repo tiene los dos archivos (por ejemplo `camino.json` y `carrera.json`), vale el nuevo y el validador avisa. Un camino puede estar a medias: `camino.json` con la carpeta `materias/`, o `tramo.json` en unos tramos y `materia.json` en otros. El validador avisa una vez por cosa, con el nombre nuevo, y el repo sigue siendo válido. También avisa si queda en la raíz algo que es de otra clase de repo y no se lee: un `lecciones.json` en un camino o en una base, o una carpeta `tramos/` o `materias/` en un curso en cápsulas o en un atajo. Un camino entero en el formato de antes da:

```
../un_camino/carrera.json: formato de antes, renombralo a camino.json (docs/formato.md; los nombres de antes se aceptan por ahora)
../un_camino/carrera.json: usa "materias"; el nombre nuevo es "tramos" (…)
../un_camino/materias: carpeta de antes, renombrala a tramos/ (…)
../un_camino/materias: contar, medir con materia.json; el nombre nuevo es tramo.json (…)
```

Por dentro, la app lee los dos formatos con `tools/formato.mjs` y los pasa a una sola forma; el resto del código no se entera. Para pasar un repo: `git mv carrera.json camino.json`, `git mv materias tramos`, `git mv` de cada `materia.json` (y `.en.json`) a `tramo.json`, y cambiar `"materias"` por `"tramos"` en el plan. La huella de las traducciones ([idiomas.md](idiomas.md)) se calcula sobre el plan ya pasado a la forma nueva, así que renombrar no deja ninguna traducción vieja.

En la API y la base no cambia nada: el progreso se guarda por ids (`gufa:<camino o base>:<clase>` en el navegador; las columnas `carrera` y `materia` en la base), y los ids de cada camino y tramo siguen siendo los mismos. No hace falta migración. Los nombres de campos de la API (`carrera`, `materia`) quedan como están, porque son parte del protocolo.

## El objetivo del camino

`camino.json` puede decir `"objetivo"`: adónde lleva el camino, en una frase. La página del camino lo muestra arriba; si falta, muestra la descripción. Debajo van los tramos en orden, numerados, y el siguiente que te toca lleva «Seguí por acá» (el primero sin aprobar y con clases sin terminar que no son para profundizar, según el avance guardado en el navegador o en la cuenta). Se traduce en `camino.en.json` como los demás textos.

## Las tres preguntas

`tramo.json` y `clase.json` pueden tener tres campos más, todos opcionales:

| Campo | Qué es | Forma |
| --- | --- | --- |
| `saber_antes` | Qué conviene saber antes | lista de textos |
| `entender` | Qué vas a entender | lista de textos |
| `construir` | Qué podés construir para probarlo, y cómo comprobar que anda | `{ "que": "…", "comprobar": "…" }` |

```json
"saber_antes": ["Abrir una terminal y moverte entre carpetas"],
"entender": ["Qué cuenta como un renglón y por qué el último puede no contar"],
"construir": {
  "que": "Un script que cuente los renglones de todos los archivos de una carpeta",
  "comprobar": "Compará su resultado con wc -l en tres archivos, uno sin salto de línea al final"
}
```

Cómo escribirlas:

- **`saber_antes`** lista capacidades, no temas: lo que conviene saber *hacer* antes de empezar («Abrir una terminal y moverte entre carpetas»), no «Terminal» ni «Archivos». Si falta, el sitio lo arma con las correlativas (ver abajo), así que solo hace falta escribirlo cuando lo que pide no está en un tramo o una clase anterior.
- **`entender`** dice qué vas a entender al terminar, en frases que se puedan comprobar.
- **`construir.que`** es algo que se puede hacer para mostrar que se entendió, y **`construir.comprobar`** cómo saber que anda sin confiar en lo construido: tiene que comparar con **una referencia distinta de lo construido** (otra herramienta, un cálculo a mano de otra forma, un resultado conocido) y nombrar **un caso donde una versión mal hecha falle**. «Contá a mano un archivo corto y compará» no alcanza: un archivo corto con salto de línea al final deja pasar el error del último renglón. Mejor: «Compará con `grep -c ''` (cuenta renglones, no saltos de línea) en un archivo cuyo último renglón no termina en salto: un comando que solo cuente saltos da uno menos».

Cada idioma tiene su versión en la traducción de al lado (`tramo.en.json`, `clase.en.json`), con los mismos campos, como cualquier otro texto ([idiomas.md](idiomas.md)); `npm run traducir` los lista si faltan.

Dónde se ven:

- En una clase, «Qué conviene saber antes» va **arriba, antes de la previa**, en una línea («Antes de empezar: …»): es lo único que sirve antes de hacerla. «Qué vas a entender» y «Qué podés construir» van al final, plegadas en «Sobre esta clase», porque arriba adelantarían la respuesta de la previa y de la decisión. «Qué vas a entender» reemplaza a «Qué vas a poder hacer al terminar»: si la clase no tiene `entender`, muestra sus `objetivos`.
- En la página del tramo, las tres plegadas, al lado de la bibliografía del tramo (su `recursos.json`).
- Si falta `saber_antes`, se arma con las correlativas (las del plan del camino para un tramo; `requiere` de `clase.json` para una clase): el título de cada una como enlace y, si la correlativa escribe su `entender`, eso; si no, «lo que se ve en …». Una correlativa todavía sin página va sin enlace. Sin correlativas, no se muestra. Lo arma `site/src/components/SaberAntes.astro`.
- `construir` sin texto no se muestra.
- Un tramo o una clase en el formato de antes, sin las tres preguntas, muestra lo que se puede armar: «Qué conviene saber antes» desde las correlativas, y los objetivos de la clase (o de las clases del tramo) bajo «Al terminar vas a poder», porque están escritos en infinitivo.
- Armado desde las correlativas, cada título va entre comillas (muchos tienen dos puntos): en la línea de la clase, lo que se entiende va entre paréntesis («Antes de empezar: «Contar renglones: una clase de ejemplo» (qué cuenta wc -l…); lo que se ve en «Una clase planificada».»); en la página del tramo, una correlativa por renglón.
- En la línea de la clase, con más de dos correlativas van solo sus títulos enlazados («Antes de empezar: lo que se ve en «…», «…» y «…».»): el detalle de cada una está en su página y en la del tramo. Con una o dos, cada título con su «qué vas a entender». Al unir las frases se saca el signo final de cada una, para que no quede «sin permiso.; por qué». Lo arma `site/src/lib/saber-antes.ts`, con sus pruebas en `tools/saber-antes.test.mjs`.

## Clases esenciales y para profundizar

En `tramo.json`, cada clase puede llevar `nivel`, `"esencial"` o `"profundizar"`. Una clase sin `nivel` se ve siempre, igual que una esencial. Todo lo de esta sección vale solo en un camino con los niveles prendidos; [apagados](#prender-los-niveles-de-un-camino), el sitio los ignora.

```json
{ "numero": 4, "titulo": "Contar en paralelo", "carpeta": "04-contar-en-paralelo", "nivel": "profundizar" }
```

- **Una clase que se ve siempre no puede requerir una de profundizar**, ni directamente ni a través de otras: quien la oculte se quedaría sin algo que necesita. El validador sigue la cadena de `requiere` de cada `clase.json` y muestra por dónde pasa. Dentro de un repo lo mira siempre; por los tramos comunes, con los niveles prendidos. Una de profundizar puede requerir cualquiera.
- **Es el mismo en todos los idiomas.** Va solo en `tramo.json`: en `tramo.en.json` se ignora, con un aviso. Ponerlo o cambiarlo no deja vieja la traducción.

En el sitio, un camino con clases para profundizar muestra «Mostrar las clases para profundizar» en su página y en la de cada tramo que tiene alguna. Viene activo. La elección vale para todos los tramos de ese camino, también los comunes, y no para otro camino que comparta el tramo.

**Las clases para profundizar no cuentan para aprobar ni para habilitar, se vean o no** (`site/src/lib/avance.ts`). Así prender o apagar el control no cambia ningún estado ni lo guardado:

- Un tramo sin evaluación se aprueba al terminar sus clases que no son de profundizar.
- Si la evaluación cubre algunas clases, de las que quedan afuera hay que terminar las que no son de profundizar. La regla de la evaluación no cambia.
- Un tramo que es todo para profundizar no frena a los que lo piden, tenga o no evaluación: les pasa lo que pide él, también en cadena, así no se saltea nada necesario. Se aprueba al terminar todas sus clases o, si tiene evaluación, al aprobarla; nunca por no tener nada que contar.
- En la página del camino, un tramo aprobado dice «Terminado» si no queda ninguna clase sin hacer y «Aprobado» si queda alguna, también de profundizar. Con las clases publicadas terminadas y el tramo sin aprobar, dice qué falta: «Clases terminadas · falta la evaluación» o, si hay clases sin publicar, «Al día con lo publicado». Si el tramo mezcla clases para profundizar con otras y queda alguna de profundizar sin terminar, en lugar de la primera dice «Clases esenciales terminadas · falta la evaluación», se vean o no.

**«Seguí por acá» tampoco depende del control.** Marca el mismo tramo se vean o no las clases para profundizar, y nunca uno al que solo le quedan esas. Lo mismo la clase por la que se propone empezar un camino o un tramo: es la primera que no es para profundizar, salvo que lo sean todas. «Seguí donde quedaste» sí puede llevar a una de profundizar: es la última que abriste.

Con las clases ocultas:

- Las listas, la cantidad de clases, el tiempo, el avance y Anterior y Siguiente salen de las que se ven. Si un tramo declara `horas`, se le resta lo que llevan las ocultas (`minutos` de su `clase.json`; de una sin escribir, una parte igual del total).
- No se escribe ni se borra avance.
- Los desafíos y la evaluación del tramo no se ocultan: el nivel es de las clases.
- El enlace directo a una clase oculta la abre igual, con un aviso y un botón para mostrarlas.
- Un tramo sin clases a la vista lo dice, con el mismo botón.
- Los enlaces a una clase oculta desde un desafío, la evaluación o el repaso de Mi avance quedan: la abren con su aviso.

Se recuerda en este navegador (`gufa-profundizar-<camino>`) y no viaja con «Llevar mi avance». Sin JavaScript se ven todas. Está en `site/src/lib/niveles.ts` y lo prueba `tools/probar-profundizar.mjs`.

### Prender los niveles de un camino

Los niveles se prenden camino por camino, en su línea de `caminos.json`, y vienen apagados:

```json
{ "repo": "pathsto/ciberseguridad", "niveles": true }
```

**Hoy no se puede prender ninguno.** La app ya sabe armar [la prueba con niveles](#la-prueba-de-un-tramo-con-los-niveles-prendidos), pero falta el contenido: el nivel de las clases y la clase de cada pregunta. Mientras `EXAMEN_CON_NIVELES` esté en `false` (`tools/niveles.mjs`), `"niveles": true` corta el armado.

Apagados, el sitio ignora todo lo de los niveles: no aparece el control, y las aprobaciones, lo que se habilita y «Seguí por acá» son los de siempre. Un tramo común puede estar prendido en un camino y apagado en otro. Una sola función decide qué se lee (`tools/niveles.mjs`).

**Cada tramo declara si está listo**, en su `tramo.json`:

| `"niveles"` | Qué quiere decir |
|---|---|
| `"marcados"` | Todas sus clases tienen `nivel` |
| `"sin-cambios"` | Ninguna lo tiene, a propósito |
| Falta | Todavía no se miró. En un camino prendido corta el armado, también si el tramo es de la base |

Un tramo que todavía no tiene carpeta no declara nada.

**El objetivo puede sumar un párrafo con los niveles.** `objetivo_con_niveles`, en `tramo.json`, dice hasta dónde llega quien hace las clases esenciales. En un camino prendido se muestra debajo del objetivo, se vean o no las clases para profundizar; en uno apagado no está. Es optativo y sin formato, y el sitio no le agrega nada adelante. No cambia el objetivo, ni la descripción para los buscadores, ni «Evaluarte».

```json
{ "objetivo": "Leer una tabla y sacar una conclusión.", "objetivo_con_niveles": "Con las clases esenciales: leer una tabla que ya está armada." }
```

Tiene que estar también en `tramo.en.json`, con el mismo nombre. Si está en uno y falta en el otro, o falta el archivo en inglés, el validador da error, con los niveles prendidos o apagados.

El proyecto y la evaluación sin IA pueden sumar el suyo, con las mismas reglas: `proyecto_con_niveles` va debajo de `proyecto`, y `evaluacion_sin_ia_con_niveles`, debajo de `evaluacion_sin_ia`. Si falta el texto de arriba, es un error.

Los textos de la evaluación y de los desafíos cambian con [marcas](#instrucciones-que-cambian-con-los-niveles).

**Si una clase requiere otra que no existe,** el validador avisa: el sitio no la muestra. Existe si está en el plan de su tramo, aunque todavía no esté escrita. La de un tramo común se busca en su base; si la base no está a mano, no se puede saber y no se dice nada.

**Los previos pueden cambiar con los niveles.** `requiere_con_niveles` va al lado de `requiere`, en un tramo de `camino.json` o de `base.json` y en un `clase.json`, y tiene su misma forma. Con los niveles prendidos lo reemplaza entero: `[]` es no pedir nada. Si falta, vale `requiere`.

```json
{ "id": "probabilidad", "requiere": ["logica"], "requiere_con_niveles": [] }
```

**Qué mira el validador:**

- Siempre, dentro de cada repo: que la declaración coincida con las clases, que ninguna esencial requiera una de profundizar y que los previos alternativos existan y no hagan ciclos.
- Con los niveles prendidos, además: que ningún tramo del camino quede sin declarar, la cadena de requisitos a través de la base, que el camino pida lo que la base pide con los niveles, que la prueba de cada tramo [se pueda armar](#la-prueba-de-un-tramo-con-los-niveles-prendidos) y que un tramo deje de exigirse solo si el camino lo declara.

**Un tramo entero deja de exigirse solo si el camino lo dice.** Pasa si hoy lo pide otro tramo y, con los niveles prendidos, no lo exige ninguno (por `requiere_con_niveles`) o todas sus clases son para profundizar. El pedido de un tramo que tampoco se exige no cuenta. Entonces va `con_niveles` en ese tramo, en `camino.json`:

| Valor | Cuándo va |
|---|---|
| `"optativo"` | Todas sus clases son para profundizar |
| `"recomendado"` | Tiene alguna que no lo es, y ningún otro tramo lo pide, tampoco uno optativo |

```json
{ "id": "probabilidad", "titulo": "Probabilidad", "paso": 2, "requiere": ["logica"], "requiere_con_niveles": [] },
{ "id": "logica", "titulo": "Lógica", "paso": 1, "requiere": [], "con_niveles": "recomendado" }
```

- El validador da error si falta, si el tramo no es ninguno de esos dos casos, si el valor es el del otro o si nadie lo pide tampoco con los niveles apagados. Vale igual para todos los tramos: no hay excepciones por nombre.
- Lo decide cada camino: en `base.json` es un error. No se traduce, así que en `camino.en.json` no va.
- No frena a ningún otro, tampoco por medio de uno que sí se exige: ese pide, en su lugar, lo que pide el optativo. En «Tramo por tramo», «Necesita» dice eso mismo, y el optativo va debajo, en «Ayuda haber hecho».
- Su propio aprobado no cambia: con su evaluación o, si no tiene, al terminar las clases que pide.
- El proyecto final es el que pide todos los demás, sin contar estos. El mapa les pone su etiqueta y, en el proyecto final, nombra los tramos que pide. Tiene que seguir pidiendo todos los que se exigen: si le falta uno, el validador da error, porque el mapa dejaría de mostrarlo como el final.
- El mapa y la lista dicen lo mismo: las flechas salen de lo que cada tramo necesita, y las de un optativo que solo ayuda van punteadas.
- Si uno se cursa junto con otro (`junto_con`), el otro lo dice como una opción. Alcanza con que lo diga uno de los dos.
- Con los niveles apagados no se mira en ningún lado, tampoco para saber cuál es el proyecto final.

Para revisar un camino como si estuviera prendido, sin tocar `caminos.json`: `node tools/validar.mjs --con-niveles <carpeta>`.

**Un tramo aprobado sigue aprobado.** Un tramo sin evaluación se aprueba al terminar las clases que pide: las esenciales o, con los niveles apagados, todas. Apenas pasa, el navegador lo guarda en `gufa:<camino>:<tramo>/terminado` (`site/src/lib/terminado.ts`): `{ marcas: [{ fecha, clases, programa }] }`, con las clases que pedía y todas las del programa.

- Uno con evaluación de solo algunas clases tiene su propia marca, que también se conserva al apagar los niveles: ver [El aprobado combinado](evaluacion.md#el-aprobado-combinado).
- Las dos las escribe una página con los niveles prendidos. Si no llegó a hacerlo, ver [Apagar los niveles de un camino](#apagar-los-niveles-de-un-camino).
- Desde ahí queda aprobado, y lo que habilita también, si se apagan o se prenden los niveles, si se suma una clase o una evaluación, o si una para profundizar pasa a ser esencial.
- Lo guarda la página de la clase al completar el último paso. También el camino y Mi avance al abrirse, por si las clases se terminaron en dos dispositivos o antes de que existiera la marca. Si el programa cambió antes de eso, no hay marca y la clase nueva falta, salvo que el cambio esté registrado.
- **Una marca guardada no se retira**, tampoco la de una pestaña que quedó abierta con la página vieja y terminó después de un cambio: el reloj de un dispositivo no demuestra que sea de después. Vale por las clases que nombra. Lo que se sumó no se da por hecho.
- **Un cambio registrado.** `tramos-terminados.json`, en la raíz de esta app, dice por cada camino y tramo qué pedía antes de un cambio publicado: sus clases con los ids de los pasos, los commits de Git de donde sale y cuándo se armó el sitio. Sirve solo para recuperar la marca de quien había terminado todo y no la tiene guardada, por ejemplo porque lo hizo en dos dispositivos que se juntaron después:
  - Hace falta cada paso que se pedía, con una fecha anterior a `armado`, la hora en que se armó el primer sitio con el cambio. Justo en ese momento ya no cuenta, y un paso sin fecha tampoco.
  - Si algún paso figura hecho antes del cambio que lo sumó, el reloj de ese dispositivo no sirve, y no se recupera nada, tampoco de otro cambio.
  - Repasar no cambia nada: de cada paso queda la primera fecha, y al juntar dos dispositivos, la más vieja.
- El registro se escribe cuando el cambio ya se ve publicado. Antes de publicar, se baja el `version.json` del sitio. Después, cuando el cambio ya se ve, se baja otra vez. **Hay que conservar el `version.json` del primer armado publicado con el cambio. Si no se puede verificar que fue el primero, no se registra el corte.** Con el repo de contenido en el commit que dice ese segundo archivo, va una vez por cada camino que ya pedía el tramo antes del cambio:

```bash
node tools/tramo-terminado.mjs ../un_camino/tramos/redes --camino un_camino --antes version-antes.json --publicado version.json
```

  El corte sale de adentro del segundo archivo: bajarlo antes o después no lo cambia, mientras sea el del primer armado publicado con el cambio. El de un armado posterior no sirve, aunque también tenga el cambio: puede recuperar quien terminó con el cambio ya publicado, y no recuperar quien ya empezó lo nuevo. La herramienta no puede comprobar que fue el primero. Avisa si el sitio se armó más de una hora después de que el cambio entró al repo, y eso solo ayuda a mirar: ni el aviso ni que no salga alcanzan como evidencia. El camino y si tiene los niveles prendidos salen de `caminos.json`. De un cambio viejo del que no quedaron los dos archivos no se registra nada. El primero que se registra pide más. Desde ahí conviene registrar todos los que cambian lo que pide, también uno que solo suma pasos o que vuelve a lo de antes. La herramienta avisa si falta uno, o si entre los dos commits el tramo pidió otra cosa.
- Límites:
  - **El reloj.** La fecha de un paso es la del dispositivo. Con uno atrasado, alguien que terminó después del cambio puede recuperar el aprobado. Con uno adelantado, quien terminó antes y no tiene la marca puede no recuperarlo.
  - **Una pestaña vieja.** Quien termina con la página de antes después del cambio guarda su marca, y queda aprobado.
  - **Entre `armado` y la publicación** pasan unos minutos. Quien termina ahí en dos dispositivos, sin que quede la marca, no la recupera. Si la marca quedó guardada, sigue aprobado.
  - Un paso que se sacó antes del primer cambio registrado y después volvió cuenta como nuevo: quien lo había hecho no recupera.
  - Si un cambio reemplaza un paso por otro, el sitio cuenta cuántos pasos hay y no cuáles: quien hizo el de antes ve el tramo aprobado.
- Va por camino. Las clases hechas se comparten con los demás caminos que usan el tramo, y la aprobación no, porque pueden pedir más.
- Si después queda algo por hacer porque el tramo cambió, un aviso lo dice, sin darlo por hecho (`site/src/lib/programa-anterior.ts`, textos en `avance.anterior`). El camino y el cuadrado de Mi avance dicen qué cambió, y la lista de Mi avance lo nombra con su enlace. Cada clase sale al terminarla, y la evaluación, al pasarla:

| Qué cambió | Niveles prendidos | Niveles apagados |
|---|---|---|
| Una clase del programa pasó a ser esencial | «1 clase pasó a ser esencial» | Sin aviso: las marcas no se leen |
| Se sumó una clase | «Se sumó 1 clase nueva» | Igual |
| Las dos cosas | «Ahora hay 2 clases esenciales más» | Solo la nueva |
| Se sumó una para profundizar | Sin aviso | Como cualquier clase nueva |
| Se sumó una sin publicar | Sin aviso hasta que se publique | Igual |
| Se sumó una evaluación | «Se sumó una evaluación» | Igual |
| Una evaluación y alguna clase | «Hay cambios en el tramo» | Igual, si la clase es nueva |

- No se guarda si queda sin terminar o sin publicar alguna de las que pide, ni si tiene una evaluación con verdadero o falso o casos: esa tiene [su propia marca](evaluacion.md#cuándo-cuenta-como-aprobado-para-vos).
- Si a un tramo aprobado así se le suma después una evaluación, sigue aprobado en ese camino y la evaluación es opcional: figura sin hacer, Evaluarte lo dice arriba y no pasarla no cambia nada. A quien no lo había aprobado, le rige la evaluación. Tampoco hay marca para quien terminó las clases y volvió después de que se sumara.
- Es parte del avance: viaja con «Llevar mi avance» y se borra al salir. De dos marcas iguales queda la fecha más vieja.
- Si la evaluación cubre solo algunas clases, aprobarla y terminar las demás deja otra marca ([El aprobado combinado](evaluacion.md#el-aprobado-combinado)).

### Instrucciones que cambian con los niveles

Una frase como «Si hacés solo lo esencial, usá el caso A» no tiene sentido con los niveles apagados. En algunos Markdown, una marca dice cuándo va:

| Marca | Cuándo se muestra | En GitHub |
|---|---|---|
| `<!-- con-niveles texto -->` | Solo con los niveles prendidos | No se ve, salvo adentro de un bloque de código |
| `<!-- sin-niveles -->texto<!-- /sin-niveles -->` | Solo con los niveles apagados | Se ve el texto |

```markdown
<!-- con-niveles
**Si hacés solo lo esencial, usá el caso A y su variante, A2.**
-->

| 1. Predecir | clase 5. <!-- con-niveles Para profundizar:--><!-- sin-niveles -->También:<!-- /sin-niveles --> 3. |
```

- Puede ir en bloque, también con una sección entera adentro, o en un renglón. Adentro de `con-niveles` no va otro comentario, y una marca no va adentro de otra.
- **Adentro de `con-niveles` tampoco va `-->`,** ni en una flecha ni en un diagrama: el comentario termina ahí, y el resto quedaría a la vista en los dos modos. Escribí `→`, o dejá el diagrama afuera de la marca. Si queda un `-->` suelto después de una, es un error.
- **Un bloque de código** empieza y termina del mismo lado de la marca. **Una viñeta, un título o una cita** que en un modo no dicen nada van enteros adentro, con su signo. `validar-proyecto.md` tiene su prompt en los dos modos. Lo demás es un error.
- **Los espacios.** Después de `con-niveles` se saca uno solo y los demás quedan. Si a los dos lados de la marca hay un espacio, queda uno. Un renglón que tenía solo marcas se va entero.
- **Dónde va:** en la evaluación de un tramo (`casos.md`, `lista.md`, el examinador y `validar-proyecto.md`) y en un desafío (`consigna.md`, `comparar.md` y `validador.md`). Se resuelve al armar el sitio, antes de convertir el texto (`tools/marcas.mjs`): lo que se ve y lo que se copia sale sin marcas. El tope de `validador.md` se mide en lo que se copia, con los niveles prendidos y con los niveles apagados; las marcas no cuentan.
- **Dónde no va:** en cualquier otro archivo de un tramo y en `INICIO.md`, el validador da error. En una lectura va un texto que valga siempre. En un `README.md`, que el sitio no muestra, es un aviso.
- **En los casos, solo afuera de cada caso,** después de un renglón `---`: su título, su enunciado, sus preguntas y «Para comparar» son los mismos para todos. Así la huella que guarda cada intento no depende de los niveles.
- **En una casilla no va,** y en la lista y en `validar-proyecto.md` tampoco puede sumar ni sacar una, ni cambiar el título de un criterio.
- **En la traducción van las mismas,** en el mismo orden: del mismo tipo, en bloque o en un renglón, y en la misma sección. Si no, es un error.

**Los objetivos de un desafío** no llevan marca. `objetivos_para_profundizar`, en `desafio.json`, dice cuáles son para profundizar, por su número desde 1:

```json
{ "objetivos": ["Contar los renglones de un archivo", "Contar los de una carpeta"], "objetivos_para_profundizar": [2] }
```

Con los niveles prendidos llevan la etiqueta «Para profundizar», como las clases; si son todos, va una sola, en el desafío y en la lista de la página del tramo. Apagados, no se ve nada. El validador pide que existan y no se repitan. Uno que es para profundizar solo en parte no se nombra: lo explica la consigna. En `desafio.en.json` no va.

Lo prueban `tools/marcas.test.mjs` y `tools/probar-instrucciones.mjs`.

### Apagar los niveles de un camino

Con los niveles apagados vuelven a pedirse las clases para profundizar. Quien tenía el tramo aprobado lo conserva por su marca. Pero la marca la escribe una página con los niveles prendidos: quien cumplió todo entre dos dispositivos y los juntó después de que se apagaron no la tiene. **Cada vez que se apagan los niveles de un camino hay que registrarlo**, para que pueda recuperarla.

`reversiones.json`, en la raíz de esta app, lleva una entrada por cada vez: qué se pedía en cada tramo con los niveles prendidos, de qué commits sale y el corte.

- **El corte es `armado`,** la hora en que se armó el primer sitio publicado con los niveles apagados. No es cuándo se integró el cambio, ni cuándo se bajó el archivo, ni cuándo alguien sincronizó.
- **Qué hace falta para recuperar.** Todo lo que se pedía, con fecha estrictamente anterior al corte: cada paso de las clases esenciales y, si el tramo tiene una evaluación de solo algunas clases, haberla aprobado. Justo en el corte ya no cuenta. Lo que no tiene fecha, o no dice qué cubría y no se puede saber por su versión, tampoco: no se supone nada.
- **Lo que se hace después no quita lo de antes.** Un repaso, otro intento o una aprobación posterior no cambian nada. Una marca guardada no se retira.
- **No da por hecho nada de más.** Las clases que eran para profundizar no figuran como evaluadas ni como terminadas. Una prueba o un caso sueltos siguen valiendo por lo que midieron.
- **Si se prenden y se apagan varias veces,** cada una tiene su entrada, con lo que se pedía entonces. Alcanza con haber cumplido una.
- Va por camino: el que no los prendió no gana nada.
- **No se edita a mano.** Cada entrada lleva una `huella` de lo que dice. El validador da error si algo cambió después de escribirse, o si a una clase del programa le falta decir cómo se pedía.
- **No se borra.** Quien todavía no abrió el sitio dejaría de recuperar. El validador da error si a una entrada le faltan sus dos `version.json`, si no dice las mismas fechas y los mismos commits que ellos, o si están los archivos y falta la entrada.
- **Si después cambia el contenido, no se toca.** Cada entrada es una foto de lo que se pedía entonces. Si el camino retira un tramo, o ya no está el camino o la versión de una evaluación, el validador avisa y no corta. Los demás tramos de la entrada siguen recuperando. Sin la versión con la que se aprobaba, solo cuenta una aprobación que haya quedado guardada.

#### Los dos version.json

El registro sale de dos archivos que sirvió el sitio, y **hay que empezar a guardarlos antes de apagar**, porque cada armado reemplaza al anterior:

| Archivo | Cuál es | Para qué |
|---|---|---|
| `prendido.json` | El del último armado publicado con los niveles prendidos | Dice en qué commits leer lo que se pedía |
| `apagado.json` | El del primer armado publicado sin ellos | Su `armado` es el corte |

1. **Antes de integrar el cambio que los apaga,** empezá a bajar `https://pathsto.org/version.json` cada 15 segundos, y dejalo andando. Guarda un archivo por cada armado, con su fecha en el nombre:

   ```bash
   mkdir -p ~/version-json && cd ~/version-json
   while true; do
     curl -fsS https://pathsto.org/version.json -o ahora.json && cp ahora.json "$(node -p 'JSON.parse(fs.readFileSync("ahora.json")).armado.replaceAll(":", "-")').json"
     sleep 15
   done
   ```

2. **Integrá el cambio y esperá a que se publique.** El primero sin los niveles es el primer archivo cuyo `app` es el commit que los apaga, o uno posterior. El anterior, por fecha, es el último con los niveles prendidos. Un cambio de contenido también arma el sitio, así que puede haber varios: no alcanza con tomar el último que haya.
3. **Comprobá que no falte ninguno en el medio.** En Cloudflare, **Workers & Pages** → `pathsto` → **Deployments** → **View build history**, mirá los armados que terminaron bien desde que se integró el cambio. El primero tiene que ser el de tu archivo. Si se cortó la bajada, o si no podés asegurar que ese fue el primero, no se registra.
4. **Guardá los dos en esta app,** en `reversiones/<camino>/<fecha del corte>/`, con los nombres de la tabla y sin cambiarles nada. Solo dicen commits y una fecha, que ya son públicos. Quedan como prueba de dónde salió la entrada.
5. **Escribí la entrada.** Los clones de `caminos.json` y el de esta app tienen que tener los commits que dicen los archivos (`git fetch`):

   ```bash
   node tools/reversion.mjs --camino un_camino --antes reversiones/un_camino/2027-03-01/prendido.json --publicado reversiones/un_camino/2027-03-01/apagado.json
   ```

6. **Los dos archivos y `reversiones.json` van en el mismo PR,** que cuenta cómo se comprobó el paso 3 y qué dio `--comprobar` (más abajo). Desde que se publica, quien había cumplido recupera el tramo al abrir el sitio, así que no hay apuro: lo urgente es guardar los archivos.

La herramienta lee de Git lo que se pedía, en los commits que dice el primer archivo, sin tocar los clones. Comprueba en el `caminos.json` de cada commit de la app que los niveles estaban prendidos en uno y apagados en el otro. Registra solo los tramos en los que apagar hace pedir más, y avisa si alguno pedía clases sin publicar, que nadie pudo terminar.

No puede comprobar que el segundo haya sido el primer armado publicado. Con los commits de `caminos.json` entre los dos avisa si los niveles se apagaron más de una vez, o si el sitio se armó más de una hora después de que se apagaron en el repo. Si avisa, revisá los archivos. Si no avisa, eso tampoco prueba que estén bien.

Si los niveles ya se apagaron y falta alguno de los dos archivos, no se inventa la fecha ni se usa la de otro armado: no se registra. Quien tiene la marca guardada conserva el tramo igual.

Límites: la fecha de un paso o de un intento es la del dispositivo. Con un reloj atrasado puede entrar algo hecho después del corte; con uno adelantado, quien cumplió antes puede no recuperar. Y lo que alguien termina entre `armado` y la publicación, unos minutos, en dos dispositivos y sin que quede la marca, no se recupera.

#### Revisar el registro

En la revisión de cada PR que toque `reversiones.json` o la carpeta `reversiones/`, con los clones y esta app al día (`git fetch`):

```bash
node tools/reversion.mjs --comprobar
```

Vuelve a leer de Git, en los commits que dice cada entrada, lo que pedía cada tramo y si los niveles estaban prendidos y después apagados. No escribe nada. Sirve para una entrada nueva: es lo único que nota si lo que dice no es lo que se pedía.

Se corre a mano, y no en el CI, porque necesita la historia de los repos de contenido. Si falta un clon o un commit, da error: no da por buena una entrada que no pudo leer. Para un camino retirado hace falta su clon en la carpeta que decía `caminos.json` cuando se apagó.

**Lo ya publicado lo cuida el CI,** en cada PR y al integrarlo, con `node tools/reversion.mjs --publicadas`. Compara con `main` de antes del cambio, y corta si falta o cambió alguna entrada, o alguno de sus `version.json`. Así se nota una entrada editada con la huella calculada de nuevo, un corte movido también en `apagado.json`, o una borrada junto con sus archivos, que el validador no puede ver. Para eso alcanza con esta app. `--comprobar` también lo mira, contra `origin/main` (con `--contra <commit>`, contra otro).

#### Si un tramo cambia de id

La entrada se queda con el id de antes, y el tramo nuevo no la usa. No hay que cambiarlo en `reversiones.json`: el avance de cada persona también está guardado con el id de antes, así que con el registro solo no alcanzaría. Para la app es un tramo retirado y otro nuevo.

Lo prueban `tools/reversion.test.mjs` y, en el navegador, `tools/probar-activacion.mjs` (`tools/fixtures/reversion.mjs`).

### La prueba de un tramo con los niveles prendidos

Cada pregunta del banco del verdadero o falso puede decir qué clase pregunta, con su número en el plan del tramo, y un `nivel`:

```json
{ "id": "vf-rec-07", "tipo": "opcion", "clase": 4, "enunciado": "…" }
```

**Con los niveles apagados las dos cosas son optativas y no cambian nada:** el sitio las ignora, y un banco sin `clase` es válido. Si alguna pregunta ya la dice, el validador avisa lo que faltaría para prender los niveles, sin cortar.

Prendidos:

- La prueba sale solo de las preguntas esenciales: las de una clase que no es para profundizar y que no dicen `"nivel": "profundizar"`. En un tramo que es todo para profundizar o que no usa niveles entran las de todas sus clases.
- **De una pregunta sin `clase` no se supone nada:** corta el armado hasta que la diga.
- Cada intento trae, de cada criterio, una pregunta de cada una de sus clases esenciales y el resto al azar. Así las pregunta todas, salga lo que salga.
- Lo que se pide para aprobar es lo mismo: la misma cantidad de preguntas, el mismo puntaje y el mismo mínimo por criterio.
- Que quien estudia muestre u oculte las clases para profundizar no cambia la prueba.

El validador corta, con el motivo, si la prueba no se puede armar así (`erroresDeCobertura`, en `tools/verdadero-falso.mjs`):

- un criterio tiene menos preguntas esenciales que las que sortea cada intento (`por_criterio`, 4 si no dice otra cosa);
- un criterio pregunta por más clases esenciales que las que entran en un intento;
- ninguna pregunta es de una clase esencial que la evaluación cubre;
- la prueba puede preguntar por una clase que `evaluacion.clases` no nombra;
- una pregunta dice una clase que su criterio no nombra, o `"nivel": "esencial"` en una clase para profundizar.

La de un tramo común la mira cada camino que lo usa con los niveles prendidos. El armado del sitio hace la misma comprobación.

Lo prueban `tools/niveles.test.mjs`, `tools/terminado.test.mjs`, `tools/probar-activacion.mjs` y, con los contenidos reales, `tools/probar-combinaciones.mjs` ([ci.md](ci.md#las-combinaciones-de-niveles)).

## Sumar pasos a una clase publicada

A una clase que ya se ve en el sitio se le pueden sumar pasos sin que la pierda quien la había terminado. **La sigue teniendo terminada, con lo que eso habilita. Los pasos nuevos no se dan por hechos:** se ven sin hacer, la página avisa que se sumaron y hacerlos es optativo. A quien no la había terminado le hacen falta, y la página le dice cuáles son.

En el contenido, tres cosas:

- Los pasos nuevos llevan un `id` que no se haya usado, y `"agregado"` con la versión de la clase en la que entran. La versión de la clase sube.
- Los que estaban quedan con su `id`. No se saca ni se renombra ninguno en el mismo cambio.
- El título de un paso nuevo se lee en el aviso: tiene que entenderse solo.

```json
{ "id": "achicar", "tipo": "lectura", "titulo": "Un caso más chico", "archivo": "achicar.md", "agregado": "1.1.0" }
```

Un chequeo con `"agregado"` se ve con su título y la cantidad de preguntas, «Un caso más chico · 3 preguntas», porque el aviso de la clase lo nombra así. Los demás chequeos de un bloque siguen diciendo «3 preguntas sobre el bloque».

**El cambio se registra cuando ya se ve publicado,** en `clases-ampliadas.json`, en la raíz de esta app. Va una sola vez por clase, aunque varios caminos usen el tramo. Como con los tramos, hacen falta dos `version.json` del sitio: el último sin el cambio, **que hay que bajar antes de publicarlo**, y el del primer armado publicado con el cambio. Con el repo de contenido en el commit que dice el segundo:

```bash
node tools/clase-ampliada.mjs ../un_camino/tramos/redes --clase 10 --antes version-antes.json --publicado version.json
```

Con `--en-la-prueba`, si la evaluación del tramo pregunta por lo que enseñan los pasos nuevos: a quien no aprobó la prueba, el aviso le recomienda hacerlos antes de rendirla.

La herramienta lee de Git lo que pedía la clase y no registra nada que no pueda comprobar. Guarda la entrada, con una huella de lo que dice, y una copia de los dos `version.json` en `clases-ampliadas/<ámbito>/<tramo>/<clase>/`: van los tres en el mismo PR. No puede saber si el segundo archivo es el del primer armado publicado: **si no se puede verificar, no se registra.** Hasta que el registro se publica, quien la había terminado la ve sin terminar; no pierde nada de lo guardado, y después vuelve a verla terminada. El validador da error si el registro está mal escrito, si una entrada cambió a mano o no dice lo mismo que sus dos `version.json`, si falta una de las dos cosas, o si no coincide con los pasos de la clase y sus `"agregado"`. Avisa si un `"agregado"` todavía no está registrado.

**Los cambios de una clase se registran en orden, sin saltear ninguno, y cada uno antes de publicar el siguiente.** Mientras hay uno sin registrar, lo que se completa en la página puede quedar con una fecha hasta media hora posterior a la real. Si el siguiente se publica en ese rato, quien acababa de terminar la clase puede volver a verla sin terminar. Si falta el anterior, la herramienta corta, porque después ya no se puede registrar. Si de aquel no se puede verificar cuál fue el primer armado publicado, se sigue con `--sin-el-anterior`: quien terminó la clase antes de ese cambio no la conserva, y el validador lo sigue avisando.

En la revisión de un PR con una entrada nueva, con el clon del contenido al día, esto vuelve a leer de Git lo que pedía la clase en cada commit. No escribe nada, y es lo único que nota si una entrada no dice lo que se pedía:

```bash
node tools/clase-ampliada.mjs ../un_camino/tramos/redes --clase 10 --comprobar
```

**Lo ya publicado lo cuida el CI,** en cada PR y al integrarlo, con `node tools/clase-ampliada.mjs --publicadas`. Compara con `main` de antes del cambio, y corta si falta o cambió alguna entrada o alguno de sus `version.json`. Así se nota una editada con la huella hecha de nuevo, o una borrada con sus archivos, que el validador no puede ver.

**Quién la conserva** (`site/src/lib/clase-terminada.ts`):

- Quien hizo todos los pasos de antes, cada uno con fecha estrictamente anterior a `armado`, la hora en que se armó el primer sitio con el cambio. Justo en ese momento ya no cuenta, y un paso sin fecha tampoco. Se puede haber repartido entre dos dispositivos que se juntaron después.
- Quien completó el último paso en una página que mostraba la clase de antes, también si fue después del cambio, en una pestaña que había quedado abierta. En ese momento la página guarda una marca en `gufa:<ámbito>:<clase>/terminada`: `{ marcas: [{ fecha, version, plan, aca }] }`. `plan` resume qué pasos pedía y `aca` dice cuáles se completaron en esa página desde que se abrió. Cada paso sin fecha de antes del cambio tiene que estar en `aca`.
- Quien completó el último paso mientras el sitio publicado todavía pedía los pasos de antes, con todos los demás ya hechos, en cualquier página o dispositivo. Al guardar la marca, la página trae `/medios/planes.json`, que dice qué pasos pide hoy cada clase, y si son los que mostraba suma `"vigente": true`. No depende del reloj del dispositivo. Vale también si el sitio volvió a los pasos de antes y la terminó en ese momento, aunque hubiera hecho alguno con los nuevos publicados.
- No la conserva quien, después del cambio, la repartió entre dos pestañas viejas, recargó la página entre medio o recibió pasos de otro dispositivo: en ninguna página consta que la haya terminado. Tampoco se guarda una marca por abrir la clase, sincronizar o repasar. Lo hecho sigue hecho, le faltan solo los nuevos, y la página se lo dice: si hizo un paso que va después de uno nuevo sin hacer, fue en una página que no lo tenía. Si los nuevos van todos al final eso no se puede saber, y no hay aviso.
- Si algún paso nuevo figura hecho antes de que existiera, el reloj de ese dispositivo no sirve, y cuentan solo las marcas. No pasa con lo que se completa en una página que ya trae el registro: esa página es posterior a `armado`, así que un reloj que dice antes está atrasado, y el paso queda con la fecha de `armado`. Si la página muestra un paso con `"agregado"` que todavía no está en el registro, el corte no se sabe: el paso queda, como mínimo, con la hora en que se armó esa página más media hora, que es más de lo que dura un armado. Por eso hacer uno de los nuevos no le saca la clase a quien la conserva, ni se la da a quien no la había terminado, tampoco entre que el cambio se publica y se registra.
- Con dos cambios seguidos, vale haber terminado cualquiera de las versiones. Se ofrecen los pasos que se sumaron desde esa. El aviso habla de la prueba del tramo solo si pregunta por todos los que le quedan.

La consulta a `/medios/planes.json` sale una sola vez, al completar el último paso. El archivo es el mismo para todas las clases, así que la dirección no dice cuál es, y no manda nada de lo que se hizo. Como cualquier pedido al mismo sitio, lleva en el `Referer` la página desde la que sale. El paso y la marca se guardan antes de pedirlo: si no hay red, si el sitio tarda más de 10 segundos o si se recarga la página, queda la marca sin `vigente` y no se vuelve a preguntar. Que otros pasos se hayan hecho con ese plan publicado no se guarda, y no alcanza.

**`vigente` tiene que estar publicado bastante antes de la primera ampliación,** o en el mismo despliegue que la marca. Una página abierta desde antes no lo anota, así que quien termina ahí queda sin `vigente`. Si ya estaba, depende de la página: una que conoce la marca lo conserva; una anterior a la marca, al sincronizar, puede sacarlo de la copia del servidor. Por ejemplo, sube solo la marca de su dispositivo, y la vigente del otro sale de esa copia hasta que el otro vuelve a sincronizar.

La marca es parte del avance: viaja con «Llevar mi avance» y se borra al salir. Ningún texto dice que la clase se terminó antes del cambio, porque puede no ser así.

Si el tramo no tiene evaluación y la página de antes lo mostró completo, queda aprobado por [su propia marca](#prender-los-niveles-de-un-camino), aunque a esta clase le falten los pasos nuevos.

Si después el tramo suma una clase o amplía su evaluación, ese registro ya pide los pasos nuevos. A quien conservaba la clase no le hacen falta para recuperar el tramo: alcanza con los que la clase pedía cuando la terminó, todos con fecha de antes de ese registro.

En la clase, un paso hecho queda a la vista aunque antes haya uno sin hacer. «Seguir» no saltea uno que hay que contestar, y desde uno hecho lleva al que falta, también si está antes.

Límites: la fecha de un paso es la del dispositivo, así que con un reloj atrasado puede conservarla quien terminó después, y con uno adelantado puede no conservarla quien terminó antes, si no consta que el plan era el vigente. Cuando se publica un cambio, Cloudflare tarda unos segundos en servirlo en todos lados: en ese rato, el plan vigente es el que contesta el servidor que atiende a cada persona. Y una pestaña abierta con una versión del sitio anterior a esta función no guarda la marca: **esta función tiene que estar publicada antes que el primer contenido que sume pasos.**

Lo prueban `tools/clase-terminada.test.mjs`, `tools/clase-ampliada.test.mjs` y, en el navegador, `tools/probar-clase-terminada.mjs`.

## Desafíos: con pruebas o con un asistente

`validacion`, en `desafio.json`, dice cómo se comprueba un desafío. Si falta, es `"pruebas"`: trae `entorno/`, `pruebas/`, `solucion/`, `trampas/` y `rubrica.md`, como siempre. Con `"agente"` no hay pruebas automáticas: quien estudia pega un texto en su asistente o compara por su cuenta. No se adivina por los archivos, así a uno de pruebas incompleto le siguen faltando. En la interfaz se dice siempre «asistente».

La página muestra la consigna con sus archivos, «Compará tu solución» plegado, el texto para copiar (optativo: el asistente da pistas y no decide si lo lograste), las preguntas y «Lo logré». Los archivos de trabajo se bajan del sitio, desde «Archivos de trabajo» y desde los enlaces de la consigna, también sin JavaScript. El sitio no manda nada a ningún asistente. Estos desafíos no entran en «Desafíos para practicar: X de N», y Explorar busca solo en la consigna.

«Lo logré» lo decide quien estudia, y no cambia si el tramo está aprobado, si está en curso ni la actividad. Cada marca y cada desmarcado se guarda en su clave, `gufa:<ámbito>:<tramo>/logrado:<número>:<fecha>`, con `si` o `no`, y vale la más nueva (`site/src/lib/logrado.ts`). Viaja con «Llevar mi avance» y se borra al salir. Una versión vieja del sitio no la conoce, y por eso no la puede pisar.

```json
{
  "id": "contar/desafio-01", "titulo": "Contar los registros de un taller", "version": "1.0.0", "estado": "borrador",
  "validacion": "agente", "archivos": ["registros.csv"],
  "clases": ["contar/01"], "objetivos": ["Contar los renglones de varios archivos"], "minutos": 30
}
```

| Archivo | Obligatorio | Qué es |
|---|---|---|
| `consigna.md` | Sí | Qué hay que hacer. Puede enlazar a archivos del repo, que tienen que existir |
| `validador.md` | Sí | El texto para pegar en el asistente. Se copia como está, sin las [marcas de niveles](#instrucciones-que-cambian-con-los-niveles): no lleva imágenes ni enlaces relativos, y tiene hasta 25.000 caracteres |
| `comparar.md` | Sí | Los resultados y la solución, para comprobarse sin asistente |
| `autoevaluacion.json` | No | De una a cinco preguntas de opción |
| Los de `archivos` | No | Los archivos de trabajo, sueltos en la carpeta. Se nombran todos, salvo las imágenes de los textos. Se llaman con letras sin acento, números, puntos y guiones. Si uno tiene par en inglés (`papeles.en.txt`), va al lado y no se nombra: la página en inglés muestra y enlaza ese |

Los de `archivos` y sus pares se publican en `/medios/desafios/<ámbito>/<tramo>/<número>/<archivo>`, con los mismos bytes y su nombre; los demás archivos de la carpeta, no. Salen siempre como descarga, sin decir qué son (`site/public/_headers`): ningún navegador los abre ni los corre. Pesan hasta 5 MB cada uno, y no puede ser un enlace simbólico, ni estar en una carpeta que lo sea, ni ser una página `.html`.

`red`, `semillas_ci`, `escrita` y `pruebas` son de los desafíos con pruebas: con un asistente dan error, como sus carpetas. `archivos` es solo de los que van con asistente.

Los tres textos, las preguntas y `desafio.json` se traducen como el resto ([idiomas.md](idiomas.md)). Lo que falta, está incompleto o quedó viejo es un aviso mientras el desafío es un borrador, y un error cuando su `estado` es `publicada`. Si las preguntas están en los dos idiomas, los ids tienen que ser exactamente los mismos, en cualquier orden: uno que falta o que no es del original es un error, también en un borrador. Las reglas están en `tools/desafios.mjs`. Las prueban `tools/desafios.test.mjs` y, en el navegador, `tools/probar-asistente.mjs`.

## Los textos de un renglón

La pregunta previa, las opciones de un chequeo, los títulos de los pasos, la pista, el «para qué» de un recurso y de la bibliografía, los objetivos, las tres preguntas, y el proyecto y la evaluación sin IA de un tramo, con sus párrafos para los niveles, llevan formato en el renglón: código entre comillas invertidas, *cursiva* y **negrita** con asteriscos, y fórmulas. No llevan HTML ni enlaces, porque muchos van adentro de un botón, un enlace o un título: `<b>`, `<PID>` y `&amp;` se leen como están escritos, y de `[texto](dirección)` queda el texto. Los asteriscos pegados a una palabra o a un número (`256*1024*1024`) y los guiones bajos quedan igual, y también las barras y las entidades (`C:\*.txt`, `&#39;`), salvo `\$`, que es un signo de pesos. Lo tachado va con dos tildes (`~~así~~`). Es `site/src/lib/en-linea.ts`; lo que se guarda y las huellas de las traducciones salen del texto original.

## Los demás textos de un JSON

Los convierte `site/src/lib/datos-md.ts`, según el campo:

- **Markdown completo**, con párrafos, listas, tablas, código y enlaces: el enunciado, la explicación y la respuesta modelo de un chequeo; la explicación de una afirmación de verdadero o falso; la explicación y la respuesta modelo de una cápsula; y el enunciado y la explicación de las preguntas de un desafío con asistente.
- **Formato en una línea**, con enlaces y sin párrafos ni listas: el enunciado de una afirmación de verdadero o falso, el de una cápsula y las opciones de las preguntas de un desafío con asistente.
- **Formato en una línea, sin enlaces**: las opciones de una cápsula, porque van adentro de un botón de opción. De `[texto](dirección)` queda el texto.

En los tres casos valen `_cursiva_`, `__negrita__`, `~tachado~` y `\*`, y el HTML se lee como está escrito: `<reforzada>`, `&lt;`. Las opciones del verdadero o falso (`Verdadero`, `Falso`, `No sé`) no llevan formato: se muestran tal cual. En los archivos `.md` (lecturas, consignas) el HTML sigue andando.

## Direcciones viejas

Las páginas de antes siguen andando: el build arma una página que redirige (sin servidor) desde cada `/<camino>/materias/<tramo>/…` a `/<camino>/tramos/<tramo>/…`, en todos los idiomas (`/en/…`), para el tramo, sus clases, sus desafíos, su evaluación y su prueba. Las de antes de que hubiera varios caminos (`/materias/…`, `/correlatividades/`) van al primer camino que tiene ese tramo. La página redirige con un script que conserva el `#paso` y la query de la dirección vieja (`location.replace`), y deja un meta refresh de respaldo para quien no tiene JavaScript. En Cloudflare hay además un 301 antes de esas páginas ([cloudflare.md](cloudflare.md)): el de `/<camino>/materias/…` lo hace el Worker (`deploy/sitio.mjs`), y el de las otras, `site/dist/_redirects`, que escribe el build con una línea por dirección, con y sin la barra del final. Caddy no los lee y sirve las páginas, que redirigen con el script: para un 301 real en momo hay que sumar esas reglas a `deploy/Caddyfile` (un `redir <vieja> <nueva> permanent` por línea de `_redirects`, y uno para `/<camino>/materias/…`); todavía no está hecho. Todo sale de `redirecciones()` en `site/astro.config.mjs`, y el sitemap no las lista.

## Los nombres en la interfaz

Los textos del sitio dicen camino y tramo. En inglés, *path* y *stage*: están en `terminos` de `site/src/textos/en.json`, y los textos los usan como `{{camino}}`, `{{caminos}}`, `{{tramo}}`, `{{tramos}}` (con mayúscula, `{{Tramo}}`), así que cambiarlos es cambiar esas cuatro palabras.
