import { useState } from 'react';
import { Shuffle } from 'lucide-react';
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
    <div className="mx-auto max-w-[1180px] px-4 sm:px-6 py-8 pb-16 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--ink)] flex flex-wrap items-center gap-3">
            <span>Motivation</span>
            {videos.length > 0 && (
              <span className="text-sm font-semibold px-3 py-0.5 rounded-full bg-[var(--brand-tint)] text-[var(--brand)] tabular-nums">
                {videos.length} vidéo{videos.length > 1 ? 's' : ''}
              </span>
            )}
          </h1>
          <p className="mt-1.5 text-[var(--ink-soft)] max-w-[54ch]">
            Vos vidéos pour garder le cap avant les examens et la soutenance. Un clic suffit quand la fatigue arrive.
          </p>
        </div>

        {videos.length > 1 && (
          <button type="button" onClick={pickRandomVideo} className="glar-btn glar-btn-outline">
            <Shuffle className="h-4 w-4" />
            Une vidéo au hasard
          </button>
        )}
      </div>

      {loading && videos.length === 0 ? (
        <div className="glar-card p-8 text-center text-sm text-[var(--ink-soft)]">
          Chargement de vos vidéos…
        </div>
      ) : (
        <section className="glar-card p-6">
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
        </section>
      )}
    </div>
  );
}
