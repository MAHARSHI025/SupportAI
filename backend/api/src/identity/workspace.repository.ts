import {
  Injectable,
  ForbiddenException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Stores, Transaction } from '@supportflow/database';
import type { Account, Workspace, Team, Role } from '@supportflow/contracts';
import type { CreateDto, InviteDto } from './dto';
import { digest, secret } from './mail';

type Membership = { role: Role; permissions: string[] };
@Injectable()
export class WorkspaceRepository {
  constructor(private readonly db: Stores) {}
  private as<T>(user: Account, work: (tx: Transaction) => Promise<T>) {
    return this.db.transaction(async (tx) => {
      await tx.scope('user_id', user.id);
      return work(tx);
    });
  }
  list(user: Account) {
    return this.as(user, async (tx) => {
      const workspaces = await tx.rows<Workspace>(
        `SELECT b.id,b.name,b.timezone,m.role FROM businesses b JOIN business_members m ON m.business_id=b.id
 WHERE m.user_id=$1 AND m.active AND b.active ORDER BY m.joined_at`,
        [user.id],
      );
      const invitations = await tx.rows<Workspace>(
        `SELECT b.id,b.name,b.timezone,i.role FROM businesses b JOIN business_invitations i ON i.business_id=b.id WHERE i.email=$1 AND i.expires_at>now() AND b.active`,
        [user.email],
      );
      return { workspaces, invitations };
    });
  }
  create(user: Account, dto: CreateDto) {
    return this.as(user, async (tx) => {
      const id = randomUUID();
      await tx.scope('business_id', id);
      await tx.rows('INSERT INTO businesses(id,name,timezone) VALUES($1,$2,$3)', [
        id,
        dto.name,
        dto.timezone,
      ]);
      await tx.rows(
        "INSERT INTO business_members(business_id,user_id,role) VALUES($1,$2,'owner')",
        [id, user.id],
      );
      return { id };
    });
  }
  accept(user: Account, id: string) {
    return this.as(user, async (tx) => {
      const allowed = await tx.one(
        `SELECT 1 FROM business_invitations i JOIN businesses b ON b.id=i.business_id WHERE i.business_id=$1 AND i.email=$2 AND i.expires_at>now() AND b.active`,
        [id, user.email],
      );
      if (!allowed) throw new NotFoundException();
      await tx.scope('business_id', id);
      const invite = await tx.one<{ role: Role }>(
        'DELETE FROM business_invitations WHERE business_id=$1 AND email=$2 AND expires_at>now() RETURNING role',
        [id, user.email],
      );
      if (!invite) throw new NotFoundException();
      await tx.rows(
        `INSERT INTO business_members(business_id,user_id,role) VALUES($1,$2,$3) ON CONFLICT DO NOTHING`,
        [id, user.id, invite.role],
      );
      return { id };
    });
  }
  // Authorize against the principal's own membership before opening the tenant scope.
  scoped<T>(
    user: Account,
    id: string,
    permission: string,
    work: (tx: Transaction, member: Membership) => Promise<T>,
  ) {
    return this.as(user, async (tx) => {
      const allowed = await tx.one(
        'SELECT 1 FROM business_members WHERE user_id=$1 AND business_id=$2 AND active',
        [user.id, id],
      );
      if (!allowed) throw new NotFoundException();
      // Row locks require the tenant write policy. Recheck membership under the lock.
      await tx.scope('business_id', id);
      const member = await tx.one<Membership>(
        `SELECT m.role,ARRAY(SELECT permission FROM role_permissions WHERE role=m.role) AS permissions
 FROM business_members m JOIN businesses b ON b.id=m.business_id WHERE m.user_id=$1 AND b.id=$2 AND m.active AND b.active
 FOR SHARE OF m ${permission === 'settings:manage' ? 'FOR UPDATE' : 'FOR SHARE'} OF b`,
        [user.id, id],
      );
      if (!member) throw new NotFoundException();
      if (!member.permissions.includes(permission)) throw new ForbiddenException();
      return work(tx, member);
    });
  }
  team(user: Account, id: string) {
    return this.scoped(user, id, 'team:read', async (tx, { permissions }): Promise<Team> => {
      const members = await tx.rows<Team['members'][number]>(
        `SELECT u.id,u.name,u.email,m.role FROM users u JOIN business_members m ON m.user_id=u.id WHERE business_id=$1 AND m.active ORDER BY joined_at`,
        [id],
      );
      const pending = permissions.includes('agent:manage')
        ? await tx.rows<Team['pending'][number]>(
            'SELECT email,role FROM business_invitations WHERE business_id=$1 AND expires_at>now()',
            [id],
          )
        : [];
      return { members, permissions, pending };
    });
  }
  invite(user: Account, id: string, dto: InviteDto) {
    return this.scoped(user, id, 'agent:manage', async (tx, member) => {
      if (dto.role === 'admin' && !member.permissions.includes('role:manage'))
        throw new ForbiddenException();
      const existing = await tx.one(
        'SELECT 1 FROM business_members m JOIN users u ON m.user_id=u.id WHERE m.business_id=$1 AND u.email=$2',
        [id, dto.email],
      );
      if (existing) throw new ConflictException();
      await tx.rows(
        `INSERT INTO business_invitations(business_id,email,role,digest,expires_at) VALUES($1,$2,$3,$4,now()+interval '7 days')
 ON CONFLICT(business_id,email) DO UPDATE SET role=excluded.role,digest=excluded.digest,expires_at=excluded.expires_at`,
        [id, dto.email, dto.role, digest(secret())],
      );
      return { invited: true };
    });
  }
  changeRole(user: Account, id: string, target: string, role: Role) {
    return this.scoped(user, id, 'role:manage', async (tx) => {
      const updated = await tx.one(
        "UPDATE business_members SET role=$3 WHERE business_id=$1 AND user_id=$2 AND role<>'owner' AND active RETURNING user_id",
        [id, target, role],
      );
      if (!updated) throw new NotFoundException();
      return { updated: true };
    });
  }
}
