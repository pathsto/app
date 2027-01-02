# Paths To en Cloudflare

El sitio sale en `https://pathsto.org` desde Cloudflare y sigue andando aunque momo esté apagada. La API también corre ahí, dentro del mismo Worker: `/api/avance` guarda en D1 los avances cifrados de «Llevar mi avance» ([llevar-avance.md](llevar-avance.md)) y `/api/foro`, el foro por tramo ([foro.md](foro.md)). No hay cuentas, mail ni datos por persona en el servidor. Hasta el corte (abajo, [El corte](#el-corte-apagar-la-api-de-momo)), el resto de `/api/*` sigue yendo a la API vieja de momo (`https://gufa.msenatori.com`) para que quien tenía cuenta baje lo suyo con `/api/exportar`. Lo arma y lo despliega Cloudflare Workers Builds, por evento y no por reloj: en cada push a `main` de la app, y cada vez que un repo de contenido avisa, después de pasar sus validaciones, con un POST a un Deploy Hook del Worker. Los ajustes del panel están en [Ponerlo en marcha](#ponerlo-en-marcha). `npm run desplegar` queda para desplegar a mano desde una máquina con la sesión de wrangler (el primer despliegue, o si Workers Builds no anda).

## Recomendación

**Un solo Worker de Cloudflare que sirve el sitio armado como archivos estáticos y la API de avances bajo `/api`, con los blobs cifrados en D1.**

Por qué así:

- **Worker con archivos estáticos y no Pages.** Un solo despliegue y un solo `wrangler.toml`; sitio y API en el mismo origen; y cuesta lo mismo: los pedidos a archivos estáticos son gratis y sin límite, y los archivos que piden las páginas (`/_astro`, `/medios`, las ilustraciones) salen sin pasar por el Worker.
- **D1 y no Neon.** Sin cuentas, la base guarda una sola cosa: un blob cifrado por llave (`api/migrations/0001_bultos.sql`). Eso entra cómodo en SQLite, D1 va en la misma cuenta de Cloudflare, sin otra cuenta ni otra credencial, y el Worker le habla por un binding, sin red. Las consultas de Postgres que hacían falta antes (las de las cuentas) se fueron con las cuentas.
- **Sin mail.** La llave es el link: no hay que mandarle nada a nadie, así que no hace falta Resend ni el Email Service.

## Qué quedó hecho

| Pieza | Dónde | Qué hace |
|---|---|---|
| Worker del sitio | `wrangler.toml`, `deploy/worker.mjs`, `deploy/sitio.mjs` | Sirve `site/dist` en `pathsto.org` como archivos estáticos. El Worker corre primero para las páginas y `/api` (`run_worker_first`, menos `/_astro/*`, `/medios/*`, `/ilustraciones/*` y los íconos de la marca: `/favicon.svg`, `/favicon.ico`, `/apple-touch-icon.png` y `/og.png`): redirige `http://` a `https://` con un 301, atiende `/api/salud`, `/api/avance*` y `/api/foro*` con la API (`api/src/worker.ts`, D1 en el binding `DB`), hace de proxy del resto de `/api/*` a `API_ORIGIN` mientras exista (hasta el corte; sin él, 404), redirige `/<camino>/materias/…` a `/<camino>/tramos/…` y pasa lo demás a los archivos con `env.ASSETS`, que aplica igual `_redirects`, `_headers`, las barras finales y la página 404. Sin dirección `*.workers.dev` ni de vista previa, para que el sitio no quede en otro origen. |
| `www` | `deploy/www/wrangler.toml` (mismo código) | `www.pathsto.org/<ruta>?<query>` → `https://pathsto.org/<ruta>?<query>`, con un 301. Va en un Worker aparte, sin archivos, así un pedido a `www` nunca sale de los archivos del sitio (por ejemplo `/_astro/*`, que no pasa por el código). |
| Direcciones viejas | `deploy/sitio.mjs` → `redireccionDeTramo`, y `site/dist/_redirects`, que arma `internal/armar/endpoints.go` | Las de `/<camino>/materias/…`, dos por página y por idioma, las redirige el Worker con un 301, solo si están la página de antes y la de ahora: una dirección que nunca existió sigue dando 404. No van en `_redirects` porque con ellas pasó de 2.000 y frenó el despliegue, y un comodín redirigiría también lo que no existió. Las demás: los archivos estáticos de Workers leen `_redirects` y responden un 301 de verdad, antes de buscar el archivo («Redirects are always followed, regardless of whether or not an asset matches»). Hoy son 770 líneas; el tope es 2.000 fijas y 100 con comodines, y el armado falla si se pasan. El CI de cada pull request revisa lo mismo con el contenido real (`tools/desplegar.mjs revisar`). Las páginas con *meta refresh* siguen en el sitio, de respaldo. |
| API de avances | `api/src/app.ts`, `api/migrations/`, `[[d1_databases]]`, `[[ratelimits]]` en `wrangler.toml` | Crear, leer, reemplazar y borrar un blob cifrado por llave, con tope de tamaño (1 MiB), límite de pedidos por IP con el Rate Limiting de Workers (60 por minuto en todo `/api/avance`, 5 por minuto para crear), Turnstile al crear si se cargan sus claves, sin guardar IPs ni dejarlas en los logs. Un blob vence al año sin uso, y la API borra los vencidos por tandas mientras se usa, sin cron. Detalle en [llevar-avance.md](llevar-avance.md). |
| Encabezados | `site/public/_headers` | `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Strict-Transport-Security` de un año (sin subdominios), `/_astro/*` en caché para siempre (llevan su huella en el nombre), `/version.json` sin caché, los archivos para bajar de los atajos (`/atajos/<id>/archivos/*`) como texto y descarga, y los de los desafíos (`/medios/desafios/*`) solo como descarga. |
| `version.json` | `tools/desplegar.mjs armar` (y `preparar`) | Se publica en `https://pathsto.org/version.json` con el commit de la app y el de cada repo de `caminos.json` con que se armó el sitio. Antes revisa que el sitio entre en los límites de Workers (archivos, tamaño, `_redirects`). |
| Armado | `npm run armar:cloudflare` (`tools/desplegar.mjs armar`) | Lo que corre Workers Builds como *build command*: clona los repos de `caminos.json` en `.desplegar/repos`, valida y arma el sitio con `SITE_URL=https://pathsto.org`, revisa el peso por página y los límites de Workers y escribe `site/dist/version.json`. No sube nada ni necesita secretos. Después, el *deploy command* es `npx wrangler deploy`. |
| Despliegue a mano | `npm run desplegar` (`tools/desplegar.mjs desplegar`) | Desde un checkout limpio de `main` con la sesión de wrangler: el mismo armado, y despliega `www` y después el sitio. Para el primer despliegue o si Workers Builds no anda. |
| Dominios | `routes` con `custom_domain = true` en los dos `wrangler.toml` | Dominios propios de Workers: al desplegar, Cloudflare crea solo el registro DNS y el certificado de `pathsto.org` y de `www.pathsto.org`. No hay que tocar el DNS a mano. |
| Despliegue por evento | Workers Builds (en el panel de Cloudflare), `.node-version` | El Worker `pathsto` conectado a `pathsto/app`, rama `main`: Cloudflare arma y despliega en cada push a `main`, y cuando alguien hace POST a su Deploy Hook. Node 22.23.4, de `.node-version`, y Go para compilar `cmd/pathsto`. No hay workflow de despliegue en GitHub: un solo camino. |
| Aviso de los repos de contenido | `.github/workflows/avisar-al-sitio.yml` en cada repo de contenido | Tras un push a `main` que pasó sus validaciones, POST al Deploy Hook, cuya dirección está en el secreto de la organización `PATHSTO_DEPLOY_HOOK`. Hay dos esquemas: el aviso único al final de «Validación» y el anterior ([qué usa cada repo](#qué-usa-cada-repo)). |
| IP de quien pide (hasta el corte) | `deploy/sitio.mjs`, `API_PROXY_SECRET` | Con un secreto compartido entre el Worker y la API de momo, la API vieja ve la IP de cada persona y no la del Worker (abajo). Se va con el corte. |
| http → https | `deploy/sitio.mjs` → `redireccionHttps` | `http://pathsto.org/<ruta>?<query>` → `https://pathsto.org/<ruta>?<query>`, con un 301, desde el Worker: no depende de «Always Use HTTPS» en la zona (abajo, el ajuste recomendado igual). |
| Producción | `wrangler.toml` `[vars]`, `tools/desplegar.mjs` (`SITIO`) | `SITE_URL=https://pathsto.org`. |

### Cómo se rearma solo cuando cambia un camino

Por evento. Cuando entra algo en el `main` de un repo de contenido y pasan sus validaciones, el repo le pide a Cloudflare que rearme el sitio:

1. Un push a `main` corre las validaciones del repo.
2. Si pasa todo y ese commit sigue siendo el último de `main`, el repo hace POST al Deploy Hook del Worker `pathsto`. Si ya entró otro commit, no avisa: le toca a la corrida del commit nuevo. (`capsulas-pensamiento` no hace esa comparación.)
3. Workers Builds clona `main` de la app, corre `npm run armar:cloudflare` (que clona `main` de cada repo de `caminos.json`) y `npx wrangler deploy`. El sitio nuevo trae `version.json` con los commits usados.

El aviso no dice qué repo cambió: cualquiera rearma el sitio entero, con el `main` de todos.

#### Qué usa cada repo

Revisado en el `main` de cada repo el 26 de diciembre de 2026; entre paréntesis, el commit revisado. Solo `base` y `ciberseguridad` tienen el aviso único; los otros cinco siguen con el esquema anterior.

| Repo | Esquema | Qué espera el aviso | Botón «Run workflow» | Controles obligatorios de `main` |
|---|---|---|---|---|
| `pathsto/base` (`5e88de0`) | Aviso único | Los trabajos de «Validación» | Sí | «JSON, plan de la base y lista de laboratorios» y «Lista de desafíos» |
| `pathsto/ciberseguridad` (`fd34657`) | Aviso único | Los trabajos de «Validación» | Sí | «JSON y lista de laboratorios» y «Lista de desafíos» |
| `pathsto/working-with-agents` (`6bd1939`) | Anterior, con `workflow_run` | El workflow «Contenido» | Sí | «JSON y plan del camino» |
| `pathsto/atajos` (`63bd367`) | Anterior, con `workflow_run` | El workflow «Validar atajos» | No | «validar» y «Peso de las páginas» |
| `pathsto/shortcuts_langchain` (`8c7ad6c`) | Anterior, con `workflow_run` | El workflow «Validar atajo» | No | Ninguno |
| `pathsto/shortcuts_agent_evals` (`2f64c61`) | Anterior, con `workflow_run` | El workflow «Validar atajo» | No | Ninguno |
| `pathsto/capsulas-pensamiento` (`a8ab08c`) | Anterior, en un solo trabajo | La lectura de los JSON, en el mismo trabajo que avisa. No corre en los pull requests | Sí | Ninguno |

#### Validación con aviso final único

Antes, en `base` y `ciberseguridad`, «Avisar al sitio» corría al terminar «Laboratorios» y otra vez al terminar «Desafíos», y los dos podían avisar por el mismo commit. Ahora todo está en un workflow, «Validación» (`.github/workflows/validacion.yml`):

- `contenido` lee los JSON y arma la lista de laboratorios; `laboratorio` corre uno por elemento de esa lista.
- `buscar` arma la lista de desafíos; `desafio` corre uno por elemento.
- `avisar` («Rearmar pathsto.org») depende de los cuatro y va al final. Corre solo en un push a `main` en el que pasó todo, y llama a `.github/workflows/avisar-al-sitio.yml`, que hace un solo POST, sin reintentos.

`avisar-al-sitio.yml` es un archivo aparte para tener el botón **Run workflow**, que avisa sin correr las pruebas.

**Matrices vacías.** GitHub no acepta una matriz sin elementos, así que un repo sin laboratorios o sin desafíos saltea ese trabajo. El aviso sale igual, pero solo si la lista salió vacía de verdad (`[]`). Si el trabajo se salteó por otra causa, por ejemplo porque falló el que arma la lista, no avisa. `base` hoy no tiene laboratorios ni desafíos: saltea los dos y avisa.

**Permisos y secreto.**

- `validacion.yml` tiene `contents: read`. El trabajo `avisar` suma `actions: read`, para mirar los intentos anteriores de la corrida; `contents: read` le sirve para ver cuál es el último commit de `main`. Usa el `github.token` de la corrida: no hace falta crear ninguno.
- `PATHSTO_DEPLOY_HOOK` es un secreto de la organización y el repo tiene que estar entre los que pueden leerlo. En «Validación» lo recibe solo `avisar`; en los pull requests, también los de forks, ese trabajo se saltea.
- Si el secreto falta, el aviso deja la advertencia «Sin PATHSTO_DEPLOY_HOOK» y termina en verde sin avisar.

**Controles obligatorios.** La protección de `main` los exige por el nombre del trabajo (`name:`). Si cambia el nombre, hay que cambiarlo también en **Settings → Branches**; si no, los pull requests quedan esperando un control que nunca llega. Se exigen los dos que corren siempre, los que arman las listas. No sirven los de cada laboratorio o desafío, porque sus nombres cambian con el contenido, ni «Rearmar pathsto.org», que en un pull request siempre se saltea y GitHub cuenta un trabajo salteado como pasado. Por eso, un laboratorio o un desafío en rojo no frena el merge por sí solo: hay que mirarlo antes de mergear. En `main`, sí frena el aviso, pero no impide que se publique: el próximo armado, lo pida quien lo pida, clona ese `main`. Arreglalo o revertilo enseguida.

#### Si algo falló

En `base` y `ciberseguridad`, mirá en la corrida de «Validación» del push a `main` cómo quedó «Rearmar pathsto.org»:

| Cómo quedó | Qué pasó | Qué hacer |
|---|---|---|
| Salteado | Falló una validación; no salió ningún aviso | Si fue algo pasajero, **Re-run failed jobs**: al pasar todo, avisa. Si es un error del contenido, arreglalo con otro commit |
| Cancelado, sin haber arrancado | Se canceló la corrida durante las validaciones; no salió ningún aviso | **Re-run all jobs**, para que terminen las validaciones. El aviso puede quedar en rojo con «No repito el aviso», porque solo se repite si antes quedó salteado. Con todo lo demás en verde, [comprobá el sitio](#comprobar-el-sitio-antes-de-avisar-a-mano) y usá el botón |
| Verde, «Rearmado de pathsto.org pedido» | Cloudflare aceptó el aviso | Nada: relanzar la corrida no manda otro. Si el sitio no cambió, mirá el armado en Cloudflare |
| Verde, «ya no es el último commit de main» | No avisó: le toca a la corrida del commit nuevo | Mirá esa corrida. Si está en rojo, hay que arreglarla |
| Verde, «Sin PATHSTO_DEPLOY_HOOK» | No avisó | Dale acceso al secreto, [comprobá el sitio](#comprobar-el-sitio-antes-de-avisar-a-mano) y usá el botón: relanzar no avisa, porque el trabajo ya terminó bien |
| Verde, «El aviso ya corrió en el intento N» | Este intento no avisó | Mirá el intento que nombra: pudo avisar, o terminar en verde sin avisar por uno de los dos casos de arriba |
| Rojo, «Cloudflare rechazó el aviso» | Respondió 4xx; no hay armado | Con un 429, esperá un minuto: es el tope de pedidos. Si no, revisá el secreto y el Deploy Hook. Después, [comprobá el sitio](#comprobar-el-sitio-antes-de-avisar-a-mano) y usá el botón |
| Rojo, «No se sabe si el aviso llegó» | No hubo una respuesta clara: puede haber llegado | Seguí [Entrega incierta](#entrega-incierta) |
| Rojo o cancelado después de arrancar, sin ninguno de esos mensajes | Se cortó antes o durante el POST | Si el paso «POST al Deploy Hook» no llegó a empezar, no avisó: [comprobá el sitio](#comprobar-el-sitio-antes-de-avisar-a-mano) y usá el botón. Si empezó, seguí [Entrega incierta](#entrega-incierta) |
| Rojo, «No repito el aviso» | Se relanzó una corrida en la que el aviso no había terminado bien | Mirá en el intento que nombra el error cuál de los casos de arriba fue |

Una vez que el aviso llegó a correr, relanzar no manda otro, haya terminado bien o mal. El botón es siempre una corrida nueva: **Actions → Avisar al sitio → Run workflow**, en `main`. Relanzar una corrida vieja del botón tampoco manda otro aviso. GitHub deja relanzar una corrida hasta 30 días después de la primera vez.

En los otros cinco repos es distinto:

- **Si falló la validación** por algo pasajero, relanzá la validación y no el aviso: al pasar, avisa si ese commit sigue siendo el último de `main`. Si es un error del contenido, arreglalo con otro commit. En `capsulas-pensamiento` es la misma corrida, y avisa aunque haya entrado otro commit: se publica el `main` de ese momento, no el commit que relanzaste.
- **Si falló el aviso**, ya reintentó solo hasta tres veces (`curl --retry 3`), y relanzar «Avisar al sitio» sí manda otro. En `atajos`, `shortcuts_langchain` y `shortcuts_agent_evals`, que no tienen botón, esa es la forma de repetirlo; si ese commit ya no es el último de `main`, no avisa.
- **Si falta el secreto**, esos tres terminan en rojo, con «Falta PATHSTO_DEPLOY_HOOK». `working-with-agents` y `capsulas-pensamiento` terminan en verde, con la advertencia.

#### Entrega incierta

Si se cortó la conexión, venció el tiempo o la respuesta no se entiende, desde GitHub no hay forma de saber si Cloudflare recibió el aviso. No lo repitas sin mirar:

1. Anotá la hora UTC que dice el error. Si no hay mensaje, usá la hora en que empezó el paso «POST al Deploy Hook».
2. En Cloudflare, **Workers & Pages** → `pathsto` → **Deployments** → **View build history**, buscá un armado desde esa hora, o uno anterior que a esa hora siguiera en cola: el aviso pudo sumarse a ese. Los que arrancó un Deploy Hook lo dicen en **Triggered by**; ojo, que el hook es el mismo para todos los repos.
3. Si hay uno, sea de quien sea, esperá a que termine y mirá [`version.json`](#comprobar-el-sitio-antes-de-avisar-a-mano): si trae tu commit o uno posterior, listo. Si el armado falló, seguí esa sección desde el paso 1.
4. Si no hay ninguno, o terminó bien sin tu commit, [comprobá el sitio](#comprobar-el-sitio-antes-de-avisar-a-mano) y avisá a mano.

Un aviso de más no rompe nada: si hay un armado en cola o arrancando, Cloudflare responde con ese mismo (`already_exists: true`); si ya empezó, arma otra vez y gasta minutos de build.

#### Comprobar el sitio antes de avisar a mano

El botón no mira si las validaciones pasaron (en `capsulas-pensamiento`, vuelve a leer los JSON y nada más): pide armar con lo que haya en `main`. Antes de usarlo:

1. **Las validaciones del último commit de `main` están en verde.** Si siguen corriendo, esperá: el aviso sale solo. Si fallaron, primero se arreglan. Un aviso fallido también puede dejar la corrida en rojo con las pruebas en verde, así que mirá adentro:
   - **En `base` y `ciberseguridad`**, los trabajos de «Validación». Tienen que estar en verde «Lista de desafíos» y «JSON, plan de la base y lista de laboratorios» (en `ciberseguridad`, «JSON y lista de laboratorios»), y también cada laboratorio y cada desafío, o salteados si no hay ninguno. Si se cumple y lo único en rojo es «Rearmar pathsto.org / Aviso a Cloudflare», las pruebas pasaron y falló el aviso.
   - **En `capsulas-pensamiento`**, los pasos del trabajo «JSON y rearmar pathsto.org». Si «Leer todos los JSON» está en verde y lo rojo es «POST al Deploy Hook», falló el aviso.
   - **En los otros cuatro**, el aviso es otra corrida, «Avisar al sitio»: alcanza con que esté en verde la de validación («Contenido», «Validar atajos» o «Validar atajo»).
2. **`version.json` todavía no trae ese commit.** Compará los dos (acá, para `base`):

   ```sh
   curl -fsS https://pathsto.org/version.json
   git ls-remote https://github.com/pathsto/base.git refs/heads/main
   ```

   | Campo | Qué dice |
   |---|---|
   | `app` | El commit de `pathsto/app` con que se armó |
   | `repos` | El commit de cada repo de `caminos.json`, por `owner/nombre` |
   | `armado` | Cuándo terminó el armado, en UTC. El despliegue viene después |

   Si `repos["pathsto/base"]` es el último commit de `main`, el sitio ya está al día: no hace falta avisar. Que `armado` sea reciente no alcanza, porque pudo clonar antes de tu push.
3. **No hay un armado en curso, y el último no falló** en **Workers & Pages** → `pathsto` → **Deployments** → **View build history**. Si hay uno en cola o corriendo, esperá a que termine y volvé a mirar `version.json`. Si el último falló, leé el log: el sitio sigue con lo anterior, y otro aviso va a fallar igual mientras siga la causa. Si fue algo pasajero (un clon, `npm`) o ya se corrigió, **Retry build** en ese armado o el botón.

Si las validaciones pasaron, falta tu commit, no hay ningún armado pendiente y el último no falló (o su causa ya está resuelta), ahí sí: **Actions → Avisar al sitio → Run workflow**, en `main`. Después, `version.json` tiene que traer el commit.

#### Dar de alta un repo nuevo

El repo tiene que ser público: el armado lo clona sin credenciales.

1. **Los workflows.** Copiá de `pathsto/base` `.github/workflows/validacion.yml` y `.github/workflows/avisar-al-sitio.yml`, y adaptalos:
   - Cambiá `pathsto/base` por el repo nuevo en los dos `if:` que lo nombran, uno en cada archivo. Si queda el de antes, el aviso se saltea siempre.
   - Dejá las validaciones que el repo necesita. `validacion.yml` llama a scripts de `.github/` (`validar-base.mjs`, `probar-lab.sh`, `listar-desafios.sh`, `probar-desafio.sh`): copiá los que uses y sacá los trabajos y pasos de los otros. `validar-base.mjs` sirve solo para una base; para un camino, mirá `validar-camino.mjs`, en `working-with-agents`.
   - Para un atajo solo en su repo, con `capsulas.json` en la raíz, partí del trabajo `formato` de `validar.yml`, en `shortcuts_langchain`, y de su `herramientas/validar.mjs`. Hay que adaptar:
     - en `herramientas/validar.mjs`, el nombre del repo (`pathsto/shortcuts_langchain`): si queda el de antes, falla siempre;
     - ahí mismo, las reglas de ese curso que el tuyo no siga: licencia CC-BY-SA-4.0, español e inglés con las traducciones al día, y 2 o 3 minutos y una sola pregunta por cápsula;
     - en el trabajo, el commit de `pathsto/app` con que se valida (`ref:`): poné uno actual.

     El trabajo `proyecto` del mismo archivo prueba el código de ese curso: no lo copies.
   - Cada trabajo de validación va en `needs:` de `avisar` y también en su `if:`, con `result == 'success'`. Si usa una matriz que puede quedar vacía, aceptá `skipped` solo con la lista en `[]`, como hacen los dos que ya están. Si sacás un trabajo, sacalo de los dos lugares: si queda en uno, el workflow no es válido o el aviso se saltea siempre.
   - No cambies los nombres «Rearmar pathsto.org» y «Aviso a Cloudflare»: al relanzar, el aviso se busca a sí mismo por ellos.
2. **El secreto.** En GitHub, organización `pathsto` → **Settings** → **Secrets and variables** → **Actions** → `PATHSTO_DEPLOY_HOOK`, sumá el repo a **Repository access**. No hace falta volver a cargar el valor. Hacelo antes del primer push a `main` con el workflow.
3. **La protección de `main`.** Después de la primera corrida en un pull request, exigí por nombre los trabajos que corren siempre.
4. **`caminos.json`.** Con el contenido ya en `main`, sumá el repo en un pull request de la app. Al mergearlo, el push a la app rearma el sitio con el repo nuevo.
5. **Comprobalo.** `version.json` tiene que listar el repo. En el próximo push a su `main`, «Rearmar pathsto.org» termina en verde con «Rearmado de pathsto.org pedido» y `version.json` pasa a ese commit. Sumá el repo a la [tabla](#qué-usa-cada-repo) y al comando `gh secret set` de [El Deploy Hook](#3-el-deploy-hook-y-el-secreto-de-la-organización), que fija la lista entera de repos con acceso.

#### Lo que conviene saber

- Si llega un aviso mientras el armado anterior está en cola o arrancando, Cloudflare no arma dos veces: responde con el mismo (`already_exists: true`). Tope: 10 builds por minuto por Worker.
- Si el armado falla (un JSON roto que el repo de contenido no detectó, un tramo que no pasa el validador de la app), el build queda en rojo en **Workers & Pages** → `pathsto` → **Deployments** → **View build history**, y el sitio sigue con lo desplegado antes.
- La dirección del hook alcanza para disparar un build, sin más credenciales: por eso va como secreto y nunca en un archivo. Lo peor que puede hacer quien la tenga es gastar minutos de build. Para cambiarla, se borra el hook, se crea otro y se actualiza el secreto.
- En ningún repo un pull request recibe el secreto. Con el aviso único y en `capsulas-pensamiento`, porque el aviso solo sale de un push a `main` o del botón; en los otros cuatro, porque «Avisar al sitio» corre con `workflow_run`, con el código de `main`, y solo sigue si la validación vino de un push.

### La sesión en pathsto.org (hasta el corte)

Esto vale solo para la API vieja de momo, que sigue detrás de `/api/*` hasta el corte para que quien tenía cuenta pueda bajar lo suyo con `/api/exportar`. La API nueva no usa cookies.


El navegador habla solo con `pathsto.org`; el Worker le pasa el pedido a momo y le devuelve la respuesta. La cookie `gufa_sesion` queda así:

- **De pathsto.org**, sin `Domain`: el Worker le saca el `Domain` si la API lo pusiera, así queda del host del sitio (y no vale para `www` ni para otros subdominios).
- **`Secure`**: el Worker lo agrega si falta (el sitio es solo https), aunque la API de momo tenga `COOKIE_SECURE=false`.
- **`HttpOnly` y `SameSite=Lax`**, como la pone la API: el sitio y la API son el mismo origen, así que la cookie viaja en todos los pedidos del sitio y no en los de otros sitios.

Para que entrar ande, en el `.env` de momo hacen falta dos cosas (paso 4, abajo): `SITE_URL=https://pathsto.org`, porque de ahí sale el link del mail de entrada y porque la API rechaza los pedidos que cambian algo si su `Origin` no es el de `SITE_URL`; y `COOKIE_SECURE=true`.

### gufa.msenatori.com: qué tiene adelante (hasta el corte)

Revisado el 16 de diciembre de 2026: responde a cualquiera, por Cloudflare (el túnel de momo), **sin Cloudflare Access ni ningún otro control de acceso**. `GET /` devuelve el sitio de momo y `GET /api/auth/formulario` devuelve el formulario firmado y la clave de Turnstile. Por eso el Worker la puede usar sin credenciales. Lo que eso implica:

- Cualquiera puede hablarle a la API de momo sin pasar por pathsto.org. No es peor que hoy: los pedidos que cambian algo piden JSON y un `Origin` igual al de `SITE_URL`, y el formulario de entrada tiene sus defensas (campo trampa, tiempo mínimo, límites por mail y por IP, Turnstile).
- Para cerrarla, si se quiere: una aplicación de Cloudflare Access sobre `gufa.msenatori.com` con un token de servicio (Zero Trust → Access → Service credentials), y sus dos valores como secretos del Worker, `CF_ACCESS_CLIENT_ID` y `CF_ACCESS_CLIENT_SECRET` (`npx wrangler secret put …`). El Worker ya los manda si están (`deploy/sitio.mjs`). Ojo: con Access delante, el sitio de momo en esa dirección también queda cerrado.

### La IP de quien pide en la API vieja (hasta el corte)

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
- **Sin secretos en el build**: el armado solo clona repos públicos por HTTPS y lee Wikipedia. Los secretos del Worker (`API_PROXY_SECRET` hasta el corte, y `TURNSTILE_SECRET` si se usa Turnstile) son del Worker, no del build, y `wrangler deploy` no los toca: un secreto sigue entre despliegues salvo que `[vars]` traiga una variable con el mismo nombre, y `wrangler.toml` no tiene variables con esos nombres. Las variables de texto que se carguen a mano en el panel, en cambio, las pisa cada despliegue: todo lo que no es secreto va en `wrangler.toml`.
- **El commit de la app** en `version.json` sale de `WORKERS_CI_COMMIT_SHA`, la variable que pone Workers Builds. Si el build arranca por un Deploy Hook, esa variable trae la rama y no un commit: ahí se usa el `HEAD` del checkout.
- **Tiempos**: el plan gratis da 3.000 minutos de build por mes, uno a la vez y hasta 20 minutos cada uno; un armado tarda unos pocos minutos.

Para probarlo: **Deployments** → el último build, o un push a `main` de la app. El log tiene que mostrar el clon de cada repo de `caminos.json`, el resumen de `tools/peso.mjs`, `version.json: app …` y el `wrangler deploy`.

**`www`** (`pathsto-www`) casi nunca cambia: solo redirige y comparte `deploy/worker.mjs` y `deploy/sitio.mjs`. Se puede seguir desplegando a mano (`npx wrangler deploy -c deploy/www/wrangler.toml`) cuando cambie alguno de esos archivos, o conectarlo también: **Workers & Pages** → `pathsto-www` → **Settings** → **Build** → **Connect**, mismo repo y rama, **Root directory** `deploy/www`, **Build command** vacío, **Deploy command** `npx wrangler deploy`, **Build watch paths** Include `deploy/*`, y sin builds de otras ramas. No lleva Deploy Hook: el contenido no le cambia nada.

### 3. El Deploy Hook y el secreto de la organización

1. **Workers & Pages** → `pathsto` → **Settings** → **Builds** → **Deploy Hooks**: **Name** `Repos de contenido`, **Branch** `main` → **Create**. Copiá la dirección (`https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/<id>`).
2. Probalo una vez: `curl -fsS -X POST "<la dirección>"` responde con un `build_uuid` y en **Deployments** aparece un build.
3. Guardala como secreto de la organización en GitHub, solo para los repos de contenido. Con `gh` y permiso de administrador en la organización:

   ```sh
   gh secret set PATHSTO_DEPLOY_HOOK --org pathsto --repos ciberseguridad,base,capsulas-pensamiento,working-with-agents,atajos,shortcuts_agent_evals,shortcuts_langchain   # pide el valor: pegá la dirección y Enter
   ```

   Sin `gh`: GitHub → organización `pathsto` → **Settings** → **Secrets and variables** → **Actions** → **New organization secret**, **Name** `PATHSTO_DEPLOY_HOOK`, **Repository access** «Selected repositories» con los repos de contenido de `caminos.json`.
4. Cada repo de contenido necesita su workflow de aviso en `main`. Los siete de `caminos.json` ya lo tienen; para uno nuevo, [Dar de alta un repo nuevo](#dar-de-alta-un-repo-nuevo).

Después, si había un cron en alguna máquina corriendo `npm run desplegar -- --si-cambio`, sacarlo: ese modo ya no existe.

### 4. momo, para la API vieja detrás de pathsto.org (ya hecho; hasta el corte)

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

- `https://pathsto.org` abre la portada, y `https://pathsto.org/version.json` dice los commits desplegados. Después de un push a `main` de un repo de contenido, cuando pasan sus validaciones y termina el armado, dice el commit nuevo de ese repo ([cómo comprobarlo](#comprobar-el-sitio-antes-de-avisar-a-mano)).
- `curl -sI https://pathsto.org/materias/programacion` responde `301` con `location: /ciberseguridad/tramos/programacion/`.
- `curl -sI https://www.pathsto.org/acerca/` responde `301` con `location: https://pathsto.org/acerca/`.
- `curl -sI http://pathsto.org/acerca/` responde `301` con `location: https://pathsto.org/acerca/`.
- `curl -s https://pathsto.org/api/salud` responde `{"ok":true}` (la API del Worker, con la D1). Si responde 503, falta la base o sus migraciones (abajo, [La base D1](#la-base-d1)).
- En `https://pathsto.org/mi-avance/`, crear una llave, abrir su link en otro navegador y ver el mismo avance. Después, «Borrar del servidor».

## Probarlo sin cuenta

Lo que se puede sin tocar Cloudflare (así se probó esta rama):

```sh
npm test                                          # incluye la API contra una D1 local de wrangler (api/test/base.ts)
npm run armar:cloudflare                          # lo que corre Workers Builds antes de npx wrangler deploy
npx wrangler deploy --dry-run                     # lo que subiría el deploy command, con los bindings
npm run desplegar -- --dry-run                    # el despliegue a mano entero, con wrangler deploy --dry-run de los dos
npm run local                                     # el Worker en http://localhost:8787, con una D1 local y sin la API vieja
node tools/probar-local.mjs                       # lo que corre el job «Docker Compose» de CI: wrangler dev de punta a punta
```

`wrangler dev` corre el mismo motor que Cloudflare, con `_redirects`, `_headers`, D1 y el Rate Limiting simulados en la máquina. Va con `--local-upstream`, porque si no le pasa al Worker los pedidos con el host de la ruta (`pathsto.org`) y les cambia el `Origin`, y la API rechaza lo que cambia algo desde otro origen.

## Límites del plan gratis frente a lo que Paths To usa

| Límite (plan gratis) | Valor | Lo que usa Paths To | ¿Alcanza? |
|---|---|---|---|
| Pedidos al Worker | 100.000 por día | Las páginas (uno por página abierta), los de `/api/avance` (con llave: uno al abrir una página si cambió algo, y como mucho uno cada dos minutos mientras se estudia) y los de `www`. Los de `/_astro`, `/medios` y las ilustraciones no cuentan | Sí, para miles de personas por día. Si un día no alcanza, sacar del Worker más rutas en `run_worker_first` y dejar el http → https a «Always Use HTTPS» |
| CPU por pedido | 10 ms | Un SHA-256 del token y una consulta a D1; el cifrado lo hace el navegador | Sí |
| Subpedidos por invocación | 50 | Ninguno (D1 va por binding); uno al crear si hay Turnstile | Sí |
| Archivos estáticos | 20.000 por versión, 25 MiB cada uno | 5.113 archivos, 153 MB, con todo el contenido | Sí |
| `_redirects` | 2.000 fijas y 100 con comodines | 770 fijas. Crecen dos por cada página de tramo nueva | Sí |
| Workers Builds | 3.000 minutos de build por mes, uno a la vez, 20 minutos cada uno | Un armado de unos minutos por push a `main` de la app o de un repo de contenido | Sí, para cientos de pushes por mes |
| GitHub Actions (avisos) | Gratis en repos públicos | Unos segundos por push a `main` de un repo de contenido | Sí |
| D1 | 500 MB por base, 5 millones de filas leídas y 100.000 escritas por día; una fila hasta 2 MB | Un blob por llave, de pocos KB (tope 1 MiB); cada sincronización lee la copia y renueva su fecha, y si hay algo nuevo la reemplaza: con el índice de la fecha, 2 filas escritas, o 4 si sube algo | Sí para miles de llaves. Es el primer límite a mirar: si alguien llenara la base de blobs, el límite por IP, el tope y Turnstile lo frenan |

Si un límite se queda corto, el paso natural es Workers Paid (5 USD por mes): más pedidos, CPU y D1 (10 GB por base).

## La base D1

`wrangler.toml` declara la base sin `database_id`: `binding = "DB"`, `database_name = "pathsto"`, `migrations_dir = "api/migrations"`. Así wrangler la busca por nombre en la cuenta, y si no existe, el primer `wrangler deploy` la crea vacía (sin las tablas). Las tablas las pone `wrangler d1 migrations apply`, que anota lo aplicado en la tabla `d1_migrations` de la misma base y no repite nada.

Una vez, antes o después del merge (lo hace GUFA):

```sh
npx wrangler d1 create pathsto                       # opcional: si no, la crea el primer deploy
npx wrangler d1 migrations apply DB --remote         # crea las tablas: bultos y las del foro
```

Para que cada migración nueva se aplique sola, el **Deploy command** de Workers Builds puede pasar a `npx wrangler d1 migrations apply DB --remote && npx wrangler deploy`. Hace falta que el token de Workers Builds tenga permiso de D1 (el que crea Cloudflare suele tenerlo; si falla con un error de permisos, editarlo en **My Profile → API Tokens** y sumar **D1: Edit**).

El foro ([foro.md](foro.md)): sus tablas vienen en `api/migrations/0002_foro.sql`, así que antes de desplegarlo hay que aplicar las migraciones como arriba. Para que el dueño pueda borrar y volver a abrir mensajes plegados, el secreto `FORO_ADMIN_TOKEN` (`npx wrangler secret put FORO_ADMIN_TOKEN`, 32 caracteres o más); sin él, el foro anda igual, con los reportes que pliegan solos. Los límites por IP del foro (`LIMITE_FORO_IP`) y por autor (`LIMITE_FORO`) están en `wrangler.toml`.

Turnstile, opcional: si se cargan `TURNSTILE_SITE_KEY` (en `[vars]`) y el secreto `TURNSTILE_SECRET` (`npx wrangler secret put TURNSTILE_SECRET`), la API pide la comprobación al crear una llave y la página la muestra. Sin las dos, se crea sin comprobar, con el límite por IP.

## El corte: apagar la API de momo

La única cuenta que había es la de Marcos. Los pasos, en orden:

1. **Antes de mergear**, Marcos baja su avance de la cuenta: con la sesión abierta en pathsto.org, `https://pathsto.org/api/exportar` (baja un JSON). Conviene hacerlo antes, porque después del merge ya no está la página para entrar con el link del mail; `/api/exportar` sigue andando mientras haya `API_ORIGIN`.
2. Crear la base y aplicar las migraciones (arriba). Mergear: Workers Builds despliega el Worker con la API de avances.
3. Marcos abre `https://pathsto.org/mi-avance/`, sube el archivo de `/api/exportar` en «Recuperar tu avance» (se suma a lo del navegador) y, si quiere, crea su llave.
4. Borrar la línea `API_ORIGIN` de `wrangler.toml` (un PR chico) y el secreto: `npx wrangler secret delete API_PROXY_SECRET`. Desde ahí, `/api/*` que no sea de avances responde 404.
5. Apagar la API de momo. **No** actualizar momo con el `main` nuevo: ya no tiene Dockerfile ni docker-compose.yml, y momo deja de servir el sitio.

Si algo falla antes del paso 4, se revierte el merge y todo queda como antes: el proxy a momo sigue ahí.

## Fuentes

Consultadas el 16 de diciembre de 2026 (la de dominios propios y las de Workers Builds, el 17; las de D1 y Rate Limiting, el 18; la de Turnstile, el 15), solo páginas oficiales:

- Archivos estáticos de Workers, `run_worker_first` y el binding `ASSETS`: <https://developers.cloudflare.com/workers/static-assets/binding/>
- `_redirects` en archivos estáticos (2.000 fijas y 100 dinámicas; «Redirects are always followed, regardless of whether or not an asset matches»; no se aplican a lo que responde el Worker): <https://developers.cloudflare.com/workers/static-assets/redirects/>
- `_headers` en archivos estáticos: <https://developers.cloudflare.com/workers/static-assets/headers/>
- Dominios propios de Workers (Cloudflare crea el registro DNS y el certificado; no se puede sobre un CNAME existente): <https://developers.cloudflare.com/workers/configuration/routing/custom-domains/>
- Workers Builds, ajustes (build command, deploy command, root directory, variables, `WORKERS_CI_COMMIT_SHA`): <https://developers.cloudflare.com/workers/ci-cd/builds/configuration/>
- Workers Builds, imagen de build (Node de `.node-version` o `.nvmrc`, 22.23.4 preinstalado, `SKIP_DEPENDENCY_INSTALL`, git): <https://developers.cloudflare.com/workers/ci-cd/builds/build-image/>
- Deploy Hooks (POST sin autenticación, un build por rama, sin duplicados mientras hay uno en cola, 10 por minuto por Worker): <https://developers.cloudflare.com/workers/ci-cd/builds/deploy-hooks/>
- Volver a correr un workflow o sus trabajos en GitHub Actions (consultada el 26 de diciembre): <https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs>
- Controles obligatorios y trabajos salteados en GitHub (consultada el 26 de diciembre): <https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/collaborating-on-repositories-with-code-quality-features/troubleshooting-required-status-checks>
- Build watch paths: <https://developers.cloudflare.com/workers/ci-cd/builds/build-watch-paths/>
- Workers Builds, límites (3.000 minutos por mes, 1 build a la vez, 20 minutos): <https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/>
- Secretos de Workers (una variable con el mismo nombre reemplaza al secreto): <https://developers.cloudflare.com/workers/configuration/secrets/>
- Configuración de wrangler (`workers_dev`, `preview_urls`, `routes`, `assets`): <https://developers.cloudflare.com/workers/wrangler/configuration/>
- Workers, límites (100.000 pedidos por día, 10 ms de CPU, 50 subpedidos, 20.000 archivos estáticos): <https://developers.cloudflare.com/workers/platform/limits/>
- Workers, precios (archivos estáticos gratis y sin límite, Paid desde 5 USD por mes): <https://developers.cloudflare.com/workers/platform/pricing/>
- Hyperdrive: <https://developers.cloudflare.com/hyperdrive/platform/pricing/>
- D1, límites (500 MB por base y 5 GB por cuenta en Free, 10 bases, filas de hasta 2 MB) y precios (5 millones de filas leídas y 100.000 escritas por día en Free): <https://developers.cloudflare.com/d1/platform/limits/> y <https://developers.cloudflare.com/d1/platform/pricing/>
- Rate Limiting de Workers (`[[ratelimits]]`, `namespace_id`, `simple` con `period` de 10 o 60 segundos, contadores por ubicación): <https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/>
- Turnstile: <https://developers.cloudflare.com/turnstile/plans/>
- `workflow_run` de GitHub Actions (solo con el workflow de la rama por defecto): <https://docs.github.com/en/actions/writing-workflows/choosing-when-your-workflow-runs/events-that-trigger-workflows#workflow_run>
- Secretos de organización: <https://docs.github.com/en/actions/security-for-github-actions/security-guides/using-secrets-in-github-actions#creating-secrets-for-an-organization>
