# Contribuir a la app · Contributing

[English below](#english)

Este repo sigue la [guía general de Paths To](https://github.com/pathsto/.github/blob/main/CONTRIBUTING.md#español): cómo elegir una tarea, abrir el pull request y qué reglas sigue el proyecto. Acá está lo propio de la app. El contenido de un camino, una base o un curso no está acá: se propone en su repo.

## Las guías

- [README](README.md): qué hay, de dónde sale el contenido, cómo se suma un camino, cómo correrla y cómo probarla.
- [docs/](docs/): el formato de los caminos y tramos ([formato.md](docs/formato.md)), los tramos comunes ([tramos-comunes.md](docs/tramos-comunes.md)), las cápsulas ([capsulas.md](docs/capsulas.md)), el buscador ([explorar.md](docs/explorar.md)), los idiomas ([idiomas.md](docs/idiomas.md)), la evaluación ([evaluacion.md](docs/evaluacion.md)), el diseño ([diseno.md](docs/diseno.md)), el peso de las páginas ([peso.md](docs/peso.md)) y lo demás.

## Correrla y probarla

Go 1.25 y Node 22.23.4 o más nuevo. Con los repos de contenido clonados al lado (ver [Desarrollo](README.md#desarrollo)), o con el camino de ejemplo, que no necesita ninguno:

```sh
npm ci
node --test tools/*.test.mjs                                   # validador, formato, idiomas, cápsulas y más; arma el sitio
CONTENT_DIR=tools/ejemplo BASES=tools/ejemplo-base CAPSULAS=tools/ejemplo-capsulas npm run build && npm run local
npm run typecheck -w api
```

Los tests de la API usan una D1 local de wrangler (sin Docker ni cuentas) y las pruebas de navegador, Chromium: el README explica cómo. GitHub Actions corre todo en cada pull request, con los caminos de ejemplo y con el `main` de cada repo de contenido.

## Reglas propias de la app

- **Sin IA dentro del sitio.** Ni el sitio ni la API usan modelos, agentes ni APIs pagas: nada genera, traduce, corrige ni responde con un modelo.
- **La app no nombra ningún camino.** Todo lo de un camino sale de su repo; `tools/sumar-carrera.test.mjs` lo controla.
- **No rompas el avance guardado.** Las claves del navegador (`gufa:…`, `gufa-llave`), el formato del avance cifrado ([docs/llevar-avance.md](docs/llevar-avance.md)), los ids y las direcciones de las páginas se mantienen; un cambio en la base va con su migración.
- **Liviana y accesible.** Cada página tiene un tope de peso ([docs/peso.md](docs/peso.md)), todo lo que se toca mide 44 px o más, el foco se ve y el sitio se lee sin JS ([docs/diseno.md](docs/diseno.md)).
- Si cambiás algo que describe el README o `docs/`, actualizalo en el mismo pull request.

---

## English

This repository follows the [Paths To contribution guide](https://github.com/pathsto/.github/blob/main/CONTRIBUTING.md#english). Content is not here: it is proposed in each path's repository. The README and `docs/` are in Spanish.

Run `npm ci` and `node --test tools/*.test.mjs` (no content repositories needed), and see the site with the example path: `CONTENT_DIR=tools/ejemplo BASES=tools/ejemplo-base CAPSULAS=tools/ejemplo-capsulas npm run build && npm run local`. API tests use a local wrangler D1 (no Docker); the README explains how.

The rules: no AI inside the site or the API; the app never names a specific path; do not break saved progress (browser keys, ids, page addresses); keep pages within their weight limit and accessible; update the README or `docs/` when you change what they describe.
