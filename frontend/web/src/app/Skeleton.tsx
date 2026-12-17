type Variant = 'page' | 'cards' | 'list' | 'thread' | 'inline';

export function Skeleton({ variant = 'list', label = 'Loading content' }: { variant?: Variant; label?: string }) {
  return (
    <div className={`sf-skeleton sf-skeleton-${variant}`} role="status" aria-label={label}>
      <span className="sr-only">{label}…</span>
      {variant === 'page' && <div className="sf-skeleton-header"><i /><i /></div>}
      {variant === 'thread' ? (
        <div className="sf-skeleton-messages">{Array.from({ length: 4 }, (_, i) => <i key={i} />)}</div>
      ) : variant === 'inline' ? <i /> : (
        <div className="sf-skeleton-items">{Array.from({ length: variant === 'cards' ? 3 : 4 }, (_, i) => <div key={i} className="sf-skeleton-item"><i /><span><i /><i /></span></div>)}</div>
      )}
    </div>
  );
}
