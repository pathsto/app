# El índice de cada repo de contenido

Cada carrera y cada base de materias comunes tiene un índice: un JSON con el árbol del repo (el plan, sus materias y las clases de cada una) y los títulos en cada idioma. Con él el sitio arma la barra lateral, los mapas, el inicio de cada carrera y la portada sin abrir el `materia.json` ni el `clase.json` de nadie. Las páginas de una materia, una clase o un desafío siguen leyendo sus propios archivos.

Lo genera `tools/indice.mjs` y lo valida [`schemas/indice.schema.json`](../schemas/indice.schema.json). No se escribe a mano.

## Cómo se genera hoy

Al armar el sitio. El validador (`npm run validar`, que corre antes de cada build) genera el índice de cada carrera y cada base y revisa que cumpla el esquema. El sitio (`site/src/lib/indice.ts`) lo vuelve a generar en memoria, una vez por repo: lee los JSON del plan, de las materias y de las clases, y los bytes de cada carpeta de clase para la huella. No convierte ningún Markdown, así que tarda poco aunque la carrera crezca.

Los repos de contenido todavía no lo commitean. Si uno lo trae (`indice.json` en su raíz), el validador revisa que cumpla el esquema y avisa, sin fallar, si quedó viejo: el sitio arma el suyo igual.

```sh
npm run indice -- ../gufa_ciberseguridad              # escribe ../gufa_ciberseguridad/indice.json
npm run indice -- --salida - ../gufa_base             # lo imprime
npm run indice -- --revisar ../gufa_ciberseguridad    # falla si el indice.json del repo no está al día
npm run indice                                         # cada base y cada carrera de carreras.json
```

## El formato

```json
{
  "formato": 1,
  "tipo": "carrera",
  "id": "ejemplo",
  "repo": "ejemplo/carrera-ficticia",
  "commit": "4808b8f…",
  "idiomas": ["es", "en"],
  "titulos": { "es": "Carrera de ejemplo (ficticia)", "en": "Example program (fictional)" },
  "descripciones": { "es": "…", "en": "…" },
  "vertical": { "id": "pruebas", "nombres": { "es": "Pruebas", "en": "Testing" } },
  "materias": [
    { "id": "leer", "paso": 1, "requiere": [], "titulos": { "es": "Leer con atención", "en": "…" }, "desde": "ejemplo/base-ficticia" },
    {
      "id": "contar", "numero": 2, "paso": 1, "requiere": [], "titulos": { "es": "Contar cosas", "en": "…" },
      "material": true, "version": "0.1.0", "evaluacion": true,
      "clases": [
        { "numero": 1, "carpeta": "01-contar-renglones", "titulos": { "es": "Contar renglones", "en": "…" }, "version": "0.1.0", "pasos": 7, "huella": "3f2a9c0d1e4b5a67" },
        { "numero": 2, "titulos": { "es": "Una clase planificada", "en": "…" } }
      ],
      "desafios": [{ "numero": 1, "carpeta": "01-contar-registros", "titulos": { "es": "…", "en": "…" } }]
    },
    { "id": "comparar", "paso": 3, "requiere": ["medir"], "titulos": { "es": "Comparar cosas", "en": "…" } }
  ]
}
```

| Campo | Qué es |
|---|---|
| `formato` | La versión del formato. Cambia solo si un cambio rompe a quien lo lee. Hoy, `1`. |
| `tipo` | `carrera` (el repo tiene `carrera.json`) o `base` (`base.json`, materias comunes). |
| `id`, `repo` | Los del archivo del plan. `repo` sale de `carreras.json` si el plan no lo dice, y es `null` si no se sabe. |
| `commit` | El último commit que tocó la carpeta del contenido (en un repo de contenido, su `HEAD`). `null` fuera de git. |
| `idiomas` | Los del repo; el primero es el del original. |
| `titulos`, `descripciones`, `vertical.nombres` | Un texto por idioma. Si falta la traducción, va el original. |
| `materias` | Las del plan, en el orden del archivo del plan. |

Cada materia trae `id`, `requiere`, `titulos` y, en una carrera, `paso`; también `numero`, `junto_con` y `bloques` si el plan los dice. Después, una de tres formas:

