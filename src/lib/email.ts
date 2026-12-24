import 'server-only';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { createTransport, type Transporter } from 'nodemailer';
import { getEnv } from './env';
import { later } from './later';

export interface Email {
  to: string;
  subject: string;
  text: string;
  action?: { label: string; url: string };
}

export const outboxFolder = '.data/emails';

let transport: Transporter | undefined;

const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escapeHtml = (text: string) =>
  text.replace(/[&<>"]/g, (character) => entities[character] ?? '');

export function renderEmail({ text, action }: Email) {
  return {
    text: action ? `${text}\n\n${action.label}: ${action.url}\n` : `${text}\n`,
    html: [
      '<div style="font-family:system-ui,sans-serif;font-size:16px;line-height:1.5">',
      `<p>${escapeHtml(text)}</p>`,
      action ? `<p><a href="${escapeHtml(action.url)}">${escapeHtml(action.label)}</a></p>` : '',
      '</div>',
    ].join(''),
  };
}

export async function sendEmail(email: Email): Promise<void> {
  const env = getEnv();
  if (env.SMTP_URL) {
    transport ??= createTransport(env.SMTP_URL);
    await transport.sendMail({
      from: env.EMAIL_FROM ?? 'app@localhost',
      to: email.to,
      subject: email.subject,
      ...renderEmail(email),
    });
    return;
  }
  await mkdir(outboxFolder, { recursive: true });
  const sentAt = new Date().toISOString();
  const name = `${sentAt.replaceAll(':', '-')}-${randomUUID()}.json`;
  await writeFile(`${outboxFolder}/${name}`, JSON.stringify({ ...email, sentAt }));
}

export function sendEmailLater(email: Email): void {
  later(`Sending "${email.subject}"`, () => sendEmail(email));
}
