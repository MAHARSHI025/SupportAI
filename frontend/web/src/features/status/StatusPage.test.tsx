// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { getHealth } from './api';
import { StatusPage } from './StatusPage';
vi.mock('./api', () => ({ getHealth: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
function show() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <StatusPage />
    </QueryClientProvider>,
  );
}
test('distinguishes a dependency failure from API failure', async () => {
  vi.mocked(getHealth).mockResolvedValue({
    running: true,
    checks: { postgres: 'up', mongo: 'down', redis: 'up' },
  });
  show();
  expect(screen.getByText('Checking services')).toBeTruthy();
  await screen.findByText('Service disruption');
  expect(screen.getAllByText('Operational')).toHaveLength(3);
  expect(screen.getByText('Unavailable').closest('li')?.textContent).toContain('MongoDB');
});
test('a failed check can recover on manual retry', async () => {
  vi.mocked(getHealth)
    .mockRejectedValueOnce(new Error())
    .mockResolvedValue({ running: true, checks: { postgres: 'up', mongo: 'up', redis: 'up' } });
  show();
  await screen.findByText('API unavailable');
  expect(screen.getAllByText('Unknown')).toHaveLength(3);
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await screen.findByText('All systems operational');
  expect(screen.getAllByText('Operational')).toHaveLength(4);
});
