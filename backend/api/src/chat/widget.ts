import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsString,
  Length,
  Matches,
  Min,
  MaxLength,
} from 'class-validator';
import {
  Body,
  Controller,
  Get,
  Inject,
  Injectable,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  UseGuards,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import type { Environment } from '@supportflow/config';
import type { VisitorSession, WidgetConfig } from '@supportflow/contracts';
import { Stores, type Transaction } from '@supportflow/database';
import { Access, issuer } from '../identity/sessions';
import { PermissionGuard, Require } from '../identity/workspace.controller';
import { WorkspaceRepository } from '../identity/workspace.repository';
import type { UserRequest } from '../identity/auth.controller';
import { digest, ENV } from '../identity/mail';
import { check, record } from '../support/context';

class WidgetDto {
  @IsBoolean() enabled!: boolean;
  @IsString() @Length(1, 50) @Matches(/\S/) title!: string;
  @IsString() @Length(1, 300) @Matches(/\S/) welcome!: string;
  @Matches(/^#[a-fA-F0-9]{6}$/) color!: string;
  @IsIn(['left', 'right']) position!: 'left' | 'right';
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(25)
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(300, { each: true })
  origins!: string[];
  @IsInt() @Min(0) version!: number;
}
class StartDto {
  @IsString() @MaxLength(300) origin!: string;
  @Matches(/^[a-f0-9]{64}$/) resume!: string;
}
export interface Visitor {
  business: string;
  key: string;
  origin: string;
  conversation: string;
}
const select = `SELECT public_key "key",enabled,title,welcome,color,position,origins,version FROM chat_widgets WHERE business_id=$1`;
function validOrigin(origin: string) {
  try {
    const u = new URL(origin);
    return (
      origin === u.origin &&
      (u.protocol === 'https:' ||
        (u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)))
    );
  } catch {
    return false;
  }
}
function open(timezone: string, hours: string[], holidays: string[]) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const at = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const day = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(at('weekday'));
  const range = hours[day],
    time = at('hour') + ':' + at('minute');
  return (
    !!range &&
    range !== 'closed' &&
    !holidays.includes([at('year'), at('month'), at('day')].join('-')) &&
    range.slice(0, 5) <= time &&
    time < range.slice(6)
  );
}
@Injectable()
export class Visitors {
  constructor(
    private db: Stores,
    private jwt: JwtService,
  ) {}
  async allowed(tx: Transaction, business: string, key: string, origin: string) {
    await tx.scope('business_id', business);
    const widget = await tx.one<WidgetConfig>(
      select +
        ` AND enabled AND public_key=$2 AND $3=ANY(origins)
 AND EXISTS (SELECT 1 FROM businesses WHERE id=$1 AND active) FOR SHARE`,
      [business, key, origin],
    );
    if (!widget) throw new ForbiddenException();
    return widget;
  }
  async start(key: string, d: StartDto): Promise<VisitorSession> {
    return this.db.transaction(async (tx) => {
      await tx.rows("SELECT set_config('app.widget_key',$1,true)", [key]);
      const row = await tx.one<{ business: string }>(
        'SELECT business_id business FROM chat_widgets WHERE public_key=$1 AND enabled',
        [key],
      );
      if (!row) throw new ForbiddenException();
      const { business } = row;
      const { title, color, position, welcome } = await this.allowed(tx, business, key, d.origin);
      const prefs = await tx.one<{ timezone: string; hours: string[]; holidays: string[] }>(
        `SELECT timezone,coalesce(hours,'["09:00-17:00","09:00-17:00","09:00-17:00","09:00-17:00","09:00-17:00","closed","closed"]'::jsonb) hours,
 ARRAY(SELECT to_char(day,'YYYY-MM-DD') FROM unnest(s.holidays) day) holidays
 FROM businesses b LEFT JOIN support_settings s ON s.business_id=b.id WHERE b.id=$1`,
        [business],
      );
      if (!prefs) throw new ForbiddenException();
      const conversation = digest(key + '|' + d.origin + '|' + d.resume);
      const token = await this.jwt.signAsync(
        { business, key, origin: d.origin, conversation },
        { algorithm: 'HS256', issuer, audience: 'supportflow-visitor', expiresIn: '10m' },
      );
      return {
        token,
        conversation,
        widget: { title, color, position, welcome },
        open: open(prefs.timezone, prefs.hours, prefs.holidays),
      };
    });
  }
}

@Controller('api/v1')
export class WidgetController {
  constructor(
    private visitors: Visitors,
    private repo: WorkspaceRepository,
    @Inject(ENV) private env: Environment,
  ) {}
  @Post('widgets/:key/session')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  start(@Param('key', ParseUUIDPipe) key: string, @Body() body: StartDto, @Req() req: Request) {
    if (req.headers.origin !== this.env.WEB_ORIGIN) throw new ForbiddenException();
    return this.visitors.start(key, body);
  }
  @Get('workspaces/:id/widget')
  @UseGuards(Access, PermissionGuard)
  @Require('settings:manage')
  get(@Param('id') id: string, @Req() req: UserRequest) {
    return this.repo.scoped(req.user, id, 'settings:manage', async (tx) => {
      const config = await tx.one<WidgetConfig>(select, [id]);
      return (
        config ?? {
          title: 'Customer support',
          welcome: 'Hi! How can we help?',
          color: '#00776f',
          position: 'right',
          origins: [this.env.WEB_ORIGIN],
          version: 0,
          key: '',
          enabled: false,
        }
      );
    });
  }
  @Put('workspaces/:id/widget')
  @UseGuards(Access, PermissionGuard)
  @Require('settings:manage')
  save(@Param('id') id: string, @Req() req: UserRequest, @Body() d: WidgetDto) {
    check(d.origins.every(validOrigin));
    return this.repo.scoped(req.user, id, 'settings:manage', async (tx, { permissions }) => {
      const values = [
        id,
        d.enabled,
        d.title.trim(),
        d.welcome.trim(),
        d.color,
        d.position,
        d.origins,
      ];
      const row =
        d.version === 0
          ? await tx.one<WidgetConfig>(
              `INSERT INTO chat_widgets(business_id,enabled,title,welcome,color,position,origins) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING RETURNING version`,
              values,
            )
          : await tx.one<WidgetConfig>(
              `UPDATE chat_widgets SET enabled=$2,title=$3,welcome=$4,color=$5,position=$6,origins=$7,version=version+1 WHERE business_id=$1 AND version=$8 RETURNING version`,
              [...values, d.version],
            );
      if (!row) throw new ConflictException();
      await record({ tx, actor: req.user.id, business: id, permissions }, 'widget.saved', {
        id,
        version: row.version,
      });
      return tx.one<WidgetConfig>(select, [id]);
    });
  }
}
