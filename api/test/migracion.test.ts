// La migración 002 asigna el progreso guardado antes de que hubiera varias carreras a ciberseguridad, y la 003 pasa
// el de las cuatro materias que se volvieron comunes a la base. Ninguna pierde nada y las dos se pueden correr de nuevo
// sin romper. Usa TEST_DATABASE_URL en un esquema aparte.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { migrar } from "../src/migrar.ts";
import { huellaDeMail } from "../src/cripto.ts";
import { RE_NOMBRE } from "../src/nombres.ts";

const base = process.env.TEST_DATABASE_URL;
const skip = !base && "falta TEST_DATABASE_URL";
const migraciones = join(dirname(fileURLToPath(import.meta.url)), "..", "migrations");
const sql = (archivo: string) => readFileSync(join(migraciones, archivo), "utf8");
// Las que vienen después de cada una: 009 y 010 cambian el mail de cada cuenta por su huella y necesitan la clave.
const NUEVAS = ["009_cuentas_anonimas.sql", "010_sin_mail.sql", "012_foro.sql"];
const OPCIONES = { secretoMail: "secreto-de-prueba" };

function conEsquema(url: string, esquema: string) {
  const u = new URL(url);
  u.searchParams.set("options", `-c search_path=${esquema}`);
  return u.toString();
}

test("002: el progreso de antes queda en ciberseguridad, sin perder filas, y repetirla no cambia nada", { skip }, async () => {
  const url = conEsquema(base!, "migracion_002");
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    await c.query("drop schema if exists migracion_002 cascade; create schema migracion_002;");
    // La base como está hoy en momo: solo la 001, con datos.
    await c.query(sql("001_inicial.sql"));
    await c.query("create table migraciones (nombre text primary key, aplicada timestamptz not null default now())");
    await c.query("insert into migraciones (nombre) values ('001_inicial.sql')");
    const [{ id }] = (await c.query("insert into alumnos (email) values ('yo@ejemplo.com') returning id")).rows;
    await c.query("insert into pasos (alumno_id, clase, paso, version) values ($1, 'intro-seguridad/01', 'previa', '0.1.0'), ($1, 'intro-seguridad/01', 'lectura', '0.1.0')", [id]);
    await c.query("insert into entregas (alumno_id, clase, paso, version, contenido) values ($1, 'intro-seguridad/01', 'previa', '0.1.0', 'uno'), ($1, 'intro-seguridad/01', 'previa', '0.1.0', 'dos')", [id]);
    await c.query("insert into autoevaluaciones (alumno_id, clase, pregunta, version, respuesta, correcta) values ($1, 'intro-seguridad/01', 'p1', '0.1.0', '1', true)", [id]);
    const contar = async () =>
      (await c.query(`select (select count(*) from pasos)::int as pasos, (select count(*) from entregas)::int as entregas, (select count(*) from autoevaluaciones)::int as autoev`)).rows[0];
    const antes = await contar();

    assert.deepEqual(await migrar(url, () => {}, OPCIONES), ["002_carrera.sql", "003_materias_comunes.sql", "004_limites_login.sql", "005_fecha_de_paso.sql", "006_intentos_lista.sql", "007_pruebas_desafios.sql", "008_respuestas_vf.sql", ...NUEVAS]);
    assert.deepEqual(await contar(), antes, "no se pierde ninguna fila");
    for (const tabla of ["pasos", "entregas", "autoevaluaciones"]) {
      const { rows } = await c.query(`select distinct carrera from ${tabla}`);
      assert.deepEqual(rows, [{ carrera: "ciberseguridad" }], `${tabla} queda en ciberseguridad`);
    }

    // Otra vez por migrar(): no hace nada. Y el SQL a mano, dos veces: tampoco rompe ni pierde.
    assert.deepEqual(await migrar(url, () => {}, OPCIONES), []);
    await c.query(sql("002_carrera.sql"));
    await c.query(sql("002_carrera.sql"));
    assert.deepEqual(await contar(), antes);

    // Ahora el mismo paso en otra carrera es otra fila, y en la misma choca con la clave.
    await c.query("insert into pasos (alumno_id, carrera, clase, paso, version) values ($1, 'otra', 'intro-seguridad/01', 'previa', '0.1.0')", [id]);
    await assert.rejects(c.query("insert into pasos (alumno_id, carrera, clase, paso, version) values ($1, 'otra', 'intro-seguridad/01', 'previa', '0.1.0')", [id]));
    await assert.rejects(c.query("insert into pasos (alumno_id, clase, paso, version) values ($1, 'x/01', 'previa', '0.1.0')", [id]), /carrera/);
  } finally {
    await c.query("drop schema if exists migracion_002 cascade").catch(() => {});
    await c.end();
  }
});

