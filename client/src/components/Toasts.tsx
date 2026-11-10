import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Icon, type IconName } from '../icons';
import './toasts.css';

export interface Toast { id?: string; icon?: IconName; title: string; body?: string }
type ShownToast = Toast & { id: string };

const ToastContext = createContext<{ push: (toast: Toast) => void }>({ push: () => {} });
export const useToasts = () => useContext(ToastContext);

/** How long a toast stays before it dismisses itself. Hovering or focusing the stack pauses the countdown. */
const TOAST_MS = 7000;
const MAX_TOASTS = 3;

/**
 * Small, dismissible notices for moments (level up, daily goal). The stack is a polite live region that is
 * always in the DOM, so screen readers announce a toast when it is added.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ShownToast[]>([]);
  const [paused, setPaused] = useState(false);
  const counter = useRef(0);

  const dismiss = useCallback((id: string) => setToasts((list) => list.filter((toast) => toast.id !== id)), []);
  const push = useCallback((toast: Toast) => {
    const id = toast.id ?? `toast-${++counter.current}`;
    // A repeated id replaces the earlier toast instead of stacking a duplicate.
    setToasts((list) => [...list.filter((entry) => entry.id !== id), { ...toast, id }].slice(-MAX_TOASTS));
  }, []);

  const oldest = toasts[0]?.id;
  useEffect(() => {
    if (!oldest || paused) return;
    const timer = window.setTimeout(() => dismiss(oldest), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [oldest, paused, dismiss]);

  const value = useMemo(() => ({ push }), [push]);
  return <ToastContext.Provider value={value}>
    {children}
    <div className="toast-stack" role="status" aria-live="polite" aria-atomic="false"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      {toasts.map((toast) => <div key={toast.id} className="toast">
        {toast.icon && <span className="toast-icon" aria-hidden="true"><Icon name={toast.icon} size={18} /></span>}
        <div className="toast-text">
          <strong>{toast.title}</strong>
          {toast.body && <span className="toast-body">{toast.body}</span>}
        </div>
        <button type="button" className="toast-close" aria-label={`Dismiss: ${toast.title}`} onClick={() => dismiss(toast.id)}>×</button>
      </div>)}
    </div>
  </ToastContext.Provider>;
}
