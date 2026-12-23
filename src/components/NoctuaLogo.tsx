import React from 'react';

interface NoctuaLogoProps {
  compact?: boolean;
}

export const NoctuaLogo: React.FC<NoctuaLogoProps> = ({ compact = false }) => {
  return (
    <div className="flex items-center gap-3 select-none">
      <div className="relative flex flex-col items-center justify-center rounded-xl border border-cyan-electric/50 bg-gradient-to-b from-[#0E1E3C] to-[#04070F] px-2.5 py-1.5 shadow-cyan-glow">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 120 82"
          className={compact ? 'h-8 w-10' : 'h-9 w-12'}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="hdrOwlStroke" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#00E5FF" />
              <stop offset="55%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#1D6BFF" />
            </linearGradient>
            <filter id="hdrOwlGlow" x="-25%" y="-25%" width="150%" height="150%">
              <feGaussianBlur stdDeviation="1.8" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <g filter="url(#hdrOwlGlow)" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path
              d="M24 8 L44 21 L60 15 L76 21 L96 8 L90 36 L98 52 L80 70 L60 78 L40 70 L22 52 L30 36 Z"
              stroke="url(#hdrOwlStroke)"
              strokeWidth="2.6"
            />
            <path d="M29 15 L52 33 L60 44 L68 33 L91 15" stroke="#00E5FF" strokeWidth="2.1" />
            <path d="M30 36 L38 55 L60 69 L82 55 L90 36" stroke="#1D6BFF" strokeWidth="1.9" />
            <circle cx="44" cy="43" r="9.5" stroke="#A5F3FC" strokeWidth="2.1" />
            <circle cx="76" cy="43" r="9.5" stroke="#A5F3FC" strokeWidth="2.1" />
            <circle cx="44" cy="43" r="3.4" fill="#00E5FF" stroke="#E0F2FE" strokeWidth="0.9" />
            <circle cx="76" cy="43" r="3.4" fill="#00E5FF" stroke="#E0F2FE" strokeWidth="0.9" />
            <path
              d="M60 44 L55 54 L60 61 L65 54 Z"
              fill="#00E5FF"
              fillOpacity="0.3"
              stroke="#00E5FF"
              strokeWidth="1.8"
            />
            <line x1="12" y1="43" x2="22" y2="43" stroke="#00E5FF" strokeWidth="1.8" />
            <line x1="98" y1="43" x2="108" y2="43" stroke="#00E5FF" strokeWidth="1.8" />
            <circle cx="10" cy="43" r="1.8" fill="#00E5FF" />
            <circle cx="110" cy="43" r="1.8" fill="#00E5FF" />
          </g>
        </svg>
        <span className="mt-0.5 text-[10px] font-extrabold tracking-[0.26em] text-white leading-none">
          NOCTUA <span className="text-cyan-electric">IE</span>
        </span>
      </div>
      {!compact && (
        <div className="hidden xl:flex flex-col">
          <span className="text-xs font-bold uppercase tracking-widest text-cyan-electric">
            Veille Économique & OSINT
          </span>
          <span className="text-[11px] text-slate-300">
            Protection des Entreprises Stratégiques
          </span>
        </div>
      )}
    </div>
  );
};
