import { useRef, useState, useEffect } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Paperclip, Send, Reply, Download, X, LockKeyhole } from 'lucide-react';
import type { History, ChatMessage } from '@supportflow/contracts';
import { type Connection, send } from './live';
import './chat.css';

interface Props {
  conn: Connection;
  id: string;
  staff?: boolean;
  timezone?: string;
  welcome?: string;
  visible?: boolean;
  unread?: (n: number) => void;
}
import { notify } from '../../app/Feedback';
export function Thread({
  conn,
  id,
  staff = false,
  timezone,
  welcome,
  visible = true,
  unread,
}: Props) {
  const [text, set] = useState('');
  const [internal, note] = useState(false);
  const [file, attach] = useState<File>();
  const [reply, quote] = useState<ChatMessage>();
  const [busy, saving] = useState(false);
  const [typing, indicator] = useState(false);
  const [error, fail] = useState('');
  const [focus, focused] = useState(document.visibilityState === 'visible');
  const [contact, identify] = useState<{ name: string; email: string }>();
  const box = useRef<HTMLDivElement>(null);
  const last = useRef(0);
  const token = useRef('');
  const history = useInfiniteQuery({
    queryKey: ['chat', conn.scope, 'history', id],
    queryFn: ({ pageParam }) => send<History>(conn, 'history', { id, before: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (p) => (p.more ? p.messages[0]?.seq : undefined),
    refetchInterval: 30000,
    retry: false,
  });
  const head = history.data?.pages[0];
  const messages =
    history.data?.pages
      .slice()
      .reverse()
      .flatMap((p) => p.messages) ?? [];
  const latest = messages.at(-1)?.seq;
  useEffect(() => {
    const change = () => focused(document.visibilityState === 'visible' && document.hasFocus());
    document.addEventListener('visibilitychange', change);
    window.addEventListener('focus', change);
    window.addEventListener('blur', change);
    let timer: ReturnType<typeof setTimeout>;
    function incoming(thread: string) {
      if (thread === id) {
        indicator(true);
        clearTimeout(timer);
        timer = setTimeout(() => indicator(false), 2500);
      }
    }
    conn.socket.on('typing', incoming);
    return () => {
      clearTimeout(timer);
      conn.socket.off('typing', incoming);
      document.removeEventListener('visibilitychange', change);
      window.removeEventListener('focus', change);
      window.removeEventListener('blur', change);
    };
  }, [conn, id]);
  useEffect(() => {
    unread?.(head?.unread ?? 0);
  }, [head?.unread, unread]);
  useEffect(() => {
    if (!visible) return;
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
    if (focus && latest && head?.unread)
      void send(conn, 'read', { id, seq: latest }).catch(() =>
        fail('Could not mark messages read.'),
      );
  }, [latest, visible, focus, conn, id, head?.unread]);
  function reset() {
    token.current = '';
    fail('');
  }
  async function submit() {
    if (busy || (!file && !text.trim())) return;
    saving(true);
    fail('');
    token.current ||= crypto.randomUUID();
    try {
      await send(conn, 'send', {
        id,
        clientId: token.current,
        body: text.trim(),
        internal,
        reply: reply?.seq,
        contact,
        file: file ? { name: file.name, bytes: await file.arrayBuffer() } : undefined,
      });
      set('');
      quote(undefined);
      attach(undefined);
      reset();
      note(false);
      void history.refetch();
    } catch (e) {
      notify('Message failed. Retry to resend.', true);
      fail(e instanceof Error ? e.message + ' Retry to resend.' : 'Message failed. Retry.');
    } finally {
      saving(false);
    }
  }
  async function download(m: ChatMessage) {
    if (!m.file) return;
    try {
      const result = await send<{ bytes: ArrayBuffer }>(conn, 'download', { id, seq: m.seq });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(
        new Blob([result.bytes], { type: 'application/octet-stream' }),
      );
      link.download = m.file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    } catch {
      notify('Unable to download this file', true);
      fail('Unable to download this file.');
    }
  }
  if (!head)
    return history.error ? (
      <div role="alert">
        Unable to open chat. <button onClick={() => void history.refetch()}>Retry</button>
      </div>
    ) : (
      <p role="status">Loading messages…</p>
    );
  return (
    <div className="sf-thread">
      <div className="chat-presence">
        <i className={head.online ? 'available' : ''} />
        {staff
          ? head.online
            ? 'Visitor online'
            : 'Visitor offline'
          : head.online
            ? 'Support online'
            : 'Leave a message for our team'}
        {typing && <span>Typing…</span>}
      </div>
      <div className="chat-history" ref={box} role="log" aria-label="Conversation">
        {history.hasNextPage && (
          <button
            disabled={history.isFetchingNextPage}
            onClick={() => void history.fetchNextPage()}
          >
            Load earlier messages
          </button>
        )}
        {welcome && <div className="chat-bubble">{welcome}</div>}
        {messages.map((m) => {
          const mine = m.side === (staff ? 'staff' : 'visitor');
          return (
            <article
              key={m.seq}
              className={'chat-row ' + (mine ? 'mine ' : '') + (m.internal ? 'private' : '')}
            >
              <small>
                {m.internal ? 'Internal note · ' : ''}
                {m.author} ·{' '}
                {new Date(m.time).toLocaleString(undefined, {
                  dateStyle: 'short',
                  timeStyle: 'short',
                  timeZone: timezone,
                })}
              </small>
              <div className="chat-bubble">
                {m.reply && (
                  <blockquote>
                    {m.reply.author} · {m.reply.body}
                  </blockquote>
                )}
                {m.body}
                {m.file && (
                  <button type="button" className="chat-link" onClick={() => void download(m)}>
                    <Download size={14} />
                    {m.file.name}
                  </button>
                )}
              </div>
              <small>
                {mine && !m.internal && (m.seq <= head.read ? 'Read' : 'Sent')}
                {!head.closed && !m.internal && (
                  <button
                    title="Reply"
                    aria-label={'Reply to message ' + m.seq}
                    onClick={() => {
                      quote(m);
                      reset();
                    }}
                  >
                    <Reply size={14} />
                  </button>
                )}
              </small>
            </article>
          );
        })}
      </div>
      {(error || history.error) && (
        <div role="alert">{error || 'Sync failed. Refresh to try again.'}</div>
      )}
      {head.closed ? (
        <div className="chat-footer">
          Conversation closed
          {!staff && (
            <div>
              {head.rating ? (
                'Thanks for rating us ' + head.rating + '/5'
              ) : (
                <>
                  <p>How was your experience?</p>
                  {[1, 2, 3, 4, 5].map((r) => (
                    <button
                      key={r}
                      onClick={() =>
                        void send(conn, 'rate', { id, rating: r }).catch(() =>
                          fail('Could not save rating.'),
                        )
                      }
                    >
                      {r} ★
                    </button>
                  ))}
                </>
              )}
            </div>
          )}
        </div>
      ) : !staff && !messages.length && !contact ? (
        <form
          className="chat-identify"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            identify({ name: String(f.get('name')), email: String(f.get('email')) });
          }}
        >
          <label>
            Name (optional)
            <input name="name" maxLength={80} />
          </label>
          <label>
            Email (optional)
            <input name="email" type="email" maxLength={254} />
          </label>
          <button className="chat-primary">Start chat</button>
        </form>
      ) : (
        <form
          className={'chat-compose ' + (internal ? 'private' : '')}
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          {staff && (
            <button
              type="button"
              aria-pressed={internal}
              disabled={busy}
              onClick={() => {
                note(!internal);
                reset();
              }}
            >
              <LockKeyhole size={13} />
              {internal ? 'Internal note on' : 'Internal note'}
            </button>
          )}
          {reply && (
            <button
              type="button"
              onClick={() => {
                quote(undefined);
                reset();
              }}
            >
              Replying to {reply.author}
              <X size={13} />
            </button>
          )}
          {file && (
            <button
              type="button"
              onClick={() => {
                attach(undefined);
                reset();
              }}
            >
              {file.name}
              <X size={13} />
            </button>
          )}
          <textarea
            rows={2}
            maxLength={4000}
            aria-label="Message"
            disabled={busy}
            placeholder={internal ? 'Only visible to your team' : 'Write a message…'}
            value={text}
            onChange={(e) => {
              set(e.target.value);
              reset();
              if (!internal && Date.now() - last.current > 1600) {
                last.current = Date.now();
                void send(conn, 'typing', { id }).catch(() => {});
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void submit();
              }
            }}
          />
          <div className="chat-buttons">
            <label title="Attach file">
              <Paperclip size={16} /> PNG, JPG or TXT · 1 MB
              <input
                type="file"
                aria-label="Attach file"
                accept=".png,.jpg,.jpeg,.txt"
                disabled={busy}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  reset();
                  if (
                    f &&
                    (!f.size ||
                      f.size > 1048576 ||
                      !/^[\p{L}\p{N} _-]+\.(png|jpe?g|txt)$/iu.test(f.name))
                  ) {
                    fail('Choose a PNG, JPG or TXT up to 1 MB with a simple filename.');
                    return;
                  }
                  attach(f);
                }}
              />
            </label>
            <button
              className="chat-primary"
              disabled={busy || (!file && !text.trim())}
              aria-label="Send message"
            >
              <Send size={15} />
              {busy ? 'Sending…' : internal ? 'Note' : 'Send'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
