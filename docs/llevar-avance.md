# Llevar tu avance

Paths To no tiene cuentas. Lo que estudiás (los pasos de cada clase, tus respuestas, tus entregas, los intentos de la evaluación, las cápsulas leídas) queda en el navegador, en `localStorage`, con claves `gufa:*`. Para seguir en otro dispositivo hay una **llave**: el navegador cifra tu avance y sube solo el blob cifrado, datos que no se pueden leer sin la llave; la llave es un link, y quien lo tiene abre el avance. Es la idea de los links de Excalidraw.

| Pieza | Dónde |
|---|---|
| Qué es avance, juntar dos avances, el archivo | `site/src/lib/llevar.ts` (tests en `tools/llevar.test.mjs`) |
| Vaciar la lista de Evaluarte | `site/src/lib/borrador.ts` (tests en `tools/borrador.test.mjs`) |
| La llave: derivar, cifrar, descifrar, el link | `site/src/lib/llave.ts` |
| El nombre corto de la llave | `site/src/lib/nombres.ts` (tests en `tools/nombres.test.mjs`) |
| Crear, recuperar, sincronizar, salir, borrar, bajar y subir | `site/src/lib/sesion-cliente.ts` |
| «Mi avance» arriba y sincronizar solo | `site/src/components/Encabezado.astro`, `site/src/lib/sesion-sincro.ts` |
| El alias y el aviso para guardar | `site/src/lib/avisos.ts` (tests en `tools/avisos.test.mjs`), `site/src/lib/avisos-cliente.ts`, `site/src/components/PreguntaAlias.astro`, `site/src/components/AvisoGuardar.astro` |
| La página (Mi avance, al final) | `site/src/pages/[...idioma]/mi-avance.astro`, `site/src/lib/llevar-pagina.ts` |
| La API | `api/src/app.ts`, `api/migrations/0001_bultos.sql`, en el Worker de pathsto.org ([cloudflare.md](cloudflare.md)) |
| El foro, que escribe con la llave | `site/src/lib/foro.ts`, `site/src/lib/foro-cliente.ts`, `site/src/components/Foro.astro`, `api/src/foro.ts`, `api/migrations/0002_foro.sql` ([foro.md](foro.md)) |

## La llave

Una llave es una clave al azar de 128 bits, escrita en base64url (22 caracteres). El link es `https://pathsto.org/mi-avance/#<clave>`: lo que va después del `#` no viaja en ningún pedido, así que el servidor nunca la ve.

De la clave salen, con HKDF-SHA256 (sal `pathsto-avance`), tres cosas:

- **el id** del blob en el servidor (16 bytes);
- **el token** para escribirlo y borrarlo (32 bytes; el servidor guarda solo su SHA-256);
- **la clave de cifrado** AES-GCM de 256 bits.

El blob es: un byte de versión, un byte que dice si va comprimido con gzip, el IV de 12 bytes y el texto cifrado, con `pathsto-avance:<id>` como dato asociado (así un blob no sirve bajo otro id). Lo que se cifra es el mismo JSON que se baja como archivo (`archivoDe` en `llevar.ts`).

**Por qué id y token salen de la clave.** Así el link solo alcanza para todo: abrir, seguir sincronizando y borrar, desde cualquier dispositivo, sin guardar nada más. La otra opción, un token de escritura aparte que se queda en el dispositivo que creó la llave, deja al otro dispositivo solo leyendo, o obliga a pasar dos cosas. El costo: quien tenga el link también puede cambiar y borrar. La página lo dice así, sin vueltas.

**El nombre.** Mi avance muestra un nombre corto, como `zorro-azul-42`, que sale del id (y el id, de la clave): sirve para reconocer la llave sin mostrarla. Dos dispositivos con la misma llave muestran el mismo nombre. La llave completa solo se ve si se pide, en «Tu llave», con «Mostrar link y QR».

