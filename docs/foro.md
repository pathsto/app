# Foro por materia, anónimo y que ayude

Diseño (FRA-1199), ya construido: lo que quedó distinto o más preciso está en [Cómo quedó construido](#cómo-quedó-construido). Un lugar por materia para preguntar y ayudarse, con el nombre de usuario que pone el sistema (dos o tres palabras al azar, como «condor-cobalto»; lo construye en paralelo el trabajo de cuentas anónimas). Tiene que ayudar sin molestar.

## Recomendación

**Tablas propias en nuestra Postgres, detrás de la API que ya existe.** Ningún servicio gratuito deja escribir con nuestro nombre generado sin pedir otra cuenta (GitHub, Google o una propia), y casi todos cargan un script pesado de otro dominio. Con tablas propias el foro usa la misma sesión, el mismo nombre, el mismo borrado de cuenta y se ve como el resto del sitio. Arrancar chico: hilos por materia, respuestas, reportes y un moderador.

## Dónde vive

| Opción | ¿Anónimo con nuestro nombre? | Costo | Peso en la página | Problema |
|---|---|---|---|---|
| **Tablas propias** (Postgres + Hono) | Sí | Nada extra | Lo que programemos: un poco de JS que carga solo al abrir el foro | Moderación y freno al spam los hacemos nosotros |
| giscus | No: hay que entrar con GitHub | Gratis | Un iframe con su script | Saca a quien no tiene GitHub y muestra su usuario real |
| Utterances | No: hay que entrar con GitHub | Gratis | Un iframe | Lo mismo que giscus |
| Discourse | No: cuentas propias | Plan gratis alojado: 2 personas de staff, 500.000 vistas por mes, 10 categorías. Pago desde 100 USD por mes | Pesado, es otro sitio | 10 categorías no alcanzan para una por materia. Instalarlo uno mismo pide un servidor con 1 GB de RAM como mínimo |
| Remark42 | Tiene entrada anónima, pero con sus propias cuentas | Gratis, solo instalándolo uno mismo | Liviano | Necesita una máquina propia corriendo, que es justo lo que queremos dejar ([docs/cloudflare.md](cloudflare.md)) |
| Cusdis | No se pudo ver: su sitio no respondía | — | — | — |
| Durable Objects (Cloudflare) | Sí, programándolo | Gratis con SQLite: 100.000 pedidos y 100.000 filas escritas por día | Lo que programemos | Una segunda base además de Postgres, sin ninguna ventaja para este tamaño |

Las tablas propias además se llevan bien con el plan de Cloudflare: viven en la misma base (Neon) y pasan con el mismo `pg_dump`.

## Cómo se ve

- **Cerrado por defecto.** Al pie de cada clase, un renglón: «Preguntas sobre esta materia (12)», hecho con `<details>`. Hasta que alguien lo abre no se pide nada a la API ni se carga el código del foro: la clase pesa lo mismo que hoy.
- **En la página de la materia**, una sección «Foro» con todos los hilos de la materia. Desde una clase, se ven primero los hilos de esa clase y abajo un link a los demás.
- **Leer** no pide cuenta. **Escribir** pide sesión: el nombre generado sale de ahí. El mail nunca se muestra.
- Un **hilo** tiene título, texto y, si se abrió desde una clase, el número de la clase. Las **respuestas** van en orden, sin anidar. Quien abrió el hilo puede marcar una respuesta como «Me sirvió»: el hilo queda resuelto y esa respuesta sube.
- **Texto plano**: saltos de línea y bloques de código con tres comillas invertidas, nada más. Se muestra con `textContent`, sin HTML. Los links se ven como texto con `rel="nofollow ugc"`. Sin imágenes ni archivos. Hasta 4.000 caracteres.
- **Sin notificaciones ni mails** en la primera versión: se vuelve a mirar cuando uno quiere. Si después hace falta, un «avisarme si responden» que se apague solo.
- No se indexa en buscadores: se carga con JS y además va `noindex` en lo que devuelve la API.

## Moderación y reportes

- **Reportar**: cualquiera con sesión, una vez por mensaje, con un motivo de una lista corta (spam, agresión, datos personales, otro). Con **3 reportes de cuentas distintas** el mensaje se oculta solo hasta que lo mire un moderador.
- **Moderadores**: una lista de mails en la configuración (`MODERADORES`, como `ALLOWED_EMAILS`). Tienen una página con lo reportado y pueden ocultar, volver a mostrar y suspender a una cuenta de escribir en el foro por un tiempo.
- **Registro**: toda acción de moderación queda anotada (quién, qué, cuándo y por qué). Quien escribió ve que su mensaje se ocultó y por qué.
- Un mensaje oculto deja su lugar: «Mensaje oculto por moderación», así el hilo se sigue entendiendo.
- **Anonimato honesto**: el nombre esconde a la persona de los demás estudiantes, no de quien administra la base. El código de conducta lo dice.

## Código de conducta (borrador para mostrar al lado del botón de escribir)

> Este foro es para aprender. Preguntá sin vergüenza y respondé como te gustaría que te respondan.
>
> - Tratá bien a todos. Nada de insultos, burlas ni discriminación.
> - No publiques datos personales tuyos ni de nadie: mails, teléfonos, nombres reales, direcciones.
> - No pases las respuestas de las autoevaluaciones ni de las evaluaciones: explicá el camino, no el resultado.
> - Nada de publicidad ni de links a cosas que no tengan que ver con la materia.
> - Los demás ven un nombre fijo que pone el sistema, no tu mail, pero el foro no es un lugar sin reglas: lo que rompe estas reglas se oculta, y quien insiste deja de poder escribir.

## Freno al spam, sin captchas

Escribir pide sesión, y para entrar ya hay campo trampa, tiempo mínimo, límite por IP y por mail y Turnstile si está configurado (`api/src/proteccion.ts`). Encima de eso:

- **Límite por cuenta**: hasta 3 hilos y 20 respuestas por día. Con la tabla que ya existe para los límites (`limites_login`, claves `foro-hilo:` y `foro-resp:` + id de la cuenta), así anda igual en Workers.
- **Cuentas nuevas**: las primeras 24 horas no pueden poner links, y como mucho 2 links por mensaje después.
- **Repetidos**: el mismo texto (por su hash) dos veces en 24 horas no se publica.
- **Tiempo mínimo** para mandar desde que se abrió el formulario, firmado como en la entrada.
- Los 3 reportes que ocultan solos hacen el resto sin esperar a un moderador.

Nada de esto se ve para quien escribe normal.

## Qué pasa con los datos al borrar la cuenta

- **Exportar** (`GET /exportar`) suma los hilos y las respuestas de la persona.
- **Borrar la cuenta** borra el **texto** de todo lo que escribió (y sus reportes). Los mensajes quedan en su lugar como «Mensaje borrado por quien lo escribió», sin nombre, para que las respuestas de otros sigan teniendo sentido. Un hilo suyo sin respuestas se borra entero.
- En la base: `autor_id` con `on delete set null` y el texto se vacía en la misma consulta que borra la cuenta. No queda copia.
- El registro de moderación guarda qué se hizo y por qué, pero no el texto del mensaje.

## Las tablas (para cuando se construya)

Van en una migración nueva con el número que siga cuando se haga (hoy la última es la 008, y la de cuentas anónimas puede tomar la próxima). Solo agrega tablas: no toca nada de lo guardado.

```sql
create table foro_hilos (
  id        bigint generated always as identity primary key,
  carrera   text not null,              -- el ámbito, como en las demás tablas (la base, si la materia es común)
  materia   text not null,
  clase     smallint,                   -- si se abrió desde una clase
  titulo    text not null,
  resuelto  bigint,                     -- id de la respuesta que «me sirvió»
  creado    timestamptz not null default now(),
  actividad timestamptz not null default now()
);
create index on foro_hilos (carrera, materia, actividad desc);

create table foro_mensajes (
  id        bigint generated always as identity primary key,
  hilo_id   bigint not null references foro_hilos (id) on delete cascade,
  autor_id  bigint references alumnos (id) on delete set null,
  texto     text not null,              -- '' cuando lo borró quien lo escribió
  estado    text not null default 'visible' check (estado in ('visible', 'oculto', 'borrado')),
  creado    timestamptz not null default now(),
  editado   timestamptz
);

create table foro_reportes (
  mensaje_id bigint not null references foro_mensajes (id) on delete cascade,
  alumno_id  bigint not null references alumnos (id) on delete cascade,
  motivo     text not null,
  creado     timestamptz not null default now(),
  primary key (mensaje_id, alumno_id)
);

create table foro_moderacion (
  id         bigint generated always as identity primary key,
  mensaje_id bigint references foro_mensajes (id) on delete set null,
  alumno_id  bigint references alumnos (id) on delete set null,  -- a quién afecta (suspensión)
  accion     text not null,             -- 'ocultar', 'mostrar', 'suspender'
  motivo     text not null,
  hecha_por  text not null,             -- el nombre generado del moderador
  creada     timestamptz not null default now()
);
```

El primer mensaje del hilo es su texto. El nombre se muestra con un `join` a la cuenta, así siempre es el actual.

## Cómo quedó construido

Los pasos 2 a 4 están hechos: la migración `012_foro.sql` (solo agrega las cuatro tablas), las rutas de `api/src/foro.ts`, el `<details>` de `site/src/components/Foro.astro` al pie de cada clase y en la página de la materia, `/conducta/` y `/moderar/`. Lo que se precisó al construirlo:

- **El número de preguntas** aparece en el renglón recién al abrirlo: para saberlo antes habría que pedirlo a la API en cada clase. Cerrado, la página carga un script de unos 2 KB que solo espera el `toggle`; el resto (unos 8 KB) baja al abrir. Al llegar con `#foro` (el link «Ver las N preguntas de la materia») se abre solo.
- **Ámbito**: el de la materia, como el avance (su base si es común), así una materia común tiene un solo foro en todas las carreras que la usan.
- **Texto**: el sitio lo parte en párrafos, bloques de código y links `http(s)` (`site/src/lib/foro-texto.ts`) y lo arma con `textContent`. Los links llevan `rel="nofollow ugc noopener noreferrer"`. Título hasta 120 caracteres. La API devuelve `X-Robots-Tag: noindex` y `Cache-Control: no-store`, porque marca lo propio de quien pide.
- **Reportes**: para ocultar solo cuentan los de cuentas con al menos 3 días y algún paso hecho (`DIAS_PARA_OCULTAR` en `api/src/foro.ts`): si no, tres cuentas recién creadas ocultarían cualquier mensaje. Los demás reportes igual llegan a quien modera, que ve cuántos hay y cuántos cuentan. También cuentan solo los de después de la última vez que alguien que modera dejó el mensaje visible: «Dejar visible» descarta los de antes. Nadie reporta lo suyo, y una cuenta suspendida no reporta. Lo ocultado solo queda en el registro con `hecha_por = 'reportes'` y va primero en `/moderar/`, marcado para revisar, hasta que alguien que modera hace algo con él.
- **Un mensaje oculto** dice «Oculto por moderación» donde iría el nombre; «cuenta borrada» queda solo para lo de quien borró su cuenta. Lo que se toca (el renglón que abre el foro, los hilos, los botones, los campos y los links sueltos) mide al menos 44 px.
- **Suspensión**: una fila `suspender` en `foro_moderacion` con `hasta` (columna sumada a la tabla del diseño), de 1 a 365 días, a quien escribió el mensaje. Quien modera no ve ids de cuentas.
- **Moderadores**: `MODERADORES` lleva mails; como la base no los tiene, la API compara la huella de cada uno con la de la cuenta. `/yo` dice `moderador: true` y Tu cuenta muestra el link a `/moderar/`.
- **Límites**: ventanas fijas de un día (UTC) en `limites_login`; la limpieza de las ventanas del formulario de entrada ya no las borra. Configurables: `FORO_HILOS_POR_DIA`, `FORO_RESPUESTAS_POR_DIA` y `FORO_FORM_MIN_SECONDS` (5 por defecto). Los repetidos son por cuenta. Un intento rechazado por otra causa no gasta el límite.
- **Borrar la cuenta**: además del texto, se vacía el título de los hilos que abrió y siguen por las respuestas de otros. Un hilo en el que solo escribió esa cuenta se borra entero.
- **Sin hacer todavía**: editar mensajes, ver más de los 100 hilos más activos de una materia, y el paso 5 (abrirlo en una sola materia primero): hoy está en todas.

## En qué orden

1. Las cuentas anónimas con nombre generado (es requisito).
2. Leer y escribir hilos y respuestas, cerrado al pie de la clase y en la materia, con límites por cuenta.
3. Reportes, ocultado automático y página de moderación.
4. Exportar y borrar cuenta, con pruebas de la API contra Postgres como las que ya hay.
5. Abrirlo en una materia, mirar un mes y recién ahí en todas.

## Fuentes

Consultadas el 15 de diciembre de 2026:

- giscus: <https://giscus.app/>
- Utterances: <https://utteranc.es/>
- Discourse, precios e instalación: <https://www.discourse.org/pricing> y <https://github.com/discourse/discourse/blob/main/docs/INSTALL.md>
- Remark42: <https://remark42.com/> y <https://remark42.com/docs/getting-started/installation/>
- Cusdis: <https://cusdis.com/> (no respondía)
- Durable Objects, precios: <https://developers.cloudflare.com/durable-objects/platform/pricing/>
