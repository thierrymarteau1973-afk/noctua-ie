import React from 'react';
import { BellRing, CheckCircle2, XCircle, ExternalLink, Calendar } from 'lucide-react';
import { DossierAlert } from '../types';
import { SpeakButton } from './SpeakButton';
import { formatIncidentDateTime } from '../services/customWatchService';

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
    <div className="border-b-2 border-amber-400/80 bg-gradient-to-r from-[#2D1A06] via-[#131C2E] to-[#0D1628] px-4 py-2">
      <div className="mx-auto flex max-w-[1920px] flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-amber-400 bg-amber-500/20 text-amber-300">
            <BellRing className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-extrabold text-white">
              <span className="text-amber-300">
                Alerte dossier [{top.dossierName}]
              </span>
              <span className="rounded border border-cyan-electric bg-cyan-500/20 px-2 py-0.5 text-[11px] font-extrabold text-cyan-100">
                {top.match.strength} ({top.match.score}/4)
              </span>
              {alerts.length > 1 && (
                <span className="text-xs font-bold text-slate-200">
                  +{alerts.length - 1} autre(s)
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-100">
              <span className="mr-1.5 inline-flex items-center gap-1 rounded border border-cyan-electric/50 bg-cyan-950/60 px-1.5 py-0.5 font-mono text-[11px] font-bold text-cyan-electric">
                <Calendar className="w-3 h-3" />
                {formatIncidentDateTime(top.incident)}
              </span>
              <strong className="text-white">{top.incident.targetCompany}</strong> (
              {top.incident.location.departmentName}) — {top.incident.title}{' '}
              <a
                href={top.incident.primarySource.url}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-1 inline-flex items-center gap-1 font-bold text-cyan-electric underline hover:text-white"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Source : {top.incident.primarySource.mediaName}
              </a>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SpeakButton speechId={`alert-${top.incident.id}`} incident={top.incident} compact />
          <button
            type="button"
            onClick={() => onInspectIncident(top.incident.id)}
            className="stitch-btn py-1 px-2.5 text-xs"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Voir la fiche
          </button>
          <button
            type="button"
            onClick={() => onAttach(top.dossierId, top.incident.id)}
            className="inline-flex items-center gap-1.5 rounded-lg border-2 border-emerald-400 bg-emerald-600/35 px-3 py-1 text-xs font-extrabold text-white hover:bg-emerald-600/55"
          >
            <CheckCircle2 className="w-4 h-4" />
            Rattacher
          </button>
          <button
            type="button"
            onClick={() => onIgnore(top.dossierId, top.incident.id)}
            className="inline-flex items-center gap-1.5 rounded-lg border-2 border-slate-400 bg-[#14223B] px-3 py-1 text-xs font-bold text-white hover:border-red-400 hover:text-red-200"
          >
            <XCircle className="w-4 h-4" />
            Ignorer
          </button>
        </div>
      </div>
    </div>
  );
};
