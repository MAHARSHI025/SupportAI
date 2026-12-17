import { z } from 'zod';
import pino from 'pino';
export { automationSchema, initialPolicy } from './automation';

// WHATWG URL cannot parse a MongoDB replica set with multiple host:port pairs.
const mongoUri = z.string().refine((value) => {
  const match = /^(mongodb(?:\+srv)?:\/\/(?:[^/@\s]+@)?)([^/?@\s]+)(.*)$/.exec(value);
  if (!match) return false;
  const hosts = match[2]!.split(',');
  if (value.startsWith('mongodb+srv:') && hosts.length !== 1) return false;
  return hosts.every((host) => {
    const parsed = URL.parse(match[1] + host + match[3]);
    return !!parsed?.hostname;
  });
});

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  HOST: z.enum(['127.0.0.1', '0.0.0.0']).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(8).default(2),
  WEB_ORIGIN: z.url({ protocol: /^https?$/ }).refine((value) => new URL(value).origin === value),
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).default('info'),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  DATABASE_CA: z.string().startsWith('-----BEGIN CERTIFICATE-----').optional(),
  MONGODB_URI: mongoUri,
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  JWT_SECRET: z.string().min(48).optional(),
  SMTP_URL: z.url({ protocol: /^smtps?$/ }).default('smtp://127.0.0.1:1025'),
  MAIL_FROM: z.email().default('support@supportflow.test'),
});
export type Environment = z.infer<typeof schema>;

// Missing services stay disabled during provisioning. Don't inherit local
// mail settings or accept a request-derived origin in production.
const vercelSchema = schema.extend({
  WEB_ORIGIN: schema.shape.WEB_ORIGIN.refine((origin) => origin.startsWith('https://')),
  JWT_SECRET: schema.shape.JWT_SECRET.unwrap(),
  DATABASE_URL: schema.shape.DATABASE_URL.default(''),
  MONGODB_URI: schema.shape.MONGODB_URI.default(''),
  REDIS_URL: schema.shape.REDIS_URL.default(''),
  SMTP_URL: schema.shape.SMTP_URL.removeDefault().default(''),
  MAIL_FROM: schema.shape.MAIL_FROM.removeDefault().default(''),
});

export function readVercelEnvironment(input: NodeJS.ProcessEnv = process.env): Environment {
  const parsed = vercelSchema.safeParse({ ...input, NODE_ENV: 'production' });
  if (!parsed.success)
    throw new Error(
      'Invalid environment fields: ' +
        parsed.error.issues.map((issue) => issue.path.join('.')).join(', '),
    );
  return parsed.data;
}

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
