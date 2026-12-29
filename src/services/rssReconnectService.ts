import { RssFeedHealth, RssReconnectState, WatchedUrlSource } from '../types';
import { scopedStorageKey } from './localAuthService';

export const RETRY_INTERVAL_MS = 2 * 60 * 60 * 1000; // 2 heures
export const MAX_RETRIES_PER_DAY = 3; // 3 tentatives vaines avant report au lendemain
export const NEXT_DAY_RETRY_HOUR_PARIS = 6; // 06h00 heure de Paris le lendemain

const LANG_GOOGLE_NEWS_PARAMS: Record<string, string> = {
  FR: 'hl=fr&gl=FR&ceid=FR:fr',
  EN: 'hl=en-US&gl=US&ceid=US:en',
  ES: 'hl=es&gl=ES&ceid=ES:es',
  IT: 'hl=it&gl=IT&ceid=IT:it',
  DE: 'hl=de&gl=DE&ceid=DE:de',
  NL: 'hl=nl&gl=NL&ceid=NL:nl'
};

export interface RetrySchedulable {
  status?: 'active' | 'error';
  lastStatus?: 'ok' | 'error' | 'pending';
  reconnectState?: RssReconnectState;
  retryAttemptsToday?: number;
  maxRetriesPerDay?: number;
  lastAttemptAt?: string;
  nextRetryAt?: string;
  deferredUntil?: string;
  retryCycleDate?: string;
}

export interface RetryMetaPatch {
  reconnectState: RssReconnectState;
  retryAttemptsToday: number;
  maxRetriesPerDay: number;
  lastAttemptAt: string;
  nextRetryAt?: string;
  deferredUntil?: string;
  retryCycleDate: string;
}

function getParisParts(now: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  dateKey: string;
} {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(now);

  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour),
    minute: Number(map.minute),
    dateKey: `${map.year}-${map.month}-${map.day}`
  };
}

function parisWallTimeToUtcMs(year: number, month: number, day: number, hour: number): number {
  const guessUtc = Date.UTC(year, month - 1, day, hour, 0, 0);
  const parts = getParisParts(new Date(guessUtc));
  let offsetHours = parts.hour - hour;
  if (offsetHours > 12) offsetHours -= 24;
  if (offsetHours < -12) offsetHours += 24;
  return guessUtc - offsetHours * 3600 * 1000;
}

/**
 * Retourne le créneau du lendemain à 06h00 (Europe/Paris) en ISO UTC.
 */
export function computeNextDayRetryIso(now: Date = new Date()): string {
  const p = getParisParts(now);
  const tomorrow = new Date(Date.UTC(p.year, p.month - 1, p.day + 1));
  const ms = parisWallTimeToUtcMs(
    tomorrow.getUTCFullYear(),
    tomorrow.getUTCMonth() + 1,
    tomorrow.getUTCDate(),
    NEXT_DAY_RETRY_HOUR_PARIS
  );
  return new Date(ms).toISOString();
}

/**
 * Indique si une source bloquée / en repli peut être retentée maintenant.
 */
export function shouldRetrySourceNow(
  item: RetrySchedulable,
  nowMs: number = Date.now(),
  forceReconnect: boolean = false
): boolean {
  if (forceReconnect) return true;
  const isBlocked =
    item.status === 'error' ||
    item.lastStatus === 'error' ||
    item.reconnectState === 'scheduled' ||
    item.reconnectState === 'deferred_next_day' ||
    item.reconnectState === 'fallback_active';
  if (!isBlocked) return true;
  if (!item.nextRetryAt) return true;
  const nextMs = Date.parse(item.nextRetryAt);
  if (Number.isNaN(nextMs)) return true;
  return nowMs >= nextMs;
}

/**
 * Calcule le nouvel état de reconnexion après une tentative échouée sur le flux natif :
 * - Toutes les 2 heures
 * - Au bout de 3 tentatives vaines -> report au lendemain (06h00 heure de Paris)
 */
