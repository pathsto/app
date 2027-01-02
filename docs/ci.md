# El CI

`.github/workflows/ci.yml` corre en cada pull request y en `main`. Los checks requeridos son dos: «Tests y sitio» y «Docker Compose».

## «Tests y sitio»

Cada trabajo que arma sitios instala Go según `app/go.mod`, compila `cmd/pathsto` una vez y exporta `PATHSTO_BIN` para reutilizarlo en los ejemplos. El CI arma el sitio real una vez y valida todos sus HTML en paralelo con Go. Las pruebas de interacción en navegador quedan en los tres grupos del sitio de ejemplo, Niveles y Combinaciones de niveles.

| Trabajo | Qué hace |
|---|---|
| Sitio de ejemplo, por grupo | Arma el sitio de ejemplo y hace las pruebas de su grupo. Son 3, en paralelo: «páginas», «cursos prácticos y repaso» y «evaluaciones» |
| Niveles | Prueba las clases para profundizar y prender y apagar los niveles, con caminos ficticios que arma aparte |
| Tests y armado | Que no falte ni haya cambiado lo publicado en `clases-ampliadas.json` y `reversiones.json` (`docs/formato.md`), tipos, tests, paridad del catálogo y de las huellas, traducciones y el sitio con el contenido real, una sola vez. Falla si no entra en los límites de Workers, como el despliegue (`go run ./cmd/pathsto desplegar revisar`). Lo deja como artefacto `sitio` |
| Combinaciones de niveles | Las cuatro combinaciones de la base y el camino, de `main` o con las marcas de nivel (ver abajo) |
| Validar HTML (Go) | Baja `sitio`, corre los tests de `internal/validarhtml` y revisa `site/dist` sin levantar un servidor |
| Tests y sitio | Corre siempre y exige que los cinco trabajos anteriores hayan terminado bien |

**Qué se controla en el sitio real.** El validador lee HTML5 con el scripting desactivado para incluir los enlaces de `noscript`. Primero guarda los IDs de cada página, incluidos los SVG. Después resuelve enlaces, recursos y anclas contra el mismo armado. Comprueba las portadas, Mi avance, Explorar, Acerca y la presencia de clases en ambos idiomas.

Cada página necesita idioma, título, un único `h1` de página (los documentos Markdown incrustados tienen títulos propios), `main`, `footer` y texto alternativo en las imágenes. En las redirecciones mínimas se revisan el título y los destinos, no la estructura de una página de lectura. Los fragmentos inertes de `template` no forman parte del documento activo.

En las clases, la solución debe estar en su página y tener enlace sin JavaScript. Solo se admite el espacio oculto con los estados de carga y error. Los datos de autocorrección no son una opción marcada. La validación estática no prueba interacciones, diseño ni funcionamiento sin conexión: el recorrido completo de navegador sigue disponible para uso manual.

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
# Con el sitio armado y Go 1.25 o posterior:
go test -race ./... && go run ./cmd/pathsto validar-html site/dist

npm run probar:navegador                                                  # todo, en un solo proceso
node tools/probar-navegador.mjs --parte 2 --de 14 --registro parte-2.json # una parte
node tools/probar-combinaciones.mjs validar                               # los niveles, sin armar el sitio
node tools/probar-navegador.mjs --listar plan.json                        # qué se prueba, sin abrir el navegador
```

Durante el recorrido de navegador, un servidor local (`tools/servidor.mjs`) da los archivos de la carpeta del sitio y de ninguna otra: lo que queda afuera, también por un enlace simbólico, da 404.
