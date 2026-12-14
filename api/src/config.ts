import type { Mailer } from './mail.js';
import { MailerConsola, MailerResend } from './mail.js';

export interface Config {
  appUrl: string; // por ejemplo http://momo.local:8080 o https://gufa.ar
  emailsPermitidos: string[] | null; // null = cualquiera puede entrar
  minutosLink: number;
  diasSesion: number;
}

type Env = Record<string, string | undefined>;

export function leerConfig(env: Env): Config {
  if (!env.APP_URL) throw new Error('Falta APP_URL');
  const permitidos = (env.ALLOWED_EMAILS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return {
    appUrl: env.APP_URL.replace(/\/$/, ''),
    emailsPermitidos: permitidos.length ? permitidos : null,
    minutosLink: Number(env.LINK_MINUTES || 15),
    diasSesion: Number(env.SESSION_DAYS || 30),
  };
}

export function crearMailer(env: Env): Mailer {
  const modo = env.MAIL_MODE || 'console';
  if (modo === 'resend') {
    if (!env.RESEND_API_KEY || !env.MAIL_FROM) throw new Error('MAIL_MODE=resend necesita RESEND_API_KEY y MAIL_FROM');
    return new MailerResend(env.RESEND_API_KEY, env.MAIL_FROM);
  }
  return new MailerConsola();
}
