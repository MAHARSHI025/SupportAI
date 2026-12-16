import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
  CanActivate,
  ExecutionContext,
  Injectable,
  SetMetadata,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { isUUID } from 'class-validator';
import type { UserRequest } from './auth.controller';
import { Access } from './sessions';
import { Mail } from './mail';
import { WorkspaceRepository } from './workspace.repository';
import { CreateDto, InviteDto, RoleDto } from './dto';

export const Require = (permission: string) => SetMetadata('permission', permission);
@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly repo: WorkspaceRepository,
  ) {}
  async canActivate(ctx: ExecutionContext) {
    const permission = this.reflector.get<string>('permission', ctx.getHandler());
    const request = ctx.switchToHttp().getRequest<UserRequest>();
    const id = request.params.id;
    if (!permission || typeof id !== 'string' || !isUUID(id)) throw new ForbiddenException();
    return this.repo.scoped(request.user, id, permission, async () => true);
  }
}
@Controller('api/v1/workspaces')
@UseGuards(Access)
export class WorkspaceController {
  constructor(
    private readonly repo: WorkspaceRepository,
    private readonly mail: Mail,
  ) {}
  @Get() list(@Req() req: UserRequest) {
    return this.repo.list(req.user);
  }
  @Post() create(@Req() req: UserRequest, @Body() dto: CreateDto) {
    return this.repo.create(req.user, dto);
  }
  @Post(':id/accept') accept(@Req() req: UserRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.repo.accept(req.user, id);
  }
  @Get(':id/team')
  @UseGuards(PermissionGuard)
  @Require('team:read')
  team(@Req() req: UserRequest, @Param('id') id: string) {
    return this.repo.team(req.user, id);
  }
  @Post(':id/invitations')
  @UseGuards(PermissionGuard)
  @Require('agent:manage')
  async invite(@Req() req: UserRequest, @Param('id') id: string, @Body() dto: InviteDto) {
    const result = await this.repo.invite(req.user, id, dto);
    await this.mail.send(
      dto.email,
      'Join a SupportFlow AI workspace',
      'Sign in or create an account with this address to review your invitation. It expires in seven days.',
      '/workspaces',
    );
    return result;
  }
  @Patch(':id/members/:target')
  @UseGuards(PermissionGuard)
  @Require('role:manage')
  change(
    @Req() req: UserRequest,
    @Param('id') id: string,
    @Param('target', ParseUUIDPipe) target: string,
    @Body() dto: RoleDto,
  ) {
    return this.repo.changeRole(req.user, id, target, dto.role);
  }
}
