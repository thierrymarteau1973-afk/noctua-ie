import React from 'react';
import {
  Filter,
  Radar,
  MapPin,
  ShieldAlert,
  Lock,
  AlertTriangle,
  FolderPlus,
  ExternalLink
} from 'lucide-react';
import { Dossier, Incident, TerritorySelection } from '../../types';
import { TerritorySelector } from '../TerritorySelector';
import { MultiCriteriaFilterBar } from '../MultiCriteriaFilterBar';
import { FlashMatinal } from '../FlashMatinal';
import { TacticalMap } from '../TacticalMap';
import { IncidentDetailDrawer } from '../IncidentDetailDrawer';
import { SpeakButton } from '../SpeakButton';
import { filterIncidentsByTerritory, getFlashMatinal } from '../../services/correlationEngine';
import { applyMultiCriteriaFilters, MultiCriteriaFilters } from '../../data/multiFilters';

interface WatchMapTabProps {
  incidents: Incident[];
  territory: TerritorySelection;
  onChangeTerritory: (next: TerritorySelection) => void;
  multiFilters: MultiCriteriaFilters;
  onChangeMultiFilters: (next: MultiCriteriaFilters) => void;
  selectedIncident: Incident | null;
  onSelectIncident: (incident: Incident | null) => void;
  onScreenIncident: (incident: Incident) => void;
  onLaunchFilterScreening: () => void;
  onExportPrecisionPdf: () => void;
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
  multiFilters,
  onChangeMultiFilters,
  selectedIncident,
  onSelectIncident,
  onScreenIncident,
  onLaunchFilterScreening,
  onExportPrecisionPdf,
  dossiers,
  onAddToDossier,
  onOpenAssignDossier,
  geojson
}) => {
  const multiFilteredIncidents = applyMultiCriteriaFilters(incidents, multiFilters);
  const scopedIncidents = filterIncidentsByTerritory(multiFilteredIncidents, territory);
  const flash = getFlashMatinal(multiFilteredIncidents, territory);

  const demoCount = incidents.filter((i) => i.dataOrigin === 'DEMO_ILLUSTRATION').length;
  const realCount = incidents.length - demoCount;

  return (
    <div className="space-y-3.5">
      {/* 1. Sélecteur territorial Google Maps (101 Départements / 18 Régions / France / UE) TOUJOURS EN HAUT */}
      <TerritorySelector
        value={territory}
        onChange={onChangeTerritory}
        incidentCount={scopedIncidents.length}
      />

      {/* 2. Barre multi-critères à cases à cocher (Pays/Mouvances, Menaces/Drones, Filières/Défense, Gravité + Période Du/Au) */}
      <MultiCriteriaFilterBar
        filters={multiFilters}
        onChange={onChangeMultiFilters}
        resultCount={scopedIncidents.length}
        totalCount={incidents.length}
        onLaunchScreening={onLaunchFilterScreening}
        onExportPrecisionPdf={onExportPrecisionPdf}
      />

      {/* 3. Carte Google Maps avec effet projecteur + Liste des faits filtrés */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-7 2xl:col-span-8 space-y-2.5">
          <TacticalMap
            incidents={multiFilteredIncidents}
            territory={territory}
            selectedIncidentId={selectedIncident?.id ?? null}
            onSelectIncident={(inc) => onSelectIncident(inc)}
            geojson={geojson}
            heightClass="h-[540px]"
          />
        </div>

        {/* Colonne droite : liste des faits du périmètre */}
        <div className="xl:col-span-5 2xl:col-span-4">
          <div className="stitch-panel flex h-[540px] flex-col p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 pb-2.5">
              <h2 className="inline-flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-white">
                <Filter className="w-4 h-4 text-cyan-electric" />
                Faits sur le périmètre ({scopedIncidents.length})
              </h2>
              <span className="text-[11px] font-semibold text-amber-200">
                {realCount} réel(s) · {demoCount} démo
              </span>
            </div>

            <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto pr-1">
              {scopedIncidents.length === 0 ? (
                <div className="rounded-xl border border-slate-700 bg-obsidian-900 p-4 text-center text-xs text-slate-300 space-y-2">
                  <p>
                    Aucun fait ne correspond à cette combinaison de filtres dans le périmètre{' '}
                    <strong>{territory.label}</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={onLaunchFilterScreening}
                    className="stitch-btn-primary py-1.5 text-xs"
                  >
                    <Radar className="w-3.5 h-3.5 text-cyan-electric" />
                    Élargir la recherche sur Google / Yandex / Baidu / GDELT
                  </button>
                </div>
              ) : (
                scopedIncidents.map((inc) => (
                  <div
                    key={inc.id}
                    className={`rounded-xl border-2 p-3 transition-colors ${
                      selectedIncident?.id === inc.id
                        ? 'border-cyan-electric bg-cyan-950/35'
                        : 'border-slate-700 bg-obsidian-900/95 hover:border-cyan-electric/80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-bold text-cyan-electric">
                        {inc.date} · {inc.sirene.nafCode}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <SpeakButton speechId={`list-${inc.id}`} incident={inc} compact />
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
                      </div>
                    </div>

                    <h3 className="mt-1.5 text-base font-extrabold text-white">{inc.targetCompany}</h3>
                    <p className="mt-1 text-sm text-slate-100 line-clamp-2">{inc.title}</p>

                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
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

      {/* 4. Flash Matinal 24h pour le périmètre et les filtres sélectionnés */}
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

      {/* Fenêtre dédiée du signet enrichi */}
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
