// El foro por tramo (docs/foro.md): una conversación por tramo y otra por clase, en cada idioma, sin cuentas.
//
//   GET    /api/foro?hilo=es/base/logica[/01][&antes=<id>]   los últimos mensajes del hilo (de a PAGINA); leer no pide nada
//   POST   /api/foro                    escribir: {hilo, texto, alias?}
//   POST   /api/foro/:id/reportes       reportar: {motivo}
//   DELETE /api/foro/:id                borrar: quien lo escribió (con su llave) o el dueño (con FORO_ADMIN_TOKEN)
//   GET    /api/foro/reportados         el dueño: lo reportado, con el texto de lo oculto
//   POST   /api/foro/:id/mostrar        el dueño: volver a mostrar un mensaje oculto y olvidar sus reportes
//
// Escribir, reportar y borrar lo propio piden la llave de «Llevar mi avance»: «Authorization: Bearer <token>» y
// «x-avance: <id del bulto>», los mismos que usa el navegador para sincronizar. La API comprueba que el bulto exista y que
// el token sea el suyo, y guarda solo el autor (sha256 de «foro:<id>»), nunca el id ni el token. Lo del dueño pide
// «Authorization: Bearer <FORO_ADMIN_TOKEN>», un secreto de Cloudflare (npx wrangler secret put FORO_ADMIN_TOKEN): no hay
// panel; se usa con curl (docs/foro.md, «Moderar»).
import { Hono } from "hono";
import type { Context } from "hono";
import type { Config, Db, Limitador } from "./tipos.ts";
import { iguales, sha256 } from "./cripto.ts";
import { ipDelPedido } from "./proteccion.ts";
import { RE_ID, RE_TOKEN, json } from "./comun.ts";
import { MOTIVOS, autorDe, esHilo, limpiarMensaje, nombreParaMostrar, problemaDelMensaje } from "../../site/src/lib/foro.ts";

/** Cuántos mensajes trae cada pedido. */
export const PAGINA = 50;
/** El cuerpo más grande que se lee de un pedido del foro (un mensaje de 2000 caracteres en UTF-8 entra de sobra). */
const MAX_CUERPO = 16 * 1024;

export interface DepsForo {
  db: Db;
  config: Config;
  /** Límite por IP, el mismo de /api/avance. */
  limite?: Limitador;
  /** Límite por autor para escribir y reportar (el binding LIMITE_FORO). */
  limiteForo?: Limitador;
}

type Fila = { id: number; nombre: string; texto: string; estado: string; creado: string; reportes?: number; hilo?: string };

/** Un mensaje como lo ve quien lee: de lo oculto y lo borrado, solo el lugar. */
const publico = (f: Fila) =>
  f.estado === "visible" ? { id: f.id, nombre: f.nombre, texto: f.texto, creado: f.creado, estado: f.estado } : { id: f.id, nombre: "", texto: "", creado: f.creado, estado: f.estado };

const MENSAJES_ERROR = {
  limite: "Escribiste muchos mensajes seguidos. Probá en un rato.",
  dia: "Llegaste al límite de mensajes por hoy. Mañana podés seguir.",
} as const;

