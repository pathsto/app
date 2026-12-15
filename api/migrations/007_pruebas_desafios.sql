-- Las pruebas de los desafíos: quien estudia corre el desafío en su máquina (bash desafiar.sh --verificar) y marca en la
-- página del desafío que pasó las pruebas. Puede pegar la salida de la prueba como evidencia; si no, queda vacía. Mi avance
-- lo usa para la regla de «aprobada para vos»: en una materia con evaluación, cada desafío escrito con las pruebas pasadas.
--
-- carrera es el ámbito de la materia (la carrera o, si es común, su base), como en las otras tablas. desafio es el número
-- del desafío en materia.json. Una fila por desafío: marcar de nuevo actualiza la fecha y la salida, desmarcar la borra.
--
-- Solo agrega una tabla: no toca nada de lo guardado. Corre dentro de una transacción (api/src/migrar.ts) y una sola vez
-- (tabla migraciones). Se puede correr de nuevo.

create table if not exists pruebas_desafios (
  alumno_id  bigint not null references alumnos (id) on delete cascade,
  carrera    text not null,
  materia    text not null,
  desafio    smallint not null check (desafio between 1 and 99),
  version    text not null,
  fecha      timestamptz not null,
  salida     text not null default '',
  creado     timestamptz not null default now(),
  primary key (alumno_id, carrera, materia, desafio)
);
