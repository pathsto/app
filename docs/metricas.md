# Métricas para mejorar el sitio, sin mirar personas

> **Nota (diciembre de 2026): ya no hay cuentas ni Postgres.** La API corre en el Worker con D1 ([cloudflare.md](cloudflare.md)). Lo de abajo sigue valiendo: las métricas son anónimas y agregadas, y nada de la llave de «Llevar mi avance» ni de su id viaja en ellas. Cambian dos detalles: no hay cookie de sesión que evitar, y el tope por IP iría con el Rate Limiting de Workers en vez de `limites_login`. Los conteos, en D1 o en Workers Analytics Engine.

Diseño, no código (FRA-1200). La idea es saber qué mejorar sin seguir a nadie: nada de cookies ni ids de persona, nada que se pueda juntar para saber qué hizo alguien. Solo totales.

## Recomendación

**Contadores agregados propios: una tabla de totales por semana en nuestra base, que el navegador suma con un pedido chico al salir de la página.** Es lo único que responde las cuatro preguntas, y en especial las dos que más importan para enseñar mejor: dónde se abandona una clase y qué preguntas fallan más. Se programa sin librerías (alrededor de 1 KB más en los scripts que ya hay), no carga nada de otro dominio y no lo frena un bloqueador de anuncios.

Cloudflare Web Analytics queda descartado por ahora: no cuenta eventos propios, así que no ve pasos ni preguntas.

## Qué queremos saber

| Pregunta | Qué se cuenta | Para qué |
|---|---|---|
| ¿Qué se lee? | Vistas por página, por semana | Saber qué tramos y clases se usan y cuáles nadie abre |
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

Una tabla de totales, sin nada de las personas (va en una migración nueva cuando se construya):

```sql
create table metricas (
  semana  date not null,          -- el lunes de la semana
  tipo    text not null,          -- 'vista', 'paso', 'pregunta', 'lcp', 'inp'
  clave   text not null,          -- '/ciberseguridad/tramos/redes/03/', 'redes/03#p4', 'vf-rec-07'
  valor   text not null default '',  -- 'bien' | 'mal' | 'no-se' en preguntas, la franja en velocidad
  n       integer not null default 0,
  primary key (semana, tipo, clave, valor)
);
```

Cada evento suma uno: `insert … on conflict do update set n = metricas.n + 1`. No hay filas por visita: no existe nada que se pueda cruzar después. Se agrupa por semana y no por día, así una clase que una sola persona hizo un martes no queda a la vista.

### En el navegador

- **Vista**: una por página.
- **Paso**: solo la primera vez que se completa un paso en ese navegador. El sitio ya guarda qué pasos completaste (`gufa:<camino>:<clase>` en localStorage), así que no hace falta ningún id: repetir la clase no infla los números.
- **Pregunta**: la respuesta de una autoevaluación (la primera vez) y cada respuesta del verdadero o falso, como bien, mal o «No sé». Nunca el texto de una respuesta abierta.
- **Velocidad**: LCP e INP con `PerformanceObserver`, que trae el navegador, puestos en franjas (por ejemplo «hasta 2,5 s», «hasta 4 s», «más»). Nada de librerías.

Todo se junta en memoria y se manda **un** pedido al salir de la página (`pagehide`), con `fetch(…, { keepalive: true, credentials: "omit" })`. `credentials: "omit"` hace que no viaje la cookie de sesión: el contador no sabe si la persona tiene cuenta. No se usa `sendBeacon` porque manda la cookie.

### En la API

`POST /api/metricas` con una lista corta de eventos:

- No mira la sesión ni guarda la IP. Responde 204 y no devuelve nada.
- Acepta solo formas conocidas: tipos fijos, claves con el patrón de una dirección del sitio o un id de pregunta, como mucho 50 eventos por pedido.
- Tope por IP en una ventana, con la tabla que ya existe para eso (`limites_login`, clave `met:` + hash de la IP; las ventanas viejas se borran solas). Algo de ruido se tolera: son métricas, no notas.
- Borra las semanas de más de 13 meses.

Los datos de las cuentas (`respuestas_vf`, `pasos`) **no** se usan para métricas, aunque ya digan qué preguntas se fallan: se guardaron para el avance de cada persona, no para esto, y además dejarían afuera a quien estudia sin cuenta.

### Para leerlo

Al principio, unas consultas SQL escritas en este documento o un script `tools/metricas.mjs`. Después, si sirve, una página pública con los totales: lo que se cuenta queda a la vista de todos. Esa página muestra un número solo si es 5 o más.

### Costo

Un pedido por página vista. Hoy en momo no importa. En Cloudflare ([docs/cloudflare.md](cloudflare.md)) cuenta para los 100.000 pedidos por día del Worker y despierta la base de Neon, que tiene 100 CU-hora por mes. Si eso aprieta, los mismos eventos pueden ir a Workers Analytics Engine (gratis: 100.000 puntos por día, 3 meses de retención), sin tocar el navegador.

## Fuentes

Consultadas el 15 de diciembre de 2026:

- Cloudflare Web Analytics: <https://developers.cloudflare.com/web-analytics/about/>, <https://developers.cloudflare.com/web-analytics/faq/> (sin eventos propios, retención y muestreo) y <https://developers.cloudflare.com/web-analytics/data-metrics/core-web-vitals/> (sin cookies, localStorage ni huella)
- Workers Analytics Engine: <https://developers.cloudflare.com/analytics/analytics-engine/pricing/> y <https://developers.cloudflare.com/analytics/analytics-engine/limits/>
- GoatCounter: <https://www.goatcounter.com/> y <https://www.goatcounter.com/privacy>
- Umami: <https://umami.is/pricing>
- Plausible: <https://plausible.io/pricing> (no respondió)
