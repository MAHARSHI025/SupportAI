import axios from 'axios';
import type { Readiness, Success } from '@supportflow/contracts';

const client = axios.create({ baseURL: import.meta.env.VITE_API_URL ?? '/', timeout: 6000 });

export async function getHealth(signal: AbortSignal) {
  const [live, ready] = await Promise.allSettled([
    client.get<Success<{ status: string }>>('health/live', { signal }),
    client.get<Readiness>('health/ready', {
      signal,
      validateStatus: (s) => s === 200 || s === 503,
    }),
  ]);
  const running = live.status === 'fulfilled' && live.value.data?.data?.status === 'live';
  const response = ready.status === 'fulfilled' ? ready.value.data : undefined;
  const checks = response?.success
    ? response.data?.checks
    : response?.code === 'NOT_READY'
      ? response.checks
      : undefined;
  if (!running && !checks) throw new Error('API unavailable');
  return { running, checks };
}