export function crearForo({ db, config, limite, limiteForo }: DepsForo) {
  const foro = new Hono();
  const noIndexar = (c: Context) => c.header("x-robots-tag", "noindex");

  foro.use("*", async (c, next) => {
    noIndexar(c);
    if (limite && !(await limite.limit({ key: ipDelPedido(c) })).success) {
      return json(c, { error: "Hubo demasiados pedidos desde tu conexión. Probá en un rato.", codigo: "limite" }, 429);
    }
    await next();
  });

  /** El autor del pedido, si trae una llave que existe; si no, la respuesta de error. */
  const autorDelPedido = async (c: Context): Promise<string | Response> => {
    const m = /^Bearer ([A-Za-z0-9_-]+)$/.exec(c.req.header("authorization") ?? "");
    const id = c.req.header("x-avance") ?? "";
    if (!m || !RE_TOKEN.test(m[1]) || !RE_ID.test(id)) return json(c, { error: "Para escribir hace falta guardar tu avance con una llave.", codigo: "sin-llave" }, 401);
    const [fila] = await db.query<{ token_hash: string }>(`select token_hash from bultos where id = ?1`, [id]);
    if (!fila || !iguales(fila.token_hash, await sha256(m[1]))) {
      return json(c, { error: "La llave de este navegador ya no está guardada. Creá otra en Mi avance.", codigo: "sin-llave" }, 403);
    }
    return autorDe(id);
  };

  /** Si el pedido trae el token del dueño. Sin FORO_ADMIN_TOKEN configurado, nunca. */
  const esDueno = async (c: Context): Promise<boolean> => {
    const m = /^Bearer (\S+)$/.exec(c.req.header("authorization") ?? "");
    if (!config.foroAdmin || !m || c.req.header("x-avance")) return false;
    return iguales(await sha256(m[1]), await sha256(config.foroAdmin));
  };

  /** El cuerpo JSON de un pedido, o una respuesta de error. */
  const leerJson = async (c: Context): Promise<Record<string, unknown> | Response> => {
    if (!c.req.header("content-type")?.startsWith("application/json")) return json(c, { error: "se espera application/json" }, 415);
    const texto = await c.req.text();
    if (texto.length > MAX_CUERPO) return json(c, { error: "el pedido es demasiado grande", codigo: "largo" }, 413);
    try {
      const o = JSON.parse(texto);
      if (o && typeof o === "object" && !Array.isArray(o)) return o;
    } catch {
      // Cae abajo.
    }
    return json(c, { error: "el cuerpo no es un objeto JSON" }, 400);
  };

  const idDe = (c: Context): number | null => {
    const id = Number(c.req.param("id"));
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  };

  foro.get("/", async (c) => {
    const hilo = c.req.query("hilo");
    if (!esHilo(hilo)) return json(c, { error: "hilo inválido" }, 400);
    const antes = Number(c.req.query("antes") ?? NaN);
    const filas = await db.query<Fila>(
      `select id, nombre, texto, estado, creado from foro_mensajes where hilo = ?1 and id < ?2 order by id desc limit ?3`,
      [hilo, Number.isSafeInteger(antes) && antes > 0 ? antes : Number.MAX_SAFE_INTEGER, PAGINA + 1],
    );
    const mas = filas.length > PAGINA;
    return json(c, { hilo, mensajes: filas.slice(0, PAGINA).reverse().map(publico), mas }, 200);
  });

  foro.post("/", async (c) => {
    const cuerpo = await leerJson(c);
    if (cuerpo instanceof Response) return cuerpo;
    if (!esHilo(cuerpo.hilo)) return json(c, { error: "hilo inválido" }, 400);
    const texto = limpiarMensaje(cuerpo.texto);
    const problema = problemaDelMensaje(texto);
    if (problema) return json(c, { error: `el mensaje no se puede publicar (${problema})`, codigo: problema }, 400);
    const autor = await autorDelPedido(c);
    if (autor instanceof Response) return autor;
    if (limiteForo && !(await limiteForo.limit({ key: `m:${autor}` })).success) return json(c, { error: MENSAJES_ERROR.limite, codigo: "limite" }, 429);
    const ayer = new Date(Date.now() - 86_400_000).toISOString();
    const [hoy] = await db.query<{ n: number; repetido: number }>(
      `select count(*) as n, coalesce(sum(texto = ?3), 0) as repetido from foro_mensajes where autor = ?1 and creado > ?2`,
      [autor, ayer, texto],
    );
    if (hoy.repetido > 0) return json(c, { error: "Ya publicaste este mismo mensaje.", codigo: "repetido" }, 409);
    if (hoy.n >= config.foroPorDia) return json(c, { error: MENSAJES_ERROR.dia, codigo: "dia" }, 429);
    const [fila] = await db.query<Fila>(
      `insert into foro_mensajes (hilo, autor, nombre, texto, creado) values (?1, ?2, ?3, ?4, ?5) returning id, nombre, texto, estado, creado`,
      [cuerpo.hilo, autor, nombreParaMostrar(cuerpo.alias, autor), texto, new Date().toISOString()],
    );
    return json(c, { mensaje: publico(fila) }, 201);
  });

  // Lo del dueño va antes de /:id para que «reportados» no se lea como un id.
  foro.get("/reportados", async (c) => {
    if (!(await esDueno(c))) return json(c, { error: "no autorizado" }, 401);
    const filas = await db.query<Fila & { motivos: string | null }>(
      `select m.id, m.hilo, m.nombre, m.texto, m.estado, m.creado, m.reportes,
              (select group_concat(motivo) from foro_reportes r where r.mensaje_id = m.id) as motivos
       from foro_mensajes m where m.reportes > 0 and m.estado != 'borrado' order by m.reportes desc, m.id desc limit 200`,
    );
    return json(c, { mensajes: filas.map((f) => ({ ...f, motivos: f.motivos ? f.motivos.split(",") : [] })) }, 200);
  });

  foro.post("/:id/mostrar", async (c) => {
    if (!(await esDueno(c))) return json(c, { error: "no autorizado" }, 401);
    const id = idDe(c);
    if (!id) return json(c, { error: "id inválido" }, 400);
    const [, [fila]] = await db.batch([
      { sql: `delete from foro_reportes where mensaje_id = ?1`, params: [id] },
      { sql: `update foro_mensajes set estado = 'visible', reportes = 0 where id = ?1 and estado != 'borrado' returning id`, params: [id] },
    ]);
    if (!fila) return json(c, { error: "no existe" }, 404);
    return json(c, { ok: true }, 200);
  });

  foro.post("/:id/reportes", async (c) => {
    const id = idDe(c);
    if (!id) return json(c, { error: "id inválido" }, 400);
    const cuerpo = await leerJson(c);
    if (cuerpo instanceof Response) return cuerpo;
    if (!MOTIVOS.includes(cuerpo.motivo as never)) return json(c, { error: "motivo inválido" }, 400);
    const autor = await autorDelPedido(c);
    if (autor instanceof Response) return autor;
    if (limiteForo && !(await limiteForo.limit({ key: `r:${autor}` })).success) return json(c, { error: MENSAJES_ERROR.limite, codigo: "limite" }, 429);
    const [m] = await db.query<{ autor: string; estado: string }>(`select autor, estado from foro_mensajes where id = ?1`, [id]);
    if (!m || m.estado === "borrado") return json(c, { error: "no existe" }, 404);
    if (m.autor === autor) return json(c, { error: "No podés reportar tu propio mensaje.", codigo: "propio" }, 400);
    const [nuevo] = await db.query(
      `insert into foro_reportes (mensaje_id, autor, motivo) values (?1, ?2, ?3) on conflict do nothing returning mensaje_id`,
      [id, autor, cuerpo.motivo],
    );
    if (!nuevo) return json(c, { ok: true, oculto: m.estado === "oculto", ya: true }, 200);
    const [fila] = await db.query<{ estado: string }>(
      `update foro_mensajes set reportes = reportes + 1,
         estado = case when estado = 'visible' and reportes + 1 >= ?2 then 'oculto' else estado end
       where id = ?1 returning estado`,
      [id, config.foroReportes],
    );
    return json(c, { ok: true, oculto: fila?.estado === "oculto" }, 200);
  });

  foro.delete("/:id", async (c) => {
    const id = idDe(c);
    if (!id) return json(c, { error: "id inválido" }, 400);
    let condicion = "";
    const params: unknown[] = [id];
    if (!(await esDueno(c))) {
      const autor = await autorDelPedido(c);
      if (autor instanceof Response) return autor;
      condicion = " and autor = ?2";
      params.push(autor);
    }
    const [, [fila]] = await db.batch([
      { sql: `delete from foro_reportes where mensaje_id = ?1 and exists (select 1 from foro_mensajes where id = ?1${condicion})`, params },
      { sql: `update foro_mensajes set estado = 'borrado', texto = '', nombre = '', reportes = 0 where id = ?1${condicion} returning id`, params },
    ]);
    if (!fila) return json(c, { error: "No existe o no es tuyo." }, 404);
    return json(c, { ok: true }, 200);
  });

  return foro;
}
