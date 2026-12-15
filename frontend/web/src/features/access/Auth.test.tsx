// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { Auth } from './Auth';
import { api } from '../../app/client';
vi.mock('../../app/client', () => ({ api: vi.fn(), explain: () => 'Request failed' }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
test('invalid signup stays on the form without a network call', async () => {
  render(
    <MemoryRouter>
      <Auth mode="signup" onSignIn={vi.fn()} />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Continue with email' }));
  await screen.findByText('Enter a valid email address.');
  expect(api).not.toHaveBeenCalled();
});
test('registration leads to an inbox prompt and allows corrections', async () => {
  vi.mocked(api).mockResolvedValue({ sent: true });
  render(
    <MemoryRouter>
      <Auth mode="signup" onSignIn={vi.fn()} />
    </MemoryRouter>,
  );
  fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Drew Lee' } });
  fireEvent.change(screen.getByLabelText('Work email'), { target: { value: 'drew@example.test' } });
  fireEvent.click(screen.getByRole('button', { name: 'Continue with email' }));
  await screen.findByText('Check your inbox');
  expect(api).toHaveBeenCalledWith('/auth/register', {
    name: 'Drew Lee',
    email: 'drew@example.test',
  });
  fireEvent.click(screen.getByRole('button', { name: 'Resend or change email' }));
  expect(screen.getByDisplayValue('drew@example.test')).toBeTruthy();
});
test('login reports errors without navigating', async () => {
  const signed = vi.fn();
  vi.mocked(api).mockRejectedValue(new Error());
  render(
    <MemoryRouter>
      <Auth mode="login" onSignIn={signed} />
    </MemoryRouter>,
  );
  fireEvent.change(screen.getByLabelText('Work email'), { target: { value: 'drew@example.test' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'invalid' } });
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
  await screen.findByRole('alert');
  expect(signed).not.toHaveBeenCalled();
});
