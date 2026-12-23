import React from 'react';
import { BellRing, CheckCircle2, XCircle, ExternalLink } from 'lucide-react';
import { DossierAlert } from '../types';

interface AlertBannerProps {
  alerts: DossierAlert[];
  onAttach: (dossierId: string, incidentId: string) => void;
  onIgnore: (dossierId: string, incidentId: string) => void;
  onInspectIncident: (incidentId: string) => void;
}

export const AlertBanner: React.FC<AlertBannerProps> = ({
  alerts,
  onAttach,
  onIgnore,
  onInspectIncident
}) => {
  if (alerts.length === 0) return null;

  const top = alerts[0];

  return (
    <div className="border-b-2 border-amber-500/70 bg-gradient-to-r from-amber-950/85 via-obsidian-900 to-obsidian-900 px-4 py-2.5">
      <div className="mx-auto flex max-w-[1920px] flex-wrap items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 border-amber-400 bg-amber-500/20 text-amber-300">
            <BellRing className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-white">
              <span className="text-amber-300">
                Attention : un nouveau fait peut se rattacher au dossier [{top.dossierName}]
              </span>
              <span className="rounded border border-cyan-electric/60 bg-cyan-500/15 px-2 py-0.5 text-xs font-extrabold text-cyan-200">
                {top.match.strength} ({top.match.score}/4 critères)
              </span>
              {alerts.length > 1 && (
                <span className="text-xs font-semibold text-slate-300">
                  +{alerts.length - 1} autre(s) alerte(s) en attente
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-200">
              <span className="font-semibold text-white">{top.incident.targetCompany}</span> (
              {top.incident.location.departmentName}) — {top.incident.title}{' '}
              <a
                href={top.incident.primarySource.url}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-1 inline-flex items-center gap-1 font-bold text-cyan-electric underline hover:text-cyan-200"
              >
                <ExternalLink className="w-3 h-3" />
                Source : {top.incident.primarySource.mediaName}
              </a>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onInspectIncident(top.incident.id)}
            className="stitch-btn py-1.5 text-xs"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Voir la fiche
          </button>
          <button
            type="button"
            onClick={() => onAttach(top.dossierId, top.incident.id)}
            className="inline-flex items-center gap-1.5 rounded-lg border-2 border-emerald-400 bg-emerald-600/25 px-3 py-1.5 text-xs font-bold text-emerald-100 hover:bg-emerald-600/40"
          >
            <CheckCircle2 className="w-4 h-4" />
            Rattacher au dossier
          </button>
          <button
            type="button"
            onClick={() => onIgnore(top.dossierId, top.incident.id)}
            className="inline-flex items-center gap-1.5 rounded-lg border-2 border-slate-500 bg-obsidian-800 px-3 py-1.5 text-xs font-bold text-slate-200 hover:border-red-400 hover:text-red-200"
          >
            <XCircle className="w-4 h-4" />
            Ignorer
          </button>
        </div>
      </div>
    </div>
  );
};
