# El CI

`.github/workflows/ci.yml` corre en cada pull request y en `main`. Los checks requeridos son dos: «Tests y sitio» y «Docker Compose».

## «Tests y sitio», en partes

El recorrido de navegador del sitio con el contenido real crece con cada clase: entero, en un solo trabajo, llegó a 25 minutos con 212 clases. Por eso se reparte:

| Trabajo | Qué hace |
|---|---|
| Sitio de ejemplo, por grupo | Arma el sitio de ejemplo y hace las pruebas de su grupo. Son 3, en paralelo: «páginas», «cursos prácticos y repaso» y «evaluaciones» |
| Niveles | Prueba las clases para profundizar y prender y apagar los niveles, con caminos ficticios que arma aparte |
| Tests y armado | Que no falte ni haya cambiado lo publicado en `clases-ampliadas.json` y `reversiones.json` (`docs/formato.md`), tipos, tests, traducciones y el sitio con el contenido real, una sola vez. Falla si no entra en los límites de Workers, como el despliegue (`tools/desplegar.mjs revisar`). Lo deja como artefacto, con la lista de pruebas (`plan.json`) |
| Combinaciones de niveles | Las cuatro combinaciones de la base y el camino, de `main` o con las marcas de nivel (ver abajo) |
| Recorrido, parte N | Baja ese sitio y hace sus pruebas. Son 14, en paralelo |
| Tests y sitio | Falla si un trabajo de los anteriores falló, se canceló, se salteó o falta, o si la cobertura no es completa |

**El reparto** no depende del azar ni de los tiempos. `tools/probar-navegador.mjs` arma la lista de todas las pruebas en un orden fijo, cada una con su nombre (`decisión /ciberseguridad/tramos/logica/01/`), y la parte N hace una de cada catorce (`repartir`, en `tools/partes.mjs`). Así cada tipo de prueba queda parejo entre las partes.

**El control de que no falte nada.** Cada parte comprueba que su lista sea la del plan y anota las pruebas que hizo. Al final, `tools/partes.mjs` compara lo anotado con el plan: cada prueba tiene que estar justo una vez.

**Para sumar una prueba del recorrido**, agregala a la lista de `tools/probar-navegador.mjs`: es lo único que se recorre. **Para sumar partes**, seguí la lista `matrix.parte` de `ci.yml`; el total sale de ahí. Conviene cuando una pase de 10 minutos: el límite de cada una es 15 e instalar el navegador puede llevar casi 5 (abajo).

**Para sumar un `probar-*.mjs`**, ponelo en un grupo de `ejemplo`, en `ci.yml`: mejor en el que menos tarde. Si un grupo pasa de 10 minutos, partilo en dos. `tools/partes.test.mjs` falla si una prueba no está en ningún trabajo o si está en dos.

**Para mirar a mano el caso en cuatro pasos** ([capsulas.md](capsulas.md#un-caso-en-cuatro-pasos)), el grupo «cursos prácticos y repaso» deja el artefacto `comparador`, por 3 días: un sitio chico ya armado, con un curso ficticio. Se baja y se abre sin armar nada:

```sh
gh run download <corrida> --repo pathsto/app --name comparador --dir comparador
python3 -m http.server 4321 --bind 127.0.0.1 --directory comparador
# http://127.0.0.1:4321/atajos/capsulas-ficticias/mirar/ y http://127.0.0.1:4321/en/atajos/capsulas-ficticias/mirar/
```

**Los navegadores** los instala `tools/instalar-navegadores.sh`, con los paquetes del sistema que pide la versión de Playwright del proyecto. A veces el espejo de Ubuntu del runner anda muy lento sin cortarse, y apt no lo cambia solo. Por eso bajar los paquetes tiene un tope: 90 segundos con los espejos del runner y, si no alcanza, 150 con `archive.ubuntu.com`. Si tampoco, el trabajo falla y dice por qué. El registro anota de dónde bajó y cuánto tardó; si hubo que cambiar, queda una advertencia en la corrida.

**Para esperar un desplazamiento** en una prueba, usá `desplazar` u `observar`, de `tools/desplazamiento.mjs`, y no un tiempo fijo. Miran desde antes del gesto y terminan con `scrollend` y varios cuadros seguidos sin cambios; también si `scrollend` no llega o si la página no se mueve. Con la máquina cargada, el navegador puede dejar de dibujar a mitad de camino: si no vuelve antes del tope, en el gesto, la espera o la medición, la prueba falla con «el navegador dejó de dibujar», que no es lo mismo que «no encajó». Los gestos sueltos van en `mirada.hacer(…)` y lo que se mide después, en `medir`: un `page.evaluate` directo no tiene tope. `tools/probar-desplazamiento.mjs` lo prueba en WebKit y Chromium; si falla con «no se pudo medir», el que se paró fue Node y no dice nada del navegador.

## Las combinaciones de niveles

Prueba el interruptor de los niveles ([formato.md](formato.md#prender-los-niveles-de-un-camino)) con los contenidos reales, antes de que las marcas lleguen a `main`. Los commits de `pathsto/base` y `pathsto/ciberseguridad`, el de `main` y el de las marcas, están en `tools/fixtures/combinaciones-niveles.json`. `tools/probar-combinaciones.mjs` baja esos commits y no guarda copias:

- **Apagados**, arma las cuatro combinaciones y compara todos los archivos del sitio con los de `main`: tienen que ser iguales.
- **Prendidos**, a la que tiene las marcas en los dos repos le falta solo lo de [la prueba](formato.md#la-prueba-de-un-tramo-con-los-niveles-prendidos), porque esas marcas son de antes de que cada pregunta dijera su clase: se comprueba que por eso se corta y se arma sin las evaluaciones, para mirar el filtro. Las otras tres se cortan, cada una por su motivo.

Cuando las marcas estén en el `main` de los dos repos, este trabajo y su archivo se sacan. Si cambian los commits de las marcas, se actualiza el archivo.

## En tu computadora

```sh
npm run probar:navegador                                                  # todo, en un solo proceso
node tools/probar-navegador.mjs --parte 2 --de 14 --registro parte-2.json # una parte
node tools/probar-combinaciones.mjs validar                               # los niveles, sin armar el sitio
node tools/probar-navegador.mjs --listar plan.json                        # qué se prueba, sin abrir el navegador
```

Mientras corre, un servidor local (`tools/servidor.mjs`) da los archivos de la carpeta del sitio y de ninguna otra: lo que queda afuera, también por un enlace simbólico, da 404.
