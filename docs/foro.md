# Foro por tramo, anónimo y que ayude

Un lugar por tramo (y otro por clase) para preguntar y darse una mano, en cada idioma. Sin cuentas ni mails: para escribir alcanza con haber guardado el avance con una llave ([llevar-avance.md](llevar-avance.md)), y el nombre que se ve es el alias, si se eligió, o uno generado. Tiene que ayudar sin molestar.

Este documento reemplaza al diseño de diciembre de 2026 (FRA-1199), que suponía cuentas y la API vieja en Postgres (Hono + Postgres en momo). Esa API ya no existe; de aquel diseño quedan la forma (cerrado por defecto, texto plano, reportes que pliegan solos) y el código de conducta.

## Recomendación

**Tablas propias en la D1 del Worker de pathsto.org, detrás de `/api/foro`, con la llave de «Llevar mi avance» como permiso para escribir.** Ningún servicio gratuito deja escribir sin otra cuenta (GitHub, Google o una propia) y casi todos cargan un script pesado de otro dominio (abajo, [Dónde vive](#dónde-vive)). Con tablas propias el foro usa la misma llave y el mismo alias que el resto del sitio, se ve igual y no suma servidores ni servicios: vive en la misma base que los blobs cifrados.

## Qué ve quien estudia

- **Al final de la página, cerrado.** En la página del tramo, el último plegable: «Conversación del tramo». En cada clase, después de «Sobre esta clase»: «Conversación de esta clase», con un enlace a la del tramo. Es un `<details>`: hasta que alguien lo abre no se pide nada a la API ni se baja el código del foro. Sin ventanas emergentes ni avisos. Con `#foro` en la dirección se abre solo.
- **Una conversación, no hilos.** Los mensajes en orden, sin títulos ni respuestas anidadas: es lo más simple que sirve para un tramo. Se ven los últimos 50 y, si hay más, «Ver mensajes anteriores».
- **Cada idioma tiene la suya.** La de `/en/…` es otra que la de la página en castellano: cada quien escribe en su idioma.
- **Un tramo común** (el de una base que usan varios caminos) tiene una sola conversación en todos los caminos, como el avance: el hilo usa el ámbito del tramo, no el camino.
- **Leer** no pide nada. **Escribir** pide la llave. Sin llave, en lugar del formulario dice «Para escribir hace falta guardar tu avance con una llave» con un enlace a Mi avance (`#guardar`).
- **El nombre**: arriba del botón dice con qué nombre se publica («Se publica con tu alias, Ana» o «con un nombre al azar, puma-cobalto-42») y lleva a cambiar el alias en Mi avance. El mensaje queda con el nombre que tenía al escribirse.
- **Texto plano.** Se muestra con `textContent` y `white-space: pre-wrap`: los saltos de línea se ven, el HTML queda como texto y los links no se pueden tocar. Hasta 2000 caracteres (en caracteres, no en bytes: un emoji cuenta uno) y hasta dos links.
- **Lo propio**: los mensajes de este navegador dicen «(vos)» y tienen «Borrar», que pide un segundo toque («Sí, borrar») en el mismo lugar. Cuáles son los propios lo dice la API: el navegador lee con la llave (los mismos encabezados que para escribir) y cada mensaje trae `tuyo`. Así, quien recupera su llave en otro navegador ve «Borrar» en lo suyo, y otra llave en el mismo navegador (después de salir, o recuperando otra) no ve como suyo lo de la anterior. No se guarda nada en el navegador (antes era `gufa-foro-mios`, que se borra si quedó).
- **La llave de ahora, en cada pestaña.** Si la llave cambia mientras el foro está abierto (salir, crear o recuperar otra, en esta pestaña o en otra: eventos `gufa:llave` y `storage`), la conversación se vuelve a cargar con la nueva.
- **El borrador es de la llave.** Mientras se escribe queda en `sessionStorage` de esa pestaña, por llave y por hilo: `gufa-foro-borrador/<quién>/<hilo>`, donde quién son los primeros 16 caracteres del autor (un hash del id del blob, no la llave) o `sin-llave`. Vuelve al campo si se recarga la página con la misma llave, vale 24 horas desde la última vez que se tocó, «Descartar borrador» lo borra y publicar también. En cada pestaña solo vive el de la llave de ahora: al abrir el foro o cuando la llave cambia (salir o entrar con otra, en esa pestaña o en otra) se borran los de otras llaves y los vencidos, y si se borró uno que valía se avisa. Así lo que escribió A nunca aparece en el campo de B. `salir()` también borra los borradores de su pestaña. Sin llave no hay campo, así que no se escribe borrador; el lugar `sin-llave` queda aparte de los de cualquier llave. Si hay algo guardado como llave pero no se puede leer o no es una llave (JSON roto, clave vacía o que no es texto, o la lectura falla), no se lo toma como «sin llave»: no se borra ningún borrador, no hay campo y se dice que la llave no se puede leer. Cuando la llave cambia, el campo de la anterior se quita enseguida, antes de derivar la nueva. Si una publicación se confirma después de que el foro se volvió a armar, «Publicado» se dice igual (una vez) y lo publicado deja de ser borrador solo si es la misma versión (por llave, hilo y edición, no por texto). Límite: si en cambio la publicación falla después de que el foro ya se volvió a armar, no se avisa de ese error (no se reenvía ni se dice que se publicó); el borrador sigue la regla de la llave: con otra llave se borra, con una ilegible queda. Antes de publicar, reportar o borrar se vuelve a mirar la llave guardada: si cambió, no se manda nada y se avisa.
- **Reportar** lo ajeno: «Reportar» abre, en el mismo lugar, los cuatro motivos (spam o publicidad, agresión o discriminación, datos personales, otra cosa) y «Enviar reporte». La confirmación queda al lado del mensaje: «Reporte enviado. Si se reporta varias veces, el mensaje queda plegado…», o «Con este, el mensaje quedó plegado».
- **Lo plegado** (abajo, [Reportes](#reportes)) queda en su lugar, cerrado: «Mensaje plegado: lo reportaron varias veces» y «Ver igual», que lo abre ahí mismo. No se promete una revisión: nadie revisa cada reporte. El dueño puede borrarlo o volver a abrirlo ([Moderar](#moderar)) si lo mira.
- **Lo borrado** deja su lugar: «Mensaje borrado», así la conversación se sigue entendiendo.
- **El foco** no se pierde en la página: al publicar va al mensaje nuevo; al reportar o borrar, al aviso al lado del mensaje; con «Ver mensajes anteriores», al primero que llegó (el botón desaparece si no hay más); con «Ver igual», al mensaje abierto.
- **Sin notificaciones ni mails**: se vuelve a mirar cuando uno quiere.
- **No se indexa**: la conversación se carga con JS y la API responde con `x-robots-tag: noindex`.

Lo que se toca mide 44 px de alto (los botones de reportar y borrar, cada motivo). «Reportar», «Borrar» y «Ver igual» son botones secundarios chicos (borde, sin fondo), no el primario azul de las páginas de estudio. El borde del campo de texto usa `--borde-control` (3:1 o más sobre el fondo, en claro y en oscuro). A 320 px no corre nada de costado.

### Código de conducta (al lado del botón)

> Preguntá sin vergüenza y respondé como te gustaría que te respondan. Sin datos personales tuyos ni de nadie, sin pasar las respuestas de las evaluaciones y sin publicidad. Lo que rompe esto se puede reportar, y lo que se reporta varias veces queda plegado.

## Quién escribe

La llave del navegador ya da, con HKDF, el id del blob y su token ([llevar-avance.md](llevar-avance.md), «La llave»). Para escribir, reportar o borrar lo propio el navegador manda los mismos dos que usa para sincronizar: `Authorization: Bearer <token>` y `x-avance: <id>`. La API comprueba que el blob exista y que el token sea el suyo, y de ahí saca el **autor**: `sha256("foro:" + id)`. Guarda solo eso, nunca el id ni el token.

- **Por qué la llave y no un token suelto.** Crear una llave ya pasa por el límite por IP (5 por minuto) y, si está configurado, Turnstile: es el freno al spam de cuentas descartables, sin sumar otro. Y quien escribe desde dos dispositivos con la misma llave es la misma persona, con el mismo nombre generado y pudiendo borrar lo suyo desde los dos.
- **El nombre generado** sale del autor con las listas de `nombres.ts` (dos palabras y un número), no del id: no es el nombre de la llave que se ve en Mi avance, así no sirve para reconocerla. Lo calculan igual el navegador (para decirlo antes de escribir) y la API (que manda).
- **El alias** lo manda el navegador al escribir: el servidor no lo conoce de otra forma, porque en el blob va cifrado. La API lo limpia como Mi avance (`limpiarAlias`: 40 caracteres, sin control, dirección ni invisibles). Un alias con la forma exacta de un nombre generado que no es el propio (`puma-cobalto-42`) no pasa y se publica con el generado: sería hacerse pasar por otra persona. Dos personas pueden elegir el mismo alias; el foro no lo impide.
- **Si el blob se borra** («Borrar del servidor») **o vence** (un año sin leerlo ni escribirlo), o se pierde la llave, lo escrito queda, pero ya no se puede borrar desde el navegador: lo borra el dueño. Una llave nueva es otro autor, con otro nombre generado.
- **Anonimato honesto.** El nombre esconde a la persona de quienes leen, no de quien administra la base: en D1, el autor de cada mensaje y el id de cada blob están en tablas vecinas, y quien tenga la base puede ver qué blob escribió qué. Lo que no hay es nada que diga quién es: ni mails, ni IPs, ni cookies, ni el contenido del blob, que va cifrado.

## Moderación mínima

| Qué | Cómo |
|---|---|
| Largo | De 2 a 2000 caracteres, hasta dos links (`http://`, `https://` o `www.`). El texto se limpia antes: NFC, sin caracteres de control ni invisibles, sin blancos al final de cada renglón, una línea en blanco seguida como mucho |
| Seguidos | 4 por minuto por autor, entre mensajes y reportes, con el Rate Limiting de Workers (binding `LIMITE_FORO`, clave `m:<autor>` o `r:<autor>`): cuenta en memoria y no guarda nada |
| Por día | `FORO_POR_DIA` mensajes (30) por autor en 24 horas, contados en la base |
| Repetidos | El mismo texto del mismo autor dos veces en 24 horas no se publica |
| Por IP | Todo `/api/foro`, también leer, con su propio límite: `LIMITE_FORO_IP`, 30 por minuto, aparte del de `/api/avance` (`LIMITE`), así leer el foro no gasta lo que hace falta para sincronizar. La IP no se guarda |
| Reportes | Con llave, uno por persona y por mensaje, nunca el propio. Con `FORO_REPORTES` reportes (3) que cuentan, de personas distintas, el mensaje se pliega solo (abajo) |
| Borrar lo propio | Con la misma llave que lo escribió |
| El dueño | Con un token secreto, sin panel (abajo, [Moderar](#moderar)) |

### Reportes

Crear una llave no cuesta nada (5 por minuto por IP y, si está, Turnstile): si cualquier reporte contara, con tres llaves recién hechas se podría hacer desaparecer cualquier mensaje. Por eso:

- **Solo cuentan los reportes de llaves con un día o más** (`HORAS_PARA_CONTAR`, 24 horas desde `bultos.creado`). Se decidió por antigüedad y no por avance: el avance va cifrado, el servidor no lo ve, y subir una versión nueva (`bultos.version`) no cuesta nada; el tiempo no se puede apurar. Quien recién empieza puede reportar igual: su reporte se guarda (`foro_reportes.cuenta = 0`) y el dueño lo ve en `/reportados`, pero no pliega.
- **Plegar, no esconder.** Con `FORO_REPORTES` (3) reportes que cuentan, el mensaje pasa a `plegado`: la API lo sigue mandando entero y la página lo muestra cerrado con «Ver igual». Así, aunque alguien junte tres llaves viejas, lo peor que logra es que haya que tocar un botón para leer un mensaje. El dueño lo borra (`DELETE`) o lo vuelve a abrir y olvida sus reportes (`/mostrar`).

Desde otro sitio no se escribe: todo lo que cambia algo pide `Origin` del sitio (si el navegador lo manda), cuerpo `application/json` y los encabezados de la llave, así que el navegador pregunta antes (CORS) y la API no contesta que sí.

## Moderar

No hay panel ni moderadores con cuenta: el dueño usa un token, guardado como secreto del Worker.

```sh
npx wrangler secret put FORO_ADMIN_TOKEN        # 32 caracteres o más; uno al azar: openssl rand -base64 32
```

Sin el secreto (o con uno de menos de 32 caracteres) no hay dueño: nadie puede borrar lo ajeno ni volver a abrir lo plegado. Con él, desde cualquier lado con `curl`:

```sh
T=…                                                         # el token
curl -s https://pathsto.org/api/foro/reportados -H "authorization: Bearer $T"          # lo reportado (también por llaves nuevas): texto, motivos, reportes que cuentan y todos
curl -s -X DELETE https://pathsto.org/api/foro/123 -H "authorization: Bearer $T"       # borrar el mensaje 123
curl -s -X POST https://pathsto.org/api/foro/123/mostrar -H "authorization: Bearer $T" # volver a abrirlo y olvidar sus reportes
```

Para mirar o arreglar algo más, la base misma: `npx wrangler d1 execute DB --remote --command "select …"`.

## La API

Bajo `/api/foro`, en el mismo Worker y la misma D1 que los avances (`api/src/foro.ts`, lo que comparten el navegador y la API en `site/src/lib/foro.ts`).

| Pedido | Qué hace |
|---|---|
| `GET /api/foro?hilo=<hilo>[&antes=<id>]` | Los últimos 50 mensajes del hilo, en orden, y `mas` si hay anteriores (con `antes`, los anteriores a ese id). Con la llave (opcional), cada mensaje trae `tuyo`; con una llave que no es, se lee igual, sin `tuyo`. Lo plegado va entero, con `estado: "plegado"`; de lo borrado, solo el lugar: id, fecha y estado |
| `POST /api/foro` | Escribir: `{hilo, texto, alias}`, con la llave. 201 con el mensaje |
| `POST /api/foro/:id/reportes` | Reportar: `{motivo}`, con la llave. Dice si quedó plegado (`plegado`) |
| `DELETE /api/foro/:id` | Borrar: con la llave que lo escribió o con el token del dueño. Vacía el texto y el nombre y deja el lugar |
| `GET /api/foro/reportados` | El dueño: lo que tiene algún reporte, con texto, motivos, `reportes` (los que cuentan) y `todos` |
| `POST /api/foro/:id/mostrar` | El dueño: volver a abrir lo plegado y olvidar los reportes |

El hilo es `<idioma>/<ámbito>/<tramo>` o `<idioma>/<ámbito>/<tramo>/<clase>` (`es/base/logica`, `en/base/logica/01`). La API controla la forma (idioma `es` o `en`, ids en minúsculas con guiones, la clase con dos cifras), no que el tramo exista: un hilo de un tramo que no existe no lo muestra ninguna página.

Errores con `codigo`, que el navegador traduce: `corto`, `largo`, `links`, `repetido` (409), `limite` y `dia` (429), `sin-llave` (401 sin llave, 403 si el blob ya no está), `propio`.

## Las tablas

`api/migrations/0002_foro.sql`. Solo agrega tablas: no toca `bultos`.

```sql
create table foro_mensajes (
  id        integer primary key autoincrement,
  hilo      text not null,                 -- es/base/logica[/01]
  autor     text not null,                 -- sha256("foro:" + id del blob); nunca se muestra
  nombre    text not null,                 -- el alias o el generado, como era al escribir
  texto     text not null,                 -- '' si se borró
  estado    text not null default 'visible' check (estado in ('visible', 'plegado', 'borrado')),
  reportes  integer not null default 0,     -- los reportes que cuentan
  creado    text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create table foro_reportes (
  mensaje_id integer not null references foro_mensajes (id) on delete cascade,
  autor      text not null,
  motivo     text not null check (motivo in ('spam', 'agresion', 'datos', 'otro')),
  cuenta     integer not null default 1 check (cuenta in (0, 1)),  -- 1 si la llave tenía un día o más
  creado     text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  primary key (mensaje_id, autor)
);
```

Con índices por hilo (para leer), por autor y fecha (para el límite por día y los repetidos) y uno parcial de lo reportado. Antes de desplegar, la migración: `npx wrangler d1 migrations apply DB --remote` ([cloudflare.md](cloudflare.md), «La base D1»).

## Peso

El plegable suma unos 460 bytes de HTML por página y un script de unos 400 bytes que se baja una vez. El código del foro (`foro-cliente.ts`, unos 7 KB sin comprimir) se baja recién al abrirlo, con lo que comparte con el resto del sitio (la llave, los textos), que en una clase ya está en caché. Ninguna librería nueva. Medido con `tools/peso.mjs` en el camino de ejemplo: ninguna página pasa los topes ([peso.md](peso.md)).

## Cómo se prueba

```sh
node --test tools/foro.test.mjs        # el hilo, limpiar el mensaje, links, autor y nombre, los textos en los dos idiomas
npm test -w api                        # la API del foro contra una D1 local (api/test/foro.test.ts)
CONTENT_DIR=tools/ejemplo BASES=tools/ejemplo-base npm run build
node tools/probar-local.mjs            # el Worker en wrangler dev con D1 local: leer, escribir, reportar y borrar de verdad
CONTENT_DIR=tools/ejemplo BASES=tools/ejemplo-base node tools/probar-navegador.mjs   # el plegable, con una API falsa
```

A mano: `npm run local`, crear una llave en `http://localhost:8787/mi-avance/`, abrir un tramo y su «Conversación del tramo» al final. Para moderar en local, `npm run local -- --var FORO_ADMIN_TOKEN:<32 caracteres o más>`.

## Lo que queda afuera, a propósito

- Respuestas anidadas, «Me sirvió», hilos con título: si la conversación de un tramo crece mucho, se puede sumar después sin cambiar lo guardado.
- Editar un mensaje: se borra y se escribe de nuevo.
- Suspender a alguien: con el token del dueño se borra lo que escribió; un autor que insiste se puede frenar a mano en la base. Si hace falta seguido, una tabla de autores frenados.
- Avisos cuando responden.

## Dónde vive

Las opciones que se miraron en diciembre de 2026, con cuentas, siguen valiendo sin ellas:

| Opción | ¿Sin otra cuenta? | Costo | Peso en la página | Problema |
|---|---|---|---|---|
| **Tablas propias** (D1 en el Worker) | Sí, con la llave | Nada extra | Lo que programemos, y solo al abrir el foro | Moderación y freno al spam los hacemos nosotros |
| giscus | No: hay que entrar con GitHub | Gratis | Un iframe con su script | Saca a quien no tiene GitHub y muestra su usuario real |
| Utterances | No: hay que entrar con GitHub | Gratis | Un iframe | Lo mismo que giscus |
| Discourse | No: cuentas propias | Plan gratis alojado: 2 personas de staff, 500.000 vistas por mes, 10 categorías. Pago desde 100 USD por mes | Pesado, es otro sitio | 10 categorías no alcanzan para una por tramo |
| Remark42 | Tiene entrada anónima, pero con sus propias cuentas | Gratis, instalándolo uno mismo | Liviano | Necesita una máquina propia corriendo, justo lo que se dejó ([cloudflare.md](cloudflare.md)) |
| Durable Objects (Cloudflare) | Sí, programándolo | Gratis con SQLite | Lo que programemos | Una segunda base además de D1, sin ventaja para este tamaño |

## Fuentes

Consultadas el 15 de diciembre de 2026 (las de Rate Limiting y D1, el 18):

- giscus: <https://giscus.app/>
- Utterances: <https://utteranc.es/>
- Discourse, precios: <https://www.discourse.org/pricing>
- Remark42: <https://remark42.com/>
- Durable Objects, precios: <https://developers.cloudflare.com/durable-objects/platform/pricing/>
- Rate Limiting de Workers: <https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/>
- D1, límites: <https://developers.cloudflare.com/d1/platform/limits/>
