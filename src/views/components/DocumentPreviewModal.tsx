import { Download, ExternalLink, X } from 'lucide-react';
import type { DocumentItem } from '../../models/types';

export function DocumentPreviewModal({
  preview,
  onClose,
}: {
  preview: { doc: DocumentItem; blobUrl: string; mimeType: string; text?: string } | null;
  onClose: () => void;
}) {
  if (!preview) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0a1e24]/65 p-3 sm:p-6 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={preview.doc.document_name}
        onClick={(e) => e.stopPropagation()}
        className="flex flex-col w-full max-w-5xl h-[92dvh] sm:h-[86vh] rounded-2xl bg-[var(--card)] border border-[var(--line)] shadow-2xl overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 px-4 sm:px-5 py-3 border-b border-[var(--line)] bg-[var(--paper)]">
          <div className="min-w-0 flex-1">
            <h3 className="font-display text-sm sm:text-lg font-bold text-[var(--ink)] truncate">
              {preview.doc.document_name}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <a
              href={preview.blobUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="glar-btn glar-btn-outline glar-btn-sm"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Nouvel onglet</span>
              <span className="sm:hidden">Ouvrir</span>
            </a>
            <a
              href={preview.blobUrl}
              download={preview.doc.document_name}
              className="glar-btn glar-btn-primary glar-btn-sm"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Télécharger</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer l'aperçu"
              className="grid place-items-center min-h-[38px] min-w-[38px] rounded-lg p-2 text-[var(--mute)] hover:bg-[var(--line-soft)] hover:text-[var(--ink)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 bg-[#e9eeec]">
          {preview.text !== undefined ? (
            <pre className="h-full w-full overflow-auto p-4 sm:p-6 font-mono text-xs sm:text-sm leading-relaxed text-[var(--ink)] bg-[var(--card)] whitespace-pre-wrap break-words">
              {preview.text}
            </pre>
          ) : (
            <iframe
              src={preview.blobUrl}
              title={preview.doc.document_name}
              className="w-full h-full border-0"
            />
          )}
        </div>
      </div>
    </div>
  );
}
