// La API de Paths To: guarda el avance cifrado de quien quiere llevarlo a otro dispositivo («Llevar mi avance»,
// docs/llevar-avance.md). No hay cuentas, mails ni sesiones: el avance vive en el navegador, y lo que llega acá es un blob
// cifrado en el navegador con una clave que nunca sale de ahí (va después del # del link). De la clave salen, en el
// navegador, el id del blob y su token de escritura; acá se guarda solo el sha256 del token.
//
//   GET    /api/salud
//   GET    /api/avance            lo que el navegador necesita saber antes de subir: el tope y la clave de Turnstile
//   POST   /api/avance/:id        crear el blob (con Turnstile si está configurado)
//   GET    /api/avance/:id        bajarlo
//   PUT    /api/avance/:id        reemplazarlo; x-version dice sobre qué versión se armó (si cambió, 409)
//   DELETE /api/avance/:id        borrarlo
//   /api/foro…                    el foro por tramo (foro.ts, docs/foro.md)
//
// Los cuatro de /api/avance/:id piden «Authorization: Bearer <token>». El cuerpo de POST y PUT es el blob tal cual,
// application/octet-stream. Ninguna ruta guarda ni escribe en el log la IP de quien pide: el límite por IP es el binding de
// Rate Limiting de Workers, que cuenta en memoria.
import { Hono } from "hono";
import type { Context } from "hono";
import type { Config, Db, Limitador } from "./tipos.ts";
import { iguales, sha256 } from "./cripto.ts";
import { ipDelPedido, verificarTurnstile } from "./proteccion.ts";
import { RE_ID, RE_TOKEN, json, limiteDeUso } from "./comun.ts";
import { crearForo } from "./foro.ts";

export { RE_ID, RE_TOKEN };

export interface Deps {
  db: Db;
  config: Config;
  /** Límite de pedidos por IP para todo /api/avance, y otro más corto para crear. Sin ellos, sin límite (desarrollo). */
  limite?: Limitador;
  limiteCrear?: Limitador;
  /** Límite por autor para escribir y reportar en el foro, y otro por IP para todo el foro (aparte del de los avances). */
  limiteForo?: Limitador;
  limiteForoIp?: Limitador;
  log?: (s: string) => void;
  /** Para hablar con Turnstile. Los tests pasan uno falso. */
  fetch?: typeof fetch;
  /** El reloj. Los tests pasan uno que controlan. */
  ahora?: () => Date;
}

/** Un BLOB de D1 (llega como lista de números, o como ArrayBuffer según el driver) como bytes. */
function bytes(v: unknown): Uint8Array<ArrayBuffer> {
  if (v instanceof Uint8Array || v instanceof ArrayBuffer) return new Uint8Array(v);
  if (Array.isArray(v)) return Uint8Array.from(v as number[]);
  throw new Error("el bulto guardado no son bytes");
}

/** Cuántos blobs vencidos borra como mucho cada limpieza. */
export const TANDA = 20;

/**
 * Borra hasta TANDA blobs vencidos, los más viejos primero, y devuelve cuántos borró. Es una sola consulta: mira la fecha
 * al borrar, así que no se lleva uno que se acaba de usar. Los mensajes del foro no se tocan.
 */
export async function limpiarBultos(db: Db, dias: number, ahora = new Date()): Promise<number> {
  return (
    await db.query(`delete from bultos where id in (select id from bultos where usado <= ?1 order by usado limit ?2) returning id`, [limiteDeUso(ahora, dias), TANDA])
  ).length;
}

