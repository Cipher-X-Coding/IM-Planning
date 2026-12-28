import React, { useEffect } from 'react';
import { CheckCircle2, Info, XCircle } from 'lucide-react';

export interface ToastItem {
  id: number;
  message: string;
  type?: 'success' | 'error' | 'info';
}

interface ToastProps {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}

export const ToastContainer: React.FC<ToastProps> = ({ toasts, onDismiss }) => {
  return (
    <div className="fixed top-5 left-1/2 -translate-x-1/2 z-[100] flex flex-col items-center gap-2 pointer-events-none px-4 w-full max-w-md">
      {toasts.map((t) => (
        <ToastPill key={t.id} toast={t} onDismiss={onDismiss} />
      ))}
    </div>
  );
};

const ToastPill: React.FC<{ toast: ToastItem; onDismiss: (id: number) => void }> = ({
  toast,
  onDismiss,
}) => {
  useEffect(() => {
    const timer = setTimeout(() => onDismiss(toast.id), 3200);
    return () => clearTimeout(timer);
  }, [toast.id, onDismiss]);

  const icon =
    toast.type === 'error' ? (
      <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
    ) : toast.type === 'info' ? (
      <Info className="w-4 h-4 text-sky-500 shrink-0" />
    ) : (
      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
    );

  return (
    <div
      onClick={() => onDismiss(toast.id)}
      className="pointer-events-auto animate-scale-in cursor-pointer bg-slate-900/95 backdrop-blur-xl border border-white/15 shadow-2xl shadow-black/40 rounded-2xl px-4 py-2.5 flex items-center gap-2.5 text-xs font-bold text-white"
    >
      {icon}
      <span>{toast.message}</span>
    </div>
  );
};
