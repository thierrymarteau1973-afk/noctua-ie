import React, { useEffect, useMemo, useState } from 'react';
import {
  AiConfig,
  Dossier,
  Incident,
  RssFeedHealth,
  TabId,
  TerritorySelection,
  TrendsData
} from './types';
import { Header } from './components/Header';
import { AlertBanner } from './components/AlertBanner';
import { CharterModal } from './components/CharterModal';
import { BriefingView } from './components/BriefingView';
import { AssignToDossierModal } from './components/AssignToDossierModal';
import { InstallShortcutModal } from './components/InstallShortcutModal';
import { AuthGateModal } from './components/AuthGateModal';
import { WatchMapTab } from './components/tabs/WatchMapTab';
import { SearchScreenTab } from './components/tabs/SearchScreenTab';
import { DossiersTab } from './components/tabs/DossiersTab';
import { TrendsTimelineTab } from './components/tabs/TrendsTimelineTab';
import { ConfigAiTab } from './components/tabs/ConfigAiTab';
import { computeDossierAlerts, correlateIncident } from './services/correlationEngine';
import { DEFAULT_AI_CONFIG } from './services/aiRelay';
import { exportDossierPdf } from './services/pdfExport';
import { hasValidSourceUrl } from './services/factGuard';
import {
  AuthProviderConfig,
  clearActiveSession,
  DEFAULT_AUTH_CONFIG,
  loadActiveSession,
  loadEffectiveAuthConfig,
  saveLocalAuthConfig,
  scopedStorageKey,
  UserSession
} from './services/emailOtpService';
import {
  applyMultiCriteriaFilters,
  EMPTY_MULTI_FILTERS,
  MultiCriteriaFilters,
  summarizeActiveFilters
} from './data/multiFilters';

const STORAGE_CHARTER = 'noctua_ie_charter_accepted_v1';
const STORAGE_DOSSIERS = 'noctua_ie_dossiers_v1';
const STORAGE_AI_CONFIG = 'noctua_ie_ai_config_v1';

