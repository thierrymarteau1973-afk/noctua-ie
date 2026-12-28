import React, { useMemo, useState } from 'react';
import {
  Search,
  Radar,
  ShieldAlert,
  Sparkles,
  PlusCircle,
  ExternalLink,
  Building2,
  Languages,
  CheckCircle2,
  AlertTriangle,
  FolderPlus,
  Globe,
  GitCompareArrows
} from 'lucide-react';
import {
  AdHocQuery,
  AiConfig,
  AiRelayResult,
  CorrelationMatch,
  Incident,
  TerritorySelection
} from '../../types';
import { TerritorySelector } from '../TerritorySelector';
import { MultiCriteriaFilterBar } from '../MultiCriteriaFilterBar';
import { CorrelationGraph } from '../CorrelationGraph';
import { CorrelationMatrixPanel } from '../CorrelationMatrixPanel';
import { SpeakButton } from '../SpeakButton';
import { formatIncidentDateTime } from '../../services/customWatchService';
import {
  correlateAdHocQuery,
  correlateIncident,
  filterIncidentsByTerritory
} from '../../services/correlationEngine';
import { runAiRelaySynthesis } from '../../services/aiRelay';
import { searchSireneCompany, SireneLookupResult } from '../../services/sireneService';
import { getConceptLabelFr, normalizeTextToConcepts } from '../../data/bilingualLexicon';
import {
  INTERFERENCE_OPTIONS,
  buildOsintSearchUrls,
  fetchLiveGdeltArticles,
  LiveGdeltArticle
} from '../../data/interferenceSources';
import {
  applyMultiCriteriaFilters,
  MultiCriteriaFilters,
  STRATEGIC_SECTOR_OPTIONS,
  summarizeActiveFilters
} from '../../data/multiFilters';

interface SearchScreenTabProps {
  userKey: string;
  incidents: Incident[];
  territory: TerritorySelection;
  onChangeTerritory: (next: TerritorySelection) => void;
  multiFilters: MultiCriteriaFilters;
  onChangeMultiFilters: (next: MultiCriteriaFilters) => void;
  onExportPrecisionPdf: () => void;
  activeScreenedIncident: Incident | null;
  onSelectScreenedIncident: (incident: Incident | null) => void;
  onInspectIncidentOnMap: (incident: Incident) => void;
  onOpenAssignDossier: (incident: Incident) => void;
  aiConfig: AiConfig;
  onCreateDossierFromScreening: (
    title: string,
    naf: string,
    modus: string,
    incidentIds: string[]
  ) => void;
}

const EMPTY_ADHOC: AdHocQuery = {
  titleOrCompany: '',
  nafOrSector: '',
  modusOperandi: '',
  suspectedActor: '',
  interferenceCategory: 'ALL',
  geoZone: '',
  dateFrom: '',
  dateTo: '',
  freeNotes: ''
};

