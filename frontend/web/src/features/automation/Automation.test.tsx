// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { render, fireEvent, screen, cleanup, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import type { Catalog } from '@supportflow/contracts';
import { DeskContext } from '../support/shared';
import { api } from '../../app/client';
import Automation from './Automation';
import { Notifications } from './Notifications';

vi.mock('../../app/client', () => ({ api: vi.fn(), explain: () => 'Request failed' }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
const cfg: Catalog = {
  permissions: ['settings:manage'],
  settings: {
    timezone: 'UTC',
    version: 0,
    prefix: 'SF',
    language: 'en',
    name: 'Desk',
    hours: [],
    holidays: [],
  },
  fields: [],
  agents: [],
  departments: [],
  categories: [],
};
function show(page: 'settings' | 'notifications') {
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <DeskContext.Provider value={{ ...cfg, base: '/workspaces/a', root: '/w/a', me: 'staff' }}>
          {page === 'settings' ? <Automation /> : <Notifications />}
        </DeskContext.Provider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}
test('automation saves one versioned draft across the routing, deadline and rule tabs', async () => {
  const policy = {
    strategy: 'manual',
    onlyOnline: false,
    version: 2,
    agents: [],
    businessHours: false,
    rules: [],
    targets: [],
  };
  vi.mocked(api).mockResolvedValue({
    policy,
    runs: [],
    failed: 0,
    pending: 0,
    active: 0,
    breaches: 0,
    met: 0,
  });
  show('settings');
  fireEvent.change(await screen.findByLabelText(/Assignment strategy/), {
    target: { value: 'round_robin' },
  });
  fireEvent.click(screen.getByText('Service targets'));
  fireEvent.click(screen.getByText('Add service target'));
  fireEvent.click(screen.getByText('Rules'));
  fireEvent.click(screen.getByText('Add rule'));
  fireEvent.click(screen.getByText('Save automation'));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      '/workspaces/a/automation',
      expect.objectContaining({
        version: 2,
        strategy: 'round_robin',
        targets: [expect.objectContaining({ priority: 'high' })],
        rules: [expect.objectContaining({ trigger: 'created' })],
      }),
      'PUT',
    ),
  );
});
test('personal feed marks updates as read and opens a ticket', async () => {
  vi.mocked(api).mockResolvedValue({
    unread: 1,
    inApp: true,
    email: false,
    items: [
      {
        message: 'SLA warning',
        id: 'n',
        ticketId: 't',
        createdAt: '2026-12-01T00:00:00Z',
        read: false,
        delivery: 'none',
      },
    ],
  });
  show('notifications');
  fireEvent.click(screen.getByText('Notifications'));
  const link = await screen.findByRole('link', { name: /SLA warning/ });
  expect(link.getAttribute('href')).toBe('/w/a/tickets/t');
  fireEvent.click(link);
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith('/workspaces/a/notifications/read', { notice: 'n' }),
  );
});
