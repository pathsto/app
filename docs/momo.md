# Levantar Paths To en momo

Todo corre en momo con Docker Compose: el sitio, la API, Postgres y Mailpit, que atrapa los mails de entrada. No necesita cuentas ni llaves de nadie.

## La primera vez

Los caminos y las bases de tramos comunes están en `caminos.json`. Si un camino está clonada al lado de la app y `.env` la indica en `CARRERA_LOCAL` (o en `CONTENT_DIR`, como antes), el build usa esa copia y no clona nada; lo mismo con la base de tramos comunes en `BASE_LOCAL`. Cada una puede ser también una carpeta con varios repos adentro, uno por subcarpeta: se reconocen por el `repo` de su `camino.json` o `base.json`. Las que no estén las clona de GitHub.

```sh
git clone https://github.com/pathsto/ciberseguridad   # opcional: sin esto, el build la clona
git clone https://github.com/pathsto/base              # opcional: las materias comunes; sin esto, el build la clona
git clone https://github.com/pathsto/app && cd app
cp .env.example .env
```

Quedan los tres repos uno al lado del otro: `app/`, `ciberseguridad/` y `base/`. Si ya los tenías clonados con los nombres de antes (`gufa/`, `gufa_ciberseguridad/`, `gufa_base/`), no hace falta renombrar las carpetas: alcanza con apuntar cada copia al repo nuevo (`git remote set-url origin https://github.com/pathsto/<repo>`) y poner sus carpetas en `CARRERA_LOCAL` y `BASE_LOCAL`.

En `.env`:

- `CARRERA_LOCAL`: `../ciberseguridad` si la clonaste al lado. Vacío, el build la clona de GitHub.
- `BASE_LOCAL`: `../base` si la clonaste al lado. Vacío, el build la clona de GitHub.
- `ALLOWED_EMAILS`: tu mail, para que entres solo vos. Vacío deja entrar a cualquiera.
- `EMAIL_HASH_SECRET`: la clave de las huellas de mail. Generala con `openssl rand -hex 32`. La base no guarda mails, guarda HMAC(clave, mail): con otra clave nadie encuentra su cuenta, así que se elige una vez y no se cambia. Guardala aparte de los respaldos de la base. Sin ella la API no arranca.
- `POSTGRES_PASSWORD`: una larga, solo con letras y números (va dentro de una URL). Elegila antes de la primera vez: cambiarla acá después no cambia la de la base ya creada.
- Para entrar desde otra máquina de tu red: `BIND` con la IP de momo en la LAN y `SITE_URL` con la dirección que vas a abrir, por ejemplo `http://192.168.1.50:8080`.

```sh
docker compose up -d --build
```

- Sitio: `http://localhost:8080`, o lo que pusiste en `SITE_URL`.
- Mails: `http://localhost:8025`.

Para entrar, pedí el link en **Entrar**, abrilo desde Mailpit y tocá el botón **Entrar**. Ningún mail sale a internet. Mailpit guarda los últimos 200 mails que atrapó, con su dirección: la base del sitio no tiene mails, pero Mailpit sí, hasta que los borres desde su página.

> No lo expongas a internet. Por defecto todo escucha en `127.0.0.1`. Si ponés la IP de la LAN en `BIND`, cualquiera de tu red que abra Mailpit puede ver los links de entrada.

## Actualizar (código o clases nuevas)

```sh
git -C ../ciberseguridad pull   # si usás la copia local
git -C ../base pull             # ídem, las materias comunes
git pull
docker compose up -d --build
```

Con las copias locales, el build ve los cambios solo. Los caminos que se clonan de GitHub se traen de nuevo con `CARRERAS_VERSION=$(date +%s) docker compose up -d --build`; sin un valor nuevo, Docker puede reusar las que ya bajó.

`docker compose up -d --build` arma las imágenes antes de tocar los contenedores: si el build falla, sigue andando la versión anterior. Al arrancar, la API aplica las migraciones que falten dentro de una transacción; si una falla, no cambia nada en la base.

El build valida las clases antes de armar el sitio: si una está mal armada, falla, te dice por qué y la versión anterior sigue andando.

Si el build se queja de que no puede clonar un camino o una base, revisá su línea en `caminos.json` (`repo` y `rama`), que momo llegue a GitHub, o indicá la copia local en `CARRERA_LOCAL` o `BASE_LOCAL`. El build dice de cada repo si usó la copia local o la clonó.

## Al pasar a Paths To

Cuando GUFA pasó a llamarse Paths To y los repos se mudaron a `pathsto/`, en momo no hace falta tocar la base, y del `.env` cambia solo el nombre del remitente:

