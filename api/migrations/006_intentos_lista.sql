-- Los intentos de la lista de una materia (evaluacion en materia.json): quien estudia resuelve un caso o su variante,
-- coteja con la lista y copia al lado de cada casilla la frase propia que la prueba. Cada intento se guarda aparte, con
-- el caso, la fecha, la frase de cada casilla marcada y la confianza que anotó antes de comparar. Mi avance los usa para
-- la regla de «aprobada para vos»: un caso y su variante, en días distintos, con todos los criterios esenciales logrados.
--
-- carrera es el ámbito de la materia (la carrera o, si es común, su base), como en las otras tablas. id lo pone el
-- navegador, así un intento que se sube dos veces (al guardarlo y al entrar con la cuenta) queda una sola vez.
--
-- Solo agrega una tabla: no toca nada de lo guardado. Corre dentro de una transacción (api/src/migrar.ts) y una sola vez
-- (tabla migraciones). Se puede correr de nuevo.

create table if not exists intentos_lista (
  alumno_id  bigint not null references alumnos (id) on delete cascade,
  carrera    text not null,
  materia    text not null,
  id         text not null,
  caso       text not null,
  version    text not null,
  fecha      timestamptz not null,
  casillas   jsonb not null default '{}',
  confianza  jsonb not null default '[]',
  creado     timestamptz not null default now(),
  primary key (alumno_id, carrera, materia, id)
);
