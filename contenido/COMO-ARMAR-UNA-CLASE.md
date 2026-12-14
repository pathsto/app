# Cómo armar una clase

Cualquiera puede sumar una clase a esta carrera, o mejorar una que ya existe, sin pedirle permiso a nadie: se arma siguiendo estas reglas y se propone por pull request. La clase 1 de Introducción a la seguridad (`materia-intro-seguridad/clases/01-que-se-protege`) sirve de ejemplo para copiar.

Las reglas existen por una razón: **una clase de GUFA tiene que formar pensamiento propio, no delegarlo en un modelo**. Por eso la forma está fija y el validador la controla; lo que un programa no puede juzgar lo mira una persona. En la sección 6 está qué controla cada uno.

## 1. Dónde va cada cosa

Por ahora todo vive en `contenido/`, dentro del repo de GUFA. Cada carpeta `carrera-*` y `materia-*` es la semilla de un repo propio:

```
contenido/
  carrera-<carrera>/
    carrera.json               # las materias, su orden y sus correlativas
  materia-<materia>/
    materia.json               # título, objetivo y lista de clases
    recursos.json              # videos y artículos externos, con su licencia
    clases/<NN-nombre-corto>/
      clase.json               # los pasos de la clase, en orden
      lectura.md
      practica.md
      solucion-practica.md     # opcional, se muestra recién después de escribir lo propio
      error.md
      error-solucion.md
      autoevaluacion.json
      entrega.md               # plantilla de lo que se entrega
    labs/<NN-nombre-corto>/    # opcional: laboratorio que corre en la máquina de quien estudia
      README.md
      check.sh
      probar.sh
      ...
```

- Una materia tiene que poder mudarse sola a su repo: sus labs, recursos y textos quedan adentro de su carpeta, y ninguna ruta sale de ella salvo la de `$schema`.
- `NN` es el número de la clase con dos dígitos (`01`, `02`...). El `id` de la clase es `<id de la materia>/<NN>`, por ejemplo `intro-seguridad/01`.
- Las carpetas de clases y laboratorios y los archivos de una clase van en minúsculas, sin acentos ni espacios.
- Todas las clases del plan figuran en `materia.json` con su `numero` y su `titulo`. La que todavía no está escrita no lleva `carpeta`. Cuando la armes, agregale `"carpeta": "NN-nombre-corto"`: sin eso no se publica.

## 2. Los pasos de una clase

`clase.json` es una lista ordenada de pasos. El sitio los muestra de a uno y no deja avanzar sin hacer lo propio. Los tipos son estos, y salen de las reglas contra la delegación del pensamiento:

| Paso | Obligatorio | Para qué | Campos |
|---|---|---|---|
| `pregunta_previa` | Sí, y **primero** | Pensar antes de leer. Lo que escribís queda guardado para compararlo al final | `texto`, `sin_ia: true` |
| `lectura` | Sí, antes de la práctica | El texto propio de la clase | `archivo` |
| `recurso` | No | Un video o artículo externo de `recursos.json`, con para qué verlo y, si es video, qué tramo | `ref`, `para_que`; opcionales: `desde`, `hasta` |
| `practica` | Sí | Hacer algo concreto, a mano | `archivo`; opcionales: `entrega`, `solucion`, `lab`, `verifica` |
| `error_plantado` | Sí | Un texto o código con fallas escondidas que hay que encontrar. Entrena a no creer algo solo porque suena bien | `archivo`, `solucion`; opcional: `pista` |
| `autoevaluacion` | Sí | Preguntas con explicación que se ve recién después de contestar | `archivo`, `sin_ia: true` |
| `entrega` | Sí, una sola y **última** | Lo que queda en el progreso, con el informe de verificación | `plantilla`; opcional: `va_a: "progreso"` |

Además, todos los pasos llevan:

- `id`: un nombre corto en minúsculas, único dentro de la clase (`previa`, `lectura`, `inventario`). **No lo cambies después de publicar**: el progreso de cada persona se guarda con ese `id`.
- `titulo`: opcional, lo que se lee en la cabecera del paso.

