# Solución

**Error 1, el punto 2.** Un ransomware que además **publicó una muestra** se llevó los archivos antes de cifrarlos. Eso es pérdida de **confidencialidad**, y es la parte que no tiene vuelta atrás: aunque Rosa recupere todo de una copia, los datos ya están afuera. Quedarse solo con la disponibilidad es quedarse con lo primero que se ve.

**Error 2, la recomendación.** Una copia de seguridad ayuda sobre todo a la **disponibilidad**. No garantiza la integridad: si un dato se modificó el lunes y nadie lo notó, la copia del lunes a la noche guarda el dato ya modificado, y las copias siguientes también. Para cuidar la integridad hace falta **detectar** el cambio: huellas como las de `sha256sum`, registros de quién cambió qué, o comparar contra una fuente confiable. Recién ahí la copia sirve para volver al dato bueno.

Fijate cómo está escrito: frases seguras, ordenadas y con vocabulario correcto. Eso no las hace ciertas. Cada afirmación se verifica contra lo que sabés del caso.
