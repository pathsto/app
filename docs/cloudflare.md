# Paths To en Cloudflare

El sitio sale en `https://pathsto.org` desde Cloudflare y sigue andando aunque momo esté apagada. La API todavía corre en momo: no hay cuentas de Neon ni de Resend, así que el Worker de pathsto.org le pasa `/api/*` a la API de momo (`https://gufa.msenatori.com`) hasta que la base pase a Neon. Lo arma y lo despliega Cloudflare Workers Builds, por evento y no por reloj: en cada push a `main` de la app, y cada vez que un repo de contenido avisa, después de pasar sus validaciones, con un POST a un Deploy Hook del Worker. Los ajustes del panel están en [Ponerlo en marcha](#ponerlo-en-marcha). `npm run desplegar` queda para desplegar a mano desde una máquina con la sesión de wrangler (el primer despliegue, o si Workers Builds no anda).

## Recomendación

**Un solo Worker de Cloudflare que sirve el sitio armado como archivos estáticos y la API bajo `/api`, la base en Neon (Postgres gratis) y los mails con Resend.** La primera parte ya está hecha: el Worker sirve el sitio y hace de proxy a momo para `/api`. La segunda (Neon y Resend) espera las cuentas; el código de la API ya está listo para eso (`api/src/worker.ts` habla con Neon y `api/src/mail.ts` con Resend), y los pasos están abajo, en [Pasos siguientes](#pasos-siguientes-neon-y-resend).

Por qué así:

- **Worker con archivos estáticos y no Pages.** Un solo despliegue y un solo `wrangler.toml`; sitio y API en el mismo origen, así la cookie de sesión es de primera parte; y cuesta lo mismo: los pedidos a archivos estáticos son gratis y sin límite, y los archivos que piden las páginas (`/_astro`, `/medios`, las ilustraciones) salen sin pasar por el Worker.
- **Neon y no D1.** Neon es Postgres, no se pausa por falta de uso y `worker.ts` ya lo usa. D1 es SQLite: habría que reescribir casi todas las consultas (`unnest` con arreglos, `jsonb`, `xmax`, `make_interval`, `timestamptz`, `generated always as identity`, el *advisory lock* de `migrar.ts`) y las pruebas de la API. Supabase pausa el proyecto tras una semana sin uso y no tiene respaldos en el plan gratis.
- **Resend y no el Email Service de Cloudflare.** Resend Free manda 100 mails por día (3.000 por mes) a cualquier dirección y ya está programado. El Email Service, con Workers Free, solo manda a direcciones verificadas, y está en beta.

## Qué quedó hecho

| Pieza | Dónde | Qué hace |
|---|---|---|
| Worker del sitio | `wrangler.toml`, `deploy/worker.mjs`, `deploy/sitio.mjs` | Sirve `site/dist` en `pathsto.org` como archivos estáticos. El Worker corre primero para las páginas y `/api` (`run_worker_first`, menos `/_astro/*`, `/medios/*`, `/ilustraciones/*` y los íconos de la marca: `/favicon.svg`, `/favicon.ico`, `/apple-touch-icon.png` y `/og.png`): redirige `http://` a `https://` con un 301, hace de proxy de `/api/*` a `API_ORIGIN` y pasa lo demás a los archivos con `env.ASSETS`, que aplica igual `_redirects`, `_headers`, las barras finales y la página 404. Sin dirección `*.workers.dev` ni de vista previa, para que el sitio no quede en otro origen. |
| `www` | `deploy/www/wrangler.toml` (mismo código) | `www.pathsto.org/<ruta>?<query>` → `https://pathsto.org/<ruta>?<query>`, con un 301. Va en un Worker aparte, sin archivos, así un pedido a `www` nunca sale de los archivos del sitio (por ejemplo `/_astro/*`, que no pasa por el código). |
| Direcciones viejas | `site/dist/_redirects`, que arma `site/astro.config.mjs` | Los archivos estáticos de Workers leen `_redirects` y responden un 301 de verdad, antes de buscar el archivo («Redirects are always followed, regardless of whether or not an asset matches»). Hoy son 144 líneas; el tope es 2.000 fijas y 100 con comodines, y `tools/desplegar.mjs preparar` falla si se pasan. Las páginas con *meta refresh* siguen en el sitio, de respaldo para momo. |
| Encabezados | `site/public/_headers` | Los mismos que pone Caddy en momo (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`), `Strict-Transport-Security` de un año (sin subdominios), `/_astro/*` en caché para siempre (llevan su huella en el nombre) y `/version.json` sin caché. |
| `version.json` | `tools/desplegar.mjs armar` (y `preparar`) | Se publica en `https://pathsto.org/version.json` con el commit de la app y el de cada repo de `caminos.json` con que se armó el sitio. Antes revisa que el sitio entre en los límites de Workers (archivos, tamaño, `_redirects`). |
| Armado | `npm run armar:cloudflare` (`tools/desplegar.mjs armar`) | Lo que corre Workers Builds como *build command*: clona los repos de `caminos.json` en `.desplegar/repos`, valida y arma el sitio con `SITE_URL=https://pathsto.org`, revisa el peso por página y los límites de Workers y escribe `site/dist/version.json`. No sube nada ni necesita secretos. Después, el *deploy command* es `npx wrangler deploy`. |
| Despliegue a mano | `npm run desplegar` (`tools/desplegar.mjs desplegar`) | Desde un checkout limpio de `main` con la sesión de wrangler: el mismo armado, y despliega `www` y después el sitio. Para el primer despliegue o si Workers Builds no anda. |
| Dominios | `routes` con `custom_domain = true` en los dos `wrangler.toml` | Dominios propios de Workers: al desplegar, Cloudflare crea solo el registro DNS y el certificado de `pathsto.org` y de `www.pathsto.org`. No hay que tocar el DNS a mano. |
| Despliegue por evento | Workers Builds (en el panel de Cloudflare), `.node-version` | El Worker `pathsto` conectado a `pathsto/app`, rama `main`: Cloudflare arma y despliega en cada push a `main`, y cuando alguien hace POST a su Deploy Hook. Node 22.23.4, de `.node-version` (Astro no arranca con menos). No hay workflow de despliegue en GitHub: un solo camino. |
| Aviso de los repos de contenido | `.github/workflows/avisar-al-sitio.yml` en cada repo de contenido | En push a `main`, cuando pasaron sus validaciones, POST al Deploy Hook, cuya dirección está en el secreto de la organización `PATHSTO_DEPLOY_HOOK`. Sin ese secreto, avisa y termina en verde. |
| IP de quien pide | `api/src/proteccion.ts`, `API_PROXY_SECRET` | Con un secreto compartido entre el Worker y la API de momo, el límite de pedidos de link por IP ve la IP de cada persona y no la del Worker (abajo). |
| http → https | `deploy/sitio.mjs` → `redireccionHttps` | `http://pathsto.org/<ruta>?<query>` → `https://pathsto.org/<ruta>?<query>`, con un 301, desde el Worker: no depende de «Always Use HTTPS» en la zona (abajo, el ajuste recomendado igual). |
| Producción | `wrangler.toml` `[vars]`, `tools/desplegar.mjs` (`SITIO`) | `SITE_URL=https://pathsto.org`. |

### Cómo se rearma solo cuando cambia un camino

Por evento. Cada repo de contenido (`pathsto/ciberseguridad`, `pathsto/base`, `pathsto/capsulas-pensamiento`) tiene un workflow, «Avisar al sitio», que le pide a Cloudflare que rearme el sitio cuando entra algo en su `main`:

1. Un push a `main` de un repo de contenido corre sus validaciones de siempre (en ciberseguridad y base, «Laboratorios» y «Desafíos»; en capsulas-pensamiento, que no tenía, el mismo workflow lee todos los JSON).
2. Cuando terminan bien, «Avisar al sitio» revisa que ese commit siga siendo el último de `main` (si entró otro, avisa el del commit nuevo cuando pasen sus validaciones) y que todas las validaciones de ese commit hayan pasado, y hace POST al Deploy Hook del Worker `pathsto`. La dirección del hook es el secreto de la organización `PATHSTO_DEPLOY_HOOK`; si no está, deja el aviso «Sin PATHSTO_DEPLOY_HOOK» y termina en verde.
3. Workers Builds clona `main` de la app, corre `npm run armar:cloudflare` (que clona `main` de cada repo de `caminos.json`) y `npx wrangler deploy`. El sitio nuevo trae `version.json` con los commits usados.

Lo que conviene saber:

- Si llegan dos avisos mientras el primer build todavía está en cola, Cloudflare no arma dos veces: responde con el mismo build (`already_exists: true`). Tope: 10 builds por minuto por Worker.
- Si el armado falla (un JSON roto que el repo de contenido no detectó, un tramo que no pasa el validador de la app), el build queda en rojo en Workers & Pages → `pathsto` → Deployments, y el sitio sigue con lo desplegado antes.
- La dirección del hook alcanza para disparar un build, sin más credenciales: por eso va como secreto y nunca en un archivo. Lo peor que puede hacer quien la tenga es gastar minutos de build. Para cambiarla, se borra el hook, se crea otro y se actualiza el secreto.
- «Avisar al sitio» corre con `workflow_run`, que solo existe en `main` y con el código de `main` del repo de contenido: los PRs (también los de forks) no lo disparan y nunca ven el secreto.
- Un repo de contenido nuevo en `caminos.json`: se le copia `.github/workflows/avisar-al-sitio.yml` (con los nombres de sus workflows de validación en `workflows:` y en el paso que los revisa) y se lo suma a los repos que pueden leer `PATHSTO_DEPLOY_HOOK`.

### La sesión en pathsto.org

El navegador habla solo con `pathsto.org`; el Worker le pasa el pedido a momo y le devuelve la respuesta. La cookie `gufa_sesion` queda así:

- **De pathsto.org**, sin `Domain`: el Worker le saca el `Domain` si la API lo pusiera, así queda del host del sitio (y no vale para `www` ni para otros subdominios).
- **`Secure`**: el Worker lo agrega si falta (el sitio es solo https), aunque la API de momo tenga `COOKIE_SECURE=false`.
- **`HttpOnly` y `SameSite=Lax`**, como la pone la API: el sitio y la API son el mismo origen, así que la cookie viaja en todos los pedidos del sitio y no en los de otros sitios.

Para que entrar ande, en el `.env` de momo hacen falta dos cosas (paso 4, abajo): `SITE_URL=https://pathsto.org`, porque de ahí sale el link del mail de entrada y porque la API rechaza los pedidos que cambian algo si su `Origin` no es el de `SITE_URL`; y `COOKIE_SECURE=true`.

### gufa.msenatori.com: qué tiene adelante

Revisado el 16 de diciembre de 2026: responde a cualquiera, por Cloudflare (el túnel de momo), **sin Cloudflare Access ni ningún otro control de acceso**. `GET /` devuelve el sitio de momo y `GET /api/auth/formulario` devuelve el formulario firmado y la clave de Turnstile. `docs/momo.md` no dice nada de esa dirección. Por eso el Worker la puede usar sin credenciales. Lo que eso implica:

- Cualquiera puede hablarle a la API de momo sin pasar por pathsto.org. No es peor que hoy: los pedidos que cambian algo piden JSON y un `Origin` igual al de `SITE_URL`, y el formulario de entrada tiene sus defensas (campo trampa, tiempo mínimo, límites por mail y por IP, Turnstile).
- Para cerrarla, si se quiere: una aplicación de Cloudflare Access sobre `gufa.msenatori.com` con un token de servicio (Zero Trust → Access → Service credentials), y sus dos valores como secretos del Worker, `CF_ACCESS_CLIENT_ID` y `CF_ACCESS_CLIENT_SECRET` (`npx wrangler secret put …`). El Worker ya los manda si están (`deploy/sitio.mjs`). Ojo: con Access delante, el sitio de momo en esa dirección también queda cerrado.

### La IP de quien pide

La API limita los pedidos de link por IP (20 por hora) y la lee de `CF-Connecting-IP`. Cuando un Worker le pide algo a otra zona de Cloudflare, ese encabezado llega con la IP del Worker, la misma para todos, y además el Caddy de momo lo pisa con la IP que ve. Sin más, todas las personas compartirían un solo cupo de 20 pedidos por hora.

Por eso el Worker manda la IP de quien pide en `x-pathsto-ip`, junto con un secreto en `x-pathsto-proxy`, y la API la usa solo si el secreto coincide con su `API_PROXY_SECRET`. Lo que mande un cliente en esos encabezados se borra en el Worker, y la API lo ignora sin el secreto. Sin `API_PROXY_SECRET` (en el Worker o en momo) todo anda igual, con el cupo por IP compartido; el límite por mail sigue siendo por mail.

## Ponerlo en marcha

Una sola vez, en este orden.

### 1. El Worker, si todavía no existe

Workers Builds se conecta a un Worker que ya existe. Si `pathsto` y `pathsto-www` todavía no están en la cuenta, el primer despliegue va a mano, desde la máquina con la sesión de wrangler de la cuenta donde está la zona `pathsto.org`, en un checkout de `pathsto/app` en `main`, sin cambios, con Node 22.23.4 o más:

```sh
git switch main && git pull --ff-only
npm ci
npx wrangler whoami          # la sesión de la cuenta de pathsto.org; si no hay, npx wrangler login
npm run desplegar
```

`npm run desplegar` revisa que el checkout esté en `main` y limpio y que haya sesión de wrangler; clona de GitHub cada repo de `caminos.json` en `.desplegar/repos`, de cero; valida y arma el sitio con `SITE_URL=https://pathsto.org` y revisa el peso por página; revisa los límites de Workers y escribe `site/dist/version.json`; y hace `wrangler deploy` del Worker de `www` y después el del sitio. `npm run desplegar -- --dry-run` hace todo menos subir.

La primera vez, `wrangler deploy` crea los dominios propios: los registros DNS de `pathsto.org` y `www.pathsto.org` y sus certificados, que pueden tardar unos minutos. No tiene que haber otro registro DNS para esos dos nombres (un CNAME lo impide).

Ajustes recomendados de la zona, aunque el Worker ya redirige http a https por su cuenta: **SSL/TLS → Edge Certificates → Always Use HTTPS: On** y **Minimum TLS Version: TLS 1.2**. El sitio ya manda `Strict-Transport-Security` de un año desde `_headers`; no hace falta prender HSTS en la zona, y conviene no sumar `includeSubDomains` ni `preload` mientras haya otros subdominios en duda.

### 2. Workers Builds: el Worker `pathsto` conectado a `pathsto/app`

En [dash.cloudflare.com](https://dash.cloudflare.com): **Workers & Pages** → `pathsto` → **Settings** → **Build** → **Connect** (la primera vez pide instalar la app de Cloudflare en GitHub: darle acceso a `pathsto/app`). Los valores:

| Campo | Valor |
|---|---|
| Git account / Git repository | `pathsto` / `app` |
| Git branch (producción) | `main` |
| Builds for non-production branches | Desmarcado: el sitio no tiene vistas previas (`preview_urls = false`) y cada build gasta minutos |
| Build command | `npm ci --no-audit --no-fund && npm run armar:cloudflare` |
| Deploy command | `npx wrangler deploy` |
| Root directory | `/` (vacío: la raíz del repo, donde están `wrangler.toml` y `package-lock.json`) |
| Build watch paths | Include `*`, Exclude vacío (lo que trae por defecto) |
| API token | El que crea Cloudflare (lo que trae por defecto) |
| Build variables and secrets | `SKIP_DEPENDENCY_INSTALL` = `1`. Ningún secreto |

Por qué así:

- **`SKIP_DEPENDENCY_INSTALL=1` y `npm ci` en el build command**: así la instalación es la de siempre, con `package-lock.json` y los dos workspaces, y no depende de cómo detecte Cloudflare el gestor de paquetes. `npx wrangler deploy` usa el wrangler de `package-lock.json`.
- **Node**: Workers Builds lee `.node-version` de la raíz: 22.23.4, el mínimo de `engines` en `package.json`. No hace falta `NODE_VERSION`; si un día se quiere otra, se cambia `.node-version` (y `engines`).
- **Sin secretos en el build**: el armado solo clona repos públicos por HTTPS y lee Wikipedia. Los secretos del Worker (`API_PROXY_SECRET`, y después los de Neon y Resend) son del Worker, no del build, y `wrangler deploy` no los toca: un secreto sigue entre despliegues salvo que `[vars]` traiga una variable con el mismo nombre, y `wrangler.toml` solo tiene `SITE_URL` y `API_ORIGIN`. Las variables de texto que se carguen a mano en el panel, en cambio, las pisa cada despliegue: todo lo que no es secreto va en `wrangler.toml`.
- **El commit de la app** en `version.json` sale de `WORKERS_CI_COMMIT_SHA`, la variable que pone Workers Builds.
- **Tiempos**: el plan gratis da 3.000 minutos de build por mes, uno a la vez y hasta 20 minutos cada uno; un armado tarda unos pocos minutos.

Para probarlo: **Deployments** → el último build, o un push a `main` de la app. El log tiene que mostrar el clon de los tres repos, el resumen de `tools/peso.mjs`, `version.json: app …` y el `wrangler deploy`.

**`www`** (`pathsto-www`) casi nunca cambia: solo redirige y comparte `deploy/worker.mjs` y `deploy/sitio.mjs`. Se puede seguir desplegando a mano (`npx wrangler deploy -c deploy/www/wrangler.toml`) cuando cambie alguno de esos archivos, o conectarlo también: **Workers & Pages** → `pathsto-www` → **Settings** → **Build** → **Connect**, mismo repo y rama, **Root directory** `deploy/www`, **Build command** vacío, **Deploy command** `npx wrangler deploy`, **Build watch paths** Include `deploy/*`, y sin builds de otras ramas. No lleva Deploy Hook: el contenido no le cambia nada.

### 3. El Deploy Hook y el secreto de la organización

1. **Workers & Pages** → `pathsto` → **Settings** → **Builds** → **Deploy Hooks**: **Name** `Repos de contenido`, **Branch** `main` → **Create**. Copiá la dirección (`https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/<id>`).
2. Probalo una vez: `curl -fsS -X POST "<la dirección>"` responde con un `build_uuid` y en **Deployments** aparece un build.
3. Guardala como secreto de la organización en GitHub, solo para los repos de contenido. Con `gh` y permiso de administrador en la organización:

   ```sh
   gh secret set PATHSTO_DEPLOY_HOOK --org pathsto --repos ciberseguridad,base,capsulas-pensamiento   # pide el valor: pegá la dirección y Enter
   ```

   Sin `gh`: GitHub → organización `pathsto` → **Settings** → **Secrets and variables** → **Actions** → **New organization secret**, **Name** `PATHSTO_DEPLOY_HOOK`, **Repository access** «Selected repositories» con los tres repos de contenido.
4. Mergear en cada repo de contenido el PR de la rama `avisar-al-sitio` (agrega `.github/workflows/avisar-al-sitio.yml`). Desde el próximo push a `main` de cualquiera, el sitio se rearma solo.

Después, si había un cron en alguna máquina corriendo `npm run desplegar -- --si-cambio`, sacarlo: ese modo ya no existe.

### 4. momo, para la API detrás de pathsto.org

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

o en el dashboard: **Workers & Pages → pathsto → Settings → Variables and Secrets → Add → Secret**. Hasta que exista el Worker (paso 1), este comando no tiene dónde guardarlo: hacelo después del primer despliegue. Los despliegues de Workers Builds no lo borran (paso 2).

### 5. Qué mirar después del primer despliegue

- `https://pathsto.org` abre la portada, y `https://pathsto.org/version.json` dice los commits desplegados. Después de un push a `main` de un repo de contenido, en unos minutos dice el commit nuevo de ese repo.
- `curl -sI https://pathsto.org/materias/programacion` responde `301` con `location: /ciberseguridad/tramos/programacion/`.
- `curl -sI https://www.pathsto.org/acerca/` responde `301` con `location: https://pathsto.org/acerca/`.
- `curl -sI http://pathsto.org/acerca/` responde `301` con `location: https://pathsto.org/acerca/`.
- `curl -s https://pathsto.org/api/auth/formulario` devuelve el formulario (llega a momo).
- Entrar con un mail habilitado: el link del mail lleva a `pathsto.org/entrar/`, y en las herramientas del navegador la cookie `gufa_sesion` es de `pathsto.org`, `HttpOnly`, `Secure` y `SameSite=Lax`.

## Probarlo sin cuenta

Lo que se puede sin tocar Cloudflare (así se probó esta rama):

```sh
npm run armar:cloudflare                          # lo que corre Workers Builds antes de npx wrangler deploy
npx wrangler deploy --dry-run                     # lo que subiría el deploy command
npm run desplegar -- --dry-run                    # el despliegue a mano entero, con wrangler deploy --dry-run de los dos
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
| Workers Builds | 3.000 minutos de build por mes, uno a la vez, 20 minutos cada uno | Un armado de unos minutos por push a `main` de la app o de un repo de contenido | Sí, para cientos de pushes por mes |
| GitHub Actions (avisos) | Gratis en repos públicos | Unos segundos por push a `main` de un repo de contenido | Sí |
| Neon (después) | 1 GB, 100 CU-hora por mes, 5 GB de transferencia | KB; se apaga a los 5 min sin uso | Con poco uso, sí. Es el primer límite a mirar |
| Resend (después) | 100 mails por día, 3.000 por mes | Uno por cada entrada | Sí por ahora. El segundo a mirar |

Si un límite se queda corto, el paso natural es Workers Paid (5 USD por mes): más pedidos y CPU, y el envío de mails de Cloudflare a cualquier dirección.

## Pasos siguientes: Neon y Resend

Cuando Marcos cree las cuentas. La base de momo es chica: el `pg_dump` se hace y se restaura en segundos; lo que hay que cuidar es que nadie escriba en momo entre el respaldo y el cambio.

1. **Cuentas**: Neon (proyecto en la región más cerca de la gente que lo usa) y Resend, con el dominio `pathsto.org` verificado (sus registros DNS van en la misma zona).
2. **Código** (un PR, sin desplegar):
   - `deploy/worker.mjs`: para `/api/*`, en vez de `aLaApi`, la app de `api/src/worker.ts` (importarla y llamar a su `fetch`). `API_ORIGIN`, `API_PROXY_SECRET` y `deploy/sitio.mjs` → `aLaApi` se van; `api/wrangler.toml` también.
   - `wrangler.toml`: `compatibility_flags = ["nodejs_compat"]` y en `[vars]` lo que hoy tiene `api/wrangler.toml`: `MAILER = "resend"`, `MAIL_FROM = "Paths To <entrar@pathsto.org>"`, `ALLOWED_EMAILS` si sigue cerrado, y `TURNSTILE_SITE_KEY`.
   - Workers Builds: el **Deploy command** pasa a `npm run migrar -w api && npx wrangler deploy`, con `DATABASE_URL` y `EMAIL_HASH_SECRET` como secretos del build (**Build variables and secrets**, marcados como secreto; la migración necesita la clave de las huellas).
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

Consultadas el 16 de diciembre de 2026 (la de dominios propios y las de Workers Builds, el 17; las de Neon, Supabase, D1, Resend, Email Service y Turnstile, el 15), solo páginas oficiales:

- Archivos estáticos de Workers, `run_worker_first` y el binding `ASSETS`: <https://developers.cloudflare.com/workers/static-assets/binding/>
- `_redirects` en archivos estáticos (2.000 fijas y 100 dinámicas; «Redirects are always followed, regardless of whether or not an asset matches»; no se aplican a lo que responde el Worker): <https://developers.cloudflare.com/workers/static-assets/redirects/>
- `_headers` en archivos estáticos: <https://developers.cloudflare.com/workers/static-assets/headers/>
- Dominios propios de Workers (Cloudflare crea el registro DNS y el certificado; no se puede sobre un CNAME existente): <https://developers.cloudflare.com/workers/configuration/routing/custom-domains/>
- Workers Builds, ajustes (build command, deploy command, root directory, variables, `WORKERS_CI_COMMIT_SHA`): <https://developers.cloudflare.com/workers/ci-cd/builds/configuration/>
- Workers Builds, imagen de build (Node de `.node-version` o `.nvmrc`, 22.23.4 preinstalado, `SKIP_DEPENDENCY_INSTALL`, git): <https://developers.cloudflare.com/workers/ci-cd/builds/build-image/>
- Deploy Hooks (POST sin autenticación, un build por rama, sin duplicados mientras hay uno en cola, 10 por minuto por Worker): <https://developers.cloudflare.com/workers/ci-cd/builds/deploy-hooks/>
- Build watch paths: <https://developers.cloudflare.com/workers/ci-cd/builds/build-watch-paths/>
- Workers Builds, límites (3.000 minutos por mes, 1 build a la vez, 20 minutos): <https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/>
- Secretos de Workers (una variable con el mismo nombre reemplaza al secreto): <https://developers.cloudflare.com/workers/configuration/secrets/>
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
- `workflow_run` de GitHub Actions (solo con el workflow de la rama por defecto): <https://docs.github.com/en/actions/writing-workflows/choosing-when-your-workflow-runs/events-that-trigger-workflows#workflow_run>
- Secretos de organización: <https://docs.github.com/en/actions/security-for-github-actions/security-guides/using-secrets-in-github-actions#creating-secrets-for-an-organization>
