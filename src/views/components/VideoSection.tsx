import { FormEvent, useState } from 'react';
import { Pencil, Play, Plus, Trash2 } from 'lucide-react';
import type { VideoItem } from '../../models/types';
import { Modal } from './Modal';

export function VideoSection({
  videos,
  activePlayId,
  onPlay,
  onAdd,
  onRename,
  onDelete,
  busy = false,
  emptyTitle,
  emptyDesc,
  urlPlaceholder = 'https://www.youtube.com/watch?v=…',
  titlePlaceholder = 'Laisser vide pour reprendre le titre YouTube',
}: {
  videos: VideoItem[];
  activePlayId: number | null;
  onPlay: (id: number) => void;
  onAdd: (url: string, titre: string) => Promise<boolean>;
  onRename: (id: number, titre: string) => Promise<boolean>;
  onDelete: (id: number) => Promise<void>;
  busy?: boolean;
  emptyTitle: string;
  emptyDesc: string;
  urlPlaceholder?: string;
  titlePlaceholder?: string;
}) {
  const [url, setUrl] = useState('');
  const [titre, setTitre] = useState('');
  const [renaming, setRenaming] = useState<VideoItem | null>(null);
  const [renameText, setRenameText] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    const ok = await onAdd(url.trim(), titre.trim());
    if (ok) {
      setUrl('');
      setTitre('');
    }
  };

  const handleRenameSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!renaming || !renameText.trim()) return;
    const ok = await onRename(renaming.id, renameText.trim());
    if (ok) {
      setRenaming(null);
      setRenameText('');
    }
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleSubmit}
        className="bm-dropzone p-4 space-y-3"
      >
        <p className="font-semibold text-[var(--ink)]">Ajouter une vidéo YouTube</p>
        <div className="grid grid-cols-1 md:grid-cols-[2fr_1.2fr_auto] gap-3 items-end">
          <div className="space-y-1">
            <label htmlFor="yt-url-input" className="block text-sm font-semibold text-[var(--ink)]">
              Lien YouTube
            </label>
            <input
              id="yt-url-input"
              type="text"
              className="glar-input"
              required
              placeholder={urlPlaceholder}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="yt-title-input" className="block text-sm font-semibold text-[var(--ink)]">
              Titre (facultatif)
            </label>
            <input
              id="yt-title-input"
              type="text"
              className="glar-input"
              maxLength={120}
              placeholder={titlePlaceholder}
              value={titre}
              onChange={(e) => setTitre(e.target.value)}
            />
          </div>
          <button type="submit" disabled={busy} className="glar-btn glar-btn-primary h-[44px] w-full md:w-auto">
            <Plus className="h-4 w-4" />
            Ajouter
          </button>
        </div>
      </form>

      {videos.length === 0 ? (
        <div className="bm-dropzone px-5 py-9 text-center">
          <h3 className="font-display text-lg font-bold text-[var(--ink)]">{emptyTitle}</h3>
          <p className="mt-1 text-sm text-[var(--ink-soft)] max-w-md mx-auto">{emptyDesc}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {videos.map((v) => {
            const isPlaying = activePlayId === v.id;
            return (
              <article
                key={v.id}
                id={`video-card-${v.id}`}
                className="bm-ue-card flex flex-col"
              >
                <div className="relative aspect-video bg-[var(--brand-deep)]">
                  {isPlaying ? (
                    <iframe
                      src={`https://www.youtube-nocookie.com/embed/${v.youtube_id}?autoplay=1&rel=0`}
                      title={v.titre}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className="absolute inset-0 h-full w-full border-0"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => onPlay(v.id)}
                      aria-label={`Lire la vidéo : ${v.titre}`}
                      className="group absolute inset-0 block w-full h-full p-0 border-0 bg-transparent cursor-pointer"
                    >
                      <img
                        src={`https://i.ytimg.com/vi/${v.youtube_id}/hqdefault.jpg`}
                        alt={v.titre}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent pointer-events-none" />
                      <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 grid place-items-center h-14 w-14 rounded-full bg-[#051b18]/88 border border-[#ecc04c]/55 text-[var(--gold)] shadow-lg transition-transform group-hover:scale-110 group-hover:bg-[#0c5848] group-hover:text-white">
                        <Play className="h-6 w-6 ml-0.5 fill-current" />
                      </span>
                    </button>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between gap-2 p-3.5">
                  <h4 className="font-display text-base font-bold leading-snug text-[var(--ink)] break-words">
                    {v.titre}
                  </h4>
                  <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-[var(--line-soft)]">
                    <button
                      type="button"
                      onClick={() => {
                        setRenaming(v);
                        setRenameText(v.titre);
                      }}
                      className="glar-btn glar-btn-ghost glar-btn-sm"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Renommer
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Supprimer « ${v.titre} » ?`)) {
                          onDelete(v.id);
                        }
                      }}
                      className="glar-btn glar-btn-danger glar-btn-sm ml-auto"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Supprimer
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal open={Boolean(renaming)} onClose={() => setRenaming(null)} title="Renommer la vidéo">
        <form onSubmit={handleRenameSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="rename-video-input" className="block text-sm font-semibold text-[var(--ink)]">
              Nouveau titre
            </label>
            <input
              id="rename-video-input"
              type="text"
              className="glar-input"
              required
              maxLength={120}
              value={renameText}
              onChange={(e) => setRenameText(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRenaming(null)} className="glar-btn glar-btn-ghost">
              Annuler
            </button>
            <button type="submit" disabled={busy} className="glar-btn glar-btn-primary">
              Enregistrer
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