1. Apuntar cada copia al repo nuevo (GitHub redirige las viejas, pero mejor no depender de eso): `git remote set-url origin https://github.com/pathsto/app` en la app, y `pathsto/ciberseguridad`, `pathsto/base` y `pathsto/capsulas-pensamiento` en las copias locales que haya (sin copia local, el build clona cada uno de GitHub con su nombre nuevo). Las carpetas pueden seguir con su nombre de antes: `CARRERA_LOCAL` y `BASE_LOCAL` dicen dónde están.
2. En el `.env` de momo, `MAIL_FROM` pasa a nombrar Paths To (por ejemplo `MAIL_FROM=Paths To <entrar@…>`, con la misma dirección de antes): es el nombre con que llega el mail de entrada. `SITE_URL` queda como está (la dirección con la que se abre el sitio en momo). El proyecto de Compose, la base y su usuario se siguen llamando `gufa`, así los datos quedan en el mismo volumen.
3. `git pull` y `docker compose up -d --build`, con `CARRERAS_VERSION=$(date +%s)` si los caminos se clonan de GitHub.

El avance guardado en los navegadores sigue ahí: las claves (`gufa:…`) y la cookie de sesión no cambiaron.

## Al pasar a los tramos comunes

Cuando entraron los tramos comunes (pathsto/base, antes msenatori/gufa_base), en momo cambió esto:

1. Clonar la base al lado de los otros dos repos, si se usan copias locales: `git clone https://github.com/pathsto/base ../base`, y en `.env` agregar `BASE_LOCAL=../base` (está en `.env.example`). Sin copia local no hace falta nada: el build la clona de GitHub.
2. Traer todo y rehacer: `git pull` en los tres repos y `docker compose up -d --build`. Si se clonan de GitHub, con `CARRERAS_VERSION=$(date +%s)` para que no reuse lo bajado antes.
3. Al arrancar, la API aplica `003_materias_comunes.sql`: el avance en pensamiento-critico, logica, escritura y programacion pasa de `ciberseguridad` a `base`, sin borrar filas. Conviene un respaldo antes (abajo).

Las direcciones de esos tramos no cambian (`/ciberseguridad/tramos/logica/`). El compose y el Dockerfile ya pasan la base como contexto (`base_local`); con `BASE_LOCAL` vacío usan `deploy/sin-carrera`, que está vacía, y clonan.

## Al pasar a cuentas sin mail

Desde las migraciones `009_cuentas_anonimas.sql` y `010_sin_mail.sql` la base no guarda mails: cada cuenta tiene la huella de su mail (HMAC-SHA256 con `EMAIL_HASH_SECRET`) y un nombre que pone el sistema. Para actualizar momo:

1. Respaldo de la base (abajo).
2. En `.env`, `EMAIL_HASH_SECRET=` con una clave nueva: `openssl rand -hex 32`. Anotala en un lugar seguro y aparte.
3. `git pull` y `docker compose up -d --build`.

Al arrancar, la API aplica las dos migraciones en una transacción: calcula la huella de cada mail guardado, le da a cada cuenta un nombre al azar y borra la columna del mail. El progreso no se toca: cada cuenta conserva su id. También borra los links de entrada pendientes (quien estaba por entrar pide otro) y reinicia los contadores del formulario. Si falta la clave, la API no arranca y la base queda como estaba. Después, cada persona entra con su mail como siempre y ve su nombre nuevo en Mi cuenta y en Mi avance. El respaldo de antes de migrar todavía tiene los mails en claro: borralo cuando veas que todo anda.

## El formulario de entrada y los bots

Para entrar alcanza con escribir un mail: la API manda un link. Para que nadie use ese formulario para mandarle mails a cualquiera, llenar la base o averiguar qué mails están habilitados, la API hace esto antes de mandar nada:

1. **Campo trampa.** El formulario tiene un campo que una persona no ve. Si viene lleno, la API responde como si nada y no manda ni guarda nada.
2. **Tiempo mínimo.** Al cargar, la página le pide a la API un formulario (`GET /api/auth/formulario`): la hora, firmada. Si se manda antes de `LOGIN_FORM_MIN_SECONDS` (3 por defecto), la API no lo acepta; si el navegador completó el mail solo, la página espera lo que falta. Un formulario vale 12 horas.
3. **Límite de pedidos.** Por ventana de `LOGIN_WINDOW_MINUTES` (60): hasta `LOGIN_MAX_PER_IP` pedidos por IP (20) y `LOGIN_MAX_PER_EMAIL` por mail (5). Pasado eso, «probá más tarde». El de mail vale igual para un mail habilitado que para uno que no.
4. **Turnstile**, si está configurado (abajo).
5. **Siempre la misma respuesta.** Haya o no cuenta y esté o no habilitado el mail, la respuesta es la misma, y el mail se manda después de responder: ni el texto ni la demora dicen nada. Los links sirven una vez, vencen a los 15 minutos (`LINK_MINUTES`) y se guardan como hash; al entrar, los demás links pendientes de ese mail dejan de servir.

