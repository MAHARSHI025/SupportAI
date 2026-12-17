import { z } from 'zod';
import pino from 'pino';
export { automationSchema, initialPolicy } from './automation';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  HOST: z.enum(['127.0.0.1', '0.0.0.0']).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(8).default(2),
  WEB_ORIGIN: z.url({ protocol: /^https?$/ }).refine((value) => new URL(value).origin === value),
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).default('info'),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  MONGODB_URI: z.url({ protocol: /^mongodb(\+srv)?$/ }),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  JWT_SECRET: z.string().min(48).optional(),
  SMTP_URL: z.url({ protocol: /^smtps?$/ }).default('smtp://127.0.0.1:1025'),
  MAIL_FROM: z.email().default('support@supportflow.test'),
});
export type Environment = z.infer<typeof schema>;

export function readEnvironment(input: NodeJS.ProcessEnv = process.env): Environment {
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    throw new Error(
      'Invalid environment fields: ' +
        parsed.error.issues.map((issue) => issue.path.join('.')).join(', '),
    );
  if (parsed.data.NODE_ENV === 'production' && !parsed.data.WEB_ORIGIN.startsWith('https://'))
    throw new Error('Production WEB_ORIGIN requires HTTPS');
  if (
    parsed.data.NODE_ENV === 'production' &&
    (!parsed.data.JWT_SECRET || !input.SMTP_URL || !input.MAIL_FROM)
  )
    throw new Error('Production requires JWT_SECRET, SMTP_URL and MAIL_FROM');
  return parsed.data;
}

export function createLogger(service: string, level: string) {
  return pino({
    level,
    base: { service },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: {
      paths: [
        'password',
        'token',
        'authorization',
        'cookie',
        '*.password',
        '*.token',
        'req.headers',
        'req.body',
        'res.headers',
      ],
      remove: true,
    },
  });
}
