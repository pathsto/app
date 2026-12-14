export interface Mailer {
  enviarLink(email: string, link: string): Promise<void>;
}

/** Sin dominio ni cuenta de mail: el link sale en los logs del servidor (docker compose logs app). */
export class MailerConsola implements Mailer {
  async enviarLink(email: string, link: string) {
    console.log(`[gufa] link de entrada para ${email}: ${link}`);
  }
}

/** Resend por su API HTTP; anda igual en Node y en un Worker. */
export class MailerResend implements Mailer {
  constructor(private apiKey: string, private remitente: string) {}
  async enviarLink(email: string, link: string) {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: this.remitente,
        to: [email],
        subject: 'Tu link para entrar a GUFA',
        text: `Entrá con este link. Sirve una sola vez y vence en 15 minutos:\n\n${link}\n\nSi no lo pediste, ignorá este mail.`,
      }),
    });
    if (!r.ok) throw new Error(`Resend respondió ${r.status}`);
  }
}
