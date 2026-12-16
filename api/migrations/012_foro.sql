-- Foro por materia (docs/foro.md). Solo agrega tablas: no toca ninguna fila de lo que ya está guardado. Se puede correr
-- de nuevo sin romper nada.
--
-- foro_hilos       un hilo por pregunta, en el ámbito de la materia (la carrera o, si la materia es común, su base) y,
--                  si se abrió desde una clase, con su número. El primer mensaje del hilo (el de id más chico) es su texto
--                  y su autor. resuelto apunta a la respuesta que a quien preguntó «le sirvió».
-- foro_mensajes    el texto de cada mensaje. autor_id queda en null al borrar la cuenta: la API vacía el texto en la misma
--                  consulta que la borra y lo marca 'borrado', así el lugar queda y no queda copia.
-- foro_reportes    una fila por mensaje y cuenta que lo reportó. Con 3 de cuentas distintas la API oculta el mensaje.
-- foro_moderacion  qué se hizo (ocultar, mostrar, suspender), por qué, quién y cuándo. No guarda el texto del mensaje.
--                  hasta: hasta cuándo dura una suspensión.
--
-- Los límites por cuenta (hilos y respuestas por día) usan limites_login con claves foro-hilo: y foro-resp:.

create table if not exists foro_hilos (
  id        bigint generated always as identity primary key,
  carrera   text not null,
  materia   text not null,
  clase     smallint,
  titulo    text not null,
  resuelto  bigint,
  creado    timestamptz not null default now(),
  actividad timestamptz not null default now()
);
create index if not exists foro_hilos_materia on foro_hilos (carrera, materia, actividad desc);

create table if not exists foro_mensajes (
  id        bigint generated always as identity primary key,
  hilo_id   bigint not null references foro_hilos (id) on delete cascade,
  autor_id  bigint references alumnos (id) on delete set null,
  texto     text not null,
  estado    text not null default 'visible' check (estado in ('visible', 'oculto', 'borrado')),
  creado    timestamptz not null default now(),
  editado   timestamptz
);
create index if not exists foro_mensajes_hilo on foro_mensajes (hilo_id, id);
create index if not exists foro_mensajes_autor on foro_mensajes (autor_id, creado);

create table if not exists foro_reportes (
  mensaje_id bigint not null references foro_mensajes (id) on delete cascade,
  alumno_id  bigint not null references alumnos (id) on delete cascade,
  motivo     text not null check (motivo in ('spam', 'agresion', 'datos', 'otro')),
  creado     timestamptz not null default now(),
  primary key (mensaje_id, alumno_id)
);

create table if not exists foro_moderacion (
  id         bigint generated always as identity primary key,
  mensaje_id bigint references foro_mensajes (id) on delete set null,
  alumno_id  bigint references alumnos (id) on delete set null,
  accion     text not null check (accion in ('ocultar', 'mostrar', 'suspender')),
  motivo     text not null,
  hecha_por  text not null,
  hasta      timestamptz,
  creada     timestamptz not null default now()
);
create index if not exists foro_moderacion_mensaje on foro_moderacion (mensaje_id, creada);
create index if not exists foro_moderacion_alumno on foro_moderacion (alumno_id, hasta);