export const SearchScreenTab: React.FC<SearchScreenTabProps> = ({
  userKey,
  incidents,
  territory,
  onChangeTerritory,
  multiFilters,
  onChangeMultiFilters,
  onExportPrecisionPdf,
  activeScreenedIncident,
  onSelectScreenedIncident,
  onInspectIncidentOnMap,
  onOpenAssignDossier,
  aiConfig,
  onCreateDossierFromScreening
}) => {
  const [mode, setMode] = useState<'known' | 'adhoc'>('known');
  const [searchText, setSearchText] = useState('');

  // Résultats temps réel GDELT
  const [gdeltArticles, setGdeltArticles] = useState<LiveGdeltArticle[]>([]);
  const [gdeltLoading, setGdeltLoading] = useState(false);
  const [gdeltStatus, setGdeltStatus] = useState<string | null>(null);

  const [adhocForm, setAdhocForm] = useState<AdHocQuery>(EMPTY_ADHOC);
  const [adhocSubmitted, setAdhocSubmitted] = useState<AdHocQuery | null>(null);
  const [sireneLookup, setSireneLookup] = useState<SireneLookupResult | null>(null);
  const [sireneLoading, setSireneLoading] = useState(false);

  const [aiResult, setAiResult] = useState<AiRelayResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [matrixSelectedIds, setMatrixSelectedIds] = useState<string[]>([]);

  const toggleMatrixSelect = (id: string) => {
    setMatrixSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 5) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const multiFilteredIncidents = useMemo(
    () => applyMultiCriteriaFilters(incidents, multiFilters),
    [incidents, multiFilters]
  );

  const scopedIncidents = useMemo(
    () => filterIncidentsByTerritory(multiFilteredIncidents, territory),
    [multiFilteredIncidents, territory]
  );

  // Cas 1 : Recherche instantanée dans la base filtrée par tous les critères cochés + période
  const matchingKnownIncidents = useMemo(() => {
    const q = searchText
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();

    const pool = q ? multiFilteredIncidents : scopedIncidents;
    if (!q) return pool;

    return pool.filter((inc) => {
      const blob = `${inc.targetCompany} ${inc.title} ${inc.summary} ${inc.sirene.nafCode} ${inc.sirene.siret} ${inc.sirene.filiereStrategique} ${inc.location.departmentName} ${inc.threatType} ${inc.modusOperandi.join(' ')} ${inc.suspectedActor} ${inc.suspectedOrigin}`
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      return blob.includes(q);
    });
  }, [multiFilteredIncidents, scopedIncidents, searchText]);

  // Termes combinés issus des cases cochées (Filières + Menaces/Drones) pour Google / Yandex / Baidu / GDELT
  const selectedExtraTerms = useMemo(() => {
    const terms: string[] = [];
    for (const t of multiFilters.threatTypes) {
      terms.push(t.split(' / ')[0]);
    }
    for (const sId of multiFilters.sectorIds) {
      const sec = STRATEGIC_SECTOR_OPTIONS.find((s) => s.id === sId);
      if (sec) terms.push(sec.label.split(' (')[0]);
    }
    return terms;
  }, [multiFilters.threatTypes, multiFilters.sectorIds]);

  const osintEngines = useMemo(() => {
    const effectiveKeywords =
      mode === 'adhoc'
        ? [adhocForm.titleOrCompany, adhocForm.nafOrSector, adhocForm.modusOperandi, adhocForm.freeNotes]
            .filter(Boolean)
            .join(' ')
        : searchText || activeScreenedIncident?.targetCompany || '';

    return buildOsintSearchUrls({
      keywords: effectiveKeywords,
      interferenceIds: multiFilters.interferenceIds,
      extraTerms: selectedExtraTerms,
      territoryLabel: territory.label,
      dateFrom: multiFilters.dateFrom,
      dateTo: multiFilters.dateTo
    });
  }, [
    mode,
    adhocForm,
    searchText,
    activeScreenedIncident,
    multiFilters.interferenceIds,
    multiFilters.dateFrom,
    multiFilters.dateTo,
    selectedExtraTerms,
    territory.label
  ]);

  // Résultats du criblage (Cas 1, Cas 2 ou Criblage direct sur les filtres cochés)
  const correlationMatches: CorrelationMatch[] = useMemo(() => {
    if (mode === 'adhoc' && adhocSubmitted) {
      return correlateAdHocQuery(adhocSubmitted, incidents);
    }
    if (activeScreenedIncident) {
      return correlateIncident(activeScreenedIncident, multiFilteredIncidents);
    }
    return [];
  }, [mode, adhocSubmitted, activeScreenedIncident, incidents, multiFilteredIncidents]);

  const detectedBilingualConcepts = useMemo(() => {
    if (mode === 'adhoc') {
      return normalizeTextToConcepts(
        `${adhocForm.titleOrCompany} ${adhocForm.nafOrSector} ${adhocForm.modusOperandi} ${adhocForm.freeNotes} ${selectedExtraTerms.join(' ')}`
      );
    }
    if (activeScreenedIncident) {
      return activeScreenedIncident.normalizedConcepts;
    }
    return normalizeTextToConcepts(selectedExtraTerms.join(' '));
  }, [mode, adhocForm, activeScreenedIncident, selectedExtraTerms]);

  const handleLaunchKnownScreen = (inc: Incident) => {
    setMode('known');
    setAdhocSubmitted(null);
    setAiResult(null);
    onSelectScreenedIncident(inc);
  };

  const handleScreenFromCheckedFilters = () => {
    const actorLabels = multiFilters.interferenceIds
      .map((id) => INTERFERENCE_OPTIONS.find((o) => o.id === id)?.label ?? id)
      .join(', ');
    const sectorLabels = multiFilters.sectorIds
      .map((id) => STRATEGIC_SECTOR_OPTIONS.find((s) => s.id === id)?.label ?? id)
      .join(', ');
    const modusLabels = multiFilters.threatTypes.join(', ');

    const query: AdHocQuery = {
      titleOrCompany:
        adhocForm.titleOrCompany.trim() ||
        searchText.trim() ||
        summarizeActiveFilters(multiFilters)[0] ||
        `Criblage multi-critères (${territory.label})`,
      nafOrSector: [adhocForm.nafOrSector, sectorLabels].filter(Boolean).join(', '),
      modusOperandi: [adhocForm.modusOperandi, modusLabels].filter(Boolean).join(', '),
      suspectedActor: [adhocForm.suspectedActor, actorLabels].filter(Boolean).join(', '),
      interferenceCategory: multiFilters.interferenceIds[0] ?? 'ALL',
      geoZone: adhocForm.geoZone || territory.label,
      dateFrom: multiFilters.dateFrom,
      dateTo: multiFilters.dateTo,
      freeNotes: adhocForm.freeNotes
    };

    setMode('adhoc');
    onSelectScreenedIncident(null);
    setAiResult(null);
    setAdhocSubmitted(query);
  };

  const handleLaunchAdHoc = (e: React.FormEvent) => {
    e.preventDefault();
    handleScreenFromCheckedFilters();
  };

  const handleLiveGdeltSearch = async () => {
    setGdeltLoading(true);
    setGdeltStatus(null);
    const effectiveKeywords = [
      mode === 'adhoc' ? `${adhocForm.titleOrCompany} ${adhocForm.modusOperandi}` : searchText,
      ...selectedExtraTerms
    ]
      .filter(Boolean)
      .join(' ');

    const res = await fetchLiveGdeltArticles({
      keywords: effectiveKeywords,
      interferenceIds: multiFilters.interferenceIds,
      dateFrom: multiFilters.dateFrom,
      dateTo: multiFilters.dateTo
    });
    setGdeltArticles(res.articles);
    setGdeltStatus(
      res.message ??
        `${res.articles.length} dépêche(s) internationale(s) remontée(s) en direct via GDELT 2.0.`
    );
    setGdeltLoading(false);
  };

  const handleSireneCheck = async () => {
    if (!adhocForm.titleOrCompany.trim()) return;
    setSireneLoading(true);
    const res = await searchSireneCompany(
      adhocForm.titleOrCompany,
      territory.level === 'department' ? territory.code : undefined
    );
    setSireneLookup(res);
    if (res && !adhocForm.nafOrSector.trim()) {
      setAdhocForm((prev) => ({
        ...prev,
        nafOrSector: res.nafCode,
        geoZone: prev.geoZone || `${res.departmentCode} ${res.commune}`.trim()
      }));
    }
    setSireneLoading(false);
  };

  const handleGenerateAiSynthesis = async () => {
    const subject =
      mode === 'adhoc' && adhocSubmitted
        ? adhocSubmitted.titleOrCompany || adhocSubmitted.modusOperandi || 'Criblage multi-critères'
        : activeScreenedIncident?.targetCompany ?? 'Cible';
    setAiLoading(true);
    const result = await runAiRelaySynthesis(subject, correlationMatches, aiConfig);
    setAiResult(result);
    setAiLoading(false);
  };

  const centerLabel =
    mode === 'adhoc' && adhocSubmitted
      ? adhocSubmitted.titleOrCompany || 'Criblage multi-critères'
      : activeScreenedIncident?.targetCompany ?? 'Aucune cible sélectionnée';

  const centerSubLabel =
    mode === 'adhoc' && adhocSubmitted
      ? adhocSubmitted.nafOrSector ||
        adhocSubmitted.geoZone ||
        `${multiFilters.dateFrom || '…'} → ${multiFilters.dateTo || '…'}`
      : activeScreenedIncident
      ? `${activeScreenedIncident.sirene.nafCode} · ${activeScreenedIncident.location.departmentCode}`
      : 'Sélectionnez un fait';

  return (
    <div className="space-y-3.5">
      {/* 1. Sélecteur territorial (101 Départements / 18 Régions / France / UE) */}
      <TerritorySelector
        value={territory}
        onChange={onChangeTerritory}
        incidentCount={scopedIncidents.length}
      />

      {/* 2. Barre multi-critères à cases à cocher + Filtres experts + Grilles calendaires + Rapport PDF précis */}
      <MultiCriteriaFilterBar
        userKey={userKey}
        filters={multiFilters}
        onChange={onChangeMultiFilters}
        resultCount={matchingKnownIncidents.length}
        totalCount={incidents.length}
        onLaunchScreening={handleScreenFromCheckedFilters}
        onExportPrecisionPdf={onExportPrecisionPdf}
      />

      {/* 2bis. Grappes sérielles automatiques & Matrice de recoupement comparatif (Proposition 1) */}
      <CorrelationMatrixPanel
        incidents={multiFilteredIncidents}
        selectedIds={matrixSelectedIds}
        onToggleSelect={toggleMatrixSelect}
        onSetSelectedIds={setMatrixSelectedIds}
        onCreateDossierFromCluster={onCreateDossierFromScreening}
        onInspectIncident={onInspectIncidentOnMap}
      />

      {/* 3. Moteurs de recherche OSINT multi-sources (Google, Yandex, Baidu, DuckDuckGo, GDELT) */}
      <section className="stitch-panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 pb-2.5">
          <div>
            <h3 className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-white">
              <Globe className="w-4 h-4 text-cyan-electric" />
              Moteurs OSINT multi-sources (Google, Yandex, Baidu, DuckDuckGo, GDELT) synchronisés sur vos cases cochées
            </h3>
            <p className="text-[11px] text-slate-300">
              Période :{' '}
              <span className="font-mono text-cyan-300">
                {multiFilters.dateFrom || 'début libre'} → {multiFilters.dateTo || 'aujourd’hui'}
              </span>{' '}
              · Traduction automatique FR / EN / Cyrillique / Chinois.
            </p>
          </div>

          <button
            type="button"
            onClick={handleLiveGdeltSearch}
            disabled={gdeltLoading}
            className="stitch-btn-primary py-1.5 text-xs"
          >
            <Globe className="w-3.5 h-3.5 text-cyan-electric" />
            {gdeltLoading ? 'Interrogation GDELT...' : 'Interroger GDELT en direct ici'}
          </button>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {osintEngines.map((eng) => (
            <a
              key={eng.id}
              href={eng.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-col justify-between rounded-lg border-2 border-slate-600 bg-obsidian-900 p-2.5 hover:border-cyan-electric hover:bg-obsidian-800 transition-all"
              title={eng.queryPreview}
            >
              <div className="flex items-center justify-between gap-1 text-xs font-extrabold text-white">
                <span>{eng.name}</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0 text-cyan-electric" />
              </div>
              <div className="mt-1 text-[10px] text-slate-300">{eng.regionHint}</div>
            </a>
          ))}
        </div>

        {gdeltStatus && (
          <div className="mt-3 space-y-2 border-t border-slate-800 pt-2.5">
            <div className="text-xs font-bold text-cyan-200">{gdeltStatus}</div>
            {gdeltArticles.length > 0 && (
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {gdeltArticles.map((art, i) => (
                  <a
                    key={`${art.url}-${i}`}
                    href={art.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg border border-slate-700 bg-obsidian-900 p-2.5 hover:border-cyan-electric text-xs"
                  >
                    <div className="font-bold text-white line-clamp-2">{art.title}</div>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
                      <span className="text-cyan-300 font-semibold">{art.domain}</span>
                      <span>{art.sourcecountry}</span>
                    </div>
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 4. Fenêtre de recherche et dialogue libre à double usage */}
      <section className="stitch-panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700 pb-3">
          <div>
            <h2 className="text-base font-extrabold text-white">
              Fenêtre de Recherche &amp; Criblage Multi-Critères (Agent Corrélateur)
            </h2>
            <p className="text-xs text-slate-300">
              Recherchez un fait recensé ou saisissez librement un signalement hors base pour
              détecter des faits similaires en France et dans l&apos;UE.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMode('known')}
              className={`rounded-lg border-2 px-3.5 py-2 text-xs font-extrabold ${
                mode === 'known'
                  ? 'border-cyan-electric bg-cyan-500/20 text-white shadow-cyan-glow'
                  : 'border-slate-600 bg-obsidian-900 text-slate-200 hover:border-cyan-400'
              }`}
            >
              Cas 1 : Fait déjà recensé
            </button>
            <button
              type="button"
              onClick={() => setMode('adhoc')}
              className={`rounded-lg border-2 px-3.5 py-2 text-xs font-extrabold ${
                mode === 'adhoc'
                  ? 'border-cyan-electric bg-cyan-500/20 text-white shadow-cyan-glow'
                  : 'border-slate-600 bg-obsidian-900 text-slate-200 hover:border-cyan-400'
              }`}
            >
              Cas 2 : Fait non recensé (criblage à la volée)
            </button>
          </div>
        </div>

        {mode === 'known' ? (
          <div className="mt-4 space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-cyan-electric" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Saisissez une entreprise (ex. AéroPrécision), un mot-clé (drone, ransomware, VPN), un code NAF (30.30Z) ou un département (64)..."
                className="stitch-input pl-10"
              />
            </div>

            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {matchingKnownIncidents.length === 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/60 bg-amber-950/30 p-3 text-xs text-amber-100">
                  <span>
                    Aucun fait dans la base locale ne correspond à cette combinaison de cases
                    cochées. Utilisez les moteurs <strong>Google / Yandex / Baidu / GDELT</strong>{' '}
                    ci-dessus ou lancez un criblage libre.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAdhocForm((prev) => ({ ...prev, titleOrCompany: searchText }));
                      setMode('adhoc');
                    }}
                    className="stitch-btn-amber py-1.5 text-xs"
                  >
                    Cribler hors base
                  </button>
                </div>
              ) : (
                matchingKnownIncidents.map((inc) => {
                  const isCurrent = activeScreenedIncident?.id === inc.id;
                  const inMatrix = matrixSelectedIds.includes(inc.id);
                  const isCustom = Boolean(inc.isCustomWatchedSource);
                  return (
                    <div
                      key={inc.id}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 p-3 transition-colors ${
                        isCustom
                          ? 'border-red-500 bg-red-950/35'
                          : isCurrent
                          ? 'border-cyan-electric bg-cyan-950/35'
                          : inMatrix
                          ? 'border-emerald-400 bg-emerald-950/25'
                          : 'border-slate-700 bg-obsidian-900 hover:border-slate-500'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className={`font-extrabold ${isCustom ? 'text-red-200' : 'text-white'}`}>
                            {inc.targetCompany}
                          </span>
                          <span className="font-mono text-cyan-300">NAF {inc.sirene.nafCode}</span>
                          <span className="text-slate-300">
                            {inc.location.departmentName} · {formatIncidentDateTime(inc)}
                          </span>
                        </div>
                        <p className={`mt-0.5 text-xs ${isCustom ? 'font-bold text-red-100' : 'text-slate-200'}`}>
                          {inc.title}
                        </p>
                        <a
                          href={inc.primarySource.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`mt-1 inline-flex items-center gap-1 text-[11px] font-bold underline break-all ${
                            isCustom
                              ? 'text-red-200 hover:text-white'
                              : 'text-cyan-electric hover:text-cyan-200'
                          }`}
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span>
                            Source : {inc.primarySource.mediaName} — {inc.primarySource.url}
                          </span>
                        </a>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <SpeakButton speechId={`search-${inc.id}`} incident={inc} compact />
                        <button
                          type="button"
                          onClick={() => toggleMatrixSelect(inc.id)}
                          className={`inline-flex items-center gap-1 rounded-lg border-2 px-2.5 py-1.5 text-xs font-extrabold cursor-pointer ${
                            inMatrix
                              ? 'border-emerald-400 bg-emerald-600/35 text-white'
                              : 'border-slate-500 bg-obsidian-950 text-slate-200 hover:border-cyan-electric'
                          }`}
                          title="Ajouter ou retirer ce fait de la matrice de recoupement (2 à 5 faits)"
                        >
                          <GitCompareArrows className="w-3.5 h-3.5" />
                          {inMatrix ? 'Dans matrice ✓' : 'Matrice'}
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
                          onClick={() => handleLaunchKnownScreen(inc)}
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
        ) : (
          <form onSubmit={handleLaunchAdHoc} className="mt-4 space-y-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-200">
                  Entreprise cible ou secteur (personne morale uniquement)
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={adhocForm.titleOrCompany}
                    onChange={(e) =>
                      setAdhocForm((p) => ({ ...p, titleOrCompany: e.target.value }))
                    }
                    placeholder="Ex. MécaSud Aéronautique ou sous-traitant Dassault"
                    className="stitch-input"
                  />
                  <button
                    type="button"
                    onClick={handleSireneCheck}
                    disabled={sireneLoading}
                    className="stitch-btn shrink-0 px-2.5 text-xs"
                    title="Interroger l'API ouverte Sirene/INSEE pour vérifier NAF et homonymies"
                  >
                    <Building2 className="w-4 h-4 text-cyan-electric" />
                    {sireneLoading ? '...' : 'Sirene'}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-200">
                  Code NAF / APE ou filière
                </label>
                <input
                  type="text"
                  value={adhocForm.nafOrSector}
                  onChange={(e) => setAdhocForm((p) => ({ ...p, nafOrSector: e.target.value }))}
                  placeholder="Ex. 30.30Z, aéronautique, défense, énergie..."
                  className="stitch-input"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-200">
                  Mode opératoire (FR ou EN accepté)
                </label>
                <input
                  type="text"
                  value={adhocForm.modusOperandi}
                  onChange={(e) => setAdhocForm((p) => ({ ...p, modusOperandi: e.target.value }))}
                  placeholder="Ex. ransomware, CVE VPN, survol drone / UAV, sabotage câble..."
                  className="stitch-input"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-200">
                  Acteur, pays ou mouvance (cumulé avec vos cases cochées)
                </label>
                <input
                  type="text"
                  value={adhocForm.suspectedActor}
                  onChange={(e) => setAdhocForm((p) => ({ ...p, suspectedActor: e.target.value }))}
                  placeholder="Ex. Russie, Chine, Iran, Ultra-gauche, Qilin..."
                  className="stitch-input"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-200">
                  Zone géographique
                </label>
                <input
                  type="text"
                  value={adhocForm.geoZone}
                  onChange={(e) => setAdhocForm((p) => ({ ...p, geoZone: e.target.value }))}
                  placeholder="Ex. 64 Pyrénées-Atlantiques, Nouvelle-Aquitaine, UE..."
                  className="stitch-input"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-200">
                  Éléments factuels complémentaires
                </label>
                <input
                  type="text"
                  value={adhocForm.freeNotes}
                  onChange={(e) => setAdhocForm((p) => ({ ...p, freeNotes: e.target.value }))}
                  placeholder="Ex. passage nocturne sans balise, exfiltration CAO..."
                  className="stitch-input"
                />
              </div>
            </div>

            {sireneLookup && (
              <div className="rounded-xl border border-cyan-electric/60 bg-obsidian-900 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-white">
                    Sirene/INSEE : {sireneLookup.denomination} — SIRET {sireneLookup.siret} — NAF{' '}
                    {sireneLookup.nafCode}
                  </span>
                  {sireneLookup.homonymyWarning && (
                    <span className="inline-flex items-center gap-1 rounded border border-amber-400 bg-amber-950/70 px-2 py-0.5 font-extrabold text-amber-200">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      [Cible Sirene à confirmer manuellement] ({sireneLookup.homonymyCount} résultats)
                    </span>
                  )}
                </div>
                <p className="mt-1 text-slate-300">{sireneLookup.adressePostale}</p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <Languages className="w-4 h-4 text-cyan-electric" />
                <span className="font-semibold text-slate-300">Concepts FR/EN normalisés :</span>
                {detectedBilingualConcepts.length === 0 ? (
                  <span className="text-slate-500">En attente de saisie</span>
                ) : (
                  detectedBilingualConcepts.map((c) => (
                    <span
                      key={c}
                      className="rounded border border-cyan-500/60 bg-cyan-950/60 px-2 py-0.5 text-[11px] font-bold text-cyan-200"
                    >
                      {getConceptLabelFr(c)}
                    </span>
                  ))
                )}
              </div>

              <button type="submit" className="stitch-btn-primary">
                <Radar className="w-4 h-4 text-cyan-electric" />
                Lancer le criblage précis sur vos critères et votre période
              </button>
            </div>
          </form>
        )}

        {/* Garde-fou confidentialité obligatoire sous la boîte de dialogue */}
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-400/70 bg-amber-950/35 px-3.5 py-2.5 text-xs text-amber-100">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          <p>
            <strong>Garde-fou confidentialité :</strong> ne saisissez aucune donnée nominative de
            particulier ni information confidentielle en mode IA cloud. Basculez sur{' '}
            <strong>Ollama local</strong> (onglet <em>Configuration IA</em>) pour l&apos;analyse de
            signalements terrain sensibles.
          </p>
        </div>
      </section>

      {/* Résultats du criblage : Graphe de liens + Liste classée + Synthèse anti-hallucination */}
      {(activeScreenedIncident || adhocSubmitted) && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <div className="xl:col-span-7 space-y-4">
            <CorrelationGraph
              centerLabel={centerLabel}
              centerSubLabel={centerSubLabel}
              matches={correlationMatches}
              onSelectIncident={onInspectIncidentOnMap}
            />

            <div className="stitch-panel p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 pb-3">
                <div>
                  <h3 className="inline-flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-white">
                    <Sparkles className="w-4 h-4 text-cyan-electric" />
                    Synthèse argumentée (Mode Factuel Strict / Relais IA T=0.0)
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    Zéro hallucination : citations [Réf. #] obligatoires et audit post-génération.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleGenerateAiSynthesis}
                    disabled={aiLoading}
                    className="stitch-btn-primary py-1.5 text-xs"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-cyan-electric" />
                    {aiLoading ? 'Analyse en cours...' : 'Générer la synthèse'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const ids = [
                        ...(activeScreenedIncident ? [activeScreenedIncident.id] : []),
                        ...correlationMatches.filter((m) => m.score >= 2).map((m) => m.incident.id)
                      ];
                      onCreateDossierFromScreening(
                        `Criblage — ${centerLabel}`,
                        activeScreenedIncident?.sirene.nafCode ?? adhocSubmitted?.nafOrSector ?? '',
                        activeScreenedIncident?.threatType ?? adhocSubmitted?.modusOperandi ?? '',
                        ids
                      );
                    }}
                    className="stitch-btn py-1.5 text-xs"
                  >
                    <PlusCircle className="w-3.5 h-3.5 text-emerald-300" />
                    Créer un dossier avec ces faits
                  </button>
                </div>
              </div>

              {aiResult ? (
                <div className="mt-3 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="rounded border border-emerald-400/70 bg-emerald-950/60 px-2 py-0.5 font-bold text-emerald-200">
                      Moteur utilisé : {aiResult.providerUsed}
                    </span>
                    <span className="rounded border border-cyan-400/70 bg-cyan-950/60 px-2 py-0.5 font-bold text-cyan-200">
                      Audit Anti-Hallucination : {aiResult.audit.passed ? 'VALIDÉ' : 'VIGILANCE'} ·{' '}
                      {aiResult.audit.verifiedSourcesCount} source(s) · Temp{' '}
                      {aiResult.audit.temperatureUsed.toFixed(1)}
                    </span>
                  </div>
                  {aiResult.audit.warnings.length > 0 && (
                    <div className="rounded-lg border border-amber-400/80 bg-amber-950/45 p-2.5 text-[11px] text-amber-100">
                      <strong className="uppercase">Points de contrôle crédibilité :</strong>
                      <ul className="mt-1 space-y-0.5">
                        {aiResult.audit.warnings.map((w) => (
                          <li key={w}>• {w}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <pre className="whitespace-pre-wrap rounded-xl border border-slate-700 bg-obsidian-950 p-3.5 font-sans text-xs leading-relaxed text-slate-100">
                    {aiResult.text}
                  </pre>
                </div>
              ) : (
                <p className="mt-3 text-xs text-slate-300">
                  Cliquez sur <strong>Générer la synthèse</strong> pour produire une analyse
                  strictement factuelle et sourcée.
                </p>
              )}
            </div>
          </div>

          {/* Colonne droite : Liste détaillée classée par force de rattachement */}
          <div className="xl:col-span-5">
            <div className="stitch-panel p-4">
              <h3 className="border-b border-slate-700 pb-2.5 text-sm font-extrabold uppercase tracking-wider text-white">
                Faits corrélés par force de rattachement ({correlationMatches.length})
              </h3>

              <div className="mt-3 max-h-[600px] space-y-3 overflow-y-auto pr-1">
                {correlationMatches.length === 0 ? (
                  <p className="text-xs text-slate-300">
                    Aucun rapprochement factuel détecté sur cette combinaison de critères / période.
                  </p>
                ) : (
                  correlationMatches.map((m) => (
                    <div
                      key={m.incident.id}
                      className="rounded-xl border-2 border-slate-700 bg-obsidian-900 p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`rounded border px-2 py-0.5 text-[11px] font-extrabold ${
                            m.strength === 'RATTACHEMENT FORT'
                              ? 'border-cyan-electric bg-cyan-500/20 text-cyan-100'
                              : m.strength === 'RATTACHEMENT PROBABLE'
                              ? 'border-amber-400 bg-amber-950/70 text-amber-200'
                              : 'border-slate-500 bg-slate-800 text-slate-200'
                          }`}
                        >
                          [{m.strength}] ({m.score}/4)
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-300">
                          <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                          {m.incident.reliability}
                        </span>
                      </div>

                      <h4 className="mt-1.5 text-sm font-extrabold text-white">
                        {m.incident.targetCompany} ({m.incident.location.departmentName})
                      </h4>
                      <p className="text-xs text-slate-200">{m.incident.title}</p>

                      <ul className="mt-2 space-y-1 text-[11px] text-cyan-100">
                        {m.reasons.map((r) => (
                          <li key={r}>• {r}</li>
                        ))}
                      </ul>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2 text-[11px]">
                        <div className="min-w-0 flex-1">
                          <a
                            href={m.incident.primarySource.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-bold text-cyan-electric underline hover:text-cyan-200 break-all"
                          >
                            <ExternalLink className="w-3 h-3 shrink-0" />
                            <span>
                              {m.incident.primarySource.mediaName} — {m.incident.primarySource.url}
                            </span>
                          </a>
                          {m.incident.secondaryMedia.length > 0 && (
                            <div className="text-[10px] text-slate-400">
                              (information également reprise par {m.incident.secondaryMedia.join(', ')})
                            </div>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <SpeakButton speechId={`corr-${m.incident.id}`} incident={m.incident} compact />
                          <button
                            type="button"
                            onClick={() => onOpenAssignDossier(m.incident)}
                            className="stitch-btn border-emerald-500/80 py-1 px-2 text-[11px] text-emerald-100 hover:border-emerald-300"
                          >
                            <FolderPlus className="w-3 h-3 text-emerald-300" />
                            + Dossier
                          </button>
                          <button
                            type="button"
                            onClick={() => onInspectIncidentOnMap(m.incident)}
                            className="stitch-btn py-1 px-2.5 text-[11px]"
                          >
                            Voir sur la carte
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
