import type { MatiereStatut, Tally } from '../../models/types';

export function statutToneClass(statut: MatiereStatut | string): 'tone-v' | 'tone-e' | 'tone-a' {
  if (statut === 'Revisée') return 'tone-v';
  if (statut === 'En cours') return 'tone-e';
  return 'tone-a';
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 o';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

export function TricolorBar({
  tally,
  size = 'md',
}: {
  tally: Tally;
  size?: 'xs' | 'md' | 'lg';
}) {
  const total = tally.v + tally.e + tally.a;
  const pct = (n: number) => (total > 0 ? Math.round((n * 1000) / total) / 10 : 0);
  const cls = size === 'lg' ? 'glar-flag glar-flag-lg' : size === 'xs' ? 'glar-flag glar-flag-xs' : 'glar-flag';

  return (
    <div className={cls} aria-hidden="true">
      {tally.v > 0 && <span className="glar-flag-v" style={{ width: `${pct(tally.v)}%` }} />}
      {tally.e > 0 && <span className="glar-flag-a" style={{ width: `${pct(tally.e)}%` }} />}
      {tally.a > 0 && <span className="glar-flag-r" style={{ width: `${pct(tally.a)}%` }} />}
    </div>
  );
}

export function TricolorLegend({ tally }: { tally: Tally }) {
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-[var(--ink-soft)] tabular-nums">
      <span className="inline-flex items-center gap-2">
        <span className="h-2.5 w-2.5 rounded-xs bg-[var(--vert)]" aria-hidden="true" />
        <span>
          <strong className="text-[var(--ink)]">{tally.v}</strong> révisée{tally.v > 1 ? 's' : ''}
        </span>
      </span>
      <span className="inline-flex items-center gap-2">
        <span className="h-2.5 w-2.5 rounded-xs bg-[var(--ambre)]" aria-hidden="true" />
        <span>
          <strong className="text-[var(--ink)]">{tally.e}</strong> en cours
        </span>
      </span>
      <span className="inline-flex items-center gap-2">
        <span className="h-2.5 w-2.5 rounded-xs bg-[var(--rouge)]" aria-hidden="true" />
        <span>
          <strong className="text-[var(--ink)]">{tally.a}</strong> à revoir
        </span>
      </span>
    </div>
  );
}
