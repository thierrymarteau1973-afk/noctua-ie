export type TabId = 'veille' | 'criblage' | 'dossiers' | 'tendances' | 'config';

export type TerritoryLevel = 'department' | 'region' | 'national' | 'eu';

export interface TerritorySelection {
  level: TerritoryLevel;
  code: string; // e.g. '64', '75', 'NAQ', 'FR', 'EU'
  label: string;
}

export type ThreatCategory =
  | 'Rançongiciel / Cyberattaque'
  | 'Survol drone / Intrusion site'
  | 'Espionnage industriel / Captation PI'
  | 'Prise de contrôle / Ingérence capitalistique'
  | 'Sabotage / Dégradation infrastructure'
  | 'Compromission chaîne logistique'
  | 'Hameçonnage ciblé / Fraude dirigeant';

export type SeverityLevel = 'critique' | 'vigilance' | 'confirme';

export type ReliabilityBadge = 'CONFIRMÉ / OFFICIEL' | 'À RECOUPER';

export type CorrelationStrength =
  | 'RATTACHEMENT FORT'
  | 'RATTACHEMENT PROBABLE'
  | 'SIGNAL FAIBLE / À SURVEILLER';

export interface SireneInfo {
  siret: string;
  siren: string;
  denomination: string;
  nafCode: string;
  nafLabel: string;
  filiereStrategique: string;
  rangSousTraitance?: string;
  adressePostale: string;
  commune: string;
  codePostal: string;
  contactPublic: string; // Numéro / contact OSINT ou "Non communiqué en source ouverte"
  homonymyWarning: boolean;
  homonymyNote?: string;
}

export type DataOrigin = 'VERIFIED_OSINT' | 'DEMO_ILLUSTRATION';

export type SourceCategory = 'press' | 'official' | 'blog' | 'claim';

export type CustomMapPinCategory =
  | 'Site sensible / OIV'
  | 'Entreprise cible'
  | 'Observation drone / intrusion'
  | 'Infrastructure critique'
  | 'Acteur / Point d’enquête'
  | 'Autre repère';

export interface CustomMapPin {
  id: string;
  title: string;
  category: CustomMapPinCategory;
  notes: string;
  lat: number;
  lng: number;
  createdAt: string;
  url?: string;
}

export interface CustomMapTab {
  id: string;
  name: string;
  color: string; // Hex color for markers & tab dot
  showOsintBackground: boolean;
  createdAt: string;
  pins: CustomMapPin[];
}

export type RssReconnectState = 'ok' | 'scheduled' | 'deferred_next_day' | 'fallback_active';

export interface WatchedUrlSource {
  id: string;
  name: string;
  url: string;
  kind: 'media' | 'site' | 'blog' | 'rss';
  addedAt: string;
  lastCheckedAt?: string;
  lastStatus?: 'ok' | 'error' | 'pending';
  lastMessage?: string;
  articlesFound: number;
  enabled: boolean;
  reconnectState?: RssReconnectState;
  retryAttemptsToday?: number;
  maxRetriesPerDay?: number;
  lastAttemptAt?: string;
  nextRetryAt?: string;
  deferredUntil?: string;
  retryCycleDate?: string;
  resolvedUrl?: string;
  recoveryMethod?: string;
  recoveryLog?: string[];
}

export interface Incident {
  id: string;
  dataOrigin?: DataOrigin; // Distinction stricte entre fait réel sourcé et jeu de démonstration
  sourceCategory?: SourceCategory; // Distinction visuelle : presse, officiel, blog IE, revendication
  isCustomWatchedSource?: boolean; // Publication issue d'une URL média/site/blog veillée par l'utilisateur
  watchedSourceId?: string;
  watchedSourceName?: string;
  date: string; // ISO date string
  detectedAt: string; // ISO timestamp
  title: string;
  summary: string;
  excerptProof: string;
  targetCompany: string;
  sirene: SireneInfo;
  location: {
    lat: number;
    lng: number;
    departmentCode: string; // '64', '2A', '971', or 'EU-DE', 'EU-ES', etc.
    departmentName: string;
    regionCode: string; // 'NAQ', 'IDF', ..., or 'EU'
    regionName: string;
    countryCode: string; // 'FR', 'DE', 'ES', 'IT', 'BE', 'NL', 'PL', 'SE'
    countryName: string;
  };
  threatType: ThreatCategory;
  severity: SeverityLevel;
  sensitivityScore: number; // 0-100
  sensitivityJustification: string;
  modusOperandi: string[];
  normalizedConcepts: string[]; // FR/EN aligned tags
  suspectedActor: string; // Always cautious wording, e.g. "Groupe cybercriminel présumé (à recouper)"
  suspectedOrigin: string; // e.g. "Indéterminé / Europe de l'Est (hypothèse OSINT)"
  reliability: ReliabilityBadge;
  primarySource: {
    mediaName: string;
    url: string; // Mandatory verifiable URL
    publishedAt: string;
    isPaywalled: boolean;
    tier: 1 | 2 | 3 | 4;
  };
  secondaryMedia: string[]; // Names ONLY, no links (Rule A)
  campaignTag?: string;
}

