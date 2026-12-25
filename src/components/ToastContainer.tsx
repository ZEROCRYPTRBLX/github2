import { CheckCircle2, AlertTriangle, Info, XCircle, X } from 'lucide-react';
import type { ToastMessage } from '../types';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 left-4 right-4 z-[80] flex flex-col gap-2 pointer-events-none sm:bottom-5 sm:left-auto sm:right-5 sm:w-80"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const icon =
          toast.kind === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-[#3fb950] shrink-0 mt-0.5" />
          ) : toast.kind === 'warn' ? (
            <AlertTriangle className="h-4 w-4 text-[#d29922] shrink-0 mt-0.5" />
          ) : toast.kind === 'error' ? (
            <XCircle className="h-4 w-4 text-[#f85149] shrink-0 mt-0.5" />
          ) : (
            <Info className="h-4 w-4 text-[#58a6ff] shrink-0 mt-0.5" />
          );

        return (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto flex items-start gap-2.5 rounded-md border border-[#30363d] bg-[#161b22] px-3.5 py-2.5 shadow-xl"
          >
            {icon}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#e6edf3]">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-xs text-[#8b949e] leading-snug">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss"
              className="rounded p-0.5 text-[#8b949e] hover:bg-[#21262d] hover:text-[#e6edf3]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
