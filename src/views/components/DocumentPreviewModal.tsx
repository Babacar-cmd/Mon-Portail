import { useCallback, useEffect, useRef, useState } from 'react';
import type { init as initPptxPreviewFn } from 'pptx-preview';

type PPTXPreviewerInstance = ReturnType<typeof initPptxPreviewFn>;
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  LayoutGrid,
  MonitorPlay,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { api } from '../../models/apiClient';
import type { DocumentPreviewData } from '../../models/types';

function DocxViewer({
  buffer,
  onDownload,
}: {
  buffer: ArrayBuffer;
  onDownload: () => void;
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [rendering, setRendering] = useState(true);
  const [error, setError] = useState('');
  const [zoom, setZoom] = useState<number>(1);
  const [manualZoom, setManualZoom] = useState(false);

  const recomputeAutoZoom = useCallback(() => {
    const scrollEl = scrollRef.current;
    const hostEl = hostRef.current;
    if (!scrollEl || !hostEl) return;
    const firstPage = hostEl.querySelector<HTMLElement>('section.bm-docx');
    const pageWidth = firstPage?.offsetWidth || 794;
    const avail = Math.max(240, scrollEl.clientWidth - 28);
    if (!manualZoom) {
      const fit = Math.min(1, Number((avail / pageWidth).toFixed(3)));
      setZoom(Math.max(0.35, fit));
    }
  }, [manualZoom]);

  useEffect(() => {
    let cancelled = false;
    const host = hostRef.current;
    if (!host) return;

    setRendering(true);
    setError('');
    setManualZoom(false);
    host.innerHTML = '';

    import('docx-preview')
      .then(({ renderAsync }) => {
        if (cancelled) return;
        return renderAsync(buffer.slice(0), host, undefined, {
          className: 'bm-docx',
          inWrapper: true,
          ignoreWidth: false,
          ignoreHeight: false,
          ignoreFonts: false,
          breakPages: true,
          useBase64URL: true,
          renderHeaders: true,
          renderFooters: true,
          renderFootnotes: true,
          renderEndnotes: true,
        });
      })
      .then(() => {
        if (cancelled) return;
        setRendering(false);
        requestAnimationFrame(() => recomputeAutoZoom());
      })
      .catch((err) => {
        if (cancelled) return;
        setRendering(false);
        setError((err as Error)?.message || 'Impossible de rendre ce document Word.');
      });

    return () => {
      cancelled = true;
      host.innerHTML = '';
    };
  }, [buffer, recomputeAutoZoom]);

  useEffect(() => {
    const scrollEl = scrollRef.current;
    if (!scrollEl) return;
    const observer = new ResizeObserver(() => recomputeAutoZoom());
    observer.observe(scrollEl);
    return () => observer.disconnect();
  }, [recomputeAutoZoom]);

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-[var(--line)] bg-white/95 text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#184b8c]">
          <FileText className="h-3.5 w-3.5" />
          Document Word (.DOCX)
        </span>
        <div className="flex items-center gap-1.5 tabular-nums">
          <button
            type="button"
            onClick={() => {
              setManualZoom(true);
              setZoom((z) => Math.max(0.35, Number((z - 0.1).toFixed(2))));
            }}
            aria-label="Zoom arrière"
            className="grid place-items-center h-8 w-8 rounded-lg border border-[var(--line)] hover:bg-[var(--paper)] cursor-pointer"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setManualZoom(false);
              requestAnimationFrame(() => recomputeAutoZoom());
            }}
            className="rounded-lg border border-[var(--line)] px-2.5 h-8 font-semibold text-[var(--ink)] hover:bg-[var(--paper)] cursor-pointer"
            title="Adapter à la largeur"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => {
              setManualZoom(true);
              setZoom((z) => Math.min(1.6, Number((z + 0.1).toFixed(2))));
            }}
            aria-label="Zoom avant"
            className="grid place-items-center h-8 w-8 rounded-lg border border-[var(--line)] hover:bg-[var(--paper)] cursor-pointer"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div ref={scrollRef} className="relative flex-1 min-h-0 overflow-auto bg-[#e3e9e6]">
        {rendering && (
          <div className="absolute inset-0 z-10 grid place-items-center bg-[#e3e9e6]/80 p-6 text-sm font-medium text-[var(--ink-soft)]">
            Mise en page du document Word…
          </div>
        )}
        {error ? (
          <div className="m-6 rounded-xl border border-[var(--line)] bg-white p-6 text-center space-y-3 max-w-md mx-auto">
            <p className="text-sm font-semibold text-[var(--rouge-ink)]">{error}</p>
            <button type="button" onClick={onDownload} className="glar-btn glar-btn-primary glar-btn-sm">
              <Download className="h-3.5 w-3.5" />
              Télécharger le fichier
            </button>
          </div>
        ) : (
          <div
            ref={hostRef}
            className="bm-docx-host mx-auto"
            style={{ zoom }}
          />
        )}
      </div>
    </div>
  );
}

