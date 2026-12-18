import { showToast as aeroShowToast } from 'https://nurislamaibekuly.github.io/aeroui/src/components/toast/toast.js';

const DEFAULT_DURATION = 5000;

function ensureUndoToastStack() {
  let stack = document.getElementById('lf-undo-toast-stack');
  if (stack) return stack;
  stack = document.createElement('div');
  stack.id = 'lf-undo-toast-stack';
  stack.setAttribute('role', 'status');
  stack.setAttribute('aria-live', 'polite');
  Object.assign(stack.style, {
    position: 'fixed',
    bottom: '92px',
    left: '50%',
    transform: 'translateX(-50%)',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    zIndex: '100050',
    pointerEvents: 'none',
    maxWidth: 'min(92vw, 440px)',
  });
  document.body.appendChild(stack);
  return stack;
}

function showToast(options = {}) {
  if (typeof options === 'string') options = { message: options };
  const duration = options.duration ?? DEFAULT_DURATION;

  // Support stacked action/Undo toasts (#188)
  if (typeof options.onUndo === 'function' || (options.actionLabel && typeof options.onAction === 'function')) {
    const stack = ensureUndoToastStack();
    const el = document.createElement('div');
    Object.assign(el.style, {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: '14px',
      padding: '11px 16px',
      borderRadius: '999px',
      background: 'rgba(30, 30, 34, 0.92)',
      color: '#fff',
      backdropFilter: 'blur(22px) saturate(180%)',
      WebkitBackdropFilter: 'blur(22px) saturate(180%)',
      border: '0.5px solid rgba(255, 255, 255, 0.18)',
      boxShadow: '0 10px 30px rgba(0, 0, 0, 0.45)',
      fontSize: '0.88rem',
      fontWeight: '500',
      pointerEvents: 'auto',
      opacity: '0',
      transform: 'translateY(10px) scale(0.98)',
      transition: 'opacity 0.2s ease, transform 0.24s cubic-bezier(0.22, 1, 0.36, 1)',
    });

    const msg = document.createElement('span');
    msg.textContent = options.message || '';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = options.actionLabel || 'Undo';
    Object.assign(btn.style, {
      border: 'none',
      background: 'rgba(250, 45, 72, 0.2)',
      color: '#ff5c72',
      fontWeight: '700',
      fontSize: '0.82rem',
      padding: '5px 12px',
      borderRadius: '999px',
      cursor: 'pointer',
      flexShrink: '0',
    });

    const dismiss = () => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px) scale(0.98)';
      setTimeout(() => el.remove(), 220);
    };

    const timer = setTimeout(dismiss, duration);
    btn.onclick = () => {
      clearTimeout(timer);
      dismiss();
      try {
        (options.onUndo || options.onAction)();
      } catch (err) {
        console.error('[Toast] Action handler failed:', err);
      }
    };

    el.append(msg, btn);
    stack.appendChild(el);
    requestAnimationFrame(() => {
      el.style.opacity = '1';
      el.style.transform = 'translateY(0) scale(1)';
    });
    return { dismiss };
  }

  return aeroShowToast({ duration, ...options });
}

export { showToast };