test("003: el avance en las materias que pasaron a ser comunes queda en base, sin perder filas, y repetirla no cambia nada", { skip }, async () => {
  const url = conEsquema(base!, "migracion_003");
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    await c.query("drop schema if exists migracion_003 cascade; create schema migracion_003;");
    // La base como está hoy en momo: la 001 y la 002, con avance en una materia propia y en una que pasa a ser común.
    await c.query(sql("001_inicial.sql"));
    await c.query(sql("002_carrera.sql"));
    await c.query("create table migraciones (nombre text primary key, aplicada timestamptz not null default now())");
    await c.query("insert into migraciones (nombre) values ('001_inicial.sql'), ('002_carrera.sql')");
    const [{ id }] = (await c.query("insert into alumnos (email) values ('yo@ejemplo.com') returning id")).rows;
    for (const clase of ["intro-seguridad/01", "logica/01"]) {
      await c.query("insert into pasos (alumno_id, carrera, clase, paso, version) values ($1, 'ciberseguridad', $2, 'previa', '0.1.0'), ($1, 'ciberseguridad', $2, 'lectura', '0.1.0')", [id, clase]);
      await c.query("insert into entregas (alumno_id, carrera, clase, paso, version, contenido) values ($1, 'ciberseguridad', $2, 'previa', '0.1.0', 'uno'), ($1, 'ciberseguridad', $2, 'previa', '0.1.0', 'dos')", [id, clase]);
      await c.query("insert into autoevaluaciones (alumno_id, carrera, clase, pregunta, version, respuesta, correcta) values ($1, 'ciberseguridad', $2, 'p1', '0.1.0', '1', true)", [id, clase]);
    }
    // Una carrera que no es ciberseguridad y tiene una materia con el mismo id no se toca.
    await c.query("insert into pasos (alumno_id, carrera, clase, paso, version) values ($1, 'otra', 'logica/01', 'previa', '0.1.0')", [id]);
    const contar = async () =>
      (await c.query(`select (select count(*) from pasos)::int as pasos, (select count(*) from entregas)::int as entregas, (select count(*) from autoevaluaciones)::int as autoev`)).rows[0];
    const porCarrera = async (tabla: string) =>
      (await c.query(`select carrera, clase, count(*)::int as n from ${tabla} group by carrera, clase order by carrera, clase`)).rows;
    const antes = await contar();

    assert.deepEqual(await migrar(url, () => {}, OPCIONES), ["003_materias_comunes.sql", "004_limites_login.sql", "005_fecha_de_paso.sql", "006_intentos_lista.sql", "007_pruebas_desafios.sql", "008_respuestas_vf.sql", ...NUEVAS]);
    assert.deepEqual(await contar(), antes, "no se pierde ninguna fila");
    assert.deepEqual(await porCarrera("pasos"), [
      { carrera: "base", clase: "logica/01", n: 2 },
      { carrera: "ciberseguridad", clase: "intro-seguridad/01", n: 2 },
      { carrera: "otra", clase: "logica/01", n: 1 },
    ]);
    assert.deepEqual(await porCarrera("entregas"), [
      { carrera: "base", clase: "logica/01", n: 2 },
      { carrera: "ciberseguridad", clase: "intro-seguridad/01", n: 2 },
    ]);
    assert.deepEqual(await porCarrera("autoevaluaciones"), [
      { carrera: "base", clase: "logica/01", n: 1 },
      { carrera: "ciberseguridad", clase: "intro-seguridad/01", n: 1 },
    ]);

    // Otra vez, con un paso que quedó en ciberseguridad y ya está en base: no choca con la clave ni pierde filas.
    await c.query("insert into pasos (alumno_id, carrera, clase, paso, version) values ($1, 'ciberseguridad', 'logica/01', 'previa', '0.2.0')", [id]);
    const conRepetido = await contar();
    assert.deepEqual(await migrar(url, () => {}, OPCIONES), []);
    await c.query(sql("003_materias_comunes.sql"));
    await c.query(sql("003_materias_comunes.sql"));
    assert.deepEqual(await contar(), conRepetido);
  } finally {
    await c.query("drop schema if exists migracion_003 cascade").catch(() => {});
    await c.end();
  }
});

