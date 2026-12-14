# Cómo armar una clase

Cualquiera puede sumar una clase a esta carrera, o mejorar una que ya existe, sin pedirle permiso a nadie: se arma siguiendo estas reglas y se propone por pull request. La clase 1 de Introducción a la seguridad (`materias/intro-seguridad/clases/01-que-se-protege`) está hecha con estas reglas y sirve de ejemplo para copiar.

Las reglas existen por una razón: **una clase de GUFA tiene que formar pensamiento propio, no delegarlo en un modelo**. Por eso la forma está fija y el validador la controla.

## 1. Dónde va cada cosa

```
materias/<materia>/
  materia.json                 # título, objetivo y orden de las clases
  recursos.json                # videos y artículos externos, con su licencia
  clases/<NN-nombre-corto>/
    clase.json                 # los pasos de la clase, en orden
    lectura.md
    practica.md
    solucion-practica.md       # opcional, se muestra recién después de escribir lo propio
    error.md
    solucion-error.md
    autoevaluacion.json
    entrega.md                 # plantilla de lo que se entrega
  labs/<NN-nombre-corto>/      # opcional: laboratorio que corre en la máquina de quien estudia
    README.md
    ...
```

- `NN` es el número de la clase con dos dígitos (`01`, `02`...). El `id` de la clase es `<materia>/<NN>`, por ejemplo `intro-seguridad/01`.
- Los nombres de carpetas y archivos van en minúsculas, sin acentos ni espacios.
- Si la clase todavía no existe pero ya está en el plan, figura en `materia.json` con `"pendiente": true`. Cuando la armes, sacá esa marca.

## 2. Los pasos de una clase

`clase.json` es una lista ordenada de pasos. El sitio los muestra de a uno y no deja avanzar sin hacer lo propio. Los tipos son estos, y salen de las reglas contra la delegación del pensamiento:

| Paso | Obligatorio | Para qué | Campos |
|---|---|---|---|
| `pregunta_previa` | Sí, y **primero** | Pensar antes de leer. Lo que escribís queda guardado para compararlo al final | `texto`, `sin_ia: true` |
| `lectura` | Sí, antes de la práctica | El texto propio de la clase | `archivo` |
| `recurso` | No | Un video o artículo externo de `recursos.json`, con para qué verlo y, si es video, desde qué minuto | `ref`, `para_que`, `desde`, `hasta` |
| `practica` | Sí | Hacer algo concreto, a mano. Puede tener laboratorio y verificador | `archivo`, `lab`, `verifica`, `solucion` |
| `error_plantado` | Sí | Un texto o código con fallas escondidas que hay que encontrar. Entrena a no creer algo solo porque suena bien | `archivo`, `solucion`, `pista` |
| `autoevaluacion` | Sí | Preguntas con explicación que se ve recién después de contestar | `archivo`, `sin_ia: true` |
| `entrega` | Sí, y **último** | Lo que queda en el progreso, con el informe de verificación | `plantilla`, `va_a: "progreso"` |

El esquema completo está en el repo de la app: `schemas/clase.schema.json`.

## 3. Reglas de contenido

**Objetivos.** Entre uno y cinco, con un verbo que se pueda observar: identificar, clasificar, comprobar, explicar, diseñar. Nada de "entender" o "conocer".

**Lectura.**
- Corta: que se lea en 15 a 25 minutos. Si no entra, son dos clases.
- En castellano claro, de vos a vos. Términos en inglés solo cuando son los que se usan en el oficio, y explicados la primera vez.
- Ejemplos cotidianos y cercanos: un comercio de barrio, un consultorio, tu celular.
- Cerrá con "Para llevarte" (tres o cuatro ideas) y con las fuentes.
- **Todo dato verificable lleva fuente.** Si no encontrás la fuente, no lo pongas.

**Práctica.**
- La primera vez que se hace algo, se hace **a mano y sin IA**. El agente aparece en clases posteriores, cuando la persona ya sabe hacerlo y puede detectar sus errores.
- Tiene que producir **evidencia**: un comando y su salida, un archivo, un diagrama. La práctica pide anotar cómo se comprobó cada resultado.
- Si tiene laboratorio, corre **en la computadora de quien estudia**, sin exponer nada a internet (`--network none` cuando se puede), con un `README.md` que explique cómo levantarlo, un `check.sh` que diga si se resolvió y un `probar.sh` que lo resuelva de punta a punta para quien mantiene la clase.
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

| Licencia del original | `uso` | Qué se puede hacer |
|---|---|---|
| Video de YouTube con licencia estándar | `embeber` | Se muestra con el reproductor oficial en modo privacidad mejorada, marcando desde qué minuto |
| CC BY o CC BY-SA, o dominio público | `adaptar` | Se puede copiar o adaptar dentro de la clase, citando autor y licencia |
| CC con ND (sin derivadas) | `link` | Se muestra entero o se enlaza, sin recortes ni traducciones |
| CC con NC, o sin licencia abierta | `link` | Solo link, con una línea propia que diga qué mirar y para qué |

Cada ficha dice quién lo hizo, la licencia, el idioma, la fecha en que lo revisaste y **por qué vale la pena**. Revisá que el link funcione antes de proponerlo.

## 5. IA para armar clases

Podés usar agentes para escribir borradores, generar variantes de errores plantados o probar laboratorios. Pero:

- Una persona lee y revisa **todo** antes de proponerlo, y verifica cada dato contra su fuente.
- Otro agente o persona tiene que poder resolver la práctica **sin ver la solución**. Si no puede, la clase vuelve a escribirse.
- En el pull request contá qué partes hizo un agente y cómo las verificaste.

## 6. Cómo proponer la clase

1. Hacé un fork de este repo y una rama.
2. Armá la clase copiando la estructura de la clase 1.
3. Validá con el validador del repo de la app:
   ```sh
   git clone https://github.com/msenatori/gufa
   cd gufa && npm install
   npm run validar -- ../gufa_ciberseguridad
   ```
   Tiene que decir `OK`. Si tiene laboratorio, corré también su `probar.sh`.
4. Abrí el pull request con:
   - qué clase es y de qué materia,
   - qué partes hizo un agente y cómo las verificaste,
   - la salida del validador.
5. Una persona que mantiene la carrera la revisa con esta lista:
   - [ ] El validador da OK.
   - [ ] La pregunta previa hace pensar y no se contesta con la lectura.
   - [ ] Cada dato de la lectura tiene fuente.
   - [ ] La práctica se puede hacer a mano y produce evidencia.
   - [ ] El laboratorio, si hay, corre local y su `probar.sh` pasa.
   - [ ] El error plantado no es obvio y su solución enseña.
   - [ ] Las explicaciones de la autoevaluación enseñan algo.
   - [ ] Los recursos tienen licencia y su uso coincide con ella.
   - [ ] Nada pide atacar sistemas de terceros.

## 7. Versiones

Cada clase tiene su `version` (`1.0.0`). Si cambiás algo menor, como una errata o un link, subí el último número. Si cambia lo que se pide hacer, subí el del medio. Si la clase es otra, el primero. El progreso de cada persona guarda con qué versión hizo la clase.

## Licencia

Al proponer contenido aceptás publicarlo con la licencia de este repo, [CC BY-SA 4.0](LICENSE).
