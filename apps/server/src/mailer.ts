import nodemailer, { type Transporter } from 'nodemailer';

export interface Mailer {
  /** True when real email delivery is configured (SMTP_HOST set). */
  configured: boolean;
  sendCode(to: string, code: string, purpose: 'login' | 'signup' | 'reset'): Promise<void>;
}

const SUBJECTS = {
  login: 'Your StatLine sign-in code',
  signup: 'Confirm your StatLine account',
  reset: 'Reset your StatLine password',
};

function html(code: string, intro: string) {
  return `<!doctype html><html><body style="margin:0;background:#0A1222;font-family:-apple-system,Segoe UI,Roboto,sans-serif">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:40px 16px">
<table width="420" cellpadding="0" cellspacing="0" style="background:#111B2E;border:1px solid #253552;border-radius:16px;padding:32px;color:#EEF2F9">
<tr><td style="font-size:18px;font-weight:800">StatLine <span style="font-weight:600;color:#8b98ae">Player Tracker</span></td></tr>
<tr><td style="padding:16px 0 8px;color:#8B98AE;font-size:15px">${intro}</td></tr>
<tr><td style="padding:16px 0;font-size:36px;font-weight:800;letter-spacing:10px;color:#4A86FF">${code}</td></tr>
<tr><td style="color:#8B98AE;font-size:13px">This code expires in 10 minutes. If you didn't request it, you can ignore this email.</td></tr>
</table></td></tr></table></body></html>`;
}

/**
 * Sends one-time codes by email via SMTP (e.g. a Gmail app password, iCloud, SendGrid, Resend SMTP).
 * Without SMTP settings the code is printed to the server console so you can still sign in while setting up.
 */
export function createMailer(env: NodeJS.ProcessEnv = process.env): Mailer {
  const host = env.SMTP_HOST;
  let transport: Transporter | null = null;
  if (host) {
    const port = Number(env.SMTP_PORT ?? 587);
    transport = nodemailer.createTransport({
      host,
      port,
      secure: env.SMTP_SECURE ? env.SMTP_SECURE === 'true' : port === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    });
  }
  const from = env.MAIL_FROM || env.SMTP_USER || 'StatLine <no-reply@mystatline.com>';

  return {
    configured: Boolean(transport),
    async sendCode(to, code, purpose) {
      const intro =
        purpose === 'signup'
          ? 'Welcome! Enter this code to confirm your email address:'
          : purpose === 'reset'
            ? 'Enter this code to choose a new password:'
            : 'Enter this code to finish signing in:';
      if (!transport) {
        console.log(
          `\n┌──────────────────────────────────────────────┐\n│  📧 ${purpose.toUpperCase()} code for ${to}\n│     ${code}\n│  (SMTP not configured - set SMTP_* in .env to email it)\n└──────────────────────────────────────────────┘\n`,
        );
        return;
      }
      await transport.sendMail({
        from,
        to,
        subject: SUBJECTS[purpose],
        text: `${intro}\n\n${code}\n\nThis code expires in 10 minutes. If you didn't request it, ignore this email.`,
        html: html(code, intro),
      });
    },
  };
}
