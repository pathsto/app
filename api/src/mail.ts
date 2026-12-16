import type { Mail, Mailer } from "./tipos.ts";

/** El texto de un error sin el mail de quien lo iba a recibir: los logs no guardan mails. */
function sinMail(texto: string, para: string): string {
  return texto.split(para).join("<mail>");
}

/** Escribe el mail en el log, sin la dirección (los logs no guardan mails). Para desarrollo. */
export function mailerLog(log: (s: string) => void = console.log): Mailer {
  return {
    async enviar(m) {
      log(`[mail] asunto="${m.asunto}"\n${m.texto}`);
    },
  };
}

/** El nombre del sitio en los mails: el remitente por defecto y el texto del de entrada. */
export const MARCA = "Paths To";

/** Mailpit (https://mailpit.axllent.org): atrapa los mails y los muestra en una web. Para momo. */
export function mailerMailpit(url: string, de: string, nombre = MARCA): Mailer {
  return {
    async enviar(m) {
      const r = await fetch(`${url.replace(/\/+$/, "")}/api/v1/send`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          From: { Email: de, Name: nombre },
          To: [{ Email: m.para }],
          Subject: m.asunto,
          Text: m.texto,
          HTML: m.html,
        }),
      });
      if (!r.ok) throw new Error(`mailpit respondió ${r.status}: ${sinMail(await r.text(), m.para)}`);
    },
  };
}

/** Resend (https://resend.com), para producción. */
export function mailerResend(apiKey: string, de: string): Mailer {
  return {
    async enviar(m) {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ from: de, to: [m.para], subject: m.asunto, text: m.texto, html: m.html }),
      });
      if (!r.ok) throw new Error(`resend respondió ${r.status}: ${sinMail(await r.text(), m.para)}`);
    },
  };
}

export function elegirMailer(env: Record<string, string | undefined>): Mailer {
  const de = env.MAIL_FROM ?? `${MARCA} <entrar@localhost>`;
  switch (env.MAILER ?? "log") {
    case "mailpit":
      return mailerMailpit(env.MAILPIT_URL ?? "http://mailpit:8025", de.replace(/^.*<(.+)>$/, "$1"), de.match(/^\s*(.+?)\s*<.+>$/)?.[1] ?? MARCA);
    case "resend":
      if (!env.RESEND_API_KEY) throw new Error("MAILER=resend necesita RESEND_API_KEY");
      return mailerResend(env.RESEND_API_KEY, de);
    case "log":
      return mailerLog();
    default:
      throw new Error(`MAILER desconocido: ${env.MAILER}`);
  }
}

export function mailDeEntrada(para: string, link: string, minutos: number): Mail {
  const texto = `Hola,\n\nPara entrar a ${MARCA} abrí este link. Sirve una sola vez y vence en ${minutos} minutos:\n\n${link}\n\nSi no lo pediste vos, ignorá este mail: nadie entra sin abrirlo.\n`;
  const html = `<p>Hola,</p><p>Para entrar a ${MARCA} abrí este link. Sirve una sola vez y vence en ${minutos} minutos:</p><p><a href="${link}">Entrar a ${MARCA}</a></p><p>Si no lo pediste vos, ignorá este mail: nadie entra sin abrirlo.</p>`;
  return { para, asunto: `Tu link para entrar a ${MARCA}`, texto, html };
}
