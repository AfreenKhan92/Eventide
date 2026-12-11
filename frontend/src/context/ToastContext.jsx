import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Icon } from '../components/Icons';

const ToastContext = createContext(null);

const styles = {
  success: {
    wrapper: 'border-lime-400/25 bg-ink-800/95',
    icon: 'bg-lime-400/15 text-lime-300',
    bar: 'bg-lime-400',
    name: 'check',
  },
  error: {
    wrapper: 'border-coral-400/30 bg-ink-800/95',
    icon: 'bg-coral-400/15 text-coral-300',
    bar: 'bg-coral-400',
    name: 'alert',
  },
  info: {
    wrapper: 'border-aqua-400/25 bg-ink-800/95',
    icon: 'bg-aqua-400/15 text-aqua-300',
    bar: 'bg-aqua-400',
    name: 'sparkles',
  },
  warning: {
    wrapper: 'border-amber-400/30 bg-ink-800/95',
    icon: 'bg-amber-400/15 text-amber-300',
    bar: 'bg-amber-400',
    name: 'alert',
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());
  const counter = useRef(0);

  const dismiss = useCallback((id) => {
    const timer = timers.current.get(id);
    if (timer) window.clearTimeout(timer);
    timers.current.delete(id);
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const push = useCallback(
    (message, type = 'info', duration = 4500) => {
      counter.current += 1;
      const id = `toast-${counter.current}`;
      setToasts((current) => [...current.slice(-3), { id, message, type }]);
      const timer = window.setTimeout(() => dismiss(id), duration);
      timers.current.set(id, timer);
      return id;
    },
    [dismiss],
  );

  useEffect(
    () => () => {
      timers.current.forEach((timer) => window.clearTimeout(timer));
      timers.current.clear();
    },
    [],
  );

  return (
    <ToastContext.Provider value={{ push, dismiss }}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[100] flex justify-center p-4 sm:inset-x-auto sm:right-4 sm:bottom-4 sm:justify-end"
        aria-live="polite"
        aria-atomic="false"
      >
        <div className="flex w-full max-w-sm flex-col gap-2">
          {toasts.map((toast) => {
            const style = styles[toast.type] || styles.info;
            return (
              <div
                key={toast.id}
                className={`pointer-events-auto relative overflow-hidden rounded-2xl border px-4 py-3 shadow-card backdrop-blur-xl animate-fade-up ${style.wrapper}`}
                role={toast.type === 'error' ? 'alert' : 'status'}
              >
                <div className="flex items-start gap-3">
                  <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl ${style.icon}`}>
                    <Icon name={style.name} className="h-4 w-4" />
                  </span>
                  <p className="flex-1 pt-1 text-sm leading-5 text-mist-100">{toast.message}</p>
                  <button
                    type="button"
                    onClick={() => dismiss(toast.id)}
                    className="rounded-lg p-1 text-mist-400 transition hover:bg-white/5 hover:text-mist-100"
                    aria-label="Dismiss notification"
                  >
                    <Icon name="x" className="h-4 w-4" />
                  </button>
                </div>
                <span
                  className={`absolute bottom-0 left-0 h-0.5 w-full origin-left animate-toast-bar ${style.bar}`}
                />
              </div>
            );
          })}
        </div>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside ToastProvider.');
  return context;
}
