import { Hono } from "hono";
import type { Context } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import type { Config, Db, Mailer } from "./tipos.ts";
import { hmac, huellaDeMail, normalizarMail, sha256, tokenAleatorio } from "./cripto.ts";
import { nombreAlAzar } from "./nombres.ts";
import { mailDeEntrada } from "./mail.ts";
import { leerEventos, publicables, resumen, type Fila } from "./metricas.ts";
import { contarPedido, firmarFormulario, ipDelPedido, revisarFormulario, ventanaDe, verificarTurnstile } from "./proteccion.ts";

export const COOKIE = "gufa_sesion";

const RE_MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RE_CLASE = /^[a-z0-9-]+\/[0-9]{2}$/;
// Una autoevaluación puede ser de una clase o de la evaluación de la materia (<materia>/evaluacion: el verdadero o falso
// para validarse uno mismo). La de la materia no es una clase: no tiene pasos ni entregas y no cuenta para aprobar.
const RE_CLASE_AUTOEVALUACION = /^[a-z0-9-]+\/(?:[0-9]{2}|evaluacion)$/;
// El id de la carrera, el de su carrera.json: el progreso de dos carreras no se mezcla aunque repitan un id de materia.
const RE_CARRERA = /^[a-z0-9-]{1,64}$/;
const RE_ID = /^[a-z0-9-]{1,64}$/;
const RE_VERSION = /^[0-9]+\.[0-9]+\.[0-9]+$/;
const MAX_ENTREGA = 50_000;
const MAX_CLASES_FUSION = 2_000;
const MAX_INTENTOS_FUSION = 500;
const RE_ID_INTENTO = /^[A-Za-z0-9-]{8,64}$/;
const RE_CASO = /^[A-Za-z0-9-]{1,32}$/;
const MAX_CASILLAS = 200;
const MAX_FRASE = 2_000;
const MAX_SALIDA = 20_000;
const MAX_DESAFIOS_FUSION = 500;
const MAX_RESPUESTAS_VF_FUSION = 1_000;
const MAX_AFIRMACIONES = 200;
const RESULTADOS_VF = ["bien", "mal", "no-se"];
// Las preguntas de la evaluación de una materia (<materia>/evaluacion) que dicen si aprobó el verdadero o falso: la del
// último intento y la del último aprobado (esa no se pierde si después reprueba otro intento).
const PREGUNTAS_VF = ["verdadero-falso", "verdadero-falso-aprobado"];

type Intento = { carrera: string; materia: string; version: string; id: string; caso: string; fecha: string; casillas: Record<string, string>; confianza: (number | null)[] };

/**
 * Un intento de la lista de una materia, como lo manda el navegador: { carrera, materia, version, id, caso, fecha,
 * casillas: { número: frase }, confianza: [1..5 o null] }. null si no tiene la forma esperada.
 */
function leerIntento(o: unknown): Intento | null {
  if (!o || typeof o !== "object" || Array.isArray(o)) return null;
  const { carrera, materia, version, id, caso, fecha, casillas, confianza } = o as Record<string, unknown>;
  if (typeof carrera !== "string" || !RE_CARRERA.test(carrera) || typeof materia !== "string" || !RE_ID.test(materia)) return null;
  if (typeof version !== "string" || !RE_VERSION.test(version) || typeof id !== "string" || !RE_ID_INTENTO.test(id)) return null;
  if (typeof caso !== "string" || !RE_CASO.test(caso)) return null;
  const cuando = leerFecha(fecha);
  if (!cuando) return null;
  if (!casillas || typeof casillas !== "object" || Array.isArray(casillas)) return null;
  const marcadas = Object.entries(casillas as Record<string, unknown>);
  if (marcadas.length > MAX_CASILLAS || !marcadas.every(([k, v]) => /^\d{1,3}$/.test(k) && typeof v === "string" && v.length <= MAX_FRASE)) return null;
  if (!Array.isArray(confianza) || confianza.length > 50 || !confianza.every((x) => x === null || (Number.isInteger(x) && x >= 1 && x <= 5))) return null;
  return { carrera, materia, version, id, caso, fecha: cuando, casillas: casillas as Record<string, string>, confianza: confianza as (number | null)[] };
}
type Prueba = { carrera: string; materia: string; version: string; desafio: number; fecha: string; salida: string };

/**
 * Que pasó las pruebas de un desafío, como lo manda el navegador: { carrera, materia, version, desafio (su número),
 * fecha, salida (la salida de la prueba, opcional) }. null si no tiene la forma esperada.
 */
function leerPrueba(o: unknown): Prueba | null {
  if (!o || typeof o !== "object" || Array.isArray(o)) return null;
  const { carrera, materia, version, desafio, fecha, salida } = o as Record<string, unknown>;
  if (typeof carrera !== "string" || !RE_CARRERA.test(carrera) || typeof materia !== "string" || !RE_ID.test(materia)) return null;
  if (typeof version !== "string" || !RE_VERSION.test(version) || !Number.isInteger(desafio) || (desafio as number) < 1 || (desafio as number) > 99) return null;
  if (salida !== undefined && (typeof salida !== "string" || salida.length > MAX_SALIDA)) return null;
  const cuando = leerFecha(fecha);
  if (!cuando) return null;
  return { carrera, materia, version, desafio: desafio as number, fecha: cuando, salida: (salida as string | undefined) ?? "" };
}

type RespuestasVf = { carrera: string; materia: string; version: string; id: string; fecha: string; repaso: boolean; respuestas: Record<string, string> };

/**
 * Las respuestas de un intento o de un repaso del verdadero o falso, como las manda el navegador: { carrera, materia,
 * version, id, fecha, repaso, respuestas: { id de la afirmación: "bien" | "mal" | "no-se" } }. null si no tiene la forma
 * esperada.
 */
