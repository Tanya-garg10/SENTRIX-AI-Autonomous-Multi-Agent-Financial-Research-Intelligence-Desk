import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  tone: 'success' | 'info' | 'error';
  title: string;
  detail?: string;
}

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0 print:hidden"
    >
      <AnimatePresence>
        {toasts.map((t) => {
          const Icon =
            t.tone === 'success'
              ? CheckCircle2
              : t.tone === 'error'
              ? AlertCircle
              : Info;
          const iconColor =
            t.tone === 'success'
              ? 'text-[#687A52]'
              : t.tone === 'error'
              ? 'text-[#A35241]'
              : 'text-[#252821]';
          const borderColor =
            t.tone === 'success'
              ? 'border-[#687A52]/45'
              : t.tone === 'error'
              ? 'border-[#A35241]/45'
              : 'border-[#D9D9D0]';

          return (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.98 }}
              transition={{ duration: 0.16 }}
              className={`pointer-events-auto rounded-[12px] bg-[#FFFFFF] border ${borderColor} px-4 py-3 shadow-sm flex items-start gap-3`}
            >
              <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-[#252821]">{t.title}</p>
                {t.detail && <p className="text-[11px] font-support text-[#5E6157] mt-0.5 line-clamp-2">{t.detail}</p>}
              </div>
              <button
                type="button"
                onClick={() => onDismiss(t.id)}
                aria-label="Dismiss notification"
                className="text-[#5E6157] hover:text-[#252821] shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