- **Común** (`desde`): el repo de la base de donde sale. Sus clases no se repiten: están en el índice de esa base. El sitio junta los dos.
- **Con material** (`material: true`): tiene carpeta con su `materia.json`. Trae su `version`, `evaluacion: true` si declara una, sus `clases` y sus `desafios`.
- **Planificada**: solo lo del plan.

Cada clase trae `numero` y `titulos`. Si está escrita, también su `carpeta`, la `version` de su `clase.json`, cuántos `pasos` tiene (para calcular el avance sin abrirla) y una `huella`: 16 caracteres del SHA-256 de todos los archivos de su carpeta (ruta y bytes, en orden). Cambia si cambia cualquier archivo de la clase, la traducción incluida; sirve para saber qué clase volver a armar o a revisar sin mirar su contenido.

## Cómo lo usa el sitio

- **Barra lateral** (`site/src/lib/barra.ts`, puesta en cada página por `site/src/barra-ruta.ts`): en una materia, una clase, un desafío o la evaluación, la carrera (su presentación y el mapa) y la materia actual con sus páginas. En la presentación y el mapa de una carrera, sus materias con material por paso. En una clase o un desafío, la lista plegada de la materia la reemplaza la barra de contenidos (`contenidosDePagina`), con las clases de la materia y los pasos de la actual. En Entrar, Mi avance, Mi cuenta y Cómo funciona no hay barra. Los enlaces de página anterior y siguiente siguen el recorrido completo de la carrera, como antes.
- **Página de la carrera**: el plan con cada materia y, debajo, sus clases, sus desafíos y su evaluación. Es el árbol completo que antes estaba en la barra de cada página.
- **Portada, mapas** (el de la portada, el de correlatividades y el de Mi avance) **e inicio de cada carrera**: qué materias tienen material y qué clases están publicadas.

Antes la barra lateral de cada página traía todas las carreras con todas sus materias y clases: crecía con cada clase nueva y se repetía en cada página. Con una carrera de 30 materias y 10 clases cada una, la barra pesaba 85 KB en cada clase; ahora, unos 6 KB. Lo que pesa cada página y el tope que controla el CI: [peso.md](peso.md).

## Cómo lo generaría el CI de cada repo

Cuando los repos de contenido publiquen su índice, el sitio podrá leerlo en vez de generarlo, y más adelante armar los menús y la portada bajando solo los índices. La propuesta, para el repo de cada carrera y de la base: un workflow que, en cada push a `main`, valida el contenido con el validador de la app, genera `indice.json` y lo commitea si cambió.

```yaml
# .github/workflows/indice.yml en el repo de la carrera (o de la base)
name: Índice
on:
  push:
    branches: [main]
permissions:
  contents: write
jobs:
  indice:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v7.0.1
        with: { path: contenido }
      - uses: actions/checkout@v7.0.1
        with: { repository: msenatori/gufa, path: gufa, persist-credentials: false }
      # Una carrera que usa materias comunes necesita su base al lado para validarse.
      - uses: actions/checkout@v7.0.1
        with: { repository: msenatori/gufa_base, path: gufa_base, persist-credentials: false }
      - uses: actions/setup-node@v7.2.0
        with: { node-version: 22.23.4 }
      - run: npm ci --no-audit --no-fund
        working-directory: gufa
      - run: node gufa/tools/validar.mjs contenido
        env: { BASES: ../gufa_base, WIKIPEDIA: "no" }
      - run: node gufa/tools/indice.mjs contenido
      - name: Commitear el índice si cambió
        working-directory: contenido
        run: |
          git diff --quiet -- indice.json && exit 0
          git config user.name "gufa-indice"
          git config user.email "gufa-indice@users.noreply.github.com"
          git add indice.json
          git commit -m "Índice al día [skip ci]"
          git push
```

Detalles:

- El `commit` del índice commiteado es el del commit anterior (el que describe); por eso, al revisar si un `indice.json` está al día, el validador no lo compara.
- `[skip ci]` evita que el commit del índice vuelva a disparar el workflow.
- Mientras un repo no tenga su índice, nada cambia: el sitio lo genera al armarse. Entre un push y el commit del índice, el `indice.json` queda viejo un rato: el validador de la app lo avisa con el comando para generarlo, sin fallar. Cuando el sitio pase a leer el índice del repo en vez de generarlo, ese aviso tendrá que volverse error, o el sitio tendrá que generarlo cuando el del repo no coincida.