const INITIAL_DOSSIERS: Dossier[] = [
  {
    id: 'dos-aero-64-naq',
    reference: 'DOS-2026-064-AERO',
    name: 'Filière Aéronautique & Sous-traitants BITD (64 / NAQ)',
    description:
      'Suivi des cyberattaques par rançongiciel, failles VPN et tentatives de captation PI visant les sous-traitants rang 2/3 aéronautiques et navals.',
    analystId: 'ANALYSTE-IE-01',
    createdAt: '2026-12-15T08:00:00+01:00',
    updatedAt: '2026-12-23T07:15:00+01:00',
    territory: { level: 'region', code: 'NAQ', label: 'Nouvelle-Aquitaine' },
    criteria: {
      nafPrefixes: ['30.30Z', '33.15Z'],
      modusOperandi: ['rançongiciel', 'VPN', 'CVE-2026-1142', 'hameçonnage', 'exfiltration'],
      suspectedActors: ['Qilin'],
      keywords: ['aéronautique', 'Safran', 'Dassault', 'Airbus', 'sous-traitant']
    },
    incidentIds: ['INC-2026-001', 'INC-2026-003'],
    dismissedIncidentIds: [],
    notes:
      'Concordance technique notable sur l’exploitation de la faille VPN périmétrique entre le bassin de Pau-Bordes (64) et la zone transfrontalière du Guipuscoa.'
  },
  {
    id: 'dos-uav-oiv',
    reference: 'DOS-2026-OIV-UAV',
    name: 'Survols nocturnes par drones — Plateformes OIV & Énergie',
    description:
      'Recoupement des observations de survols nocturnes d’aéronefs télépilotés sans transpondeur aux abords des sites Seveso et nœuds énergétiques.',
    analystId: 'ANALYSTE-IE-01',
    createdAt: '2026-12-16T09:00:00+01:00',
    updatedAt: '2026-12-23T07:20:00+01:00',
    territory: { level: 'national', code: 'FR', label: 'France entière' },
    criteria: {
      nafPrefixes: ['20.14Z', '35.12Z'],
      modusOperandi: ['drone', 'UAV', 'survol nocturne', 'transpondeur'],
      suspectedActors: [],
      keywords: ['Seveso', 'OIV', 'énergie', 'Lacq']
    },
    incidentIds: ['INC-2026-002'],
    dismissedIncidentIds: [],
    notes:
      'Vigilance renforcée recommandée auprès des référents sûreté des plateformes Seveso seuil haut et postes d’interconnexion haute tension.'
  }
];

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function App() {
  const [session, setSession] = useState<UserSession | null>(() => loadActiveSession());
  const [authConfig, setAuthConfig] = useState<AuthProviderConfig>(DEFAULT_AUTH_CONFIG);

  const [activeTab, setActiveTab] = useState<TabId>('veille');
  const [briefingMode, setBriefingMode] = useState(false);

  const [charterAccepted, setCharterAccepted] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_CHARTER);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [territory, setTerritory] = useState<TerritorySelection>({
    level: 'national',
    code: 'FR',
    label: 'France entière'
  });
  const [multiFilters, setMultiFilters] = useState<MultiCriteriaFilters>(EMPTY_MULTI_FILTERS);

  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [rssHealth, setRssHealth] = useState<RssFeedHealth[]>([]);
  const [trends, setTrends] = useState<TrendsData | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [geojson, setGeojson] = useState<any>(null);
  const [loadingError, setLoadingError] = useState<string | null>(null);

  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);
  const [screenedIncident, setScreenedIncident] = useState<Incident | null>(null);
  const [assigningIncident, setAssigningIncident] = useState<Incident | null>(null);

  const loadDossiersForUser = (userKey: string): Dossier[] => {
    try {
      const key = scopedStorageKey(userKey, 'dossiers');
      const saved = localStorage.getItem(key);
      if (saved) return JSON.parse(saved) as Dossier[];
      // Migration douce des anciens dossiers locaux uniquement pour le premier utilisateur
      const migratedFlag = localStorage.getItem('noctua_ie_legacy_migrated');
      if (!migratedFlag) {
        const legacy = localStorage.getItem(STORAGE_DOSSIERS);
        if (legacy) {
          localStorage.setItem('noctua_ie_legacy_migrated', userKey);
          return JSON.parse(legacy) as Dossier[];
        }
      }
      return INITIAL_DOSSIERS;
    } catch {
      return INITIAL_DOSSIERS;
    }
  };

  const loadAiConfigForUser = (userKey: string, email: string, displayName?: string, serviceUnit?: string): AiConfig => {
    const defaultAnalystLabel =
      displayName && serviceUnit
        ? `${displayName} (${serviceUnit})`
        : displayName || email;
    try {
      const key = scopedStorageKey(userKey, 'ai_config');
      const saved = localStorage.getItem(key);
      if (saved) {
        return {
          ...DEFAULT_AI_CONFIG,
          analystId: defaultAnalystLabel,
          ...(JSON.parse(saved) as Partial<AiConfig>)
        };
      }
      return { ...DEFAULT_AI_CONFIG, analystId: defaultAnalystLabel };
    } catch {
      return { ...DEFAULT_AI_CONFIG, analystId: defaultAnalystLabel };
    }
  };

  const [dossiers, setDossiers] = useState<Dossier[]>(() =>
    session ? loadDossiersForUser(session.userKey) : INITIAL_DOSSIERS
  );

  const [aiConfig, setAiConfig] = useState<AiConfig>(() =>
    session
      ? loadAiConfigForUser(session.userKey, session.email, session.displayName, session.serviceUnit)
      : DEFAULT_AI_CONFIG
  );

  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showInstallModal, setShowInstallModal] = useState(false);

  // Chargement de la config d'authentification Email OTP (public/data/auth-config.json + surcharge locale)
  useEffect(() => {
    loadEffectiveAuthConfig().then(setAuthConfig);
  }, []);

  // Rechargement isolé des dossiers et préférences à chaque changement de session email
  useEffect(() => {
    if (!session) return;
    setDossiers(loadDossiersForUser(session.userKey));
    setAiConfig(
      loadAiConfigForUser(session.userKey, session.email, session.displayName, session.serviceUnit)
    );
    setSelectedIncident(null);
    setScreenedIncident(null);
    setAssigningIncident(null);
  }, [session?.userKey]);

  // Chargement des données statiques JSON alimentées par GitHub Actions
  useEffect(() => {
    const loadAll = async () => {
      try {
        const [incRes, rssRes, trRes, geoRes] = await Promise.all([
          fetch('./data/incidents.json'),
          fetch('./data/rss-health.json'),
          fetch('./data/trends.json'),
          fetch('./data/territories.geojson.json')
        ]);

        if (!incRes.ok || !rssRes.ok || !trRes.ok || !geoRes.ok) {
          throw new Error('Impossible de charger les fichiers de veille JSON.');
        }

        const [incData, rssData, trData, geoData] = await Promise.all([
          incRes.json(),
          rssRes.json(),
          trRes.json(),
          geoRes.json()
        ]);

        // Règle non négociable : toute information sans URL source cliquable valide est écartée
        const verifiedWithUrl = Array.isArray(incData)
          ? (incData as Incident[]).filter(hasValidSourceUrl)
          : [];
        setIncidents(verifiedWithUrl);
        setRssHealth(rssData);
        setTrends(trData);
        setGeojson(geoData);
      } catch (err) {
        setLoadingError((err as Error).message);
      }
    };
    loadAll();
  }, []);

  // Capture de l'événement d'installation PWA Windows (Chrome / Edge)
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  // Persistance locale isolée par session utilisateur
  useEffect(() => {
    if (!session) return;
    try {
      localStorage.setItem(scopedStorageKey(session.userKey, 'dossiers'), JSON.stringify(dossiers));
    } catch {
      // ignore storage quota errors
    }
  }, [dossiers, session]);

  const handleSaveAiConfig = (next: AiConfig) => {
    setAiConfig(next);
    if (!session) return;
    try {
      localStorage.setItem(scopedStorageKey(session.userKey, 'ai_config'), JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleSaveAuthConfig = (next: AuthProviderConfig) => {
    setAuthConfig(next);
    saveLocalAuthConfig(next);
  };

  const handleLogout = () => {
    clearActiveSession();
    setSession(null);
    setBriefingMode(false);
    setActiveTab('veille');
  };

  const handleAcceptCharter = () => {
    setCharterAccepted(true);
    try {
      localStorage.setItem(STORAGE_CHARTER, 'true');
    } catch {
      // ignore
    }
  };

  const handleNativeInstallPwa = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
  };

  const handleInstallButtonClick = () => {
    setShowInstallModal(true);
  };

  // Calcul temps réel des alertes de rattachement aux dossiers ouverts
  const dossierAlerts = useMemo(
    () => computeDossierAlerts(dossiers, incidents),
    [dossiers, incidents]
  );

  const handleAttachIncident = (dossierId: string, incidentId: string) => {
    setDossiers((prev) =>
      prev.map((d) => {
        if (d.id !== dossierId) return d;
        if (d.incidentIds.includes(incidentId)) return d;
        return {
          ...d,
          incidentIds: [...d.incidentIds, incidentId],
          dismissedIncidentIds: d.dismissedIncidentIds.filter((id) => id !== incidentId),
          updatedAt: new Date().toISOString()
        };
      })
    );
  };

  const handleIgnoreAlert = (dossierId: string, incidentId: string) => {
    setDossiers((prev) =>
      prev.map((d) => {
        if (d.id !== dossierId) return d;
        if (d.dismissedIncidentIds.includes(incidentId)) return d;
        return {
          ...d,
          dismissedIncidentIds: [...d.dismissedIncidentIds, incidentId],
          updatedAt: new Date().toISOString()
        };
      })
    );
  };

  const handleScreenIncident = (inc: Incident) => {
    setScreenedIncident(inc);
    setActiveTab('criblage');
  };

  const handleInspectIncidentOnMap = (inc: Incident) => {
    setSelectedIncident(inc);
    setActiveTab('veille');
  };

  const handleCreateDossierFromScreening = (
    title: string,
    naf: string,
    modus: string,
    incidentIds: string[]
  ) => {
    const now = new Date().toISOString();
    const created: Dossier = {
      id: `dos-${Date.now()}`,
      reference: `DOS-${new Date().getFullYear()}-${String(dossiers.length + 1).padStart(3, '0')}`,
      name: title,
      description: `Dossier généré depuis un criblage multi-critères (${territory.label}).`,
      analystId: aiConfig.analystId,
      createdAt: now,
      updatedAt: now,
      territory,
      criteria: {
        nafPrefixes: naf ? [naf] : [],
        modusOperandi: modus ? [modus] : [],
        suspectedActors: [],
        keywords: [title]
      },
      incidentIds: Array.from(new Set(incidentIds)),
      dismissedIncidentIds: [],
      notes: ''
    };
    setDossiers((prev) => [created, ...prev]);
    setActiveTab('dossiers');
  };

  const handleExportPrecisionPdf = () => {
    const filtered = applyMultiCriteriaFilters(incidents, multiFilters).filter((inc) => {
      if (territory.level === 'eu') return true;
      if (territory.level === 'national') return inc.location.countryCode === 'FR';
      if (territory.level === 'region') return inc.location.regionCode === territory.code;
      return inc.location.departmentCode === territory.code;
    });
    const activeLabels = summarizeActiveFilters(multiFilters);
    const adhocDossier: Dossier = {
      id: `dos-filter-${Date.now()}`,
      reference: `NIE-FILTRE-${territory.code}`,
      name: `Extraction multicritères — ${territory.label}`,
      description:
        activeLabels.length > 0
          ? `Rapport de précision généré sur critères multiples : ${activeLabels.join(' | ')}.`
          : `Synthèse territoriale sur ${territory.label}.`,
      analystId: aiConfig.analystId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      territory,
      criteria: {
        nafPrefixes: multiFilters.sectorIds,
        modusOperandi: multiFilters.threatTypes,
        suspectedActors: multiFilters.interferenceIds,
        keywords: activeLabels
      },
      incidentIds: filtered.map((i) => i.id),
      dismissedIncidentIds: [],
      notes: activeLabels.length > 0 ? `Critères appliqués :\n- ${activeLabels.join('\n- ')}` : ''
    };
    const matches = filtered.map((inc) => ({
      incident: inc,
      score: Math.min(4, Math.max(1, activeLabels.length)),
      strength:
        activeLabels.length >= 3
          ? ('RATTACHEMENT FORT' as const)
          : activeLabels.length === 2
          ? ('RATTACHEMENT PROBABLE' as const)
          : ('SIGNAL FAIBLE / À SURVEILLER' as const),
      matchedCriteria: {
        naf: multiFilters.sectorIds.length > 0,
        modusOperandi: multiFilters.threatTypes.length > 0,
        actor: multiFilters.interferenceIds.length > 0,
        geoTemporal: Boolean(multiFilters.dateFrom || multiFilters.dateTo || territory.level !== 'eu')
      },
      reasons: activeLabels.length > 0 ? activeLabels : [`Périmètre ${territory.label}`]
    }));
    exportDossierPdf({
      dossier: adhocDossier,
      incidents: filtered,
      matches,
      analystId: aiConfig.analystId
    });
  };

  const briefingMatches = useMemo(() => {
    const focus = selectedIncident ?? screenedIncident ?? incidents[0] ?? null;
    if (!focus) return [];
    return correlateIncident(focus, incidents);
  }, [selectedIncident, screenedIncident, incidents]);

  if (!session) {
    return <AuthGateModal authConfig={authConfig} onAuthenticated={setSession} />;
  }

  return (
    <div className="min-h-screen bg-obsidian-950 text-slate-50 flex flex-col">
      {!charterAccepted && <CharterModal onAccept={handleAcceptCharter} />}

      {showInstallModal && (
        <InstallShortcutModal
          canNativeInstall={Boolean(deferredPrompt)}
          onNativeInstall={handleNativeInstallPwa}
          onClose={() => setShowInstallModal(false)}
        />
      )}

      {assigningIncident && (
        <AssignToDossierModal
          incident={assigningIncident}
          dossiers={dossiers}
          analystId={aiConfig.analystId}
          onClose={() => setAssigningIncident(null)}
          onAttachToExisting={handleAttachIncident}
          onCreateAndAttach={(created) => setDossiers((prev) => [created, ...prev])}
        />
      )}

      {briefingMode && (
        <BriefingView
          incidents={incidents}
          territory={territory}
          selectedIncident={selectedIncident ?? screenedIncident}
          matches={briefingMatches}
          activeDossier={dossiers[0] ?? null}
          geojson={geojson}
          onSelectIncident={(inc) => setSelectedIncident(inc)}
          onExportPdf={() => {
            if (!dossiers[0]) return;
            exportDossierPdf({
              dossier: dossiers[0],
              incidents: incidents.filter((i) => dossiers[0].incidentIds.includes(i.id)),
              matches: briefingMatches,
              analystId: aiConfig.analystId
            });
          }}
          onExit={() => setBriefingMode(false)}
        />
      )}

      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        alertCount={dossierAlerts.length}
        onOpenBriefing={() => setBriefingMode(true)}
        canInstallPwa={Boolean(deferredPrompt)}
        onInstallPwa={handleInstallButtonClick}
        sovereignLocalOnly={aiConfig.sovereignLocalOnly}
        strictFactualOnly={aiConfig.strictFactualOnly}
        userEmail={session.email}
        isAdmin={Boolean(session.isAdmin)}
        onLogout={handleLogout}
      />

      <AlertBanner
        alerts={dossierAlerts}
        onAttach={handleAttachIncident}
        onIgnore={handleIgnoreAlert}
        onInspectIncident={(incId) => {
          const found = incidents.find((i) => i.id === incId);
          if (found) handleInspectIncidentOnMap(found);
        }}
      />

      <main className="mx-auto w-full max-w-[1920px] flex-1 p-4">
        {loadingError && (
          <div className="mb-4 rounded-xl border-2 border-red-500 bg-red-950/70 p-4 text-sm font-bold text-red-100">
            Erreur de chargement des données OSINT : {loadingError}
          </div>
        )}

        {activeTab === 'veille' && (
          <WatchMapTab
            incidents={incidents}
            territory={territory}
            onChangeTerritory={setTerritory}
            multiFilters={multiFilters}
            onChangeMultiFilters={setMultiFilters}
            selectedIncident={selectedIncident}
            onSelectIncident={setSelectedIncident}
            onScreenIncident={handleScreenIncident}
            onLaunchFilterScreening={() => setActiveTab('criblage')}
            onExportPrecisionPdf={handleExportPrecisionPdf}
            dossiers={dossiers}
            onAddToDossier={handleAttachIncident}
            onOpenAssignDossier={setAssigningIncident}
            geojson={geojson}
          />
        )}

        {activeTab === 'criblage' && (
          <SearchScreenTab
            incidents={incidents}
            territory={territory}
            onChangeTerritory={setTerritory}
            multiFilters={multiFilters}
            onChangeMultiFilters={setMultiFilters}
            onExportPrecisionPdf={handleExportPrecisionPdf}
            activeScreenedIncident={screenedIncident}
            onSelectScreenedIncident={setScreenedIncident}
            onInspectIncidentOnMap={handleInspectIncidentOnMap}
            onOpenAssignDossier={setAssigningIncident}
            aiConfig={aiConfig}
            onCreateDossierFromScreening={handleCreateDossierFromScreening}
          />
        )}

        {activeTab === 'dossiers' && (
          <DossiersTab
            userKey={session.userKey}
            dossiers={dossiers}
            alerts={dossierAlerts}
            incidents={incidents}
            analystId={aiConfig.analystId}
            currentTerritory={territory}
            onCreateDossier={(d) => setDossiers((prev) => [d, ...prev])}
            onUpdateDossier={(updated) =>
              setDossiers((prev) => prev.map((d) => (d.id === updated.id ? updated : d)))
            }
            onDeleteDossier={(id) => setDossiers((prev) => prev.filter((d) => d.id !== id))}
            onAttachIncident={handleAttachIncident}
            onIgnoreAlert={handleIgnoreAlert}
            onImportDossier={(imp) => setDossiers((prev) => [imp, ...prev])}
            onInspectIncident={handleInspectIncidentOnMap}
          />
        )}

        {activeTab === 'tendances' && (
          <TrendsTimelineTab
            incidents={incidents}
            trends={trends}
            onInspectIncident={handleInspectIncidentOnMap}
            onScreenIncident={handleScreenIncident}
            onOpenAssignDossier={setAssigningIncident}
          />
        )}

        {activeTab === 'config' && (
          <ConfigAiTab
            userKey={session.userKey}
            userEmail={session.email}
            aiConfig={aiConfig}
            onSaveConfig={handleSaveAiConfig}
            authConfig={authConfig}
            onSaveAuthConfig={handleSaveAuthConfig}
            rssHealth={rssHealth}
          />
        )}
      </main>

      <footer className="border-t border-slate-800 bg-obsidian-900/90 px-4 py-2.5 text-center text-[11px] text-slate-400">
        Noctua IE · Veille Économique Prédictive &amp; OSINT · Aide à la décision / Usage restreint
        · Personnes morales uniquement (RGPD) — Aucun fichier interne police/gendarmerie interrogé.{' '}
        <button
          type="button"
          onClick={() => setCharterAccepted(false)}
          className="ml-2 underline text-cyan-electric hover:text-cyan-200 font-semibold"
        >
          Consulter la charte RGPD
        </button>
      </footer>
    </div>
  );
}

export default App;
