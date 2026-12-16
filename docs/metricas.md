# Métricas para mejorar el sitio, sin mirar personas

Diseño y cómo quedó construido (FRA-1200). La idea es saber qué mejorar sin seguir a nadie: nada de cookies ni ids de persona, nada que se pueda juntar para saber qué hizo alguien. Solo totales.

## Recomendación

**Contadores agregados propios: una tabla de totales por semana en nuestra base, que el navegador suma con un pedido chico al salir de la página.** Es lo único que responde las cuatro preguntas, y en especial las dos que más importan para enseñar mejor: dónde se abandona una clase y qué preguntas fallan más. Se programa sin librerías (alrededor de 1 KB más en los scripts que ya hay), no carga nada de otro dominio y no lo frena un bloqueador de anuncios.

Cloudflare Web Analytics queda descartado por ahora: no cuenta eventos propios, así que no ve pasos ni preguntas.

## Qué queremos saber

| Pregunta | Qué se cuenta | Para qué |
|---|---|---|
| ¿Qué se lee? | Vistas por página, por semana | Saber qué materias y clases se usan y cuáles nadie abre |
| ¿Dónde se abandona una clase? | Por clase y paso: cuántas veces se completó por primera vez | Si el paso 4 se completa mucho menos que el 3, el 4 es largo, confuso o está mal ubicado |
| ¿Qué preguntas fallan más? | Por pregunta (autoevaluación y verdadero o falso): bien, mal y «No sé» | Una pregunta que casi todos erran está mal escrita o la clase no la explica |
| ¿Es rápido? | Cuánto tarda en verse la página (LCP) y en responder a un toque (INP), en franjas | Darse cuenta si algo vuelve lento el sitio, en especial en teléfonos |

Lo que **no** queremos saber: quién, desde dónde exactamente, con qué otra página vino, cuánto tiempo estuvo una persona ni su recorrido.

## Opciones

| | Contadores propios | Cloudflare Web Analytics | GoatCounter | Umami Cloud (Hobby) |
|---|---|---|---|---|
| Precio | Gratis (nuestra base) | Gratis | Gratis «para un uso público razonable», con donaciones | Gratis hasta 100.000 eventos por mes, un sitio |
| Cookies o ids | No | No: sin cookies ni localStorage y sin huella del navegador | Sin cookies. Arma un id al azar en memoria por 8 horas con la IP y el navegador, para contar visitas únicas | Dice que no usa cookies |
| Vistas por página | Sí | Sí | Sí | Sí |
| Abandono por paso | Sí | **No**: no tiene eventos propios | Solo como «páginas» inventadas | Sí, con eventos propios |
| Preguntas que fallan | Sí | **No** | Forzado | Sí, con eventos propios |
| Velocidad | Sí, en franjas | Sí, Core Web Vitals (LCP, INP, CLS) completos | No | No |
| Guarda | Solo totales por semana | 7 días completos, después una muestra de ~10 %; seis meses visibles | Totales | Eventos uno por uno, 6 meses |
| Script de otro dominio | No | Sí (`beacon.min.js`); los bloqueadores lo frenan | Sí, unos 3,5 KB | Sí |

GoatCounter y Umami mandan datos de cada visita a un tercero y no resuelven mejor las preguntas de las clases. Umami además guarda cada evento por separado, y el plan gratis corta al llegar al tope del mes. De Plausible no se pudo ver la página de precios (respondió que no existe).

Cloudflare Web Analytics es muy bueno para velocidad y no pide código, pero no ve pasos ni preguntas. Si un día hace falta el detalle completo de Core Web Vitals, se puede sumar aparte sin tocar lo de abajo.

## Cómo funcionan los contadores propios

### En la base

Una tabla de totales, sin nada de las personas (migración `api/migrations/011_metricas.sql`):

