import React from 'react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { useGallery } from '../store/useGalleryStore';

export const ToastBar: React.FC = () => {
  const { toasts } = useGallery();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-[60] flex flex-col gap-2 pointer-events-none">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto flex items-center gap-2 px-3.5 py-2.5 rounded-[12px] bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[13px] text-[var(--ink-primary)] animate-modal-in"
          style={{ boxShadow: 'var(--shadow-modal)' }}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[var(--accent)] shrink-0" />
          ) : toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-[var(--danger)] shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-[var(--ink-secondary)] shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      ))}
    </div>
  );
};
