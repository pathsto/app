// Foro por materia (docs/foro.md): hilos y respuestas, reportes que ocultan solos y moderación. Leer no pide sesión;
// escribir, reportar y marcar «Me sirvió» sí. El nombre que se muestra es el que pone el sistema a cada cuenta.
// El texto es plano: la API lo guarda tal cual y el sitio lo muestra con textContent, sin HTML.
import type { Context, Hono } from "hono";
import { getCookie } from "hono/cookie";
import type { Config, Db } from "./tipos.ts";
import type { Alumno, Env } from "./app.ts";
import { huellaDeMail, sha256 } from "./cripto.ts";
import { contarPedido, revisarFormulario, ventanaDe } from "./proteccion.ts";

const RE_AMBITO = /^[a-z0-9-]{1,64}$/;
export const MAX_TITULO = 120;
export const MAX_TEXTO = 4_000;
const MAX_MOTIVO_MODERACION = 300;
export const MOTIVOS_REPORTE = ["spam", "agresion", "datos", "otro"];
/** Reportes de cuentas distintas que ocultan un mensaje sin esperar a quien modera. */
export const REPORTES_PARA_OCULTAR = 3;
/**
 * Para que un reporte cuente para ocultar solo, la cuenta tiene que tener al menos estos días y algún paso hecho: si no,
 * con tres cuentas recién creadas se ocultaría cualquier mensaje. Los demás reportes igual llegan a quien modera.
 */
export const DIAS_PARA_OCULTAR = 3;
/** Links por mensaje, y horas desde el alta en que una cuenta no puede poner ninguno. */
export const MAX_LINKS = 2;
export const HORAS_SIN_LINKS = 24;
const MAX_HILOS_LISTA = 100;
/** Ventana de los límites por cuenta: un día. */
export const MINUTOS_DIA = 1_440;

/** Los links de un texto: lo que empieza con http://, https:// o www. */
export const contarLinks = (texto: string) => (texto.match(/\bhttps?:\/\/|\bwww\./gi) ?? []).length;

/**
 * El texto como se guarda: saltos de línea \n, sin espacios al final y sin caracteres de control (salvo el salto y el
 * tabulador). null si no es texto.
 */
export function limpiarTexto(v: unknown): string | null {
  if (typeof v !== "string") return null;
  return v
    .replace(/\r\n?/g, "\n")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f​-‏‪-‮⁦-⁩]/g, "")
    .trim();
}

/** Los reportes pendientes: los de después de la última vez que quien modera dejó el mensaje visible. */
const PENDIENTE = `r.mensaje_id = m.id and r.creado > coalesce(
  (select max(x.creada) from foro_moderacion x where x.mensaje_id = m.id and x.accion = 'mostrar'), '-infinity')`;
const REPORTES_PENDIENTES = `(select count(*)::int from foro_reportes r where ${PENDIENTE})`;
/** De esos, los que ocultan solos: de cuentas con DIAS_PARA_OCULTAR días o más y algún paso hecho. */
const REPORTES_QUE_OCULTAN = `(select count(*)::int from foro_reportes r join alumnos q on q.id = r.alumno_id where ${PENDIENTE}
  and q.alta <= now() - make_interval(days => ${DIAS_PARA_OCULTAR}) and exists (select 1 from pasos p where p.alumno_id = q.id))`;

type DepsForo = {
  db: Db;
  config: Config;
  conSesion: (c: Context<Env>, next: () => Promise<void>) => Promise<Response | void>;
  cuerpo: (c: Context) => Promise<Record<string, unknown> | null>;
  cookie: string;
};