```sql
create table metricas (
  semana  date not null,          -- el lunes de la semana
  tipo    text not null,          -- 'vista', 'paso', 'pregunta', 'lcp', 'inp'
  clave   text not null,          -- ver «Claves», abajo
  valor   text not null default '',  -- 'bien' | 'mal' | 'no-se' | 'a-medias' en preguntas, la franja en velocidad
  n       integer not null default 0,
  primary key (semana, tipo, clave, valor)
);
```

Cada evento suma uno: `insert … on conflict do update set n = metricas.n + 1`. La semana es la del momento en que llega el pedido, en UTC. No hay filas por visita: no existe nada que se pueda cruzar después. Se agrupa por semana y no por día, así una clase que una sola persona hizo un martes no queda a la vista.

### Claves

| Tipo | Clave | Valor |
|---|---|---|
| `vista` | La dirección de la página, con barra al final y sin `?consulta`: `/ciberseguridad/materias/redes/03/` | — |
| `paso` | `<ámbito>/<materia>/<NN>#<número de paso>-<id del paso>`: `ciberseguridad/redes/03#04-autoevaluacion`. El ámbito es la carrera o, en una materia común, su base; el número ordena los pasos | — |
| `pregunta` | Autoevaluación: `<ámbito>/<materia>/<NN>#<pregunta>`. Verdadero o falso: `<ámbito>/<materia>/vf#<afirmación>` | `bien`, `mal`, `no-se` (verdadero o falso) o `a-medias` (abierta autocorregida así) |
| `lcp`, `inp` | `tactil` o `puntero` (si la pantalla es táctil, casi siempre un teléfono) | `hasta-2.5s`, `hasta-4s`, `mas`; `hasta-200ms`, `hasta-500ms`, `mas` |

Las arma `site/src/lib/metricas.ts` y las controla `api/src/metricas.ts`; `tools/metricas.test.mjs` prueba que lo que arma el sitio la API lo acepte.

### En el navegador

`site/src/lib/metricas-cliente.ts`, unos 1,3 KB sin comprimir. Lo carga el pie de todas las páginas.

- **Vista**: una por página.
- **Paso**: solo la primera vez que se completa un paso en ese navegador. El sitio ya guarda qué pasos completaste (`gufa:<carrera>:<clase>` en localStorage), así que no hace falta ningún id: repetir la clase no infla los números.
- **Pregunta**: la respuesta de una autoevaluación (la primera vez) y cada respuesta del verdadero o falso, como bien, mal o «No sé». Nunca el texto de una respuesta abierta.
- **Velocidad**: LCP e INP con `PerformanceObserver`, que trae el navegador, puestos en franjas (los cortes de «bueno» y «a mejorar» de web.dev: 2,5 s y 4 s; 200 ms y 500 ms). INP se aproxima con la interacción más lenta de la página. Nada de librerías.

Todo se junta en memoria y se manda cuando la página se esconde (`visibilitychange` a `hidden`: otra pestaña, el teléfono bloqueado; en celu a veces no llega `pagehide`) o cuando se sale de ella (`pagehide`). Cada cosa viaja una sola vez: la vista y la velocidad en el primer envío y después solo lo nuevo, así que lo normal es **un** pedido por página. Si la página vuelve desde la caché del navegador (atrás/adelante), cuenta como otra vista. Se manda con `fetch(…, { keepalive: true, credentials: "omit" })`. `credentials: "omit"` hace que no viaje la cookie de sesión: el contador no sabe si la persona tiene cuenta. No se usa `sendBeacon` porque manda la cookie.

### En la API

`POST /api/metricas` con una lista corta de eventos:

- No mira la sesión ni guarda la IP, ni siquiera con hash. Responde 204 y no devuelve nada.
- Acepta solo formas conocidas (las de «Claves»), como mucho 50 eventos por pedido, y cada evento cuenta una vez por pedido aunque venga repetido: un pedido es una página vista.
- Frenos sin mirar quién pide: además de lo anterior, un tope de pedidos por minuto para todo el sitio (`METRICS_MAX_PER_MINUTE`, 600 por defecto), contado en `limites_login` con una sola clave, `met`. Pasado el tope, los pedidos se descartan y la respuesta es la misma. Quien quiera inflar un contador puede hacerlo de a un pedido por evento hasta el tope: algo de ruido se tolera, son métricas, no notas.
- Una vez por minuto borra las semanas de más de 13 meses y los minutos ya pasados del tope.

