import React from 'react';
import { Zap, Radar, MapPin, ShieldAlert, FolderPlus, ExternalLink, Calendar } from 'lucide-react';
import { Incident, TerritorySelection } from '../types';
import { SpeakButton } from './SpeakButton';
import { formatFlashMatinalForSpeech } from '../services/speechService';
import { formatIncidentDateTime } from '../services/customWatchService';

interface FlashMatinalProps {
  items: Incident[];
  isStrict24h: boolean;
  territory: TerritorySelection;
  onSelectIncident: (incident: Incident) => void;
  onScreenIncident: (incident: Incident) => void;
  onAssignToDossier: (incident: Incident) => void;
  onExpandScope: () => void;
}

export const FlashMatinal: React.FC<FlashMatinalProps> = ({
  items,
  isStrict24h,
  territory,
  onSelectIncident,
  onScreenIncident,
  onAssignToDossier,
  onExpandScope
}) => {
  return (
    <section className="stitch-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/80 pb-2.5">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-cyan-electric bg-cyan-500/15 text-cyan-electric">
            <Zap className="w-4 h-4" />
          </span>
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-white">
            Flash Matinal — {isStrict24h ? '3 faits majeurs (24h)' : 'Derniers faits majeurs'} ·{' '}
            <span className="text-cyan-electric">{territory.label}</span>
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {items.length > 0 && (
            <SpeakButton
              speechId={`flash-all-${territory.code}`}
              customText={formatFlashMatinalForSpeech(items, territory.label)}
              label="Écouter le Flash"
              compact
            />
          )}
          <span className="text-xs font-semibold text-slate-200">
            Passe matinale RSS 4 niveaux + CERT-FR
          </span>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-700 bg-obsidian-900/90 p-3 text-xs text-slate-200">
          <span>
            Aucun incident critique signalé sur <strong>{territory.label}</strong> sur la période
            récente.
          </span>
          <button type="button" onClick={onExpandScope} className="stitch-btn py-1.5 text-xs">
            Élargir à la France entière
          </button>
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-3">
          {items.map((inc, idx) => {
            const isCustom = Boolean(inc.isCustomWatchedSource);
            return (
              <div
                key={inc.id}
                className={`flex flex-col justify-between rounded-xl border-2 p-3 transition-colors ${
                  isCustom
                    ? 'border-red-500 bg-red-950/45 shadow-[0_0_16px_rgba(239,68,68,0.28)]'
                    : 'border-slate-700 bg-obsidian-900/95 hover:border-cyan-electric/80'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span
                      className={`inline-flex items-center gap-1 font-mono font-extrabold ${
                        isCustom ? 'text-red-200' : 'text-cyan-electric'
                      }`}
                    >
                      <Calendar className="w-3 h-3 shrink-0" />
                      FLASH #{idx + 1} · {formatIncidentDateTime(inc)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <SpeakButton speechId={`flash-${inc.id}`} incident={inc} compact />
                      {isCustom ? (
                        <span className="rounded border-2 border-red-300 bg-red-600 px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                          SOURCE VEILLÉE
                        </span>
                      ) : (
                        <span
                          className={`rounded border px-2 py-0.5 text-[11px] font-extrabold uppercase ${
                            inc.severity === 'critique'
                              ? 'border-red-400 bg-red-950/80 text-red-100'
                              : inc.severity === 'vigilance'
                              ? 'border-amber-400 bg-amber-950/80 text-amber-100'
                              : 'border-emerald-400 bg-emerald-950/80 text-emerald-100'
                          }`}
                        >
                          {inc.severity}
                        </span>
                      )}
                    </div>
                  </div>

                  <h3
                    className={`mt-1.5 text-sm font-extrabold line-clamp-2 ${
                      isCustom ? 'text-red-100' : 'text-white'
                    }`}
                  >
                    {inc.title}
                  </h3>

                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-100">
                      <MapPin className={`w-3 h-3 ${isCustom ? 'text-red-300' : 'text-cyan-electric'}`} />
                      {inc.targetCompany} ({inc.location.departmentCode})
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ShieldAlert className="w-3 h-3 text-amber-300" />
                      Sensibilité {inc.sensitivityScore}/100
                    </span>
                  </div>

                  <div
                    className={`mt-2 rounded-lg border-2 px-2.5 py-1.5 text-[11px] ${
                      isCustom
                        ? 'border-red-400 bg-red-600/35'
                        : 'border-slate-700/80 bg-obsidian-950'
                    }`}
                  >
                    <a
                      href={inc.primarySource.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex items-center gap-1 font-extrabold underline break-all ${
                        isCustom
                          ? 'text-white hover:text-red-100'
                          : 'text-cyan-electric hover:text-cyan-200'
                      }`}
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span>
                        {inc.primarySource.mediaName} — {inc.primarySource.url}
                      </span>
                    </a>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectIncident(inc)}
                    className="stitch-btn flex-1 py-1.5 text-xs"
                  >
                    Ouvrir le signet
                  </button>
                  <button
                    type="button"
                    onClick={() => onAssignToDossier(inc)}
                    className="stitch-btn border-emerald-500/80 py-1.5 text-xs text-emerald-100 hover:border-emerald-300"
                    title="Classer dans un dossier existant ou créer un nouveau dossier"
                  >
                    <FolderPlus className="w-3.5 h-3.5 text-emerald-300" />
                    + Dossier
                  </button>
                  <button
                    type="button"
                    onClick={() => onScreenIncident(inc)}
                    className="stitch-btn-primary py-1.5 text-xs"
                  >
                    <Radar className="w-3.5 h-3.5 text-cyan-electric" />
                    Cribler
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
