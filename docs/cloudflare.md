# Paths To en Cloudflare

El sitio sale en `https://pathsto.org` desde Cloudflare y sigue andando aunque momo esté apagada. La API todavía corre en momo: no hay cuentas de Neon ni de Resend, así que el Worker de pathsto.org le pasa `/api/*` a la API de momo (`https://gufa.msenatori.com`) hasta que la base pase a Neon. Por ahora se despliega a mano con un solo comando, `npm run desplegar`, desde una máquina con la sesión de wrangler de la cuenta (FRA-1201); la misma máquina lo puede correr cada 15 minutos para traer las clases nuevas. GitHub Actions queda listo para cuando haya secretos de Cloudflare en el repo: sin ellos avisa y termina en verde.

## Recomendación

**Un solo Worker de Cloudflare que sirve el sitio armado como archivos estáticos y la API bajo `/api`, la base en Neon (Postgres gratis) y los mails con Resend.** La primera parte ya está hecha: el Worker sirve el sitio y hace de proxy a momo para `/api`. La segunda (Neon y Resend) espera las cuentas; el código de la API ya está listo para eso (`api/src/worker.ts` habla con Neon y `api/src/mail.ts` con Resend), y los pasos están abajo, en [Pasos siguientes](#pasos-siguientes-neon-y-resend).

Por qué así:

- **Worker con archivos estáticos y no Pages.** Un solo despliegue y un solo `wrangler.toml`; sitio y API en el mismo origen, así la cookie de sesión es de primera parte; y cuesta lo mismo: los pedidos a archivos estáticos son gratis y sin límite, y los archivos que piden las páginas (`/_astro`, `/medios`, las ilustraciones) salen sin pasar por el Worker.
- **Neon y no D1.** Neon es Postgres, no se pausa por falta de uso y `worker.ts` ya lo usa. D1 es SQLite: habría que reescribir casi todas las consultas (`unnest` con arreglos, `jsonb`, `xmax`, `make_interval`, `timestamptz`, `generated always as identity`, el *advisory lock* de `migrar.ts`) y las pruebas de la API. Supabase pausa el proyecto tras una semana sin uso y no tiene respaldos en el plan gratis.
- **Resend y no el Email Service de Cloudflare.** Resend Free manda 100 mails por día (3.000 por mes) a cualquier dirección y ya está programado. El Email Service, con Workers Free, solo manda a direcciones verificadas, y está en beta.

## Qué quedó hecho

| Pieza | Dónde | Qué hace |
|---|---|---|
| Worker del sitio | `wrangler.toml`, `deploy/worker.mjs`, `deploy/sitio.mjs` | Sirve `site/dist` en `pathsto.org` como archivos estáticos. El Worker corre primero para las páginas y `/api` (`run_worker_first`, menos `/_astro/*`, `/medios/*`, `/ilustraciones/*` y `/favicon.svg`): redirige `http://` a `https://` con un 301, hace de proxy de `/api/*` a `API_ORIGIN` y pasa lo demás a los archivos con `env.ASSETS`, que aplica igual `_redirects`, `_headers`, las barras finales y la página 404. Sin dirección `*.workers.dev` ni de vista previa, para que el sitio no quede en otro origen. |
| `www` | `deploy/www/wrangler.toml` (mismo código) | `www.pathsto.org/<ruta>?<query>` → `https://pathsto.org/<ruta>?<query>`, con un 301. Va en un Worker aparte, sin archivos, así un pedido a `www` nunca sale de los archivos del sitio (por ejemplo `/_astro/*`, que no pasa por el código). |
| Direcciones viejas | `site/dist/_redirects`, que arma `site/astro.config.mjs` | Los archivos estáticos de Workers leen `_redirects` y responden un 301 de verdad, antes de buscar el archivo («Redirects are always followed, regardless of whether or not an asset matches»). Hoy son 144 líneas; el tope es 2.000 fijas y 100 con comodines, y `tools/desplegar.mjs preparar` falla si se pasan. Las páginas con *meta refresh* siguen en el sitio, de respaldo para momo. |
| Encabezados | `site/public/_headers` | Los mismos que pone Caddy en momo (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`), `Strict-Transport-Security` de un año (sin subdominios), `/_astro/*` en caché para siempre (llevan su huella en el nombre) y `/version.json` sin caché. |
| `version.json` | `tools/desplegar.mjs preparar` | Se publica en `https://pathsto.org/version.json` con el commit de la app y el de cada repo de `caminos.json` con que se armó el sitio. Antes revisa que el sitio entre en los límites de Workers (archivos, tamaño, `_redirects`). |
| Despliegue a mano | `npm run desplegar` (`tools/desplegar.mjs desplegar`) | Desde un checkout limpio de `main` con la sesión de wrangler: clona los repos de `caminos.json` en `.desplegar/repos`, valida y arma el sitio con `SITE_URL=https://pathsto.org`, escribe `version.json` y despliega `www` y después el sitio. Con `--si-cambio`, solo si algo cambió frente a `https://pathsto.org/version.json` (abajo). |
| Dominios | `routes` con `custom_domain = true` en los dos `wrangler.toml` | Dominios propios de Workers: al desplegar, Cloudflare crea solo el registro DNS y el certificado de `pathsto.org` y de `www.pathsto.org`. No hay que tocar el DNS a mano. |
| Despliegue desde GitHub | `.github/workflows/deploy.yml` | Solo con los secretos `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID`; sin ellos avisa y termina en verde, también en push y a mano, así `main` no queda en rojo. Con ellos: en cada push a `main`, a mano (Actions → Deploy → Run workflow) y cada 15 minutos si algo cambió (abajo). Clona los repos de `caminos.json`, valida y arma el sitio con `SITE_URL=https://pathsto.org` (direcciones canónicas y `sitemap.xml`), revisa el peso por página (`tools/peso.mjs`) y despliega los dos Workers con `wrangler deploy`. |
| IP de quien pide | `api/src/proteccion.ts`, `API_PROXY_SECRET` | Con un secreto compartido entre el Worker y la API de momo, el límite de pedidos de link por IP ve la IP de cada persona y no la del Worker (abajo). |
| http → https | `deploy/sitio.mjs` → `redireccionHttps` | `http://pathsto.org/<ruta>?<query>` → `https://pathsto.org/<ruta>?<query>`, con un 301, desde el Worker: no depende de «Always Use HTTPS» en la zona (abajo, el ajuste recomendado igual). |
| Producción | `wrangler.toml` `[vars]`, `deploy.yml` | `SITE_URL=https://pathsto.org`. |

### Cómo se rearma solo cuando cambia un camino

Sin tokens entre repos y sin tocar los repos de contenido, de dos maneras que hacen lo mismo: hoy, `npm run desplegar -- --si-cambio --actualizar` cada 15 minutos desde la máquina con wrangler (paso 2, abajo); cuando haya secretos en GitHub, el workflow, que corre cada 15 minutos un trabajo chico (sin `npm ci`) con `node tools/desplegar.mjs comparar https://pathsto.org/version.json`. Compara lo desplegado con el último commit de la rama de cada repo de `caminos.json` (con `git ls-remote`, que en repos públicos no pide token) y con el último de la app. Si algo cambió, arma y despliega; si no, termina ahí. Cada corrida dice por qué desplegó. Si no puede leer `version.json` (sin red, un 403 de una regla de la zona, un 404, algo que no es JSON), no lo toma como un cambio: deja un aviso y no despliega, así un error que dura no redespliega cada 15 minutos. Por eso el primer despliegue es uno normal (`npm run desplegar`), sin `--si-cambio`.

Cosas a saber del cron de GitHub (cuando haya secretos):

- Puede atrasarse unos minutos en horas de mucho uso.
- En un repo público, GitHub lo apaga si el repo pasa 60 días sin actividad. Se vuelve a prender desde Actions → Deploy → *Enable workflow*.
- Primero se despliega `www` y después el sitio, que lleva `version.json`: la versión nueva se publica solo si salieron los dos. Si falla cualquiera, el siguiente cron lo vuelve a intentar (lo desplegado sigue sin coincidir): falla cada 15 minutos hasta que se arregle, con el mail de aviso de GitHub.
- El token y el id de la cuenta llegan solo a los dos `wrangler deploy`, no a `npm ci` ni al armado: los scripts de instalación de las dependencias no los ven.
- Mientras falten los secretos, ninguna corrida falla (push, a mano ni cron): deja el aviso «Sin secretos de Cloudflare» y no despliega.

### La sesión en pathsto.org

El navegador habla solo con `pathsto.org`; el Worker le pasa el pedido a momo y le devuelve la respuesta. La cookie `gufa_sesion` queda así:

- **De pathsto.org**, sin `Domain`: el Worker le saca el `Domain` si la API lo pusiera, así queda del host del sitio (y no vale para `www` ni para otros subdominios).
- **`Secure`**: el Worker lo agrega si falta (el sitio es solo https), aunque la API de momo tenga `COOKIE_SECURE=false`.
- **`HttpOnly` y `SameSite=Lax`**, como la pone la API: el sitio y la API son el mismo origen, así que la cookie viaja en todos los pedidos del sitio y no en los de otros sitios.

Para que entrar ande, en el `.env` de momo hacen falta dos cosas (paso 5, abajo): `SITE_URL=https://pathsto.org`, porque de ahí sale el link del mail de entrada y porque la API rechaza los pedidos que cambian algo si su `Origin` no es el de `SITE_URL`; y `COOKIE_SECURE=true`.

### gufa.msenatori.com: qué tiene adelante

Revisado el 16 de diciembre de 2026: responde a cualquiera, por Cloudflare (el túnel de momo), **sin Cloudflare Access ni ningún otro control de acceso**. `GET /` devuelve el sitio de momo y `GET /api/auth/formulario` devuelve el formulario firmado y la clave de Turnstile. `docs/momo.md` no dice nada de esa dirección. Por eso el Worker la puede usar sin credenciales. Lo que eso implica:

- Cualquiera puede hablarle a la API de momo sin pasar por pathsto.org. No es peor que hoy: los pedidos que cambian algo piden JSON y un `Origin` igual al de `SITE_URL`, y el formulario de entrada tiene sus defensas (campo trampa, tiempo mínimo, límites por mail y por IP, Turnstile).
- Para cerrarla, si se quiere: una aplicación de Cloudflare Access sobre `gufa.msenatori.com` con un token de servicio (Zero Trust → Access → Service credentials), y sus dos valores como secretos del Worker, `CF_ACCESS_CLIENT_ID` y `CF_ACCESS_CLIENT_SECRET` (`npx wrangler secret put …`). El Worker ya los manda si están (`deploy/sitio.mjs`). Ojo: con Access delante, el sitio de momo en esa dirección también queda cerrado.

### La IP de quien pide

La API limita los pedidos de link por IP (20 por hora) y la lee de `CF-Connecting-IP`. Cuando un Worker le pide algo a otra zona de Cloudflare, ese encabezado llega con la IP del Worker, la misma para todos, y además el Caddy de momo lo pisa con la IP que ve. Sin más, todas las personas compartirían un solo cupo de 20 pedidos por hora.

Por eso el Worker manda la IP de quien pide en `x-pathsto-ip`, junto con un secreto en `x-pathsto-proxy`, y la API la usa solo si el secreto coincide con su `API_PROXY_SECRET`. Lo que mande un cliente en esos encabezados se borra en el Worker, y la API lo ignora sin el secreto. Sin `API_PROXY_SECRET` (en el Worker o en momo) todo anda igual, con el cupo por IP compartido; el límite por mail sigue siendo por mail.

## Ponerlo en marcha

Una sola vez, en este orden, desde la máquina que tiene la sesión de wrangler de la cuenta donde está la zona `pathsto.org`.

### 1. Desplegar a mano

En un checkout de `pathsto/app` en `main`, sin cambios, con Node 22:

```sh
git switch main && git pull --ff-only
npm ci
npx wrangler whoami          # la sesión de la cuenta de pathsto.org; si no hay, npx wrangler login
npm run desplegar
```

`npm run desplegar` hace todo, y falla antes de subir nada si algo no está bien:

1. Revisa que el checkout esté en `main` y limpio (lo publicado tiene que ser un commit de `main`) y que haya sesión de wrangler.
2. Clona de GitHub cada repo de `caminos.json` (su rama, por defecto `main`) en `.desplegar/repos`, de cero, aunque haya copias locales al lado.
3. Valida y arma el sitio con `SITE_URL=https://pathsto.org` y revisa el peso por página (`tools/peso.mjs --armar`).
4. Revisa los límites de Workers y escribe `site/dist/version.json` con los commits usados.
5. `wrangler deploy` del Worker de `www` y después el del sitio, que lleva `version.json`: si falla cualquiera, la `version.json` publicada sigue siendo la de antes.

Otras formas: `npm run desplegar -- --dry-run` hace todo menos subir (`wrangler deploy --dry-run`); `--si-cambio` despliega solo si algo cambió (paso 2); `--actualizar` hace antes `git pull --ff-only` (y `npm ci` si cambió `package-lock.json`). Si ya hay otro despliegue andando en esa máquina, no hace nada.

La primera vez, `wrangler deploy` crea los dominios propios: los registros DNS de `pathsto.org` y `www.pathsto.org` y sus certificados, que pueden tardar unos minutos. No tiene que haber otro registro DNS para esos dos nombres (un CNAME lo impide); hoy no hay ninguno.

Ajustes recomendados de la zona, aunque el Worker ya redirige http a https por su cuenta: **SSL/TLS → Edge Certificates → Always Use HTTPS: On** (Cloudflare redirige antes de llegar al Worker, también para `/_astro/*` y lo demás que sale directo de los archivos) y **Minimum TLS Version: TLS 1.2**. El sitio ya manda `Strict-Transport-Security` de un año desde `_headers`; no hace falta prender HSTS en la zona, y conviene no sumar `includeSubDomains` ni `preload` mientras haya otros subdominios en duda.

### 2. Cada 15 minutos, desde la misma máquina

Para que una clase nueva en un repo de contenido llegue sola al sitio, sin tokens en GitHub: en `crontab -e` de esa máquina (con la ruta del checkout y un `bash -lc` para que encuentre `node` y `npx`):

```
*/15 * * * * bash -lc 'cd ~/pathsto/app && npm run desplegar -- --si-cambio --actualizar' >> ~/pathsto-desplegar.log 2>&1
```

Cada corrida trae `main` de la app, compara `https://pathsto.org/version.json` con el último commit de cada repo de `caminos.json` y de la app, y solo si algo cambió arma y despliega (unos minutos). Si no puede leer `version.json`, avisa en el log y no despliega. Si la sesión de wrangler vence, `wrangler whoami` falla antes de armar y queda en el log: `npx wrangler login` de nuevo. Si la máquina está apagada, el sitio sigue andando y solo se atrasa la próxima clase.

### 3. momo, para la API detrás de pathsto.org

En el `.env` de momo:

```
SITE_URL=https://pathsto.org
COOKIE_SECURE=true
API_PROXY_SECRET=<openssl rand -hex 32>
```

y `docker compose up -d --build`. Desde ese momento el link del mail de entrada lleva a `pathsto.org`, y entrar directo en `gufa.msenatori.com` deja de andar (su `Origin` ya no es el de `SITE_URL`): esa dirección queda como la de la API. El mismo `API_PROXY_SECRET` va como secreto del Worker, una vez (los secretos quedan entre despliegues):

```sh
npx wrangler secret put API_PROXY_SECRET     # con `npx wrangler login` antes, o con CLOUDFLARE_API_TOKEN en el entorno
```

o en el dashboard: **Workers & Pages → pathsto → Settings → Variables and Secrets → Add → Secret**. Hasta que exista el Worker (paso 1), este comando no tiene dónde guardarlo: hacelo después del primer despliegue.

### 4. Qué mirar después del primer despliegue


- `https://pathsto.org` abre la portada, y `https://pathsto.org/version.json` dice los commits desplegados.
- `curl -sI https://pathsto.org/materias/programacion` responde `301` con `location: /ciberseguridad/tramos/programacion/`.
- `curl -sI https://www.pathsto.org/acerca/` responde `301` con `location: https://pathsto.org/acerca/`.
- `curl -sI http://pathsto.org/acerca/` responde `301` con `location: https://pathsto.org/acerca/`.
- `curl -s https://pathsto.org/api/auth/formulario` devuelve el formulario (llega a momo).
- Entrar con un mail habilitado: el link del mail lleva a `pathsto.org/entrar/`, y en las herramientas del navegador la cookie `gufa_sesion` es de `pathsto.org`, `HttpOnly`, `Secure` y `SameSite=Lax`.

### Más adelante: desplegar desde GitHub

Cuando se quiera que despliegue GitHub Actions (en cada push a `main` y con su propio cron), hacen falta dos secretos en el repo. Con ellos, `deploy.yml` hace lo mismo que `npm run desplegar`; sin ellos, avisa y termina en verde.

**El token**, con los permisos mínimos:

1. Entrá a [dash.cloudflare.com](https://dash.cloudflare.com), arriba a la derecha el ícono de la cuenta → **My Profile** → **API Tokens** (o, en el menú de la cuenta, **Manage Account → Account API Tokens**).
2. **Create Token** → abajo, **Custom token → Get started**.
3. **Token name**: `GitHub Actions pathsto.org`.
4. **Permissions**, una fila por permiso (**+ Add more** para la segunda):
   - `Account` · `Workers Scripts` · `Edit`
   - `Zone` · `Workers Routes` · `Edit`
5. **Account Resources**: `Include` · la cuenta donde está pathsto.org.
6. **Zone Resources**: `Include` · `Specific zone` · `pathsto.org`.
7. **Client IP Address Filtering**: nada (los runners de GitHub cambian de IP). **TTL**: sin vencimiento, o una fecha si preferís rotarlo.
8. **Continue to summary** → **Create Token**. Copiá el token: Cloudflare lo muestra una sola vez.

Los dominios propios ya los habrá creado el primer despliegue a mano; volver a desplegar no los toca. Si un despliegue desde GitHub falla con un error de autenticación (`Authentication error [code: 10000]`) al buscar la zona, la cuenta o el dominio, editá el token y sumá `Account` · `Account Settings` · `Read` y `Zone` · `Zone` · `Read`, y si es al crear el dominio, `Zone` · `DNS` · `Edit`.

**El id de la cuenta**: en el dashboard, **Workers & Pages**, el **Account ID** está en la columna de la derecha (también es lo que sigue a `dash.cloudflare.com/` en la dirección). No es secreto, pero va como secreto para no escribirlo en el repo.

**Cargarlos**, desde una máquina con `gh` y permiso de administrador en `pathsto/app`:

```sh
gh secret set CLOUDFLARE_API_TOKEN --repo pathsto/app       # pide el valor: pegá el token y Enter
gh secret set CLOUDFLARE_ACCOUNT_ID --repo pathsto/app --body "<el Account ID>"
gh secret list --repo pathsto/app                           # tienen que aparecer los dos
```

Sin `gh`: GitHub → `pathsto/app` → **Settings → Secrets and variables → Actions → New repository secret**, con esos dos nombres. Después, sacar la línea del cron de la máquina (paso 2), para no desplegar dos veces.

## Probarlo sin cuenta

Lo que se puede sin tocar Cloudflare (así se probó esta rama):

```sh
npm run desplegar -- --dry-run                    # todo: clonar, armar, version.json y wrangler deploy --dry-run de los dos
npx wrangler dev --local-protocol https --var API_ORIGIN:http://127.0.0.1:3000   # el sitio, los 301 y /api contra una API local
node --test tools/worker.test.mjs tools/desplegar.test.mjs
```

`wrangler dev` corre el mismo motor que Cloudflare, con `_redirects` y `_headers`. Va con `--local-protocol https` porque le pasa al Worker los pedidos con el host de la ruta (`pathsto.org`): por http, el Worker los redirigiría a `https://pathsto.org`, como en producción.

## Límites del plan gratis frente a lo que Paths To usa

| Límite (plan gratis) | Valor | Lo que usa Paths To | ¿Alcanza? |
|---|---|---|---|
| Pedidos al Worker | 100.000 por día | Las páginas (uno por página abierta), los de `/api` (sesión, progreso, pasos) y los de `www`. Los de `/_astro`, `/medios` y las ilustraciones no cuentan | Sí, para miles de personas por día. Si un día no alcanza, sacar del Worker más rutas en `run_worker_first` y dejar el http → https a «Always Use HTTPS» |
| CPU por pedido | 10 ms | Hoy el Worker solo reenvía. Con la API adentro: hashes, firmas y JSON | Sí. Con la API, medirlo en las métricas del Worker |
| Subpedidos por invocación | 50 | Hoy uno (el proxy). Con Neon por HTTP, cada consulta es uno: `exportar` hace 8 | Sí |
| Archivos estáticos | 20.000 por versión, 25 MiB cada uno | 219 archivos, 6 MB, con ciberseguridad, base y pensamiento | Sí |
| `_redirects` | 2.000 fijas y 100 con comodines | 144 | Sí |
| GitHub Actions | Gratis en repos públicos | 96 revisiones por día de unos segundos, y un armado de unos minutos cuando hay cambios | Sí |
| Neon (después) | 1 GB, 100 CU-hora por mes, 5 GB de transferencia | KB; se apaga a los 5 min sin uso | Con poco uso, sí. Es el primer límite a mirar |
| Resend (después) | 100 mails por día, 3.000 por mes | Uno por cada entrada | Sí por ahora. El segundo a mirar |

Si un límite se queda corto, el paso natural es Workers Paid (5 USD por mes): más pedidos y CPU, y el envío de mails de Cloudflare a cualquier dirección.

## Pasos siguientes: Neon y Resend

Cuando Marcos cree las cuentas. La base de momo es chica: el `pg_dump` se hace y se restaura en segundos; lo que hay que cuidar es que nadie escriba en momo entre el respaldo y el cambio.

1. **Cuentas**: Neon (proyecto en la región más cerca de la gente que lo usa) y Resend, con el dominio `pathsto.org` verificado (sus registros DNS van en la misma zona).
2. **Código** (un PR, sin desplegar):
   - `deploy/worker.mjs`: para `/api/*`, en vez de `aLaApi`, la app de `api/src/worker.ts` (importarla y llamar a su `fetch`). `API_ORIGIN`, `API_PROXY_SECRET` y `deploy/sitio.mjs` → `aLaApi` se van; `api/wrangler.toml` también.
   - `wrangler.toml`: `compatibility_flags = ["nodejs_compat"]` y en `[vars]` lo que hoy tiene `api/wrangler.toml`: `MAILER = "resend"`, `MAIL_FROM = "Paths To <entrar@pathsto.org>"`, `ALLOWED_EMAILS` si sigue cerrado, y `TURNSTILE_SITE_KEY`.
   - `deploy.yml`: antes de `wrangler deploy`, `npm run migrar -w api` con `DATABASE_URL` y `EMAIL_HASH_SECRET` como secretos del repo (la migración necesita la clave de las huellas).
3. **Secretos del Worker**, una vez: `npx wrangler secret put DATABASE_URL`, `EMAIL_HASH_SECRET` (la misma de momo: con otra nadie encuentra su cuenta), `RESEND_API_KEY` y `TURNSTILE_SECRET`.
4. **Ensayo**: restaurar un respaldo de momo en un proyecto de Neon de prueba, `npm run migrar -w api` (tiene que decir «La base ya estaba al día»), y probar entrar, completar un paso, exportar y borrar una cuenta de prueba con `wrangler dev` apuntado a esa base (lo que hace `tools/probar-compose.mjs`).
5. **Corte** (unos minutos):
   1. En momo, `docker compose stop api`. El sitio sigue en pie desde Cloudflare; `/api` responde 502 y lo que se guarda sin sesión queda en el navegador y se sube al volver.
   2. `docker compose exec -T db pg_dump -U gufa gufa > respaldo-corte.sql`.
   3. `psql "$NEON_URL" < respaldo-corte.sql` en el proyecto definitivo (vacío), y comparar cuántas filas tiene cada tabla en las dos bases.
   4. Mergear el PR del paso 2: el Worker pasa a servir la API con Neon. Las sesiones viajan en la tabla `sesiones`: quien tenía sesión sigue adentro.
6. **Respaldo**: momo queda una semana con la base del corte, apagada. Si algo falla, se vuelve a desplegar la versión con el proxy (`git revert`) y se levanta la API de momo. Después, un `pg_dump` diario de Neon (Neon Free guarda solo 6 horas de historia) bajado por una máquina propia: no como artefacto de Actions, que en un repo público cualquiera baja.
7. **Más adelante**, si las consultas por HTTP se sienten lentas: Hyperdrive delante de Neon (gratis, 100.000 consultas por día).

## Fuentes

Consultadas el 16 de diciembre de 2026 (la de dominios propios, el 17; las de Neon, Supabase, D1, Resend, Email Service y Turnstile, el 15), solo páginas oficiales:

- Archivos estáticos de Workers, `run_worker_first` y el binding `ASSETS`: <https://developers.cloudflare.com/workers/static-assets/binding/>
- `_redirects` en archivos estáticos (2.000 fijas y 100 dinámicas; «Redirects are always followed, regardless of whether or not an asset matches»; no se aplican a lo que responde el Worker): <https://developers.cloudflare.com/workers/static-assets/redirects/>
- `_headers` en archivos estáticos: <https://developers.cloudflare.com/workers/static-assets/headers/>
- Dominios propios de Workers (Cloudflare crea el registro DNS y el certificado; no se puede sobre un CNAME existente): <https://developers.cloudflare.com/workers/configuration/routing/custom-domains/>
- Desplegar desde GitHub Actions (`CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID`): <https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/>
- Permisos de los tokens (Workers Scripts, Workers Routes, Account Settings): <https://developers.cloudflare.com/fundamentals/api/reference/permissions/>
- Configuración de wrangler (`workers_dev`, `preview_urls`, `routes`, `assets`): <https://developers.cloudflare.com/workers/wrangler/configuration/>
- Workers, límites (100.000 pedidos por día, 10 ms de CPU, 50 subpedidos, 20.000 archivos estáticos): <https://developers.cloudflare.com/workers/platform/limits/>
- Workers, precios (archivos estáticos gratis y sin límite, Paid desde 5 USD por mes): <https://developers.cloudflare.com/workers/platform/pricing/>
- Hyperdrive: <https://developers.cloudflare.com/hyperdrive/platform/pricing/>
- D1: <https://developers.cloudflare.com/d1/platform/limits/>
- Neon: <https://neon.com/pricing> y <https://neon.com/docs/introduction/plans>
- Supabase: <https://supabase.com/pricing>
- Resend: <https://resend.com/pricing>
- Cloudflare Email Service (en Free solo a direcciones verificadas): <https://developers.cloudflare.com/email-service/platform/pricing/>
- Turnstile: <https://developers.cloudflare.com/turnstile/plans/>
- Cron de GitHub Actions (puede atrasarse; se apaga tras 60 días sin actividad en repos públicos): <https://docs.github.com/en/actions/writing-workflows/choosing-when-your-workflow-runs/events-that-trigger-workflows#schedule>