export function computeNextFailureRetryMeta(
  prev: RetrySchedulable | null | undefined,
  now: Date = new Date(),
  options: { forceReconnect?: boolean; fallbackActive?: boolean } = {}
): RetryMetaPatch {
  const { forceReconnect = false, fallbackActive = false } = options;
  const nowIso = now.toISOString();
  const todayKey = getParisParts(now).dateKey;

  const wasAlreadyBlocked =
    !forceReconnect &&
    Boolean(
      prev &&
        (prev.status === 'error' ||
          prev.lastStatus === 'error' ||
          prev.reconnectState === 'scheduled' ||
          prev.reconnectState === 'deferred_next_day' ||
          prev.reconnectState === 'fallback_active')
    );

  const isSameDayCycle = prev?.retryCycleDate === todayKey;
  const wasDeferredAndDue = Boolean(
    prev?.reconnectState === 'deferred_next_day' &&
      prev?.deferredUntil &&
      now.getTime() >= Date.parse(prev.deferredUntil)
  );

  let nextAttempts: number;
  if (!wasAlreadyBlocked || forceReconnect || wasDeferredAndDue || !isSameDayCycle) {
    nextAttempts = forceReconnect || wasDeferredAndDue ? 1 : 0;
  } else {
    nextAttempts = (prev?.retryAttemptsToday ?? 0) + 1;
  }

  if (nextAttempts >= MAX_RETRIES_PER_DAY) {
    const tomorrowIso = computeNextDayRetryIso(now);
    return {
      reconnectState: fallbackActive ? 'fallback_active' : 'deferred_next_day',
      retryAttemptsToday: MAX_RETRIES_PER_DAY,
      maxRetriesPerDay: MAX_RETRIES_PER_DAY,
      lastAttemptAt: nowIso,
      nextRetryAt: tomorrowIso,
      deferredUntil: tomorrowIso,
      retryCycleDate: todayKey
    };
  }

  const nextRetryIso = new Date(now.getTime() + RETRY_INTERVAL_MS).toISOString();
  return {
    reconnectState: fallbackActive ? 'fallback_active' : 'scheduled',
    retryAttemptsToday: nextAttempts,
    maxRetriesPerDay: MAX_RETRIES_PER_DAY,
    lastAttemptAt: nowIso,
    nextRetryAt: nextRetryIso,
    deferredUntil: undefined,
    retryCycleDate: todayKey
  };
}

export function computeSuccessRetryMeta(now: Date = new Date()): RetryMetaPatch {
  const nowIso = now.toISOString();
  return {
    reconnectState: 'ok',
    retryAttemptsToday: 0,
    maxRetriesPerDay: MAX_RETRIES_PER_DAY,
    lastAttemptAt: nowIso,
    nextRetryAt: undefined,
    deferredUntil: undefined,
    retryCycleDate: getParisParts(now).dateKey
  };
}

export function buildGoogleNewsRssFallbackUrl(sourceUrl: string, language: string = 'FR'): string | null {
  try {
    const hostname = new URL(sourceUrl).hostname.replace(/^www\./i, '');
    if (!hostname || hostname.includes('news.google.com')) return null;
    const params = LANG_GOOGLE_NEWS_PARAMS[language] || LANG_GOOGLE_NEWS_PARAMS.FR;
    return `https://news.google.com/rss/search?q=site:${encodeURIComponent(hostname)}&${params}`;
  } catch {
    return null;
  }
}

export function describeRecoveryMethod(method?: string): string {
  switch (method) {
    case 'direct':
      return 'Flux direct';
    case 'direct-api':
      return 'API officielle directe';
    case 'cached-resolved-url':
      return 'URL RSS mémorisée';
    case 'browser-headers':
      return 'En-têtes navigateur';
    case 'html-autodiscovery':
      return 'Auto-découverte HTML';
    case 'common-path':
      return 'Chemin RSS alternatif';
    case 'rss2json':
      return 'Relais rss2json';
    case 'cors-proxy':
      return 'Relais CORS public';
    case 'html-extract':
      return 'Extraction page média';
    case 'google-news-rss':
      return 'Repli Google News RSS';
    default:
      return method || '—';
  }
}

// Persistance locale isolée par session des états de reconnexion forcée côté navigateur
export function loadRssHealthOverrides(userKey: string): Record<string, Partial<RssFeedHealth>> {
  try {
    const raw = localStorage.getItem(scopedStorageKey(userKey, 'rss_health_overrides_v1'));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, Partial<RssFeedHealth>>) : {};
  } catch {
    return {};
  }
}

export function saveRssHealthOverrides(
  userKey: string,
  overrides: Record<string, Partial<RssFeedHealth>>
): void {
  try {
    localStorage.setItem(
      scopedStorageKey(userKey, 'rss_health_overrides_v1'),
      JSON.stringify(overrides)
    );
  } catch {
    // ignore storage quota errors
  }
}

export function mergeRssHealthWithOverrides(
  baseList: RssFeedHealth[],
  overrides: Record<string, Partial<RssFeedHealth>>
): RssFeedHealth[] {
  return baseList.map((feed) => {
    const ov = overrides[feed.id];
    if (!ov) return feed;
    // Si le serveur GitHub Actions a effectué une tentative plus récente que l'override local, on privilégie le serveur
    const serverAttempt = Date.parse(feed.lastAttemptAt || feed.lastCollectedAt || '');
    const localAttempt = Date.parse(ov.lastAttemptAt || '');
    if (!Number.isNaN(serverAttempt) && !Number.isNaN(localAttempt) && serverAttempt > localAttempt) {
      return feed;
    }
    return { ...feed, ...ov };
  });
}

export function isFeedBlockedOrFallback(feed: RssFeedHealth): boolean {
  return (
    feed.status === 'error' ||
    feed.reconnectState === 'scheduled' ||
    feed.reconnectState === 'deferred_next_day' ||
    feed.reconnectState === 'fallback_active'
  );
}

export function isWatchedSourceBlocked(src: WatchedUrlSource): boolean {
  return (
    src.lastStatus === 'error' ||
    src.reconnectState === 'scheduled' ||
    src.reconnectState === 'deferred_next_day' ||
    src.reconnectState === 'fallback_active'
  );
}
