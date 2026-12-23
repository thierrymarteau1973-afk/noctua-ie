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
  Calendar,
  Globe,
  Crosshair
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
import { CorrelationGraph } from '../CorrelationGraph';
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

interface SearchScreenTabProps {
  incidents: Incident[];
  territory: TerritorySelection;
  onChangeTerritory: (next: TerritorySelection) => void;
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

function formatIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export const SearchScreenTab: React.FC<SearchScreenTabProps> = ({
  incidents,
  territory,
  onChangeTerritory,
  activeScreenedIncident,
  onSelectScreenedIncident,
  onInspectIncidentOnMap,
  onOpenAssignDossier,
  aiConfig,
  onCreateDossierFromScreening
}) => {
  const [mode, setMode] = useState<'known' | 'adhoc'>('known');
  const [searchText, setSearchText] = useState('');

  // Nouveaux filtres globaux : Ingérence (Pays / Mouvance) + Grilles calendaires (Du / Au)
  const [interferenceId, setInterferenceId] = useState<string>('ALL');
  const [dateFrom, setDateFrom] = useState<string>('2026-12-01');
  const [dateTo, setDateTo] = useState<string>('2026-12-23');
  const [activePreset, setActivePreset] = useState<string>('30j');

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

  const applyDatePreset = (preset: '24h' | '7j' | '30j' | '3m' | '1a' | 'all') => {
    setActivePreset(preset);
    if (preset === 'all') {
      setDateFrom('');
      setDateTo('');
      return;
    }
    // Date de référence alignée sur le jeu de veille (ou date courante)
    const refDate = new Date('2026-12-23T12:00:00Z');
    const start = new Date(refDate);
    if (preset === '24h') start.setDate(start.getDate() - 1);
    else if (preset === '7j') start.setDate(start.getDate() - 7);
    else if (preset === '30j') start.setDate(start.getDate() - 30);
    else if (preset === '3m') start.setMonth(start.getMonth() - 3);
    else if (preset === '1a') start.setFullYear(start.getFullYear() - 1);
    setDateFrom(formatIsoDate(start));
    setDateTo(formatIsoDate(refDate));
  };

  const scopedIncidents = useMemo(
    () => filterIncidentsByTerritory(incidents, territory),
    [incidents, territory]
  );

  const selectedInterference = useMemo(
    () => INTERFERENCE_OPTIONS.find((o) => o.id === interferenceId) ?? INTERFERENCE_OPTIONS[0],
    [interferenceId]
  );

  // Cas 1 : Recherche instantanée dans la base recensée + filtre Ingérence + filtre Calendaire
  const matchingKnownIncidents = useMemo(() => {
    const q = searchText
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();

    const pool = q ? incidents : scopedIncidents;

    return pool.filter((inc) => {
      // Filtre période calendaire
      if (dateFrom && inc.date < dateFrom) return false;
      if (dateTo && inc.date > dateTo) return false;

      const blob = `${inc.targetCompany} ${inc.title} ${inc.summary} ${inc.sirene.nafCode} ${inc.sirene.siret} ${inc.sirene.filiereStrategique} ${inc.location.departmentName} ${inc.threatType} ${inc.modusOperandi.join(' ')} ${inc.suspectedActor} ${inc.suspectedOrigin}`
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');

      // Filtre Ingérence (Pays / Mouvance)
      if (selectedInterference.id !== 'ALL' && selectedInterference.matchKeywords.length > 0) {
        const hit = selectedInterference.matchKeywords.some((kw) =>
          blob.includes(
            kw
              .toLowerCase()
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
          )
        );
        if (!hit) return false;
      }

      if (!q) return true;
      return blob.includes(q);
    });
  }, [incidents, scopedIncidents, searchText, dateFrom, dateTo, selectedInterference]);

  // Liens multi-moteurs OSINT (Google, Yandex, Baidu, DuckDuckGo, GDELT)
  const osintEngines = useMemo(() => {
    const effectiveKeywords =
      mode === 'adhoc'
        ? [adhocForm.titleOrCompany, adhocForm.nafOrSector, adhocForm.modusOperandi, adhocForm.freeNotes]
            .filter(Boolean)
            .join(' ')
        : searchText || activeScreenedIncident?.targetCompany || '';

    return buildOsintSearchUrls({
      keywords: effectiveKeywords,
      interferenceId,
      territoryLabel: territory.label,
      dateFrom,
      dateTo
    });
  }, [mode, adhocForm, searchText, activeScreenedIncident, interferenceId, territory.label, dateFrom, dateTo]);

  // Résultats du criblage (Cas 1 ou Cas 2)
  const correlationMatches: CorrelationMatch[] = useMemo(() => {
    if (mode === 'adhoc' && adhocSubmitted) {
      return correlateAdHocQuery(adhocSubmitted, incidents);
    }
    if (activeScreenedIncident) {
      const all = correlateIncident(activeScreenedIncident, incidents);
      return all.filter((m) => {
        if (dateFrom && m.incident.date < dateFrom) return false;
        if (dateTo && m.incident.date > dateTo) return false;
        return true;
      });
    }
    return [];
  }, [mode, adhocSubmitted, activeScreenedIncident, incidents, dateFrom, dateTo]);

  const detectedBilingualConcepts = useMemo(() => {
    if (mode === 'adhoc') {
      return normalizeTextToConcepts(
        `${adhocForm.titleOrCompany} ${adhocForm.nafOrSector} ${adhocForm.modusOperandi} ${adhocForm.freeNotes}`
      );
    }
    if (activeScreenedIncident) {
      return activeScreenedIncident.normalizedConcepts;
    }
    return [];
  }, [mode, adhocForm, activeScreenedIncident]);

  const handleLaunchKnownScreen = (inc: Incident) => {
    setMode('known');
    setAdhocSubmitted(null);
    setAiResult(null);
    onSelectScreenedIncident(inc);
  };

  const handleLaunchAdHoc = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !adhocForm.titleOrCompany.trim() &&
      !adhocForm.nafOrSector.trim() &&
      !adhocForm.modusOperandi.trim() &&
      !adhocForm.freeNotes.trim() &&
      interferenceId === 'ALL'
    ) {
      return;
    }
    setMode('adhoc');
    onSelectScreenedIncident(null);
    setAiResult(null);
    setAdhocSubmitted({
      ...adhocForm,
      interferenceCategory: interferenceId,
      dateFrom,
      dateTo
    });
  };

  const handleLiveGdeltSearch = async () => {
    setGdeltLoading(true);
    setGdeltStatus(null);
    const effectiveKeywords =
      mode === 'adhoc'
        ? [adhocForm.titleOrCompany, adhocForm.modusOperandi].filter(Boolean).join(' ')
        : searchText;

    const res = await fetchLiveGdeltArticles({
      keywords: effectiveKeywords,
      interferenceId,
      dateFrom,
      dateTo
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
        ? adhocSubmitted.titleOrCompany ||
          selectedInterference.label ||
          adhocSubmitted.modusOperandi ||
          'Signalement libre'
        : activeScreenedIncident?.targetCompany ?? 'Cible';
    setAiLoading(true);
    const result = await runAiRelaySynthesis(subject, correlationMatches, aiConfig);
    setAiResult(result);
    setAiLoading(false);
  };

  const centerLabel =
    mode === 'adhoc' && adhocSubmitted
      ? adhocSubmitted.titleOrCompany || selectedInterference.label
      : activeScreenedIncident?.targetCompany ?? 'Aucune cible sélectionnée';

  const centerSubLabel =
    mode === 'adhoc' && adhocSubmitted
      ? adhocSubmitted.nafOrSector || adhocSubmitted.geoZone || `${dateFrom || '…'} → ${dateTo || '…'}`
      : activeScreenedIncident
      ? `${activeScreenedIncident.sirene.nafCode} · ${activeScreenedIncident.location.departmentCode}`
      : 'Sélectionnez un fait';

  const countryOptions = INTERFERENCE_OPTIONS.filter(
    (o) => o.group === 'Pays / Ingérences étatiques (hypothèses OSINT)'
  );
  const movementOptions = INTERFERENCE_OPTIONS.filter(
    (o) => o.group === 'Mouvances / Activisme / Cybercriminalité'
  );

  return (
    <div className="space-y-4">
      <TerritorySelector
        value={territory}
        onChange={onChangeTerritory}
        incidentCount={scopedIncidents.length}
      />

      {/* Nouveau bloc : Ingérence (Pays / Mouvances) + Grilles calendaires + Moteurs OSINT */}
      <section className="stitch-panel p-4 space-y-4 border-2 border-cyan-electric/50">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Menu déroulant Ingérence : Pays ou Mouvance */}
          <div className="lg:col-span-5 space-y-1.5">
            <label
              htmlFor="interference-select"
              className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-cyan-electric"
            >
              <Crosshair className="w-4 h-4" />
              Ingérence — Pays ou Mouvance ciblée :
            </label>
            <select
              id="interference-select"
              value={interferenceId}
              onChange={(e) => {
                setInterferenceId(e.target.value);
                const opt = INTERFERENCE_OPTIONS.find((o) => o.id === e.target.value);
                if (opt && opt.id !== 'ALL') {
                  setAdhocForm((p) => ({
                    ...p,
                    interferenceCategory: opt.id,
                    suspectedActor: opt.label
                  }));
                } else {
                  setAdhocForm((p) => ({ ...p, interferenceCategory: 'ALL' }));
                }
              }}
              className="stitch-input border-cyan-electric/80 font-bold"
            >
              <optgroup
                label="Pays / Ingérences étatiques (hypothèses OSINT)"
                className="bg-obsidian-900 text-cyan-200"
              >
                {countryOptions.map((opt) => (
                  <option key={opt.id} value={opt.id} className="bg-obsidian-900 text-white">
                    {opt.label}
                  </option>
                ))}
              </optgroup>
              <optgroup
                label="Mouvances / Activisme / Cybercriminalité"
                className="bg-obsidian-900 text-amber-200"
              >
                {movementOptions.map((opt) => (
                  <option key={opt.id} value={opt.id} className="bg-obsidian-900 text-white">
                    {opt.label}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          {/* Grilles calendaires (Du / Au) + Raccourcis de délai */}
          <div className="lg:col-span-7 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-cyan-electric">
                <Calendar className="w-4 h-4" />
                Période de recherche (Grilles calendaires) :
              </span>

              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { id: '24h', label: '24h' },
                    { id: '7j', label: '7 jours' },
                    { id: '30j', label: '30 jours' },
                    { id: '3m', label: '3 mois' },
                    { id: '1a', label: '1 an' },
                    { id: 'all', label: 'Tout' }
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyDatePreset(p.id)}
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-bold transition-colors ${
                      activePreset === p.id
                        ? 'border-cyan-electric bg-cyan-500/20 text-white'
                        : 'border-slate-600 bg-obsidian-900 text-slate-300 hover:border-cyan-400'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="flex items-center gap-2">
                <label htmlFor="date-from" className="w-8 shrink-0 text-xs font-bold text-slate-300">
                  Du
                </label>
                <input
                  id="date-from"
                  type="date"
                  value={dateFrom}
                  onChange={(e) => {
                    setDateFrom(e.target.value);
                    setActivePreset('custom');
                  }}
                  style={{ colorScheme: 'dark' }}
                  className="stitch-input py-2 font-mono text-xs"
                />
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="date-to" className="w-8 shrink-0 text-xs font-bold text-slate-300">
                  Au
                </label>
                <input
                  id="date-to"
                  type="date"
                  value={dateTo}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setActivePreset('custom');
                  }}
                  style={{ colorScheme: 'dark' }}
                  className="stitch-input py-2 font-mono text-xs"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Moteurs de recherche OSINT multi-sources (Google, Yandex, Baidu, DuckDuckGo, GDELT) */}
        <div className="rounded-xl border border-slate-700 bg-obsidian-950/90 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
            <div>
              <h3 className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-white">
                <Globe className="w-4 h-4 text-cyan-electric" />
                Moteurs de recherche OSINT externes sur la période choisie (Google, Yandex, Baidu, DuckDuckGo, GDELT)
              </h3>
              <p className="text-[11px] text-slate-300">
                Requêtes automatiquement traduites (FR / EN / Cyrillique / Chinois) et bornées sur
                vos dates {dateFrom || 'début libre'} → {dateTo || 'aujourd’hui'}.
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
        </div>
      </section>

      {/* Fenêtre de recherche et dialogue libre à double usage */}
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
                    Aucun fait dans la base locale ne correspond à ces filtres (période / pays /
                    mouvance). Utilisez les moteurs <strong>Google / Yandex / Baidu / GDELT</strong>{' '}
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
                  return (
                    <div
                      key={inc.id}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 p-3 transition-colors ${
                        isCurrent
                          ? 'border-cyan-electric bg-cyan-950/35'
                          : 'border-slate-700 bg-obsidian-900 hover:border-slate-500'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-extrabold text-white">{inc.targetCompany}</span>
                          <span className="font-mono text-cyan-300">NAF {inc.sirene.nafCode}</span>
                          <span className="text-slate-400">
                            {inc.location.departmentName} · {inc.date}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-200">{inc.title}</p>
                        <a
                          href={inc.primarySource.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-cyan-electric underline hover:text-cyan-200 break-all"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span>
                            Source : {inc.primarySource.mediaName} — {inc.primarySource.url}
                          </span>
                        </a>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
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
                  placeholder="Ex. 30.30Z, aéronautique, énergie, santé..."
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
                  Acteur, pays ou mouvance (synchronisé avec le menu Ingérence)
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
                Lancer le criblage immédiat sur la période choisie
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

      {/* Résultats du criblage : Graphe de liens + Liste classée + Synthèse IA relais */}
      {(activeScreenedIncident || adhocSubmitted) && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <div className="xl:col-span-7 space-y-4">
            <CorrelationGraph
              centerLabel={centerLabel}
              centerSubLabel={centerSubLabel}
              matches={correlationMatches}
              onSelectIncident={onInspectIncidentOnMap}
            />

            {/* Bloc Synthèse Relais IA 4 niveaux */}
            <div className="stitch-panel p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 pb-3">
                <div>
                  <h3 className="inline-flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-white">
                    <Sparkles className="w-4 h-4 text-cyan-electric" />
                    Synthèse argumentée (Relais IA 4 niveaux / Local)
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    Bascule automatique en cas de quota (HTTP 429) : Gemini → Groq → OpenRouter /
                    Mistral → Ollama local.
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
                  prudente d&apos;aide à la décision (fonctionne immédiatement même sans clé API
                  grâce au moteur analytique déterministe intégré).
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
                    Aucun rapprochement factuel détecté sur cette période calendaire.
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
                        <div className="flex items-center gap-2">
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
