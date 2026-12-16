// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Confirmation, notify, Toasts } from './Feedback';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test('toasts deduplicate, dismiss and expire', () => {
  vi.useFakeTimers();
  render(<Toasts />);
  act(() => {
    notify('Saved');
    notify('Saved');
    notify('Failed', true);
  });
  expect(screen.getByText('Saved')).toBeTruthy();
  fireEvent.click(screen.getAllByLabelText('Dismiss notification')[0]!);
  expect(screen.queryByText('Saved')).toBeNull();
  act(() => {
    vi.advanceTimersByTime(7000);
  });
  expect(screen.queryByText('Failed')).toBeNull();
});

test('cancelling a confirmation leaves the action untouched', () => {
  const run = vi.fn();
  const close = vi.fn();
  const decision = { title: 'Log out?', description: 'End session', action: 'Log out', run };
  HTMLDialogElement.prototype.showModal ??= vi.fn();
  HTMLDialogElement.prototype.close ??= vi.fn();
  render(<Confirmation decision={decision} close={close} />);
  fireEvent.click(screen.getByText('Cancel'));
  expect(close).toHaveBeenCalledOnce();
  expect(run).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Log out'));
  expect(run).toHaveBeenCalledOnce();
});
