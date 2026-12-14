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
  /** Links que se pueden pedir por mail en la ventana de minutosLink. */
  maxLinksPorVentana: number;
}

export function leerConfig(env: Record<string, string | undefined>): Config {
  const siteUrl = (env.SITE_URL ?? "http://localhost:8080").replace(/\/+$/, "");
  return {
    siteUrl,
    cookieSegura: env.COOKIE_SECURE ? env.COOKIE_SECURE === "true" : siteUrl.startsWith("https://"),
    mailsPermitidos: (env.ALLOWED_EMAILS ?? "")
      .split(",")
      .map((m) => m.trim().toLowerCase())
      .filter(Boolean),
    minutosLink: Number(env.LINK_MINUTES ?? 15),
    diasSesion: Number(env.SESSION_DAYS ?? 30),
    maxLinksPorVentana: Number(env.MAX_LINKS ?? 3),
  };
}
