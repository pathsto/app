import { Hono } from "hono";
import type { Context } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import type { Config, Db, Mailer } from "./tipos.ts";
import { sha256, tokenAleatorio } from "./cripto.ts";
import { mailDeEntrada } from "./mail.ts";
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

type Alumno = { id: string; email: string };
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
      `select a.id::text as id, a.email from sesiones s join alumnos a on a.id = s.alumno_id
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
    const email = typeof b?.email === "string" ? b.email.trim().toLowerCase() : "";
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
    if ((await contarPedido(db, `ip:${await sha256(ip)}`, ventana)) > config.maxPorIp) {
      return c.json({ error: "Hubo demasiados pedidos desde tu conexión. Probá más tarde.", codigo: "limite-ip" }, 429);
    }

    if (config.turnstile && !(await verificarTurnstile(config.turnstile.secreto, b?.turnstile, ip, buscar, log))) {
      return c.json({ error: "No se pudo comprobar que no sos un robot. Probá de nuevo.", codigo: "turnstile" }, 400);
    }

    // Se cuenta antes de mirar si el mail está habilitado, así el límite vale igual para todos los mails.
    if ((await contarPedido(db, `mail:${await sha256(email)}`, ventana)) > config.maxPorMail) {
      return c.json({ error: "Ya se pidieron varios links para este mail. Probá más tarde.", codigo: "limite-mail" }, 429);
    }

    const habilitado = !config.mailsPermitidos.length || config.mailsPermitidos.includes(email);
    if (!habilitado) log(`[auth] pedido de link para un mail no habilitado`);
    segundoPlano(c, despuesDePedir(habilitado ? email : null, ventana));
    return c.json(respuesta);
  });

  // Lo que sigue al pedido, ya respondido: limpiar lo vencido y, si el mail está habilitado, crear el link y mandarlo.
  const despuesDePedir = async (email: string | null, ventana: number) => {
    try {
      await db.query(`delete from tokens_login where expira < now() - interval '1 day'`);
      await db.query(`delete from sesiones where expira < now()`);
      await db.query(`delete from limites_login where ventana < $1`, [ventana]);
      if (!email) return;
      const token = tokenAleatorio();
      await db.query(
        `insert into tokens_login (token_hash, email, expira) values ($1, $2, now() + make_interval(mins => $3))`,
        [await sha256(token), email, config.minutosLink],
      );
      const link = `${config.siteUrl}/entrar/?token=${token}`;
      await mailer.enviar(mailDeEntrada(email, link, config.minutosLink));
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
    const usados = await db.query<{ email: string }>(
      `update tokens_login set usado = now()
       where token_hash = $1 and usado is null and expira > now()
       returning email`,
      [await sha256(token)],
    );
    if (!usados[0]) return c.json({ error: "El link no sirve: ya se usó o venció. Pedí otro." }, 400);
    const email = usados[0].email;
    // Al entrar, los otros links pendientes de ese mail dejan de servir.
    await db.query(`update tokens_login set usado = now() where email = $1 and usado is null`, [email]);
    const [alumno] = await db.query<{ id: string }>(
      `insert into alumnos (email) values ($1)
       on conflict (email) do update set email = excluded.email
       returning id::text as id`,
      [email],
    );
    const sesion = tokenAleatorio();
    await db.query(
      `insert into sesiones (token_hash, alumno_id, expira) values ($1, $2, now() + make_interval(days => $3))`,
      [await sha256(sesion), alumno.id, config.diasSesion],
    );
    ponerCookie(c, sesion);
    return c.json({ ok: true, email });
  });

  app.post("/auth/salir", async (c) => {
    const token = getCookie(c, COOKIE);
    if (token) await db.query(`delete from sesiones where token_hash = $1`, [await sha256(token)]);
    deleteCookie(c, COOKIE, { path: "/" });
    return c.json({ ok: true });
  });

  app.get("/yo", conSesion, async (c) => {
    const a = c.get("alumno");
    const [fila] = await db.query<{ alta: string }>(`select alta from alumnos where id = $1`, [a.id]);
    return c.json({ email: a.email, alta: fila.alta });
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
  // Lo que no tiene la forma esperada se saltea y se cuenta en "ignorados", para no perder lo demás.
  app.post("/progreso/fusionar", conSesion, async (c) => {
    const b = await cuerpo(c);
    if (!Array.isArray(b?.clases)) return c.json({ error: "se espera {clases: [...]}" }, 400);
    if (b.clases.length > MAX_CLASES_FUSION) return c.json({ error: `son más de ${MAX_CLASES_FUSION} clases` }, 413);
    const pasos: [string[], string[], string[], string[], (string | null)[]] = [[], [], [], [], []]; // carrera, clase, paso, version, completado
    const entregas: string[][] = [[], [], [], [], []]; // carrera, clase, paso, version, contenido
    const autoev: [string[], string[], string[], string[], string[], (boolean | null)[]] = [[], [], [], [], [], []];
    const vistos = new Set<string>();
    let ignorados = 0;
    const una = (clave: string) => (vistos.has(clave) ? false : (vistos.add(clave), true));
    for (const x of b.clases as unknown[]) {
      const o = x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {};
      const { carrera, clase, version } = o;
      if (typeof carrera !== "string" || !RE_CARRERA.test(carrera) || typeof clase !== "string" || !RE_CLASE.test(clase) || typeof version !== "string" || !RE_VERSION.test(version)) {
        ignorados++;
        continue;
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
        if (!RE_ID.test(pregunta) || !valida) ignorados++;
        else if (una(`a ${carrera} ${clase} ${pregunta}`)) {
          [carrera, clase, pregunta, version, respuesta as string].forEach((v, i) => (autoev[i] as string[]).push(v));
          autoev[5].push((correcta as boolean | undefined) ?? null);
        }
      }
    }
    const id = c.get("alumno").id;
    const [p, e, a] = await Promise.all([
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
    ]);
    // nuevo es false en las filas que ya estaban y solo ganaron su fecha.
    const nuevos = p.filter((f) => f.nuevo).length;
    return c.json({ ok: true, agregados: { pasos: nuevos, fechas: p.length - nuevos, entregas: e.length, autoevaluaciones: a.length }, ignorados });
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

  // Tus datos son tuyos: exportar todo y borrar la cuenta.
  app.get("/exportar", conSesion, async (c) => {
    const a = c.get("alumno");
    const [alumno, pasos, entregas, autoevaluaciones] = await Promise.all([
      db.query(`select email, alta from alumnos where id = $1`, [a.id]),
      db.query(`select carrera, clase, paso, version, completado from pasos where alumno_id = $1 order by carrera, clase, completado`, [a.id]),
      db.query(`select carrera, clase, paso, version, contenido, creada from entregas where alumno_id = $1 order by carrera, clase, creada`, [a.id]),
      db.query(
        `select carrera, clase, pregunta, version, respuesta, correcta, creada from autoevaluaciones where alumno_id = $1 order by carrera, clase, pregunta`,
        [a.id],
      ),
    ]);
    c.header("content-disposition", `attachment; filename="gufa-${new Date().toISOString().slice(0, 10)}.json"`);
    return c.json({ exportado: new Date().toISOString(), alumno: alumno[0], pasos, entregas, autoevaluaciones });
  });

  app.delete("/cuenta", conSesion, async (c) => {
    const a = c.get("alumno");
    await db.query(`delete from alumnos where id = $1`, [a.id]);
    await db.query(`delete from tokens_login where email = $1`, [a.email]);
    deleteCookie(c, COOKIE, { path: "/" });
    return c.json({ ok: true });
  });

  return app;
}
