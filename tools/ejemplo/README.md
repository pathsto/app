# Camino de ejemplo (ficticia)

Contenido mínimo e inventado para probar el validador y el sitio. No es material de estudio: los temas, los recursos y los datos no existen.

Tiene la misma forma que el repo de un camino: un tramo con una clase completa, su laboratorio y un desafío, más una clase de prueba (`contar/03`) con imágenes, fórmulas y un diagrama (docs/medios.md), un tramo que todavía no tiene clases y una que solo está en el plan. Usa además dos tramos comunes de la base de ejemplo, `tools/ejemplo-base` (`"desde": "ejemplo/base-ficticia"`): `leer`, con una clase, y `resumir`, que solo está en el plan. Por eso las dos carpetas van juntas, con `BASES`.

Tiene también una traducción parcial al inglés, para probar el sitio en `/en/`: el camino, el tramo `contar`, sus recursos, la lectura, la práctica, los textos y la autoevaluación de la clase 3, y la clase 1 salvo la solución de la práctica, el error plantado y la entrega, que se ven en castellano con un aviso. El desafío y el tramo `medir` no están traducidos. `npm run traducir -- tools/ejemplo` lo lista.

```sh
BASES=tools/ejemplo-base npm run validar -- tools/ejemplo
CONTENT_DIR=tools/ejemplo BASES=tools/ejemplo-base npm run build && npm run local
```
