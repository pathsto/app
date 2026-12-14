# GUFA

Global university for all: una universidad abierta, gratuita y hecha de repos. Este repo es la app; las carreras viven en sus propios repos, por ejemplo [gufa_ciberseguridad](https://github.com/msenatori/gufa_ciberseguridad).

## Qué tiene

- `site/`: sitio estático (Astro) que arma las clases a partir del repo de la carrera. Muestra los pasos de a uno, guarda el avance en el navegador y, si entraste, también en la base.
- `api/`: API chica (Hono) con entrada por link al mail, progreso, entregas, autoevaluaciones, exportar tus datos y borrar tu cuenta. Corre en Node (momo) y está preparada para un Worker de Cloudflare con Neon.
- `schemas/` y `tools/`: los esquemas de carrera, materia, clase y recursos, y el validador. Las reglas para escribir una clase están en el repo de cada carrera (`COMO-ARMAR-UNA-CLASE.md`).

## Probar en tu máquina

Necesitás Node 22, Postgres y el repo de la carrera clonado al lado.

```sh
npm install
npm run validar -- ../gufa_ciberseguridad
CONTENT_DIR=../gufa_ciberseguridad npm run build
cd api && DATABASE_URL=postgres://... APP_URL=http://localhost:8080 MAIL_MODE=console npm start
```

Con Docker es más corto: ver [docs/momo.md](docs/momo.md).

## Datos

Solo se guarda tu mail, tu avance y lo que escribís en las clases. Podés bajarlo todo en un JSON o borrar la cuenta desde "Mi cuenta". El link de entrada sirve una vez y por 15 minutos; la base guarda solo su huella.

## Licencia

Código MIT. El contenido de cada carrera tiene la suya (CC BY-SA 4.0 en ciberseguridad).