function leerRespuestasVf(o: unknown): RespuestasVf | null {
  if (!o || typeof o !== "object" || Array.isArray(o)) return null;
  const { carrera, materia, version, id, fecha, repaso, respuestas } = o as Record<string, unknown>;
  if (typeof carrera !== "string" || !RE_CARRERA.test(carrera) || typeof materia !== "string" || !RE_ID.test(materia)) return null;
  if (typeof version !== "string" || !RE_VERSION.test(version) || typeof id !== "string" || !RE_ID_INTENTO.test(id)) return null;
  if (repaso !== undefined && typeof repaso !== "boolean") return null;
  if (!respuestas || typeof respuestas !== "object" || Array.isArray(respuestas)) return null;
  const pares = Object.entries(respuestas as Record<string, unknown>);
  if (!pares.length || pares.length > MAX_AFIRMACIONES || !pares.every(([k, v]) => RE_ID.test(k) && typeof v === "string" && RESULTADOS_VF.includes(v))) return null;
  const cuando = leerFecha(fecha);
  if (!cuando) return null;
  return { carrera, materia, version, id, fecha: cuando, repaso: repaso === true, respuestas: respuestas as Record<string, string> };
}

// Cuándo se completó un paso, si lo manda el sitio (un paso hecho en el navegador antes de entrar). No puede ser de antes
// de que existiera GUFA ni del futuro: se acepta hasta un día adelante, por relojes corridos, y se guarda como ahora.
const FECHA_MINIMA = Date.parse("2024-01-01T00:00:00Z");
const DIAS_ACTIVIDAD = 400;

/** La fecha de un paso: ISO 8601, null (no se sabe) o false (no sirve). */
function leerFecha(v: unknown): string | null | false {
  if (v === null) return null;
  if (typeof v !== "string" || v.length > 40) return false;
  const ms = Date.parse(v);
  if (!Number.isFinite(ms) || ms < FECHA_MINIMA || ms > Date.now() + 86_400_000) return false;
  return new Date(Math.min(ms, Date.now())).toISOString();
}

// La cuenta no tiene el mail: se la encuentra por su huella y se la muestra por su nombre (api/src/nombres.ts).
type Alumno = { id: string; nombre: string };
type Env = { Variables: { alumno: Alumno } };

export interface Deps {
  db: Db;
  mailer: Mailer;
  config: Config;
  log?: (s: string) => void;
  /** Para hablar con Turnstile. Los tests pasan uno falso. */
  fetch?: typeof fetch;
  /**
   * Corre algo después de responder (el mail de entrada). Por defecto, en Workers con waitUntil y en Node sin esperar.
   * Los tests juntan las promesas para esperarlas.
   */
  segundoPlano?: (c: Context, tarea: Promise<unknown>) => void;
}

const enSegundoPlano = (c: Context, tarea: Promise<unknown>) => {
  try {
    c.executionCtx.waitUntil(tarea);
  } catch {
    // Node no tiene executionCtx: la promesa sigue sola.
  }
};