Los datos de las cuentas (`respuestas_vf`, `pasos`) **no** se usan para métricas, aunque ya digan qué preguntas se fallan: se guardaron para el avance de cada persona, no para esto, y además dejarían afuera a quien estudia sin cuenta.

### Para leerlo

Los totales son públicos: lo que se cuenta queda a la vista de todos, en `/metricas/` (y `/en/metricas/`), enlazada desde el pie. La página pide `GET /api/metricas?semana=<lunes>` y muestra una semana por vez, con las páginas más leídas, los pasos de cada clase con qué parte del primero llega a cada uno, las preguntas que más se fallan y las franjas de velocidad.

Para que no se pueda reconocer a nadie cuando hay poca gente, ni siquiera mandando eventos a mano:

- Solo semanas terminadas. La semana en curso no se ve: mirarla crecer día a día diría qué se hizo cada día.
- Ningún total se publica exacto. A cada uno se le suma un número entre 0 y 9 que sale de una clave secreta (`EMAIL_HASH_SECRET`, con el prefijo `metricas:`), la semana y la fila, y se redondea hacia abajo a decenas (`publicable()` en `api/src/metricas.ts`). El número es siempre el mismo para esa fila de esa semana: pedir la página otra vez no da nada nuevo. Lo publicado es siempre una decena y, en promedio, igual al total real.
- Si lo publicado queda en menos de 20, sale `"<20"` ya desde la API, y la página lo muestra como «menos de 20».
- Por qué así: con un umbral sobre el número exacto, quien sabe que una clave tiene 3 puede mandar 7 eventos a mano, verla aparecer con 10 y despejar el 3. Con el corrimiento secreto, lo que se ve después de mandar eventos es una decena que depende de un número que no se conoce: un evento real de más o de menos cambia lo publicado una de cada diez veces, y con cualquier cantidad real k se puede ver lo mismo que con k + 1. Con 10 en total (3 reales y 7 a mano) nunca se ve nada.
- Lo que se calcula de otros números usa los ya publicados: la parte de fallas de una pregunta va solo si todos sus números llegan a 20, y la parte del primer paso, solo si los dos llegan.
- El orden no delata: lo que tiene menos de 20 va al final, ordenado por clave.
- Un valor que no aparece en una pregunta (por ejemplo, nadie respondió «No sé») es cero.

Quien administra puede mirar la tabla directo en la base si necesita los números chicos; el sitio no los muestra.

### Costo

Un pedido por página vista. Hoy en momo no importa. En Cloudflare ([docs/cloudflare.md](cloudflare.md)) cuenta para los 100.000 pedidos por día del Worker y despierta la base de Neon, que tiene 100 CU-hora por mes. Si eso aprieta, los mismos eventos pueden ir a Workers Analytics Engine (gratis: 100.000 puntos por día, 3 meses de retención), sin tocar el navegador.

## Fuentes

Consultadas el 15 de diciembre de 2026:

- Cloudflare Web Analytics: <https://developers.cloudflare.com/web-analytics/about/>, <https://developers.cloudflare.com/web-analytics/faq/> (sin eventos propios, retención y muestreo) y <https://developers.cloudflare.com/web-analytics/data-metrics/core-web-vitals/> (sin cookies, localStorage ni huella)
- Workers Analytics Engine: <https://developers.cloudflare.com/analytics/analytics-engine/pricing/> y <https://developers.cloudflare.com/analytics/analytics-engine/limits/>
- GoatCounter: <https://www.goatcounter.com/> y <https://www.goatcounter.com/privacy>
- Umami: <https://umami.is/pricing>
- Plausible: <https://plausible.io/pricing> (no respondió)
