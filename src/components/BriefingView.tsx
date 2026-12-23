import React from 'react';
import { Minimize2, ShieldCheck, FileDown, ExternalLink } from 'lucide-react';
import { CorrelationMatch, Dossier, Incident, TerritorySelection } from '../types';
import { NoctuaLogo } from './NoctuaLogo';
import { TacticalMap } from './TacticalMap';
import { CorrelationGraph } from './CorrelationGraph';
import { buildDeterministicSynthesis } from '../services/aiRelay';

interface BriefingViewProps {
  incidents: Incident[];
  territory: TerritorySelection;
  selectedIncident: Incident | null;
  matches: CorrelationMatch[];
  activeDossier: Dossier | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  geojson: any;
  onSelectIncident: (inc: Incident) => void;
  onExportPdf: () => void;
  onExit: () => void;
}

export const BriefingView: React.FC<BriefingViewProps> = ({
  incidents,
  territory,
  selectedIncident,
  matches,
  activeDossier,
  geojson,
  onSelectIncident,
  onExportPdf,
  onExit
}) => {
  const focusTitle = selectedIncident
    ? selectedIncident.targetCompany
    : activeDossier
    ? activeDossier.name
    : `Situation ${territory.label}`;

  const synthesis = buildDeterministicSynthesis(focusTitle, matches);

  return (
    <div className="fixed inset-0 z-[1500] flex flex-col overflow-y-auto bg-obsidian-950 text-white">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-cyan-electric/60 bg-obsidian-900 px-6 py-3">
        <div className="flex items-center gap-4">
          <NoctuaLogo compact />
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded border border-cyan-electric bg-cyan-500/15 px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wider text-cyan-electric">
                MODE BRIEFING — POINT DE SITUATION
              </span>
              <span className="text-xs font-semibold text-slate-300">
                Périmètre : {territory.label}
              </span>
            </div>
            <h1 className="mt-0.5 text-lg font-extrabold text-white">{focusTitle}</h1>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {activeDossier && (
            <button type="button" onClick={onExportPdf} className="stitch-btn">
              <FileDown className="w-4 h-4 text-cyan-electric" />
              Exporter PDF normé
            </button>
          )}
          <button type="button" onClick={onExit} className="stitch-btn-primary">
            <Minimize2 className="w-4 h-4 text-cyan-electric" />
            Quitter le mode Briefing
          </button>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-[1920px] flex-1 grid-cols-1 gap-4 p-5 xl:grid-cols-12">
        <div className="xl:col-span-7 space-y-4">
          <TacticalMap
            incidents={incidents}
            territory={territory}
            selectedIncidentId={selectedIncident?.id ?? null}
            onSelectIncident={onSelectIncident}
            geojson={geojson}
            heightClass="h-[520px]"
          />
        </div>

        <div className="xl:col-span-5 flex flex-col gap-4">
          <CorrelationGraph
            centerLabel={focusTitle}
            centerSubLabel={selectedIncident ? selectedIncident.sirene.nafCode : territory.label}
            matches={matches}
            onSelectIncident={onSelectIncident}
          />

          <section className="stitch-panel flex-1 p-4">
            <div className="flex items-center justify-between border-b border-slate-700 pb-2">
              <h2 className="inline-flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-cyan-electric">
                <ShieldCheck className="w-4 h-4" />
                Synthèse d&apos;aide à la décision (Sources ouvertes)
              </h2>
              <span className="text-[11px] font-bold text-amber-300">Usage restreint</span>
            </div>
            <pre className="mt-3 whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-100">
              {synthesis}
            </pre>

            {matches.length > 0 && (
              <div className="mt-3 border-t border-slate-700 pt-2.5 space-y-1">
                <div className="text-[11px] font-extrabold uppercase text-cyan-electric">
                  Sources vérifiées cliquables ({Math.min(5, matches.length)}) :
                </div>
                {matches.slice(0, 5).map((m, i) => (
                  <div key={m.incident.id} className="text-[11px]">
                    <a
                      href={m.incident.primarySource.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-cyan-200 underline hover:text-white break-all"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span>
                        [Réf. #{i + 1}] {m.incident.primarySource.mediaName} —{' '}
                        {m.incident.primarySource.url}
                      </span>
                    </a>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
};