**Sin frase de palabras.** La llave se guarda y se recupera con el link, el QR o el archivo de respaldo. No hay frase de 12 palabras.

## El alias y el aviso para guardar

**El alias** (en la página, «apodo»). Al empezar un camino (en su página y arriba de cada clase) aparece una pregunta chica: «Elegí un apodo (opcional)», con una nota que aclara que no hace falta el nombre real, dónde se muestra y que en la conversación se publica con el mensaje. Se puede saltear (no vuelve a preguntar en ese navegador) y no aparece si ya hay un alias, también si se borró. Es una pregunta para el principio: aparece mientras ese navegador no tiene logros y, si nadie la contesta, se va en la pausa después del primer logro de la clase y no vuelve. Si hay alias, el enlace de arriba lo muestra en lugar de «Mi avance». Se cambia o se borra en Mi avance, en «Tu apodo».

El alias es avance: se guarda en `gufa:alias` como `{alias, fecha}` y, con una llave, viaja cifrado en el blob como lo demás; el servidor no lo ve. La excepción es el foro: al escribir un mensaje, el alias se publica con él, y el formulario lo dice antes ([foro.md](foro.md)). Al juntar gana el escrito más nuevo, también un borrado (alias vacío con su fecha): borrarlo en un dispositivo lo borra en los otros. Hasta 40 caracteres, sin caracteres de control, de dirección ni invisibles (los de ancho cero; el unidor que arma un emoji queda). Con llave, cambiarlo sincroniza enseguida.

Al guardar el alias, si ya hay un logro y no hay llave, la misma tarjeta ofrece crear la llave: un botón que lleva a «Guardar tu avance» en Mi avance (`/mi-avance/#guardar`), donde se crea y se ve el link y el QR para guardarlos. Antes de aprender algo no la ofrece. El foco pasa al «Listo» de la tarjeta, no al botón: un Enter de más no saca de la página. La llave no se crea sola: hace falta guardar el link, y crearla puede pedir Turnstile. Al llegar a `/mi-avance/#guardar`, el foco va al título de la tarjeta (no al botón); al crearla, al mismo título, que pasa a decir «Tu llave».

**El aviso para guardar.** Sin llave y después del primer logro aparece una franja: «Tu avance está solo en este navegador. Con una llave podés recuperarlo y seguir en otro dispositivo, si guardás el link», con «Guardar mi avance» (lleva a `/mi-avance/#guardar`) y «Ahora no» (o Esc, con el foco en el aviso). Antes de aprender algo no aparece. Son logros completar el primer paso de una clase (una clase puede llevar días; la pregunta previa y la decisión antes de leer no cuentan: todavía no es aprender), terminarla, leer una unidad de cápsulas, hacer un repaso (de cápsulas o del verdadero o falso) y corregir un intento del verdadero o falso; cada uno cuenta una vez. «Ahora no» lo saca hasta tener 3 logros más.

Dónde: en una clase, arriba de los pasos, en la pausa entre dos (al pasar a la pantalla siguiente después de completar un paso) o al abrirla, si ya toca; y al final, debajo de «Terminaste la clase», cuando se termina en esa visita (al abrir una clase ya terminada no aparece abajo: correría la página). Se ve uno a la vez. En las otras páginas, arriba del contenido, decidido antes de pintar (no corre la página). Una franja arriba nunca aparece en medio de la lectura ni de un ejercicio: si el logro pasa en esa página, se ve en la próxima. No está en Mi avance, que ya habla del avance, y espera mientras la tarjeta del alias ofrece la llave. Cuando aparece sin recargar no se lleva el foco: lo dice una región viva (`role="status"`). Si se va con el foco adentro («Ahora no», Esc, o «Saltear» y «Cerrar» en la tarjeta del alias), el foco pasa a lo que sigue en la página.