Los contadores van en Postgres (tabla `limites_login`, migración `004_limites_login.sql`, que la API aplica sola al arrancar) y no en memoria: en producción la API corre en Cloudflare Workers, donde cada pedido puede caer en una instancia distinta, y en momo así no se reinician con la API. Se guarda un HMAC de la IP y la huella del mail (con `EMAIL_HASH_SECRET`), nunca el valor, y las ventanas viejas se borran solas.

La IP sale del encabezado `CF-Connecting-IP`. En momo lo pone Caddy con la IP de quien se conecta (pisa el que mande el cliente); en producción lo pone Cloudflare. Por eso el puerto de la API no se publica: si alguien le habla directo, puede inventarse la IP. Con Docker Desktop (Mac, Windows) Caddy ve a todos con la misma IP y el límite por IP es uno solo para toda la casa; en Linux ve la real.

### Turnstile

[Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/) es una comprobación de «no soy un robot» gratis y casi siempre invisible. Es opcional: sin las claves, todo funciona con lo de arriba. Con las dos claves en `.env`, el formulario muestra el widget y la API verifica el token con Cloudflare (siteverify) antes de mandar el mail; si Cloudflare no responde, no manda.

Para crear el widget (alcanza con una cuenta gratis de Cloudflare; el dominio no tiene que estar en Cloudflare):

1. Entrá a [dash.cloudflare.com](https://dash.cloudflare.com) y abrí **Turnstile** en el menú (o buscalo arriba).
2. **Add widget**. Nombre: `Paths To`. En **Hostnames**, el dominio con el que se abre el sitio, sin `https://` ni puerto (por ejemplo `pathsto.org`).
3. **Widget mode**: *Managed*. *Pre-clearance*: *No*. **Create**.
4. Copiá la **Site Key** y la **Secret Key** a `.env`:

   ```
   TURNSTILE_SITE_KEY=0x4AAAA...
   TURNSTILE_SECRET=0x4AAAA...
   ```

5. `docker compose up -d`. No hace falta rehacer el sitio: el formulario pide la clave a la API.

Para probarlo en casa sin dominio, Cloudflare tiene claves de prueba: `TURNSTILE_SITE_KEY=1x00000000000000000000AA` con `TURNSTILE_SECRET=1x0000000000000000000000000000000AA` pasa siempre, y con `TURNSTILE_SECRET=2x0000000000000000000000000000000AA` falla siempre. Para apagarlo, dejá las dos vacías.

En el Worker de producción, la clave del sitio va en `[vars]` de `api/wrangler.toml` y la secreta con `npx wrangler secret put TURNSTILE_SECRET`.

## Ver qué pasa

```sh
docker compose ps
docker compose logs -f api
```

## Respaldo de la base

La base vive en el volumen `pgdata` y no se pierde al actualizar ni con `docker compose down`. Sí se borra con `docker compose down -v`.

```sh
docker compose exec -T db pg_dump -U gufa gufa > respaldo-$(date +%F).sql
```

Para restaurarlo en una base vacía (recién creada, antes de levantar la API):

```sh
docker compose up -d db
docker compose exec -T db psql -U gufa gufa < respaldo-AAAA-MM-DD.sql
docker compose up -d
```

## Mandar los mails de verdad

Con una cuenta de Resend y un dominio verificado, en `.env`:

```
MAILER=resend
RESEND_API_KEY=...
MAIL_FROM=Paths To <hola@tu-dominio>
```

y `docker compose up -d`.

## Abrirlo fuera de casa

Hace falta https adelante (tu túnel o un proxy), `SITE_URL` con esa dirección, `COOKIE_SECURE=true` y mails de verdad, para que nadie dependa de Mailpit. Después de cambiar `SITE_URL` hay que rehacer el sitio: `docker compose up -d --build`. Publicá solo el puerto del sitio, nunca el de Mailpit. Conviene sumar Turnstile (arriba).

Con un túnel o un proxy adelante, Caddy ve a todos con la IP del túnel y el límite por IP les toca a todos juntos. Para que use la IP del visitante, decile a Caddy que confíe en ese túnel y lea su encabezado, al principio de `deploy/Caddyfile` (con la IP o la red del túnel, nunca una que use cualquiera de tu red):

```
{
	servers {
		trusted_proxies static 172.18.0.0/16
		client_ip_headers CF-Connecting-IP X-Forwarded-For
	}
}
```

## Detrás de pathsto.org

Con el sitio en Cloudflare, el Worker de `pathsto.org` le pasa `/api/*` a la API de momo por su dirección pública del túnel (`API_ORIGIN` en `wrangler.toml`). Para eso el `.env` de momo lleva `SITE_URL=https://pathsto.org`, `COOKIE_SECURE=true` y `API_PROXY_SECRET`, el mismo secreto que el Worker, para que el límite por IP vea la IP de cada persona. Los pasos y el porqué están en [cloudflare.md](cloudflare.md#5-momo-para-la-api-detrás-de-pathstoorg).
