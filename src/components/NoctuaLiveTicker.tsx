import React, { useMemo, useState } from 'react';
import { Pause, Play, RefreshCw, ChevronDown, Radio } from 'lucide-react';
import { Incident } from '../types';
import { formatIncidentDateTime, formatParisTime } from '../services/customWatchService';
import { resolveSourceCategory } from '../services/customMapTabsService';

interface NoctuaLiveTickerProps {
  incidents: Incident[];
  lastLiveSyncAt: string | null;
  isLiveSyncing: boolean;
  onRefreshNow: () => void;
  onSelectIncident: (inc: Incident) => void;
}

export const NoctuaLiveTicker: React.FC<NoctuaLiveTickerProps> = ({
  incidents,
  lastLiveSyncAt,
  isLiveSyncing,
  onRefreshNow,
  onSelectIncident
}) => {
  const [paused, setPaused] = useState(false);
  const [minimized, setMinimized] = useState(false);

  // Dernières 25 actualités les plus fraîches (déjà triées antéchronologiquement)
  const tickerItems = useMemo(() => incidents.slice(0, 25), [incidents]);

  // Vitesse de défilement proportionnelle au nombre de titres (~5.5 s par dépêche, min 45 s)
  const durationSec = Math.max(45, Math.min(180, tickerItems.length * 6));

  const lastSyncShort = useMemo(() => {
    if (!lastLiveSyncAt) return '';
    const full = formatParisTime(lastLiveSyncAt);
    const parts = full.split(' à ');
    return parts[1] || full;
  }, [lastLiveSyncAt]);

  if (minimized) {
    return (
      <div className="fixed bottom-3 right-3 z-[1150]">
        <button
          type="button"
          onClick={() => setMinimized(false)}
          data-voice-text="Afficher le bandeau défilant Noctua Live des dernières actualités."
          className="inline-flex items-center gap-2 rounded-full border-2 border-red-500 bg-[#071020]/95 px-3 py-1.5 text-xs font-extrabold text-white shadow-xl backdrop-blur hover:border-cyan-electric cursor-pointer"
          title="Réafficher le bandeau défilant Noctua Live"
        >
          <span className="h-2 w-2 rounded-full bg-red-500 animate-ping" />
          <span>NOCTUA LIVE</span>
          <span className="rounded bg-red-600/40 px-1.5 py-0.5 text-[10px] text-red-100">
            {tickerItems.length}
          </span>
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Noctua Live — Fil d'actualité en continu"
      className="sticky bottom-0 z-[1150] w-full border-t-2 border-cyan-electric/60 bg-[#060d1c]/95 text-xs text-slate-100 shadow-[0_-6px_22px_rgba(0,0,0,0.65)] backdrop-blur-md"
    >
      <div className="mx-auto flex h-9 max-w-[1920px] items-center">
        {/* Badge fixe gauche : NOCTUA LIVE */}
        <div
          data-voice-text={`Noctua Live : fil d'actualité en continu, ${tickerItems.length} dépêches récentes, actualisation automatique toutes les 60 secondes.`}
          className="flex h-full shrink-0 items-center gap-2 border-r border-red-400/70 bg-gradient-to-r from-red-700 via-red-600 to-red-700 px-3 font-black uppercase tracking-wider text-white select-none"
        >
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-80" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-white" />
          </span>
          <Radio className="h-3.5 w-3.5 hidden sm:block" />
          <span className="text-[11px] sm:text-xs">NOCTUA LIVE</span>
        </div>

        {/* Ruban défilant continu (double piste pour boucle sans couture, pause auto au survol) */}
        <div className="noctua-ticker-viewport relative flex-1 overflow-hidden whitespace-nowrap">
          {tickerItems.length === 0 ? (
            <div className="px-4 text-xs text-slate-300">
              En attente de synchronisation des dépêches OSINT en temps réel...
            </div>
          ) : (
            <div
              className={`noctua-ticker-track ${paused ? 'is-paused' : ''}`}
              style={{ ['--ticker-duration' as string]: `${durationSec}s` }}
            >
              {[0, 1].map((dupIdx) => (
                <div
                  key={dupIdx}
                  aria-hidden={dupIdx === 1}
                  className="inline-flex items-center"
                >
                  {tickerItems.map((inc) => {
                    const isCustom = Boolean(inc.isCustomWatchedSource);
                    const sourceCat = resolveSourceCategory(inc);
                    const isClaim = !isCustom && sourceCat === 'claim';
                    const isBlog = !isCustom && sourceCat === 'blog';
                    const isOfficial = !isCustom && sourceCat === 'official';
                    const isCritical = inc.severity === 'critique';
                    const timeLabel = formatIncidentDateTime(inc);
                    return (
                      <button
                        key={`${dupIdx}-${inc.id}`}
                        type="button"
                        onClick={() => onSelectIncident(inc)}
                        data-voice-text={`Noctua Live. ${isOfficial ? 'Publication officielle IE. ' : isClaim ? 'Revendication. ' : isBlog ? 'Blog IE. ' : ''}${inc.primarySource.mediaName}. ${inc.title}.`}
                        title={`${inc.primarySource.mediaName} (${timeLabel}) — Cliquer pour ouvrir la fiche`}
                        className="group inline-flex items-center gap-2 px-4 py-1 text-left transition-colors hover:bg-cyan-500/15 cursor-pointer"
                      >
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase ${
                            isCustom
                              ? 'border border-red-400 bg-red-600/40 text-red-100'
                              : isClaim
                              ? 'border border-fuchsia-400 bg-fuchsia-600/40 text-fuchsia-100'
                              : isBlog
                              ? 'border border-violet-400 bg-violet-600/40 text-violet-100'
                              : isOfficial
                              ? 'border border-sky-300 bg-sky-600/45 text-sky-100'
                              : isCritical
                              ? 'border border-amber-400/80 bg-amber-600/30 text-amber-200'
                              : 'border border-cyan-500/60 bg-cyan-950/80 text-cyan-200'
                          }`}
                        >
                          {isOfficial ? 'OFFICIEL IE · ' : isClaim ? 'REVENDIC. · ' : isBlog ? 'BLOG IE · ' : ''}
                          {inc.primarySource.mediaName}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400">{timeLabel}</span>
                        <span
                          className={`font-semibold group-hover:text-cyan-electric ${
                            isCustom ? 'text-red-200' : 'text-white'
                          }`}
                        >
                          {inc.title}
                        </span>
                        <span className="ml-2 text-cyan-electric/60 select-none">◆</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Contrôles discrets à droite : heure MAJ, rafraîchir, pause/lecture, replier */}
        <div className="flex h-full shrink-0 items-center gap-1 border-l border-slate-700/90 bg-[#081226] px-2">
          {lastSyncShort && (
            <span
              className="hidden md:inline-block pr-1 font-mono text-[10px] text-slate-300"
              title="Dernière actualisation du fil Noctua Live (renouvellement auto toutes les 60 s)"
            >
              MAJ {lastSyncShort}
            </span>
          )}
          <button
            type="button"
            onClick={onRefreshNow}
            disabled={isLiveSyncing}
            data-voice-text="Actualiser immédiatement les dernières nouvelles de Noctua Live."
            title="Actualiser le fil Noctua Live maintenant"
            className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-600 bg-obsidian-900 text-cyan-electric hover:border-cyan-electric disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3 w-3 ${isLiveSyncing ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            data-voice-text={
              paused
                ? 'Reprendre le défilement du bandeau Noctua Live.'
                : 'Mettre en pause le bandeau Noctua Live.'
            }
            title={paused ? 'Reprendre le défilement' : 'Mettre en pause'}
            className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-600 bg-obsidian-900 text-slate-200 hover:border-cyan-electric hover:text-white cursor-pointer"
          >
            {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
          </button>
          <button
            type="button"
            onClick={() => setMinimized(true)}
            data-voice-text="Réduire le bandeau Noctua Live."
            title="Réduire le bandeau en pastille discrète"
            className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-600 bg-obsidian-900 text-slate-300 hover:border-cyan-electric hover:text-white cursor-pointer"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
};