Lo que hace falta para el aviso es de ese navegador y no viaja: `gufa-avisos` (sin «:»), con los logros, cuántos había al descartar y si se salteó la pregunta del alias. Tampoco viaja `gufa-profundizar-<camino>`, si ocultaste las clases para profundizar de un camino ([formato.md](formato.md#clases-esenciales-y-para-profundizar)). Tampoco viaja `gufa-lugar-<atajo>`, la sección donde quedó la lectura de un atajo ([capsulas.md](capsulas.md#el-avance)), ni `gufa-recorrido-<atajo>`, con qué recorrido lo sigue ([atajos.md](atajos.md#recorrido-rápido)).

## Sincronizar

Con llave, el navegador trae lo del servidor, lo junta con lo de acá (`juntar` en `llevar.ts`) y, si quedó distinto de lo que había allá, sube el avance junto con `PUT` y la versión que leyó (`x-version`). Si otro dispositivo escribió en el medio, la API responde 409 y el navegador vuelve a empezar una vez.

Cuándo (`sesion-sincro.ts`, en todas las páginas, y solo si hay llave):

- al abrir una página, si el avance cambió desde la última vez y pasó al menos un minuto, o si pasaron cinco minutos (para traer lo de otro dispositivo);
- cada dos minutos mientras la página está a la vista, con la misma regla;
- al irse a otra pestaña o cerrar, si cambió algo (un avance chico sube con `keepalive`);
- con «Sincronizar ahora», en Mi avance.

Juntar no pierde nada: de los pasos completos queda la unión y de cada fecha la más vieja; los intentos y las respuestas del verdadero o falso se unen por id. De que un tramo está aprobado (`…/evaluacion:aprobada`, `…/terminado`, `…/combinada` y `…/esencial`) queda la fecha más vieja. De una entrega que está distinta en los dos lados queda la más nueva: cada entrega guarda cuándo se escribió (`entregadas`), así una versión vieja de otro dispositivo no pisa la nueva en el servidor (una entrega de antes, sin fecha, pierde contra una con fecha; sin fecha en los dos, queda la de acá). De un repaso de cápsulas queda la fecha más nueva, con su respuesta; de la prueba de un desafío, la más nueva. En las otras respuestas de una clase y en los borradores, si los dos lados tienen algo distinto queda lo de acá. Las preferencias del dispositivo (tema, letra, la barra de contenidos, la voz) no viajan.

**Desmarcar viaja.** Desmarcar un desafío deja una marca con fecha (`desmarcadas` en `gufa:<ámbito>:<materia>/desafios`). Al juntar, de cada desafío gana lo más nuevo: la marca borra una prueba más vieja, y volver a marcarlo después borra la marca. Los otros datos de una clase solo crecen: no hay otra forma de borrar algo.

### Vaciar la lista

En Evaluarte, «Vaciar la lista» y guardar un intento sacan el borrador, y eso viaja (`site/src/lib/borrador.ts`). No tener un borrador no es haberlo vaciado: salir de un dispositivo no vacía el de los demás.

Cada borrador lleva un `id`, que nace al empezar a escribir, cuántas veces lo cambió cada página abierta (`ediciones`; una página que toma lo que dejó otra empieza otra cuenta) y qué vaciados ya conocía (`vio`). Vaciar deja una marca con eso y con una huella del contenido, nunca con el texto. No se usa la hora, así que un reloj desfasado no cambia nada. Al juntar, en esa lista y esa versión:

| El borrador del otro dispositivo | Qué pasa |
|---|---|
| Se empezó después, conociendo el vaciado | Queda en la lista |
| Es el que se vació, o una copia anterior | Se saca |
| Tiene ediciones que el vaciado no había visto | Queda aparte, y la lista sigue vacía |
| No tiene `id` (lo escribió una versión vieja del sitio) | Si es idéntico al vaciado se saca; si no, queda aparte |

Lo que queda aparte se ve en Evaluarte, arriba de la lista, con dos botones: recuperarlo o descartarlo. El aviso no dice de dónde vienen los cambios: puede leerse en el mismo dispositivo que los hizo. Dice que no se borraron al vaciar la lista solo si alguien la vació a mano sin haberlos visto, acá o en otro dispositivo. Si no, por ejemplo entre dos pestañas o al guardar un intento, dice que había otros cambios. Si ya había algo escrito, recuperar cambia uno por el otro y no se pierde ninguno. Si hay dos, quedan los dos; de varias copias del mismo borrador, solo la última. Lo recuperado, lo descartado y lo que se vació después de verlo no vuelve a aparecer en ningún dispositivo, tampoco sus copias anteriores. Lo que quedó aparte en una versión anterior de la lista se ve en la de hoy, con cada casilla en su lugar.

| Clave | Qué es |
|---|---|
| `gufa:<ámbito>:<tramo>/evaluacion:vaciado:<versión>:<id>` | Un vaciado |
| `…/evaluacion:aparte:<versión>:<cuál>` | Algo que quedó aparte |
| `…/evaluacion:resuelto:<versión>:<cuál>` | Ya se descartó; con `en`, sigue en ese borrador; con `paso`, sigue en una versión posterior de la lista |
| `…/evaluacion:copia:<versión>:<cuál>` | La copia del borrador que está en la lista |

La versión va vacía si es la del borrador sin número ([evaluacion.md](evaluacion.md#versiones-de-la-evaluación)). Ninguna de estas claves se reescribe: una versión vieja del sitio las conserva sin conocerlas.

**La copia de la lista.** Una versión vieja del sitio sube su borrador sobre el del servidor. Por eso, al juntar, el de la lista va además en una clave propia, que esa versión conserva: quien había salido lo encuentra al volver. Hay una por lista y por versión. La reemplaza solo una edición que ya la incluye, nunca por la hora ni por el orden en que llegan; si no la incluye, la anterior queda aparte. Vaciar o descartar alcanza también a la copia. Lo recuperado cuenta como resuelto solo mientras el borrador donde sigue esté en algún lado: si se perdió, lo que estaba aparte vuelve a verse.

**Cuando la evaluación cambia de versión.** Mientras la lista de hoy no tiene borrador, muestra el de la última versión que tenga. Al escribir ahí, ese queda marcado como pasado: sigue en su clave, para una página que todavía use esa versión, y no se muestra otra vez. Al vaciar o guardar un intento, la marca del vaciado va en las dos versiones. Si otro dispositivo le había sumado algo al de la anterior, eso no lo cubre ninguna marca, y se ve aparte en la de hoy, con cada casilla en su lugar. Descartarlo o recuperarlo lo saca de la versión anterior. Uno de antes, sin `id`, puede ser el que siguió en la de hoy con un sitio que no dejaba marcas. Si en el mismo dispositivo están los dos y nadie dejó marcas, no se muestra: se marca como pasado al primer cambio en la de hoy o al sincronizar, antes de que se mezcle con lo de otro. Si en su dispositivo era el último y el de la versión nueva llega de otro, queda aparte.

- **Con el foco en la lista** no se saca nada mientras se escribe. Si se sigue escribiendo lo que otro dispositivo vació, queda en la lista. Al volver a la pestaña se ve lo último.
- **Una página que no vio lo último guardado**, por ejemplo con la lista abierta en dos pestañas, no lo pisa: al escribir, vaciar, guardar un intento o recuperar, eso queda aparte.
- **Si no entra algo en el navegador**, primero se guarda lo que queda aparte. La copia de la lista va última: si no entra acá, viaja igual en lo que se sube. Vaciar sin lugar para la marca vacía solo ahí, y la página avisa que la lista puede volver; lo mismo si el intento se guardó y la marca no. Si lo que no entra es el intento, la lista queda como estaba, y la página dice que hay que copiar lo escrito solo si el borrador tampoco se pudo guardar.
- **Restaurar un archivo** pone su borrador en una lista vacía aunque se haya vaciado, con un `id` nuevo. Si hay algo escrito, no lo toca.
- **Guardar un intento** vacía la lista solo si el intento quedó guardado.
- **Un dispositivo con una versión vieja del sitio** sigue viendo su borrador hasta que se actualiza. Cada cambio que haga ahí después del vaciado queda aparte en los demás, porque no se puede saber si es anterior. Lo que subió encima de otro borrador no lo pierde: está la copia. Mientras siga abierto puede volver a subir copias que los demás ya reemplazaron; se sacan en la próxima sincronización de un dispositivo al día. Lo que solo pasó por versiones viejas, sin que lo viera ningún dispositivo al día, se sigue pisando como antes.
- **Dos borradores distintos que nadie vació**: cada dispositivo muestra el suyo en la lista, y el otro, aparte. Una lista que quedó sin nada a mano, sin vaciarla, no pisa lo que escribió otro: solo reemplaza a una copia anterior de lo mismo. Si ninguno de los dos tiene `id`, en la lista queda el de cada dispositivo. Seguir o vaciar un borrador sin `id` que ya estaba en este navegador alcanza también a la copia del servidor.

Lo prueban `tools/borrador.test.mjs` y, en el navegador, `tools/probar-vaciar.mjs`.

## Lo que se puede hacer

Todo está en una sola página, Mi avance (`/mi-avance/`). Arriba, en todas las páginas, «Mi avance» es un solo enlace, sin menú: dice el alias si hay uno y nunca muestra la llave ni su nombre. En la página, primero lo que hiciste (seguir, repasar, la actividad, lo demostrado, los tramos), con un renglón que dice si el avance está solo en este navegador (con un enlace a guardarlo) o también con la llave; y al final, en tres tarjetas (tres columnas en compu, una debajo de la otra en el celu):

- **Tu apodo** (`#alias`): cambiar o borrar el alias.
- **Guardar tu avance** (`#guardar`). Sin llave: «Crear mi llave», que sube la primera copia y muestra el link y el QR para guardarlos (si la API pide Turnstile, la comprobación aparece antes), y «Bajar archivo». Con llave, la tarjeta pasa a «Tu llave»: el nombre y la última sincronización; «Mostrar link y QR» (solo si se pide), «Sincronizar ahora» y «Bajar archivo»; y abajo, «Salir de este dispositivo» y «Borrar del servidor». Arriba de los botones, cuatro renglones dicen lo que hay que saber: quien tenga el link puede ver, cambiar y borrar; si nadie lo usa en un año, la copia vence y después se borra (lo de este navegador queda), y si se pierde no se puede recuperar; el archivo no va cifrado. Si al sincronizar la copia ya no está, queda anotado en la llave (`sinCopia`) y la tarjeta cambia: lo dice, y en lugar de «Mostrar link y QR», «Sincronizar ahora» y «Borrar del servidor» ofrece «Crear un link nuevo», que crea otra llave con el avance de este navegador. Con otra llave se es otro autor en el foro: el aviso dice que los mensajes de la anterior quedan y ya no se pueden borrar.
- **Recuperar tu avance** (`#recuperar`): pegar el link (sin llave) o subir un archivo de respaldo, que se suma a lo de acá. También acepta el archivo de `/api/exportar` de la cuenta de antes.

Detalles:

- **El link abierto** (también desde el QR con la cámara del celu): la página saca la clave de la barra de direcciones apenas la lee y pregunta arriba de todo antes de sumar. Mientras pregunta, no ofrece crear otra llave ni pegar un link.
- **Salir de este dispositivo**: después de preguntar si guardaste el link, sincroniza y recién ahí borra de este navegador la llave, el avance y dónde quedó la lectura de cada atajo (no las preferencias). Si no puede sincronizar y acá hay algo que no se subió, o la copia del servidor ya no está o pudo vencer (un año sin sincronizar), no borra nada: avisa qué se perdería y ofrece cancelar (o bajar el archivo) o salir igual. Lo del servidor queda.
- **Borrar del servidor**: borra el blob. Este navegador se queda con su avance, sin llave, y el link deja de servir.
- **Lo que cambia el avance de este navegador** (recuperar, subir un archivo, salir, o una sincronización que trae algo) vuelve a dibujar la página: la recarga, y el mensaje de lo que pasó se muestra después.
- **Sin saltos.** Qué tarjetas y qué botones se ven con llave o sin ella lo decide un script en línea antes de pintar. Al llegar con `#alias`, `#guardar` o `#recuperar`, el navegador saltaría a la tarjeta antes de que se dibuje lo de arriba, y la tarjeta se correría: ese `#` sale de la dirección hasta que la página carga, y ahí la página va a la tarjeta, le pasa el foco al título (al campo del link, en recuperar) y lo vuelve a poner.
- No hay más direcciones aparte: la página `/avance/` de antes no existe y no redirige (nadie la usaba todavía).

## La API

Bajo `/api`, en el Worker de pathsto.org, con D1. No guarda nada por persona: una fila por llave con el id, el hash del token, el blob, la versión y tres fechas.

| Pedido | Qué hace |
|---|---|
| `GET /api/salud` | `{ok: true}` si la base responde |
| `GET /api/avance` | El tope de tamaño y la clave pública de Turnstile (o `null`) |
| `POST /api/avance/:id` | Crea el blob (`application/octet-stream`, `Authorization: Bearer <token>`, `x-turnstile` si hace falta). 409 si ya existe |
| `GET /api/avance/:id` | Devuelve el blob con `x-version` y renueva su año |
| `PUT /api/avance/:id` | Lo reemplaza si `x-version` es la de ahora (si no, 409 con la versión) |
| `DELETE /api/avance/:id` | Lo borra, también si venció y sigue en la base |

Protecciones: el tope de 1 MiB por blob (413); el límite de pedidos por IP del Rate Limiting de Workers, 60 por minuto en todo `/api/avance` y 5 por minuto para crear (429); Turnstile al crear, si se cargan sus claves; los pedidos que cambian algo con `Origin` de otro sitio, rechazados. La IP solo se usa como clave del límite: no se guarda ni sale en los logs.

**Vencimiento.** La copia del servidor vence al cumplir 365 días (`AVANCE_DIAS_SIN_USO`) sin una lectura ni una escritura que hayan salido bien. Vencer y borrarse son dos momentos:

- Desde que vence, la API responde como si no existiera: 404 al leer y al escribir, y tampoco sirve para el foro. Nada la revive: crear con el mismo id da 409 mientras siga en la base.
- Se borra después, cuando alguien usa la API: cada lectura, escritura o creación que sale bien borra en segundo plano (`waitUntil`) hasta 20 copias vencidas, las más viejas primero. No hay cron. Si nadie usa el sitio, una copia vencida puede seguir en la base, sin que se pueda abrir.
- Un pedido que falla (otro token, una versión vieja, un cuerpo inválido) no renueva el año. Usar el foro, tampoco.
- El avance del navegador no se toca: si la copia venció, sincronizar avisa que no hay nada guardado y todo lo de ese navegador queda. Los mensajes del foro también quedan.

## El foro y las métricas

- **Foro** ([foro.md](foro.md)): para escribir hace falta la llave. El navegador manda el id del blob y su token, como al sincronizar; la API comprueba que el blob exista y guarda solo un hash del id como autor. El nombre que se ve es el alias, si hay, o uno generado de ese hash (no el nombre de la llave).
- **Métricas** ([metricas.md](metricas.md)): siguen siendo anónimas y agregadas. Nada de la llave ni del id viaja en ellas.
