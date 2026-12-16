# Montar Paths To en Cloudflare con servicios gratuitos

Plan, no código. Hoy todo corre en momo (Docker Compose: Caddy con el sitio, la API en Node, Postgres y Mailpit) y sale a internet por un túnel de Cloudflare. La idea es que el sitio siga andando aunque momo esté apagada. Crear cuentas y desplegar lo decide Marcos (FRA-1201).

## Recomendación

**Un solo Worker de Cloudflare que sirve el sitio armado y la API bajo `/api`, la base en Neon (Postgres gratis) y los mails con Resend.** El código ya está casi listo para esto: `api/src/worker.ts` habla con Neon y la API no tiene nada atado a Node. Se cambian pocas cosas, la base pasa con un `pg_dump` y momo queda de respaldo hasta que todo ande.

No conviene D1: obliga a reescribir casi todas las consultas, y no hace falta.

## Qué hay hoy y qué va a dónde

| Pieza | Hoy (momo) | En Cloudflare |
|---|---|---|
| Sitio (Astro Starlight, estático: 106 archivos y 5,5 MB armado con ciberseguridad y base) | Caddy sirve `site/dist` | Archivos estáticos del Worker (*static assets*) |
| API (Hono) | `api/src/node.ts` en Node | El mismo Worker, `api/src/worker.ts`, solo para `/api/*` |
| Base | Postgres 16 en un volumen | Neon Free, por su driver HTTP (ya en `worker.ts`) |
| Mails de entrada | Mailpit (no salen a internet) | Resend (`MAILER=resend`, ya está en `api/src/mail.ts`) |
| Turnstile | Opcional, por `.env` | Igual: clave del sitio en `[vars]`, secreta con `wrangler secret put` |
| Armar el sitio con los caminos | `docker compose up --build` | GitHub Actions: el CI ya clona los caminos y las bases y arma el sitio |
| Migraciones | La API migra al arrancar | `npm run migrar -w api` contra Neon, desde el mismo workflow antes de desplegar |

### ¿Pages o Workers?

El README decía Pages para el sitio y un Worker en la ruta `/api/*`. Las dos cosas andan, pero un Worker solo es más simple:

- Un solo despliegue y un solo `wrangler.toml`, en vez de un proyecto de Pages más un Worker con su ruta en la zona.
- Sitio y API quedan en el mismo origen también en la dirección de prueba `*.workers.dev`, así se prueba la cookie de sesión antes de tocar el dominio.
- Las dos opciones cuestan lo mismo: los pedidos a archivos estáticos son gratis y sin límite, y en Pages las Functions cuentan contra el mismo cupo de Workers.

### ¿Qué base?