test("006: agrega la tabla de intentos de la lista sin tocar lo guardado, y repetirla no cambia nada", { skip }, async () => {
  const url = conEsquema(base!, "migracion_006");
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    await c.query("drop schema if exists migracion_006 cascade; create schema migracion_006;");
    await c.query("create table migraciones (nombre text primary key, aplicada timestamptz not null default now())");
    for (const m of ["001_inicial.sql", "002_carrera.sql", "003_materias_comunes.sql", "004_limites_login.sql", "005_fecha_de_paso.sql"]) {
      await c.query(sql(m));
      await c.query("insert into migraciones (nombre) values ($1)", [m]);
    }
    const [{ id }] = (await c.query("insert into alumnos (email) values ('yo@ejemplo.com') returning id")).rows;
    await c.query("insert into pasos (alumno_id, carrera, clase, paso, version) values ($1, 'base', 'pensamiento-critico/01', 'previa', '0.1.0')", [id]);
    await c.query("insert into autoevaluaciones (alumno_id, carrera, clase, pregunta, version, respuesta, correcta) values ($1, 'base', 'pensamiento-critico/evaluacion', 'verdadero-falso', '0.1.0', '{}', true)", [id]);
    const contar = async () => (await c.query(`select (select count(*) from pasos)::int as pasos, (select count(*) from autoevaluaciones)::int as autoev`)).rows[0];
    const antes = await contar();

    assert.deepEqual(await migrar(url, () => {}, OPCIONES), ["006_intentos_lista.sql", "007_pruebas_desafios.sql", "008_respuestas_vf.sql", ...NUEVAS]);
    assert.deepEqual(await contar(), antes, "no se pierde ninguna fila");
    await c.query(
      "insert into intentos_lista (alumno_id, carrera, materia, id, caso, version, fecha, casillas, confianza) values ($1, 'base', 'pensamiento-critico', 'abcdefgh', 'A', '0.1.0', now(), '{\"0\": \"frase\"}', '[3]')",
      [id],
    );
    await c.query(sql("006_intentos_lista.sql"));
    assert.equal((await c.query("select count(*)::int as n from intentos_lista")).rows[0].n, 1, "repetirla no borra los intentos");
    await assert.rejects(c.query("insert into intentos_lista (alumno_id, carrera, materia, id, caso, version, fecha) values ($1, 'base', 'pensamiento-critico', 'abcdefgh', 'A', '0.1.0', now())", [id]));
    await c.query("delete from alumnos where id = $1", [id]);
    assert.equal((await c.query("select count(*)::int as n from intentos_lista")).rows[0].n, 0, "se borran con la cuenta");
  } finally {
    await c.query("drop schema if exists migracion_006 cascade").catch(() => {});
    await c.end();
  }
});

