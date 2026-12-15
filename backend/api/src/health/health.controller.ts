import { Controller, Get, Header } from '@nestjs/common';
import { ApiOkResponse, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import { HealthService } from './health.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}
  @Get('live')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ description: 'API process is responding' })
  live() {
    return { status: 'live' };
  }
  @Get('ready')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ description: 'PostgreSQL with vector, MongoDB and Redis available' })
  @ApiServiceUnavailableResponse({ description: 'One or more dependencies failed a probe' })
  ready() {
    return this.health.readiness();
  }
}