export function rutasForo(app: Hono<Env>, { db, config, conSesion, cuerpo, cookie }: DepsForo) {
  // Lo que devuelve el foro no va a los buscadores, y como depende de la sesión (lo propio se marca), no se guarda en caché.
  for (const ruta of ["/foro", "/foro/*"]) {
    app.use(ruta, async (c, next) => {
      await next();
      c.header("x-robots-tag", "noindex, nofollow");
      c.header("cache-control", "no-store");
    });
  }

  /** La cuenta de la sesión, si hay; leer el foro no la pide. */
  const alumnoOpcional = async (c: Context): Promise<Alumno | null> => {
    const token = getCookie(c, cookie);
    if (!token) return null;
    const [fila] = await db.query<Alumno>(
      `select a.id::text as id, a.nombre from sesiones s join alumnos a on a.id = s.alumno_id where s.token_hash = $1 and s.expira > now()`,
      [await sha256(token)],
    );
    return fila ?? null;
  };

  let huellasModeradores: Promise<Set<string>> | null = null;
  const esModerador = async (alumno: Alumno): Promise<boolean> => {
    if (!config.moderadores.length) return false;
    huellasModeradores ??= Promise.all(config.moderadores.map((m) => huellaDeMail(config.secretoMail, m))).then((h) => new Set(h));
    const [fila] = await db.query<{ huella: string }>(`select huella from alumnos where id = $1`, [alumno.id]);
    return !!fila && (await huellasModeradores).has(fila.huella);
  };

  const suspendidoHasta = async (alumnoId: string): Promise<string | null> => {
    const [fila] = await db.query<{ hasta: Date | string | null }>(
      `select max(hasta) as hasta from foro_moderacion where alumno_id = $1 and accion = 'suspender' and hasta > now()`,
      [alumnoId],
    );
    return fila?.hasta ? new Date(fila.hasta).toISOString() : null;
  };

  /**
   * Lo que frena el spam antes de guardar un mensaje: el formulario firmado (tiempo mínimo), la suspensión, los links
   * (ninguno las primeras 24 horas de la cuenta, y hasta 2 después), el mismo texto dos veces en un día y el límite por
   * día. Devuelve la respuesta de error, o null si se puede publicar. El límite se cuenta al final: un intento rechazado
   * por otra cosa no lo gasta.
   */
  const frenar = async (c: Context<Env>, b: Record<string, unknown> | null, texto: string, tipo: "hilo" | "resp") => {
    const a = c.get("alumno");
    const formulario = await revisarFormulario(b?.formulario, config.secretoFormulario, config.foroSegundos);
    if (formulario === "formulario") return c.json({ error: "El formulario venció. Recargá la página y probá de nuevo.", codigo: "formulario" }, 400);
    if (formulario === "rapido") return c.json({ error: "Esperá unos segundos y probá de nuevo.", codigo: "rapido" }, 400);
    const hasta = await suspendidoHasta(a.id);
    if (hasta) return c.json({ error: "Tu cuenta no puede escribir en el foro por un tiempo.", codigo: "suspendido", hasta }, 403);
    const links = contarLinks(texto);
    if (links > 0) {
      const [{ nueva }] = await db.query<{ nueva: boolean }>(
        `select alta > now() - make_interval(hours => $2) as nueva from alumnos where id = $1`,
        [a.id, HORAS_SIN_LINKS],
      );
      if (nueva) return c.json({ error: "Las cuentas nuevas no pueden poner links durante su primer día.", codigo: "links-nueva" }, 400);
      if (links > MAX_LINKS) return c.json({ error: `Como mucho ${MAX_LINKS} links por mensaje.`, codigo: "links" }, 400);
    }
    const [{ repetido }] = await db.query<{ repetido: boolean }>(
      `select exists (select 1 from foro_mensajes where autor_id = $1 and creado > now() - interval '24 hours' and md5(texto) = md5($2)) as repetido`,
      [a.id, texto],
    );
    if (repetido) return c.json({ error: "Ya publicaste este mismo texto hoy.", codigo: "repetido" }, 400);
    const max = tipo === "hilo" ? config.foroHilosPorDia : config.foroRespuestasPorDia;
    if ((await contarPedido(db, `foro-${tipo}:${a.id}`, ventanaDe(MINUTOS_DIA))) > max) {
      return c.json({ error: "Llegaste al límite del día. Probá mañana.", codigo: "limite" }, 429);
    }
    return null;
  };

  const leerTexto = (v: unknown, max: number) => {
    const t = limpiarTexto(v);
    return t === null || !t ? null : t.length > max ? false : t;
  };

  // Los hilos de una materia (?carrera=&materia=), los más activos primero. Con &clase=N, solo los de esa clase, y en
  // total los de la materia, para el link a los demás. El título de un hilo cuyo primer mensaje está oculto o borrado no
  // se muestra.
  app.get("/foro", async (c) => {
    const { carrera, materia, clase } = c.req.query();
    const n = clase === undefined ? null : Number(clase);
    if (!carrera || !RE_AMBITO.test(carrera) || !materia || !RE_AMBITO.test(materia) || (n !== null && (!Number.isInteger(n) || n < 1 || n > 99))) {
      return c.json({ error: "se espera ?carrera=…&materia=…[&clase=1..99]" }, 400);
    }
    const [hilos, [{ total }]] = await Promise.all([
      db.query<Record<string, unknown>>(
        `select h.id::int as id, h.clase, case when p.estado = 'visible' then h.titulo end as titulo, p.estado,
           case when p.estado = 'visible' then a.nombre end as autor, h.resuelto is not null as resuelto, h.creado, h.actividad,
           (select count(*)::int - 1 from foro_mensajes x where x.hilo_id = h.id) as respuestas
         from foro_hilos h
         join lateral (select estado, autor_id from foro_mensajes where hilo_id = h.id order by id limit 1) p on true
         left join alumnos a on a.id = p.autor_id
         where h.carrera = $1 and h.materia = $2 and ($3::smallint is null or h.clase = $3)
         order by h.actividad desc limit ${MAX_HILOS_LISTA}`,
        [carrera, materia, n],
      ),
      db.query<{ total: number }>(`select count(*)::int as total from foro_hilos where carrera = $1 and materia = $2`, [carrera, materia]),
    ]);
    return c.json({ hilos, total });
  });

  // Un hilo con sus mensajes en orden: el primero, después la respuesta que le sirvió a quien preguntó y después las demás.
  // Lo oculto y lo borrado deja su lugar sin texto ni nombre; quien lo escribió ve su mensaje oculto y por qué.
  app.get("/foro/hilos/:id", async (c) => {
    const id = Number(c.req.param("id"));
    if (!Number.isSafeInteger(id) || id < 1) return c.json({ error: "hilo inválido" }, 400);
    const yo = await alumnoOpcional(c);
    const [hilo] = await db.query<Record<string, unknown> & { resuelto: number | null }>(
      `select id::int as id, carrera, materia, clase, titulo, resuelto::int as resuelto, creado, actividad from foro_hilos where id = $1`,
      [id],
    );
    if (!hilo) return c.json({ error: "no existe ese hilo" }, 404);
    const filas = await db.query<{ id: number; texto: string; estado: string; autor: string | null; mio: boolean; motivo: string | null }>(
      `select m.id::int as id, m.texto, m.estado, m.creado, m.editado, a.nombre as autor,
         coalesce(m.autor_id = $2::bigint, false) as mio,
         exists (select 1 from foro_reportes r where r.mensaje_id = m.id and r.alumno_id = $2::bigint) as reportado,
         (select x.motivo from foro_moderacion x where x.mensaje_id = m.id and x.accion = 'ocultar' order by x.creada desc limit 1) as motivo
       from foro_mensajes m left join alumnos a on a.id = m.autor_id where m.hilo_id = $1 order by m.id`,
      [id, yo?.id ?? null],
    );
    const mensajes = filas.map((m) => {
      const visible = m.estado === "visible" || (m.estado === "oculto" && m.mio);
      return { ...m, texto: visible ? m.texto : "", autor: visible ? m.autor : null, motivo: m.estado === "oculto" && m.mio ? m.motivo : null };
    });
    const primero = mensajes[0];
    if (primero && primero.estado !== "visible" && !(primero.estado === "oculto" && primero.mio)) hilo.titulo = "";
    const resuelto = mensajes.find((m) => m.id === hilo.resuelto);
    const orden = primero ? [primero, ...(resuelto && resuelto !== primero ? [resuelto] : []), ...mensajes.slice(1).filter((m) => m !== resuelto)] : [];
    return c.json({ hilo: { ...hilo, mio: !!primero?.mio }, mensajes: orden, sesion: !!yo });
  });

  // Abrir un hilo: { carrera, materia, clase?, titulo, texto, formulario }.
  app.post("/foro/hilos", conSesion, async (c) => {
    const b = await cuerpo(c);
    const carrera = b?.carrera, materia = b?.materia, clase = b?.clase ?? null;
    const titulo = leerTexto(b?.titulo, MAX_TITULO);
    const texto = leerTexto(b?.texto, MAX_TEXTO);
    if (typeof carrera !== "string" || !RE_AMBITO.test(carrera) || typeof materia !== "string" || !RE_AMBITO.test(materia)) {
      return c.json({ error: "se espera {carrera, materia, clase?, titulo, texto, formulario}" }, 400);
    }
    if (clase !== null && (!Number.isInteger(clase) || (clase as number) < 1 || (clase as number) > 99)) return c.json({ error: "clase inválida" }, 400);
    if (!titulo || !texto) {
      return c.json({ error: `El título va con hasta ${MAX_TITULO} caracteres y el texto con hasta ${MAX_TEXTO}.`, codigo: titulo === false || texto === false ? "largo" : "vacio" }, 400);
    }
    const freno = await frenar(c, b, `${titulo}\n${texto}`, "hilo");
    if (freno) return freno;
    const [fila] = await db.query<{ id: number }>(
      `with h as (insert into foro_hilos (carrera, materia, clase, titulo) values ($1, $2, $3, $4) returning id)
       insert into foro_mensajes (hilo_id, autor_id, texto) select id, $5, $6 from h returning hilo_id::int as id`,
      [carrera, materia, clase, titulo, c.get("alumno").id, texto],
    );
    return c.json({ ok: true, id: fila.id });
  });

  // Responder: { texto, formulario }. Las respuestas van en orden, sin anidar.
  app.post("/foro/hilos/:id/mensajes", conSesion, async (c) => {
    const id = Number(c.req.param("id"));
    if (!Number.isSafeInteger(id) || id < 1) return c.json({ error: "hilo inválido" }, 400);
    const b = await cuerpo(c);
    const texto = leerTexto(b?.texto, MAX_TEXTO);
    if (!texto) return c.json({ error: `El texto va con hasta ${MAX_TEXTO} caracteres.`, codigo: texto === false ? "largo" : "vacio" }, 400);
    const [existe] = await db.query(`select 1 from foro_hilos where id = $1`, [id]);
    if (!existe) return c.json({ error: "no existe ese hilo" }, 404);
    const freno = await frenar(c, b, texto, "resp");
    if (freno) return freno;
    const [fila] = await db.query<{ id: number }>(
      `with m as (insert into foro_mensajes (hilo_id, autor_id, texto) select id, $2, $3 from foro_hilos where id = $1 returning id, hilo_id),
       u as (update foro_hilos set actividad = now() where id in (select hilo_id from m))
       select id::int as id from m`,
      [id, c.get("alumno").id, texto],
    );
    if (!fila) return c.json({ error: "no existe ese hilo" }, 404);
    return c.json({ ok: true, id: fila.id });
  });

  // «Me sirvió»: { mensaje: id o null }. Solo quien abrió el hilo, y solo una respuesta de ese hilo.
  app.post("/foro/hilos/:id/resuelto", conSesion, async (c) => {
    const id = Number(c.req.param("id"));
    const b = await cuerpo(c);
    const mensaje = b?.mensaje ?? null;
    if (!Number.isSafeInteger(id) || id < 1 || (mensaje !== null && !Number.isSafeInteger(mensaje))) return c.json({ error: "se espera {mensaje: id o null}" }, 400);
    const filas = await db.query(
      `update foro_hilos h set resuelto = $3
       where h.id = $1
         and (select autor_id from foro_mensajes where hilo_id = h.id order by id limit 1) = $2
         and ($3::bigint is null or exists (
           select 1 from foro_mensajes m where m.id = $3 and m.hilo_id = h.id and m.estado = 'visible'
             and m.id > (select min(id) from foro_mensajes where hilo_id = h.id)))
       returning h.id`,
      [id, c.get("alumno").id, mensaje],
    );
    if (!filas.length) return c.json({ error: "Solo quien abrió el hilo puede marcar una de sus respuestas." }, 403);
    return c.json({ ok: true });
  });

  // Reportar: { motivo: spam | agresion | datos | otro }. Una vez por mensaje y por cuenta; con 3 de cuentas distintas
  // el mensaje se oculta solo hasta que lo mire quien modera, y queda anotado.
  app.post("/foro/mensajes/:id/reportes", conSesion, async (c) => {
    const id = Number(c.req.param("id"));
    const b = await cuerpo(c);
    if (!Number.isSafeInteger(id) || id < 1 || typeof b?.motivo !== "string" || !MOTIVOS_REPORTE.includes(b.motivo)) {
      return c.json({ error: `se espera {motivo: ${MOTIVOS_REPORTE.join(" | ")}}` }, 400);
    }
    const a = c.get("alumno");
    const [m] = await db.query<{ autor_id: string | null; estado: string }>(`select autor_id::text, estado from foro_mensajes where id = $1`, [id]);
    if (!m || m.estado === "borrado") return c.json({ error: "no existe ese mensaje" }, 404);
    if (m.autor_id === a.id) return c.json({ error: "No podés reportar un mensaje tuyo.", codigo: "propio" }, 400);
    const hasta = await suspendidoHasta(a.id);
    if (hasta) return c.json({ error: "Tu cuenta no puede participar del foro por un tiempo.", codigo: "suspendido", hasta }, 403);
    const nuevo = await db.query(
      `insert into foro_reportes (mensaje_id, alumno_id, motivo) values ($1, $2, $3) on conflict do nothing returning mensaje_id`,
      [id, a.id, b.motivo],
    );
    const ocultado = await db.query(
      `with o as (update foro_mensajes m set estado = 'oculto' where m.id = $1 and m.estado = 'visible' and ${REPORTES_QUE_OCULTAN} >= $2 returning m.id)
       insert into foro_moderacion (mensaje_id, accion, motivo, hecha_por) select id, 'ocultar', 'reportes', 'reportes' from o returning id`,
      [id, REPORTES_PARA_OCULTAR],
    );
    return c.json({ ok: true, nuevo: nuevo.length > 0, oculto: ocultado.length > 0 });
  });

  // Moderación. Quien modera está en MODERADORES (por su mail, comparado por huella).
  const soloModeradores = async (c: Context<Env>, next: () => Promise<void>) => {
    if (!(await esModerador(c.get("alumno")))) return c.json({ error: "solo para quienes moderan" }, 403);
    await next();
  };

  // Lo que hay que mirar: lo oculto y lo que tiene reportes desde la última vez que se dejó visible, primero lo que se
  // ocultó solo por reportes y nadie revisó todavía (por_revisar). Y el registro.
  app.get("/foro/moderacion", conSesion, soloModeradores, async (c) => {
    const [mensajes, registro] = await Promise.all([
      db.query(
        `select m.id::int as id, m.hilo_id::int as hilo, h.carrera, h.materia, h.clase, h.titulo, m.texto, m.estado, m.creado,
           a.nombre as autor, ${REPORTES_PENDIENTES} as reportes, ${REPORTES_QUE_OCULTAN} as reportes_que_ocultan,
           exists (select 1 from foro_moderacion x where x.mensaje_id = m.id and x.hecha_por = 'reportes'
             and x.creada >= coalesce((select max(y.creada) from foro_moderacion y where y.mensaje_id = m.id and y.hecha_por <> 'reportes'), '-infinity')) as por_revisar,
           (select coalesce(array_agg(distinct r.motivo order by r.motivo), '{}') from foro_reportes r where r.mensaje_id = m.id) as motivos,
           (select max(s.hasta) from foro_moderacion s where s.alumno_id = m.autor_id and s.accion = 'suspender' and s.hasta > now()) as suspendido_hasta
         from foro_mensajes m join foro_hilos h on h.id = m.hilo_id left join alumnos a on a.id = m.autor_id
         where m.estado <> 'borrado' and (m.estado = 'oculto' or ${REPORTES_PENDIENTES} > 0)
         order by por_revisar desc, m.estado = 'visible' desc, m.creado desc limit 200`,
      ),
      db.query(
        `select x.id::int as id, x.mensaje_id::int as mensaje, x.accion, x.motivo, x.hecha_por, x.hasta, x.creada, a.nombre as alumno
         from foro_moderacion x left join alumnos a on a.id = x.alumno_id order by x.creada desc limit 100`,
      ),
    ]);
    return c.json({ mensajes, registro });
  });

  // { mensaje, accion: ocultar | mostrar | suspender, motivo, dias? }. Suspender es a quien escribió ese mensaje, por
  // 1 a 365 días. Mostrar un mensaje que no estaba oculto descarta sus reportes. Todo queda en el registro.
  app.post("/foro/moderacion", conSesion, soloModeradores, async (c) => {
    const b = await cuerpo(c);
    const mensaje = b?.mensaje, accion = b?.accion, dias = b?.dias;
    const motivo = limpiarTexto(b?.motivo);
    if (!Number.isSafeInteger(mensaje) || typeof accion !== "string" || !["ocultar", "mostrar", "suspender"].includes(accion) || !motivo || motivo.length > MAX_MOTIVO_MODERACION) {
      return c.json({ error: `se espera {mensaje, accion: ocultar | mostrar | suspender, motivo (hasta ${MAX_MOTIVO_MODERACION} caracteres), dias?}` }, 400);
    }
    if (accion === "suspender" && (!Number.isInteger(dias) || (dias as number) < 1 || (dias as number) > 365)) return c.json({ error: "dias: de 1 a 365" }, 400);
    const [m] = await db.query<{ autor_id: string | null; estado: string }>(`select autor_id::text, estado from foro_mensajes where id = $1`, [mensaje]);
    if (!m || m.estado === "borrado") return c.json({ error: "no existe ese mensaje" }, 404);
    const quien = c.get("alumno").nombre;
    if (accion === "suspender") {
      if (!m.autor_id) return c.json({ error: "ese mensaje no tiene autor" }, 400);
      await db.query(
        `insert into foro_moderacion (mensaje_id, alumno_id, accion, motivo, hecha_por, hasta) values ($1, $2, 'suspender', $3, $4, now() + make_interval(days => $5))`,
        [mensaje, m.autor_id, motivo, quien, dias],
      );
    } else {
      await db.query(
        `with u as (update foro_mensajes set estado = $2 where id = $1 and estado <> 'borrado')
         insert into foro_moderacion (mensaje_id, accion, motivo, hecha_por) values ($1, $3, $4, $5)`,
        [mensaje, accion === "ocultar" ? "oculto" : "visible", accion, motivo, quien],
      );
    }
    return c.json({ ok: true });
  });

  return { esModerador };
}

