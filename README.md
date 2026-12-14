# GUFA · Global University For All

Universidad abierta que se arma de a una carrera por vez. La primera es **Ciberseguridad para un mundo de agentes**, y su primera materia, **Introducción a la seguridad y modelado de amenazas**.

Este repo es la app: el sitio, la API, los esquemas JSON y el validador. Es una prueba de concepto que sigue el primer corte del diseño (*Infraestructura de la universidad*): lo mínimo para estudiar la clase 1 con progreso guardado, corriendo en momo con Docker Compose.

## Qué hay

| Pieza | Dónde | Qué usa |
|---|---|---|
| Esquemas de clase, materia, carrera, recursos y autoevaluación | `schemas/` | JSON Schema 2020-12 |
| Validador (el build del sitio falla si el contenido no cumple) | `tools/validar.mjs` | Node + Ajv |
| Contenido semilla: el plan de la carrera y la clase 1, con su laboratorio | `contenido/` | JSON + Markdown, Docker para el laboratorio |
| Reglas para sumar o mejorar una clase | `contenido/COMO-ARMAR-UNA-CLASE.md` | |
| Sitio estático que muestra la clase paso a paso | `site/` | Astro Starlight |
| API: login por link al mail, progreso, entregas, exportar y borrar cuenta | `api/` | Hono en TypeScript, Postgres |
| Despliegue en momo | `docker-compose.yml`, `Dockerfile`, `deploy/Caddyfile` | Postgres 16, Caddy, Mailpit |

`contenido/` tiene la forma de los repos de contenido del diseño (`carrera-ciberseguridad`, `materia-intro-seguridad`). Cuando existan esos repos, uno por carrera y uno por materia, cada carpeta se mueve tal cual y el sitio las lee desde `CONTENT_DIR`. La carrera ya tiene los campos para fijar la versión de cada materia con una etiqueta de git (`repo` y `ref` en `carrera.json`); todavía no los usa nadie.

## Correrlo en momo

Necesita Docker con el plugin Compose.

```sh
git clone https://github.com/msenatori/gufa && cd gufa
cp .env.example .env      # y editá ALLOWED_EMAILS y POSTGRES_PASSWORD
docker compose up -d --build
```

El sitio queda en `http://localhost:8080` y los mails de entrada en `http://localhost:8025`. Cómo entrar desde otra máquina, actualizar, respaldar la base y mandar mails de verdad: [docs/momo.md](docs/momo.md).

## Desarrollo

Node 22.23.4 o más nuevo (la API corre TypeScript directo, sin compilar).

```sh
npm install
npm run validar                     # valida contenido/ contra los esquemas
DATABASE_URL=postgres://… npm run dev -w api   # API en :3000, migra al arrancar, mails al log
npm run dev -w site                 # sitio en :4321, pasa /api a :3000
```

Tests:

```sh
node --test tools/*.test.mjs                            # validador
TEST_DATABASE_URL=postgres://…/gufa_test npm test -w api   # API contra un Postgres real (lo vacía)
npm run typecheck -w api
contenido/materia-intro-seguridad/labs/01-que-se-protege/probar.sh   # laboratorio de la clase 1
```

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

Un paso se abre cuando se completa el anterior. Sin entrar, el progreso queda en el navegador; al entrar se sube a la cuenta.

El esquema completo está en `schemas/clase.schema.json`. Para sumar una clase, seguí [contenido/COMO-ARMAR-UNA-CLASE.md](contenido/COMO-ARMAR-UNA-CLASE.md): ahí están las reglas, cuáles controla el validador y cuáles mira una persona.

## API

Todo bajo `/api`, en el mismo origen que el sitio (en momo lo hace Caddy, en producción una ruta del Worker).

| Método y ruta | Qué hace |
|---|---|
| `POST /auth/link` `{email}` | Manda el link de entrada. Responde igual exista o no la cuenta. Máximo 3 links cada 15 minutos por mail. |
| `POST /auth/verificar` `{token}` | Canjea el link (una sola vez, vence a los 15 minutos) por una cookie de sesión de 30 días. |
| `POST /auth/salir` | Cierra la sesión. |
| `GET /yo` | Mail y fecha de alta. |
| `GET /progreso[?clase=]` | Resumen por clase, o pasos, entregas y autoevaluaciones de una clase. |
| `POST /pasos` `{clase, paso, version}` | Marca un paso completo. |
| `POST /entregas` `{clase, paso, version, contenido}` | Guarda un texto (hasta 50.000 caracteres). |
| `POST /autoevaluaciones` `{clase, pregunta, version, respuesta, correcta}` | Guarda una respuesta. |
| `GET /exportar` | Todo lo tuyo en JSON. |
| `DELETE /cuenta` | Borra la cuenta y todo su progreso. |

Seguridad: los tokens de link y de sesión se guardan como hash SHA-256; la cookie es `HttpOnly` y `SameSite=Lax` (y `Secure` con https); los pedidos que cambian algo exigen JSON y, si el navegador manda `Origin`, que sea el del sitio. El link del mail abre una página con un botón, así los antivirus de correo que abren links no lo gastan.

Variables: `DATABASE_URL`, `SITE_URL`, `ALLOWED_EMAILS`, `COOKIE_SECURE`, `MAILER` (`log`, `mailpit` o `resend`), `MAILPIT_URL`, `MAIL_FROM`, `RESEND_API_KEY`, `LINK_MINUTES`, `SESSION_DAYS`, `MAX_LINKS`, `PORT`, `MIGRATE_ON_START`.

## Producción (pendiente)

El código ya tiene las dos entradas: `api/src/node.ts` para momo y `api/src/worker.ts` para Cloudflare Workers con Neon (`api/wrangler.toml`). Falta lo que piden cuentas:

1. Dominio, y cuentas de Cloudflare, Neon y Resend.
2. Base en Neon: `DATABASE_URL=<neon>?sslmode=require npm run migrar -w api`.
3. Worker: `npx wrangler secret put DATABASE_URL` y `RESEND_API_KEY`, completar `SITE_URL`, `MAIL_FROM` y la ruta `DOMINIO/api/*` en `wrangler.toml`, `npm run deploy -w api`.
4. Sitio en Cloudflare Pages: comando `npm run build`, salida `site/dist`, variable `SITE_URL`.

## Licencias

El código va con licencia MIT (`LICENSE`). Los textos de las clases van con CC BY-SA 4.0 (el `LICENSE` de cada carpeta de `contenido/`).
