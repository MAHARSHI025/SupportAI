import axios from 'axios';
import type { SignIn, Success } from '@supportflow/contracts';
import { notify } from './Feedback';
import { MutationCache, QueryClient } from '@tanstack/react-query';

export const cache = new QueryClient({
  mutationCache: new MutationCache({ onError: (error) => notify(explain(error), true) }),
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
});
const http = axios.create({
  baseURL: (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '') + '/api/v1',
  timeout: 15000,
  withCredentials: true,
  headers: { 'X-SupportFlow': 'web' },
});
let session: SignIn | undefined;
export async function chatAccess() {
  const raw = session?.accessToken;
  if (raw) {
    const payload = JSON.parse(atob(raw.split('.')[1]!.replaceAll('-', '+').replaceAll('_', '/')));
    if (payload.exp * 1000 > Date.now() + 10000) return raw;
  }
  return (await restore()).accessToken;
}
let pending: Promise<SignIn> | undefined;
const channel =
  typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('supportflow:session');
if (channel) channel.onmessage = () => location.reload();
export function remember(next?: SignIn) {
  cache.clear();
  session = next;
  channel?.postMessage('session-changed');
}
async function rotate() {
  const { data } = await http.post<Success<SignIn>>('/auth/refresh');
  if (session && session.user.id !== data.data.user.id) {
    location.reload();
    throw Error('Account changed');
  }
  session = data.data;
  return session;
}
async function coordinated(): Promise<SignIn> {
  if (navigator.locks)
    return await navigator.locks.request(
      'supportflow-refresh',
      { signal: AbortSignal.timeout(10000) },
      rotate,
    );
  return rotate();
}
export function restore(): Promise<SignIn> {
  pending ??= coordinated().finally(() => {
    pending = undefined;
  });
  return pending;
}
export async function api<T>(
  url: string,
  body?: unknown,
  method = body ? 'POST' : 'GET',
  retry = true,
): Promise<T> {
  const token = session?.accessToken;
  try {
    const result = await http.request<Success<T>>({
      url,
      data: body,
      method,
      headers: token ? { Authorization: 'Bearer ' + token } : {},
    });
    return result.data.data;
  } catch (e) {
    if (retry && token && axios.isAxiosError(e) && e.response?.status === 401) {
      try {
        if (session?.accessToken === token) await restore();
      } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 401) location.assign('/login');
        throw error;
      }
      return api<T>(url, body, method, false);
    }
    throw e;
  }
}
export function explain(error: unknown) {
  const code = axios.isAxiosError(error) ? error.response?.status : undefined;
  return (
    (
      {
        400: 'Check your details. Email links expire after 30 minutes and can only be used once.',
        401: 'The email or password is incorrect.',
        403: 'You don’t have permission for this action.',
        404: 'This workspace or invitation is no longer available.',
        409: 'This person already belongs to the workspace.',
        429: 'Too many attempts. Try again in a minute.',
        503: 'Service unavailable. Check your mail and database services.',
      } as Record<number, string>
    )[code ?? 0] ?? 'Unable to connect. Please try again.'
  );
}
