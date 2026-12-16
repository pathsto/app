-- Métricas para mejorar el sitio, sin mirar personas (docs/metricas.md). Una sola tabla de totales por semana: qué
-- páginas se leen, qué pasos de cada clase se completan, cómo se responde cada pregunta y en qué franja de velocidad
-- cargó la página. No tiene nada de las personas: ni id, ni IP, ni navegador, ni hora. Cada evento suma uno a su fila.
--
-- semana es el lunes de la semana (UTC): se agrupa por semana, así lo que hizo una sola persona un día no queda a la
-- vista. tipo es 'vista', 'paso', 'pregunta', 'lcp' o 'inp'; clave, la dirección de la página, el paso o la pregunta;
-- valor, 'bien' | 'mal' | 'no-se' | 'a-medias' en preguntas y la franja en velocidad ('' en las demás).
--
-- Solo agrega una tabla: no toca nada de lo guardado. Corre dentro de una transacción (api/src/migrar.ts) y una sola vez
-- (tabla migraciones). Se puede correr de nuevo.

create table if not exists metricas (
  semana  date not null,
  tipo    text not null,
  clave   text not null,
  valor   text not null default '',
  n       integer not null default 0,
  primary key (semana, tipo, clave, valor)
);
