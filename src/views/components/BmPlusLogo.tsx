import { useState } from 'react';

export function BmPlusLogo({
  size = 'md',
  tone = 'light',
}: {
  size?: 'sm' | 'md' | 'lg';
  tone?: 'light' | 'dark';
}) {
  const [imgFailed, setImgFailed] = useState(false);

  const boxSize =
    size === 'sm' ? 'h-9 w-9 rounded-lg' : size === 'lg' ? 'h-14 w-14 rounded-2xl' : 'h-11 w-11 rounded-xl';
  const borderClass =
    tone === 'light' ? 'border-[#ecc04c]/45 shadow-md' : 'border-[#ecc04c]/50 shadow-sm';

  return (
    <span className="inline-flex items-center shrink-0 select-none">
      {!imgFailed ? (
        <img
          src="/pwa-192x192.png"
          alt="Logo BM+"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`${boxSize} object-cover border ${borderClass} shrink-0`}
        />
      ) : (
        <span
          className={`grid place-items-center ${boxSize} bg-gradient-to-br from-[#051b18] to-[#0e6855] border ${borderClass} font-display font-extrabold text-white text-sm tracking-tight shrink-0`}
        >
          BM<span className="text-[var(--gold)]">+</span>
        </span>
      )}
    </span>
  );
}
