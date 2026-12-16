// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClientProvider, QueryClient } from '@tanstack/react-query';
import { Thread } from './Thread';
import { send, type Connection } from './live';
vi.mock('./live', () => ({ send: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
const conn = { scope: 'test', socket: { on: vi.fn(), off: vi.fn() } } as unknown as Connection;
const head = { messages: [], read: 0, unread: 0, online: true, more: false, closed: false };
function show(staff = false) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Thread conn={conn} id="one" staff={staff} welcome="Welcome" />
    </QueryClientProvider>,
  );
}
test('an anonymous visitor retries the same message after a lost acknowledgement', async () => {
  const writes: object[] = [];
  vi.mocked(send).mockImplementation(async (_c, op, fields) => {
    if (op === 'send') {
      writes.push(fields!);
      if (writes.length === 1) throw Error('Timed out');
      return { seq: 1 };
    }
    return head;
  });
  show();
  fireEvent.click(await screen.findByText('Start chat'));
  expect(screen.queryByText('Internal note')).toBeNull();
  fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Help with delivery' } });
  fireEvent.click(screen.getByLabelText('Send message'));
  await screen.findByRole('alert');
  fireEvent.click(screen.getByLabelText('Send message'));
  await waitFor(() => expect(writes).toHaveLength(2));
  expect(writes[1]).toEqual(writes[0]);
  expect(writes[1]).toMatchObject({
    id: 'one',
    internal: false,
    body: 'Help with delivery',
    clientId: expect.any(String),
  });
});
test('agent can send a private note without a public typing signal', async () => {
  vi.mocked(send).mockResolvedValue(head);
  show(true);
  fireEvent.click(await screen.findByText('Internal note'));
  fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Check account' } });
  fireEvent.click(screen.getByLabelText('Send message'));
  await waitFor(() =>
    expect(send).toHaveBeenCalledWith(
      conn,
      'send',
      expect.objectContaining({ internal: true, body: 'Check account' }),
    ),
  );
  expect(send).not.toHaveBeenCalledWith(conn, 'typing', expect.anything());
});
test('a closed chat offers a rating instead of a composer', async () => {
  vi.mocked(send).mockResolvedValue({ ...head, closed: true });
  show();
  fireEvent.click(await screen.findByText('5 ★'));
  expect(screen.queryByLabelText('Message')).toBeNull();
  expect(send).toHaveBeenCalledWith(conn, 'rate', { id: 'one', rating: 5 });
});
