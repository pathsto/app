# Llevar tu avance

Paths To no tiene cuentas. Lo que estudiás (los pasos de cada clase, tus respuestas, tus entregas, los intentos de la evaluación, las cápsulas leídas) queda en el navegador, en `localStorage`, con claves `gufa:*`. Para seguir en otro dispositivo hay una **llave**: el navegador cifra tu avance y sube solo el bulto cifrado; la llave es un link, y quien lo tiene abre el avance. Es la idea de los links de Excalidraw.

| Pieza | Dónde |
|---|---|
| Qué es avance, juntar dos avances, el archivo | `site/src/lib/llevar.ts` (tests en `tools/llevar.test.mjs`) |
| La llave: derivar, cifrar, descifrar, el link | `site/src/lib/llave.ts` |
| El nombre corto de la llave | `site/src/lib/nombres.ts` (tests en `tools/nombres.test.mjs`) |
| Crear, recuperar, sincronizar, salir, borrar, bajar y subir | `site/src/lib/sesion-cliente.ts` |
| El menú de arriba | `site/src/components/Encabezado.astro`, `site/src/lib/sesion-menu.ts` |
| El alias y el aviso para guardar | `site/src/lib/avisos.ts` (tests en `tools/avisos.test.mjs`), `site/src/lib/avisos-cliente.ts`, `site/src/components/PreguntaAlias.astro`, `site/src/components/AvisoGuardar.astro` |
| La página | `site/src/pages/[...idioma]/avance.astro`, `site/src/lib/llevar-pagina.ts` |
| La API | `api/src/app.ts`, `api/migrations/0001_bultos.sql`, en el Worker de pathsto.org ([cloudflare.md](cloudflare.md)) |

## La llave

Una llave es una clave al azar de 128 bits, escrita en base64url (22 caracteres). El link es `https://pathsto.org/avance/#<clave>`: lo que va después del `#` no viaja en ningún pedido, así que el servidor nunca la ve.

De la clave salen, con HKDF-SHA256 (sal `pathsto-avance`), tres cosas:

- **el id** del bulto en el servidor (16 bytes);
- **el token** para escribirlo y borrarlo (32 bytes; el servidor guarda solo su SHA-256);
- **la clave de cifrado** AES-GCM de 256 bits.

El bulto es: un byte de versión, un byte que dice si va comprimido con gzip, el IV de 12 bytes y el texto cifrado, con `pathsto-avance:<id>` como dato asociado (así un bulto no sirve bajo otro id). Lo que se cifra es el mismo JSON que se baja como archivo (`archivoDe` en `llevar.ts`).

**Por qué id y token salen de la clave.** Así el link solo alcanza para todo: abrir, seguir sincronizando y borrar, desde cualquier dispositivo, sin guardar nada más. La otra opción, un token de escritura aparte que se queda en el dispositivo que creó la llave, deja al otro dispositivo solo leyendo, o obliga a pasar dos cosas. El costo: quien tenga el link también puede cambiar y borrar. La página lo dice así, sin vueltas.

**El nombre.** El menú de arriba muestra un nombre corto, como `zorro-azul-42`, que sale del id (y el id, de la clave): sirve para reconocer la llave sin mostrarla. Dos dispositivos con la misma llave muestran el mismo nombre. La llave completa solo se ve si se pide, en «Tu llave», con el link y un código QR.

**Sin frase de palabras.** La llave se guarda y se recupera con el link, el QR o el archivo de respaldo. No hay frase de 12 palabras.

## El alias y el aviso para guardar

**El alias.** Al empezar un camino (en su página y arriba de cada clase) aparece una pregunta chica: «¿Cómo querés que te llamemos? (opcional)», con una línea que aclara que no hace falta el nombre real. Se puede saltear (no vuelve a preguntar en ese navegador) y no aparece si ya hay un alias, también si se borró. Es una pregunta para el principio: aparece mientras ese navegador no tiene logros y, si nadie la contesta, se va en la pausa después del primer logro de la clase y no vuelve. Si hay alias, el menú de arriba lo muestra en lugar de «Mi avance» o del nombre de la llave, que pasa adentro del menú («Llave zorro-azul-42»). Se cambia o se borra en Mi avance (`/mi-avance/#alias`; el menú lleva ahí con «Cómo te llamamos»).

