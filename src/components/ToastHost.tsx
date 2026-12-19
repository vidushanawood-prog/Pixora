import React from 'react';
import {Check, AlertCircle, X} from 'lucide-react';
import {usePixora} from '../context/PixoraContext';

export const ToastHost: React.FC = () => {
  const {toasts, dismissToast} = usePixora();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 md:bottom-6 right-4 z-[70] flex flex-col gap-2 max-w-xs w-full pointer-events-none"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-black/10 dark:border-white/15 bg-white/95 dark:bg-[#171722]/95 backdrop-blur-md px-4 py-3 text-sm text-[#111318] dark:text-[#F4F5F8] shadow-xl"
        >
          {toast.tone === 'success' && <Check className="w-4 h-4 text-[#3B82F6] shrink-0" />}
          {toast.tone === 'error' && <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />}
          <span className="flex-1 text-xs font-medium leading-snug">{toast.text}</span>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss notification"
            className="text-[#6B7280] hover:text-[#111318] dark:hover:text-white p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
