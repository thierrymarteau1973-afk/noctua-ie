import React, { useState } from 'react';
import {
  Filter,
  Radar,
  MapPin,
  ShieldAlert,
  Lock,
  AlertTriangle,
  FolderPlus,
  ExternalLink,
  Calendar,
  RefreshCw,
  PlusCircle,
  Radio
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
import {
  formatIncidentDateTime,
  formatParisTime,
  getIncidentTimestamp,
  getParisMapRefreshSchedule
} from '../../services/customWatchService';
import { SireneLookupResult } from '../../services/sireneService';
import { resolveSourceCategory } from '../../services/customMapTabsService';

interface WatchMapTabProps {
  userKey: string;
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
  onQualifyIncident: (incidentId: string, candidate: SireneLookupResult) => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  geojson: any;
  // Temps réel, veille URL et rafraîchissement Maps dimanche 23h FR
  lastLiveSyncAt: string | null;
  isLiveSyncing: boolean;
  onRefreshLiveFeed: () => void;
  watchedSourcesCount: number;
  onOpenWatchedSources: () => void;
  mapRefreshNonce: number;
  mapLastRefreshedAt: string | null;
  nextMapRefreshLabel: string;
  onManualMapRefresh: () => void;
}

export const WatchMapTab: React.FC<WatchMapTabProps> = ({
  userKey,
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
  onQualifyIncident,
  geojson,
  lastLiveSyncAt,
  isLiveSyncing,
  onRefreshLiveFeed,
  watchedSourcesCount,
  onOpenWatchedSources,
  mapRefreshNonce,
  mapLastRefreshedAt,
  nextMapRefreshLabel,
  onManualMapRefresh
}) => {
  const [sourceFeedFilter, setSourceFeedFilter] = useState<
    'ALL' | 'OFFICIAL' | 'PRESS' | 'BLOG' | 'CLAIM' | 'CUSTOM'
  >('ALL');

  const multiFilteredIncidents = applyMultiCriteriaFilters(incidents, multiFilters);

  // Fenêtre anti-surcharge de la carte : par défaut, seuls les faits publiés/détectés
  // depuis le dernier dimanche 23h00 (heure française) sont tracés sur la carte en temps réel.
  // Dès que l'utilisateur choisit un créneau (Du / Au ou Tout l'historique), la carte réaffiche la période demandée.
  const hasCustomPeriod = Boolean(
    multiFilters.dateFrom || multiFilters.dateTo || multiFilters.includeAllHistory
  );
  const parisSchedule = getParisMapRefreshSchedule();

  const mapIncidents = hasCustomPeriod
    ? multiFilteredIncidents
    : multiFilteredIncidents.filter((inc) => {
        const ts = getIncidentTimestamp(inc);
        return ts >= parisSchedule.lastSlotTimestampMs;
      });

  const archivedFromMapCount = Math.max(0, multiFilteredIncidents.length - mapIncidents.length);
  const mapWindowBadge = hasCustomPeriod
    ? multiFilters.dateFrom || multiFilters.dateTo
      ? `Période choisie (${multiFilters.dateFrom || '...'} → ${multiFilters.dateTo || "aujourd'hui"})`
      : 'Historique complet'
    : `Semaine en cours (depuis ${parisSchedule.lastSlotLabel}) · Temps réel`;

  const rawScoped = filterIncidentsByTerritory(multiFilteredIncidents, territory);
  // Toujours inclure les nouvelles publications des URLs personnalisées en tête (triées par date/heure décroissante)
  const customWatched = multiFilteredIncidents.filter((i) => i.isCustomWatchedSource);
  const scopedIds = new Set(rawScoped.map((i) => i.id));
  const combinedScoped = [
    ...customWatched.filter((i) => !scopedIds.has(i.id)),
    ...rawScoped
  ].sort((a, b) => {
    const diff = getIncidentTimestamp(b) - getIncidentTimestamp(a);
    if (diff !== 0) return diff;
    return (b.isCustomWatchedSource ? 1 : 0) - (a.isCustomWatchedSource ? 1 : 0);
  });

  const scopedIncidents = combinedScoped;
  const visibleFeedIncidents = scopedIncidents.filter((inc) => {
    if (sourceFeedFilter === 'ALL') return true;
    if (sourceFeedFilter === 'CUSTOM') return Boolean(inc.isCustomWatchedSource);
    const cat = resolveSourceCategory(inc);
    if (sourceFeedFilter === 'OFFICIAL') return !inc.isCustomWatchedSource && cat === 'official';
    if (sourceFeedFilter === 'BLOG') return !inc.isCustomWatchedSource && cat === 'blog';
    if (sourceFeedFilter === 'CLAIM') return !inc.isCustomWatchedSource && cat === 'claim';
    return !inc.isCustomWatchedSource && cat === 'press';
  });

  const officialFeedCount = scopedIncidents.filter(
    (i) => !i.isCustomWatchedSource && resolveSourceCategory(i) === 'official'
  ).length;
  const blogFeedCount = scopedIncidents.filter(
    (i) => !i.isCustomWatchedSource && resolveSourceCategory(i) === 'blog'
  ).length;
  const claimFeedCount = scopedIncidents.filter(
    (i) => !i.isCustomWatchedSource && resolveSourceCategory(i) === 'claim'
  ).length;
  const pressFeedCount = scopedIncidents.filter(
    (i) => !i.isCustomWatchedSource && resolveSourceCategory(i) === 'press'
  ).length;
  const customScopedCount = scopedIncidents.filter((i) => i.isCustomWatchedSource).length;

  const flash = getFlashMatinal(multiFilteredIncidents, territory);

  const demoCount = incidents.filter((i) => i.dataOrigin === 'DEMO_ILLUSTRATION').length;
  const customCount = incidents.filter((i) => i.isCustomWatchedSource).length;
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
        userKey={userKey}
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
            userKey={userKey}
            incidents={mapIncidents}
            territory={territory}
            selectedIncidentId={selectedIncident?.id ?? null}
            onSelectIncident={(inc) => onSelectIncident(inc)}
            geojson={geojson}
            heightClass="h-[560px]"
            mapRefreshNonce={mapRefreshNonce}
            mapLastRefreshedAt={mapLastRefreshedAt}
            nextMapRefreshLabel={nextMapRefreshLabel}
            mapWindowBadge={mapWindowBadge}
            archivedCount={archivedFromMapCount}
            onShowAllHistory={() =>
              onChangeMultiFilters({ ...multiFilters, includeAllHistory: true })
            }
            onManualMapRefresh={onManualMapRefresh}
          />
        </div>

        {/* Colonne droite : Fil d'actualité en temps réel (daté + sources veillées en rouge) */}
        <div className="xl:col-span-5 2xl:col-span-4">
          <div className="stitch-panel flex h-[560px] flex-col p-4">
            <div className="space-y-2 border-b border-slate-700 pb-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="inline-flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-white">
                  <Filter className="w-4 h-4 text-cyan-electric" />
                  Fil d&apos;actualité ({visibleFeedIncidents.length})
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/80 bg-emerald-950/70 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-200">
                  <Radio className={`w-3 h-3 text-emerald-400 ${isLiveSyncing ? 'animate-spin' : 'animate-pulse'}`} />
                  Temps réel
                </span>
              </div>

              {/* Barre de contrôle : bouton Veiller une URL + Actualiser maintenant + Horodatage live */}
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <button
                  type="button"
                  onClick={onOpenWatchedSources}
                  className="inline-flex items-center gap-1.5 rounded-lg border-2 border-red-400 bg-red-600/35 px-2.5 py-1 text-xs font-extrabold text-white hover:bg-red-600/55 transition-all cursor-pointer"
                >
                  <PlusCircle className="w-3.5 h-3.5 text-red-200" />
                  Veiller une URL {watchedSourcesCount > 0 ? `(${watchedSourcesCount})` : ''}
                </button>

                <button
                  type="button"
                  disabled={isLiveSyncing}
                  onClick={onRefreshLiveFeed}
                  className="inline-flex items-center gap-1 rounded-lg border border-cyan-electric/70 bg-cyan-950/50 px-2.5 py-1 text-[11px] font-bold text-cyan-100 hover:bg-cyan-500/25 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 text-cyan-electric ${isLiveSyncing ? 'animate-spin' : ''}`} />
                  {isLiveSyncing ? 'Sync...' : 'Actualiser'}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-300">
                <span>
                  {realCount} réel(s){customCount > 0 ? ` · ${customCount} source(s) veillée(s)` : ''} · {demoCount} démo
                </span>
                <span className="font-mono text-cyan-200">
                  {lastLiveSyncAt ? `MAJ : ${formatParisTime(lastLiveSyncAt)}` : 'Synchronisation...'}
                </span>
              </div>

              {/* Filtres rapides par nature de source (Presse/Officiels, Blogs IE, Revendications, Mes URLs) */}
              <div className="flex flex-wrap items-center gap-1 pt-1">
                {(
                  [
                    { id: 'ALL', label: `Tous (${scopedIncidents.length})`, activeCls: 'border-cyan-electric bg-cyan-500/20 text-white' },
                    { id: 'OFFICIAL', label: `Officiels IE (${officialFeedCount})`, activeCls: 'border-sky-300 bg-sky-600/35 text-sky-100' },
                    { id: 'PRESS', label: `Presse (${pressFeedCount})`, activeCls: 'border-cyan-400 bg-cyan-950/80 text-cyan-100' },
                    { id: 'BLOG', label: `Blogs IE (${blogFeedCount})`, activeCls: 'border-violet-400 bg-violet-950/80 text-violet-100' },
                    { id: 'CLAIM', label: `Revendic. (${claimFeedCount})`, activeCls: 'border-fuchsia-400 bg-fuchsia-950/80 text-fuchsia-100' },
                    { id: 'CUSTOM', label: `Mes URLs (${customScopedCount})`, activeCls: 'border-red-400 bg-red-950/80 text-red-100' }
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setSourceFeedFilter(chip.id)}
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold transition-all cursor-pointer ${
                      sourceFeedFilter === chip.id
                        ? chip.activeCls
                        : 'border-slate-700 bg-obsidian-900 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto pr-1">
              {visibleFeedIncidents.length === 0 ? (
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
                visibleFeedIncidents.map((inc) => {
                  const isCustom = Boolean(inc.isCustomWatchedSource);
                  const sourceCat = resolveSourceCategory(inc);
                  const isBlog = !isCustom && sourceCat === 'blog';
                  const isClaim = !isCustom && sourceCat === 'claim';
                  const isOfficial = !isCustom && sourceCat === 'official';
                  return (
                    <div
                      key={inc.id}
                      className={`rounded-xl border-2 p-3 transition-colors ${
                        isCustom
                          ? 'border-red-500 bg-red-950/45 shadow-[0_0_16px_rgba(239,68,68,0.28)]'
                          : isClaim
                          ? 'border-fuchsia-400 bg-fuchsia-950/35 shadow-[0_0_14px_rgba(232,121,249,0.25)]'
                          : isBlog
                          ? 'border-violet-400 bg-violet-950/35 shadow-[0_0_12px_rgba(167,139,250,0.22)]'
                          : isOfficial
                          ? 'border-sky-400 bg-sky-950/35 shadow-[0_0_12px_rgba(56,189,248,0.22)]'
                          : selectedIncident?.id === inc.id
                          ? 'border-cyan-electric bg-cyan-950/35'
                          : 'border-slate-700 bg-obsidian-900/95 hover:border-cyan-electric/80'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px] font-extrabold ${
                            isCustom
                              ? 'border-red-400 bg-red-600/35 text-red-100'
                              : isClaim
                              ? 'border-fuchsia-400 bg-fuchsia-600/30 text-fuchsia-100'
                              : isBlog
                              ? 'border-violet-400 bg-violet-600/30 text-violet-100'
                              : 'border-cyan-electric/50 bg-cyan-950/50 text-cyan-electric'
                          }`}
                        >
                          <Calendar className="w-3 h-3 shrink-0" />
                          {formatIncidentDateTime(inc)}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <SpeakButton speechId={`list-${inc.id}`} incident={inc} compact />
                          {isCustom ? (
                            <span className="rounded border-2 border-red-300 bg-red-600 px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                              SOURCE VEILLÉE
                            </span>
                          ) : isClaim ? (
                            <span className="rounded border-2 border-fuchsia-300 bg-fuchsia-600 px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                              REVENDICATION
                            </span>
                          ) : isBlog ? (
                            <span className="rounded border-2 border-violet-300 bg-violet-600 px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                              BLOG IE
                            </span>
                          ) : (
                            <span
                              className={`rounded border px-2 py-0.5 text-[11px] font-extrabold uppercase ${
                                isOfficial
                                  ? 'border-cyan-300 bg-cyan-950/90 text-cyan-100'
                                  : inc.severity === 'critique'
                                  ? 'border-red-400 bg-red-950/80 text-red-100'
                                  : inc.severity === 'vigilance'
                                  ? 'border-amber-400 bg-amber-950/80 text-amber-100'
                                  : 'border-emerald-400 bg-emerald-950/80 text-emerald-100'
                              }`}
                            >
                              {isOfficial ? 'OFFICIEL IE' : inc.severity}
                            </span>
                          )}
                        </div>
                      </div>

                      <h3
                        className={`mt-1.5 text-base font-extrabold ${
                          isCustom ? 'text-red-200' : 'text-white'
                        }`}
                      >
                        {inc.targetCompany}
                      </h3>
                      <p
                        className={`mt-1 text-sm line-clamp-2 ${
                          isCustom ? 'font-bold text-red-100' : 'text-slate-100'
                        }`}
                      >
                        {inc.title}
                      </p>

                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className={`w-3 h-3 ${isCustom ? 'text-red-300' : 'text-cyan-electric'}`} />
                          {inc.location.departmentName}
                        </span>
                        <span className="font-mono text-slate-400">{inc.sirene.nafCode}</span>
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

                      {/* Lien source cliquable obligatoire (mis en évidence en rouge pour les sources veillées) */}
                      <div
                        className={`mt-2 rounded-lg border-2 px-2.5 py-2 text-xs ${
                          isCustom
                            ? 'border-red-400 bg-red-600/35 hover:bg-red-600/50 transition-colors'
                            : 'border-slate-700/80 bg-obsidian-950'
                        }`}
                      >
                        <a
                          href={inc.primarySource.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`inline-flex items-center gap-1.5 font-extrabold underline break-all ${
                            isCustom
                              ? 'text-white hover:text-red-100'
                              : 'text-cyan-electric hover:text-cyan-200'
                          }`}
                        >
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {isCustom
                              ? `LIEN SOURCE VEILLÉE (${inc.primarySource.mediaName}) — ${inc.primarySource.url}`
                              : `${inc.primarySource.mediaName} — ${inc.primarySource.url}`}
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
                  );
                })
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
          onQualifyIncident={onQualifyIncident}
        />
      )}
    </div>
  );
};