export function crearApp({ db, config, limite, limiteCrear, limiteForo, limiteForoIp, log = console.log, fetch: buscar = fetch, ahora = () => new Date() }: Deps) {
  const app = new Hono().basePath("/api");
  const origenSitio = new URL(config.siteUrl).origin;

  // Todo lo que cambia algo tiene que venir del sitio: si el navegador manda Origin, el del sitio. Además, POST y PUT piden
  // application/octet-stream y todos piden Authorization, así que desde otro origen el navegador pregunta antes (CORS) y
  // la API no contesta que sí.
  app.use("*", async (c, next) => {
    if (c.req.method !== "GET" && c.req.method !== "HEAD") {
      const origen = c.req.header("origin");
      if (origen && origen !== origenSitio) return json(c, { error: "origen no permitido" }, 403);
    }
    await next();
  });

  app.onError((err, c) => {
    log(`[error] ${c.req.method} ${c.req.routePath}: ${err.stack ?? err}`);
    return json(c, { error: "error interno" }, 500);
  });

  app.notFound((c) => json(c, { error: "no existe" }, 404));

  app.get("/salud", async (c) => {
    await db.query("select 1");
    return json(c, { ok: true }, 200);
  });

  app.route("/foro", crearForo({ db, config, limiteIp: limiteForoIp, limiteForo, ahora }));

  app.get("/avance", (c) => json(c, { maxBytes: config.maxBytes, turnstile: config.turnstile?.clave ?? null }, 200));

  // El límite por IP de todo /api/avance/:id. La IP no sale de acá.
  app.use("/avance/:id", async (c, next) => {
    if (limite && !(await limite.limit({ key: ipDelPedido(c) })).success) {
      return json(c, { error: "Hubo demasiados pedidos desde tu conexión. Probá en un rato.", codigo: "limite" }, 429);
    }
    if (!RE_ID.test(c.req.param("id") ?? "")) return json(c, { error: "id inválido" }, 400);
    await next();
  });

  /** El token del pedido, o null si no vino o no tiene la forma. */
  const tokenDe = (c: Context): string | null => {
    const m = /^Bearer ([A-Za-z0-9_-]+)$/.exec(c.req.header("authorization") ?? "");
    return m && RE_TOKEN.test(m[1]) ? m[1] : null;
  };

  /** El cuerpo de POST y PUT: los bytes del blob, o una respuesta de error si no sirve. */
  const leerBulto = async (c: Context): Promise<Uint8Array | Response> => {
    if (!c.req.header("content-type")?.startsWith("application/octet-stream")) return json(c, { error: "se espera application/octet-stream" }, 415);
    const largo = Number(c.req.header("content-length") ?? NaN);
    if (Number.isFinite(largo) && largo > config.maxBytes) return json(c, { error: `el avance pasa los ${config.maxBytes} bytes`, codigo: "grande" }, 413);
    const datos = new Uint8Array(await c.req.arrayBuffer());
    if (!datos.length) return json(c, { error: "el avance está vacío" }, 400);
    if (datos.length > config.maxBytes) return json(c, { error: `el avance pasa los ${config.maxBytes} bytes`, codigo: "grande" }, 413);
    return datos;
  };

  const noExiste = (c: Context) => json(c, { error: "No hay un avance guardado con esta llave.", codigo: "no-existe" }, 404);
  const vence = () => limiteDeUso(ahora(), config.diasSinUso);

  /**
   * Una respuesta de error si el token no es el del blob de este id: 404 si no existe o si venció, aunque siga en la base;
   * 403 si el token es otro. Con `vencidos`, los vencidos cuentan como los demás.
   */
  const sinPermiso = async (c: Context, vencidos = false): Promise<Response | null> => {
    const token = tokenDe(c);
    if (!token) return json(c, { error: "falta el token" }, 401);
    const [fila] = await db.query<{ token_hash: string }>(`select token_hash from bultos where id = ?1 and (?3 or usado > ?2)`, [c.req.param("id"), vence(), vencidos]);
    if (!fila) return noExiste(c);
    if (!iguales(fila.token_hash, await sha256(token))) return json(c, { error: "el token no es el de este avance" }, 403);
    return null;
  };

  /** Después de una actividad válida, en segundo plano: borra una tanda de vencidos. Si falla, el pedido ya se contestó. */
  const limpiarDespues = (c: Context) => {
    const tarea = limpiarBultos(db, config.diasSinUso, ahora()).then(
      (n) => void (n && log(`[avance] ${n} avance(s) vencido(s) borrado(s)`)),
      (e) => log(`[error] la limpieza de los avances vencidos falló: ${e?.stack ?? e}`),
    );
    try {
      c.executionCtx.waitUntil(tarea);
    } catch {
      // Fuera del Worker (los tests) no hay contexto: la tarea corre igual.
    }
  };

  app.post("/avance/:id", async (c) => {
    const token = tokenDe(c);
    if (!token) return json(c, { error: "falta el token" }, 401);
    const ip = ipDelPedido(c);
    if (limiteCrear && !(await limiteCrear.limit({ key: ip })).success) {
      return json(c, { error: "Hubo demasiados pedidos desde tu conexión. Probá en un rato.", codigo: "limite" }, 429);
    }
    if (config.turnstile && !(await verificarTurnstile(config.turnstile.secreto, c.req.header("x-turnstile"), ip, buscar, log))) {
      return json(c, { error: "No se pudo comprobar que no sos un robot. Probá de nuevo.", codigo: "turnstile" }, 400);
    }
    const datos = await leerBulto(c);
    if (datos instanceof Response) return datos;
    const momento = ahora().toISOString();
    const [nuevo] = await db.query(
      `insert into bultos (id, token_hash, datos, creado, actualizado, usado) values (?1, ?2, ?3, ?4, ?4, ?4)
       on conflict (id) do nothing returning version`,
      [c.req.param("id"), await sha256(token), datos, momento],
    );
    // También si el que está venció: no se reactiva ni se pisa. El navegador crea siempre con una llave nueva.
    if (!nuevo) return json(c, { error: "Ya hay un avance guardado con esta llave.", codigo: "existe" }, 409);
    limpiarDespues(c);
    return json(c, { ok: true, version: 1, actualizado: momento }, 201);
  });

  app.get("/avance/:id", async (c) => {
    const error = await sinPermiso(c);
    if (error) return error;
    // Leer renueva el año. En una sola consulta, así un blob que vence o se borra en el medio no se sirve ni se revive.
    const [fila] = await db.query<{ version: number; actualizado: string; datos: unknown }>(
      `update bultos set usado = ?2 where id = ?1 and usado > ?3 returning version, actualizado, datos`,
      [c.req.param("id"), ahora().toISOString(), vence()],
    );
    if (!fila) return noExiste(c);
    limpiarDespues(c);
    const cuerpo = bytes(fila.datos);
    return new Response(cuerpo, {
      headers: {
        "content-type": "application/octet-stream",
        "cache-control": "no-store",
        "x-version": String(fila.version),
        "x-actualizado": fila.actualizado,
      },
    });
  });

  app.put("/avance/:id", async (c) => {
    const error = await sinPermiso(c);
    if (error) return error;
    const esperada = Number(c.req.header("x-version"));
    if (!Number.isInteger(esperada) || esperada < 1) return json(c, { error: "falta x-version" }, 428);
    const datos = await leerBulto(c);
    if (datos instanceof Response) return datos;
    const momento = ahora().toISOString();
    const [fila] = await db.query<{ version: number }>(
      `update bultos set datos = ?2, version = version + 1, actualizado = ?4, usado = ?4 where id = ?1 and version = ?3 and usado > ?5 returning version`,
      [c.req.param("id"), datos, esperada, momento, vence()],
    );
    if (!fila) {
      const [actual] = await db.query<{ version: number }>(`select version from bultos where id = ?1 and usado > ?2`, [c.req.param("id"), vence()]);
      if (!actual) return noExiste(c);
      return json(c, { error: "El avance cambió desde otro dispositivo.", codigo: "version", version: actual.version }, 409);
    }
    limpiarDespues(c);
    return json(c, { ok: true, version: fila.version, actualizado: momento }, 200);
  });

  app.delete("/avance/:id", async (c) => {
    // Borrar sirve también con uno vencido que sigue en la base: quien lo pide quiere que no quede nada.
    const error = await sinPermiso(c, true);
    if (error) return error;
    await db.query(`delete from bultos where id = ?1`, [c.req.param("id")]);
    return json(c, { ok: true }, 200);
  });

  return app;
}
