import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

const ToastContext = createContext(() => () => {});
let seq = 0;

/**
 * Small toasts ("Content deleted"). The container is a manual popover so it sits
 * in the top layer, above an open drawer (a modal <dialog>) as well.
 *
 * toast(message, { tone, duration, action: { label, onClick } }) → dismiss()
 * A toast with an action (e.g. Undo after a calendar drag) stays clickable. `action` may also be a
 * list (update v10: "Undo" and "See it on the dashboard"); one with `href` is a link to a new tab.
 */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const ref = useRef(null);
  const timers = useRef(new Map());

  const dismiss = useCallback((id) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (message, { tone = 'default', duration = 3500, action = null } = {}) => {
      const id = ++seq;
      setToasts((list) => [...list.slice(-3), { id, message, tone, actions: [action].flat().filter(Boolean) }]);
      timers.current.set(
        id,
        setTimeout(() => dismiss(id), duration),
      );
      return () => dismiss(id);
    },
    [dismiss],
  );

  useEffect(() => {
    const all = timers.current;
    return () => all.forEach((t) => clearTimeout(t));
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof el.showPopover !== 'function') return;
    try {
      if (el.matches(':popover-open')) el.hidePopover();
      if (toasts.length) el.showPopover(); // re-show so it stacks above anything opened since
    } catch {
      /* popover not supported: the fixed container still shows */
    }
  }, [toasts]);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div ref={ref} popover="manual" className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.tone}${t.actions.length ? ' has-action' : ''}${t.actions.length > 1 ? ' has-actions' : ''}`}>
            <span className="toast-msg">{t.message}</span>
            {t.actions.map((action) =>
              action.href ? (
                <a key={action.label} className="toast-action" href={action.href} target="_blank" rel="noopener noreferrer" onClick={() => dismiss(t.id)}>
                  {action.label}
                </a>
              ) : (
                <button
                  key={action.label}
                  type="button"
                  className="toast-action"
                  onClick={() => {
                    dismiss(t.id);
                    action.onClick();
                  }}
                >
                  {action.label}
                </button>
              ),
            )}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
