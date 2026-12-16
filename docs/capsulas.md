# Cursos en cápsulas

Un curso en cápsulas es otra forma de material, al lado de las carreras: una idea por día, que se lee en 2 o 3 minutos, con una o dos preguntas de memoria al final. En el sitio se lee como un mazo de tarjetas, de arriba abajo y de a una por pantalla, y las preguntas de cápsulas anteriores vuelven a los días que diga el curso, mezcladas con las nuevas.

Como una carrera, cada curso vive en su propio repo y se suma nombrándolo en `carreras.json`; la app no tiene nada de ningún curso escrito en el código. El primero es [gufa_capsula_pensamiento](https://github.com/msenatori/gufa_capsula_pensamiento).

## El repo de un curso

```
capsulas.json                                   el plan: unidades y cápsulas en orden
INICIO.md                                       la presentación, arriba del programa
recursos.json                                   la bibliografía, con la forma de siempre (schemas/recursos.schema.json)
unidades/<NN>-<unidad>/<NN>-<nombre>/capsula.json   título, versión, estado, minutos, fuentes y preguntas
unidades/<NN>-<unidad>/<NN>-<nombre>/texto.md       el texto
```

Cada archivo puede tener su traducción al lado (`capsulas.en.json`, `texto.en.md`), con la huella del original, como en las carreras ([idiomas.md](idiomas.md)).

### capsulas.json

```json
{
  "id": "pensamiento-critico",
  "titulo": "Pensamiento crítico en cápsulas",
  "version": "0.1.0",
  "repo": "msenatori/gufa_capsula_pensamiento",
  "idiomas": ["es", "en"],
  "licencia": "CC-BY-SA-4.0",
  "repaso": [1, 3, 7],
  "unidades": [
    {
      "id": "argumentos", "numero": 1, "titulo": "Argumentos",
      "capsulas": [
        { "numero": 1, "titulo": "Qué es un argumento", "carpeta": "01-que-es-un-argumento" },
        { "numero": 8, "tipo": "integracion", "titulo": "Integración: las cámaras del edificio" }
      ]
    }
  ]
}
```

- `id` va en las direcciones (`/capsulas/<id>/`) y en el avance: no se cambia.
- `repaso`: a cuántos días de leer una cápsula vuelve una de sus preguntas. Por defecto, 1, 3 y 7.
- Una cápsula con `carpeta` está escrita; sin `carpeta`, está planeada y el sitio la lista como «en preparación».
- `tipo: "integracion"` marca una pieza de integración: un caso que junta las ideas de la unidad, más larga y con hasta cuatro preguntas.

Esquemas: `schemas/capsulas.schema.json` y `schemas/capsula.schema.json`. Las preguntas tienen la misma forma que las de las autoevaluaciones de una clase (`opcion` con `opciones` y `correcta`, o `abierta` con `respuesta_modelo`, y las dos con `explicacion`).

## Qué controla el validador

`npm run validar -- <carpeta>` reconoce un curso por su `capsulas.json` (`validarCapsulas` en `tools/capsulas.mjs`). Son errores:

- que un JSON no cumpla su esquema, o que el `id` del curso esté reservado (`capsulas`, `en`, …);
- unidades con ids repetidos o números que no van en orden; cápsulas con números que no van en orden;
- una `carpeta` que no empieza con el número de la cápsula, o que no existe; una carpeta en `unidades/` que el plan no nombra;
- un `capsula.json` cuyo `id` no es `<unidad>/<NN>`;
- un `texto.md` de más de 450 palabras (900 en una integración);
- más de dos preguntas (cuatro en una integración), ids repetidos, una `correcta` fuera de las opciones o un id que empieza con `repaso-` (ese prefijo es del repaso);
- una fuente que nombra un recurso que no está en `recursos.json`, o el mismo recurso dos veces;
- imágenes, fórmulas o diagramas mal armados ([medios.md](medios.md)).

Y avisos: falta `INICIO.md`, el título de una cápsula no coincide con el del plan, una cápsula de más de 3 minutos, un texto sin secciones o con título propio, una cápsula que no está publicada, un recurso que nadie revisó, el ritmo (más de siete cápsulas, o menos de cinco, entre dos integraciones), los enlaces a Wikipedia que no llevan a un artículo en el idioma del archivo, y las traducciones que faltan o quedaron viejas. Una traducción que pasa el tope de palabras es un aviso, no un error: el inglés suele quedar algo más largo o más corto.

El build no se arma si un curso de `carreras.json` falta o no es válido.

## Las páginas

| Página | Dirección |
|---|---|
| Inicio del curso: presentación (`INICIO.md`), botón para empezar o seguir, y el programa por unidades | `/capsulas/<curso>/` |
| Una unidad: el mazo de tarjetas | `/capsulas/<curso>/<unidad>/` |
| Las preguntas de todo el curso, para el repaso | `/capsulas/<curso>/preguntas.json` |

En inglés, con `/en/` adelante. La portada de GUFA tiene una sección «Cursos en cápsulas» con una tarjeta por curso.

La página de una unidad es una lista ordenada (`ol.cap-mazo`): una tarjeta por cápsula escrita, de alto mínimo una pantalla, con `scroll-snap` para que cada deslizada deje una tarjeta entera. Arriba queda fija una línea con el curso, la unidad y el avance (`nav.cap-hilo`, con un `<progress>`). Cada tarjeta tiene el texto, las preguntas, las fuentes plegadas y un link a la siguiente; la última tarjeta lleva a la unidad que sigue o, si no está escrita, lista lo que viene.

- **Las preguntas** se contestan en la misma tarjeta. Una de opción se comprueba y dice enseguida si está bien, con la explicación; una abierta muestra la respuesta modelo y quien contesta se autoevalúa («La sabía» o «No del todo»).
- **Teclado y lector de pantalla:** las preguntas son formularios con `fieldset` y `legend`, la devolución está en una región `role="status"`, cada tarjeta es un `article` con su título, y Tab recorre todo en orden. El link «Siguiente» de cada tarjeta lleva el foco a la próxima.
- **Sin JavaScript** las cápsulas se leen igual, una debajo de otra, y cada respuesta está en un `<details>` que se abre a mano. El script solo agrega la corrección, el avance, el repaso y el retomar.
- **Celu primero:** en compu, la misma columna centrada, con cada tarjeta como un panel. Usa las fuentes y variables del estilo Taller ([diseno.md](diseno.md)); el CSS está en `site/src/styles/capsulas.css`.

El texto de cada cápsula se arma al construir el sitio; en el navegador solo corre `site/src/lib/capsulas-cliente.ts`, sin librerías.

## El avance

Cada cápsula guarda su avance como si fuera una clase de una carrera, con la misma API y la misma tabla, así que **no hace falta ninguna migración**:

| En la API | En un curso en cápsulas |
|---|---|
| `carrera` | el `id` del curso |
| `clase` | `<unidad>/<NN>`, por ejemplo `argumentos/03` |
| paso | uno solo, `leida`, que se completa al contestar todas las preguntas de la cápsula (`POST /api/pasos`) |
| autoevaluaciones | cada respuesta (`POST /api/autoevaluaciones`), con la `version` de la cápsula |
| respuestas de repaso | autoevaluaciones con pregunta `repaso-<días>-<id>`, por ejemplo `repaso-3-detectar` |

Sin entrar, todo queda en el navegador, en `gufa:<curso>:<unidad>/<NN>` de localStorage, con la forma de siempre (`completos`, `fechas`, `entregas`, `autoev`) más `repasos`: cuándo se contestó cada repaso. Con sesión, la página pide el resumen del curso (`GET /api/progreso?carrera=<curso>`, una sola consulta), sube lo que el navegador tiene y la cuenta no, y pide el detalle solo de las cápsulas que lo necesitan: las de la unidad con preguntas sin contestar en este navegador y las que tienen un repaso pendiente. Sin sesión, la página avisa que el avance queda en este navegador y ofrece entrar.

El login no sube el avance de los cursos (la fusión de `entrar` trabaja con el catálogo de las carreras): lo sube la página de cada unidad la primera vez que se abre con sesión. Mi avance todavía no muestra los cursos en cápsulas; el avance de un curso se ve en su inicio («n de m leídas» y las ✓).

Como los pasos y las autoevaluaciones ya se exportan y se borran con la cuenta, un curso en cápsulas entra en «Exportar» y «Borrar cuenta» sin cambios.

## El repaso

La lógica está en `site/src/lib/capsulas-repaso.ts`, sin DOM, y la prueba `tools/capsulas.test.mjs`.

- Una cápsula se da por leída el día en que se contestaron todas sus preguntas.
- A los días de `repaso` (por defecto 1, 3 y 7), vuelve una de sus preguntas. La pregunta va rotando: la primera en el primer repaso, la segunda en el segundo, y así.
- Si pasaron varios de esos días sin entrar, vuelve una sola vez, la del último día que pasó: no se acumulan.
- A lo sumo un repaso por cápsula por día, y ninguno si ese repaso ya se contestó.
- Los repasos se intercalan en el mazo de la unidad que se está leyendo, uno antes de cada cápsula nueva desde donde se retoma; los que sobran van antes de la tarjeta final. Así lo viejo vuelve mezclado con lo nuevo.
- El archivo de preguntas del curso (`preguntas.json`) se pide solo si hay algún repaso pendiente.

Los días se cuentan en la zona horaria de quien lee.

## Retomar

Al abrir una unidad sin `#c-NN` en la dirección, si ya leyó alguna cápsula de esa unidad, la página baja a la primera sin leer (o al repaso que va justo antes). El inicio del curso muestra «Seguir con…» y lleva a esa tarjeta, y marca con ✓ las cápsulas leídas.

## Sumar un curso

1. Su repo tiene `capsulas.json` (con un `id` propio), `INICIO.md`, `recursos.json` y `unidades/`, y pasa `npm run validar -- <carpeta>`.
2. Una línea en `capsulas` de `carreras.json` con su `repo` (y, si hace falta, `dir` y `rama`, como las carreras).

Para probar con otra carpeta sin tocar el archivo: `CAPSULAS=<carpeta>,<carpeta>` (vacía, ninguno). Con `CARRERAS` o `CONTENT_DIR` y sin `CAPSULAS`, no se lee ningún curso. `tools/ejemplo-capsulas/` es un curso ficticio mínimo para los tests y para probar el sitio: `CONTENT_DIR=tools/ejemplo BASES=tools/ejemplo-base CAPSULAS=tools/ejemplo-capsulas npm run dev -w site`. `tools/sumar-carrera.test.mjs` arma el sitio con uno sumado solo por config y revisa que el código no lo nombre.