export function crearApp({ db, mailer, config, log = console.log, fetch: buscar = fetch, segundoPlano = enSegundoPlano }: Deps) {
  if (!config.secretoMail) throw new Error("Falta EMAIL_HASH_SECRET: la clave de las huellas de mail (ver .env.example)");
  const app = new Hono<Env>().basePath("/api");
  const origenSitio = new URL(config.siteUrl).origin;

  // Protección CSRF: todo lo que cambia algo pide JSON (fuerza preflight si viene de otro origen)
  // y, si el navegador manda Origin, tiene que ser el del sitio.
  app.use("*", async (c, next) => {
    if (c.req.method !== "GET" && c.req.method !== "HEAD") {
      const origen = c.req.header("origin");
      if (origen && origen !== origenSitio) return c.json({ error: "origen no permitido" }, 403);
      if (c.req.method !== "DELETE" && !c.req.header("content-type")?.startsWith("application/json")) {
        return c.json({ error: "se espera JSON" }, 415);
      }
    }
    await next();
  });

  app.onError((err, c) => {
    log(`[error] ${c.req.method} ${c.req.path}: ${err.stack ?? err}`);
    return c.json({ error: "error interno" }, 500);
  });

  const cuerpo = async (c: Context): Promise<Record<string, unknown> | null> => {
    try {
      const b = await c.req.json();
      return b && typeof b === "object" && !Array.isArray(b) ? b : null;
    } catch {
      return null;
    }
  };

  const ponerCookie = (c: Context, valor: string) =>
    setCookie(c, COOKIE, valor, {
      httpOnly: true,
      secure: config.cookieSegura,
      sameSite: "Lax",
      path: "/",
      maxAge: config.diasSesion * 86400,
    });

  // Sesión: si hay cookie válida, deja al alumno en el contexto.
  const conSesion = async (c: Context<Env>, next: () => Promise<void>) => {
    const token = getCookie(c, COOKIE);
    if (!token) return c.json({ error: "no hay sesión" }, 401);
    const filas = await db.query<Alumno>(
      `select a.id::text as id, a.nombre from sesiones s join alumnos a on a.id = s.alumno_id
       where s.token_hash = $1 and s.expira > now()`,
      [await sha256(token)],
    );
    if (!filas[0]) {
      deleteCookie(c, COOKIE, { path: "/" });
      return c.json({ error: "la sesión venció" }, 401);
    }
    c.set("alumno", filas[0]);
    await next();
  };

  app.get("/salud", async (c) => {
    await db.query("select 1");
    return c.json({ ok: true });
  });

  // 0. Lo que necesita el formulario de entrada: la hora en que se cargó, firmada, y la clave de Turnstile si hay.
  app.get("/auth/formulario", async (c) => {
    c.header("cache-control", "no-store");
    return c.json({
      formulario: await firmarFormulario(config.secretoFormulario),
      segundos: config.segundosFormulario,
      turnstile: config.turnstile?.clave ?? null,
    });
  });

  // 1. Pedir el link. La respuesta no depende de que el mail tenga cuenta o esté habilitado: lo que se responde sale
  // solo de lo que mandó quien pide (el formulario, la trampa, Turnstile) y de cuántos pedidos hizo. El mail se manda
  // después de responder, así tampoco el tiempo de respuesta delata nada.
  app.post("/auth/link", async (c) => {
    const b = await cuerpo(c);
    const email = typeof b?.email === "string" ? normalizarMail(b.email) : "";
    if (!RE_MAIL.test(email) || email.length > 254) return c.json({ error: "mail inválido", codigo: "mail" }, 400);
    const respuesta = { ok: true, mensaje: "Si el mail está habilitado, te llega un link para entrar." };

    // Campo trampa: una persona no lo ve, un bot que llena todo sí. Se le responde como si nada y no se guarda nada.
    if (b?.web !== undefined && b.web !== "") {
      log(`[auth] pedido con el campo trampa lleno`);
      return c.json(respuesta);
    }

    const formulario = await revisarFormulario(b?.formulario, config.secretoFormulario, config.segundosFormulario);
    if (formulario === "formulario") {
      return c.json({ error: "El formulario venció. Recargá la página y probá de nuevo.", codigo: "formulario" }, 400);
    }
    if (formulario === "rapido") return c.json({ error: "Esperá unos segundos y probá de nuevo.", codigo: "rapido" }, 400);

    const ventana = ventanaDe(config.minutosLimite);
    const ip = ipDelPedido(c);
    // Las claves de los contadores son HMAC con la clave de las huellas: un sha256 solo de la IP o del mail se adivina
    // probando, y así no se puede.
    if ((await contarPedido(db, `ip:${await hmac(config.secretoMail, `ip:${ip}`)}`, ventana)) > config.maxPorIp) {
      return c.json({ error: "Hubo demasiados pedidos desde tu conexión. Probá más tarde.", codigo: "limite-ip" }, 429);
    }

    if (config.turnstile && !(await verificarTurnstile(config.turnstile.secreto, b?.turnstile, ip, buscar, log))) {
      return c.json({ error: "No se pudo comprobar que no sos un robot. Probá de nuevo.", codigo: "turnstile" }, 400);
    }

    // Se cuenta antes de mirar si el mail está habilitado, así el límite vale igual para todos los mails.
    const huella = await huellaDeMail(config.secretoMail, email);
    if ((await contarPedido(db, `mail:${huella}`, ventana)) > config.maxPorMail) {
      return c.json({ error: "Ya se pidieron varios links para este mail. Probá más tarde.", codigo: "limite-mail" }, 429);
    }

    const habilitado = !config.mailsPermitidos.length || config.mailsPermitidos.includes(email);
    if (!habilitado) log(`[auth] pedido de link para un mail no habilitado`);
    segundoPlano(c, despuesDePedir(habilitado ? { email, huella } : null, ventana));
    return c.json(respuesta);
  });

  // Lo que sigue al pedido, ya respondido: limpiar lo vencido y, si el mail está habilitado, crear el link y mandarlo.
  // El link se guarda con la huella; el mail se usa solo para mandarlo, al que escribió la persona, y no queda en ningún
  // lado.
  const despuesDePedir = async (para: { email: string; huella: string } | null, ventana: number) => {
    try {
      await db.query(`delete from tokens_login where expira < now() - interval '1 day'`);
      await db.query(`delete from sesiones where expira < now()`);
      await db.query(`delete from limites_login where ventana < $1`, [ventana]);
      if (!para) return;
      const token = tokenAleatorio();
      await db.query(
        `insert into tokens_login (token_hash, huella, expira) values ($1, $2, now() + make_interval(mins => $3))`,
        [await sha256(token), para.huella, config.minutosLink],
      );
      const link = `${config.siteUrl}/entrar/?token=${token}`;
      await mailer.enviar(mailDeEntrada(para.email, link, config.minutosLink));
    } catch (e) {
      log(`[error] no se pudo mandar el link de entrada: ${(e as Error).stack ?? e}`);
    }
  };

  // 2. Canjear el link por una sesión. Es un POST (no un GET al abrir el mail)
  // para que los antivirus de correo que abren links no gasten el token.
  app.post("/auth/verificar", async (c) => {
    const b = await cuerpo(c);
    const token = typeof b?.token === "string" ? b.token : "";
    if (!token || token.length > 100) return c.json({ error: "link inválido" }, 400);
    const usados = await db.query<{ huella: string }>(
      `update tokens_login set usado = now()
       where token_hash = $1 and usado is null and expira > now()
       returning huella`,
      [await sha256(token)],
    );
    if (!usados[0]) return c.json({ error: "El link no sirve: ya se usó o venció. Pedí otro." }, 400);
    const { huella } = usados[0];
    // Al entrar, los otros links pendientes de ese mail dejan de servir.
    await db.query(`update tokens_login set usado = now() where huella = $1 and usado is null`, [huella]);
    const alumno = await cuentaDe(huella);
    const sesion = tokenAleatorio();
    await db.query(
      `insert into sesiones (token_hash, alumno_id, expira) values ($1, $2, now() + make_interval(days => $3))`,
      [await sha256(sesion), alumno.id, config.diasSesion],
    );
    ponerCookie(c, sesion);
    return c.json({ ok: true, nombre: alumno.nombre });
  });

  // La cuenta de esa huella o, la primera vez, una nueva con un nombre al azar. Si el nombre ya es de otra cuenta, prueba
  // otro (con número después de unos intentos, api/src/nombres.ts).
  const cuentaDe = async (huella: string): Promise<Alumno> => {
    for (let intento = 0; intento < 20; intento++) {
      const [nueva] = await db.query<Alumno>(
        `insert into alumnos (huella, nombre) values ($1, $2) on conflict do nothing returning id::text as id, nombre`,
        [huella, nombreAlAzar(intento)],
      );
      if (nueva) return nueva;
      const [existente] = await db.query<Alumno>(`select id::text as id, nombre from alumnos where huella = $1`, [huella]);
      if (existente) return existente;
    }
    throw new Error("no se encontró un nombre libre");
  };

  app.post("/auth/salir", async (c) => {
    const token = getCookie(c, COOKIE);
    if (token) await db.query(`delete from sesiones where token_hash = $1`, [await sha256(token)]);
    deleteCookie(c, COOKIE, { path: "/" });
    return c.json({ ok: true });
  });

  app.get("/yo", conSesion, async (c) => {
    const a = c.get("alumno");
    const [fila] = await db.query<{ alta: string }>(`select alta from alumnos where id = $1`, [a.id]);
    return c.json({ nombre: a.nombre, alta: fila.alta });
  });

  // Otro nombre al azar, si no le gusta el que le tocó. No lo elige: sale de las mismas listas.
  app.post("/nombre", conSesion, async (c) => {
    const a = c.get("alumno");
    for (let intento = 0; intento < 20; intento++) {
      const nombre = nombreAlAzar(intento);
      if (nombre === a.nombre) continue;
      const [fila] = await db.query<{ nombre: string }>(
        `update alumnos set nombre = $2 where id = $1 and not exists (select 1 from alumnos where nombre = $2) returning nombre`,
        [a.id, nombre],
      ).catch((e) => {
        // Otra cuenta tomó el mismo nombre al mismo tiempo: se prueba otro.
        if ((e as { code?: string }).code === "23505") return [];
        throw e;
      });
      if (fila) return c.json({ nombre: fila.nombre });
    }
    return c.json({ error: "No se pudo elegir otro nombre. Probá de nuevo." }, 503);
  });

  // Progreso de una clase (?carrera=&clase=), o el resumen por clase: de una carrera (?carrera=) o de todas.
  app.get("/progreso", conSesion, async (c) => {
    const a = c.get("alumno");
    const carrera = c.req.query("carrera");
    const clase = c.req.query("clase");
    if (carrera !== undefined && !RE_CARRERA.test(carrera)) return c.json({ error: "carrera inválida" }, 400);
    if (!clase) {
      const filas = await db.query<{ carrera: string; clase: string; pasos: number; ultimo: string }>(
        `select carrera, clase, count(*)::int as pasos, max(completado) as ultimo from pasos
         where alumno_id = $1 and ($2::text is null or carrera = $2) group by carrera, clase order by carrera, clase`,
        [a.id, carrera ?? null],
      );
      return c.json({ clases: filas });
    }
    if (!carrera) return c.json({ error: "falta la carrera" }, 400);
    if (!RE_CLASE_AUTOEVALUACION.test(clase)) return c.json({ error: "clase inválida" }, 400);
    const [pasos, entregas, autoevaluaciones] = await Promise.all([
      db.query(`select paso, version, completado from pasos where alumno_id = $1 and carrera = $2 and clase = $3`, [a.id, carrera, clase]),
      db.query(
        `select distinct on (paso) paso, version, contenido, creada from entregas
         where alumno_id = $1 and carrera = $2 and clase = $3 order by paso, creada desc, id desc`,
        [a.id, carrera, clase],
      ),
      db.query(
        `select pregunta, version, respuesta, correcta, creada from autoevaluaciones where alumno_id = $1 and carrera = $2 and clase = $3`,
        [a.id, carrera, clase],
      ),
    ]);
    return c.json({ carrera, clase, pasos, entregas, autoevaluaciones });
  });

  const leerRef = (b: Record<string, unknown> | null, campo: "paso" | "pregunta") => {
    const carrera = b?.carrera, clase = b?.clase, id = b?.[campo], version = b?.version;
    if (typeof carrera !== "string" || !RE_CARRERA.test(carrera)) return null;
    if (typeof clase !== "string" || !(campo === "pregunta" ? RE_CLASE_AUTOEVALUACION : RE_CLASE).test(clase)) return null;
    if (typeof id !== "string" || !RE_ID.test(id)) return null;
    if (typeof version !== "string" || !RE_VERSION.test(version)) return null;
    return { carrera, clase, id, version };
  };

  // Completar un paso. Sin "completado", se completó ahora. Con "completado" (una fecha, o null si no se sabe), es un paso
  // que se hizo antes en el navegador y se sube a la cuenta. Si el paso ya estaba, conserva la fecha en que se completó
  // primero (o toma esta, si no tenía).
  app.post("/pasos", conSesion, async (c) => {
    const b = await cuerpo(c);
    const ref = leerRef(b, "paso");
    const completado = b?.completado === undefined ? new Date().toISOString() : leerFecha(b.completado);
    if (!ref || completado === false) return c.json({ error: "se espera {carrera, clase, paso, version, completado?}" }, 400);
    await db.query(
      `insert into pasos (alumno_id, carrera, clase, paso, version, completado) values ($1, $2, $3, $4, $5, $6)
       on conflict (alumno_id, carrera, clase, paso) do update
       set version = excluded.version, completado = coalesce(pasos.completado, excluded.completado)`,
      [c.get("alumno").id, ref.carrera, ref.clase, ref.id, ref.version, completado],
    );
    return c.json({ ok: true });
  });

  app.post("/entregas", conSesion, async (c) => {
    const b = await cuerpo(c);
    const ref = leerRef(b, "paso");
    const contenido = b?.contenido;
    if (!ref || typeof contenido !== "string") return c.json({ error: "se espera {carrera, clase, paso, version, contenido}" }, 400);
    if (!contenido.trim()) return c.json({ error: "la entrega está vacía" }, 400);
    if (contenido.length > MAX_ENTREGA) return c.json({ error: `la entrega supera ${MAX_ENTREGA} caracteres` }, 413);
    await db.query(
      `insert into entregas (alumno_id, carrera, clase, paso, version, contenido) values ($1, $2, $3, $4, $5, $6)`,
      [c.get("alumno").id, ref.carrera, ref.clase, ref.id, ref.version, contenido],
    );
    return c.json({ ok: true });
  });

  app.post("/autoevaluaciones", conSesion, async (c) => {
    const b = await cuerpo(c);
    const ref = leerRef(b, "pregunta");
    const respuesta = b?.respuesta;
    const correcta = b?.correcta;
    if (!ref || typeof respuesta !== "string" || !respuesta.trim() || respuesta.length > 10_000) {
      return c.json({ error: "se espera {carrera, clase, pregunta, version, respuesta, correcta}" }, 400);
    }
    if (correcta !== null && correcta !== undefined && typeof correcta !== "boolean") {
      return c.json({ error: "correcta es true, false o null" }, 400);
    }
    await db.query(
      `insert into autoevaluaciones (alumno_id, carrera, clase, pregunta, version, respuesta, correcta) values ($1, $2, $3, $4, $5, $6, $7)
       on conflict (alumno_id, carrera, clase, pregunta) do update
       set version = excluded.version, respuesta = excluded.respuesta, correcta = excluded.correcta, creada = now()`,
      [c.get("alumno").id, ref.carrera, ref.clase, ref.id, ref.version, respuesta, correcta ?? null],
    );
    return c.json({ ok: true });
  });

  // Al entrar, el avance que quedó en el navegador (de cuando estudió sin cuenta) se suma a la cuenta.
  // Cuerpo: { clases: [{ carrera, clase, version, completos: [paso], fechas: { paso: ISO }, entregas: { paso: texto },
  // autoev: { pregunta: { respuesta, correcta } } }] }. fechas dice cuándo se completó cada paso; un paso sin fecha (de
  // cuando el navegador no la guardaba) entra sin fecha: cuenta para el avance pero no aparece en la tira de días.
  // No pisa nada: lo que la cuenta ya tiene (un paso, la respuesta a una pregunta, alguna entrega de ese paso) queda como
  // está y solo se agrega lo que falta; lo único que completa es la fecha de un paso que la cuenta tiene sin fecha. Por
  // eso se puede mandar las veces que haga falta: la segunda vez no agrega nada.
  // La evaluación de una materia también viaja: una «clase» <materia>/evaluacion con solo autoev (el verdadero o falso:
  // verdadero-falso y verdadero-falso-aprobado), e intentos: [{ carrera, materia, version, id, caso, fecha, casillas,
  // confianza }], los de la lista (ver POST /intentos), que tampoco se pisan ni se duplican. Y desafios: [{ carrera,
  // materia, version, desafio, fecha, salida }], las pruebas de los desafíos que marcó como pasadas (ver POST /desafios):
  // si la cuenta ya tiene ese desafío, queda como está. Y respuestasVf: [{ carrera, materia, version, id, fecha, repaso,
  // respuestas }], las del verdadero o falso y sus repasos (ver POST /respuestas-vf), que no se duplican.
  // Lo que no tiene la forma esperada se saltea y se cuenta en "ignorados", para no perder lo demás.
  app.post("/progreso/fusionar", conSesion, async (c) => {
    const b = await cuerpo(c);
    if (!Array.isArray(b?.clases)) return c.json({ error: "se espera {clases: [...]}" }, 400);
    if (b.clases.length > MAX_CLASES_FUSION) return c.json({ error: `son más de ${MAX_CLASES_FUSION} clases` }, 413);
    if (b.intentos !== undefined && !Array.isArray(b.intentos)) return c.json({ error: "intentos es una lista" }, 400);
    const intentosRecibidos = (b.intentos ?? []) as unknown[];
    if (intentosRecibidos.length > MAX_INTENTOS_FUSION) return c.json({ error: `son más de ${MAX_INTENTOS_FUSION} intentos` }, 413);
    if (b.desafios !== undefined && !Array.isArray(b.desafios)) return c.json({ error: "desafios es una lista" }, 400);
    const desafiosRecibidos = (b.desafios ?? []) as unknown[];
    if (desafiosRecibidos.length > MAX_DESAFIOS_FUSION) return c.json({ error: `son más de ${MAX_DESAFIOS_FUSION} desafíos` }, 413);
    if (b.respuestasVf !== undefined && !Array.isArray(b.respuestasVf)) return c.json({ error: "respuestasVf es una lista" }, 400);
    const respuestasRecibidas = (b.respuestasVf ?? []) as unknown[];
    if (respuestasRecibidas.length > MAX_RESPUESTAS_VF_FUSION) return c.json({ error: `son más de ${MAX_RESPUESTAS_VF_FUSION} respuestas del verdadero o falso` }, 413);
    const pasos: [string[], string[], string[], string[], (string | null)[]] = [[], [], [], [], []]; // carrera, clase, paso, version, completado
    const entregas: string[][] = [[], [], [], [], []]; // carrera, clase, paso, version, contenido
    const autoev: [string[], string[], string[], string[], string[], (boolean | null)[]] = [[], [], [], [], [], []];
    const vistos = new Set<string>();
    let ignorados = 0;
    const una = (clave: string) => (vistos.has(clave) ? false : (vistos.add(clave), true));
    for (const x of b.clases as unknown[]) {
      const o = x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {};
      const { carrera, clase, version } = o;
      if (typeof carrera !== "string" || !RE_CARRERA.test(carrera) || typeof clase !== "string" || !RE_CLASE_AUTOEVALUACION.test(clase) || typeof version !== "string" || !RE_VERSION.test(version)) {
        ignorados++;
        continue;
      }
      // La evaluación de una materia (<materia>/evaluacion) no es una clase: trae solo el verdadero o falso.
      const esEvaluacion = !RE_CLASE.test(clase);
      if (esEvaluacion) {
        ignorados += (Array.isArray(o.completos) ? o.completos.length : 0) + (o.entregas && typeof o.entregas === "object" ? Object.keys(o.entregas).length : 0);
        o.completos = [];
        o.entregas = {};
      }
      const fechas = o.fechas && typeof o.fechas === "object" && !Array.isArray(o.fechas) ? (o.fechas as Record<string, unknown>) : {};
      for (const paso of Array.isArray(o.completos) ? o.completos : []) {
        if (typeof paso !== "string" || !RE_ID.test(paso)) ignorados++;
        else if (una(`p ${carrera} ${clase} ${paso}`)) {
          const fecha = Object.hasOwn(fechas, paso) ? leerFecha(fechas[paso]) : null;
          // Una fecha que no sirve no hace perder el paso: entra sin fecha.
          if (fecha === false) ignorados++;
          [carrera, clase, paso, version].forEach((v, i) => pasos[i].push(v));
          pasos[4].push(fecha || null);
        }
      }
      const textos = o.entregas && typeof o.entregas === "object" ? Object.entries(o.entregas as Record<string, unknown>) : [];
      for (const [paso, contenido] of textos) {
        if (!RE_ID.test(paso) || typeof contenido !== "string" || !contenido.trim() || contenido.length > MAX_ENTREGA) ignorados++;
        else if (una(`e ${carrera} ${clase} ${paso}`)) [carrera, clase, paso, version, contenido].forEach((v, i) => entregas[i].push(v));
      }
      const respuestas = o.autoev && typeof o.autoev === "object" ? Object.entries(o.autoev as Record<string, unknown>) : [];
      for (const [pregunta, r] of respuestas) {
        const { respuesta, correcta } = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
        const valida = typeof respuesta === "string" && respuesta.trim() && respuesta.length <= 10_000 && (correcta === null || correcta === undefined || typeof correcta === "boolean");
        if (!RE_ID.test(pregunta) || !valida || (esEvaluacion && !PREGUNTAS_VF.includes(pregunta))) ignorados++;
        else if (una(`a ${carrera} ${clase} ${pregunta}`)) {
          [carrera, clase, pregunta, version, respuesta as string].forEach((v, i) => (autoev[i] as string[]).push(v));
          autoev[5].push((correcta as boolean | undefined) ?? null);
        }
      }
    }
    const intentos: Intento[] = [];
    for (const x of intentosRecibidos) {
      const i = leerIntento(x);
      if (!i) ignorados++;
      else if (una(`i ${i.carrera} ${i.materia} ${i.id}`)) intentos.push(i);
    }
    const pruebas: Prueba[] = [];
    for (const x of desafiosRecibidos) {
      const d = leerPrueba(x);
      if (!d) ignorados++;
      else if (una(`d ${d.carrera} ${d.materia} ${d.desafio}`)) pruebas.push(d);
    }
    const respuestasVf: RespuestasVf[] = [];
    for (const x of respuestasRecibidas) {
      const r = leerRespuestasVf(x);
      if (!r) ignorados++;
      else if (una(`r ${r.carrera} ${r.materia} ${r.id}`)) respuestasVf.push(r);
    }
    const id = c.get("alumno").id;
    const [p, e, a, n, d, rv] = await Promise.all([
      pasos[0].length
        ? db.query<{ nuevo: boolean }>(
            `insert into pasos (alumno_id, carrera, clase, paso, version, completado)
             select $1, * from unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::timestamptz[])
             on conflict (alumno_id, carrera, clase, paso) do update set completado = excluded.completado
             where pasos.completado is null and excluded.completado is not null
             returning (xmax = 0) as nuevo`,
            [id, ...pasos],
          )
        : [],
      entregas[0].length
        ? db.query(
            `insert into entregas (alumno_id, carrera, clase, paso, version, contenido)
             select $1, u.* from unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::text[]) as u (carrera, clase, paso, version, contenido)
             where not exists (select 1 from entregas e where e.alumno_id = $1 and e.carrera = u.carrera and e.clase = u.clase and e.paso = u.paso)
             returning paso`,
            [id, ...entregas],
          )
        : [],
      autoev[0].length
        ? db.query(
            `insert into autoevaluaciones (alumno_id, carrera, clase, pregunta, version, respuesta, correcta)
             select $1, * from unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::boolean[])
             on conflict do nothing returning pregunta`,
            [id, ...autoev],
          )
        : [],
      guardarIntentos(id, intentos),
      guardarPruebas(id, pruebas, false),
      guardarRespuestasVf(id, respuestasVf),
    ]);
    // nuevo es false en las filas que ya estaban y solo ganaron su fecha.
    const nuevos = p.filter((f) => f.nuevo).length;
    return c.json({ ok: true, agregados: { pasos: nuevos, fechas: p.length - nuevos, entregas: e.length, autoevaluaciones: a.length, intentos: n, desafios: d, respuestasVf: rv }, ignorados });
  });

  // Cuándo completó cada paso en los últimos 400 días, para la tira de actividad de Mi avance (el navegador los agrupa por
  // día en su zona horaria). sinFecha: cuántos pasos de la cuenta no tienen fecha conocida.
  app.get("/progreso/actividad", conSesion, async (c) => {
    const id = c.get("alumno").id;
    const [filas, [{ n }]] = await Promise.all([
      db.query<{ completado: string | Date }>(
        `select completado from pasos where alumno_id = $1 and completado > now() - make_interval(days => $2) order by completado`,
        [id, DIAS_ACTIVIDAD],
      ),
      db.query<{ n: number }>(`select count(*)::int as n from pasos where alumno_id = $1 and completado is null`, [id]),
    ]);
    return c.json({ fechas: filas.map((f) => new Date(f.completado).toISOString()), sinFecha: n });
  });

  // Guarda intentos de la lista sin pisar ninguno: el id del navegador hace que repetir el mismo no lo duplique.
  // Devuelve cuántos agregó.
  const guardarIntentos = async (alumno: string, intentos: Intento[]): Promise<number> => {
    if (!intentos.length) return 0;
    const col = <K extends keyof Intento>(k: K) => intentos.map((i) => i[k]);
    const filas = await db.query(
      `insert into intentos_lista (alumno_id, carrera, materia, id, caso, version, fecha, casillas, confianza)
       select $1, u.carrera, u.materia, u.id, u.caso, u.version, u.fecha, u.casillas::jsonb, u.confianza::jsonb
       from unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::timestamptz[], $8::text[], $9::text[])
         as u (carrera, materia, id, caso, version, fecha, casillas, confianza)
       on conflict do nothing returning id`,
      [alumno, col("carrera"), col("materia"), col("id"), col("caso"), col("version"), col("fecha"), intentos.map((i) => JSON.stringify(i.casillas)), intentos.map((i) => JSON.stringify(i.confianza))],
    );
    return filas.length;
  };

  // Guarda respuestas del verdadero o falso sin pisar ninguna: el id del navegador hace que repetirlas no las duplique.
  // Devuelve cuántas agregó.
  const guardarRespuestasVf = async (alumno: string, rs: RespuestasVf[]): Promise<number> => {
    if (!rs.length) return 0;
    const col = <K extends keyof RespuestasVf>(k: K) => rs.map((r) => r[k]);
    const filas = await db.query(
      `insert into respuestas_vf (alumno_id, carrera, materia, id, version, fecha, repaso, respuestas)
       select $1, u.carrera, u.materia, u.id, u.version, u.fecha, u.repaso, u.respuestas::jsonb
       from unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::timestamptz[], $7::boolean[], $8::text[])
         as u (carrera, materia, id, version, fecha, repaso, respuestas)
       on conflict do nothing returning id`,
      [alumno, col("carrera"), col("materia"), col("id"), col("version"), col("fecha"), col("repaso"), rs.map((r) => JSON.stringify(r.respuestas))],
    );
    return filas.length;
  };

  // Guarda las pruebas de desafíos pasadas. pisar: si la cuenta ya tiene el desafío, le pone la fecha y la salida nuevas
  // (cuando quien estudia lo marca de nuevo); si no, lo deja como está (al fusionar lo del navegador). Devuelve cuántas
  // agregó o cambió.
  const guardarPruebas = async (alumno: string, pruebas: Prueba[], pisar: boolean): Promise<number> => {
    if (!pruebas.length) return 0;
    const col = <K extends keyof Prueba>(k: K) => pruebas.map((x) => x[k]);
    const filas = await db.query(
      `insert into pruebas_desafios (alumno_id, carrera, materia, desafio, version, fecha, salida)
       select $1, * from unnest($2::text[], $3::text[], $4::smallint[], $5::text[], $6::timestamptz[], $7::text[])
       on conflict (alumno_id, carrera, materia, desafio) do ${pisar ? "update set version = excluded.version, fecha = excluded.fecha, salida = excluded.salida" : "nothing"}
       returning desafio`,
      [alumno, col("carrera"), col("materia"), col("desafio"), col("version"), col("fecha"), col("salida")],
    );
    return filas.length;
  };

  // Que pasó las pruebas de un desafío: { carrera, materia, version, desafio, fecha, salida }. Las corre en su máquina; el
  // sitio no las corre ni las comprueba. Marcarlo de nuevo cambia la fecha y la salida.
  app.post("/desafios", conSesion, async (c) => {
    const d = leerPrueba(await cuerpo(c));
    if (!d) return c.json({ error: `se espera {carrera, materia, version, desafio: 1..99, fecha, salida: hasta ${MAX_SALIDA} caracteres}` }, 400);
    await guardarPruebas(c.get("alumno").id, [d], true);
    return c.json({ ok: true });
  });

  // Desmarcar un desafío: ?carrera=…&materia=…&desafio=N.
  app.delete("/desafios", conSesion, async (c) => {
    const { carrera, materia, desafio } = c.req.query();
    const n = Number(desafio);
    if (!carrera || !RE_CARRERA.test(carrera) || !materia || !RE_ID.test(materia) || !Number.isInteger(n) || n < 1 || n > 99) {
      return c.json({ error: "se espera ?carrera=…&materia=…&desafio=1..99" }, 400);
    }
    await db.query(`delete from pruebas_desafios where alumno_id = $1 and carrera = $2 and materia = $3 and desafio = $4`, [c.get("alumno").id, carrera, materia, n]);
    return c.json({ ok: true });
  });

  // Las respuestas de un intento o un repaso del verdadero o falso: { carrera, materia, version, id, fecha, repaso,
  // respuestas: { afirmación: "bien" | "mal" | "no-se" } }. Mi avance arma con ellas la cola de repaso por criterio.
  app.post("/respuestas-vf", conSesion, async (c) => {
    const r = leerRespuestasVf(await cuerpo(c));
    if (!r) return c.json({ error: `se espera {carrera, materia, version, id, fecha, repaso, respuestas: {afirmación: bien | mal | no-se}} con hasta ${MAX_AFIRMACIONES} afirmaciones` }, 400);
    const n = await guardarRespuestasVf(c.get("alumno").id, [r]);
    return c.json({ ok: true, nuevo: n > 0 });
  });

  // Un intento de la lista de una materia: { carrera, materia, version, id, caso, fecha, casillas, confianza }.
  app.post("/intentos", conSesion, async (c) => {
    const i = leerIntento(await cuerpo(c));
    if (!i) return c.json({ error: "se espera {carrera, materia, version, id, caso, fecha, casillas: {número: frase}, confianza: [1..5 o null]}" }, 400);
    const n = await guardarIntentos(c.get("alumno").id, [i]);
    return c.json({ ok: true, nuevo: n > 0 });
  });

  // Lo de la evaluación de cada materia que Mi avance necesita para la regla de «aprobada para vos»: en qué materias
  // aprobó el verdadero o falso, todos los intentos de la lista y las pruebas de los desafíos que marcó como pasadas. Y,
  // para la cola de repaso, las respuestas del verdadero o falso de los últimos 400 días.
  app.get("/evaluaciones", conSesion, async (c) => {
    const id = c.get("alumno").id;
    const [vf, intentos, desafios, respuestasVf] = await Promise.all([
      db.query<{ carrera: string; materia: string }>(
        `select distinct carrera, split_part(clase, '/', 1) as materia from autoevaluaciones
         where alumno_id = $1 and clase like '%/evaluacion' and pregunta = any($2::text[]) and correcta order by carrera, materia`,
        [id, PREGUNTAS_VF],
      ),
      db.query<{ fecha: string | Date }>(
        `select carrera, materia, id, caso, version, fecha, casillas, confianza from intentos_lista where alumno_id = $1 order by carrera, materia, fecha`,
        [id],
      ),
      db.query<{ fecha: string | Date }>(
        `select carrera, materia, desafio, version, fecha, salida from pruebas_desafios where alumno_id = $1 order by carrera, materia, desafio`,
        [id],
      ),
      db.query<{ fecha: string | Date }>(
        `select carrera, materia, id, version, fecha, repaso, respuestas from respuestas_vf
         where alumno_id = $1 and fecha > now() - make_interval(days => $2) order by carrera, materia, fecha`,
        [id, DIAS_ACTIVIDAD],
      ),
    ]);
    const iso = <T extends { fecha: string | Date }>(x: T) => ({ ...x, fecha: new Date(x.fecha).toISOString() });
    return c.json({ verdaderoFalso: vf, intentos: intentos.map(iso), desafios: desafios.map(iso), respuestasVf: respuestasVf.map(iso) });
  });

  // Métricas sin mirar personas (docs/metricas.md). El navegador manda, al salir de cada página, lo que pasó en ella:
  // { eventos: [[tipo, clave, valor?], …] }. Se suma uno a cada total de la semana. No se mira la sesión (el sitio lo
  // manda sin cookies) y no se guarda nada de quien lo manda: ni IP, ni navegador, ni hora.
  // Frenos, sin mirar quién pide: como mucho 50 eventos por pedido, cada uno cuenta una vez, solo formas conocidas, y un
  // tope de pedidos por minuto para todo el sitio (config.maxMetricasPorMinuto); pasado el tope, se descartan callados.
  const SEMANA = `date_trunc('week', now() at time zone 'UTC')::date`;
  app.post("/metricas", async (c) => {
    const eventos = leerEventos(await cuerpo(c));
    if (!eventos) return c.json({ error: "se espera {eventos: [[tipo, clave, valor], …]}" }, 400);
    if (!eventos.length) return c.body(null, 204);
    const minuto = ventanaDe(1);
    const n = await contarPedido(db, "met", minuto);
    if (n > config.maxMetricasPorMinuto) return c.body(null, 204);
    await db.query(
      `insert into metricas (semana, tipo, clave, valor, n)
       select ${SEMANA}, t, k, v, 1 from unnest($1::text[], $2::text[], $3::text[]) as e(t, k, v)
       on conflict (semana, tipo, clave, valor) do update set n = metricas.n + 1`,
      [eventos.map((e) => e.tipo), eventos.map((e) => e.clave), eventos.map((e) => e.valor)],
    );
    // Una vez por minuto, lo viejo: las semanas de hace más de 13 meses y los minutos ya pasados del tope.
    if (n === 1) {
      segundoPlano(
        c,
        Promise.all([
          db.query(`delete from metricas where semana < (now() - interval '13 months')::date`),
          db.query(`delete from limites_login where clave = 'met' and ventana < $1`, [minuto]),
        ]).catch((e) => log(`[error] no se pudieron borrar métricas viejas: ${(e as Error).message}`)),
      );
    }
    return c.body(null, 204);
  });

  // Los totales de una semana ya terminada (?semana=<lunes>, por defecto la última), para la página pública /metricas/.
  // La semana en curso no se muestra: verla crecer día a día diría qué se hizo cada día. Cada total se publica corrido
  // por un número secreto de 0 a 9 y redondeado a decenas, y por debajo de 20 sale "<20" (ver publicable() en
  // metricas.ts). El número sale de EMAIL_HASH_SECRET, con otro prefijo: así no hace falta otra clave.
  app.get("/metricas", async (c) => {
    const semanas = (
      await db.query<{ semana: string }>(`select distinct to_char(semana, 'YYYY-MM-DD') as semana from metricas where semana < ${SEMANA} order by 1 desc`)
    ).map((f) => f.semana);
    const pedida = c.req.query("semana");
    const semana = pedida && semanas.includes(pedida) ? pedida : (semanas[0] ?? null);
    const filas = semana
      ? await publicables(config.secretoMail, semana, await db.query<Fila>(`select tipo, clave, valor, n from metricas where semana = $1::date`, [semana]))
      : [];
    c.header("cache-control", "public, max-age=3600");
    return c.json({ semana, semanas, ...resumen(filas) });
  });

  // Tus datos son tuyos: exportar todo y borrar la cuenta.
  app.get("/exportar", conSesion, async (c) => {
    const a = c.get("alumno");
    const [alumno, pasos, entregas, autoevaluaciones, intentos, desafios, respuestasVf] = await Promise.all([
      db.query(`select nombre, alta from alumnos where id = $1`, [a.id]),
      db.query(`select carrera, clase, paso, version, completado from pasos where alumno_id = $1 order by carrera, clase, completado`, [a.id]),
      db.query(`select carrera, clase, paso, version, contenido, creada from entregas where alumno_id = $1 order by carrera, clase, creada`, [a.id]),
      db.query(
        `select carrera, clase, pregunta, version, respuesta, correcta, creada from autoevaluaciones where alumno_id = $1 order by carrera, clase, pregunta`,
        [a.id],
      ),
      db.query(
        `select carrera, materia, id, caso, version, fecha, casillas, confianza, creado from intentos_lista where alumno_id = $1 order by carrera, materia, fecha`,
        [a.id],
      ),
      db.query(`select carrera, materia, desafio, version, fecha, salida, creado from pruebas_desafios where alumno_id = $1 order by carrera, materia, desafio`, [a.id]),
      db.query(`select carrera, materia, id, version, fecha, repaso, respuestas, creado from respuestas_vf where alumno_id = $1 order by carrera, materia, fecha`, [a.id]),
    ]);
    c.header("content-disposition", `attachment; filename="gufa-${new Date().toISOString().slice(0, 10)}.json"`);
    return c.json({ exportado: new Date().toISOString(), alumno: alumno[0], pasos, entregas, autoevaluaciones, intentos, desafios, respuestasVf });
  });

  app.delete("/cuenta", conSesion, async (c) => {
    const a = c.get("alumno");
    // Con la cuenta se va todo su progreso (on delete cascade) y sus sesiones; los links pendientes, por su huella.
    await db.query(`delete from tokens_login where huella = (select huella from alumnos where id = $1)`, [a.id]);
    await db.query(`delete from alumnos where id = $1`, [a.id]);
    deleteCookie(c, COOKIE, { path: "/" });
    return c.json({ ok: true });
  });

  return app;
}
