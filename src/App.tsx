import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AiConfig,
  Dossier,
  Incident,
  RssFeedHealth,
  TabId,
  TerritorySelection,
  TrendsData,
  WatchedUrlSource
} from './types';
import { Header } from './components/Header';
import { AlertBanner } from './components/AlertBanner';
import { CharterModal } from './components/CharterModal';
import { BriefingView } from './components/BriefingView';
import { AssignToDossierModal } from './components/AssignToDossierModal';
import { InstallShortcutModal } from './components/InstallShortcutModal';
import { AuthGateModal } from './components/AuthGateModal';
import { WatchedSourcesModal } from './components/WatchedSourcesModal';
import { NoctuaLiveTicker } from './components/NoctuaLiveTicker';
import { WatchMapTab } from './components/tabs/WatchMapTab';
import { SearchScreenTab } from './components/tabs/SearchScreenTab';
import { DossiersTab } from './components/tabs/DossiersTab';
import { TrendsTimelineTab } from './components/tabs/TrendsTimelineTab';
import { ConfigAiTab } from './components/tabs/ConfigAiTab';
import { computeDossierAlerts, correlateIncident } from './services/correlationEngine';
import { DEFAULT_AI_CONFIG } from './services/aiRelay';
import { exportDossierPdf } from './services/pdfExport';
import {
  fetchCustomWatchedSource,
  fetchLiveOsintData,
  forceReconnectRssFeedClient,
  getIncidentTimestamp,
  getParisMapRefreshSchedule,
  loadWatchedIncidents,
  loadWatchedSources,
  markParisMapRefreshed,
  saveWatchedIncidents,
  saveWatchedSources
} from './services/customWatchService';
import {
  computeNextFailureRetryMeta,
  computeSuccessRetryMeta,
  loadRssHealthOverrides,
  mergeRssHealthWithOverrides,
  saveRssHealthOverrides,
  shouldRetrySourceNow
} from './services/rssReconnectService';
import { initHoverSpeechFromStorage } from './services/speechService';
import { SireneLookupResult } from './services/sireneService';
import {
  clearActiveSession,
  loadActiveSession,
  scopedStorageKey,
  UserSession
} from './services/localAuthService';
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

  const [baseIncidents, setBaseIncidents] = useState<Incident[]>([]);
  const [watchedSources, setWatchedSources] = useState<WatchedUrlSource[]>(() =>
    session ? loadWatchedSources(session.userKey) : []
  );
  const [watchedIncidents, setWatchedIncidents] = useState<Incident[]>(() =>
    session ? loadWatchedIncidents(session.userKey) : []
  );
  const [incidentOverrides, setIncidentOverrides] = useState<Record<string, Partial<Incident>>>(() => {
    if (!session) return {};
    try {
      const raw = localStorage.getItem(scopedStorageKey(session.userKey, 'incident_overrides_v1'));
      return raw ? (JSON.parse(raw) as Record<string, Partial<Incident>>) : {};
    } catch {
      return {};
    }
  });
  const [showWatchedSourcesModal, setShowWatchedSourcesModal] = useState(false);
  const [isLiveSyncing, setIsLiveSyncing] = useState(false);
  const [lastLiveSyncAt, setLastLiveSyncAt] = useState<string | null>(null);

  const initialMapSchedule = useMemo(() => getParisMapRefreshSchedule(), []);
  const [mapRefreshNonce, setMapRefreshNonce] = useState<number>(1);
  const [mapLastRefreshedAt, setMapLastRefreshedAt] = useState<string | null>(
    initialMapSchedule.lastRefreshIso
  );
  const [nextMapRefreshLabel, setNextMapRefreshLabel] = useState<string>(
    initialMapSchedule.nextRefreshLabel
  );

  const watchedSourcesRef = useRef<WatchedUrlSource[]>(watchedSources);
  watchedSourcesRef.current = watchedSources;

  // Fusion temps réel : publications des URLs veillées (mises en évidence en rouge) + flux OSINT
  const incidents = useMemo(() => {
    const enabledIds = new Set(watchedSources.filter((s) => s.enabled).map((s) => s.id));
    const activeWatched = watchedIncidents.filter(
      (i) => !i.watchedSourceId || enabledIds.has(i.watchedSourceId)
    );
    const seenUrls = new Set<string>();
    const merged: Incident[] = [];
    for (const item of [...activeWatched, ...baseIncidents]) {
      const key = item.primarySource?.url?.trim().toLowerCase();
      if (!key || seenUrls.has(key)) continue;
      seenUrls.add(key);
      const ov = incidentOverrides[item.id];
      merged.push(
        ov
          ? {
              ...item,
              ...ov,
              sirene: ov.sirene ? { ...item.sirene, ...ov.sirene } : item.sirene,
              location: ov.location ? { ...item.location, ...ov.location } : item.location
            }
          : item
      );
    }
    return merged.sort((a, b) => getIncidentTimestamp(b) - getIncidentTimestamp(a));
  }, [watchedSources, watchedIncidents, baseIncidents, incidentOverrides]);

  const [rssHealthRaw, setRssHealthRaw] = useState<RssFeedHealth[]>([]);
  const [rssHealthOverrides, setRssHealthOverrides] = useState<
    Record<string, Partial<RssFeedHealth>>
  >(() => (session ? loadRssHealthOverrides(session.userKey) : {}));
  const [reconnectingFeedIds, setReconnectingFeedIds] = useState<string[]>([]);
  const [bulkReconnectProgress, setBulkReconnectProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const rssHealth = useMemo(
    () => mergeRssHealthWithOverrides(rssHealthRaw, rssHealthOverrides),
    [rssHealthRaw, rssHealthOverrides]
  );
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

  // Rechargement isolé des dossiers, sources veillées et préférences à chaque changement de session
  useEffect(() => {
    if (!session) return;
    setDossiers(loadDossiersForUser(session.userKey));
    setAiConfig(
      loadAiConfigForUser(session.userKey, session.email, session.displayName, session.serviceUnit)
    );
    setWatchedSources(loadWatchedSources(session.userKey));
    setWatchedIncidents(loadWatchedIncidents(session.userKey));
    setRssHealthOverrides(loadRssHealthOverrides(session.userKey));
    try {
      const rawOv = localStorage.getItem(scopedStorageKey(session.userKey, 'incident_overrides_v1'));
      setIncidentOverrides(rawOv ? (JSON.parse(rawOv) as Record<string, Partial<Incident>>) : {});
    } catch {
      setIncidentOverrides({});
    }
    setSelectedIncident(null);
    setScreenedIncident(null);
    setAssigningIncident(null);
  }, [session?.userKey]);

  // Sauvegarde locale isolée des sources URL veillées et de leurs publications
  useEffect(() => {
    if (!session) return;
    saveWatchedSources(session.userKey, watchedSources);
  }, [watchedSources, session]);

  useEffect(() => {
    if (!session) return;
    saveWatchedIncidents(session.userKey, watchedIncidents);
  }, [watchedIncidents, session]);

  useEffect(() => {
    if (!session) return;
    saveRssHealthOverrides(session.userKey, rssHealthOverrides);
  }, [rssHealthOverrides, session]);

  // Initialisation du mode global « Lecture vocale au survol »
  useEffect(() => {
    initHoverSpeechFromStorage();
  }, []);

  // Collecte temps réel des URLs personnalisées avec politique reconnexion 2h × 3 -> lendemain
  const scanWatchedSources = useCallback(
    async (sourcesToScan: WatchedUrlSource[], options: { force?: boolean } = {}) => {
      const { force = false } = options;
      const nowMs = Date.now();
      const activeList = sourcesToScan.filter(
        (s) => s.enabled && shouldRetrySourceNow(s, nowMs, force)
      );
      if (activeList.length === 0) return;

      const results = await Promise.all(
        activeList.map(async (src) => {
          const res = await fetchCustomWatchedSource(src);
          return { srcId: src.id, res };
        })
      );

      const now = new Date();
      const nowIso = now.toISOString();
      const resById = new Map(results.map((r) => [r.srcId, r.res]));

      setWatchedSources((prev) =>
        prev.map((s) => {
          const r = resById.get(s.id);
          if (!r) return s;

          if (r.ok && r.mode === 'native') {
            return {
              ...s,
              lastCheckedAt: nowIso,
              lastStatus: 'ok',
              lastMessage: r.message,
              articlesFound: r.incidents.length,
              resolvedUrl: r.resolvedUrl,
              recoveryMethod: r.recoveryMethod,
              recoveryLog: r.recoveryLog,
              ...computeSuccessRetryMeta(now)
            };
          }

          if (r.ok && r.mode === 'fallback') {
            return {
              ...s,
              lastCheckedAt: nowIso,
              lastStatus: 'ok',
              lastMessage: r.message,
              articlesFound: r.incidents.length,
              resolvedUrl: r.resolvedUrl,
              recoveryMethod: r.recoveryMethod,
              recoveryLog: r.recoveryLog,
              ...computeNextFailureRetryMeta(s, now, {
                forceReconnect: force,
                fallbackActive: true
              })
            };
          }

          return {
            ...s,
            lastCheckedAt: nowIso,
            lastStatus: 'error',
            lastMessage: r.message,
            resolvedUrl: s.url,
            recoveryMethod: undefined,
            recoveryLog: r.recoveryLog,
            ...computeNextFailureRetryMeta(s, now, {
              forceReconnect: force,
              fallbackActive: false
            })
          };
        })
      );

      const collected: Incident[] = [];
      for (const r of results) {
        if (r.res.ok && r.res.incidents.length > 0) {
          collected.push(...r.res.incidents);
        }
      }

      if (collected.length > 0) {
        setWatchedIncidents((prev) => {
          const byUrl = new Map<string, Incident>();
          for (const inc of [...collected, ...prev]) {
            const u = inc.primarySource.url.toLowerCase();
            if (!byUrl.has(u)) byUrl.set(u, inc);
          }
          return Array.from(byUrl.values())
            .sort((a, b) => getIncidentTimestamp(b) - getIncidentTimestamp(a))
            .slice(0, 150);
        });
      }
    },
    []
  );

  // Forçage immédiat de la reconnexion multi-canaux d'un flux du Moniteur RSS
  const handleForceReconnectRssFeed = useCallback(async (feed: RssFeedHealth) => {
    setReconnectingFeedIds((prev) => (prev.includes(feed.id) ? prev : [...prev, feed.id]));
    try {
      const res = await forceReconnectRssFeedClient(feed);
      const now = new Date();
      const nowIso = now.toISOString();

      let patch: Partial<RssFeedHealth>;
      if (res.ok && res.mode === 'native') {
        patch = {
          status: 'active',
          lastCollectedAt: res.incidents[0]?.primarySource?.publishedAt || nowIso,
          articles24h: res.articlesCount,
          latencyMs: res.latencyMs,
          errorMessage: undefined,
          resolvedUrl: res.resolvedUrl,
          recoveryMethod: res.recoveryMethod,
          recoveryLog: res.recoveryLog,
          ...computeSuccessRetryMeta(now)
        };
      } else if (res.ok && res.mode === 'fallback') {
        patch = {
          status: 'active',
          lastCollectedAt: res.incidents[0]?.primarySource?.publishedAt || nowIso,
          articles24h: res.articlesCount,
          latencyMs: res.latencyMs,
          errorMessage: res.message,
          resolvedUrl: res.resolvedUrl,
          recoveryMethod: res.recoveryMethod,
          recoveryLog: res.recoveryLog,
          ...computeNextFailureRetryMeta(feed, now, {
            forceReconnect: true,
            fallbackActive: true
          })
        };
      } else {
        patch = {
          status: 'error',
          articles24h: 0,
          latencyMs: res.latencyMs,
          errorMessage: res.message,
          resolvedUrl: feed.url,
          recoveryMethod: undefined,
          recoveryLog: res.recoveryLog,
          ...computeNextFailureRetryMeta(feed, now, {
            forceReconnect: true,
            fallbackActive: false
          })
        };
      }

      setRssHealthOverrides((prev) => ({
        ...prev,
        [feed.id]: patch
      }));
    } finally {
      setReconnectingFeedIds((prev) => prev.filter((id) => id !== feed.id));
    }
  }, []);

  // Forçage en lot de tous les flux RSS bloqués ou en repli
  const handleForceReconnectAllBlockedRss = useCallback(
    async (feedsToRetry: RssFeedHealth[]) => {
      if (feedsToRetry.length === 0) return;
      setBulkReconnectProgress({ current: 0, total: feedsToRetry.length });
      let completed = 0;
      const batchSize = 4;
      try {
        for (let i = 0; i < feedsToRetry.length; i += batchSize) {
          const batch = feedsToRetry.slice(i, i + batchSize);
          await Promise.all(
            batch.map(async (f) => {
              await handleForceReconnectRssFeed(f);
              completed += 1;
              setBulkReconnectProgress({ current: completed, total: feedsToRetry.length });
            })
          );
        }
      } finally {
        setBulkReconnectProgress(null);
      }
    },
    [handleForceReconnectRssFeed]
  );

  // Synchronisation temps réel complète (OSINT GitHub + URLs veillées utilisateur)
  const refreshAllLiveFeeds = useCallback(async () => {
    setIsLiveSyncing(true);
    try {
      const live = await fetchLiveOsintData();
      if (live.incidents.length > 0) {
        setBaseIncidents(live.incidents);
      }
      if (live.rssHealth.length > 0) {
        setRssHealthRaw(live.rssHealth);
      }
      if (live.trends) {
        setTrends(live.trends);
        if (live.trends.mapLastRefreshedAt) {
          setMapLastRefreshedAt((prev) => prev || live.trends?.mapLastRefreshedAt || null);
        }
      }
      setLastLiveSyncAt(live.syncedAt);
      setLoadingError(null);

      if (watchedSourcesRef.current.length > 0) {
        await scanWatchedSources(watchedSourcesRef.current, { force: false });
      }
    } catch (err) {
      setLoadingError((err as Error).message);
    } finally {
      setIsLiveSyncing(false);
    }
  }, [scanWatchedSources]);

  const reloadGeoJson = useCallback(async () => {
    try {
      const geoRes = await fetch(`./data/territories.geojson.json?t=${Date.now()}`, {
        cache: 'no-store'
      });
      if (geoRes.ok) {
        setGeojson(await geoRes.json());
      }
    } catch {
      // ignore offline geojson error
    }
  }, []);

  // Chargement initial + actualisation temps réel automatique toutes les 60 secondes (Noctua Live)
  useEffect(() => {
    reloadGeoJson();
    refreshAllLiveFeeds();

    const liveInterval = window.setInterval(() => {
      refreshAllLiveFeeds();
    }, 60_000);

    return () => window.clearInterval(liveInterval);
  }, [reloadGeoJson, refreshAllLiveFeeds]);

  // Rafraîchissement automatique de la cartographie Google Maps tous les dimanches à 23h00 (heure française)
  useEffect(() => {
    const checkSunday23hParis = () => {
      const sched = getParisMapRefreshSchedule();
      setNextMapRefreshLabel(sched.nextRefreshLabel);
      if (sched.shouldAutoRefreshNow) {
        const refreshedIso = markParisMapRefreshed(sched.currentSlotKey);
        setMapLastRefreshedAt(refreshedIso);
        setMapRefreshNonce((n) => n + 1);
        reloadGeoJson();
        refreshAllLiveFeeds();
      }
    };

    checkSunday23hParis();
    const timer = window.setInterval(checkSunday23hParis, 60_000);
    return () => window.clearInterval(timer);
  }, [reloadGeoJson, refreshAllLiveFeeds]);

  const handleManualMapRefresh = useCallback(() => {
    const refreshedIso = markParisMapRefreshed();
    setMapLastRefreshedAt(refreshedIso);
    setMapRefreshNonce((n) => n + 1);
    reloadGeoJson();
    refreshAllLiveFeeds();
  }, [reloadGeoJson, refreshAllLiveFeeds]);

  const handleAddWatchedSource = async (payload: {
    name: string;
    url: string;
    kind: WatchedUrlSource['kind'];
  }) => {
    const newSource: WatchedUrlSource = {
      id: `watch-${Date.now()}`,
      name: payload.name,
      url: payload.url,
      kind: payload.kind,
      addedAt: new Date().toISOString(),
      lastStatus: 'pending',
      articlesFound: 0,
      enabled: true
    };
    setWatchedSources((prev) => [newSource, ...prev]);
    await scanWatchedSources([newSource], { force: true });
  };

  const handleForceReconnectWatchedSource = async (id: string) => {
    const target = watchedSourcesRef.current.find((s) => s.id === id);
    if (!target) return;
    await scanWatchedSources([target], { force: true });
  };

  const handleToggleWatchedSource = (id: string) => {
    setWatchedSources((prev) =>
      prev.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s))
    );
  };

  const handleDeleteWatchedSource = (id: string) => {
    setWatchedSources((prev) => prev.filter((s) => s.id !== id));
    setWatchedIncidents((prev) => prev.filter((i) => i.watchedSourceId !== id));
  };

  // Qualification officielle Sirene/INSEE + GPS (Proposition 3)
  const handleQualifyIncident = (incidentId: string, cand: SireneLookupResult) => {
    const target = incidents.find((i) => i.id === incidentId);
    if (!target) return;

    const patch: Partial<Incident> = {
      targetCompany: cand.denomination,
      sirene: {
        ...target.sirene,
        siren: cand.siren,
        siret: cand.siret,
        denomination: cand.denomination,
        nafCode: cand.nafCode,
        nafLabel: cand.nafLabel,
        adressePostale: cand.adressePostale,
        commune: cand.commune || target.sirene.commune,
        codePostal: cand.codePostal || target.sirene.codePostal,
        homonymyWarning: false,
        homonymyNote: undefined
      },
      location: {
        ...target.location,
        lat: cand.lat ?? target.location.lat,
        lng: cand.lng ?? target.location.lng,
        departmentCode: cand.departmentCode || target.location.departmentCode,
        departmentName: cand.commune
          ? `${cand.commune} (${cand.departmentCode || target.location.departmentCode} — Sirene vérifié)`
          : target.location.departmentName
      }
    };

    setIncidentOverrides((prev) => {
      const next = { ...prev, [incidentId]: patch };
      if (session) {
        try {
          localStorage.setItem(
            scopedStorageKey(session.userKey, 'incident_overrides_v1'),
            JSON.stringify(next)
          );
        } catch {
          // ignore
        }
      }
      return next;
    });

    if (selectedIncident?.id === incidentId) {
      setSelectedIncident({
        ...target,
        ...patch,
        sirene: patch.sirene ?? target.sirene,
        location: patch.location ?? target.location
      });
    }
  };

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
    return <AuthGateModal onAuthenticated={setSession} />;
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

      {showWatchedSourcesModal && (
        <WatchedSourcesModal
          sources={watchedSources}
          scanning={isLiveSyncing}
          onAddSource={handleAddWatchedSource}
          onToggleSource={handleToggleWatchedSource}
          onDeleteSource={handleDeleteWatchedSource}
          onScanNow={() => scanWatchedSources(watchedSources, { force: true })}
          onForceReconnectSource={handleForceReconnectWatchedSource}
          onClose={() => setShowWatchedSourcesModal(false)}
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
        watchedSourcesCount={watchedSources.filter((s) => s.enabled).length}
        onOpenWatchedSources={() => setShowWatchedSourcesModal(true)}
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
            userKey={session.userKey}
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
            onQualifyIncident={handleQualifyIncident}
            geojson={geojson}
            lastLiveSyncAt={lastLiveSyncAt}
            isLiveSyncing={isLiveSyncing}
            onRefreshLiveFeed={refreshAllLiveFeeds}
            watchedSourcesCount={watchedSources.filter((s) => s.enabled).length}
            onOpenWatchedSources={() => setShowWatchedSourcesModal(true)}
            mapRefreshNonce={mapRefreshNonce}
            mapLastRefreshedAt={mapLastRefreshedAt}
            nextMapRefreshLabel={nextMapRefreshLabel}
            onManualMapRefresh={handleManualMapRefresh}
          />
        )}

        {activeTab === 'criblage' && (
          <SearchScreenTab
            userKey={session.userKey}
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
            rssHealth={rssHealth}
            reconnectingFeedIds={reconnectingFeedIds}
            bulkReconnectProgress={bulkReconnectProgress}
            onForceReconnectFeed={handleForceReconnectRssFeed}
            onForceReconnectAllBlocked={handleForceReconnectAllBlockedRss}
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

      {/* Bandeau défilant discret style chaîne d'info — Noctua Live (renouvelé toutes les 60 s) */}
      <NoctuaLiveTicker
        incidents={incidents}
        lastLiveSyncAt={lastLiveSyncAt}
        isLiveSyncing={isLiveSyncing}
        onRefreshNow={refreshAllLiveFeeds}
        onSelectIncident={handleInspectIncidentOnMap}
      />
    </div>
  );
}

export default App;
