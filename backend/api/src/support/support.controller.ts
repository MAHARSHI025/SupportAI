import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  Query,
  UseGuards,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import type { UserRequest } from '../identity/auth.controller';
import { Access } from '../identity/sessions';
import { PermissionGuard, Require } from '../identity/workspace.controller';
import { WorkspaceRepository } from '../identity/workspace.repository';
import {
  SettingsDto,
  DepartmentDto,
  EntryDto,
  FieldDto,
  CustomersQuery,
  CustomerDto,
  TicketsQuery,
  TicketDto,
  PageDto,
} from './dto';
import { catalog, settings, department, field, saveEntry } from './catalog';
import { customer, customers, saveCustomer } from './customers';
import { ticket, tickets, activities, saveTicket } from './tickets';
import type { Context } from './context';

@Controller('api/v1/workspaces/:id')
@UseGuards(Access, PermissionGuard)
export class SupportController {
  constructor(private readonly repo: WorkspaceRepository) {}
  private async run<T>(
    req: UserRequest,
    business: string,
    permission: string,
    work: (ctx: Context) => Promise<T>,
  ) {
    try {
      return await this.repo.scoped(req.user, business, permission, (tx, { permissions }) =>
        work({ tx, business, permissions, actor: req.user.id }),
      );
    } catch (error) {
      if (error instanceof Error && 'code' in error) {
        if (error.code === '23505') throw new ConflictException();
        if (error.code === '22P05' || error.code === '22021') throw new BadRequestException();
      }
      throw error;
    }
  }
  @Get('support')
  @Require('support:read')
  catalog(@Req() req: UserRequest, @Param('id') id: string) {
    return this.run(req, id, 'support:read', (ctx) => catalog(ctx));
  }
  @Put('settings')
  @Require('settings:manage')
  settings(@Req() req: UserRequest, @Param('id') id: string, @Body() data: SettingsDto) {
    return this.run(req, id, 'settings:manage', (ctx) => settings(ctx, data));
  }
  @Post('departments')
  @Require('routing:manage')
  department(@Req() req: UserRequest, @Param('id') id: string, @Body() data: DepartmentDto) {
    return this.run(req, id, 'routing:manage', (ctx) => department(ctx, data));
  }
  @Post('categories')
  @Require('routing:manage')
  category(@Req() req: UserRequest, @Param('id') id: string, @Body() data: EntryDto) {
    return this.run(req, id, 'routing:manage', (ctx) => saveEntry(ctx, 'ticket_categories', data));
  }
  @Post('fields')
  @Require('settings:manage')
  field(@Req() req: UserRequest, @Param('id') id: string, @Body() data: FieldDto) {
    return this.run(req, id, 'settings:manage', (ctx) => field(ctx, data));
  }
  @Get('customers')
  @Require('support:read')
  customers(@Req() req: UserRequest, @Param('id') id: string, @Query() data: CustomersQuery) {
    return this.run(req, id, 'support:read', (ctx) => customers(ctx, data));
  }
  @Get('customers/:target')
  @Require('support:read')
  customer(
    @Req() req: UserRequest,
    @Param('id') id: string,
    @Param('target', ParseUUIDPipe) target: string,
  ) {
    return this.run(req, id, 'support:read', (ctx) => customer(ctx, target));
  }
  @Post('customers')
  @Require('customer:write')
  addCustomer(@Req() req: UserRequest, @Param('id') id: string, @Body() data: CustomerDto) {
    return this.run(req, id, 'customer:write', (ctx) => saveCustomer(ctx, data));
  }
  @Put('customers/:target')
  @Require('customer:write')
  updateCustomer(
    @Req() req: UserRequest,
    @Param('id') id: string,
    @Param('target', ParseUUIDPipe) target: string,
    @Body() data: CustomerDto,
  ) {
    return this.run(req, id, 'customer:write', (ctx) => saveCustomer(ctx, data, target));
  }
  @Get('tickets')
  @Require('support:read')
  tickets(@Req() req: UserRequest, @Param('id') id: string, @Query() data: TicketsQuery) {
    return this.run(req, id, 'support:read', (ctx) => tickets(ctx, data));
  }
  @Get('tickets/:target')
  @Require('support:read')
  ticket(
    @Req() req: UserRequest,
    @Param('id') id: string,
    @Param('target', ParseUUIDPipe) target: string,
  ) {
    return this.run(req, id, 'support:read', (ctx) => ticket(ctx, target));
  }
  @Get('tickets/:target/activity')
  @Require('support:read')
  activities(
    @Req() req: UserRequest,
    @Param('id') id: string,
    @Param('target', ParseUUIDPipe) target: string,
    @Query() data: PageDto,
  ) {
    return this.run(req, id, 'support:read', (ctx) => activities(ctx, target, data));
  }
  @Post('tickets')
  @Require('ticket:write')
  addTicket(@Req() req: UserRequest, @Param('id') id: string, @Body() data: TicketDto) {
    return this.run(req, id, 'ticket:write', (ctx) => saveTicket(ctx, data));
  }
  @Put('tickets/:target')
  @Require('ticket:write')
  updateTicket(
    @Req() req: UserRequest,
    @Param('id') id: string,
    @Param('target', ParseUUIDPipe) target: string,
    @Body() data: TicketDto,
  ) {
    return this.run(req, id, 'ticket:write', (ctx) => saveTicket(ctx, data, target));
  }
}
