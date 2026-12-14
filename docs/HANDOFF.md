# Handoff para orca (momo)

Estado al 14/12/2026. Hay dos PoC de GUFA hechas por separado; la idea es dejar una sola.

## Ramas

| Rama | Qué tiene |
|---|---|
| `main` (= base de esta rama) | PoC 1: Hono (Node + Worker/Neon), Astro sin Starlight, validador `tools/contenido.mjs` + 6 tests, un solo contenedor (sitio + API) con Postgres, `docs/momo.md`. Probada: API de punta a punta contra Postgres 16 y `docker compose` arriba con login. Lee el contenido de `CONTENT_DIR` (repo de carrera aparte). |
| `claude/charming-meitner-ppmddb` | PoC 2: esquemas casi iguales pero con `id` estable por paso, `estado` y `requiere`; validador con correlativas/ciclos + tests; Astro Starlight; API con 11 tests; Caddy + Mailpit; 23 chequeos en navegador. Trae su contenido en `contenido/`. |
| `handoff-momo` (esta) | `main` + este archivo + `content/` (copia del contenido de la carrera). |

## Cómo unificar (lo que se decidió)

1. Base: `claude/charming-meitner-ppmddb` (más tests y chequeos de navegador).
2. Traer de esta rama:
   - `content/gufa_ciberseguridad/COMO-ARMAR-UNA-CLASE.md` y su `README.md`: reglas para que cualquiera sume clases por PR. Ajustar a los campos de la base (`id` por paso, `estado`, `practica.entrega`).
   - Las reglas de orden que la guía promete y el validador de la base no chequea: `pregunta_previa` primero, `entrega` última, `lectura` antes de `practica`, tipos obligatorios (pregunta_previa, lectura, practica, error_plantado, autoevaluacion, entrega) y `sin_ia: true`. Están en `tools/contenido.mjs` de `main`, con sus tests en `tools/test/`.
   - De la clase 1: el laboratorio local (`labs/01-que-se-protege/`: Dockerfile, preparar/check/probar.sh, probar.sh pasa) y `solucion-practica.md` (sumar `solucion` opcional a `practica` en el esquema y mostrarla después de escribir). El resto de la clase 1, elegir entre las dos versiones; la de la base tiene la lectura más larga.
3. Mover el contenido fuera de gufa al repo `msenatori/gufa_ciberseguridad` con el layout de la base (carpetas `carrera-ciberseguridad/` y `materia-intro-seguridad/` en la raíz) y que el sitio lo lea con `CONTENT_DIR=../gufa_ciberseguridad`. Licencia CC BY-SA 4.0 (ya está en `content/gufa_ciberseguridad/LICENSE`).
4. Una sola versión del esquema y un solo validador. Borrar la otra rama recién cuando Marcos lo diga; nada a `main` sin su ok.

## El contenido de la carrera

`content/gufa_ciberseguridad/` tiene el repo de la carrera (plan de 28 materias, intro-seguridad con la clase 1 completa y su lab, guía para armar clases, LICENSE). `content/gufa_ciberseguridad.bundle` es el mismo repo con su historia (commit 3ede1af). No se pudo subir a `msenatori/gufa_ciberseguridad` porque la app de Claude no tenía permiso de escritura. Desde momo:

```sh
git clone content/gufa_ciberseguridad.bundle ../gufa_ciberseguridad
cd ../gufa_ciberseguridad && git remote set-url origin git@github.com:msenatori/gufa_ciberseguridad.git && git push -u origin main
```

## Correrlo (PoC 1, tal como está en main)

```sh
git clone <gufa> && git clone <gufa_ciberseguridad>   # uno al lado del otro
cd gufa && cp .env.example .env                        # DB_PASSWORD y APP_URL
docker compose up -d --build
docker compose logs app | grep "link de entrada"       # link para entrar
```

Detalle en `docs/momo.md`. La PoC 2 se corre con su propio `docker-compose.yml` (sitio en :8080, Mailpit en :8025), ver su README.

## Sin probar

Clicks en navegador de la PoC 1, la imagen del lab (acá no bajaba paquetes de Alpine), Worker + Neon, Resend.
