import React, { useState } from 'react';
import { Filter, Radar, MapPin, ShieldAlert, Lock, AlertTriangle, FolderPlus, ExternalLink } from 'lucide-react';
import { Dossier, Incident, SeverityLevel, TerritorySelection } from '../../types';
import { TerritorySelector } from '../TerritorySelector';
import { FlashMatinal } from '../FlashMatinal';
import { TacticalMap } from '../TacticalMap';
import { IncidentDetailDrawer } from '../IncidentDetailDrawer';
import { filterIncidentsByTerritory, getFlashMatinal } from '../../services/correlationEngine';

interface WatchMapTabProps {
  incidents: Incident[];
  territory: TerritorySelection;
  onChangeTerritory: (next: TerritorySelection) => void;
  selectedIncident: Incident | null;
  onSelectIncident: (incident: Incident | null) => void;
  onScreenIncident: (incident: Incident) => void;
  dossiers: Dossier[];
  onAddToDossier: (dossierId: string, incidentId: string) => void;
  onOpenAssignDossier: (incident: Incident) => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  geojson: any;
}

export const WatchMapTab: React.FC<WatchMapTabProps> = ({
  incidents,
  territory,
  onChangeTerritory,
  selectedIncident,
  onSelectIncident,
  onScreenIncident,
  dossiers,
  onAddToDossier,
  onOpenAssignDossier,
  geojson
}) => {
  const [severityFilter, setSeverityFilter] = useState<'all' | SeverityLevel>('all');
  const [realOnlyFilter, setRealOnlyFilter] = useState(false);
  const [confirmedOnlyFilter, setConfirmedOnlyFilter] = useState(false);

  const credibilityFilteredIncidents = incidents.filter((inc) => {
    if (realOnlyFilter && inc.dataOrigin === 'DEMO_ILLUSTRATION') return false;
    if (confirmedOnlyFilter && inc.reliability !== 'CONFIRMÉ / OFFICIEL') return false;
    return true;
  });

  const scopedIncidents = filterIncidentsByTerritory(credibilityFilteredIncidents, territory);
  const filteredList =
    severityFilter === 'all'
      ? scopedIncidents
      : scopedIncidents.filter((inc) => inc.severity === severityFilter);

  const flash = getFlashMatinal(credibilityFilteredIncidents, territory);

  const demoCount = incidents.filter((i) => i.dataOrigin === 'DEMO_ILLUSTRATION').length;
  const realCount = incidents.length - demoCount;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-amber-400/75 bg-amber-950/40 px-4 py-2.5 text-xs text-amber-100">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
          <span>
            <strong>Transparence &amp; Crédibilité des sources :</strong> {realCount} fait(s) OSINT
            réel(s) · {demoCount} fiche(s) <strong>spécimen démo</strong>.
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setRealOnlyFilter((v) => !v)}
            className={`rounded-lg border-2 px-3 py-1 text-xs font-extrabold transition-all ${
              realOnlyFilter
                ? 'border-emerald-400 bg-emerald-600/30 text-white'
                : 'border-slate-500 bg-obsidian-900 text-slate-200 hover:border-emerald-400'
            }`}
          >
            {realOnlyFilter ? '✓ OSINT réels uniquement' : 'Masquer les exemples démo'}
          </button>

          <button
            type="button"
            onClick={() => setConfirmedOnlyFilter((v) => !v)}
            className={`rounded-lg border-2 px-3 py-1 text-xs font-extrabold transition-all ${
              confirmedOnlyFilter
                ? 'border-cyan-electric bg-cyan-500/25 text-white'
                : 'border-slate-500 bg-obsidian-900 text-slate-200 hover:border-cyan-electric'
            }`}
          >
            {confirmedOnlyFilter
              ? '✓ Confirmé / Officiel uniquement'
              : 'Filtrer : Confirmé / Officiel'}
          </button>
        </div>
      </div>

      <FlashMatinal
        items={flash.items}
        isStrict24h={flash.isStrict24h}
        territory={territory}
        onSelectIncident={(inc) => onSelectIncident(inc)}
        onScreenIncident={onScreenIncident}
        onAssignToDossier={onOpenAssignDossier}
        onExpandScope={() =>
          onChangeTerritory({ level: 'national', code: 'FR', label: 'France entière' })
        }
      />

      <TerritorySelector
        value={territory}
        onChange={onChangeTerritory}
        incidentCount={scopedIncidents.length}
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Colonne carte tactique */}
        <div className="xl:col-span-7 2xl:col-span-8 space-y-3">
          <TacticalMap
            incidents={credibilityFilteredIncidents}
            territory={territory}
            selectedIncidentId={selectedIncident?.id ?? null}
            onSelectIncident={(inc) => onSelectIncident(inc)}
            geojson={geojson}
            heightClass="h-[580px]"
          />
        </div>

        {/* Colonne droite : liste des faits du périmètre */}
        <div className="xl:col-span-5 2xl:col-span-4">
          <div className="stitch-panel flex h-[580px] flex-col p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 pb-3">
              <h2 className="inline-flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-white">
                <Filter className="w-4 h-4 text-cyan-electric" />
                Faits sur le périmètre ({filteredList.length})
              </h2>

              <div className="flex items-center gap-1.5">
                {(['all', 'critique', 'vigilance', 'confirme'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setSeverityFilter(lvl)}
                    className={`rounded-md border px-2 py-1 text-[11px] font-bold uppercase ${
                      severityFilter === lvl
                        ? 'border-cyan-electric bg-cyan-500/20 text-white'
                        : 'border-slate-600 bg-obsidian-900 text-slate-300 hover:border-slate-400'
                    }`}
                  >
                    {lvl === 'all' ? 'Tous' : lvl}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto pr-1">
              {filteredList.length === 0 ? (
                <div className="rounded-xl border border-slate-700 bg-obsidian-900 p-4 text-center text-xs text-slate-300">
                  Aucun fait ne correspond à ce filtre dans le périmètre{' '}
                  <strong>{territory.label}</strong>. Cliquez sur un marqueur de la carte ou
                  élargissez l&apos;échelle territoriale.
                </div>
              ) : (
                filteredList.map((inc) => (
                  <div
                    key={inc.id}
                    className={`rounded-xl border-2 p-3 transition-colors ${
                      selectedIncident?.id === inc.id
                        ? 'border-cyan-electric bg-cyan-950/35'
                        : 'border-slate-700 bg-obsidian-900/95 hover:border-cyan-electric/80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono font-bold text-cyan-electric">
                        {inc.date} · {inc.sirene.nafCode}
                      </span>
                      <span
                        className={`rounded border px-1.5 py-0.5 font-extrabold uppercase ${
                          inc.severity === 'critique'
                            ? 'border-red-400 bg-red-950/70 text-red-200'
                            : inc.severity === 'vigilance'
                            ? 'border-amber-400 bg-amber-950/70 text-amber-200'
                            : 'border-emerald-400 bg-emerald-950/70 text-emerald-200'
                        }`}
                      >
                        {inc.severity}
                      </span>
                    </div>

                    <h3 className="mt-1 text-sm font-extrabold text-white">
                      {inc.targetCompany}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-200 line-clamp-2">{inc.title}</p>

                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-cyan-electric" />
                        {inc.location.departmentName}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ShieldAlert className="w-3 h-3 text-amber-300" />
                        {inc.sensitivityScore}/100
                      </span>
                      {inc.primarySource.isPaywalled && (
                        <span className="inline-flex items-center gap-1 text-orange-300 font-bold">
                          <Lock className="w-3 h-3" />
                          Abonné
                        </span>
                      )}
                      {inc.sirene.homonymyWarning && (
                        <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                          <AlertTriangle className="w-3 h-3" />
                          Homonymie
                        </span>
                      )}
                    </div>

                    <div className="mt-2 rounded-lg border border-slate-700/80 bg-obsidian-950 px-2.5 py-1.5 text-[11px]">
                      <a
                        href={inc.primarySource.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-bold text-cyan-electric underline hover:text-cyan-200 break-all"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span>
                          {inc.primarySource.mediaName} — {inc.primarySource.url}
                        </span>
                      </a>
                      {inc.secondaryMedia.length > 0 && (
                        <div className="mt-0.5 text-[10px] text-slate-400">
                          (information également reprise par {inc.secondaryMedia.join(', ')})
                        </div>
                      )}
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectIncident(inc)}
                        className="stitch-btn flex-1 py-1.5 text-xs"
                      >
                        Signet GPS / Sirene
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenAssignDossier(inc)}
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
                        Cribler ce fait
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Fenêtre dédiée du signet enrichi (toujours visible immédiatement à l'écran) */}
      {selectedIncident && (
        <IncidentDetailDrawer
          incident={selectedIncident}
          dossiers={dossiers}
          onClose={() => onSelectIncident(null)}
          onScreenIncident={(inc) => {
            onSelectIncident(null);
            onScreenIncident(inc);
          }}
          onAddToDossier={onAddToDossier}
          onOpenAssignModal={onOpenAssignDossier}
        />
      )}
    </div>
  );
};