/**
 * Lo que el foro hace en la consulta que borra una cuenta (docs/foro.md): un hilo suyo en el que nadie más escribió se
 * borra entero; en los demás, sus mensajes quedan sin texto, sin autor y como 'borrado', y el título de los hilos que
 * abrió se vacía. Sus reportes se van con la cuenta (on delete cascade). Son CTE de la misma consulta que borra la fila
 * de alumnos: no queda copia del texto en ningún momento.
 */
export const CTE_BORRAR_FORO = `
  primeros as (select distinct on (hilo_id) hilo_id, autor_id from foro_mensajes
    where hilo_id in (select hilo_id from foro_mensajes where autor_id = $1) order by hilo_id, id),
  propios as (select hilo_id from primeros where autor_id = $1),
  solos as (select p.hilo_id from propios p where not exists (
    select 1 from foro_mensajes m where m.hilo_id = p.hilo_id and m.autor_id is distinct from $1)),
  foro_hilos_borrados as (delete from foro_hilos where id in (select hilo_id from solos)),
  foro_titulos as (update foro_hilos set titulo = '' where id in (select hilo_id from propios) and id not in (select hilo_id from solos)),
  foro_textos as (update foro_mensajes set texto = '', estado = 'borrado', autor_id = null, editado = null
    where autor_id = $1 and hilo_id not in (select hilo_id from solos))`;
