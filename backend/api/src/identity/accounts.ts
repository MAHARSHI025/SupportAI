import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';
import type { Account } from '@supportflow/contracts';
import { Stores, Transaction } from '@supportflow/database';
import { secret, digest, Mail } from './mail';
import type { CompleteDto, LoginDto } from './dto';

// The native binding exports Algorithm as an ambient const enum, unavailable in isolated builds.
const ARGON2ID = 2;
const encode = (password: string) =>
  hash(password, { algorithm: ARGON2ID, memoryCost: 19456, timeCost: 2, parallelism: 1 });
type Link = { name: string; email: string };
@Injectable()
export class Accounts {
  private readonly dummy = encode(secret());
  constructor(
    private readonly db: Stores,
    private readonly mail: Mail,
  ) {}
  async request(email: string, name?: string) {
    const purpose = name ? 'register' : 'reset';
    const token = secret();
    const exists = await this.db.transaction(async (tx) => {
      const known = !!(await tx.one('SELECT 1 FROM users WHERE email=$1', [email]));
      if ((purpose === 'register' && !known) || (purpose === 'reset' && known)) {
        await tx.rows(
          "INSERT INTO account_links(digest,purpose,email,name,expires_at) VALUES ($1,$2,$3,$4,now()+interval '30 minutes')",
          [digest(token), purpose, email, name],
        );
      }
      return known;
    });
    // Use the same public response and deliver guidance even for an existing account.
    if (name && exists)
      await this.mail.send(
        email,
        'Sign in to SupportFlow AI',
        'You already have an account. Sign in or reset your password.',
        '/login',
      );
    else if (!name && !exists)
      await this.mail.send(
        email,
        'SupportFlow AI account',
        'No account was found. You can create one here.',
        '/signup',
      );
    else
      await this.mail.send(
        email,
        name ? 'Verify your email' : 'Reset your password',
        name
          ? 'Confirm your email and set your password within 30 minutes.'
          : 'Choose a new password within 30 minutes.',
        (name ? '/verify#' : '/reset-password#') + token,
      );
    return { sent: true };
  }
  async complete(tx: Transaction, body: CompleteDto, purpose: 'register' | 'reset') {
    const link = await tx.one<Link>(
      'SELECT email,name FROM account_links WHERE digest=$1 AND purpose=$2 AND expires_at>now()',
      [digest(body.token), purpose],
    );
    if (!link) throw new BadRequestException();
    const password = await encode(body.password);
    await tx.rows('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [link.email]);
    const valid = await tx.one(
      'DELETE FROM account_links WHERE digest=$1 AND expires_at>now() RETURNING email',
      [digest(body.token)],
    );
    if (!valid) throw new BadRequestException();
    const user =
      purpose === 'register'
        ? await tx.one<Account>(
            'INSERT INTO users(email,name,password_hash) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id,email,name',
            [link.email, link.name, password],
          )
        : await tx.one<Account>(
            'UPDATE users SET password_hash=$2 WHERE email=$1 RETURNING id,email,name',
            [link.email, password],
          );
    if (!user) throw new BadRequestException();
    await tx.rows('DELETE FROM account_links WHERE email=$1', [link.email]);
    if (purpose === 'reset')
      await tx.rows(
        'UPDATE user_sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL',
        [user.id],
      );
    return user;
  }
  async authenticate(tx: Transaction, { email, password }: LoginDto) {
    const account = await tx.one<Account & { password_hash: string }>(
      'SELECT id,email,name,password_hash FROM users WHERE email=$1 FOR SHARE',
      [email],
    );
    const ok = await verify(account?.password_hash ?? (await this.dummy), password);
    if (!account || !ok) throw new UnauthorizedException();
    return { id: account.id, name: account.name, email: account.email };
  }
}
