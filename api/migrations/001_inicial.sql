-- La base guarda solo lo que es del alumno. El contenido no está acá:
-- cada registro apunta a una clase por su id ("intro-seguridad/01") y su versión.

create table alumnos (
  id     bigint generated always as identity primary key,
  email  text not null unique,
  alta   timestamptz not null default now()
);

-- Links de entrada: sirven una sola vez y vencen. Se guarda solo el hash del token.
create table tokens_login (
  token_hash  text primary key,
  email       text not null,
  creado      timestamptz not null default now(),
  expira      timestamptz not null,
  usado       timestamptz
);
create index tokens_login_email_creado on tokens_login (email, creado);

-- Sesiones: el token de la cookie guardado como hash.
create table sesiones (
  token_hash  text primary key,
  alumno_id   bigint not null references alumnos (id) on delete cascade,
  creada      timestamptz not null default now(),
  expira      timestamptz not null
);
create index sesiones_alumno on sesiones (alumno_id);

-- Qué pasos de qué clase completó y cuándo.
create table pasos (
  alumno_id   bigint not null references alumnos (id) on delete cascade,
  clase       text not null,
  paso        text not null,
  version     text not null,
  completado  timestamptz not null default now(),
  primary key (alumno_id, clase, paso)
);

-- Lo que el alumno escribe: respuesta previa, práctica, error encontrado, entrega con informe.
-- Se guarda cada versión; el sitio muestra la última.
create table entregas (
  id          bigint generated always as identity primary key,
  alumno_id   bigint not null references alumnos (id) on delete cascade,
  clase       text not null,
  paso        text not null,
  version     text not null,
  contenido   text not null,
  creada      timestamptz not null default now()
);
create index entregas_alumno_clase on entregas (alumno_id, clase, paso, creada desc);

-- Qué contestó en cada pregunta y si estaba bien (null en las abiertas que no autocorrigió).
create table autoevaluaciones (
  alumno_id   bigint not null references alumnos (id) on delete cascade,
  clase       text not null,
  pregunta    text not null,
  version     text not null,
  respuesta   text not null,
  correcta    boolean,
  creada      timestamptz not null default now(),
  primary key (alumno_id, clase, pregunta)
);
