# El índice de cada repo de contenido

Cada camino y cada base de tramos comunes tiene un índice: un JSON con el árbol del repo (el plan, sus tramos y las clases de cada una) y los títulos en cada idioma. Con él el sitio arma la barra lateral, los mapas, el inicio de cada camino y la portada sin abrir el `tramo.json` ni el `clase.json` de nadie. Las páginas de un tramo, una clase o un desafío siguen leyendo sus propios archivos.

Lo genera `tools/indice.mjs` y lo valida [`schemas/indice.schema.json`](../schemas/indice.schema.json). No se escribe a mano.

## Cómo se genera hoy

Al armar el sitio. El validador (`npm run validar`, que corre antes de cada build) genera el índice de cada camino y cada base y revisa que cumpla el esquema. El sitio (`site/src/lib/indice.ts`) lo vuelve a generar en memoria, una vez por repo: lee los JSON del plan, de los tramos y de las clases, y los bytes de cada carpeta de clase para la huella. No convierte ningún Markdown, así que tarda poco aunque el camino crezca.

Los repos de contenido todavía no lo commitean. Si uno lo trae (`indice.json` en su raíz), el validador revisa que cumpla el esquema y avisa, sin fallar, si quedó viejo: el sitio arma el suyo igual.

```sh
npm run indice -- ../ciberseguridad              # escribe ../ciberseguridad/indice.json
npm run indice -- --salida - ../base             # lo imprime
npm run indice -- --revisar ../ciberseguridad    # falla si el indice.json del repo no está al día
npm run indice                                         # cada base y cada carrera de caminos.json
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
  "titulos": { "es": "Camino de ejemplo (ficticio)", "en": "Example path (fictional)" },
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
| `tipo` | `carrera` (el repo tiene `camino.json`) o `base` (`base.json`, tramos comunes). |
| `id`, `repo` | Los del archivo del plan. `repo` sale de `caminos.json` si el plan no lo dice, y es `null` si no se sabe. |
| `commit` | El último commit que tocó la carpeta del contenido (en un repo de contenido, su `HEAD`). `null` fuera de git. |
| `idiomas` | Los del repo; el primero es el del original. |
| `titulos`, `descripciones`, `vertical.nombres` | Un texto por idioma. Si falta la traducción, va el original. |
| `materias` | Las del plan, en el orden del archivo del plan. |

Cada tramo trae `id`, `requiere`, `titulos` y, en un camino, `paso`; también `numero`, `junto_con` y `bloques` si el plan los dice. Después, una de tres formas:

- **Común** (`desde`): el repo de la base de donde sale. Sus clases no se repiten: están en el índice de esa base. El sitio junta los dos.
- **Con material** (`material: true`): tiene carpeta con su `tramo.json`. Trae su `version`, `evaluacion: true` si declara una, sus `clases` y sus `desafios`.
- **Planificada**: solo lo del plan.

Un tramo trae también su `requiere_con_niveles` y su `con_niveles`, si el plan los dice.

Cada clase trae `numero` y `titulos`, y su `nivel` si `tramo.json` lo dice (`esencial` o `profundizar`: [formato.md](formato.md#clases-esenciales-y-para-profundizar)). Si está escrita, también su `carpeta`, la `version` de su `clase.json`, cuántos `pasos` tiene (para calcular el avance sin abrirla) y una `huella`: 16 caracteres del SHA-256 de todos los archivos de su carpeta (ruta y bytes, en orden). Cambia si cambia cualquier archivo de la clase, la traducción incluida; sirve para saber qué clase volver a armar o a revisar sin mirar su contenido.

## Cómo lo usa el sitio

- **Barra lateral** (`site/src/lib/barra.ts`, puesta en cada página por `site/src/barra-ruta.ts`): en un tramo, una clase, un desafío o la evaluación, el camino (su presentación y el mapa) y el tramo actual con sus páginas. En la presentación y el mapa de un camino, sus tramos con material por paso. En una clase o un desafío, la lista plegada del tramo la reemplaza la barra de contenidos (`contenidosDePagina`), con las clases del tramo y los pasos de la actual. En Entrar, Mi avance, Mi cuenta y Cómo funciona no hay barra. Los enlaces de página anterior y siguiente siguen el recorrido completo del camino, como antes.
- **Página del camino**: el plan con cada tramo y, debajo, sus clases, sus desafíos y su evaluación. Es el árbol completo que antes estaba en la barra de cada página.
- **Portada, mapas** (el de la portada, el de correlatividades y el de Mi avance) **e inicio de cada camino**: qué tramos tienen material y qué clases están publicadas.

Antes la barra lateral de cada página traía todos los caminos con todos sus tramos y clases: crecía con cada clase nueva y se repetía en cada página. Con un camino de 30 tramos y 10 clases cada una, la barra pesaba 85 KB en cada clase; ahora, unos 6 KB. Lo que pesa cada página y el tope que controla el CI: [peso.md](peso.md).

## Cómo lo generaría el CI de cada repo

Cuando los repos de contenido publiquen su índice, el sitio podrá leerlo en vez de generarlo, y más adelante armar los menús y la portada bajando solo los índices. La propuesta, para el repo de cada camino y de la base: un workflow que, en cada push a `main`, valida el contenido con el validador de la app, genera `indice.json` y lo commitea si cambió.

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
        with: { repository: pathsto/app, path: app, persist-credentials: false }
      # Una carrera que usa materias comunes necesita su base al lado para validarse.
      - uses: actions/checkout@v7.0.1
        with: { repository: pathsto/base, path: base, persist-credentials: false }
      - uses: actions/setup-node@v7.2.0
        with: { node-version: 22.23.4 }
      - run: npm ci --no-audit --no-fund
        working-directory: app
      - run: node app/tools/validar.mjs contenido
        env: { BASES: ../base, WIKIPEDIA: "no" }
      - run: node app/tools/indice.mjs contenido
      - name: Commitear el índice si cambió
        working-directory: contenido
        run: |
          git diff --quiet -- indice.json && exit 0
          git config user.name "pathsto-indice"
          git config user.email "pathsto-indice@users.noreply.github.com"
          git add indice.json
          git commit -m "Índice al día [skip ci]"
          git push
```

Detalles:

- El `commit` del índice commiteado es el del commit anterior (el que describe); por eso, al revisar si un `indice.json` está al día, el validador no lo compara.
- `[skip ci]` evita que el commit del índice vuelva a disparar el workflow.
- Mientras un repo no tenga su índice, nada cambia: el sitio lo genera al armarse. Entre un push y el commit del índice, el `indice.json` queda viejo un rato: el validador de la app lo avisa con el comando para generarlo, sin fallar. Cuando el sitio pase a leer el índice del repo en vez de generarlo, ese aviso tendrá que volverse error, o el sitio tendrá que generarlo cuando el del repo no coincida.
