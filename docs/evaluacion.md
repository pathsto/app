# Evaluarte: examinador, lista y verdadero o falso

Una materia puede traer piezas para que quien estudia compruebe lo que aprendió y se valide. Son para practicar: **no cuentan para aprobar la materia** (el oral sin IA lo siguen corrigiendo personas). El sitio no usa IA ni pide nada a servicios externos.

## Cómo la declara la materia

En `materia.json`, el campo opcional `evaluacion` dice en qué carpeta de la materia están las piezas. Tiene que haber al menos una:

```json
"evaluacion": {
  "carpeta": "evaluacion",
  "examinador": "examinador.md",
  "lista": "lista.md",
  "verdadero_falso": {
    "archivo": "verdadero-falso.json",
    "por_criterio": 4,
    "aprueba": 16,
    "criterios": [{ "prefijo": "vf-rec", "nombre": "Reconstruir un argumento" }]
  }
}
```

| Pieza | Qué es | Cómo la muestra el sitio |
|---|---|---|
| `examinador` | Un Markdown para pegar como primer mensaje en el chat del asistente propio (sirve cualquiera, también uno gratis). | En la página de la materia, sección «Evaluarte», en un cuadro de solo lectura con un botón Copiar. Se copia sin el frontmatter. |
| `lista` | La rúbrica como casillas (`- [ ] …`), para cotejar sin IA. | Checkboxes guardados solo en el navegador (`gufa:<ámbito>:<materia>/evaluacion:lista`), con un botón para vaciarlos. Un link al examinador lleva a su cuadro; otro link relativo, al archivo en el repo. |
| `verdadero_falso` | Un banco de afirmaciones con el formato de autoevaluación (`autoevaluacion.schema.json`). | Un link a su página, `/<carrera>/materias/<materia>/evaluacion/`. |

## El verdadero o falso

- Cada afirmación es una pregunta de opción con tres opciones en este orden: verdadero, falso y no sé. La correcta es verdadero (0) o falso (1).
- El **criterio** de una afirmación es su id sin el número final: `vf-rec-01` es del criterio `vf-rec`. Con `criterios`, cada criterio tiene un nombre (que se traduce en `materia.en.json`, por prefijo) y un orden.
- Cada intento sortea `por_criterio` afirmaciones de cada criterio (4 si no dice), en orden mezclado. Suma +1 por acierto, −1 por error y 0 por «No sé», y aprueba con `aprueba` (si no dice, el 80 % del intento). Con cinco criterios: 20 afirmaciones y aprueba con 16.
- Se corrige en el navegador, que muestra el puntaje, el puntaje por criterio (marca para repasar los que suman menos de 2) y la respuesta y la explicación de cada afirmación. «Otro intento» vuelve a sortear.
- El resultado se guarda en el navegador (`gufa:<ámbito>:<materia>/evaluacion`). Con sesión, también en la API, como una autoevaluación de la «clase» `<materia>/evaluacion`, pregunta `verdadero-falso`: `respuesta` es un JSON con fecha, puntaje, total, el puntaje por criterio y las respuestas, y `correcta` dice si aprobó. Queda el último intento. No tiene pasos, así que no suma al avance.
- Las respuestas viajan en la página. Alcanza para validarse uno mismo; si algún día cuenta para aprobar, la corrección tiene que ir al servidor.

## Qué controla el validador

- Que la carpeta y los archivos declarados existan, que el examinador no esté vacío y que la lista tenga casillas.
- Que el banco cumpla el esquema de autoevaluación, sin ids repetidos, con todas las afirmaciones de opción, tres opciones y la correcta en verdadero o falso.
- Que cada id diga su criterio, que cada criterio tenga al menos `por_criterio` afirmaciones, que `aprueba` no supere el intento y que `criterios`, si está, nombre exactamente los criterios del banco.

Las tres piezas se traducen como las de una clase (`examinador.en.md`, `lista.en.md`, `verdadero-falso.en.json`, ver [idiomas.md](idiomas.md)); `npm run traducir` las lista como la unidad `<materia>/evaluacion`. La materia de ejemplo `leer` (`tools/ejemplo-base`) trae una evaluación chica que usan los tests y la prueba de navegador.
