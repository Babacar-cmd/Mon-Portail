import { useState } from 'react';
import { Film, Flame, Shuffle } from 'lucide-react';
import { useMotivationController } from '../../controllers/useMotivationController';
import { VideoSection } from '../components/VideoSection';

export function MotivationView({
  notify,
}: {
  notify: (kind: 'success' | 'error', text: string) => void;
}) {
  const { videos, loading, busy, addVideo, renameVideo, deleteVideo } = useMotivationController(notify);
  const [activeVideoId, setActiveVideoId] = useState<number | null>(null);

  const pickRandomVideo = () => {
    if (videos.length === 0) return;
    const chosen = videos[Math.floor(Math.random() * videos.length)];
    setActiveVideoId(chosen.id);
    setTimeout(() => {
      document.getElementById(`video-card-${chosen.id}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 60);
  };

  return (
    <div className="mx-auto max-w-[1180px] px-4 sm:px-6 py-8 pb-16 space-y-7">
      <section className="glar-hero-surface bm-hero-panel text-white p-6 sm:p-8 flex flex-wrap items-center justify-between gap-6">
        <div className="flex items-start gap-4 max-w-[60ch]">
          <span className="bm-pillar-crest grid h-12 w-12 shrink-0 place-items-center rounded-xl text-[var(--gold)]">
            <Flame className="h-6 w-6" />
          </span>
          <div>
            <div className="flex flex-wrap items-baseline gap-3">
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                Motivation
              </h1>
              {videos.length > 0 && (
                <span className="font-mono-num text-xs font-semibold uppercase tracking-wider text-[var(--gold)] tabular-nums">
                  · {videos.length} vidéo{videos.length > 1 ? 's' : ''}
                </span>
              )}
            </div>
            <p className="mt-1.5 text-sm sm:text-base text-[#cde2dc] leading-relaxed">
              Vos vidéos pour garder le cap avant les examens et la soutenance. Un clic suffit quand la fatigue arrive.
            </p>
          </div>
        </div>

        {videos.length > 1 && (
          <button
            type="button"
            onClick={pickRandomVideo}
            className="glar-btn bg-[#ecc04c] text-[#051b18] hover:bg-[#f2ce6d] font-bold shadow-md shrink-0 w-full sm:w-auto"
          >
            <Shuffle className="h-4 w-4" />
            Une vidéo au hasard
          </button>
        )}
      </section>

      {loading && videos.length === 0 ? (
        <div className="bm-section-card p-8 text-center text-sm text-[var(--ink-soft)]">
          Chargement de vos vidéos…
        </div>
      ) : (
        <section className="bm-section-card">
          <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 border-b border-[var(--line)]">
            <div className="flex items-center gap-3">
              <span className="bm-pillar-crest grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[var(--gold)]">
                <Film className="h-4 w-4" />
              </span>
              <h2 className="font-display text-xl font-bold text-[var(--ink)]">Vidéothèque inspirante</h2>
            </div>
            <span className="text-sm text-[var(--ink-soft)] tabular-nums">
              {videos.length} ressource{videos.length > 1 ? 's' : ''}
            </span>
          </div>
          <div className="p-6">
            <VideoSection
              videos={videos}
              activePlayId={activeVideoId}
              onPlay={(id) => setActiveVideoId(id)}
              onAdd={addVideo}
              onRename={renameVideo}
              onDelete={deleteVideo}
              busy={busy}
              emptyTitle="Aucune vidéo pour le moment"
              emptyDesc="Ajoutez vos discours, témoignages ou morceaux motivants préférés depuis YouTube."
            />
          </div>
        </section>
      )}
    </div>
  );
}
