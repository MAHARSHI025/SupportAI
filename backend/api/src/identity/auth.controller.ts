import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UseGuards,
  HttpCode,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { parse } from 'cookie';
import { Stores } from '@supportflow/database';
import type { Environment } from '@supportflow/config';
import { Accounts } from './accounts';
import { Sessions, Access, Principal } from './sessions';
import { CompleteDto, EmailDto, LoginDto, SignupDto } from './dto';
import { ENV } from './mail';

export type UserRequest = Request & { user: Principal };
const cookie = 'sf_refresh';
const path = '/api/v1/auth';
const limit = Throttle({ default: { limit: 8, ttl: 60000 } });
@Controller('api/v1/auth')
export class AuthController {
  constructor(
    private readonly accounts: Accounts,
    private readonly sessions: Sessions,
    private readonly db: Stores,
    @Inject(ENV) private readonly env: Environment,
  ) {}
  private check(req: Request) {
    if (req.get('origin') !== this.env.WEB_ORIGIN || req.get('x-supportflow') !== 'web')
      throw new ForbiddenException();
  }
  private respond(res: Response, result: Awaited<ReturnType<Sessions['create']>>) {
    res.cookie(cookie, result.token, {
      path,
      httpOnly: true,
      secure: this.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 30 * 86400000,
    });
    return result.body;
  }
  @Post('register') @limit register(@Body() dto: SignupDto) {
    return this.accounts.request(dto.email, dto.name);
  }
  @Post('forgot-password') @limit forgot(@Body() dto: EmailDto) {
    return this.accounts.request(dto.email);
  }
  @Post('reset-password') @limit reset(@Body() dto: CompleteDto) {
    return this.db.transaction(async (tx) => {
      await this.accounts.complete(tx, dto, 'reset');
      return { changed: true };
    });
  }
  @Post('verify') @limit async verify(
    @Body() dto: CompleteDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.check(req);
    return this.respond(
      res,
      await this.db.transaction(async (tx) =>
        this.sessions.create(
          tx,
          await this.accounts.complete(tx, dto, 'register'),
          req.get('user-agent') ?? 'Browser',
        ),
      ),
    );
  }
  @Post('login') @HttpCode(200) @limit async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.check(req);
    return this.respond(
      res,
      await this.db.transaction(async (tx) =>
        this.sessions.create(
          tx,
          await this.accounts.authenticate(tx, dto),
          req.get('user-agent') ?? 'Browser',
        ),
      ),
    );
  }
  @Post('refresh') @HttpCode(200) async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.check(req);
    return this.respond(res, await this.sessions.rotate(parse(req.headers.cookie ?? '')[cookie]));
  }
  @Get('sessions') @UseGuards(Access) devices(@Req() req: UserRequest) {
    return this.sessions.list(req.user);
  }
  @Delete('sessions/:id') @UseGuards(Access) remove(
    @Req() req: UserRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.sessions.revoke(req.user, id);
  }
  @Post('logout') @UseGuards(Access) logout(
    @Req() req: UserRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.check(req);
    res.clearCookie(cookie, { path });
    return this.sessions.revoke(req.user, req.user.sid);
  }
  @Post('logout-all') @UseGuards(Access) logoutAll(
    @Req() req: UserRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.check(req);
    res.clearCookie(cookie, { path });
    return this.sessions.revoke(req.user);
  }
}
