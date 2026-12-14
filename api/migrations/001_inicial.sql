-- Datos de cada alumno. El contenido no está acá: cada registro apunta a una clase por id y versión.

CREATE TABLE alumnos (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email      text NOT NULL UNIQUE,
  publico    boolean NOT NULL DEFAULT false,
  creado     timestamptz NOT NULL DEFAULT now()
);

-- Links de entrada por mail: se guarda el hash, sirven una vez y vencen a los 15 minutos.
CREATE TABLE enlaces_login (
  token_hash text PRIMARY KEY,
  email      text NOT NULL,
  vence      timestamptz NOT NULL,
  usado      timestamptz,
  creado     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX enlaces_login_email_creado ON enlaces_login (email, creado);

CREATE TABLE sesiones (
  token_hash text PRIMARY KEY,
  alumno_id  uuid NOT NULL REFERENCES alumnos(id) ON DELETE CASCADE,
  vence      timestamptz NOT NULL,
  creado     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE pasos (
  alumno_id     uuid NOT NULL REFERENCES alumnos(id) ON DELETE CASCADE,
  clase_id      text NOT NULL,
  clase_version text NOT NULL,
  paso          integer NOT NULL,
  completado    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (alumno_id, clase_id, paso)
);

-- Lo que la persona escribe: respuesta previa, práctica, error encontrado, entrega con su informe.
CREATE TABLE entregas (
  alumno_id     uuid NOT NULL REFERENCES alumnos(id) ON DELETE CASCADE,
  clase_id      text NOT NULL,
  clase_version text NOT NULL,
  paso          integer NOT NULL,
  texto         text NOT NULL,
  creado        timestamptz NOT NULL DEFAULT now(),
  actualizado   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (alumno_id, clase_id, paso)
);

CREATE TABLE autoevaluaciones (
  alumno_id     uuid NOT NULL REFERENCES alumnos(id) ON DELETE CASCADE,
  clase_id      text NOT NULL,
  clase_version text NOT NULL,
  pregunta      text NOT NULL,
  respuesta     jsonb NOT NULL,
  correcta      boolean,
  creado        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (alumno_id, clase_id, pregunta)
);
