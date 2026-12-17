import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { createTransport } from 'nodemailer';
import type { Environment } from '@supportflow/config';
import { createHash, randomBytes } from 'node:crypto';
export const ENV = Symbol('environment');
export const secret = () => randomBytes(32).toString('hex');
export const digest = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class Mail {
  constructor(@Inject(ENV) private readonly env: Environment) {}
  async send(to: string, subject: string, message: string, path: string) {
    if (!this.env.SMTP_URL || !this.env.MAIL_FROM) throw new ServiceUnavailableException();
    const url = new URL(this.env.SMTP_URL);
    url.searchParams.set('connectionTimeout', '5000');
    url.searchParams.set('greetingTimeout', '5000');
    url.searchParams.set('socketTimeout', '8000');
    const smtp = createTransport(url.href);
    try {
      await smtp.sendMail({
        to,
        from: this.env.MAIL_FROM,
        subject,
        text:
          message +
          '\n\n' +
          this.env.WEB_ORIGIN +
          path +
          '\n\nIf you did not expect this email, you can ignore it.',
      });
    } catch {
      throw new ServiceUnavailableException();
    }
  }
}