En la práctica:

- `entrega: true` agrega un campo para que la persona escriba su resultado. Sin eso, solo hay un botón para marcarla como hecha.
- `solucion` es una resolución de referencia. El sitio la muestra recién después de guardar el resultado, así que pide `entrega: true`.
- `lab` es la carpeta del laboratorio (`labs/01-que-se-protege`) y `verifica`, el script que dice si se resolvió (`labs/01-que-se-protege/check.sh`). Las dos rutas son relativas a la materia y van juntas.

La clase también tiene un `estado`: `borrador` mientras se escribe, `revisada` cuando otra persona la leyó completa y `publicada` cuando está lista. El sitio muestra las tres, con una etiqueta en las que no están publicadas.

El esquema completo está en `schemas/clase.schema.json`.

## 3. Reglas de contenido

**Objetivos.** De uno a cinco, con un verbo que se pueda observar: identificar, clasificar, comprobar, explicar, diseñar. Nada de "entender" o "conocer".

**Lectura.**
- Corta: que se lea en 15 a 25 minutos. Si no entra, son dos clases.
- En castellano claro, de vos a vos. Términos en inglés solo cuando son los que se usan en el oficio, y explicados la primera vez.
- Ejemplos cotidianos y cercanos: un comercio de barrio, un consultorio, tu celular.
- Cerrá con "Para llevarte" (tres o cuatro ideas) y con las fuentes.
- **Todo dato verificable lleva fuente.** Si no encontrás la fuente, no lo pongas.

**Práctica.**
- La primera vez que se hace algo, se hace **a mano y sin IA**. El agente aparece en clases posteriores, cuando la persona ya sabe hacerlo y puede detectar sus errores.
- Tiene que producir **evidencia**: un comando y su salida, un archivo, un diagrama. La práctica pide anotar cómo se comprobó cada resultado.
- Si tiene laboratorio, corre **en la computadora de quien estudia**, sin exponer nada a internet (`--network none` cuando se puede), con un `README.md` que explique cómo levantarlo, un verificador (`check.sh`) que diga si se resolvió y un `probar.sh` que lo resuelva de punta a punta para quien mantiene la clase.
- Si el laboratorio tiene respuestas, que no se puedan leer a simple vista (por ejemplo, guardadas como huellas) y que cambien en cada corrida.
- **Nunca** se practica contra sistemas de terceros sin autorización escrita. Las plataformas externas (picoCTF, PortSwigger, TryHackMe...) solo se enlazan; no se copian sus retos.

**Error plantado.**
- Al menos un error que no sea obvio, escrito con el mismo tono seguro que el resto. Un buen error plantado se parece a lo que escribiría un asistente de IA: ordenado, convincente y equivocado.
- El enunciado dice cuántos errores hay.
- La solución explica por qué está mal y qué hacía falta para darse cuenta.

**Autoevaluación.**
- Al menos tres preguntas. Mezclá opción múltiple con alguna abierta.
- Cada pregunta tiene su explicación, que se muestra después de contestar. La explicación enseña: no dice solo "es la B".
- Las opciones incorrectas son errores que alguien comete de verdad, no relleno.

**Entrega.**
- La plantilla siempre incluye la comparación con la pregunta previa y un **informe de verificación**: qué hizo la persona sola, qué consultó, si usó IA para qué y cómo comprobó cada resultado.

## 4. Recursos externos

Lo de otros se enlaza o se embebe; nunca se vuelve a subir salvo que su licencia lo permita. Cada recurso tiene su ficha en `recursos.json`:

| Licencia del original | Qué se puede hacer |
|---|---|
| Video de YouTube con licencia estándar | Se muestra con el reproductor oficial en modo privacidad mejorada, si la ficha dice `"embebible": true`. Marcá desde qué minuto en el paso |
| CC BY o CC BY-SA, o dominio público | Se puede copiar o adaptar dentro de la clase, citando autor y licencia |
| CC con ND (sin derivadas) | Se muestra entero o se enlaza, sin recortes ni traducciones |
| CC con NC, o sin licencia abierta | Solo link, con una línea propia que diga qué mirar y para qué |

