-- Las respuestas del verdadero o falso, afirmación por afirmación: de cada intento y de cada repaso. Con esto Mi avance
-- arma la cola de repaso por criterio (site/src/lib/repaso.ts): lo que estuvo mal o fue «No sé» vuelve otro día con una
-- afirmación distinta del mismo criterio. Un repaso no cuenta para aprobar el verdadero o falso.
--
-- carrera es el ámbito de la materia (la carrera o, si es común, su base), como en las otras tablas. id lo pone el
-- navegador, así lo que se sube dos veces (al responder y al entrar con la cuenta) queda una sola vez. respuestas es
-- { id de la afirmación: "bien" | "mal" | "no-se" }.
--
-- Solo agrega una tabla: no toca nada de lo guardado. Corre dentro de una transacción (api/src/migrar.ts) y una sola vez
-- (tabla migraciones). Se puede correr de nuevo.

create table if not exists respuestas_vf (
  alumno_id  bigint not null references alumnos (id) on delete cascade,
  carrera    text not null,
  materia    text not null,
  id         text not null,
  version    text not null,
  fecha      timestamptz not null,
  repaso     boolean not null default false,
  respuestas jsonb not null default '{}',
  creado     timestamptz not null default now(),
  primary key (alumno_id, carrera, materia, id)
);
