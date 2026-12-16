# GUFA · Guía Universal de Formación Abierta

Formación abierta que se arma de a una carrera por vez. Cada carrera vive en su propio repo de GitHub.

Este repo es la app: el sitio, la API, los esquemas JSON y el validador. La app solo lee repos: todo el material de una carrera (su presentación, el plan, las materias, las clases y los laboratorios) está en el repo de esa carrera, y la app no tiene nada de ninguna escrito en el código. Las materias que sirven para varias carreras viven en un repo de materias comunes, [gufa_base](https://github.com/msenatori/gufa_base), y cada carrera las suma a su plan. Además de carreras, la app lee cursos en cápsulas: una idea por día, en 2 o 3 minutos, cada curso en su repo, como [gufa_capsula_pensamiento](https://github.com/msenatori/gufa_capsula_pensamiento). Las carreras, las bases y los cursos que muestra están en [`carreras.json`](carreras.json).

Es una prueba de concepto: lo mínimo para estudiar una clase con progreso guardado, corriendo en momo con Docker Compose.

## Qué hay

| Pieza | Dónde | Qué usa |
|---|---|---|
| Esquemas de clase, materia, carrera, base de materias comunes, recursos y autoevaluación | `schemas/` | JSON Schema 2020-12 |
| Validador (el build del sitio falla si el contenido no cumple) | `tools/validar.mjs` | Node + Ajv |
| Índice de cada repo de contenido: el árbol de la carrera o la base, con el que el sitio arma la barra, los mapas y la portada ([docs/indice.md](docs/indice.md)) | `tools/indice.mjs`, `schemas/indice.schema.json` | Node |
| Peso de cada página del sitio armado y tope que controla el CI ([docs/peso.md](docs/peso.md)) | `tools/peso.mjs` | Node |
| Idiomas: huellas de las traducciones y qué falta traducir | `tools/idiomas.mjs`, `tools/traducir.mjs` | Node |
| Imágenes, fórmulas y diagramas de los Markdown: lo que controla el validador y cómo los arma el sitio | `tools/medios.mjs` | marked, KaTeX, beautiful-mermaid, sharp |
| Palabras clave con su resumen de Wikipedia, traído al validar y guardado en el repo | `tools/wikipedia.mjs`, `site/wikipedia.json` | Node, API REST de Wikipedia |
| Carrera ficticia mínima y su base de materias comunes, para los tests y para probar el sitio; una config con otra carrera ficticia más, para probar que una carrera se suma solo por config | `tools/ejemplo/`, `tools/ejemplo-base/`, `tools/fixtures/sumar-carrera/` | JSON + Markdown |
| Cursos en cápsulas: esquemas, validador, curso ficticio de ejemplo y la vista de tarjetas con repaso espaciado ([docs/capsulas.md](docs/capsulas.md)) | `schemas/capsulas.schema.json`, `schemas/capsula.schema.json`, `tools/capsulas.mjs`, `tools/ejemplo-capsulas/`, `site/src/lib/capsulas*.ts` | Node + Ajv, Astro |
| Sitio estático que muestra la clase paso a paso, con plantillas propias en el estilo Taller ([docs/diseno.md](docs/diseno.md)) | `site/` | Astro |
| API: login por link al mail, progreso, entregas, sumar a la cuenta el avance del navegador, exportar y borrar cuenta | `api/` | Hono en TypeScript, Postgres |
| Despliegue en momo | `docker-compose.yml`, `Dockerfile`, `deploy/Caddyfile` | Postgres 16, Caddy, Mailpit |

## De dónde sale el contenido

Cada carrera es un repo con esta forma:

```
carrera.json                 el plan: materias, bloques, pasos y correlativas
INICIO.md                    la página de inicio de la carrera: presentación, valores y lo que quiera contar
materias/<id>/materia.json, recursos.json, clases/, labs/, desafios/
```

Las materias comunes están en un repo de base, con la misma forma pero `base.json` en lugar de `carrera.json` (las materias y sus correlativas entre ellas) y sin `INICIO.md`:

```
base.json                    las materias comunes y sus correlativas internas
materias/<id>/materia.json, recursos.json, clases/, labs/, desafios/
```

Un curso en cápsulas tiene su plan en `capsulas.json` y una carpeta por cápsula ([docs/capsulas.md](docs/capsulas.md)):

```
capsulas.json                el plan: unidades y cápsulas en orden
INICIO.md                    la presentación del curso
recursos.json                la bibliografía
unidades/<NN>-<unidad>/<NN>-<nombre>/capsula.json, texto.md
```

La lista de carreras, bases y cursos está en `carreras.json`, en la raíz de este repo:

```json
{
  "carreras": [{ "repo": "msenatori/gufa_ciberseguridad" }],
  "bases": [{ "repo": "msenatori/gufa_base" }],
  "capsulas": [{ "repo": "msenatori/gufa_capsula_pensamiento" }]
}
```

Cada carrera y cada base puede decir también `dir` (dónde está clonada; por defecto `../<nombre del repo>`, al lado de esta carpeta) y `rama` (la que clona Docker; por defecto `main`). Para probar con otras carpetas sin tocar el archivo: `CARRERAS=<carpeta>,<carpeta>` o, para una sola, `CONTENT_DIR=<carpeta>`, y `BASES=<carpeta>,<carpeta>` (vacía, ninguna), y `CAPSULAS=<carpeta>,<carpeta>` para los cursos (vacía, ninguno; con `CARRERAS` o `CONTENT_DIR` y sin `CAPSULAS`, ninguno). Los `dir` se toman desde la carpeta de `carreras.json`, y las rutas de las variables desde la raíz de este repo. `CARRERAS_JSON=<archivo>` usa otro archivo con la misma forma en lugar de `carreras.json`. Si falta una carrera, o una base que alguna carrera usa, el validador y el build dicen qué clonar.

### Materias comunes

Una carrera usa una materia común nombrándola en su `carrera.json` con su paso y sus correlativas, como cualquier otra, y `"desde": "msenatori/gufa_base"`. La materia aparece dentro de la carrera, en su paso y en su mapa, con el material del repo de la base. El avance en ella se guarda con el id de la base, así cuenta en todas las carreras que la usan. El formato, qué controla el validador y cómo se migró el avance que ya había: [docs/materias-comunes.md](docs/materias-comunes.md).

### Cursos en cápsulas

Un curso en cápsulas se lee de a una tarjeta por pantalla, deslizando hacia abajo: cada cápsula es una idea con un ejemplo, en dos o tres tarjetas, y una o dos preguntas en tarjetas propias que se contestan de memoria, con el texto plegado y la corrección enseguida. De cada cápsula leída vuelve una pregunta de repaso al día, a los tres días, a la semana y a las tres semanas (y al día siguiente si se erró), intercalada con las nuevas o sola en la página de repaso, y cada unidad cierra con una pieza de integración. El avance se guarda con la misma API que el de una clase (el curso como carrera, cada cápsula como clase con un solo paso, las respuestas como autoevaluaciones), sin tablas nuevas. Sumar un curso es nombrar su repo en `capsulas` de `carreras.json`. El formato, qué controla el validador, las páginas y el repaso: [docs/capsulas.md](docs/capsulas.md).

### Sumar una carrera

Sumar una carrera es nombrar su repo en `carreras.json` y nada más:

1. Su repo tiene `carrera.json` (con un `id` propio, que va en las direcciones: `/<id>/`), `INICIO.md` y `materias/`, y pasa `npm run validar -- <carpeta>`. En `carrera.json` puede decir también su vertical, para que la portada la agrupe (`"vertical": { "id": "tecnologia", "nombre": "Tecnología" }`; sin vertical va a «Otras carreras»), y la licencia del material (`"licencia": "CC-BY-SA-4.0"`; si no, el pie la lee del `LICENSE` del repo).
2. Las materias comunes que use se nombran en su `carrera.json` con su `paso`, sus correlativas y `"desde": "<repo de la base>"`, sin copiar su carpeta. La base tiene que estar en `bases` de `carreras.json`.
3. Una línea en `carreras` de `carreras.json` con su `repo`. Para desarrollar, se clona al lado de esta carpeta; Docker la clona solo.

La portada, la barra lateral, el pie, el inicio de la carrera, el mapa y las páginas de materias, clases y desafíos salen de su repo; ni el sitio, ni la API, ni el despliegue nombran ninguna carrera. Una base se suma igual, con `base.json` y una línea en `bases`. Lo prueba `tools/sumar-carrera.test.mjs`: arma el sitio con [`tools/fixtures/sumar-carrera/carreras.json`](tools/fixtures/sumar-carrera/carreras.json), que suma una carrera ficticia solo por config, busca sus páginas y revisa que el código de la app no nombre ninguna carrera ni base.

### Evaluarte

Una materia puede declarar en `materia.json` una carpeta de evaluación con casos nuevos y su variante, una lista de casillas con sus criterios esenciales, un banco de verdadero o falso y un examinador opcional para pegar en el chat del asistente de quien estudia. El sitio los muestra en una página propia de la evaluación de la materia (la página de la materia trae solo un resumen de cómo se aprueba y el link): la regla, los casos con «Para comparar» oculto hasta responder, y la lista que se guarda por intento con la frase que prueba cada casilla. El verdadero o falso se llama en el sitio «Prueba de la materia» y tiene su página, que sortea, corrige y explica en el navegador. Mientras la materia no tiene todas las clases que cubre la evaluación, la prueba y los casos practican solo lo que ya se enseñó; sin ninguna clase, la evaluación queda al final de la página de la materia, cerrada, para quien quiera probarse igual. Con verdadero o falso o casos, Mi avance da la materia por «aprobada para vos» con la regla de la guía (DESAFIOS.md, sección 10): no es la aprobación de la carrera. El formato y las reglas: [docs/evaluacion.md](docs/evaluacion.md).

### Direcciones

| Página | Dirección |
|---|---|
| Portada de GUFA (textos en `site/src/textos/es.json`) | `/` |
| Inicio de una carrera (sale de su `INICIO.md` y su `carrera.json`) | `/<carrera>/` |
| Mapa de correlatividades | `/<carrera>/correlatividades/` |
| Materia, clase, desafío, evaluación y prueba de la materia (verdadero o falso) | `/<carrera>/materias/<materia>/`, `…/<NN>/`, `…/desafios/<NN>/`, `…/evaluarte/`, `…/evaluacion/` |
| Inicio de un curso en cápsulas, una unidad (el mazo de tarjetas), los repasos del día y las preguntas para el repaso | `/capsulas/<curso>/`, `/capsulas/<curso>/<unidad>/`, `/capsulas/<curso>/repaso/`, `/capsulas/<curso>/preguntas.json` |
| Mi avance: la tira de actividad del último año (pasos por día) y el mapa de cada carrera, con cada materia pintada según cuánto avanzaste | `/mi-avance/` |

Las direcciones de antes (`/materias/…`, `/correlatividades/`) redirigen a la primera carrera que tiene esa materia. Una materia común tiene sus páginas dentro de cada carrera que la usa (`/ciberseguridad/materias/logica/`), las mismas que tenía cuando era de una sola carrera.

Los textos de GUFA que no son de ninguna carrera (la portada, los títulos del inicio de cada carrera, la barra lateral) están en `site/src/textos/es.json` y `en.json`; sumar un idioma a la interfaz es sumar su archivo.

La navegación de cada página (las migas y «En esta materia» arriba) muestra solo lo suyo: en una materia, una clase o un desafío, la carrera y la materia actual; en la presentación y el mapa de una carrera, sus materias por paso. El árbol completo, con las clases de cada materia, está en la página de la carrera. Entrar, Mi avance, Mi cuenta y Cómo funciona van sin barra. La arma `site/src/lib/barra.ts` con el índice de la carrera ([docs/indice.md](docs/indice.md)).

En una clase o un desafío, en lugar de «En esta materia» va la barra de contenidos de la materia: sus clases en orden, la actual con sus pasos (cada uno lleva a su pantalla, `#paso-<id>`), las hechas marcadas con el avance guardado (del navegador o de la cuenta), sus desafíos y su evaluación, y un enlace para volver a la materia. Nada de otras materias ni de la carrera. Desde 1280 px es una columna angosta a la izquierda que se puede esconder (el navegador lo recuerda en `gufa:contenidos`) y la lectura conserva su ancho; más angosto, un panel que abre el botón «Contenidos». Cómo se ve: [docs/diseno.md](docs/diseno.md).

El material de cada carrera está en castellano y en inglés en su mismo repo: cada traducción va al lado de su original (`lectura.en.md`, `clase.en.json`) y anota de qué versión del original sale. El sitio pone el inglés en `/en/` (por ejemplo `/en/ciberseguridad/`) y, si algo no está traducido, muestra el original con un aviso. El formato, cómo sumar un idioma y qué controla el validador: [docs/idiomas.md](docs/idiomas.md).

### Dónde queda el avance

No hay perfil. Sin entrar, el sitio guarda en el navegador qué pasos de cada clase completó la persona, sus respuestas y sus entregas (`gufa:<carrera o base>:<clase>` en localStorage). Con su mail, lo guarda la API en la base. Al entrar, lo que el navegador tenga y la cuenta no se suma a la cuenta (`POST /api/progreso/fusionar`): no pisa nada de lo que la cuenta ya tiene, así que se puede repetir sin duplicar. Mi avance muestra el de la cuenta o, sin sesión, el del navegador, y lo dice. Arriba muestra la última clase en la que completó un paso, para seguir, y las decisiones antes de leer que tomó, primero las que todavía no comparó con su chequeo ([docs/decision.md](docs/decision.md)). Una materia sin evaluación está aprobada cuando terminó todas las clases de su programa; una con evaluación, cuando cumple su regla, que incluye las pruebas de sus desafíos marcadas en la página de cada uno ([docs/evaluacion.md](docs/evaluacion.md)), y Mi avance la muestra como «aprobada para vos». Si su evaluación cubre solo un tramo de clases (`evaluacion.clases`), la regla aprueba esas clases («Clases 1 a 7: aprobadas para vos») y la materia, cuando además terminó las demás.

Mi avance se lee como un gráfico de contribuciones: los cuadrados se pintan más fuerte cuanto más avanzás, en cinco niveles de un mismo tono (`nivel()` en `site/src/lib/avance.ts`): nada (0 %), poco (más de 0 y menos del 40 %), la mitad (desde el 40 %), casi (desde el 70 %) y completa (100 %). En una materia, el porcentaje es de pasos completos sobre los pasos de sus clases publicadas (aprobada es siempre completa); en la tira de actividad, los pasos de ese día sobre los del día con más pasos del año. Las materias que se pueden cursar llevan borde lleno, y las que tienen correlativas pendientes, candado y borde punteado: no son un tono de la escala. Una materia sin clases publicadas no cuenta como «para cursar»: queda «todavía sin clases», con el borde fino. En «Por dónde empezar» de cada carrera, en la barra lateral y en la lista de Mi avance, dentro de cada paso van primero las materias que ya tienen clases, y las otras lo dicen. Para la tira, cada paso guarda cuándo se completó: en el navegador (`fechas` en `gufa:<carrera o base>:<clase>`) y en la base (`pasos.completado`). La fusión al entrar lleva esas fechas. Los pasos completados en el navegador antes de que se guardara la fecha suben sin fecha (`completado` en null, migración `005_fecha_de_paso.sql`): cuentan para el avance de la materia y no aparecen en la tira, que dice cuántos son. El navegador agrupa los pasos por día en su zona horaria.

Una materia del plan sin carpeta en `materias/` aparece como planificada. Una con carpeta puede no tener todavía ninguna clase: el sitio muestra su plan.

## Correrlo en momo

Necesita Docker con el plugin Compose.

```sh
git clone https://github.com/msenatori/gufa && cd gufa
cp .env.example .env      # y editá ALLOWED_EMAILS, POSTGRES_PASSWORD y EMAIL_HASH_SECRET
docker compose up -d --build
```

El sitio queda en `http://localhost:8080` y los mails de entrada en `http://localhost:8025`. Cómo entrar desde otra máquina, actualizar, respaldar la base y mandar mails de verdad: [docs/momo.md](docs/momo.md).

## Desarrollo

Node 22.23.4 o más nuevo (la API corre TypeScript directo, sin compilar).

```sh
git clone https://github.com/msenatori/gufa_ciberseguridad ../gufa_ciberseguridad
git clone https://github.com/msenatori/gufa_base ../gufa_base
git clone https://github.com/msenatori/gufa_capsula_pensamiento ../gufa_capsula_pensamiento
npm install
npm run validar                     # valida cada base y cada carrera de carreras.json; acepta otra carpeta: npm run validar -- <carpeta>
npm run traducir                    # qué falta traducir o quedó viejo, con la huella a anotar (docs/idiomas.md)
DATABASE_URL=postgres://… EMAIL_HASH_SECRET=dev npm run dev -w api   # API en :3000, migra al arrancar, mails al log (sin la dirección)
npm run dev -w site                 # sitio en :4321, pasa /api a :3000
```

Para probar el sitio con una clase completa sin depender de la carrera: `CONTENT_DIR=tools/ejemplo BASES=tools/ejemplo-base npm run dev -w site` (la carrera de ejemplo usa una materia común de la base de ejemplo). Con `CAPSULAS=tools/ejemplo-capsulas` suma también un curso en cápsulas ficticio.

Tests (no necesitan el repo de la carrera):

```sh
node --test tools/*.test.mjs                            # validador, y sumar una carrera solo por config (arma el sitio)
TEST_DATABASE_URL=postgres://…/gufa_test npm test -w api   # API contra un Postgres real (lo vacía)
npm run typecheck -w api
```

Con el sitio armado con la carrera de ejemplo, `node tools/probar-wikipedia.mjs` abre la palabra clave de su clase en compu y en celu, en cada idioma, y prueba la ficha: que se abra al tocarla o con el teclado y se cierre con Escape, con su botón o tocando afuera.

Después de `npm run build`, `npm run peso` dice cuánto pesa el sitio y qué ocupa la clase más pesada, y falla si alguna página pasa el tope de 128 KB ([docs/peso.md](docs/peso.md)); con `-- --armar` arma el sitio antes y dice cuánto tardó.

Después de `npm run build`, `npm run probar:navegador` abre cada clase del sitio compilado en Chromium, en cada idioma, contesta la pregunta previa y avanza dos pasos más, y falla si hay errores en la consola o si el avance no quedó guardado con el id que corresponde (el de la base, en una materia común). La primera vez instalá el navegador con `npx playwright install --only-shell chromium`.

Con el compose levantado, `node tools/probar-compose.mjs` prueba el sitio, la API y el login por Mailpit, y guarda y recupera un paso. Usa `tu@mail.com`; si pusiste otro mail en `ALLOWED_EMAILS`, pasalo con `EMAIL=`.

GitHub Actions corre todo esto en cada pull request y en `main` (`.github/workflows/ci.yml`), con la carrera y la base de ejemplo y con el `main` de cada carrera y cada base. No despliega nada.

## Cómo es una clase

Una clase es una carpeta con `clase.json` y sus Markdown. `clase.json` es una lista ordenada de pasos; los tipos salen de las reglas anti-delegación de la carrera:

| Tipo | Qué hace el sitio |
|---|---|
| `pregunta_previa` | Pide escribir antes de leer. Se guarda. |
| `lectura` | Muestra el Markdown. |
| `recurso` | Muestra la ficha de `recursos.json`: link, licencia, tramo y para qué. Embebe YouTube (sin cookies) solo si la ficha dice `embebible`. |
| `practica` | Consigna en Markdown y, si `entrega: true`, un campo para el resultado. Puede tener un laboratorio local y una `solucion`, que se muestra recién después de escribir. |
| `error_plantado` | Pide escribir qué encontraste y recién ahí muestra la solución. |
| `autoevaluacion` | Las respuestas y explicaciones aparecen después de contestar. Las abiertas se autocorrigen contra una respuesta modelo. |
| `entrega` | Campo con la plantilla, incluido el informe de verificación. Guarda cada versión. |

Un paso se abre cuando se completa el anterior. Queda hecho con su botón: en una lectura o un recurso, «Terminé de leer» o «Listo», o Seguir, porque no hay nada que contestar; en los que piden escribir, al guardar; en un chequeo, al responder todas sus preguntas. En la vista de a un paso, Seguir solo lleva hacia adelante y dice adónde («Seguir: <paso>»); en un paso con algo que contestar no aparece hasta contestarlo. Sin entrar, el progreso queda en el navegador; al entrar se sube a la cuenta.

Los Markdown de una clase pueden traer imágenes de su carpeta (con texto alternativo y hasta 300 KB cada una), fórmulas en LaTeX (`$…$` y `$$…$$`) y diagramas en bloques `mermaid`. Todo se arma al construir el sitio, sin JavaScript en el navegador: las imágenes se sirven en WebP con medidas y carga diferida, las fórmulas con KaTeX y los diagramas como SVG. Qué controla el validador y por qué Mermaid se dibuja con beautiful-mermaid y no con un navegador: [docs/medios.md](docs/medios.md).

Una clase puede pedir una decisión antes de leer: una pregunta de opción que la clase ya trae en un chequeo, para elegir una respuesta sin buscar y compararla después de leer, cuando vuelve en su chequeo. Es opcional y el sitio nunca la elige solo: la declara `clase.json` con el campo `decision` (sin el campo, o con `false`, la clase no tiene). Va después de la pregunta previa y del repaso, antes de la primera lectura, y la Prueba de la materia no puede repetirla. Se guarda como una respuesta más (`antes-<pregunta>`, sin nota). Detalle en [docs/decision.md](docs/decision.md).

Una palabra de cualquier Markdown puede llevar su definición de Wikipedia: se enlaza a su artículo con un link común (`[contraseña](https://es.wikipedia.org/wiki/Contrase%C3%B1a)`, y en inglés en `.en.md`). El sitio la muestra resaltada y, al tocarla, una ficha con el resumen, la atribución y la licencia. Los resúmenes se traen al validar y quedan en `site/wikipedia.json`; nada se pide a Wikipedia cuando alguien lee. Detalle en [docs/wikipedia.md](docs/wikipedia.md).

El esquema completo está en `schemas/clase.schema.json`. Para sumar una clase, seguí [COMO-ARMAR-UNA-CLASE.md](https://github.com/msenatori/gufa_ciberseguridad/blob/main/COMO-ARMAR-UNA-CLASE.md), en el repo de la carrera: ahí están las reglas, cuáles controla el validador y cuáles mira una persona.

## API

Todo bajo `/api`, en el mismo origen que el sitio (en momo lo hace Caddy, en producción una ruta del Worker).

| Método y ruta | Qué hace |
|---|---|
| `GET /auth/formulario` | Lo que necesita el formulario de entrada: la hora en que se cargó, firmada, los segundos mínimos antes de mandarlo y la clave de Turnstile (o `null`). |
| `POST /auth/link` `{email, formulario, web, turnstile?}` | Manda el link de entrada al mail que se escribió. Responde igual exista o no la cuenta y esté o no habilitado el mail. Por defecto, hasta 5 pedidos por hora por mail y 20 por IP. |
| `POST /auth/verificar` `{token}` | Canjea el link (una sola vez, vence a los 15 minutos) por una cookie de sesión de 30 días y devuelve el nombre de la cuenta. La primera vez crea la cuenta con un nombre al azar. Los otros links pendientes de ese mail dejan de servir. |
| `POST /auth/salir` | Cierra la sesión. |
| `GET /yo` | Nombre y fecha de alta. |
| `POST /nombre` | Otro nombre al azar para la cuenta. |
| `GET /progreso[?carrera=[&clase=]]` | Resumen por clase (de todas las carreras y bases, o de una), o pasos, entregas y autoevaluaciones de una clase. |
| `POST /pasos` `{carrera, clase, paso, version, completado?}` | Marca un paso completo. Sin `completado`, ahora; con una fecha (o `null` si no se sabe), un paso hecho antes en el navegador. Si el paso ya estaba, conserva la primera fecha. |
| `POST /progreso/fusionar` `{clases: [{carrera, clase, version, completos, fechas, entregas, autoev}], intentos?}` | Suma a la cuenta el avance del navegador sin pisar nada; solo completa la fecha de un paso que la cuenta tenía sin fecha. También el verdadero o falso aprobado (`<materia>/evaluacion`) y los intentos de la lista. |
| `POST /intentos` `{carrera, materia, version, id, caso, fecha, casillas, confianza}` | Guarda un intento de la lista de una materia. El `id` lo pone el navegador: repetirlo no lo duplica. |
| `GET /evaluaciones` | En qué materias aprobó el verdadero o falso y todos los intentos de la lista, para Mi avance. |
| `GET /progreso/actividad` | Cuándo se completó cada paso de los últimos 400 días (`fechas`) y cuántos pasos no tienen fecha (`sinFecha`), para la tira de Mi avance. |
| `POST /entregas` `{carrera, clase, paso, version, contenido}` | Guarda un texto (hasta 50.000 caracteres). |
| `POST /autoevaluaciones` `{carrera, clase, pregunta, version, respuesta, correcta}` | Guarda una respuesta. |

El progreso se guarda por carrera (el `id` de su `carrera.json`), materia y clase: dos carreras pueden repetir un id de materia sin mezclarse. En una materia común, `carrera` es el `id` de su base (`base`), así el avance cuenta en todas las carreras que la usan. La migración `002_carrera.sql` asignó lo guardado antes a `ciberseguridad`, la única carrera que había, y `003_materias_comunes.sql` pasó a `base` lo de las cuatro materias que se volvieron comunes.
| `GET /exportar` | Todo lo tuyo en JSON (sin mail: la base no lo tiene). |
| `DELETE /cuenta` | Borra la cuenta y todo su progreso. |

Cuentas sin mail: la base no guarda el mail de nadie, ni en las cuentas, ni en los links de entrada, ni en los contadores, ni en los logs. Guarda su huella, HMAC-SHA256 del mail normalizado (sin espacios y en minúsculas) con `EMAIL_HASH_SECRET`, una clave que vive en el entorno y no en la base. Para entrar, la persona escribe su mail, la API calcula la huella, busca la cuenta (o la crea) y manda el link a ese mail, que no queda en ningún lado. Si alguien se lleva la base, no puede volver a los mails, ni probando una lista de mails conocidos, sin la clave. Cada cuenta tiene un nombre que pone el sistema: dos palabras de una lista propia (`api/src/nombres.ts`) y un número si hace falta para que sea único. El sitio muestra ese nombre, nunca el mail; la persona puede pedir otro al azar en Mi cuenta. Las migraciones `009_cuentas_anonimas.sql` y `010_sin_mail.sql` pasaron las cuentas que ya había a huella y nombre sin tocar su progreso. Borrar la cuenta, desde Mi cuenta o desde Mi avance, borra la cuenta, todo su progreso, sus sesiones y sus links pendientes.

Seguridad: los tokens de link y de sesión se guardan como hash SHA-256; la cookie es `HttpOnly` y `SameSite=Lax` (y `Secure` con https); los pedidos que cambian algo exigen JSON y, si el navegador manda `Origin`, que sea el del sitio. El link del mail abre una página con un botón, así los antivirus de correo que abren links no lo gastan.

Contra el abuso del formulario de entrada (en `api/src/proteccion.ts`): un campo trampa oculto, un tiempo mínimo entre que se carga el formulario y se manda (la API firma la hora de carga con HMAC), un límite de pedidos por IP y por mail guardado en Postgres (`limites_login`, con HMAC y no los valores en claro) y Cloudflare Turnstile si están sus claves. El mail se manda después de responder, así ni la respuesta ni su demora dicen si un mail está habilitado. Detalle y pasos para Turnstile en [docs/momo.md](docs/momo.md#el-formulario-de-entrada-y-los-bots).

Variables: `DATABASE_URL`, `EMAIL_HASH_SECRET` (obligatoria; elegila una vez y no la cambies), `SITE_URL`, `ALLOWED_EMAILS`, `COOKIE_SECURE`, `MAILER` (`log`, `mailpit` o `resend`), `MAILPIT_URL`, `MAIL_FROM`, `RESEND_API_KEY`, `LINK_MINUTES`, `SESSION_DAYS`, `LOGIN_MAX_PER_EMAIL` (antes `MAX_LINKS`), `LOGIN_MAX_PER_IP`, `LOGIN_WINDOW_MINUTES`, `LOGIN_FORM_MIN_SECONDS`, `LOGIN_FORM_SECRET` (si falta, se usa `DATABASE_URL`), `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET`, `PORT`, `MIGRATE_ON_START`.

## Producción (pendiente)

El código ya tiene las dos entradas: `api/src/node.ts` para momo y `api/src/worker.ts` para Cloudflare Workers con Neon (`api/wrangler.toml`). Falta lo que piden cuentas:

1. Dominio, y cuentas de Cloudflare, Neon y Resend.
2. Base en Neon: `DATABASE_URL=<neon>?sslmode=require EMAIL_HASH_SECRET=<la clave> npm run migrar -w api`.
3. Worker: `npx wrangler secret put DATABASE_URL`, `EMAIL_HASH_SECRET` (la misma de la migración) y `RESEND_API_KEY` (y `TURNSTILE_SECRET` si se usa Turnstile), completar `SITE_URL`, `MAIL_FROM` y la ruta `DOMINIO/api/*` en `wrangler.toml`, `npm run deploy -w api`.
4. Sitio en Cloudflare Pages: comando `env $(node tools/traer-carreras.mjs ../carreras) npm run build` (escribe `CARRERAS=…` y `BASES=…`), salida `site/dist`, variable `SITE_URL`.

## Licencias

El código va con licencia MIT (`LICENSE`). El contenido de cada carrera y de cada base tiene la suya en su repo: CC BY-SA 4.0 en ciberseguridad y en gufa_base.