Cada ficha dice quién lo hizo (`autor`), la `licencia`, el `idioma`, la fecha en que una persona abrió el link y confirmó que sirve (`revisado`, o `null` si falta) y **por qué vale la pena** (`por_que`). El link tiene que ser `https`.

## 5. IA para armar clases

Podés usar agentes para escribir borradores, generar variantes de errores plantados o probar laboratorios. Pero:

- Una persona lee y revisa **todo** antes de proponerlo, y verifica cada dato contra su fuente.
- Otro agente o persona tiene que poder resolver la práctica **sin ver la solución**. Si no puede, la clase vuelve a escribirse.
- En el pull request contá qué partes hizo un agente y cómo las verificaste.

## 6. Cómo proponer la clase

1. Hacé un fork del repo y una rama.
2. Armá la clase copiando la estructura de la clase 1 y ponele `carpeta` en `materia.json`.
3. Corré el validador desde la raíz del repo:
   ```sh
   npm install
   npm run validar
   ```
   Tiene que terminar en `Contenido válido`. Los avisos no lo frenan: marcan lo que falta revisar. Si tiene laboratorio, corré también su `probar.sh`.
4. Mirala en el sitio con `npm run dev -w site` (queda en `http://localhost:4321`). Sin la API el progreso se guarda solo en el navegador, y alcanza para recorrerla.
5. Abrí el pull request con:
   - qué clase es y de qué materia,
   - qué partes hizo un agente y cómo las verificaste,
   - la salida del validador.

### Qué controla el validador

Si algo de esto no se cumple, el validador falla y el sitio no se arma:

- Están todos los pasos obligatorios, la pregunta previa va primera, la lectura antes de la práctica y la entrega última y una sola.
- La pregunta previa y la autoevaluación tienen `sin_ia: true`.
- Cada paso tiene `id` y no se repite; cada tipo de paso tiene sus campos obligatorios y ninguno de más.
- El `id` de la clase es el de su materia y su número, la `carpeta` empieza con ese número y no hay carpetas en `clases/` sin nombrar en `materia.json`.
- Los nombres van en minúsculas, sin acentos ni espacios, y todos los archivos que nombra la clase existen.
- Hay de uno a cinco objetivos, la `version` es del tipo `1.0.0` y el `estado` es uno de los tres.
- Una práctica con `solucion` tiene `entrega: true`.
- Si hay `lab`, la carpeta existe, tiene `README.md` y `probar.sh`, y el script de `verifica` existe y está adentro.
- La autoevaluación tiene al menos tres preguntas, sin repetir `id`, todas con explicación. Las de opción marcan como correcta una que existe y las abiertas traen `respuesta_modelo`.
- Cada recurso citado tiene su ficha, con todos los datos de la sección 4, y solo se embeben videos de YouTube.

### Qué mira una persona

Quien mantiene la carrera revisa con esta lista:

- [ ] El validador pasa.
- [ ] La pregunta previa hace pensar y no se contesta con la lectura.
- [ ] Cada dato de la lectura tiene fuente.
- [ ] La práctica se puede hacer a mano y produce evidencia.
- [ ] El laboratorio, si hay, corre local y su `probar.sh` pasa.
- [ ] El error plantado no es obvio y su solución enseña.
- [ ] Las explicaciones de la autoevaluación enseñan algo.
- [ ] La plantilla de entrega trae la comparación con la pregunta previa y el informe de verificación.
- [ ] Los recursos tienen licencia y su uso coincide con ella.
- [ ] Nada pide atacar sistemas de terceros.

## 7. Versiones

Cada clase tiene su `version` (`1.0.0`). Si cambiás algo menor, como una errata o un link, subí el último número. Si cambia lo que se pide hacer, subí el del medio. Si la clase es otra, el primero. El progreso de cada persona guarda con qué versión hizo la clase.

## Licencia

Al proponer contenido aceptás publicarlo con la licencia del contenido, CC BY-SA 4.0 (el archivo `LICENSE` de cada materia). El código de los laboratorios va con MIT, como el resto del repo.
