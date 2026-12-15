import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { Check, Checks } from '@supportflow/contracts';
import { Stores } from '@supportflow/database';

export class NotReady extends ServiceUnavailableException {
  constructor(readonly checks: Checks) {
    super();
  }
}

async function check(probe: Promise<void>): Promise<Check> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      probe.then(
        (): Check => 'up',
        (): Check => 'down',
      ),
      new Promise<Check>((resolve) => {
        timer = setTimeout(() => resolve('down'), 3000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

@Injectable()
export class HealthService {
  constructor(private readonly stores: Stores) {}
  private inFlight?: Promise<Checks>;
  async readiness() {
    // Concurrent probes share one set of database calls.
    this.inFlight ??= this.probe().finally(() => {
      this.inFlight = undefined;
    });
    const checks = await this.inFlight;
    if (Object.values(checks).includes('down')) throw new NotReady(checks);
    return { status: 'ready' as const, checks };
  }
  private async probe(): Promise<Checks> {
    const [postgres, mongo, redis] = await Promise.all([
      check(this.stores.postgres()),
      check(this.stores.mongodb()),
      check(this.stores.pingRedis()),
    ]);
    return { postgres, mongo, redis };
  }
}
