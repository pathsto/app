-- El progreso pasa a guardar también la carrera: dos carreras pueden tener una materia con el mismo id
-- (por ejemplo "programacion"), y su progreso no se tiene que mezclar.
-- Todo lo guardado antes de esta migración es de la única carrera que había: ciberseguridad.
--
-- Corre dentro de una transacción (api/src/migrar.ts) y una sola vez (tabla migraciones). Igual está escrita
-- para poder correrla de nuevo sin romper nada: no borra filas, solo agrega la columna, completa las vacías
-- y cambia las claves para que incluyan la carrera.

alter table pasos add column if not exists carrera text;
alter table entregas add column if not exists carrera text;
alter table autoevaluaciones add column if not exists carrera text;

update pasos set carrera = 'ciberseguridad' where carrera is null;
update entregas set carrera = 'ciberseguridad' where carrera is null;
update autoevaluaciones set carrera = 'ciberseguridad' where carrera is null;

alter table pasos alter column carrera set not null;
alter table entregas alter column carrera set not null;
alter table autoevaluaciones alter column carrera set not null;

-- Las claves: un paso o una pregunta es único por alumno, carrera y clase.
alter table pasos drop constraint if exists pasos_pkey;
alter table pasos add constraint pasos_pkey primary key (alumno_id, carrera, clase, paso);
alter table autoevaluaciones drop constraint if exists autoevaluaciones_pkey;
alter table autoevaluaciones add constraint autoevaluaciones_pkey primary key (alumno_id, carrera, clase, pregunta);

drop index if exists entregas_alumno_clase;
create index if not exists entregas_alumno_carrera_clase on entregas (alumno_id, carrera, clase, paso, creada desc);