export interface CorrelationMatch {
  incident: Incident;
  score: number; // number of matched criteria (1..4)
  strength: CorrelationStrength;
  matchedCriteria: {
    naf: boolean;
    modusOperandi: boolean;
    actor: boolean;
    geoTemporal: boolean;
  };
  reasons: string[];
}

export interface AdHocQuery {
  titleOrCompany: string;
  nafOrSector: string;
  modusOperandi: string;
  suspectedActor: string;
  interferenceCategory?: string;
  geoZone: string;
  dateFrom?: string;
  dateTo?: string;
  freeNotes: string;
}

export type NewsletterFrequency = 'manual' | 'daily' | 'weekly' | 'monthly';

export interface DistributionList {
  id: string;
  name: string;
  recipients: string[]; // Professional institutional emails (e.g. service/cecop mailboxes)
  dossierId: string; // Associated dossier or 'ALL'
  frequency: NewsletterFrequency;
  sendTime: string; // e.g. '07:30'
  sendDayOfWeek?: string; // e.g. 'Lundi'
  subjectPrefix: string;
  introMessage: string;
  includePdfNotice: boolean;
  lastSentAt?: string;
  enabled: boolean;
}

export interface DispatchLogEntry {
  id: string;
  listId: string;
  listName: string;
  sentAt: string;
  mode: 'manuel' | 'automatisé';
  recipientCount: number;
  pdfFilename: string;
  status: string;
}

export interface Dossier {
  id: string;
  reference: string; // e.g. DOS-2026-064-AERO
  name: string;
  description: string;
  analystId: string;
  createdAt: string;
  updatedAt: string;
  territory: TerritorySelection;
  criteria: {
    nafPrefixes: string[];
    modusOperandi: string[];
    suspectedActors: string[];
    keywords: string[];
  };
  incidentIds: string[];
  dismissedIncidentIds: string[];
  notes: string;
}

export interface DossierAlert {
  id: string;
  dossierId: string;
  dossierName: string;
  incident: Incident;
  match: CorrelationMatch;
}

export interface RssFeedHealth {
  id: string;
  name: string;
  tier: 1 | 2 | 3 | 4;
  tierLabel: string;
  sourceCategory?: SourceCategory;
  regionHint?: string;
  url: string;
  language: 'FR' | 'EN' | 'ES' | 'IT' | 'DE' | 'NL';
  status: 'active' | 'error';
  lastCollectedAt: string;
  articles24h: number;
  latencyMs: number;
  errorMessage?: string;
  custom?: boolean;
  disabled?: boolean;
  reconnectState?: RssReconnectState;
  retryAttemptsToday?: number;
  maxRetriesPerDay?: number;
  lastAttemptAt?: string;
  nextRetryAt?: string;
  deferredUntil?: string;
  retryCycleDate?: string;
  resolvedUrl?: string;
  recoveryMethod?: string;
  recoveryLog?: string[];
}

export interface WatchlistEntity {
  id: string;
  name: string;
  siret: string;
  nafCode: string;
  departmentCode: string;
  filiere: string;
  rangSousTraitance?: string;
  notes?: string;
  addedAt: string;
}

export interface BodaccSignal {
  id: string;
  date: string;
  companyName: string;
  siren: string;
  departmentCode: string;
  city: string;
  family: string; // Procédure collective, Cession/Vente, Modification dirigeant...
  summary: string;
  url: string; // Mandatory clickable URL to bodacc.fr
  riskLevel: 'élevé' | 'vigilance';
}

export interface TrendsData {
  generatedAt: string;
  lastDailyPass: string;
  lastWeeklyPass: string;
  mapLastRefreshedAt?: string;
  totalAnalyzedSources: number;
  deduplicatedRatio: number;
  weeklySeries: {
    week: string;
    cyber: number;
    droneIntrusion: number;
    espionnageIngerence: number;
    sabotageSupplyChain: number;
  }[];
  topNafSectors: {
    naf: string;
    label: string;
    count: number;
    avgSensitivity: number;
  }[];
  serialCampaigns: {
    id: string;
    name: string;
    period: string;
    affectedScope: string;
    incidentCount: number;
    modusSummary: string;
    confidence: ReliabilityBadge;
  }[];
}

export interface AiConfig {
  strictFactualOnly: boolean; // Zéro IA générative : synthèse 100 % extractive & sourcée
  sovereignLocalOnly: boolean;
  geminiApiKey: string;
  geminiModel: string;
  groqApiKey: string;
  groqModel: string;
  openRouterApiKey: string;
  openRouterModel: string;
  mistralApiKey: string;
  ollamaUrl: string;
  ollamaModel: string;
  analystId: string;
}

export interface AiAuditReport {
  temperatureUsed: number;
  verifiedSourcesCount: number;
  warnings: string[];
  passed: boolean;
}

export interface AiRelayResult {
  providerUsed: string;
  fallbackChain: string[];
  text: string;
  isOfflineDeterministic: boolean;
  audit: AiAuditReport;
}
