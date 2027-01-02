# Materias comunes de ejemplo (ficticias)

Contenido mínimo e inventado para probar las materias comunes: tiene la forma de un repo de base (`base.json` y `materias/`), con una materia con una clase completa y otra que solo está en el plan. La carrera de ejemplo (`tools/ejemplo`) usa las dos con `"desde": "ejemplo/base-ficticia"`.

Las dos carpetas van juntas:

```sh
npm run validar -- tools/ejemplo-base
CONTENT_DIR=tools/ejemplo BASES=tools/ejemplo-base npm run validar
CONTENT_DIR=tools/ejemplo BASES=tools/ejemplo-base npm run build && npm run local
```
