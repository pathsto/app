# Huerta en casa (carrera ficticia)

Contenido inventado para probar que sumar una carrera es nombrarla en `carreras.json` y nada más. La app no tiene escrito en ningún lado ni su id (`huerta`) ni sus materias: la prueba `tools/sumar-carrera.test.mjs` arma el sitio con `CARRERAS_JSON=tools/fixtures/sumar-carrera/carreras.json` y busca sus páginas.

Tiene una materia con una clase (`regar`), una que solo está en el plan (`cosechar`) y usa la materia común `leer` de la base de ejemplo. En castellano; en inglés tiene solo el título de `regar` (`carrera.en.json`), para probar cómo se nombra un tramo traducido y uno sin traducir.
