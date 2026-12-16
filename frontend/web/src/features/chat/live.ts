import { useEffect, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';
import type { ChatResult } from '@supportflow/contracts';

export type Connection = { socket: Socket; scope: string };
export async function send<T>(conn: Connection, op: string, fields: object = {}): Promise<T> {
  if (!conn.socket.connected) throw Error('Connection lost. Reconnect and try again.');
  const result: ChatResult<T> = await conn.socket
    .timeout(12000)
    .emitWithAck('chat', { op, ...fields });
  if (!result.ok) throw Error(result.error);
  return result.data;
}
export function useLive(scope: string, authenticate: () => Promise<object>) {
  const cache = useQueryClient();
  const [live, set] = useState<Connection>();
  const [error, fail] = useState('');
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    const socket = io(import.meta.env.VITE_API_URL || location.origin, {
      autoConnect: false,
      transports: ['websocket'],
      forceNew: true,
      auth: (cb) => {
        authenticate().then(
          (data) => {
            if (!disposed) cb(data);
          },
          () => {
            if (!disposed) cb({});
          },
        );
      },
    });
    const refresh = () => void cache.invalidateQueries({ queryKey: ['chat', scope] });
    function reconnect() {
      if (disposed) return;
      fail('Chat disconnected. Reconnecting…');
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!disposed && !socket.connected) socket.connect();
      }, 7000);
    }
    socket.on('connect', () => {
      clearTimeout(timer);
      fail('');
      set({ socket, scope });
      refresh();
    });
    socket.on('disconnect', reconnect);
    socket.on('connect_error', reconnect);
    socket.on('changed', refresh);
    socket.on('presence', refresh);
    socket.connect();
    return () => {
      disposed = true;
      clearTimeout(timer);
      socket.removeAllListeners();
      socket.disconnect();
      cache.removeQueries({ queryKey: ['chat', scope] });
    };
  }, [authenticate, scope, cache, attempt]);
  return { live, error, retry: () => retry((v) => v + 1) };
}
