# Cursos en cápsulas

Un curso en cápsulas es otra forma de material, al lado de los caminos: una idea por día, que se lee en 2 o 3 minutos, con una o dos preguntas de memoria al final. En el sitio se lee como un mazo de tarjetas de una pantalla cada una, de arriba abajo, y de cada cápsula leída vuelve una pregunta de repaso a los días que diga el curso, mezclada con las nuevas.

Un curso puede vivir en su propio repo y sumarse nombrándolo en `caminos.json`; la app no tiene nada de ningún curso escrito en el código. El primero es [pathsto/capsulas-pensamiento](https://github.com/pathsto/capsulas-pensamiento).

## Atajos

Un atajo es un curso corto. Varios pueden compartir un repo como [pathsto/atajos](https://github.com/pathsto/atajos), configurado una sola vez en `atajos` de `caminos.json`. Para sumar uno, agregá una carpeta en `atajos/<id>/` con los mismos archivos de un curso que se detallan abajo. Por ejemplo, `atajos/mi-tema/capsulas.json`, `atajos/mi-tema/INICIO.md`, `atajos/mi-tema/recursos.json` y `atajos/mi-tema/unidades/…`, con las traducciones al lado (`capsulas.en.json`, `INICIO.en.md`, etc.). En el plan poné `"repo": "pathsto/atajos"` y un `id` estable y único entre caminos, bases, cursos y atajos. El plan y las cápsulas usan los mismos esquemas y el mismo validador que un curso.

La app descubre las carpetas visibles de `atajos/` con `capsulas.json`. El id del plan coincide con el nombre de la carpeta. El índice `atajos.json` de la raíz da el orden y el estado (`borrador` o `publicado`). Una carpeta nueva sin entrada aparece al final como borrador. Para pasar la validación del repo de contenido, agregá la entrada y su traducción en `atajos.en.json`. Los títulos del sitio salen de los planes en cada idioma. Los enlaces de `INICIO.md` a los textos, preguntas y recursos se abren en las tarjetas y fuentes del sitio. El índice está en `/atajos/` y `/en/atajos/`. Cada atajo usa `/atajos/<id>/` con las mismas páginas de unidad, repaso y preguntas del curso. Si todavía no hay ninguno, queda el índice vacío y la portada oculta el enlace.

Desde la app, para validar un atajo o armar el sitio con la colección completa y el camino de ejemplo:

```sh
npm run validar -- ../atajos/atajos/mi-tema
CONTENT_DIR=tools/ejemplo BASES=tools/ejemplo-base ATAJOS=../atajos npm run build -w site
```

También puede vivir un solo atajo en un repo con `capsulas.json` en la raíz. El nombre del clon puede diferir del `id`. Su entrada en `atajos` de `caminos.json` se agrega cuando el contenido está en `main`. Las cápsulas pendientes de publicación lo marcan como borrador. Los enlaces relativos de la presentación a guías Markdown y carpetas del proyecto abren esos materiales en GitHub. En la presentación se admite Markdown y se omite el HTML sin procesar.

Para probar ambos formatos sin cambiar la configuración, usá `ATAJOS=../atajos,../curso-corto,../otro-curso`. La variable reemplaza la lista configurada. Vacía omite los atajos. Con caminos sueltos y sin esa variable se omiten también.

Para que el sitio se rearme al publicar, el repo tiene que avisar cuando un push a `main` pasa sus validaciones. `pathsto/atajos` ya lo hace. Qué usa cada repo y cómo dar de alta uno nuevo está en [Cloudflare](cloudflare.md#dar-de-alta-un-repo-nuevo).

### Lectura continua por unidad (piloto de atajos)

Para ofrecer un caso resuelto y practicar en la misma página, agregá `lecciones.json` al lado del `capsulas.json` del atajo, tanto en un repo individual como en `atajos/<id>/` de una colección. El archivo es opcional y único para ambos idiomas. El sitio solo lo consulta para los atajos. Si existe, la portada, el índice y el plan muestran la cantidad de partes sin estimar la duración del atajo. Los minutos de cada ficha se siguen mostrando en las unidades que conservan el mazo. Mantené fuera del archivo la introducción y las demás unidades que quieras seguir mostrando como mazo.

```json
{
  "contar": {
    "01": { "lectura": "caso.md" },
    "02": { "practica": "hacer/reto.md", "solucion": "hacer/comparar.md" }
  }
}
```

- Cada nivel es un objeto no vacío. La primera clave es el id de una unidad del plan. La segunda es el número de una cápsula escrita de esa unidad, con dos cifras. Una sola entrada activa la vista continua para toda la unidad.
- Las únicas propiedades admitidas son `lectura`, que reemplaza todo el texto breve, y el par inseparable `practica` y `solucion`. Podés usar las tres juntas. Conservá el `texto.md` y el `capsula.json` originales, sujetos a sus límites habituales. Las cápsulas sin lectura nueva conservan el texto. Se mantienen todas las preguntas y fuentes.
- Cada ruta identifica un archivo Markdown completo y distinto, relativo a la carpeta del plan. Usá `/` entre componentes, letras ASCII, números, guion y guion bajo. Se permiten puntos después del primer carácter de cada componente. Terminá en `.md` y omití el sufijo de traducción. Se rechazan rutas absolutas, segmentos `.` y `..`, enlaces simbólicos incluso en directorios y traducciones, protocolos, consultas y fragmentos. No hay regiones ni marcadores. Cada archivo necesita su par `.en.md` con huella ([idiomas](idiomas.md)).
- Escribí Markdown sin HTML crudo, comentarios ni imágenes. Usá `#` para el primer subtítulo del caso (se muestra como `h3`) y bloques de código para ejemplos. Las comparaciones `==` se conservan. Los archivos nuevos no interpretan las marcas del mazo. El sitio no ejecuta los ejemplos.
- Los enlaces llevan texto y admiten `#c-NN`, `#c-NN-practica` si existe, y `#cap-fin`. También podés enlazar archivos locales desde el Markdown que los menciona, por ejemplo `[Probar](hacer/reto.md)`. Las lecturas y prácticas declaradas llevan a la sección del sitio. Otros archivos existentes llevan a GitHub en la rama `main` del repo del plan. No se admiten enlaces a soluciones declaradas (el sitio les pone `#c-NN-solucion` para su propio índice), carpetas, URL externas ni sufijos de consulta o fragmento en rutas de archivo. Reservá las fuentes externas para `recursos.json`.
- Proponé una variante del ejemplo que se pueda intentar mentalmente o por cuenta propia. Dejá la explicación del resultado en la solución. El plegable «Ya lo intenté, ver solución» funciona también sin JavaScript. El intento es voluntario y la solución ya está en el HTML. La práctica no recoge respuestas, no cambia el avance ni agrega preguntas al repaso. El avance anterior sigue vigente.
- Para comprobar la transferencia, pedí que apliquen la misma regla en una situación nueva. Por ejemplo, después de contar etiquetas rojas o grandes, preguntá por paquetes frágiles o pesados. Incluí casos que cumplan una condición, ambas o ninguna. En la devolución explicá por qué el «o» inclusivo admite el paquete que cumple ambas y por qué cuenta una sola vez. Conservá el razonamiento y el orden de las opciones al traducir.
- El índice de la unidad, el plan y los enlaces «Seguir» salen de estas declaraciones: una parte muestra práctica y solución solo si las tiene. No repitas el índice de partes en `INICIO.md`: una lista que solo enlaza las cápsulas del plan se omite, junto con su título, porque el plan ya la muestra.
- Revisá las indicaciones y los tiempos de la presentación. El límite de la página incluye las soluciones plegadas (176 KB sin comprimir y 32 KB de marco). Si el caso es largo, enlazá anexos y conservá el razonamiento en la página.

Probá el ejemplo bilingüe desde la raíz de la app con Node y Chromium de Playwright disponibles.

```sh
npm run validar -- tools/fixtures/atajo
npm run traducir -- tools/fixtures/atajo --todo
CONTENT_DIR=tools/ejemplo BASES=tools/ejemplo-base CAPSULAS=tools/ejemplo-capsulas ATAJOS=tools/fixtures/atajo npm run build -w site
npm run peso
npm run probar:navegador
```

## El repo de un curso

```
capsulas.json                                   el plan: unidades y cápsulas en orden
INICIO.md                                       la presentación, arriba del programa
recursos.json                                   la bibliografía, con la forma de siempre (schemas/recursos.schema.json)
unidades/<NN>-<unidad>/<NN>-<nombre>/capsula.json   título, versión, estado, minutos, fuentes, preguntas y repaso
unidades/<NN>-<unidad>/<NN>-<nombre>/texto.md       el texto, partido en secciones «##», que son las tarjetas
```

Cada archivo puede tener su traducción al lado (`capsulas.en.json`, `texto.en.md`), con la huella del original, como en los caminos ([idiomas.md](idiomas.md)).

### capsulas.json

```json
{
  "id": "pensamiento-critico",
  "titulo": "Pensamiento crítico en cápsulas",
  "version": "0.2.0",
  "repo": "pathsto/capsulas-pensamiento",
  "idiomas": ["es", "en"],
  "licencia": "CC-BY-SA-4.0",
  "repaso": [1, 3, 7, 21],
  "unidades": [
    {
      "id": "argumentos", "numero": 1, "titulo": "Argumentos",
      "capsulas": [
        { "numero": 1, "titulo": "Qué es un argumento", "carpeta": "01-que-es-un-argumento" },
        { "numero": 7, "tipo": "integracion", "titulo": "Integración: los tapones de la cancha" }
      ]
    }
  ]
}
```

- `id` va en las direcciones (`/capsulas/<id>/`) y en el avance: no se cambia.
- `repaso`: a cuántos días de leer una cápsula vuelve una de sus preguntas. Por defecto, 1, 3, 7 y 21.
- Los ids de unidad `repaso` y `preguntas` están reservados: son direcciones del curso.
- Una cápsula con `carpeta` está escrita; sin `carpeta`, está planeada y el sitio la lista como «en preparación».
- `tipo: "integracion"` marca una pieza de integración: un caso que junta las ideas de la unidad, más larga y con hasta cuatro preguntas.

Esquemas: `schemas/capsulas.schema.json` y `schemas/capsula.schema.json`. Las preguntas tienen la misma forma que las de las autoevaluaciones de una clase (`opcion` con `opciones` y `correcta`, o `abierta` con `respuesta_modelo`, y las dos con `explicacion`).

En `capsula.json`, `preguntas` son las que se contestan al leer, y `repaso` (opcional, de una a cuatro) las que solo aparecen en los repasos, días después; si no hay, el repaso usa las de `preguntas`. Así el repaso no repite lo que se acaba de contestar.

### Las tarjetas

El texto se corta en tarjetas al armar el sitio (`partesDe` en `tools/capsulas.mjs`): lo que va antes del primer `##` es la primera tarjeta, con el título de la cápsula, y cada sección `##` es otra, con su título. Después va una tarjeta por pregunta. Cada tarjeta tiene que entrar en una pantalla de celular (390 × 844), así que el validador pone un tope de palabras por tarjeta.

Sin marcar nada, el texto se lee igual: la primera tarjeta es la portada y las demás, ideas. Quien escribe puede marcar más, siempre en Markdown común:

| Tipo | Cómo se marca | Cómo se ve |
|---|---|---|
| Portada | la primera tarjeta, siempre | el número de la cápsula grande, el dibujo de la unidad, el título y el comienzo del texto, sobre el fondo teñido de la unidad |
| Idea | una sección sin marca | el título grande y el texto, con la frase clave resaltada |
| Ejemplo | `## Dos ejemplos {ejemplo}` | la escena en un recuadro, con el rótulo «Ejemplo» |
| Diálogo | `## El chat del barrio {dialogo}` | un globo por cada párrafo `**Nombre:** lo que dice` (también citado con `>`), uno de cada lado; con un solo globo se rotula «Mensaje» en vez de «Diálogo» |
| Para llevarte | `## Para llevarte {llevarte}`, la última sección | una o dos frases grandes sobre el acento lleno de la unidad; ahí va «Ya leí, preguntame» |
| Pregunta y devolución | las de `capsula.json` | una tarjeta por pregunta; la devolución, en una franja verde o roja con su marca |
| Integración | `tipo: "integracion"` en el plan | la portada con la franja amarilla y el dibujo de la pieza |

Además, dentro de cualquier tarjeta:

- **La frase clave** va entre `==` y `==` (`es ==un conjunto de afirmaciones donde…==`): se ve con un resaltador del color de la unidad. Puede tener negritas o enlaces adentro. Una por cápsula, en la definición, alcanza.
- **Un diagrama** de premisas y conclusión, o de «si… entonces», es un bloque de código con su nombre. Las líneas antes de `---` son las premisas (de una a cuatro) o el «si»; la de después, la conclusión o el «entonces». El sitio lo dibuja con cajas y una flecha, en HTML y CSS, sin imágenes; los rótulos («Por lo tanto», «Si», «entonces») salen de los textos de la interfaz, en el idioma de la página. Sus palabras cuentan para el tope de la tarjeta.

  ````md
  ```argumento
  Va a llover toda la tarde.
  La bicisenda se inunda cuando llueve.
  ---
  No vengas en bici mañana.
  ```

  ```condicional
  el lavarropas está desenchufado
  ---
  no arranca
  ```
  ````

Las marcas `{tipo}` no se ven: el título queda sin ellas. La traducción lleva las mismas marcas en las mismas secciones.

### Un caso en cuatro pasos (piloto)

Una cápsula puede traer `comparacion.json` al lado de `capsula.json`, con su `comparacion.en.json`. En las tarjetas toma el lugar de la sección de `texto.md` con su mismo `titulo` (si no hay ninguna, va antes de la última); en una lectura continua, después de la lectura. Va de a un paso, con Anterior y Siguiente (en el último, «Volver al paso 1»): lo que se pide y el estado inicial, lo que dice y lo que hace el agente, el estado esperado frente al real, y el veredicto. Desde el tercer paso, un control cambia entre los dos resultados: la respuesta del agente queda igual y cambian lo que hizo, el estado real y el veredicto.

- **Los textos** salen todos del archivo y aceptan Markdown de una línea. `rotulos` reemplaza los de la interfaz («Esperado», «Real») y `textos` suma una frase arriba de un paso. El esquema es `schemas/comparacion.schema.json` y hay un ejemplo en `tools/fixtures/comparacion/`.
- **Si pasa o no pasa** no se escribe: sale de comparar `esperado.estado` con el `real.estado` de cada resultado. Tiene que coincidir en uno solo, y en el mismo en cada idioma.
- **`codigo`**, opcional, es el chequeo en Python, plegado. `{esperado}`, `{real}` y `{pasa}` se completan con el resultado elegido.
- **`tarjeta`**, opcional en un resultado, es el título de una tarjeta de `texto.md` que lo explica: se lee junto al veredicto cuando se elige ese resultado (y en la tabla), y deja de ser una tarjeta aparte.
- **`variacion`**, opcional, suma a una pregunta abierta de la cápsula uno o dos resultados (`resultados`) con el mismo mensaje, cada uno con sus dos estados y su veredicto. No se ve nada hasta contestar. Las devoluciones salen de la `explicacion` de esa pregunta, una por renglón (`- **Si elegiste…:** …`), y se eligen después de contestar; el resto de la explicación queda debajo.
- **Sin JS** se ven los cuatro pasos y los dos resultados en una tabla, que con JS queda plegada abajo.

Los tres primeros pasos ocupan lo mismo, así los botones no se corren; el cuarto crece para abajo, con el veredicto después del control, que queda quieto al cambiar de resultado. En una tarjeta, el caso arranca siempre a la misma altura y «Ya leí, preguntame» queda al pie.

El control y los pasos no guardan nada. Lo prueba `tools/probar-comparacion.mjs`.

### Lectura libre (piloto)

`LECTURA_LIBRE=<id>[,<id>…]`, al armar el sitio, saca en esos cursos el encaje de a una tarjeta: la página se mueve solo cuando la mueve la persona, y el texto se pliega recién con «Ya leí, preguntame». En pantallas angostas el código corta el renglón y las tablas se acomodan al ancho. La portada de cada cápsula dice «2 min de lectura» en lugar de «2 min». Sin la variable no cambia nada.

Para una prueba privada, `node tools/enlaces-prueba.mjs <sitio armado> <carpeta del curso> <dueño/repo>` cambia después los enlaces a archivos de ese repo en `main` por una copia local (`/prueba/<repo>/…`); los que no tienen copia quedan sin enlace, con el aviso «fuera de la prueba».

### El color y el dibujo de cada unidad

En `capsulas.json`, cada unidad puede decir su `color` (`azul`, `verde`, `coral`, `violeta` o `ambar`) y su `icono`, el dibujo de la portada de sus cápsulas (`balanza`, `flechas`, `alerta`, `lupa`, `bombilla` o `brujula`). Si no dicen, van por el número de la unidad, en ese orden: la 1 azul con la balanza, la 2 verde con las flechas, la 3 coral con la alerta. El esquema acepta solo esos valores, que son los que el sitio sabe dibujar.

Cada color trae su acento (`--u`), el fondo teñido de la portada (`--u-fondo`), el resaltado de la frase clave (`--u-marca`) y el texto sobre el acento lleno (`--sobre-u`), en claro y en oscuro (`site/src/styles/capsulas.css`, `.cap-u-<color>`). En oscuro el fondo de la portada es la caja gris de todo el sitio (`--panel`), igual para los cinco: el color lo llevan el número, las marcas y el resaltado. Todos llegan a 4,5:1 o más:

| Color | Acento sobre el fondo, claro / oscuro | Acento sobre su fondo teñido | Texto sobre el acento |
|---|---:|---:|---:|
| azul | 7,2 / 8,3 | 6,4 / 6,4 | 7,2 / 8,3 |
| verde | 6,4 / 10,2 | 5,6 / 7,9 | 6,4 / 10,2 |
| coral | 5,7 / 8,9 | 5,0 / 6,9 | 5,7 / 8,9 |
| violeta | 6,8 / 9,0 | 5,9 / 7,0 | 6,8 / 9,0 |
| ámbar | 6,4 / 10,9 | 5,7 / 8,5 | 6,4 / 10,9 |

`npm run probar:navegador` lo vuelve a medir en cada unidad armada, en claro y en oscuro.

## Qué controla el validador

`npm run validar -- <carpeta>` reconoce un curso por su `capsulas.json` (`validarCapsulas` en `tools/capsulas.mjs`). Son errores:

- que un JSON no cumpla su esquema, o que el `id` del curso esté reservado (`capsulas`, `en`, …);
- unidades con ids repetidos o números que no van en orden; cápsulas con números que no van en orden;
- una `carpeta` que no empieza con el número de la cápsula, o que no existe; una carpeta en `unidades/` que el plan no nombra;
- un `capsula.json` cuyo `id` no es `<unidad>/<NN>`;
- un `texto.md` de más de 450 palabras (900 en una integración), o una tarjeta de texto de más de 120;
- una marca de tarjeta que no existe (`{escena}`), un cierre `{llevarte}` que no es la última tarjeta o que hay dos, una frase clave que abre `==` y no cierra, un diagrama sin `---` o con más premisas o conclusiones de las que entran (también en la traducción);
- más de dos preguntas (cuatro en una integración), ids repetidos (entre `preguntas` y `repaso` juntas), una `correcta` fuera de las opciones, un id que empieza con `repaso-` (ese prefijo es del repaso) o un id tan largo que la clave del repaso pasaría de 64 caracteres;
- una unidad con id `repaso` o `preguntas`;
- una fuente que nombra un recurso que no está en `recursos.json`, o el mismo recurso dos veces;
- imágenes, fórmulas o diagramas mal armados ([medios.md](medios.md)).

Y avisos: más de tres tarjetas de texto en una cápsula (el cierre «para llevarte» no cuenta); un diálogo sin ningún párrafo `**Nombre:** …`; una traducción con tarjetas de otro tipo que las del original; una opción correcta mucho más larga que las otras (más de 1,5 veces el largo promedio), porque se adivina por la forma; en una unidad con cuatro o más preguntas de opción, la correcta en la misma posición en más de la mitad; falta `INICIO.md`, el título de una cápsula no coincide con el del plan, una cápsula de más de 3 minutos, un texto sin secciones o con título propio, una cápsula que no está publicada, un recurso que nadie revisó, el ritmo (más de siete cápsulas, o menos de cinco, entre dos integraciones), los enlaces a Wikipedia que no llevan a un artículo en el idioma del archivo, y las traducciones que faltan o quedaron viejas. Una traducción que pasa el tope de palabras (del texto, o de una tarjeta hasta 130) es un aviso, no un error: el inglés suele quedar algo más largo o más corto.

El build no se arma si un curso de `caminos.json` falta o no es válido.

## Las páginas

| Página | Dirección |
|---|---|
| Inicio del curso: presentación (`INICIO.md`), botón para empezar o seguir, y el programa por unidades | `/capsulas/<curso>/` |
| Una unidad en mazo o, en atajos optados, en lectura continua | `/capsulas/<curso>/<unidad>/` |
| Los repasos del día, solos | `/capsulas/<curso>/repaso/` |
| Las preguntas de todo el curso, para el repaso | `/capsulas/<curso>/preguntas.json` |

En inglés, con `/en/` adelante. La portada del sitio tiene una sección «Cursos en cápsulas» con una tarjeta por curso.

En el modo de tarjetas, la página de una unidad es una lista ordenada (`ol.cap-mazo`) con una entrada por cápsula escrita, y cada cápsula es una serie de tarjetas (`section.cap-tarjeta`, con su tipo en `cap-t-<tipo>`): las de texto y una por pregunta. Adentro de cada tarjeta, un panel (`.cap-panel`) lleva arriba la barra de la cápsula, un segmento por tarjeta lleno hasta la que se ve y «2/5» (el lector de pantalla lee «Tarjeta 2 de 5»), y lo demás centrado en el alto que queda. En celu el fondo de cada tipo va de borde a borde; en compu cada tarjeta es una diapositiva: el panel redondeado, del alto de la pantalla. Los dibujos (íconos de 24 y los de la portada, en el trazo de las ilustraciones del sitio) están una sola vez por página, como símbolos (`site/src/components/CapsulasDibujos.astro`), y toman el color de la unidad. Cada tarjeta mide una pantalla menos la línea fija de arriba (`100dvh`), y la página usa `scroll-snap-type: y mandatory` con `scroll-snap-stop: always`, así que cada deslizada deja una tarjeta entera. Como Chromium no respeta `scroll-snap-stop` con la rueda o el trackpad, el script limita un gesto a una tarjeta: al terminar el desplazamiento (`scrollend`), si un gesto pasó de largo, vuelve a la siguiente de la que salió. Si alguna tarjeta no entra en la pantalla (letra al doble, zoom de 200 %, o una pantalla de menos de 30rem de alto), el encaje pasa a `proximity` (`html[data-snap-libre]`) y no se corrige ningún gesto, para que se pueda leer la tarjeta entera. En pantallas bajas (360 × 740, o con la barra del navegador a la vista) la tarjeta contestada se compacta: en una de opción no se repite la correcta (ya está marcada), las opciones que no eran ni la correcta ni la elegida se achican y el pie va en una línea; si igual no entra, al terminar la cápsula «Siguiente» se trae a la vista. Arriba queda fija una línea con el curso, la unidad, en qué tarjeta estás y el avance (`nav.cap-hilo`, con un `<progress>`). La última tarjeta de texto tiene el botón «Ya leí, preguntame»; la última pregunta, las fuentes plegadas y un link a la siguiente cápsula, que aparece recién al contestar. La última cápsula lleva a la unidad que sigue o, si no está escrita, lista lo que viene.

- **Leer y después contestar:** al tocar «Ya leí, preguntame», o al pararse en la primera pregunta después de haberse parado en la última tarjeta de texto, las tarjetas de texto de esa cápsula se pliegan (con una nota que lo dice) y quedan solo las preguntas: se contestan de memoria. Contestadas todas, el texto vuelve a abrirse. Lo que se cruza sin parar (un gesto fuerte, la tecla Fin) no pliega nada: nunca se saltea texto sin leer. «Parar» es el fin del desplazamiento (`scrollend`, o 150 ms sin desplazarse donde no existe).
- **Las preguntas:** una de opción se comprueba y dice enseguida si está bien, con la explicación; una abierta muestra la respuesta modelo y quien contesta se autoevalúa («La sabía» o «No del todo»). Al contestar, el foco va a la devolución.
- **Teclado y lector de pantalla:** la página tiene su `h1`; las preguntas son formularios con `fieldset` y `legend`, la devolución está en una región `role="status"`, cada tarjeta de preguntas es una región con nombre («De memoria: <cápsula>»), y Tab recorre todo en orden. El link «Siguiente» lleva el foco a la próxima cápsula.
- **Sin JavaScript** las cápsulas se leen igual, el texto y las preguntas una debajo de otra, sin el botón ni el plegado, y cada respuesta está en un `<details>` que se abre a mano. El script solo agrega el plegado, la corrección, el avance, el repaso y el retomar.
- **Transiciones:** al llegar a una tarjeta, lo que tiene adentro sube y aparece de a un elemento siguiendo el desplazamiento, y la frase clave se pinta como con un resaltador (`animation-timeline: view()`, solo CSS; donde el navegador no lo tiene, se ve quieto). Terminan antes de que la tarjeta quede entera a la vista. Al contestar, la devolución aparece y la opción correcta late. Con `prefers-reduced-motion` no hay ninguna.
- **Celu primero:** en compu, la misma columna centrada, con cada tarjeta como un panel. Usa las fuentes y variables del estilo Taller ([diseno.md](diseno.md)); el CSS está en `site/src/styles/capsulas.css`. `npm run probar:navegador` revisa en 390 × 844 que cada tarjeta entre, antes y después de contestar, y que un gesto fuerte avance una sola; que ni un gesto fuerte ni la tecla Fin plieguen texto sin leer; que en 360 × 740 las contestadas entren y que en 360 × 684 «Siguiente» quede a la vista; y, en claro y en oscuro, que cada cápsula abra con su portada, que la barra de cada tarjeta diga en cuál estás, que no queden marcas a la vista (diagramas sin dibujar, `==`, `{tipo}`), el contraste del color de la unidad y que con `prefers-reduced-motion` no haya animaciones.

El texto de cada cápsula se arma al construir el sitio; en el navegador solo corre `site/src/lib/capsulas-cliente.ts`, sin librerías.

## El avance

Cada cápsula guarda su avance como si fuera una clase de un camino, con la misma API y la misma tabla, así que **no hace falta ninguna migración**:

Todo queda en el navegador, en `gufa:<curso>:<unidad>/<NN>` de localStorage, con la misma forma que el avance de una clase (`completos`, `fechas`, `entregas`, `autoev`) más `repasos`: cuándo se contestó cada repaso.

| En el avance de una clase | En un curso en cápsulas |
|---|---|
| el ámbito (camino o base) | el `id` del curso |
| la clase | `<unidad>/<NN>`, por ejemplo `argumentos/03` |
| paso | uno solo, `leida`, que se completa al contestar todas las preguntas de la cápsula |
| autoevaluaciones | cada respuesta |
| respuestas de repaso | autoevaluaciones con pregunta `repaso-<días>-<intento>-<id>`, por ejemplo `repaso-3-1-detectar` (el intento cuenta las veces que volvió ese repaso por haberse errado) |

Con una llave de «Llevar mi avance», viaja cifrado como el resto ([llevar-avance.md](llevar-avance.md)). Sin llave, la página avisa que el avance queda en este navegador y lleva a guardarlo, en Mi avance (`/mi-avance/#guardar`). Mi avance todavía no muestra los cursos en cápsulas; el avance de un curso se ve en su inicio («n de m leídas» y las ✓).

En un atajo se guarda además dónde quedó la lectura, en `gufa-lugar-<curso>` (`{id, seccion}`, `site/src/lib/lugar.ts`). Sirve solo para «Seguí por acá» en el plan: no cuenta como leído y, como la clave va sin «:», no viaja con la llave. Releer una parte ya leída no lo cambia. Una parte ya leída no se propone: se pasa a la primera que falta.

## El repaso

La lógica está en `site/src/lib/capsulas-repaso.ts`, sin DOM, y la prueba `tools/capsulas.test.mjs`.

- Una cápsula se da por leída el día en que se contestaron todas sus preguntas.
- A los días de `repaso` (por defecto 1, 3, 7 y 21), vuelve una pregunta de su lista `repaso` (o, si no tiene, de `preguntas`). La pregunta va rotando de un repaso al siguiente.
- Si pasaron varios de esos días sin entrar, vuelve una sola vez, la del último día que pasó: no se acumulan.
- Si el último intento de un repaso se erró (o se marcó «No del todo») y no fue hoy, la misma pregunta vuelve al día siguiente, con el intento siguiente en la clave, hasta acertarla.
- A lo sumo un repaso por cápsula por día.
- Los repasos se intercalan en el mazo de la unidad que se está leyendo, uno antes de cada cápsula nueva desde donde se retoma; los que sobran van antes de la tarjeta final. Así lo viejo vuelve mezclado con lo nuevo.
- Con todo leído, los repasos de todo el curso están en `/capsulas/<curso>/repaso/`, solos. El inicio del curso dice «Hoy tenés n para repasar» y lleva ahí; sin repasos pendientes, la página lo dice y vuelve al curso.
- El archivo de preguntas del curso (`preguntas.json`, con la lista de repaso de cada cápsula) se pide solo si hay algún repaso pendiente.

Los días se cuentan en la zona horaria de quien lee.

## Retomar

Al abrir una unidad sin `#c-NN` en la dirección, si ya leyó alguna cápsula de esa unidad, la página baja a la primera sin leer (o al repaso que va justo antes). El inicio del curso muestra «Seguir con…» y lleva a esa tarjeta, y marca con ✓ las cápsulas leídas.

Al recargar, la página vuelve a lo que se estaba leyendo, a la misma altura, aunque los repasos entren después. El lugar se guarda en `gufa-recarga` de sessionStorage: es de esa pestaña y no viaja. Si la persona se movió con un gesto o una tecla, manda su movimiento. Sin gesto, como con un lector de pantalla, también, desde que la página termina de acomodarse (cerca de medio segundo después de cargar).

## Sumar un curso

1. Su repo tiene `capsulas.json` (con un `id` propio), `INICIO.md`, `recursos.json` y `unidades/`, y pasa `npm run validar -- <carpeta>`.
2. Una línea en `capsulas` de `caminos.json` con su `repo` (y, si hace falta, `dir` y `rama`, como los caminos).

Para probar con otra carpeta sin tocar el archivo: `CAPSULAS=<carpeta>,<carpeta>` (vacía, ninguno). Con `CARRERAS` o `CONTENT_DIR` y sin `CAPSULAS`, no se lee ningún curso. `tools/ejemplo-capsulas/` es un curso ficticio mínimo para los tests y para probar el sitio: `CONTENT_DIR=tools/ejemplo BASES=tools/ejemplo-base CAPSULAS=tools/ejemplo-capsulas npm run dev -w site`. `tools/sumar-carrera.test.mjs` arma el sitio con uno sumado solo por config y revisa que el código no lo nombre.
