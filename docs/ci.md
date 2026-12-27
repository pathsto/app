# El CI

`.github/workflows/ci.yml` corre en cada pull request y en `main`. Los checks requeridos son dos: «Tests y sitio» y «Docker Compose».

## «Tests y sitio», en partes

El recorrido de navegador del sitio con el contenido real crece con cada clase: entero, en un solo trabajo, llegó a 25 minutos con 212 clases. Por eso se reparte:

| Trabajo | Qué hace |
|---|---|
| Sitio de ejemplo | Arma el sitio de ejemplo y lo recorre entero |
| Tests y armado | Tipos, tests, traducciones y el sitio con el contenido real, una sola vez. Falla si no entra en los límites de Workers, como el despliegue (`tools/desplegar.mjs revisar`). Lo deja como artefacto, con la lista de pruebas (`plan.json`) |
| Recorrido, parte N | Baja ese sitio y hace sus pruebas. Son 10, en paralelo |
| Tests y sitio | Falla si un trabajo de los anteriores falló, se canceló, se salteó o falta, o si la cobertura no es completa |

**El reparto** no depende del azar ni de los tiempos. `tools/probar-navegador.mjs` arma la lista de todas las pruebas en un orden fijo, cada una con su nombre (`decisión /ciberseguridad/tramos/logica/01/`), y la parte N hace una de cada diez (`repartir`, en `tools/partes.mjs`). Así cada tipo de prueba queda parejo entre las partes.

**El control de que no falte nada.** Cada parte comprueba que su lista sea la del plan y anota las pruebas que hizo. Al final, `tools/partes.mjs` compara lo anotado con el plan: cada prueba tiene que estar justo una vez.

**Para sumar una prueba**, agregala a la lista de `tools/probar-navegador.mjs`: es lo único que se recorre. **Para sumar partes**, seguí la lista `matrix.parte` de `ci.yml`; el total sale de ahí. Conviene cuando una pase de 10 minutos: el límite de cada una es 15.

## En tu computadora

```sh
npm run probar:navegador                                                  # todo, en un solo proceso
node tools/probar-navegador.mjs --parte 2 --de 10 --registro parte-2.json # una parte
node tools/probar-navegador.mjs --listar plan.json                        # qué se prueba, sin abrir el navegador
```

Mientras corre, un servidor local (`tools/servidor.mjs`) da los archivos de la carpeta del sitio y de ninguna otra: lo que queda afuera, también por un enlace simbólico, da 404.
