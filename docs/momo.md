# momo: la API vieja, hasta el corte

Paths To ya no corre en momo. El sitio y la API de avances están en el Worker de Cloudflare de pathsto.org ([cloudflare.md](cloudflare.md)), sin cuentas: el avance queda en el navegador y viaja cifrado con una llave ([llevar-avance.md](llevar-avance.md)). Este repo ya no tiene `Dockerfile`, `docker-compose.yml`, `.env.example` ni `deploy/Caddyfile`.

Hecho el corte (2026-12-18): `API_ORIGIN` salió de `wrangler.toml`, el resto de `/api/*` da 404 y la API vieja de momo, con su Postgres, está apagada. Su último respaldo queda en momo.

## Hasta el corte

- **No actualizar momo con el `main` de ahora.** El checkout de momo tiene que quedarse en el commit con el que está corriendo: el `main` nuevo no trae con qué levantar la API vieja. Si hiciera falta volver a levantarla, `git checkout 8625bc7` (el último `main` con Docker) en esa carpeta y `docker compose up -d`.
- No tocar el `.env` de momo.
- Respaldo de la base, por las dudas, antes de apagar: en la carpeta del checkout de momo, `docker compose exec -T db pg_dump -U gufa gufa > respaldo-corte.sql`.

## El corte

Los pasos están en [cloudflare.md](cloudflare.md#el-corte-apagar-la-api-de-momo). Al final, en momo: `docker compose down` (sin `-v`, así el volumen con la base queda una temporada por si acaso) y apagar el túnel de `gufa.msenatori.com` si no sirve para otra cosa.
