import { normalizarMail } from "./cripto.ts";

// Lo que la app necesita del mundo. Cada entorno (Node en momo, Worker en Cloudflare)
// arma estas piezas a su manera y se las pasa a crearApp.

export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
}

export interface Mail {
  para: string;
  asunto: string;
  texto: string;
  html: string;
}

export interface Mailer {
  enviar(mail: Mail): Promise<void>;
}

export interface Config {
  /** URL pública del sitio, sin barra final. El link de entrada apunta a `${siteUrl}/entrar/`. */
  siteUrl: string;
  /** Cookie con atributo Secure. Apagar solo si el sitio se sirve por http (momo en la red local). */
  cookieSegura: boolean;
  /** Si no está vacía, solo estos mails pueden entrar. */
  mailsPermitidos: string[];
  minutosLink: number;
  diasSesion: number;
  /** Pedidos de link por mail y por IP en cada ventana de minutosLimite. Pasado eso, 429. */
  maxPorMail: number;
  maxPorIp: number;
  minutosLimite: number;
  /** Segundos que tienen que pasar entre que se carga el formulario y se manda. */
  segundosFormulario: number;
  /** Clave con la que la API firma la hora en que se cargó el formulario. */
  secretoFormulario: string;
  /**
   * Clave de las huellas de mail (EMAIL_HASH_SECRET): la base guarda HMAC-SHA256(clave, mail) y nunca el mail. Si cambia,
   * nadie encuentra su cuenta: se elige una vez y no se toca. Sin ella la API no arranca.
   */
  secretoMail: string;
  /**
   * API_PROXY_SECRET: con la API detrás del Worker de pathsto.org (en momo, mientras no pase a Neon), el secreto con que el
   * Worker firma la IP de quien pide. Vacío: se usa CF-Connecting-IP, como siempre.
   */
  secretoProxy: string;
  /** Cloudflare Turnstile: solo si están la clave del sitio y la secreta. */
  turnstile: { clave: string; secreto: string } | null;
}

/** Un número de .env, o el valor por defecto si falta o no es un número >= 0. */
function numero(valor: string | undefined, porDefecto: number): number {
  const n = valor === undefined || valor.trim() === "" ? NaN : Number(valor);
  return Number.isFinite(n) && n >= 0 ? n : porDefecto;
}

export function leerConfig(env: Record<string, string | undefined>): Config {
  const siteUrl = (env.SITE_URL ?? "http://localhost:8080").replace(/\/+$/, "");
  return {
    siteUrl,
    cookieSegura: env.COOKIE_SECURE ? env.COOKIE_SECURE === "true" : siteUrl.startsWith("https://"),
    mailsPermitidos: (env.ALLOWED_EMAILS ?? "")
      .split(",")
      .map(normalizarMail)
      .filter(Boolean),
    minutosLink: numero(env.LINK_MINUTES, 15),
    diasSesion: numero(env.SESSION_DAYS, 30),
    maxPorMail: numero(env.LOGIN_MAX_PER_EMAIL ?? env.MAX_LINKS, 5),
    maxPorIp: numero(env.LOGIN_MAX_PER_IP, 20),
    minutosLimite: numero(env.LOGIN_WINDOW_MINUTES, 60) || 60,
    segundosFormulario: numero(env.LOGIN_FORM_MIN_SECONDS, 3),
    // Sin LOGIN_FORM_SECRET se usa DATABASE_URL, que ya es secreta y es la misma en todas las instancias de la API.
    // Si tampoco está (los tests), una al azar: anda mientras viva el proceso.
    secretoFormulario: env.LOGIN_FORM_SECRET || env.DATABASE_URL || crypto.randomUUID(),
    secretoMail: env.EMAIL_HASH_SECRET?.trim() ?? "",
    secretoProxy: env.API_PROXY_SECRET?.trim() ?? "",
    turnstile:
      env.TURNSTILE_SITE_KEY?.trim() && env.TURNSTILE_SECRET?.trim()
        ? { clave: env.TURNSTILE_SITE_KEY.trim(), secreto: env.TURNSTILE_SECRET.trim() }
        : null,
  };
}