| | Neon Free | Supabase Free | D1 |
|---|---|---|---|
| Motor | Postgres | Postgres | SQLite |
| Tamaño | 1 GB por proyecto | 500 MB | 500 MB por base, 5 GB en total |
| Cómputo | 100 CU-hora por mes, se apaga a los 5 min sin uso y despierta sola | No se limita por horas | 5 M filas leídas y 100.000 escritas por día |
| Se pausa si nadie la usa | No («Neon doesn't pause Free projects for inactivity») | Sí, tras una semana sin uso | No |
| Volver atrás | 6 horas de historia | Sin respaldos automáticos en el plan gratis | Time Travel de 7 días |
| Cambios en el código | Ninguno: ya está `worker.ts` | Cambiar el driver | Reescribir el SQL: hoy usa `unnest` con arreglos, `jsonb`, `xmax`, `make_interval`, `timestamptz`, `generated always as identity` y un *advisory lock* en `migrar.ts`; las pruebas de la API corren contra Postgres |

Neon gana: es Postgres, no se pausa y el código ya lo usa. Supabase pausa el proyecto tras una semana sin uso y no tiene respaldos en el plan gratis. D1 tiene buenos límites, pero pasarse a SQLite es reescribir la API y sus pruebas.

### ¿Qué servicio de mails?

- **Resend Free**: 3.000 mails por mes y **100 por día**, a cualquier dirección. Ya está programado.
- **Cloudflare Email Service**: con Workers Free solo manda a direcciones verificadas, así que no sirve para el link de entrada. Mandar a cualquiera pide Workers Paid (5 USD por mes, con 3.000 mails por mes incluidos). Además está en beta.

Resend ahora. Si un día se pasan los 100 mails por día (100 entradas por día, porque la sesión dura 30 días), el plan B es Workers Paid con Email Service, o el plan pago de Resend.

## Qué cambia en el código

Poco, y la app (`api/src/app.ts`) no cambia.

1. **`api/wrangler.toml`**: sumar los archivos del sitio y la ruta del dominio.
   ```toml
   [assets]
   directory = "../site/dist"
   binding = "ASSETS"
   run_worker_first = ["/api/*"]       # el Worker solo corre para la API; lo demás sale directo, gratis
   not_found_handling = "404-page"
   ```
   y `SITE_URL`, `MAIL_FROM` y `routes` (o un *custom domain*) con el dominio.
2. **`api/src/worker.ts`**: si un pedido no es de `/api`, pasarlo a `env.ASSETS.fetch(req)`. Con `run_worker_first` casi no pasa, pero así no hay sorpresas.
3. **`site/public/_headers`**: los encabezados que hoy pone Caddy (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`). Las carpetas con `index.html` ya se resuelven solas, como el `try_files` de Caddy. Las redirecciones de las direcciones viejas ya salen armadas en `site/dist/_redirects` (un 301 por dirección, [formato.md](formato.md)), que los recursos estáticos de Cloudflare leen igual que `_headers`.
4. **`.github/workflows/desplegar.yml`** (nuevo, manual al principio): clona caminos y bases como el CI, corre las pruebas, arma el sitio, aplica las migraciones en Neon y hace `wrangler deploy`. Para traer clases nuevas sin tocar este repo: que corra también una vez por día o con un `repository_dispatch` desde cada camino. Secretos en GitHub: `CLOUDFLARE_API_TOKEN` y la `DATABASE_URL` de Neon (la que permite migrar).
5. **Respaldo diario**: un `pg_dump` de Neon por día, porque Neon Free solo guarda 6 horas de historia. No puede quedar como artefacto de Actions sin cifrar: en un repo público cualquiera con cuenta de GitHub lo baja, y tiene los mails. Lo más simple es que una máquina propia (momo mismo) lo baje cada noche: si se apaga, el sitio sigue andando y solo se atrasa el respaldo.
6. **README y `docs/momo.md`**: momo pasa a ser el lugar de desarrollo y de respaldo.

No hace falta tocar: la IP sale de `CF-Connecting-IP`, que pone Cloudflare; la cookie se marca `Secure` sola con `https`; el mail sale con `waitUntil`; los contadores de `limites_login` y la limpieza de links ya están en la base; el hash y la firma usan `crypto.subtle`, que existe en Workers.

## Límites del plan gratis frente a lo que Paths To usa

Paths To hoy: pocas cuentas, un respaldo de la base de 12 KB, un sitio de 106 archivos. Lo que más pesa es la cantidad de pedidos a la API.

| Límite (plan gratis) | Valor | Lo que usa Paths To | ¿Alcanza? |
|---|---|---|---|
| Pedidos al Worker | 100.000 por día | Solo los de `/api` (sesión, progreso, pasos). Cada página con sesión hace uno o dos | Sí, de sobra: miles de personas por día |
| CPU por pedido | 10 ms | La API casi no calcula: hashes, firmas y JSON. El que más trabaja es `fusionar` con mucho avance | Probablemente. Medirlo con las métricas del Worker antes de cambiar el dominio |
| Subpedidos por invocación | 50 (y 6 conexiones a la vez) | Con el driver HTTP de Neon cada consulta es un subpedido: `exportar` hace 8, el resto menos | Sí |
| `waitUntil` | 30 s después de responder | El envío del mail | Sí |
| Archivos estáticos | 20.000 por versión, 25 MiB cada uno | 106 | Sí |
| Neon: almacenamiento | 1 GB por proyecto | KB | Sí |
| Neon: cómputo | 100 CU-hora por mes | Se apaga a los 5 min sin uso. Despierta las 24 h al tamaño mínimo (0,25 CU, confirmarlo al crear el proyecto) gastaría unas 180 | Con poco uso, sí. Es el primer límite que se va a sentir si crece: mirar el consumo el primer mes |
| Neon: transferencia | 5 GB por mes | Poco: respuestas JSON chicas | Sí. Si se pasa, Neon responde 402 hasta el mes siguiente |
| Resend | 100 mails por día, 3.000 por mes | Un mail por cada entrada | Sí por ahora. Es el segundo límite a vigilar |
| Turnstile | Sin límite de desafíos, 20 widgets | Uno | Sí |

Si un límite se queda corto, el paso natural es Workers Paid (5 USD por mes): más pedidos y CPU, y además el envío de mails de Cloudflare a cualquier dirección.

Más adelante, si las consultas por HTTP se sienten lentas, se puede poner Hyperdrive delante de Neon: viene en el plan gratis, con 100.000 consultas por día y unas 20 conexiones a la base.

## Cómo se migra sin perder datos, y en qué orden

La base de momo es chica: el `pg_dump` se hace y se restaura en segundos. Lo que hay que cuidar es que nadie escriba en momo entre el respaldo y el cambio de dominio.

1. **Cuentas** (con el ok de Marcos): Cloudflare (ya está, por el túnel), Neon, Resend. Verificar el dominio de mails en Resend.
2. **Código** (un PR, sin desplegar): los cambios de arriba. Las pruebas de siempre siguen pasando porque `app.ts` no cambia.
3. **Ensayo en Neon**: restaurar un respaldo de momo en un proyecto de Neon de prueba y correr `npm run migrar -w api` (tiene que decir «La base ya estaba al día»). Desplegar el Worker en `*.workers.dev` contra esa base y probar entrar, completar un paso, exportar y borrar una cuenta de prueba (lo que hace `tools/probar-compose.mjs`, apuntado a esa dirección).
4. **Corte** (unos minutos):
   1. En momo, parar la API para que nadie escriba: `docker compose stop api`. El sitio sigue en pie, y lo guardado sin sesión queda en el navegador y se sube al volver.
   2. `docker compose exec -T db pg_dump -U gufa gufa > respaldo-corte.sql`.
   3. Restaurarlo en el proyecto de Neon definitivo (vacío): `psql "$NEON_URL" < respaldo-corte.sql`. Comparar cuántas filas tiene cada tabla en las dos bases.
   4. Desplegar el Worker con la `DATABASE_URL` definitiva.
   5. Pasar el dominio del túnel de momo al Worker. Las sesiones viajan en la tabla `sesiones`, así que quien tenía sesión sigue adentro.
5. **Respaldo de una semana**: momo queda con la base del corte, apagada. Si algo falla, se vuelve el dominio al túnel y se levanta la API (y lo escrito en Neon se pasa a mano, con un dump de Neon). Pasada la semana, empieza el respaldo diario desde Neon y momo queda solo para desarrollar.

## Fuentes

Consultadas el 15 de diciembre de 2026, solo páginas oficiales:

- Workers, límites (100.000 pedidos por día, 10 ms de CPU, 50 subpedidos, 20.000 archivos estáticos): <https://developers.cloudflare.com/workers/platform/limits/>
- Workers, precios (archivos estáticos gratis y sin límite, Paid desde 5 USD por mes): <https://developers.cloudflare.com/workers/platform/pricing/>
- Archivos estáticos y `run_worker_first`: <https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/>
- Pasar de Pages a Workers: <https://developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/>
- Pages, límites (500 builds por mes, 20.000 archivos, las Functions cuentan como Workers): <https://developers.cloudflare.com/pages/platform/limits/>
- `waitUntil` (30 s): <https://developers.cloudflare.com/workers/runtime-apis/context/>
- Hyperdrive: <https://developers.cloudflare.com/hyperdrive/platform/pricing/> y <https://developers.cloudflare.com/hyperdrive/platform/limits/>
- D1: <https://developers.cloudflare.com/d1/platform/limits/> y <https://developers.cloudflare.com/d1/platform/pricing/>
- Neon: <https://neon.com/pricing> y <https://neon.com/docs/introduction/plans>
- Supabase: <https://supabase.com/pricing> y <https://supabase.com/docs/guides/platform/billing-on-supabase>
- Resend: <https://resend.com/pricing>
- Cloudflare Email Service (en Free solo a direcciones verificadas): <https://developers.cloudflare.com/email-service/> y <https://developers.cloudflare.com/email-service/platform/pricing/>
- Turnstile: <https://developers.cloudflare.com/turnstile/plans/>
