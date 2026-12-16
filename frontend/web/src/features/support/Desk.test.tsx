// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Routes, Route } from 'react-router';
import { api, cache } from '../../app/client';
import { Desk } from './Desk';
vi.mock('../../app/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../app/client')>()),
  api: vi.fn(),
}));
const account = { name: 'Dee', email: 'dee@example.test', id: 'a' };
const customer = { name: 'Casey', email: 'casey@example.test', id: 'c', active: true };
const base = '/workspaces/w';
const config = {
  settings: { name: 'Team', timezone: 'UTC' },
  permissions: [],
  fields: [
    { id: 'cost', target: 'ticket', kind: 'number', name: 'Cost', active: true, required: true },
  ],
  categories: [],
  departments: [{ name: 'Sales', active: true, id: 'sales', members: ['a'] }],
  agents: [
    { ...account, workload: 0 },
    { id: 'b', name: 'Ben', workload: 3 },
  ],
};
afterEach(() => {
  cleanup();
  cache.clear();
  vi.resetAllMocks();
});
function show(path: string) {
  render(
    <QueryClientProvider client={cache}>
      <MemoryRouter initialEntries={['/w/w/' + path]}>
        <Routes>
          <Route
            path="/w/:id/*"
            element={
              <Desk
                workspace={{ id: 'w', name: 'Team', role: 'agent', timezone: 'UTC' }}
                user={account}
              >
                Team members
              </Desk>
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
test('agent chooses a customer and a department, then submits a typed, assigned ticket', async () => {
  vi.mocked(api).mockImplementation(async (url, body) => {
    if (url === base + '/support') return config;
    if (url.startsWith(base + '/customers?')) return { items: [customer], more: false };
    if (url === base + '/customers/c') return customer;
    if (url === base + '/tickets' && body) return { id: 't', version: 1 };
    if (url === base + '/tickets/t')
      return {
        id: 't',
        number: 'SF-00001',
        version: 1,
        customerName: 'Casey',
        customerId: 'c',
        source: 'manual',
        status: 'assigned',
        subject: 'Refund',
        description: 'Duplicate',
        priority: 'medium',
        agentId: 'a',
        createdAt: '2026-12-01',
        fields: { cost: 9 },
      };
    return { items: [], more: false };
  });
  show('tickets/new');
  fireEvent.click(await screen.findByRole('button', { name: /Casey/ }, { timeout: 5000 }));
  expect(screen.queryByText('Settings')).toBeNull();
  fireEvent.change(await screen.findByLabelText('Subject'), { target: { value: 'Refund' } });
  fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Duplicate' } });
  fireEvent.change(screen.getByLabelText(/Department/), { target: { value: 'sales' } });
  expect(screen.queryByText(/Ben/)).toBeNull();
  fireEvent.change(screen.getByLabelText(/Assignee/), { target: { value: 'a' } });
  fireEvent.change(screen.getByLabelText(/Cost/), { target: { value: '9' } });
  fireEvent.click(screen.getByRole('button', { name: 'Create ticket' }));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      base + '/tickets',
      expect.objectContaining({
        status: 'assigned',
        agentId: 'a',
        departmentId: 'sales',
        customerId: 'c',
        fields: { cost: 9 },
      }),
      'POST',
    ),
  );
  await screen.findByText('SF-00001');
  await screen.findByText('Activity');
});
test('workspace opens on the queue and supports the first customer journey', async () => {
  vi.mocked(api).mockImplementation(async (url) =>
    url.endsWith('/support') ? config : { items: [], more: false },
  );
  show('');
  await screen.findByText('No tickets yet');
  fireEvent.click(screen.getByRole('link', { name: 'New ticket' }));
  fireEvent.click(await screen.findByRole('link', { name: 'Add customer' }));
  await screen.findByText('Continue to ticket');
});
