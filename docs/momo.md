# Levantar GUFA en momo

Lo hace orca o vos, desde momo. Nada de esto necesita llaves fuera de tu casa.

## La primera vez

```sh
# Los dos repos, uno al lado del otro
git clone https://github.com/msenatori/gufa
git clone https://github.com/msenatori/gufa_ciberseguridad

cd gufa
cp .env.example .env
# En .env: poné una DB_PASSWORD larga y en APP_URL la dirección con la que vas a abrir la app
# (por ejemplo http://momo.local:8080). Si querés que entres solo vos, poné tu mail en ALLOWED_EMAILS.

docker compose up -d --build
```

Queda en el puerto 8080. Para entrar, pedí el link en la página "Entrar" y miralo en los logs:

```sh
docker compose logs app | grep "link de entrada"
```

## Actualizar (código o clases nuevas)

```sh
git -C ../gufa_ciberseguridad pull
git pull
docker compose up -d --build
```

El build valida las clases antes de armar el sitio: si una clase está mal armada, falla y te dice por qué, y la versión anterior sigue andando.

## Respaldo de la base

```sh
docker compose exec db pg_dump -U gufa gufa > respaldo-$(date +%F).sql
```

## Mandar el link por mail en vez de leerlo en los logs

Con una cuenta de Resend y un dominio verificado, en `.env`:

```
MAIL_MODE=resend
RESEND_API_KEY=...
MAIL_FROM=GUFA <hola@tu-dominio>
```

y `docker compose up -d`.

## Abrirlo fuera de casa

El compose solo publica el puerto en tu red. Para usarlo desde afuera hace falta https adelante (tu túnel o un proxy) y cambiar `APP_URL` a esa dirección; si no, la cookie de sesión y los links no van a coincidir.
