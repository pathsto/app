# Levantar GUFA en momo

Todo corre en momo con Docker Compose: el sitio, la API, Postgres y Mailpit, que atrapa los mails de entrada. No necesita cuentas ni llaves de nadie.

## La primera vez

Las carreras y las bases de materias comunes están en `carreras.json`. Si una carrera está clonada al lado de la app y `.env` la indica en `CARRERA_LOCAL` (o en `CONTENT_DIR`, como antes), el build usa esa copia y no clona nada; lo mismo con la base de materias comunes en `BASE_LOCAL`. Las que no estén las clona de GitHub.

```sh
git clone https://github.com/msenatori/gufa_ciberseguridad   # opcional: sin esto, el build la clona
git clone https://github.com/msenatori/gufa_base              # opcional: las materias comunes; sin esto, el build la clona
git clone https://github.com/msenatori/gufa && cd gufa
cp .env.example .env
```

Quedan los tres repos uno al lado del otro: `gufa/`, `gufa_ciberseguridad/` y `gufa_base/`.

En `.env`:

- `CARRERA_LOCAL`: `../gufa_ciberseguridad` si la clonaste al lado. Vacío, el build la clona de GitHub.
- `BASE_LOCAL`: `../gufa_base` si la clonaste al lado. Vacío, el build la clona de GitHub.
- `ALLOWED_EMAILS`: tu mail, para que entres solo vos. Vacío deja entrar a cualquiera.
- `POSTGRES_PASSWORD`: una larga, solo con letras y números (va dentro de una URL). Elegila antes de la primera vez: cambiarla acá después no cambia la de la base ya creada.
- Para entrar desde otra máquina de tu red: `BIND` con la IP de momo en la LAN y `SITE_URL` con la dirección que vas a abrir, por ejemplo `http://192.168.1.50:8080`.

```sh
docker compose up -d --build
```

- Sitio: `http://localhost:8080`, o lo que pusiste en `SITE_URL`.
- Mails: `http://localhost:8025`.

Para entrar, pedí el link en **Entrar**, abrilo desde Mailpit y tocá el botón **Entrar**. Ningún mail sale a internet.

> No lo expongas a internet. Por defecto todo escucha en `127.0.0.1`. Si ponés la IP de la LAN en `BIND`, cualquiera de tu red que abra Mailpit puede ver los links de entrada.

## Actualizar (código o clases nuevas)

```sh
git -C ../gufa_ciberseguridad pull   # si usás la copia local
git -C ../gufa_base pull             # ídem, las materias comunes
git pull
docker compose up -d --build
```

Con las copias locales, el build ve los cambios solo. Las carreras que se clonan de GitHub se traen de nuevo con `CARRERAS_VERSION=$(date +%s) docker compose up -d --build`; sin un valor nuevo, Docker puede reusar las que ya bajó.

`docker compose up -d --build` arma las imágenes antes de tocar los contenedores: si el build falla, sigue andando la versión anterior. Al arrancar, la API aplica las migraciones que falten dentro de una transacción; si una falla, no cambia nada en la base.

El build valida las clases antes de armar el sitio: si una está mal armada, falla, te dice por qué y la versión anterior sigue andando.

Si el build se queja de que no puede clonar una carrera o una base, revisá su línea en `carreras.json` (`repo` y `rama`), que momo llegue a GitHub, o indicá la copia local en `CARRERA_LOCAL` o `BASE_LOCAL`. El build dice de cada repo si usó la copia local o la clonó.

## Al pasar a las materias comunes

Cuando entraron las materias comunes (gufa_base), en momo cambió esto:

1. Clonar la base al lado de los otros dos repos, si se usan copias locales: `git clone https://github.com/msenatori/gufa_base ../gufa_base`, y en `.env` agregar `BASE_LOCAL=../gufa_base` (está en `.env.example`). Sin copia local no hace falta nada: el build la clona de GitHub.
2. Traer todo y rehacer: `git pull` en los tres repos y `docker compose up -d --build`. Si se clonan de GitHub, con `CARRERAS_VERSION=$(date +%s)` para que no reuse lo bajado antes.
3. Al arrancar, la API aplica `003_materias_comunes.sql`: el avance en pensamiento-critico, logica, escritura y programacion pasa de `ciberseguridad` a `base`, sin borrar filas. Conviene un respaldo antes (abajo).

Las direcciones de esas materias no cambian (`/ciberseguridad/materias/logica/`). El compose y el Dockerfile ya pasan la base como contexto (`base_local`); con `BASE_LOCAL` vacío usan `deploy/sin-carrera`, que está vacía, y clonan.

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
MAIL_FROM=GUFA <hola@tu-dominio>
```

y `docker compose up -d`.

## Abrirlo fuera de casa

Hace falta https adelante (tu túnel o un proxy), `SITE_URL` con esa dirección, `COOKIE_SECURE=true` y mails de verdad, para que nadie dependa de Mailpit. Después de cambiar `SITE_URL` hay que rehacer el sitio: `docker compose up -d --build`. Publicá solo el puerto del sitio, nunca el de Mailpit.