El alias es avance: se guarda en `gufa:alias` como `{alias, fecha}` y, con una llave, viaja cifrado en el bulto como lo demás; el servidor no lo ve. Al juntar gana el escrito más nuevo, también un borrado (alias vacío con su fecha): borrarlo en un dispositivo lo borra en los otros. Hasta 40 caracteres, sin caracteres de control, de dirección ni invisibles (los de ancho cero; el unidor que arma un emoji queda). Con llave, cambiarlo sincroniza enseguida.

Al guardar el alias, si ya hay un logro y no hay llave, la misma tarjeta ofrece crear la llave: un botón que lleva a «Crear tu llave» en `/avance/#crear`, donde se ve el link y el QR para guardarlos. Antes de aprender algo no la ofrece. El foco pasa al «Listo» de la tarjeta, no al botón: un Enter de más no saca de la página. La llave no se crea sola: hace falta guardar el link, y crearla puede pedir Turnstile. Al llegar a `/avance/#crear`, el foco va al título de la tarjeta (no al botón); al crearla, al título de «Tu llave».

**El aviso para guardar.** Sin llave y después del primer logro aparece una franja: «Tu avance está solo en este navegador. Con una llave podés recuperarlo y seguir en otro dispositivo, si guardás el link», con «Guardar mi avance» (lleva a `/avance/#crear`) y «Ahora no» (o Esc, con el foco en el aviso). Antes de aprender algo no aparece. Son logros completar el primer paso de una clase (una clase puede llevar días; la pregunta previa y la decisión antes de leer no cuentan: todavía no es aprender), terminarla, leer una unidad de cápsulas, hacer un repaso (de cápsulas o del verdadero o falso) y corregir un intento del verdadero o falso; cada uno cuenta una vez. «Ahora no» lo saca hasta tener 3 logros más.

Dónde: en una clase, arriba de los pasos, en la pausa entre dos (al pasar a la pantalla siguiente después de completar un paso) o al abrirla, si ya toca; y al final, debajo de «Terminaste la clase», cuando se termina en esa visita (al abrir una clase ya terminada no aparece abajo: correría la página). Se ve uno a la vez. En las otras páginas, arriba del contenido, decidido antes de pintar (no corre la página). Una franja arriba nunca aparece en medio de la lectura ni de un ejercicio: si el logro pasa en esa página, se ve en la próxima. No está en `/avance/` ni en Mi avance, que ya hablan del avance, y espera mientras la tarjeta del alias ofrece la llave. Cuando aparece sin recargar no se lleva el foco: lo dice una región viva (`role="status"`). Si se va con el foco adentro («Ahora no», Esc, o «Saltear» y «Cerrar» en la tarjeta del alias), el foco pasa a lo que sigue en la página.

Lo que hace falta para el aviso es de ese navegador y no viaja: `gufa-avisos` (sin «:»), con los logros, cuántos había al descartar y si se salteó la pregunta del alias.

## Sincronizar

Con llave, el navegador trae lo del servidor, lo junta con lo de acá (`juntar` en `llevar.ts`) y, si quedó distinto de lo que había allá, sube el avance junto con `PUT` y la versión que leyó (`x-version`). Si otro dispositivo escribió en el medio, la API responde 409 y el navegador vuelve a empezar una vez.

Cuándo (`sesion-menu.ts`, en todas las páginas, y solo si hay llave):

- al abrir una página, si el avance cambió desde la última vez y pasó al menos un minuto, o si pasaron cinco minutos (para traer lo de otro dispositivo);
- cada dos minutos mientras la página está a la vista, con la misma regla;
- al irse a otra pestaña o cerrar, si cambió algo (un avance chico sube con `keepalive`);
- con «Sincronizar ahora», en el menú o en la página.