test("007: agrega la tabla de las pruebas de los desafíos sin tocar lo guardado, y repetirla no cambia nada", { skip }, async () => {
  const url = conEsquema(base!, "migracion_007");
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    await c.query("drop schema if exists migracion_007 cascade; create schema migracion_007;");
    await c.query("create table migraciones (nombre text primary key, aplicada timestamptz not null default now())");
    for (const m of ["001_inicial.sql", "002_carrera.sql", "003_materias_comunes.sql", "004_limites_login.sql", "005_fecha_de_paso.sql", "006_intentos_lista.sql"]) {
      await c.query(sql(m));
      await c.query("insert into migraciones (nombre) values ($1)", [m]);
    }
    const [{ id }] = (await c.query("insert into alumnos (email) values ('yo@ejemplo.com') returning id")).rows;
    await c.query("insert into pasos (alumno_id, carrera, clase, paso, version) values ($1, 'ciberseguridad', 'intro-seguridad/01', 'previa', '0.1.0')", [id]);
    await c.query(
      "insert into intentos_lista (alumno_id, carrera, materia, id, caso, version, fecha) values ($1, 'base', 'pensamiento-critico', 'abcdefgh', 'A', '0.1.0', now())",
      [id],
    );
    const contar = async () => (await c.query(`select (select count(*) from pasos)::int as pasos, (select count(*) from intentos_lista)::int as intentos`)).rows[0];
    const antes = await contar();

    assert.deepEqual(await migrar(url, () => {}, OPCIONES), ["007_pruebas_desafios.sql", "008_respuestas_vf.sql", ...NUEVAS]);
    assert.deepEqual(await contar(), antes, "no se pierde ninguna fila");
    await c.query("insert into pruebas_desafios (alumno_id, carrera, materia, desafio, version, fecha, salida) values ($1, 'ciberseguridad', 'intro-seguridad', 1, '0.1.0', now(), 'ok')", [id]);
    await c.query(sql("007_pruebas_desafios.sql"));
    assert.equal((await c.query("select count(*)::int as n from pruebas_desafios")).rows[0].n, 1, "repetirla no borra las pruebas");
    await assert.rejects(c.query("insert into pruebas_desafios (alumno_id, carrera, materia, desafio, version, fecha) values ($1, 'ciberseguridad', 'intro-seguridad', 1, '0.1.0', now())", [id]));
    await assert.rejects(c.query("insert into pruebas_desafios (alumno_id, carrera, materia, desafio, version, fecha) values ($1, 'ciberseguridad', 'intro-seguridad', 100, '0.1.0', now())", [id]));
    await c.query("delete from alumnos where id = $1", [id]);
    assert.equal((await c.query("select count(*)::int as n from pruebas_desafios")).rows[0].n, 0, "se borran con la cuenta");
  } finally {
    await c.query("drop schema if exists migracion_007 cascade").catch(() => {});
    await c.end();
  }
});

test("008: agrega la tabla de las respuestas del verdadero o falso sin tocar lo guardado, y repetirla no cambia nada", { skip }, async () => {
  const url = conEsquema(base!, "migracion_008");
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    await c.query("drop schema if exists migracion_008 cascade; create schema migracion_008;");
    await c.query("create table migraciones (nombre text primary key, aplicada timestamptz not null default now())");
    for (const m of ["001_inicial.sql", "002_carrera.sql", "003_materias_comunes.sql", "004_limites_login.sql", "005_fecha_de_paso.sql", "006_intentos_lista.sql", "007_pruebas_desafios.sql"]) {
      await c.query(sql(m));
      await c.query("insert into migraciones (nombre) values ($1)", [m]);
    }
    const [{ id }] = (await c.query("insert into alumnos (email) values ('yo@ejemplo.com') returning id")).rows;
    await c.query("insert into pasos (alumno_id, carrera, clase, paso, version) values ($1, 'ciberseguridad', 'intro-seguridad/01', 'previa', '0.1.0')", [id]);
    await c.query("insert into pruebas_desafios (alumno_id, carrera, materia, desafio, version, fecha, salida) values ($1, 'ciberseguridad', 'intro-seguridad', 1, '0.1.0', now(), 'ok')", [id]);
    const contar = async () => (await c.query(`select (select count(*) from pasos)::int as pasos, (select count(*) from pruebas_desafios)::int as pruebas`)).rows[0];
    const antes = await contar();

    assert.deepEqual(await migrar(url, () => {}, OPCIONES), ["008_respuestas_vf.sql", ...NUEVAS]);
    assert.deepEqual(await contar(), antes, "no se pierde ninguna fila");
    await c.query(
      `insert into respuestas_vf (alumno_id, carrera, materia, id, version, fecha, respuestas) values ($1, 'ejemplo', 'contar', 'abcdefgh', '0.1.0', now(), '{"vf-a-01": "mal"}')`,
      [id],
    );
    await c.query(sql("008_respuestas_vf.sql"));
    assert.equal((await c.query("select count(*)::int as n from respuestas_vf")).rows[0].n, 1, "repetirla no borra las respuestas");
    assert.equal((await c.query("select repaso from respuestas_vf")).rows[0].repaso, false, "sin decir, no es un repaso");
    await assert.rejects(c.query("insert into respuestas_vf (alumno_id, carrera, materia, id, version, fecha) values ($1, 'ejemplo', 'contar', 'abcdefgh', '0.1.0', now())", [id]));
    await c.query("delete from alumnos where id = $1", [id]);
    assert.equal((await c.query("select count(*)::int as n from respuestas_vf")).rows[0].n, 0, "se borran con la cuenta");
  } finally {
    await c.query("drop schema if exists migracion_008 cascade").catch(() => {});
    await c.end();
  }
});

