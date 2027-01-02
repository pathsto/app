# Curso en cápsulas de ejemplo (ficticio)

Contenido mínimo e inventado para probar el validador y el sitio con un curso en cápsulas (docs/capsulas.md). No es material de estudio.

Tiene la forma de un repo de cápsulas: `capsulas.json` con dos unidades, `INICIO.md`, `recursos.json` y dos cápsulas escritas en la primera unidad, una con una pregunta de opción y otra con una abierta. La segunda unidad solo está en el plan. Está traducido al inglés salvo el texto de la segunda cápsula, que se ve en castellano con un aviso.

```sh
npm run validar -- tools/ejemplo-capsulas
CONTENT_DIR=tools/ejemplo BASES=tools/ejemplo-base CAPSULAS=tools/ejemplo-capsulas npm run build && npm run local
```
