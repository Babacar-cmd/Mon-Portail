import { ReactNode, useEffect } from 'react';
import { X } from 'lucide-react';

export function Modal({
  open,
  onClose,
  title,
  wide = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  wide?: boolean;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#051b18]/65 p-3 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={`bm-section-card w-full ${wide ? 'max-w-2xl' : 'max-w-md'} p-4 sm:p-6 shadow-2xl max-h-[90dvh] overflow-y-auto`}
      >
        <div className="flex items-center justify-between gap-4 pb-3 mb-4 border-b border-[var(--line-soft)]">
          <h3 className="font-display text-lg sm:text-xl font-bold tracking-tight text-[var(--ink)]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="grid place-items-center min-h-[36px] min-w-[36px] rounded-lg p-1.5 text-[var(--mute)] hover:bg-[var(--line-soft)] hover:text-[var(--ink)] cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