test("009 y 010: cada mail guardado pasa a ser su huella, cada cuenta recibe un nombre, no se pierde progreso y el mail desaparece", { skip }, async () => {
  const url = conEsquema(base!, "migracion_009");
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    await c.query("drop schema if exists migracion_009 cascade; create schema migracion_009;");
    await c.query("create table migraciones (nombre text primary key, aplicada timestamptz not null default now())");
    for (const m of readdirSync(migraciones).filter((f) => f.endsWith(".sql") && f < "009").sort()) {
      await c.query(sql(m));
      await c.query("insert into migraciones (nombre) values ($1)", [m]);
    }
    // La base como está hoy: cuentas con mail, progreso, un link pendiente y contadores del formulario.
    const mails = ["yo@ejemplo.com", "otra@ejemplo.com", "tres@ejemplo.com"];
    const ids: string[] = [];
    for (const m of mails) ids.push((await c.query("insert into alumnos (email) values ($1) returning id::text as id", [m])).rows[0].id);
    for (const id of ids) {
      await c.query("insert into pasos (alumno_id, carrera, clase, paso, version) values ($1, 'ciberseguridad', 'intro-seguridad/01', 'previa', '0.1.0')", [id]);
      await c.query("insert into entregas (alumno_id, carrera, clase, paso, version, contenido) values ($1, 'ciberseguridad', 'intro-seguridad/01', 'previa', '0.1.0', 'mi texto')", [id]);
    }
    await c.query("insert into tokens_login (token_hash, email, expira) values ('abc', 'yo@ejemplo.com', now() + interval '10 minutes')");
    await c.query("insert into limites_login (clave, ventana) values ('mail:0123', 1)");
    const contar = async () => (await c.query(`select (select count(*) from pasos)::int as pasos, (select count(*) from entregas)::int as entregas`)).rows[0];
    const antes = await contar();

    // Sin la clave, no puede convertir los mails: falla y no cambia nada.
    await assert.rejects(migrar(url, () => {}, {}), /EMAIL_HASH_SECRET/);
    assert.equal((await c.query("select count(*)::int as n from alumnos where email is not null")).rows[0].n, 3, "sin clave, todo queda como estaba");
    assert.equal((await c.query("select 1 from migraciones where nombre like '009%'")).rowCount, 0);

    assert.deepEqual(await migrar(url, () => {}, OPCIONES), NUEVAS);
    assert.deepEqual(await contar(), antes, "no se pierde ninguna fila de progreso");
    const { rows } = await c.query("select id::text as id, huella, nombre from alumnos order by id");
    assert.deepEqual(rows.map((r) => r.id), ids, "las cuentas son las mismas");
    for (const [i, r] of rows.entries()) {
      assert.equal(r.huella, await huellaDeMail(OPCIONES.secretoMail, mails[i]), "la huella es la del mail, con la clave");
      assert.match(r.nombre, RE_NOMBRE);
    }
    assert.equal(new Set(rows.map((r) => r.nombre)).size, 3, "nombres distintos");
    const columnas = (await c.query("select table_name, column_name from information_schema.columns where table_schema = 'migracion_009' and column_name like '%mail%'")).rows;
    assert.deepEqual(columnas, [], "no queda ninguna columna de mail");
    assert.equal((await c.query("select 1 from tokens_login")).rowCount, 0, "los links pendientes se borran");
    assert.equal((await c.query("select 1 from limites_login")).rowCount, 0, "los contadores se reinician");
    await assert.rejects(c.query("insert into alumnos (huella) values ('x')"), /nombre/, "el nombre es obligatorio");
    await assert.rejects(c.query("insert into alumnos (huella, nombre) values ($1, 'otro-nombre')", [rows[0].huella]), "la huella es única");
    await assert.rejects(c.query("insert into alumnos (huella, nombre) values ('otra', $1)", [rows[0].nombre]), "el nombre es único");

    assert.deepEqual(await migrar(url, () => {}, OPCIONES), [], "no corre dos veces");
  } finally {
    await c.query("drop schema if exists migracion_009 cascade").catch(() => {});
    await c.end();
  }
});