Juntar no pierde nada: de los pasos completos queda la unión y de cada fecha la más vieja; los intentos y las respuestas del verdadero o falso se unen por id. De una entrega que está distinta en los dos lados queda la más nueva: cada entrega guarda cuándo se escribió (`entregadas`), así una versión vieja de otro dispositivo no pisa la nueva en el servidor (una entrega de antes, sin fecha, pierde contra una con fecha; sin fecha en los dos, queda la de acá). De un repaso de cápsulas queda la fecha más nueva, con su respuesta; de la prueba de un desafío, la más nueva. En las otras respuestas de una clase y en los borradores, si los dos lados tienen algo distinto queda lo de acá. Las preferencias del dispositivo (tema, letra, la barra de contenidos, la voz) no viajan.

**Desmarcar viaja.** Desmarcar un desafío deja una marca con fecha (`desmarcadas` en `gufa:<ámbito>:<materia>/desafios`). Al juntar, de cada desafío gana lo más nuevo: la marca borra una prueba más vieja, y volver a marcarlo después borra la marca. Los otros datos solo crecen: no hay otra forma de borrar algo de una clase.

## Lo que se puede hacer

En `/avance/` (el menú de arriba lleva a cada parte):

- **Crear tu llave**: sube la primera copia y muestra el link y el QR para guardarlos. Si la API pide Turnstile, la página muestra la comprobación antes.
- **Recuperar tu avance**: pegar el link, o abrirlo (también desde el QR con la cámara del celu). La página saca la clave de la barra de direcciones apenas la lee y pregunta antes de sumar. Lo que trae se suma a lo de acá.
- **Tu llave**: el nombre siempre; el link y el QR solo si se pide.
- **Archivo de respaldo**: bajar el avance como JSON (sin cifrar, sin servidor) y subirlo en otro navegador, que lo suma. También acepta el archivo de `/api/exportar` de la cuenta de antes.
- **Salir de este dispositivo**: después de preguntar si guardaste el link, sincroniza y recién ahí borra de este navegador la llave y el avance (no las preferencias). Si no puede sincronizar y acá hay algo que no se subió, no borra nada: avisa que eso se perdería y ofrece cancelar (o bajar el archivo) o salir igual. Lo del servidor queda.
- **Borrar del servidor**: borra el bulto. Este navegador se queda con su avance, sin llave, y el link deja de servir.

## La API

Bajo `/api`, en el Worker de pathsto.org, con D1. No guarda nada por persona: una fila por llave con el id, el hash del token, el bulto, la versión y tres fechas.

| Pedido | Qué hace |
|---|---|
| `GET /api/salud` | `{ok: true}` si la base responde |
| `GET /api/avance` | El tope de tamaño y la clave pública de Turnstile (o `null`) |
| `POST /api/avance/:id` | Crea el bulto (`application/octet-stream`, `Authorization: Bearer <token>`, `x-turnstile` si hace falta). 409 si ya existe |
| `GET /api/avance/:id` | Devuelve el bulto con `x-version`. Anota el uso una vez por día |
| `PUT /api/avance/:id` | Lo reemplaza si `x-version` es la de ahora (si no, 409 con la versión) |
| `DELETE /api/avance/:id` | Lo borra |

Protecciones: el tope de 1 MiB por bulto (413); el límite de pedidos por IP del Rate Limiting de Workers, 60 por minuto en todo `/api/avance` y 5 por minuto para crear (429); Turnstile al crear, si se cargan sus claves; los pedidos que cambian algo con `Origin` de otro sitio, rechazados. La IP solo se usa como clave del límite: no se guarda ni sale en los logs. Una vez por día, el cron borra los bultos que nadie leyó ni escribió en un año (`AVANCE_DIAS_SIN_USO`).

## El foro y las métricas

- **Foro** ([foro.md](foro.md)): sin cuentas, la autoría puede salir de la llave. El nombre corto ya es estable y sale de un hash; para firmar mensajes alcanza con derivar otra clave de la misma llave (otra etiqueta de HKDF) y mandar una prueba de que se la tiene, sin mostrar el id del bulto. Sin llave, un token al azar guardado en el navegador sirve igual, aunque se pierde al borrar los datos del navegador.
- **Métricas** ([metricas.md](metricas.md)): siguen siendo anónimas y agregadas. Nada de la llave ni del id viaja en ellas.