function LegacyWordViewer({
  text,
  format,
}: {
  text: string;
  format?: string;
}) {
  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center justify-between gap-2 px-4 py-2 border-b border-[var(--line)] bg-white/95 text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#184b8c]">
          <FileText className="h-3.5 w-3.5" />
          Document Word ({(format || 'doc').toUpperCase()})
        </span>
        <span className="text-[var(--mute)] hidden sm:inline">Lecture structurée</span>
      </div>
      <div className="flex-1 min-h-0 overflow-auto bg-[#e3e9e6] p-3 sm:p-6">
        <article className="mx-auto max-w-[780px] rounded-xl border border-[var(--line)] bg-white p-5 sm:p-10 shadow-md">
          <div className="whitespace-pre-wrap break-words text-sm sm:text-[15px] leading-relaxed text-[var(--ink)] font-sans">
            {text}
          </div>
        </article>
      </div>
    </div>
  );
}

function PptxViewer({
  buffer,
  onDownload,
}: {
  buffer: ArrayBuffer;
  onDownload: () => void;
}) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const previewerRef = useRef<PPTXPreviewerInstance | null>(null);

  const [viewMode, setViewMode] = useState<'slide' | 'list'>('slide');
  const [slideIndex, setSlideIndex] = useState(0);
  const [slideCount, setSlideCount] = useState(0);
  const [baseSize, setBaseSize] = useState<{ w: number; h: number }>({ w: 960, h: 540 });
  const [scale, setScale] = useState(1);
  const [rendering, setRendering] = useState(true);
  const [error, setError] = useState('');

  const updateScale = useCallback((slideW: number, slideH: number) => {
    const vp = viewportRef.current;
    if (!vp) return;
    const availW = Math.max(240, vp.clientWidth - 28);
    const availH = Math.max(200, vp.clientHeight - 28);
    if (viewMode === 'slide') {
      const next = Math.min(1, availW / slideW, availH / slideH);
      setScale(Math.max(0.25, Number(next.toFixed(3))));
    } else {
      const next = Math.min(1, availW / slideW);
      setScale(Math.max(0.28, Number(next.toFixed(3))));
    }
  }, [viewMode]);

  useEffect(() => {
    let cancelled = false;
    const stage = stageRef.current;
    if (!stage) return;

    setRendering(true);
    setError('');
    stage.innerHTML = '';

    let instance: PPTXPreviewerInstance | null = null;

    const run = async () => {
      try {
        const { init: initPptxPreview } = await import('pptx-preview');
        if (cancelled) return;
        if (viewMode === 'slide') {
          instance = initPptxPreview(stage, { width: 960, height: 540, mode: 'slide' });
          previewerRef.current = instance;
          const pptx = await instance.load(buffer.slice(0));
          if (cancelled) {
            instance.destroy();
            return;
          }
          const total = instance.slideCount || pptx?.slides?.length || 0;
          const ratioH =
            pptx?.width && pptx?.height ? Math.round((960 * pptx.height) / pptx.width) : 540;
          setBaseSize({ w: 960, h: ratioH });
          setSlideCount(total);
          const safeIdx = Math.min(slideIndex, Math.max(0, total - 1));
          if (safeIdx !== slideIndex) setSlideIndex(safeIdx);
          if (total > 0) {
            instance.renderSingleSlide(safeIdx);
            const slideEl = stage.querySelector<HTMLElement>(`[class*="pptx-preview-slide-wrapper-"]`);
            if (slideEl) {
              slideEl.style.top = '0px';
            }
          }
          setRendering(false);
          requestAnimationFrame(() => updateScale(960, ratioH));
        } else {
          instance = initPptxPreview(stage, { width: 960, mode: 'list' });
          previewerRef.current = instance;
          const pptx = (await instance.preview(buffer.slice(0))) as {
            width?: number;
            height?: number;
            slides?: unknown[];
          };
          if (cancelled) {
            instance.destroy();
            return;
          }
          const total = instance.slideCount || pptx?.slides?.length || 0;
          const ratioH =
            pptx?.width && pptx?.height ? Math.round((960 * pptx.height) / pptx.width) : 540;
          setBaseSize({ w: 960, h: ratioH });
          setSlideCount(total);
          setRendering(false);
          requestAnimationFrame(() => updateScale(960, ratioH));
        }
      } catch (err) {
        if (cancelled) return;
        setRendering(false);
        setError((err as Error)?.message || 'Impossible de lire cette présentation PowerPoint.');
      }
    };

    run();

    return () => {
      cancelled = true;
      try {
        instance?.destroy();
      } catch {
        // ignore cleanup errors
      }
      previewerRef.current = null;
      stage.innerHTML = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buffer, viewMode]);

  useEffect(() => {
    if (viewMode !== 'slide') return;
    const instance = previewerRef.current;
    const stage = stageRef.current;
    if (!instance || !stage || slideCount === 0) return;
    instance.renderSingleSlide(slideIndex);
    const slideEl = stage.querySelector<HTMLElement>(`[class*="pptx-preview-slide-wrapper-"]`);
    if (slideEl) {
      slideEl.style.top = '0px';
    }
  }, [slideIndex, slideCount, viewMode]);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const observer = new ResizeObserver(() => updateScale(baseSize.w, baseSize.h));
    observer.observe(vp);
    return () => observer.disconnect();
  }, [baseSize.h, baseSize.w, updateScale]);

  useEffect(() => {
    if (viewMode !== 'slide' || slideCount <= 1) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        setSlideIndex((i) => (i + 1) % slideCount);
      } else if (e.key === 'ArrowLeft') {
        setSlideIndex((i) => (i - 1 + slideCount) % slideCount);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [slideCount, viewMode]);

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2 border-b border-[var(--line)] bg-white/95 text-xs">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#9a4b16]">
            <MonitorPlay className="h-3.5 w-3.5" />
            PowerPoint (.PPTX)
          </span>
          {slideCount > 0 && (
            <span className="text-[var(--mute)] tabular-nums">
              · {slideCount} diapositive{slideCount > 1 ? 's' : ''}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {viewMode === 'slide' && slideCount > 1 && (
            <div className="flex items-center gap-1 mr-1">
              <button
                type="button"
                onClick={() => setSlideIndex((i) => (i - 1 + slideCount) % slideCount)}
                aria-label="Diapositive précédente"
                className="grid place-items-center h-8 w-8 rounded-lg border border-[var(--line)] hover:bg-[var(--paper)] cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <select
                aria-label="Choisir une diapositive"
                value={slideIndex}
                onChange={(e) => setSlideIndex(Number(e.target.value))}
                className="h-8 rounded-lg border border-[var(--line)] bg-white px-2 text-xs font-semibold text-[var(--ink)] tabular-nums cursor-pointer"
              >
                {Array.from({ length: slideCount }, (_, idx) => (
                  <option key={idx} value={idx}>
                    {idx + 1} / {slideCount}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setSlideIndex((i) => (i + 1) % slideCount)}
                aria-label="Diapositive suivante"
                className="grid place-items-center h-8 w-8 rounded-lg border border-[var(--line)] hover:bg-[var(--paper)] cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setViewMode((m) => (m === 'slide' ? 'list' : 'slide'))}
            className="inline-flex items-center gap-1.5 h-8 rounded-lg border border-[var(--line)] bg-[var(--paper)] px-2.5 font-semibold text-[var(--ink)] hover:border-[var(--brand)] cursor-pointer"
          >
            {viewMode === 'slide' ? (
              <>
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>Tout afficher</span>
              </>
            ) : (
              <>
                <MonitorPlay className="h-3.5 w-3.5" />
                <span>Diaporama</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div ref={viewportRef} className="relative flex-1 min-h-0 overflow-auto bg-[#dce3e0] p-3 sm:p-5">
        {rendering && (
          <div className="absolute inset-0 z-10 grid place-items-center bg-[#dce3e0]/85 p-6 text-sm font-medium text-[var(--ink-soft)]">
            Chargement des diapositives PowerPoint…
          </div>
        )}
        {error ? (
          <div className="m-6 rounded-xl border border-[var(--line)] bg-white p-6 text-center space-y-3 max-w-md mx-auto">
            <p className="text-sm font-semibold text-[var(--rouge-ink)]">{error}</p>
            <button type="button" onClick={onDownload} className="glar-btn glar-btn-primary glar-btn-sm">
              <Download className="h-3.5 w-3.5" />
              Télécharger la présentation
            </button>
          </div>
        ) : viewMode === 'slide' ? (
          <div className="flex min-h-full items-center justify-center">
            <div
              style={{
                width: `${Math.round(baseSize.w * scale)}px`,
                height: `${Math.round(baseSize.h * scale)}px`,
              }}
              className="relative shrink-0"
            >
              <div
                ref={stageRef}
                className="bm-pptx-host origin-top-left"
                style={{
                  width: `${baseSize.w}px`,
                  height: `${baseSize.h}px`,
                  transform: `scale(${scale})`,
                }}
              />
            </div>
          </div>
        ) : (
          <div
            ref={stageRef}
            className="bm-pptx-host mx-auto flex flex-col items-center gap-4 pb-6"
            style={{ zoom: scale }}
          />
        )}
      </div>
    </div>
  );
}

function LegacyPptViewer({ slides }: { slides: string[] }) {
  const [idx, setIdx] = useState(0);
  const [showAll, setShowAll] = useState(false);

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-[var(--line)] bg-white/95 text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#9a4b16]">
          <MonitorPlay className="h-3.5 w-3.5" />
          PowerPoint (.PPT) · {slides.length} diapositive{slides.length > 1 ? 's' : ''}
        </span>
        <div className="flex items-center gap-1.5">
          {!showAll && slides.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setIdx((i) => (i - 1 + slides.length) % slides.length)}
                className="grid place-items-center h-8 w-8 rounded-lg border border-[var(--line)] hover:bg-[var(--paper)] cursor-pointer"
                aria-label="Diapositive précédente"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-2 font-semibold tabular-nums text-[var(--ink)]">
                {idx + 1} / {slides.length}
              </span>
              <button
                type="button"
                onClick={() => setIdx((i) => (i + 1) % slides.length)}
                className="grid place-items-center h-8 w-8 rounded-lg border border-[var(--line)] hover:bg-[var(--paper)] cursor-pointer"
                aria-label="Diapositive suivante"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </>
          )}
          {slides.length > 1 && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="inline-flex items-center gap-1.5 h-8 rounded-lg border border-[var(--line)] bg-[var(--paper)] px-2.5 font-semibold text-[var(--ink)] cursor-pointer"
            >
              {showAll ? 'Diaporama' : 'Tout afficher'}
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-auto bg-[#dce3e0] p-3 sm:p-6">
        <div className="mx-auto max-w-[820px] space-y-5">
          {(showAll ? slides : [slides[idx] || '']).map((content, i) => {
            const slideNum = showAll ? i + 1 : idx + 1;
            return (
              <section
                key={slideNum}
                className="rounded-xl border border-[var(--line)] bg-white p-5 sm:p-9 shadow-md min-h-[260px] flex flex-col justify-between gap-4"
              >
                <div className="flex items-center justify-between border-b border-[var(--line-soft)] pb-2.5">
                  <span className="font-mono-num text-[11px] font-bold uppercase tracking-wider text-[var(--brand)]">
                    Diapositive {slideNum}
                  </span>
                </div>
                <div className="flex-1 whitespace-pre-wrap break-words text-sm sm:text-base leading-relaxed text-[var(--ink)]">
                  {content}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function DocumentPreviewModal({
  preview,
  onClose,
}: {
  preview: DocumentPreviewData | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!preview) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [preview, onClose]);

  const handleDownload = useCallback(async () => {
    if (!preview) return;
    if (preview.blobUrl) {
      const a = document.createElement('a');
      a.href = preview.blobUrl;
      a.download = preview.doc.document_name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }
    const fetched = await api.fetchDocumentBlob(preview.doc.id, true);
    const a = document.createElement('a');
    a.href = fetched.blobUrl;
    a.download = preview.doc.document_name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(fetched.blobUrl), 5000);
  }, [preview]);

  if (!preview) return null;

  const canOpenTab = Boolean(preview.blobUrl) && (preview.kind === 'pdf' || preview.kind === 'text');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0a1e24]/65 p-2 sm:p-6 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={preview.doc.document_name}
        onClick={(e) => e.stopPropagation()}
        className="flex flex-col w-full max-w-5xl h-[93dvh] sm:h-[88vh] rounded-2xl bg-[var(--card)] border border-[var(--line)] shadow-2xl overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 px-4 sm:px-5 py-3 border-b border-[var(--line)] bg-[var(--paper)]">
          <div className="min-w-0 flex-1">
            <h3 className="font-display text-sm sm:text-lg font-bold text-[var(--ink)] truncate">
              {preview.doc.document_name}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {canOpenTab && preview.blobUrl && (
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
            )}
            <button
              type="button"
              onClick={() => {
                handleDownload().catch(() => {});
              }}
              className="glar-btn glar-btn-primary glar-btn-sm"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Télécharger</span>
            </button>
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
          {preview.kind === 'text' && preview.text !== undefined ? (
            <pre className="h-full w-full overflow-auto p-4 sm:p-6 font-mono text-xs sm:text-sm leading-relaxed text-[var(--ink)] bg-[var(--card)] whitespace-pre-wrap break-words">
              {preview.text}
            </pre>
          ) : preview.kind === 'docx' && preview.arrayBuffer ? (
            <DocxViewer
              buffer={preview.arrayBuffer}
              onDownload={() => {
                handleDownload().catch(() => {});
              }}
            />
          ) : preview.kind === 'doc-legacy' ? (
            <LegacyWordViewer text={preview.text || ''} format={preview.format} />
          ) : preview.kind === 'pptx' && preview.arrayBuffer ? (
            <PptxViewer
              buffer={preview.arrayBuffer}
              onDownload={() => {
                handleDownload().catch(() => {});
              }}
            />
          ) : preview.kind === 'ppt-legacy' ? (
            <LegacyPptViewer slides={preview.slides || []} />
          ) : preview.blobUrl ? (
            <iframe
              src={preview.blobUrl}
              title={preview.doc.document_name}
              className="w-full h-full border-0"
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
