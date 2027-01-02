import { useId, useLayoutEffect, useRef, type ComponentProps, type ReactNode } from 'react';
import { X, LoaderCircle, CircleAlert } from 'lucide-react';

type Content = { children: ReactNode };
type ButtonProps = ComponentProps<'button'> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'destructive';
  loading?: boolean;
};

export function Button({ variant = 'primary', loading, disabled, className = '', children, ...props }: ButtonProps) {
  return <button type="button" {...props} className={`btn ${variant} ${className}`} disabled={loading || disabled} aria-busy={loading}>
    {loading && <LoaderCircle aria-hidden="true" />}{children}
  </button>;
}

export function IconButton({ label, ...props }: ButtonProps & { label: string }) {
  return <Button variant="ghost" title={label} aria-label={label} {...props} className={`icon ${props.className ?? ''}`} />;
}

export function Wordmark() {
  const id = useId();
  return <><svg width="36" height="36" viewBox="0 0 40 40" aria-hidden="true" fill="none">
    <linearGradient id={id} x1="0" y1="1" x2="1" y2="0"><stop stopColor="var(--color-primary)"/><stop offset="1" stopColor="var(--color-secondary)"/></linearGradient>
    <g stroke={`url(#${id})`} strokeLinecap="round"><ellipse cx="20" cy="20" rx="19" ry="9" transform="rotate(-35 20 20)" strokeWidth="2.5"/><path d="M11 32 20 5l9 27" strokeWidth="4"/></g>
    <circle cx="34" cy="9" r="3.5" fill="var(--color-secondary)"/>
  </svg><span>LifeAxis</span></>;
}

export function Card({ children, className = '' }: Content & { className?: string }) {
  return <section className={`card ${className}`}>{children}</section>;
}

export function StatCard({ label, icon, value, detail, children }: Content & { label: string; icon: ReactNode; value: ReactNode; detail: string }) {
  return <Card className="stat"><div className="stat-label">{icon}{label}</div><strong>{value}</strong><small>{detail}</small>{children}</Card>;
}

export function PageHeader({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return <div className="page-title"><div><h1>{title}</h1>{children}</div>{actions}</div>;
}

export function SectionHeader({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="section-title"><h2>{title}</h2>{children}</div>;
}

type FieldProps = { label: string; error?: string } & (
  | ({ kind?: 'input' } & ComponentProps<'input'>)
  | ({ kind: 'select' } & ComponentProps<'select'>)
  | ({ kind: 'textarea' } & ComponentProps<'textarea'>)
);

export function Field({ label, error, ...props }: FieldProps) {
  const id = useId();
  const common = { id, 'aria-invalid': !!error, 'aria-describedby': error ? `${id}-error` : undefined };
  function control() {
    if (props.kind === 'select') {
      const { kind, ...rest } = props;
      return <select data-kind={kind} {...rest} {...common} />;
    }
    if (props.kind === 'textarea') {
      const { kind, ...rest } = props;
      return <textarea data-kind={kind} {...rest} {...common} />;
    }
    const { kind, ...rest } = props;
    return <input data-kind={kind} {...rest} {...common} />;
  }
  return <div className="field"><label htmlFor={id}>{label}</label>{control()}
    {error && <span id={`${id}-error`} role="alert" className="text-danger">{error}</span>}</div>;
}

type ModalProps = Content & { title: string; close: () => void; sheet?: boolean };
export function Dialog({ title, close, children, sheet }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    const el = ref.current!;
    const previous = document.activeElement;
    el.showModal();
    el.querySelector<HTMLElement>('input,select,textarea')?.focus();
    return () => {
      el.close();
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, []);
  return <dialog ref={ref} className={sheet ? 'sheet' : ''} aria-labelledby={id}
    onCancel={event => { event.preventDefault(); close(); }} onClick={event => { if (event.target === ref.current) close(); }}
    onKeyDown={event => {
      if (event.key !== 'Tab') return;
      const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:enabled,a[href],input:enabled,select:enabled,textarea:enabled,summary')).filter(el => el.getClientRects().length);
      const first = items[0], last = items.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }}>
    <div className="modal-body"><div className="section-title"><h2 id={id}>{title}</h2><IconButton label="Close" onClick={close}><X /></IconButton></div>{children}</div>
  </dialog>;
}

export function Sheet(props: ModalProps) { return <Dialog {...props} sheet />; }
export function Toast({ message }: { message: string }) { return <div role="status" className="toast">{message}</div>; }
export function EmptyState({ children }: Content) { return <div className="py-5 text-muted">{children}</div>; }
export function ErrorState({ children, retry }: Content & { retry: () => void }) {
  return <div className="error-state stack" role="alert"><CircleAlert />{children}<Button onClick={retry}>Try again</Button></div>;
}
export function Skeleton({ label }: { label: string }) {
  return <div role="status" className="h-12 rounded-lg bg-raised"><span className="sr-only">{label}</span></div>;
}
export function Progress({ label, value, total }: { label: string; value: number; total: number }) {
  return total > 0 ? <progress aria-label={label} aria-valuetext={`${value} of ${total}`} max={total} value={value} /> : <span>No data</span>;
}
export function Table({ caption, columns, children }: Content & { caption: string; columns: string[] }) {
  return <div className="overflow-x-auto"><table><caption>{caption}</caption><thead><tr>{columns.map(name =>
    <th key={name} scope="col">{name}</th>)}</tr></thead><tbody>{children}</tbody></table></div>;
}
