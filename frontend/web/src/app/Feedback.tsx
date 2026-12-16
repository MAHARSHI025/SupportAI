import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CircleCheck, CircleAlert, X } from 'lucide-react';

type Notice = { message: string; error: boolean; id: number };
let sequence = 0;
export function notify(message: string, error = false) {
  window.dispatchEvent(
    new CustomEvent<Notice>('sf-notice', { detail: { message, error, id: ++sequence } }),
  );
}

export function Toasts() {
  const [items, set] = useState<Notice[]>([]);
  useEffect(() => {
    function receive(event: Event) {
      const item = (event as CustomEvent<Notice>).detail;
      set((old) => [...old.filter((n) => n.message !== item.message).slice(-2), item]);
    }
    window.addEventListener('sf-notice', receive);
    return () => window.removeEventListener('sf-notice', receive);
  }, []);
  return (
    <div className="sf-toasts" aria-live="polite" aria-relevant="additions">
      {items.map((item) => (
        <Toast
          key={item.id}
          item={item}
          remove={() => set((old) => old.filter((n) => n.id !== item.id))}
        />
      ))}
    </div>
  );
}
function Toast({ item, remove }: { item: Notice; remove: () => void }) {
  const [paused, pause] = useState(false);
  useEffect(() => {
    if (paused) return;
    const id = setTimeout(remove, item.error ? 7000 : 4000);
    return () => clearTimeout(id);
  }, [item.error, paused, remove]);
  return (
    <div
      className={'sf-toast' + (item.error ? ' error' : '')}
      onPointerEnter={() => pause(true)}
      onPointerLeave={() => pause(false)}
      onFocus={() => pause(true)}
      onBlur={() => pause(false)}
    >
      {item.error ? <CircleAlert /> : <CircleCheck />}
      {item.message}
      <button aria-label="Dismiss notification" onClick={remove}>
        <X size={16} />
      </button>
    </div>
  );
}
export function Popup({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className="sf-popup"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div>
        <div className="sf-popup-title">
          <strong>{title}</strong>
          <button aria-label="Close dialog" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export type Decision = { title: string; description: string; action: string; run: () => void };
export function Confirmation({
  decision,
  close,
}: {
  decision: Decision | null;
  close: () => void;
}) {
  if (!decision) return null;
  return (
    <Popup title={decision.title} close={close}>
      <p>{decision.description}</p>
      <div className="sf-confirm">
        <button onClick={close}>Cancel</button>
        <button
          onClick={() => {
            close();
            decision.run();
          }}
        >
          {decision.action}
        </button>
      </div>
    </Popup>
  );
}
