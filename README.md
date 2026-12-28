# Paths To

**The app of [Paths To](https://github.com/pathsto), open and free learning paths made of public repositories: the site, the API for carrying progress, the schemas and the validator.** · **La app de [Paths To](https://github.com/pathsto), caminos de aprendizaje abiertos y gratuitos hechos de repos públicos: el sitio, la API para llevar el avance, los esquemas y el validador.**

Para correrla en tu máquina, mirá [Desarrollo](#desarrollo); para sumarte, [CONTRIBUTING.md](CONTRIBUTING.md).

Formación abierta que se arma de a un camino por vez. Cada camino vive en su propio repo de GitHub, en la organización [pathsto](https://github.com/pathsto). El sitio va a estar en pathsto.org.

Antes se llamaba GUFA (Guía Universal de Formación Abierta) y los repos eran de `msenatori` (`gufa`, `gufa_ciberseguridad`, `gufa_base`, `gufa_capsula_pensamiento`). Qué cambió con el nombre y qué no: [Del nombre de antes](#del-nombre-de-antes).

Este repo es la app: el sitio, la API, los esquemas JSON y el validador. La app solo lee repos: todo el material de un camino (su presentación, el plan, los tramos, las clases y los laboratorios) está en el repo de ese camino, y la app no tiene nada de ninguno escrito en el código. Los tramos que sirven para varios caminos viven en un repo de tramos comunes, [pathsto/base](https://github.com/pathsto/base), y cada camino los suma a su plan. Además de caminos, la app lee cursos en cápsulas: una idea por día, en 2 o 3 minutos, cada curso en su repo, como [pathsto/capsulas-pensamiento](https://github.com/pathsto/capsulas-pensamiento). Los [atajos](docs/capsulas.md#atajos) son cursos cortos. Pueden compartir [pathsto/atajos](https://github.com/pathsto/atajos), con uno por carpeta, o tener su propio repo. Los caminos, las bases y los cursos que muestra están en [`caminos.json`](caminos.json).

Es una prueba de concepto: lo mínimo para estudiar una clase con el progreso guardado en el navegador, en un Worker de Cloudflare. No hay cuentas.

## Qué hay

| Pieza | Dónde | Qué usa |
|---|---|---|
| Esquemas de clase, tramo, camino, base de tramos comunes, recursos y autoevaluación | `schemas/` | JSON Schema 2020-12 |
| Validador (el build del sitio falla si el contenido no cumple) | `tools/validar.mjs` | Node + Ajv |
| Índice de cada repo de contenido: el árbol del camino o la base, con el que el sitio arma la barra, los mapas y la portada ([docs/indice.md](docs/indice.md)) | `tools/indice.mjs`, `schemas/indice.schema.json` | Node |
| Reparto del recorrido de navegador en el CI y control de que no falte ninguna prueba ([docs/ci.md](docs/ci.md)) | `tools/partes.mjs` | Node |
| Peso de cada página del sitio armado y tope que controla el CI ([docs/peso.md](docs/peso.md)) | `tools/peso.mjs` | Node |
| Explorar: buscar en todo el material por tema o por lo que se quiere poder hacer, con un índice estático de Pagefind armado con el sitio ([docs/explorar.md](docs/explorar.md)) | `site/src/pages/[...idioma]/explorar.astro`, `site/src/lib/explorar.ts` | Astro, Pagefind |
| Idiomas: huellas de las traducciones y qué falta traducir | `tools/idiomas.mjs`, `tools/traducir.mjs` | Node |
| Imágenes, fórmulas y diagramas de los Markdown: lo que controla el validador y cómo los arma el sitio | `tools/medios.mjs` | marked, KaTeX, beautiful-mermaid, sharp |
| Palabras clave con su resumen de Wikipedia, traído al validar y guardado en el repo | `tools/wikipedia.mjs`, `site/wikipedia.json` | Node, API REST de Wikipedia |
| Camino ficticio mínimo y su base de tramos comunes, para los tests y para probar el sitio; una config con otro camino ficticio más, para probar que un camino se suma solo por config | `tools/ejemplo/`, `tools/ejemplo-base/`, `tools/fixtures/sumar-carrera/` | JSON + Markdown |
| Cursos en cápsulas: esquemas, validador, curso ficticio de ejemplo y la vista de tarjetas con repaso espaciado ([docs/capsulas.md](docs/capsulas.md)) | `schemas/capsulas.schema.json`, `schemas/capsula.schema.json`, `schemas/comparacion.schema.json`, `tools/capsulas.mjs`, `tools/ejemplo-capsulas/`, `site/src/lib/capsulas*.ts` | Node + Ajv, Astro |
| Sitio estático que muestra la clase paso a paso, con plantillas propias en el estilo Taller ([docs/diseno.md](docs/diseno.md)) | `site/` | Astro |
| Llevar el avance a otro dispositivo: el navegador lo cifra con una llave y la API guarda el blob cifrado ([docs/llevar-avance.md](docs/llevar-avance.md)) | `site/src/lib/llevar.ts`, `llave.ts`, `sesion-cliente.ts`, `api/` | Web Crypto, Hono en TypeScript, D1 |
| Despliegue | `wrangler.toml`, `deploy/` | Worker de Cloudflare con archivos estáticos |

## De dónde sale el contenido

Cada camino es un repo con esta forma:

```
camino.json                  el plan: objetivo, tramos en orden, bloques y correlativas
INICIO.md                    la página de inicio del camino: presentación, valores y lo que quiera contar
tramos/<id>/tramo.json, recursos.json, clases/, labs/, desafios/
```

Los tramos comunes están en un repo de base, con la misma forma pero `base.json` en lugar de `camino.json` (los tramos y sus correlativas entre ellos) y sin `INICIO.md`:

```
base.json                    los tramos comunes y sus correlativas internas
tramos/<id>/tramo.json, recursos.json, clases/, labs/, desafios/
```

Un curso en cápsulas tiene su plan en `capsulas.json` y una carpeta por cápsula ([docs/capsulas.md](docs/capsulas.md)):

```
capsulas.json                el plan: unidades y cápsulas en orden
INICIO.md                    la presentación del curso
recursos.json                la bibliografía
unidades/<NN>-<unidad>/<NN>-<nombre>/capsula.json, texto.md
```

La lista de caminos, bases y cursos está en `caminos.json`, en la raíz de este repo:

```json
{
  "caminos": [{ "repo": "pathsto/ciberseguridad", "antes": ["msenatori/gufa_ciberseguridad"] }],
  "bases": [{ "repo": "pathsto/base", "antes": ["msenatori/gufa_base"] }],
  "atajos": [
    { "repo": "pathsto/atajos" },
    { "repo": "pathsto/shortcuts_agent_evals" },
    { "repo": "pathsto/shortcuts_langchain" }
  ],
  "capsulas": [{ "repo": "pathsto/capsulas-pensamiento", "antes": ["msenatori/gufa_capsula_pensamiento"] }]
}
```

Cada camino y cada base puede decir también `dir` (dónde está clonado; por defecto `../<nombre del repo>`, al lado de esta carpeta) `rama` (la que clona el armado; por defecto `main`) y `antes` (los nombres que tuvo el repo, si se mudó: un repo de contenido que todavía dice uno de esos nombres en su `repo` o en el `desde` de un tramo común sigue andando, la app usa el de ahora y el validador avisa qué cambiar). Para probar con otras carpetas sin tocar el archivo: `CAMINOS=<carpeta>,<carpeta>` o, para una sola, `CONTENT_DIR=<carpeta>`, y `BASES=<carpeta>,<carpeta>` (vacía, ninguna), y `CAPSULAS=<carpeta>,<carpeta>` para los cursos (vacía, ninguno; con `CAMINOS` o `CONTENT_DIR` y sin `CAPSULAS`, ninguno). Para los atajos, `ATAJOS=../atajos,../shortcuts_agent_evals,../shortcuts_langchain` indica las raíces de la colección y de los repos individuales. Con `ATAJOS=` se omiten todos. Los `dir` se toman desde la carpeta de `caminos.json`, y las rutas de las variables desde la raíz de este repo. `CAMINOS_JSON=<archivo>` usa otro archivo con la misma forma en lugar de `caminos.json`. Los nombres de antes (`CARRERAS`, `CARRERAS_JSON`, `carreras.json`) se aceptan por ahora ([docs/formato.md](docs/formato.md)). Si falta un camino, o una base que algún camino usa, el validador y el build dicen qué clonar.

### Tramos comunes

Un camino usa un tramo común nombrándolo en su `camino.json` con su paso y sus correlativas, como cualquier otro, y `"desde": "pathsto/base"`. El tramo aparece dentro del camino, en su paso y en su mapa, con el material del repo de la base. El avance en él se guarda con el id de la base, así cuenta en todos los caminos que lo usan. El formato, qué controla el validador y cómo se migró el avance que ya había: [docs/tramos-comunes.md](docs/tramos-comunes.md).

### Cursos en cápsulas

Un curso en cápsulas se lee de a una tarjeta por pantalla, deslizando hacia abajo: cada cápsula es una idea con un ejemplo, en dos o tres tarjetas, y una o dos preguntas en tarjetas propias que se contestan de memoria, con el texto plegado y la corrección enseguida. De cada cápsula leída vuelve una pregunta de repaso al día, a los tres días, a la semana y a las tres semanas (y al día siguiente si se erró), intercalada con las nuevas o sola en la página de repaso, y cada unidad cierra con una pieza de integración. El avance se guarda en el navegador igual que el de una clase (el curso como camino, cada cápsula como clase con un solo paso, las respuestas como autoevaluaciones). Sumar un curso es nombrar su repo en `capsulas` de `caminos.json`. El formato, qué controla el validador, las páginas y el repaso: [docs/capsulas.md](docs/capsulas.md).

### Sumar un camino

Sumar un camino es nombrar su repo en `caminos.json` y nada más:

1. Su repo tiene `camino.json` (con un `id` propio, que va en las direcciones: `/<id>/`), `INICIO.md` y `tramos/`, y pasa `npm run validar -- <carpeta>`. En `camino.json` puede decir también su vertical, para que la portada la agrupe (`"vertical": { "id": "tecnologia", "nombre": "Tecnología" }`; sin vertical va a «Otros caminos»), y la licencia del material (`"licencia": "CC-BY-SA-4.0"`; si no, el pie la lee del `LICENSE` del repo).
2. Los tramos comunes que use se nombran en su `camino.json` con su `paso`, sus correlativas y `"desde": "<repo de la base>"`, sin copiar su carpeta. La base tiene que estar en `bases` de `caminos.json`.
3. Una línea en `caminos` de `caminos.json` con su `repo`. Para desarrollar, se clona al lado de esta carpeta; el armado de producción lo clona solo.

La portada, la barra lateral, el pie, el inicio del camino, el mapa y las páginas de tramos, clases y desafíos salen de su repo; ni el sitio, ni la API, ni el despliegue nombran ningún camino. Una base se suma igual, con `base.json` y una línea en `bases`. Lo prueba `tools/sumar-carrera.test.mjs`: arma el sitio con [`tools/fixtures/sumar-carrera/carreras.json`](tools/fixtures/sumar-carrera/carreras.json) (a propósito con los nombres de antes, que se siguen aceptando), que suma un camino ficticio solo por config, busca sus páginas y revisa que el código de la app no nombre ningún camino ni base.

### Evaluarte

Un tramo puede declarar en `tramo.json` una carpeta de evaluación con casos nuevos y su variante, una lista de casillas con sus criterios esenciales, un banco de verdadero o falso y un examinador opcional para pegar en el chat del asistente de quien estudia. El sitio los muestra en una página propia de la evaluación del tramo (la página del tramo trae solo un resumen de cómo se aprueba y el link): la regla, los casos con «Para comparar» oculto hasta responder, y la lista que se guarda por intento con la frase que prueba cada casilla. El verdadero o falso se llama en el sitio «Prueba del tramo» y tiene su página, que sortea, corrige y explica en el navegador. Mientras el tramo no tiene todas las clases que cubre la evaluación, la prueba y los casos practican solo lo que ya se enseñó; sin ninguna clase, la evaluación queda al final de la página del tramo, cerrada, para quien quiera probarse igual. Con verdadero o falso o casos, Mi avance da el tramo por «aprobada para vos» con la regla de la guía (DESAFIOS.md, sección 10): no es la aprobación del camino. El formato y las reglas: [docs/evaluacion.md](docs/evaluacion.md).

### Direcciones

| Página | Dirección |
|---|---|
| Portada del sitio (textos en `site/src/textos/es.json`) | `/` |
| Inicio de un camino (sale de su `INICIO.md` y su `camino.json`) | `/<camino>/` |
| Mapa de correlatividades | `/<camino>/correlatividades/` |
| Tramo, clase, desafío, evaluación y prueba del tramo (verdadero o falso) | `/<camino>/tramos/<tramo>/`, `…/<NN>/`, `…/desafios/<NN>/`, `…/evaluarte/`, `…/evaluacion/` |
| Índice de atajos y cada curso corto, con sus unidades, repaso y preguntas | `/atajos/`, `/atajos/<id>/` y las mismas páginas que en cápsulas |
| Inicio de un curso en cápsulas, una unidad (el mazo de tarjetas), los repasos del día y las preguntas para el repaso | `/capsulas/<curso>/`, `/capsulas/<curso>/<unidad>/`, `/capsulas/<curso>/repaso/`, `/capsulas/<curso>/preguntas.json` |
| Mi avance: la tira de actividad del último año (pasos por día) y el mapa de cada camino, con cada tramo pintado según cuánto avanzaste | `/mi-avance/` |

Las direcciones de antes redirigen solas: `/<camino>/materias/<tramo>/…` (y `/en/…`) a `/<camino>/tramos/<tramo>/…`, y `/materias/…` y `/correlatividades/` al primer camino que tiene ese tramo. Son páginas que arma el build, sin servidor ([docs/formato.md](docs/formato.md)). Un tramo común tiene sus páginas dentro de cada camino que lo usa (`/ciberseguridad/tramos/logica/`), las mismas que tenía cuando era de un solo camino.

Los textos del sitio que no son de ningún camino (la portada, los títulos del inicio de cada camino, la barra lateral) están en `site/src/textos/es.json` y `en.json`; sumar un idioma a la interfaz es sumar su archivo.

La navegación de cada página (las migas y «En este tramo» arriba) muestra solo lo suyo: en un tramo, una clase o un desafío, el camino y el tramo actual; en la presentación y el mapa de un camino, sus tramos en el orden del camino, numerados. El árbol completo, con las clases de cada tramo, está en la página del camino. Mi avance y Cómo funciona van sin barra. La arma `site/src/lib/barra.ts` con el índice del camino ([docs/indice.md](docs/indice.md)).

En una clase o un desafío, en lugar de «En este tramo» va la barra de contenidos del tramo: sus clases en orden, la actual con sus pasos (cada uno lleva a su pantalla, `#paso-<id>`), las hechas marcadas con el avance guardado en el navegador, sus desafíos y su evaluación, y un enlace para volver al tramo. Nada de otros tramos ni del camino. Desde 1280 px es una columna angosta a la izquierda que se puede esconder (el navegador lo recuerda en `gufa:contenidos`) y la lectura conserva su ancho; más angosto, un panel que abre el botón «Contenidos». Cómo se ve: [docs/diseno.md](docs/diseno.md).

El material de cada camino está en castellano y en inglés en su mismo repo: cada traducción va al lado de su original (`lectura.en.md`, `clase.en.json`) y anota de qué versión del original sale. El sitio pone el inglés en `/en/` (por ejemplo `/en/ciberseguridad/`) y, si algo no está traducido, muestra el original con un aviso. El formato, cómo sumar un idioma y qué controla el validador: [docs/idiomas.md](docs/idiomas.md).

### Dónde queda el avance

No hay perfil ni cuentas. El sitio guarda en el navegador qué pasos de cada clase completó la persona, sus respuestas y sus entregas (`gufa:<camino o base>:<clase>` en localStorage). Para seguir en otro dispositivo, Mi avance crea una llave: el navegador cifra el avance y la API guarda solo el blob cifrado; la llave es un link y se recupera con él, con su QR o con el archivo de respaldo ([docs/llevar-avance.md](docs/llevar-avance.md)). Mi avance muestra el del navegador, dice si viaja con una llave y, al final, junta el alias, la llave y recuperar: arriba, en todas las páginas, es un solo enlace. Arriba muestra la última clase en la que completó un paso, para seguir, y las decisiones antes de leer que tomó, primero las que todavía no comparó con su chequeo ([docs/decision.md](docs/decision.md)). Un tramo sin evaluación está aprobado cuando terminó todas las clases de su programa; uno con evaluación, cuando cumple su regla, que incluye las pruebas de sus desafíos marcadas en la página de cada uno ([docs/evaluacion.md](docs/evaluacion.md)), y Mi avance lo muestra como «aprobado para vos». Si su evaluación cubre solo un tramo de clases (`evaluacion.clases`), la regla aprueba esas clases («Clases 1 a 7: aprobadas para vos») y el tramo, cuando además terminó las demás.

Mi avance se lee como un gráfico de contribuciones: los cuadrados se pintan más fuerte cuanto más avanzás, en cinco niveles de un mismo tono (`nivel()` en `site/src/lib/avance.ts`): nada (0 %), poco (más de 0 y menos del 40 %), la mitad (desde el 40 %), casi (desde el 70 %) y completa (100 %). En un tramo, el porcentaje es de pasos completos sobre los pasos de sus clases publicadas (aprobado es siempre completo); en la tira de actividad, los pasos de ese día sobre los del día con más pasos del año. Los tramos que se pueden cursar llevan borde lleno, y los que tienen correlativas pendientes, borde punteado («más adelante»; igual se pueden abrir): no son un tono de la escala. Un tramo sin clases publicadas no cuenta como «para cursar»: queda «todavía sin clases», con el borde fino. En la página de cada camino los tramos van numerados en orden y el siguiente lleva «Seguí por acá»; los que todavía no tienen clases lo dicen. Para la tira, cada paso guarda cuándo se completó: en el navegador (`fechas` en `gufa:<camino o base>:<clase>`). Los pasos completados antes de que se guardara la fecha no tienen: cuentan para el avance del tramo y no aparecen en la tira, que dice cuántos son. El navegador agrupa los pasos por día en su zona horaria.

Un tramo del plan sin carpeta en `tramos/` aparece como planificado. Uno con carpeta puede no tener todavía ninguna clase: el sitio muestra su plan.

## Correrlo en una máquina

Sin Docker ni cuentas: el mismo Worker que corre en Cloudflare, con `wrangler dev` y una D1 local.

```sh
git clone https://github.com/pathsto/app && cd app
npm ci
CONTENT_DIR=tools/ejemplo BASES=tools/ejemplo-base CAPSULAS=tools/ejemplo-capsulas npm run build   # o con los caminos clonados al lado
npm run local             # aplica las migraciones a la D1 local y levanta el Worker en http://localhost:8787
```

momo ya no sirve el sitio: [docs/momo.md](docs/momo.md) cuenta qué queda ahí hasta apagar la API vieja.

## Desarrollo

Node 22.23.4 o más nuevo (los tests corren TypeScript directo, sin compilar).

```sh
git clone https://github.com/pathsto/ciberseguridad ../ciberseguridad
git clone https://github.com/pathsto/working-with-agents ../working-with-agents
git clone https://github.com/pathsto/base ../base
git clone https://github.com/pathsto/atajos ../atajos
git clone https://github.com/pathsto/shortcuts_agent_evals ../shortcuts_agent_evals
git clone https://github.com/pathsto/shortcuts_langchain ../shortcuts_langchain
git clone https://github.com/pathsto/capsulas-pensamiento ../capsulas-pensamiento
npm install
npm run validar                     # valida cada base y cada camino de caminos.json; acepta otra carpeta: npm run validar -- <carpeta>
npm run traducir                    # qué falta traducir o quedó viejo, con la huella a anotar (docs/idiomas.md)
npm run local                       # el Worker con la API y una D1 local en :8787 (después de un npm run build)
npm run dev -w site                 # sitio en :4321, pasa /api a :8787
```

Para probar el sitio con una clase completa sin depender del camino: `CONTENT_DIR=tools/ejemplo BASES=tools/ejemplo-base npm run dev -w site` (el camino de ejemplo usa un tramo común de la base de ejemplo). Con `CAPSULAS=tools/ejemplo-capsulas` suma también un curso en cápsulas ficticio.

Tests (no necesitan el repo del camino):

```sh
node --test tools/*.test.mjs                            # validador, y sumar una carrera solo por config (arma el sitio)
npm test -w api                                         # API contra una D1 local de wrangler, nueva en cada test (sin Docker)
npm run typecheck -w api
```

Con el sitio armado con el camino de ejemplo, `node tools/probar-wikipedia.mjs` abre la palabra clave de su clase en compu y en celu, en cada idioma, y prueba la ficha: que se abra al tocarla o con el teclado y se cierre con Escape, con su botón o tocando afuera.

Después de `npm run build`, `npm run peso` dice cuánto pesa el sitio y qué ocupa la clase más pesada, y falla si alguna página pasa los topes: 32 KB de marco (lo que se repite en cada página) y 176 KB la página entera ([docs/peso.md](docs/peso.md)); con `-- --armar` arma el sitio antes y dice cuánto tardó.

Después de `npm run build`, `npm run probar:navegador` abre cada clase del sitio compilado en Chromium, en cada idioma, contesta la pregunta previa y avanza dos pasos más, y falla si hay errores en la consola o si el avance no quedó guardado con el id que corresponde (el de la base, en un tramo común). También prueba la llave en Mi avance de punta a punta con dos navegadores y una API falsa, el alias (que viaje cifrado y que cambiarlo en un navegador llegue al otro) y el aviso para guardar (que aparezca después del primer logro y no antes, entre pasos sin llevarse el foco, y que «Ahora no» o Esc lo saquen). La primera vez instalá el navegador con `npx playwright install --only-shell chromium`.

Después de `npm run build`, `npm run probar:local` levanta el Worker con `wrangler dev` y una D1 local nueva, y prueba las páginas y la API de avances de punta a punta (crear, leer, reemplazar y borrar un blob). Es lo que corre el job «Docker Compose» de CI, que conserva el nombre porque es un check requerido.

GitHub Actions corre todo esto en cada pull request y en `main` (`.github/workflows/ci.yml`), con el camino y la base de ejemplo y con el `main` de cada camino y cada base. No despliega nada.

## Cómo es una clase

Una clase es una carpeta con `clase.json` y sus Markdown. `clase.json` es una lista ordenada de pasos; los tipos salen de las reglas anti-delegación del camino:

| Tipo | Qué hace el sitio |
|---|---|
| `pregunta_previa` | Pide escribir antes de leer. Se guarda. |
| `lectura` | Muestra el Markdown. |
| `recurso` | Muestra la ficha de `recursos.json`: link, licencia, tramo y para qué. Embebe YouTube (sin cookies) solo si la ficha dice `embebible`. |
| `practica` | Consigna en Markdown y, si `entrega: true`, un campo para el resultado. Puede tener un laboratorio local y una `solucion`, que se muestra recién después de escribir. |
| `error_plantado` | Pide escribir qué encontraste y recién ahí muestra la solución. |
| `autoevaluacion` | Las respuestas y explicaciones aparecen después de contestar. Las abiertas se autocorrigen contra una respuesta modelo. |
| `entrega` | Campo con la plantilla, incluido el informe de verificación. Guarda cada versión. |

Las soluciones (la de la práctica con entrega y la del error plantado) van cada una en su propia página, `…/tramos/<tramo>/<clase>/solucion/<paso>/`, y no dentro de la clase; esa página lleva `noindex` y no está en el mapa del sitio, para que quien busca el tema llegue a la clase y no a la respuesta. La clase la trae cuando el navegador está libre y la deja adentro, oculta hasta entregar, así se ve aunque después se corte la señal. Si se entrega antes de que llegue, dice «Trayendo la solución…» en el alto que va a ocupar (lo estima el build, así lo de abajo no salta); si no se pudo traer, dice qué pasó, con «Probar de nuevo» y el enlace a su página, y la trae sola al volver la señal. Sin JS queda el enlace. Ver [docs/peso.md](docs/peso.md#las-soluciones).

Un paso se abre cuando se completa el anterior. Queda hecho con su botón: en una lectura o un recurso, «Terminé de leer» o «Listo», o Seguir, porque no hay nada que contestar; en los que piden escribir, al guardar; en un chequeo, al responder todas sus preguntas. En la vista de a un paso, Seguir solo lleva hacia adelante y dice adónde («Seguir: <paso>»); en un paso con algo que contestar no aparece hasta contestarlo. El progreso queda en el navegador y, con una llave, viaja cifrado a los otros dispositivos.

Los Markdown de una clase pueden traer imágenes de su carpeta (con texto alternativo y hasta 300 KB cada una), fórmulas en LaTeX (`$…$` y `$$…$$`) y diagramas en bloques `mermaid`. Todo se arma al construir el sitio, sin JavaScript en el navegador: las imágenes se sirven en WebP con medidas y carga diferida, las fórmulas con KaTeX y los diagramas como SVG. Qué controla el validador y por qué Mermaid se dibuja con beautiful-mermaid y no con un navegador: [docs/medios.md](docs/medios.md).

Una clase puede pedir una decisión antes de leer: una pregunta de opción que la clase ya trae en un chequeo, para elegir una respuesta sin buscar y compararla después de leer, cuando vuelve en su chequeo. Es opcional y el sitio nunca la elige solo: la declara `clase.json` con el campo `decision` (sin el campo, o con `false`, la clase no tiene). Va después de la pregunta previa y del repaso, antes de la primera lectura, y la Prueba del tramo no puede repetirla. Se guarda como una respuesta más (`antes-<pregunta>`, sin nota). Detalle en [docs/decision.md](docs/decision.md).

Una palabra de cualquier Markdown puede llevar su definición de Wikipedia: se enlaza a su artículo con un link común (`[contraseña](https://es.wikipedia.org/wiki/Contrase%C3%B1a)`, y en inglés en `.en.md`). El sitio la muestra resaltada y, al tocarla, una ficha con el resumen, la atribución y la licencia. Los resúmenes se traen al validar y quedan en `site/wikipedia.json`; nada se pide a Wikipedia cuando alguien lee. Detalle en [docs/wikipedia.md](docs/wikipedia.md).

El esquema completo está en `schemas/clase.schema.json`. Para sumar una clase, seguí [COMO-ARMAR-UNA-CLASE.md](https://github.com/pathsto/ciberseguridad/blob/main/COMO-ARMAR-UNA-CLASE.md), en el repo del camino: ahí están las reglas, cuáles controla el validador y cuáles mira una persona.

## API

Todo bajo `/api`, en el mismo origen que el sitio, dentro del Worker de `wrangler.toml` (`api/src/app.ts`), con D1. Guarda solo los blobs cifrados de «Llevar mi avance»: una fila por llave, con el hash del token, el blob y su versión. Nada por persona, ni mail, ni IP.

| Método y ruta | Qué hace |
|---|---|
| `GET /salud` | `{ok: true}` si la base responde. |
| `GET /avance` | El tope de tamaño (`maxBytes`) y la clave de Turnstile (o `null`). |
| `POST /avance/:id` | Crea el blob. `Authorization: Bearer <token>`, `application/octet-stream`, `x-turnstile` si hace falta. 409 si ya existe. |
| `GET /avance/:id` | El blob, con su versión en `x-version`. |
| `PUT /avance/:id` | Lo reemplaza si `x-version` es la de ahora; si no, 409 con la versión. |
| `DELETE /avance/:id` | Lo borra. |

El id y el token salen de la llave, que nunca llega al servidor (va después del `#` del link). Límites: 1 MiB por blob, 60 pedidos por minuto por IP en `/avance` y 5 para crear (Rate Limiting de Workers), Turnstile al crear si están sus claves. Un blob vence al año sin uso y después se borra, sin cron. Variables: `SITE_URL`, `AVANCE_MAX_BYTES`, `AVANCE_DIAS_SIN_USO`, `TURNSTILE_SITE_KEY` y el secreto `TURNSTILE_SECRET`. Detalle y decisiones: [docs/llevar-avance.md](docs/llevar-avance.md).

Hasta el corte, el resto de `/api/*` va a la API vieja de momo, para que quien tenía cuenta baje lo suyo con `/api/exportar` ([docs/cloudflare.md](docs/cloudflare.md#el-corte-apagar-la-api-de-momo)).

## Producción

El sitio va en Cloudflare, en `https://pathsto.org`: un Worker (`wrangler.toml`, `deploy/worker.mjs`) sirve `site/dist` como archivos estáticos y la API de avances con D1 (hasta el corte, el resto de `/api/*` va a momo, `API_ORIGIN`); `www.pathsto.org` redirige a `pathsto.org` (`deploy/www/wrangler.toml`). Lo arma y despliega Cloudflare Workers Builds, por evento: en cada push a `main` de la app y cuando un repo de contenido, después de pasar sus validaciones en un push a `main`, hace POST al Deploy Hook del Worker (el secreto de la organización `PATHSTO_DEPLOY_HOOK`). El build corre `npm run armar:cloudflare` (arma el sitio con los repos de `caminos.json` y escribe `https://pathsto.org/version.json`) y después `npx wrangler deploy`. `npm run desplegar` despliega a mano desde un checkout limpio de `main` con la sesión de wrangler. Los dominios son dominios propios de Workers: Cloudflare crea el DNS y los certificados. Los ajustes de Workers Builds y del Deploy Hook, cómo desplegar a mano, la base D1 y los pasos del corte están en [docs/cloudflare.md](docs/cloudflare.md).

`SITE_URL` es la única dirección absoluta del sitio: de ahí salen el origen que acepta la API, las direcciones canónicas, el mapa del sitio y el link de «avisar un error» (en el sitio). La de producción está en `wrangler.toml` y en `tools/desplegar.mjs` (`SITIO`): cambiar de dirección es cambiar `SITE_URL` y nada más.

## Del nombre de antes

El nombre visible es «Paths To» en todo el sitio, en castellano y en inglés (encabezado, pie, título de cada pestaña, Cómo funciona). Sale de `site/src/lib/marca.ts`. La app y los repos de contenido están en `pathsto/`. GitHub redirige las direcciones viejas, pero nada de la app depende de eso: `caminos.json` nombra los repos nuevos y lleva los viejos en `antes`.

Lo que no cambió, a propósito, para no perder nada de nadie:

- Las claves del navegador (`gufa:<camino o base>:<clase>`, `gufa:contenidos`, `gufa-tema`, `gufa-llave` y las demás): renombrarlas borraría el avance guardado.
- Los ids de los caminos, los tramos y las clases, y todas las direcciones de las páginas.
- Los nombres internos del código (las clases CSS `gufa-…`, las variables `GUFA_…` del build), que no se ven.

## Cómo contribuir

Cualquiera puede proponer un arreglo, una prueba o una mejora por pull request. Empezá por [CONTRIBUTING.md](CONTRIBUTING.md), que sigue la [guía general de Paths To](https://github.com/pathsto/.github/blob/main/CONTRIBUTING.md), y mirá la [lista de primeras tareas](https://github.com/pathsto/.github/blob/main/docs/primeras-tareas.md). El contenido de los caminos no está acá: se propone en el repo de cada uno.

## Licencias

El código va con licencia MIT (`LICENSE`). El contenido de cada camino y de cada base tiene la suya en su repo: CC BY-SA 4.0 en ciberseguridad y en base.
