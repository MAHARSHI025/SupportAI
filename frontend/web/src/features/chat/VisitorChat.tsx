import { useState, useCallback, useEffect, type CSSProperties } from 'react';
import { MessageCircle, X } from 'lucide-react';
import type { VisitorSession, Success } from '@supportflow/contracts';
import { Thread } from './Thread';
import { useLive } from './live';

function resumeKey(key: string) {
  try {
    const previous = localStorage.getItem(key);
    if (previous && /^[a-f0-9]{64}$/.test(previous)) return previous;
  } catch {
    /* Embedded storage may be disabled. */
  }
  const value = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Memory only. */
  }
  return value;
}
const embedded = window.parent !== window;
export default function VisitorChat() {
  const [origin, host] = useState(embedded ? '' : location.origin);
  const key = location.pathname.split('/')[2] ?? '';
  useEffect(() => {
    if (!embedded) return;
    function receive(event: MessageEvent) {
      if (
        event.source === window.parent &&
        event.data === 'supportflow:init' &&
        event.origin !== 'null'
      )
        host(event.origin);
    }
    window.addEventListener('message', receive);
    window.parent.postMessage('supportflow:ready', '*');
    return () => window.removeEventListener('message', receive);
  }, []);
  if (!origin || !/^[a-f0-9-]{36}$/.test(key)) return null;
  return <Widget key={origin + key} origin={origin} widgetKey={key} />;
}
function Widget({ origin, widgetKey }: { origin: string; widgetKey: string }) {
  const [session, start] = useState<VisitorSession>();
  const [resume] = useState(() => resumeKey('sf:chat:' + origin + ':' + widgetKey));
  const [open, expand] = useState(!embedded);
  const [count, unread] = useState(0);
  const auth = useCallback(async () => {
    const response = await fetch(
      (import.meta.env.VITE_API_URL ?? '') + '/api/v1/widgets/' + widgetKey + '/session',
      {
        method: 'POST',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ origin, resume }),
      },
    );
    if (!response.ok) {
      start(undefined);
      throw Error('Widget unavailable');
    }
    const result: Success<VisitorSession> = await response.json();
    start(result.data);
    return { token: result.data.token, visitor: true };
  }, [origin, resume, widgetKey]);
  const { live, error, retry } = useLive(widgetKey, auth);
  useEffect(() => {
    if (embedded)
      window.parent.postMessage(
        { type: 'supportflow:size', open, enabled: !!session, position: session?.widget.position },
        origin,
      );
  }, [open, session, origin]);
  if (!session)
    return embedded ? null : (
      <div className="sf-loading">
        {error ? 'Chat unavailable. Check widget visibility and allowed origins.' : 'Opening chat…'}
      </div>
    );
  const { widget, conversation } = session;
  return (
    <div
      className={'chat-host ' + (embedded ? 'embedded' : '')}
      style={{ '--chat-color': widget.color } as CSSProperties}
    >
      {embedded && !open && (
        <button aria-label="Open support chat" className="chat-launch" onClick={() => expand(true)}>
          <MessageCircle />
          {count > 0 && <b>{count}</b>}
        </button>
      )}
      <section className="chat-window" hidden={!open}>
        <div className="chat-title">
          <div>
            <strong>{widget.title}</strong>
            {!session.open && <small>Outside business hours · Leave us a message</small>}
          </div>
          {embedded && (
            <button aria-label="Minimize chat" onClick={() => expand(false)}>
              <X />
            </button>
          )}
        </div>
        {error && (
          <div role="alert">
            {error}
            <button onClick={retry}>Retry</button>
          </div>
        )}
        {live ? (
          <Thread
            conn={live}
            id={conversation}
            welcome={widget.welcome}
            visible={open}
            unread={unread}
          />
        ) : (
          <p>Connecting…</p>
        )}
      </section>
    </div>
  );
}
