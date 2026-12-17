import {
  Controller,
  Body,
  Req,
  Get,
  Post,
  Put,
  Param,
  ParseUUIDPipe,
  ConflictException,
  UseGuards,
} from '@nestjs/common';
import { IsBoolean, IsUUID, IsOptional } from 'class-validator';
import { automationSchema, initialPolicy } from '@supportflow/config';
import type { Deadline, Overview, Updates, Policy } from '@supportflow/contracts';
import { WorkspaceRepository } from '../identity/workspace.repository';
import type { UserRequest } from '../identity/auth.controller';
import { Access } from '../identity/sessions';
import { PermissionGuard, Require } from '../identity/workspace.controller';
import { record, check, found } from '../support/context';

class Preferences {
  @IsBoolean() email!: boolean;
  @IsBoolean() inApp!: boolean;
}
class Mark {
  @IsOptional() @IsUUID() notice?: string;
}
@Controller('api/v1/workspaces/:id')
@UseGuards(Access, PermissionGuard)
export class AutomationController {
  constructor(private repo: WorkspaceRepository) {}
  @Get('automation')
  @Require('settings:manage')
  overview(@Req() req: UserRequest, @Param('id') id: string) {
    return this.repo.scoped(req.user, id, 'settings:manage', async (tx): Promise<Overview> => {
      const cfg = await tx.one<{ policy: Policy }>(
        'SELECT policy FROM automation_settings WHERE business_id=$1',
        [id],
      );
      const counts = found(
        await tx.one<Pick<Overview, 'pending' | 'failed' | 'active' | 'breaches' | 'met'>>(
          `SELECT
 (SELECT count(*) FROM outbox_events WHERE business_id=$1 AND published_at IS NULL AND failed_at IS NULL)::int pending,
 ((SELECT count(*) FROM outbox_events WHERE business_id=$1 AND failed_at IS NOT NULL)+(SELECT count(*) FROM notifications WHERE business_id=$1 AND delivery='failed'))::int failed,
 count(*) FILTER(WHERE resolved_at IS NULL)::int active,
 count(*) FILTER(WHERE 'responsebreach'=ANY(alerted) OR 'resolutionbreach'=ANY(alerted))::int breaches,
 count(*) FILTER(WHERE NOT dirty AND resolved_at IS NOT NULL AND NOT('responsebreach'=ANY(alerted) OR 'resolutionbreach'=ANY(alerted)))::int met
 FROM sla_cycles WHERE business_id=$1 AND resolution_due IS NOT NULL`,
          [id],
        ),
      );
      const runs = await tx.rows<Overview['runs'][number]>(
        `SELECT r.event,r.outcome,r.created_at "at",coalesce(t.number,'') number FROM automation_runs r
 LEFT JOIN tickets t ON t.business_id=r.business_id AND t.id=r.ticket_id WHERE r.business_id=$1 ORDER BY r.created_at DESC LIMIT 30`,
        [id],
      );
      return { policy: cfg?.policy ?? initialPolicy, ...counts, runs };
    });
  }
  @Put('automation')
  @Require('settings:manage')
  save(@Req() req: UserRequest, @Param('id') id: string, @Body() body: unknown) {
    const parsed = automationSchema.safeParse(body);
    check(parsed.success);
    const p = parsed.data;
    return this.repo.scoped(req.user, id, 'settings:manage', async (tx, { permissions }) => {
      const ids = (values: (string | null)[]) => [...new Set(values.filter(Boolean))];
      const agents = ids([...p.agents.map((a) => a.id), ...p.rules.map((r) => r.setAgent)]);
      const depts = ids([
        ...p.targets.map((t) => t.departmentId),
        ...p.rules.flatMap((r) => [r.departmentId, r.setDepartment]),
      ]);
      const cats = ids(p.targets.map((t) => t.categoryId));
      check(
        (
          await tx.rows(
            'SELECT user_id FROM business_members WHERE business_id=$1 AND active AND user_id=ANY($2::uuid[])',
            [id, agents],
          )
        ).length === agents.length,
      );
      check(
        (
          await tx.rows(
            'SELECT id FROM departments WHERE business_id=$1 AND active AND id=ANY($2::uuid[])',
            [id, depts],
          )
        ).length === depts.length,
      );
      check(
        (
          await tx.rows(
            'SELECT id FROM ticket_categories WHERE business_id=$1 AND active AND id=ANY($2::uuid[])',
            [id, cats],
          )
        ).length === cats.length,
      );
      if (p.businessHours) {
        const settings = await tx.one<{ hours: string[] }>(
          'SELECT hours FROM support_settings WHERE business_id=$1',
          [id],
        );
        check(!settings || settings.hours.some((v) => v !== 'closed'));
      }
      const old = await tx.one<{ version: number }>(
        'SELECT version FROM automation_settings WHERE business_id=$1 FOR UPDATE',
        [id],
      );
      if ((old?.version ?? 0) !== p.version) throw new ConflictException();
      p.version++;
      await tx.rows(
        `INSERT INTO automation_settings(business_id,version,policy,configured_by) VALUES($1,$2,$3,$4)
 ON CONFLICT(business_id) DO UPDATE SET version=$2,policy=$3,configured_by=$4,updated_at=clock_timestamp()`,
        [id, p.version, p, req.user.id],
      );
      await tx.rows(
        'UPDATE sla_cycles SET dirty=true WHERE business_id=$1 AND resolved_at IS NULL',
        [id],
      );
      return record({ tx, business: id, actor: req.user.id, permissions }, 'automation.saved', {
        id,
        version: p.version,
      });
    });
  }
  @Post('automation/retry')
  @Require('settings:manage')
  retry(@Req() req: UserRequest, @Param('id') id: string) {
    return this.repo.scoped(req.user, id, 'settings:manage', async (tx) => {
      await tx.rows(
        "UPDATE notifications SET delivery='pending',attempts=0 WHERE business_id=$1 AND delivery='failed'",
        [id],
      );
      await tx.rows(
        'UPDATE outbox_events SET failed_at=NULL,attempts=0 WHERE business_id=$1 AND failed_at IS NOT NULL',
        [id],
      );
      return { retried: true };
    });
  }
  @Post('notifications/sync')
  @Require('support:read')
  sync(@Req() req: UserRequest, @Param('id') id: string) {
    return this.repo.scoped(req.user, id, 'support:read', async (tx): Promise<Updates> => {
      const params = [id, req.user.id];
      await tx.rows(
        `INSERT INTO agent_presence VALUES($1,$2,now()) ON CONFLICT(business_id,user_id) DO UPDATE SET last_seen=now()`,
        params,
      );
      const prefs = await tx.one<Preferences>(
        'SELECT email,in_app "inApp" FROM notification_preferences WHERE business_id=$1 AND user_id=$2',
        params,
      );
      const items = await tx.rows<Updates['items'][number]>(
        `SELECT id,ticket_id "ticketId",message,created_at "createdAt",read_at IS NOT NULL "read",delivery FROM notifications
 WHERE business_id=$1 AND user_id=$2 AND visible ORDER BY created_at DESC LIMIT 50`,
        params,
      );
      const count = await tx.one<{ unread: number }>(
        'SELECT count(*)::int unread FROM notifications WHERE business_id=$1 AND user_id=$2 AND visible AND read_at IS NULL',
        params,
      );
      return { ...(prefs ?? { email: false, inApp: true }), items, unread: count?.unread ?? 0 };
    });
  }
  @Put('notifications/preferences')
  @Require('support:read')
  preferences(@Req() req: UserRequest, @Param('id') id: string, @Body() d: Preferences) {
    return this.repo.scoped(req.user, id, 'support:read', async (tx) => {
      await tx.rows(
        'INSERT INTO notification_preferences VALUES($1,$2,$3,$4) ON CONFLICT(business_id,user_id) DO UPDATE SET email=$3,in_app=$4',
        [id, req.user.id, d.email, d.inApp],
      );
      return { saved: true };
    });
  }
  @Post('notifications/read')
  @Require('support:read')
  read(@Req() req: UserRequest, @Param('id') id: string, @Body() d: Mark) {
    return this.repo.scoped(req.user, id, 'support:read', async (tx) => {
      await tx.rows(
        'UPDATE notifications SET read_at=now() WHERE business_id=$1 AND user_id=$2 AND visible AND read_at IS NULL AND ($3::uuid IS NULL OR id=$3)',
        [id, req.user.id, d.notice],
      );
      return { read: true };
    });
  }
  @Get('tickets/:ticket/sla')
  @Require('support:read')
  sla(
    @Req() req: UserRequest,
    @Param('id') id: string,
    @Param('ticket', ParseUUIDPipe) ticket: string,
  ) {
    return this.repo.scoped(req.user, id, 'support:read', async (tx) => {
      const row = await tx.one<Deadline>(
        `SELECT cycle,(SELECT version FROM tickets WHERE business_id=$1 AND id=$2) "ticketVersion",first_at "firstAt",resolved_at "resolvedAt",paused_at "pausedAt",response_due "responseDue",resolution_due "resolutionDue"
 FROM sla_cycles WHERE business_id=$1 AND ticket_id=$2 ORDER BY cycle DESC LIMIT 1`,
        [id, ticket],
      );
      return row ?? null;
    });
  }
  @Post('tickets/:ticket/responded')
  @Require('ticket:write')
  respond(
    @Req() req: UserRequest,
    @Param('id') id: string,
    @Param('ticket', ParseUUIDPipe) ticket: string,
  ) {
    return this.repo.scoped(req.user, id, 'ticket:write', async (tx, { permissions }) => {
      const row = found(
        await tx.one<{ cycle: number }>(
          `UPDATE sla_cycles SET first_at=clock_timestamp(),dirty=true WHERE business_id=$1 AND ticket_id=$2 AND resolved_at IS NULL AND first_at IS NULL RETURNING cycle`,
          [id, ticket],
        ),
      );
      return record({ tx, business: id, actor: req.user.id, permissions }, 'response.recorded', {
        id: ticket,
        version: row.cycle,
      });
    });
  }
}
