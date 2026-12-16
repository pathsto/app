// La migración 002 asigna el progreso guardado antes de que hubiera varias carreras a ciberseguridad, y la 003 pasa
// el de las cuatro materias que se volvieron comunes a la base. Ninguna pierde nada y las dos se pueden correr de nuevo
// sin romper. Usa TEST_DATABASE_URL en un esquema aparte.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { migrar } from "../src/migrar.ts";

const base = process.env.TEST_DATABASE_URL;
const skip = !base && "falta TEST_DATABASE_URL";
const migraciones = join(dirname(fileURLToPath(import.meta.url)), "..", "migrations");
const sql = (archivo: string) => readFileSync(join(migraciones, archivo), "utf8");
/** Las migraciones que faltan aplicar a una base que llegó hasta la anterior a archivo: archivo y las que siguen. */
const desde = (archivo: string) => readdirSync(migraciones).filter((f) => f.endsWith(".sql")).sort().filter((f) => f >= archivo);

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

    assert.deepEqual(await migrar(url, () => {}), desde("002_carrera.sql"));
    assert.deepEqual(await contar(), antes, "no se pierde ninguna fila");
    for (const tabla of ["pasos", "entregas", "autoevaluaciones"]) {
      const { rows } = await c.query(`select distinct carrera from ${tabla}`);
      assert.deepEqual(rows, [{ carrera: "ciberseguridad" }], `${tabla} queda en ciberseguridad`);
    }

    // Otra vez por migrar(): no hace nada. Y el SQL a mano, dos veces: tampoco rompe ni pierde.
    assert.deepEqual(await migrar(url, () => {}), []);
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

    assert.deepEqual(await migrar(url, () => {}), desde("003_materias_comunes.sql"));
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
    assert.deepEqual(await migrar(url, () => {}), []);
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

    assert.deepEqual(await migrar(url, () => {}), desde("006_intentos_lista.sql"));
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

    assert.deepEqual(await migrar(url, () => {}), desde("007_pruebas_desafios.sql"));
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

    assert.deepEqual(await migrar(url, () => {}), desde("008_respuestas_vf.sql"));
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

test("011: agrega la tabla de métricas sin tocar lo guardado, y repetirla no cambia nada", { skip }, async () => {
  const url = conEsquema(base!, "migracion_011");
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    await c.query("drop schema if exists migracion_011 cascade; create schema migracion_011;");
    await c.query("create table migraciones (nombre text primary key, aplicada timestamptz not null default now())");
    for (const m of readdirSync(migraciones).filter((f) => f.endsWith(".sql") && f < "011_metricas.sql").sort()) {
      await c.query(sql(m));
      await c.query("insert into migraciones (nombre) values ($1)", [m]);
    }
    const [{ id }] = (await c.query("insert into alumnos (email) values ('yo@ejemplo.com') returning id")).rows;
    await c.query("insert into pasos (alumno_id, carrera, clase, paso, version) values ($1, 'ciberseguridad', 'intro-seguridad/01', 'previa', '0.1.0')", [id]);
    await c.query("insert into limites_login (clave, ventana) values ('ip:abc', 1)");
    const contar = async () => (await c.query(`select (select count(*) from pasos)::int as pasos, (select count(*) from limites_login)::int as limites`)).rows[0];
    const antes = await contar();

    assert.deepEqual(await migrar(url, () => {}), desde("011_metricas.sql"));
    assert.deepEqual(await contar(), antes, "no se pierde ninguna fila");
    await c.query("insert into metricas (semana, tipo, clave) values ('2026-12-07', 'vista', '/')");
    await c.query(sql("011_metricas.sql"));
    assert.equal((await c.query("select count(*)::int as n from metricas")).rows[0].n, 1, "repetirla no borra los totales");
    await assert.rejects(c.query("insert into metricas (semana, tipo, clave) values ('2026-12-07', 'vista', '/')"), "una fila por semana, tipo, clave y valor");
  } finally {
    await c.query("drop schema if exists migracion_011 cascade").catch(() => {});
    await c.end();
  }
});