test("012: el foro solo agrega tablas, no toca lo guardado, se puede correr de nuevo y al borrar una cuenta deja el lugar", { skip }, async () => {
  const url = conEsquema(base!, "migracion_012");
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    await c.query("drop schema if exists migracion_012 cascade; create schema migracion_012;");
    await c.query("create table migraciones (nombre text primary key, aplicada timestamptz not null default now())");
    for (const m of readdirSync(migraciones).filter((f) => f.endsWith(".sql") && f < "012").sort()) {
      await c.query(sql(m));
      await c.query("insert into migraciones (nombre) values ($1)", [m]);
    }
    const [{ id }] = (await c.query("insert into alumnos (huella, nombre) values ('h1', 'condor-cobalto') returning id::text as id")).rows;
    await c.query("insert into pasos (alumno_id, carrera, clase, paso, version) values ($1, 'ciberseguridad', 'redes/01', 'previa', '0.1.0')", [id]);
    await c.query("insert into limites_login (clave, ventana) values ('mail:0123', 1)");
    const contar = async () =>
      (await c.query("select (select count(*) from alumnos)::int as alumnos, (select count(*) from pasos)::int as pasos, (select count(*) from limites_login)::int as limites")).rows[0];
    const antes = await contar();

    assert.deepEqual(await migrar(url, () => {}, OPCIONES), ["012_foro.sql"]);
    assert.deepEqual(await contar(), antes, "no toca ninguna fila");
    await c.query(sql("012_foro.sql"));
    assert.deepEqual(await contar(), antes, "correrla de nuevo no rompe nada");

    const [{ hilo }] = (await c.query("insert into foro_hilos (carrera, materia, titulo) values ('ciberseguridad', 'redes', 'Duda') returning id as hilo")).rows;
    await c.query("insert into foro_mensajes (hilo_id, autor_id, texto) values ($1, $2, 'hola')", [hilo, id]);
    await assert.rejects(c.query("insert into foro_mensajes (hilo_id, texto, estado) values ($1, 'x', 'raro')", [hilo]), /check/);
    await assert.rejects(c.query("insert into foro_reportes (mensaje_id, alumno_id, motivo) values (1, $1, 'inventado')", [id]), /check/);
    await c.query("delete from alumnos where id = $1", [id]);
    const { rows } = await c.query("select autor_id, texto from foro_mensajes");
    assert.deepEqual(rows, [{ autor_id: null, texto: "hola" }], "la fila queda sin autor (la API además vacía el texto en la misma consulta)");
  } finally {
    await c.query("drop schema if exists migracion_012 cascade").catch(() => {});
    await c.end();
  }
});
