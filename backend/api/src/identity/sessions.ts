import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PassportStrategy, AuthGuard } from '@nestjs/passport';
import { Strategy, ExtractJwt } from 'passport-jwt';
import type { Account, Device } from '@supportflow/contracts';
import { Stores, Transaction } from '@supportflow/database';
import { secret, digest } from './mail';

export type Principal = Account & { sid: string };
export const issuer = 'supportflow-api',
  audience = 'supportflow-web';
export const SIGNING_KEY = Symbol('signing-key');
@Injectable()
export class Access extends AuthGuard('jwt') {}
@Injectable()
export class AccessStrategy extends PassportStrategy(Strategy) {
  constructor(
    @Inject(SIGNING_KEY) key: string,
    private readonly db: Stores,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: key,
      issuer,
      audience,
      algorithms: ['HS256'],
    });
  }
  async validate({ sub, sid }: { sub: string; sid: string }) {
    const user = await this.db.transaction((tx) =>
      tx.one<Principal>(
        `SELECT u.id,u.name,u.email,s.id AS sid FROM users u JOIN user_sessions s ON s.user_id=u.id WHERE s.id=$1 AND u.id=$2 AND s.expires_at>now() AND s.revoked_at IS NULL`,
        [sid, sub],
      ),
    );
    if (!user) throw new UnauthorizedException();
    return user;
  }
}
@Injectable()
export class Sessions {
  constructor(
    private readonly db: Stores,
    private readonly jwt: JwtService,
  ) {}
  private async issue(tx: Transaction, user: Account, sid: string) {
    const token = secret();
    await tx.rows('INSERT INTO refresh_tokens(digest,session_id) VALUES($1,$2)', [
      digest(token),
      sid,
    ]);
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, sid },
      { expiresIn: '10m', issuer, audience, algorithm: 'HS256' },
    );
    return {
      token,
      body: { user: { id: user.id, email: user.email, name: user.name }, accessToken },
    };
  }
  async create(tx: Transaction, user: Account, agent: string) {
    const session = await tx.one<{ id: string }>(
      "INSERT INTO user_sessions(user_id,device,expires_at) VALUES($1,$2,now()+interval '30 days') RETURNING id",
      [user.id, agent.slice(0, 200)],
    );
    if (!session) throw new UnauthorizedException();
    return this.issue(tx, user, session.id);
  }
  async rotate(raw?: string) {
    if (!raw || !/^[0-9a-f]{64}$/.test(raw)) throw new UnauthorizedException();
    const result = await this.db.transaction(async (tx) => {
      const key = digest(raw);
      const row = await tx.one<Principal & { consumed_at: Date | null }>(
        `SELECT u.id,u.name,u.email,s.id AS sid,t.consumed_at FROM refresh_tokens t
 JOIN user_sessions s ON t.session_id=s.id JOIN users u ON u.id=s.user_id
 WHERE t.digest=$1 AND s.revoked_at IS NULL AND s.expires_at>now() FOR UPDATE OF s,t`,
        [key],
      );
      if (!row) return null;
      if (row.consumed_at) {
        // Commit revocation before raising the 401 outside the transaction.
        await tx.rows('UPDATE user_sessions SET revoked_at=now() WHERE id=$1', [row.sid]);
        return null;
      }
      await tx.rows('UPDATE refresh_tokens SET consumed_at=now() WHERE digest=$1', [key]);
      return this.issue(tx, row, row.sid);
    });
    if (!result) throw new UnauthorizedException();
    return result;
  }
  list(user: Principal) {
    return this.db.transaction((tx) =>
      tx.rows<Device>(
        `SELECT id,device,created_at AS "createdAt",id=$2 AS current FROM user_sessions WHERE user_id=$1 AND revoked_at IS NULL AND expires_at>now() ORDER BY created_at DESC`,
        [user.id, user.sid],
      ),
    );
  }
  async revoke(user: Principal, id?: string) {
    await this.db.transaction((tx) =>
      tx.rows(
        'UPDATE user_sessions SET revoked_at=now() WHERE user_id=$1 AND ($2::uuid IS NULL OR id=$2) AND revoked_at IS NULL',
        [user.id, id],
      ),
    );
    return { revoked: true };
  }
}
