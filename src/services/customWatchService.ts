import { Incident, RssFeedHealth, TrendsData, WatchedUrlSource } from '../types';
import { scopedStorageKey } from './localAuthService';
import { hasValidSourceUrl } from './factGuard';
import { buildGoogleNewsRssFallbackUrl } from './rssReconnectService';

const LIVE_RAW_BASE =
  'https://raw.githubusercontent.com/thierrymarteau1973-afk/noctua-ie/main/public/data';
const STORAGE_MAPS_LAST_REFRESH = 'noctua_ie_maps_last_refresh_v1';

// ============================================================================
// 1. DATATION OBLIGATOIRE EN FRANÇAIS (EUROPE/PARIS)
// ============================================================================

export function getIncidentTimestamp(inc: Incident): number {
  const candidates = [inc.primarySource?.publishedAt, inc.detectedAt, inc.date];
  for (const c of candidates) {
    if (!c) continue;
    const ms = Date.parse(c);
    if (!Number.isNaN(ms)) return ms;
  }
  return 0;
}

export function formatIncidentDateTime(inc: Incident): string {
  const rawIso = inc.primarySource?.publishedAt || inc.detectedAt || inc.date;
  const ms = Date.parse(rawIso || '');
  if (Number.isNaN(ms)) {
    return inc.date || new Date().toLocaleDateString('fr-FR');
  }
  const d = new Date(ms);
  const hasTime = Boolean(
    (inc.primarySource?.publishedAt && inc.primarySource.publishedAt.includes('T')) ||
      (inc.detectedAt && inc.detectedAt.includes('T'))
  );
  const datePart = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  }).format(d);

  if (!hasTime) return datePart;

  const timePart = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    hour: '2-digit',
    minute: '2-digit'
  })
    .format(d)
    .replace(':', 'h');

  return `${datePart} à ${timePart}`;
}

export function formatParisTime(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '—';
  const datePart = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  }).format(d);
  const timePart = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    hour: '2-digit',
    minute: '2-digit'
  })
    .format(d)
    .replace(':', 'h');
  return `${datePart} à ${timePart}`;
}

// ============================================================================
// 2. PLANIFICATION RAFRAÎCHISSEMENT GOOGLE MAPS — DIMANCHE 23H00 HEURE FRANÇAISE
// ============================================================================

export interface ParisMapRefreshInfo {
  currentSlotKey: string;
  lastSlotTimestampMs: number;
  lastSlotLabel: string;
  lastRefreshIso: string | null;
  nextRefreshLabel: string;
  shouldAutoRefreshNow: boolean;
}

function getParisDateParts(now: Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekdayIndex: number; // 0 = Dimanche, 1 = Lundi, ..., 6 = Samedi
} {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris',
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(now);

  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;

  const dowMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6
  };

  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour),
    minute: Number(map.minute),
    weekdayIndex: dowMap[map.weekday] ?? 0
  };
}

/**
 * Convertit une date murale Europe/Paris (YYYY-MM-DD HH:00) en timestamp UTC exact (été CEST ou hiver CET).
 */
function parisWallTimeToUtcMs(year: number, month: number, day: number, hour: number): number {
  const guessUtc = Date.UTC(year, month - 1, day, hour, 0, 0);
  const parts = getParisDateParts(new Date(guessUtc));
  const diffHours = parts.hour - hour;
  // Ajustement simple ±1h ou ±2h selon heure d'hiver (UTC+1) ou d'été (UTC+2)
  let offsetHours = diffHours;
  if (offsetHours > 12) offsetHours -= 24;
  if (offsetHours < -12) offsetHours += 24;
  return guessUtc - offsetHours * 3600 * 1000;
}

export function getParisMapRefreshSchedule(now: Date = new Date()): ParisMapRefreshInfo {
  const p = getParisDateParts(now);

  // Calcul du dernier dimanche 23h00 heure de Paris écoulé
  let daysSinceLastSlot = p.weekdayIndex;
  if (p.weekdayIndex === 0 && p.hour < 23) {
    daysSinceLastSlot = 7;
  }

  const lastSlotDate = new Date(Date.UTC(p.year, p.month - 1, p.day - daysSinceLastSlot));
  const lastYear = lastSlotDate.getUTCFullYear();
  const lastMonth = lastSlotDate.getUTCMonth() + 1;
  const lastDay = lastSlotDate.getUTCDate();

  const lastSlotKey = `${lastYear}-${String(lastMonth).padStart(2, '0')}-${String(lastDay).padStart(
    2,
    '0'
  )}_23h_FR`;
  const lastSlotTimestampMs = parisWallTimeToUtcMs(lastYear, lastMonth, lastDay, 23);
  const lastSlotLabel = `Dim. ${String(lastDay).padStart(2, '0')}/${String(lastMonth).padStart(
    2,
    '0'
  )} à 23h00 (FR)`;

  // Calcul du prochain dimanche 23h00 heure de Paris
  const daysUntilNextSlot = p.weekdayIndex === 0 && p.hour < 23 ? 0 : 7 - p.weekdayIndex;
  const nextSlotDate = new Date(Date.UTC(p.year, p.month - 1, p.day + daysUntilNextSlot));
  const nextDay = String(nextSlotDate.getUTCDate()).padStart(2, '0');
  const nextMonth = String(nextSlotDate.getUTCMonth() + 1).padStart(2, '0');
  const nextYear = nextSlotDate.getUTCFullYear();
  const nextRefreshLabel = `Dim. ${nextDay}/${nextMonth}/${nextYear} à 23h00 (FR)`;

  let storedSlot: string | null = null;
  let storedIso: string | null = null;
  try {
    const raw = localStorage.getItem(STORAGE_MAPS_LAST_REFRESH);
    if (raw) {
      const parsed = JSON.parse(raw) as { slotKey?: string; refreshedAt?: string };
      storedSlot = parsed.slotKey ?? null;
      storedIso = parsed.refreshedAt ?? null;
    }
  } catch {
    // ignore
  }

  const shouldAutoRefreshNow = storedSlot !== lastSlotKey;

  return {
    currentSlotKey: lastSlotKey,
    lastSlotTimestampMs,
    lastSlotLabel,
    lastRefreshIso: storedIso,
    nextRefreshLabel,
    shouldAutoRefreshNow
  };
}

export function markParisMapRefreshed(slotKey?: string): string {
  const iso = new Date().toISOString();
  const effectiveSlot = slotKey ?? getParisMapRefreshSchedule().currentSlotKey;
  try {
    localStorage.setItem(
      STORAGE_MAPS_LAST_REFRESH,
      JSON.stringify({ slotKey: effectiveSlot, refreshedAt: iso })
    );
  } catch {
    // ignore
  }
  return iso;
}

// ============================================================================
// 3. STOCKAGE ISOLÉ DES SOURCES URL VEILLÉES PAR L'UTILISATEUR
// ============================================================================

export function loadWatchedSources(userKey: string): WatchedUrlSource[] {
  try {
    const raw = localStorage.getItem(scopedStorageKey(userKey, 'watched_urls_v1'));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as WatchedUrlSource[]) : [];
  } catch {
    return [];
  }
}

export function saveWatchedSources(userKey: string, sources: WatchedUrlSource[]): void {
  try {
    localStorage.setItem(scopedStorageKey(userKey, 'watched_urls_v1'), JSON.stringify(sources));
  } catch {
    // ignore
  }
}

export function loadWatchedIncidents(userKey: string): Incident[] {
  try {
    const raw = localStorage.getItem(scopedStorageKey(userKey, 'watched_incidents_v1'));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Incident[]).filter(hasValidSourceUrl) : [];
  } catch {
    return [];
  }
}

export function saveWatchedIncidents(userKey: string, incidents: Incident[]): void {
  try {
    localStorage.setItem(
      scopedStorageKey(userKey, 'watched_incidents_v1'),
      JSON.stringify(incidents.slice(0, 150))
    );
  } catch {
    // ignore
  }
}

// ============================================================================
// 4. COLLECTE TEMPS RÉEL DES URLS (MÉDIA / SITE / BLOG / FLUX RSS)
// ============================================================================

function decodeEntities(str = ''): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isNaN(code) ? '' : String.fromCodePoint(code);
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isNaN(code) ? '' : String.fromCodePoint(code);
    })
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#0?39;|&rsquo;|&lsquo;/g, "'")
    .replace(/&laquo;/g, '«')
    .replace(/&raquo;/g, '»')
    .replace(/&nbsp;/g, ' ')
    .replace(/&hellip;/g, '…')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

interface ParsedFeedArticle {
  title: string;
  url: string;
  description: string;
  publishedAt: string;
}

function resolveAbsoluteUrl(href: string, baseUrl: string): string | null {
  try {
    const u = new URL(href.trim(), baseUrl);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.href;
    return null;
  } catch {
    return null;
  }
}

function parseRssOrAtomXml(xml: string, baseUrl: string): ParsedFeedArticle[] {
  const articles: ParsedFeedArticle[] = [];
  const seen = new Set<string>();
  const matches = xml.match(/<item[\s\S]*?<\/item>|<entry[\s\S]*?<\/entry>/gi) || [];

  for (const raw of matches.slice(0, 15)) {
    const title = decodeEntities((raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
    const hrefMatch =
      (raw.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["']/i) || [])[1] ||
      (raw.match(/<link[^>]*href=["']([^"']+)["']/i) || [])[1] ||
      decodeEntities((raw.match(/<link[^>]*>([\s\S]*?)<\/link>/i) || [])[1] || '');

    const desc = decodeEntities(
      (raw.match(/<description[^>]*>([\s\S]*?)<\/description>/i) ||
        raw.match(/<summary[^>]*>([\s\S]*?)<\/summary>/i) ||
        raw.match(/<content:encoded[^>]*>([\s\S]*?)<\/content:encoded>/i) ||
        [])[1] || ''
    );

    const pubRaw = decodeEntities(
      (raw.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i) ||
        raw.match(/<published[^>]*>([\s\S]*?)<\/published>/i) ||
        raw.match(/<updated[^>]*>([\s\S]*?)<\/updated>/i) ||
        raw.match(/<dc:date[^>]*>([\s\S]*?)<\/dc:date>/i) ||
        [])[1] || ''
    );

    const absUrl = resolveAbsoluteUrl(hrefMatch, baseUrl);
    if (!title || !absUrl || seen.has(absUrl)) continue;
    seen.add(absUrl);

    const parsedMs = Date.parse(pubRaw);
    const publishedAt = Number.isNaN(parsedMs)
      ? new Date().toISOString()
      : new Date(parsedMs).toISOString();

    articles.push({
      title: title.slice(0, 220),
      url: absUrl,
      description: desc.slice(0, 320),
      publishedAt
    });
  }

  return articles;
}

function discoverFeedUrlFromHtml(html: string, baseUrl: string): string | null {
  const linkTags = html.match(/<link[^>]+>/gi) || [];
  for (const tag of linkTags) {
    if (!/rel=["'][^"']*alternate[^"']*["']/i.test(tag)) continue;
    if (!/type=["']application\/(rss|atom)\+xml["']/i.test(tag)) continue;
    const href = (tag.match(/href=["']([^"']+)["']/i) || [])[1];
    if (href) {
      const abs = resolveAbsoluteUrl(href, baseUrl);
      if (abs) return abs;
    }
  }
  return null;
}

function parseArticlesFromHtml(html: string, baseUrl: string): ParsedFeedArticle[] {
  const articles: ParsedFeedArticle[] = [];
  const seen = new Set<string>();

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    // 1. Extraction depuis les balises <article> structurées (blogs / médias modernes)
    const articleNodes = Array.from(doc.querySelectorAll('article')).slice(0, 12);
    for (const node of articleNodes) {
      const heading = node.querySelector('h1, h2, h3');
      const linkEl = heading?.querySelector('a[href]') || node.querySelector('a[href]');
      const href = linkEl?.getAttribute('href') || '';
      const absUrl = resolveAbsoluteUrl(href, baseUrl);
      const title = (heading?.textContent || linkEl?.textContent || '').replace(/\s+/g, ' ').trim();
      if (!absUrl || !title || title.length < 12 || seen.has(absUrl)) continue;
      seen.add(absUrl);

      const timeEl = node.querySelector('time[datetime], time');
      const rawDt = timeEl?.getAttribute('datetime') || timeEl?.textContent?.trim() || '';
      const ms = Date.parse(rawDt);
      const publishedAt = Number.isNaN(ms) ? new Date().toISOString() : new Date(ms).toISOString();

      const pText = (node.querySelector('p')?.textContent || '').replace(/\s+/g, ' ').trim();

      articles.push({
        title: title.slice(0, 220),
        url: absUrl,
        description: pText.slice(0, 280),
        publishedAt
      });
    }

    // 2. Repli : liens de titres <h2>/<h3>/<a href> sur la page d'accueil du média/blog
    if (articles.length === 0) {
      const headingLinks = Array.from(doc.querySelectorAll('h1 a[href], h2 a[href], h3 a[href]')).slice(0, 12);
      for (const a of headingLinks) {
        const absUrl = resolveAbsoluteUrl(a.getAttribute('href') || '', baseUrl);
        const title = (a.textContent || '').replace(/\s+/g, ' ').trim();
        if (!absUrl || !title || title.length < 15 || seen.has(absUrl)) continue;
        seen.add(absUrl);
        articles.push({
          title: title.slice(0, 220),
          url: absUrl,
          description: '',
          publishedAt: new Date().toISOString()
        });
      }
    }
  } catch {
    // ignore DOM parse failures
  }

  return articles;
}

async function fetchViaCorsProxy(targetUrl: string): Promise<string | null> {
  const proxies = [
    `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`,
    `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(targetUrl)}`
  ];

  for (const proxyUrl of proxies) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const res = await fetch(proxyUrl, { signal: controller.signal, cache: 'no-store' });
      clearTimeout(timer);
      if (res.ok) {
        const text = await res.text();
        if (
          text &&
          text.length > 60 &&
          !/cf-turnstile|g-recaptcha|hcaptcha|just a moment\.\.\./i.test(text.slice(0, 4000))
        ) {
          return text;
        }
      }
    } catch {
      clearTimeout(timer);
    }
  }
  return null;
}

async function fetchDirectIfCorsAllows(targetUrl: string): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(targetUrl, { signal: controller.signal, cache: 'no-store' });
    clearTimeout(timer);
    if (!res.ok) return null;
    const text = await res.text();
    if (text && /<rss[\s>]|<feed[\s>]|<item[\s>]|<entry[\s>]/i.test(text)) {
      return text;
    }
    return null;
  } catch {
    clearTimeout(timer);
    return null;
  }
}

async function fetchViaRss2Json(feedUrl: string): Promise<ParsedFeedArticle[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(
      `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(feedUrl)}`,
      { signal: controller.signal, cache: 'no-store' }
    );
    clearTimeout(timer);
    if (!res.ok) return [];
    const data = await res.json();
    if (data?.status !== 'ok' || !Array.isArray(data?.items)) return [];

    const out: ParsedFeedArticle[] = [];
    for (const item of data.items.slice(0, 12)) {
      const absUrl = resolveAbsoluteUrl(item.link || item.guid || '', feedUrl);
      const title = decodeEntities(item.title || '');
      if (!absUrl || !title) continue;
      const ms = Date.parse(item.pubDate || '');
      out.push({
        title: title.slice(0, 220),
        url: absUrl,
        description: decodeEntities(item.description || item.content || '').slice(0, 320),
        publishedAt: Number.isNaN(ms) ? new Date().toISOString() : new Date(ms).toISOString()
      });
    }
    return out;
  } catch {
    clearTimeout(timer);
    return [];
  }
}

function stableArticleId(sourceId: string, url: string): string {
  let h = 2166136261;
  for (let i = 0; i < url.length; i++) {
    h ^= url.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `INC-WATCH-${sourceId.slice(-6)}-${(h >>> 0).toString(36)}`;
}

function toWatchedIncident(source: WatchedUrlSource, art: ParsedFeedArticle): Incident {
  const isoDate = art.publishedAt.slice(0, 10);
  const kindLabels: Record<WatchedUrlSource['kind'], string> = {
    media: 'Média veillé',
    site: 'Site veillé',
    blog: 'Blog veillé',
    rss: 'Flux RSS veillé'
  };

  return {
    id: stableArticleId(source.id, art.url),
    dataOrigin: 'VERIFIED_OSINT',
    isCustomWatchedSource: true,
    watchedSourceId: source.id,
    watchedSourceName: source.name,
    date: isoDate,
    detectedAt: art.publishedAt,
    title: art.title,
    summary:
      art.description ||
      `Nouvelle publication détectée en temps réel sur la source personnalisée « ${source.name} ». Cliquez sur le lien mis en évidence pour consulter l’article original.`,
    excerptProof: `« ${art.title} »`,
    targetCompany: `${source.name} (${kindLabels[source.kind]})`,
    sirene: {
      siret: 'Source média / veille personnalisée',
      siren: 'Non applicable',
      denomination: source.name,
      nafCode: 'VEILLE-URL',
      nafLabel: `Publication issue de votre veille personnalisée (${kindLabels[source.kind]})`,
      filiereStrategique: 'Veille personnalisée utilisateur',
      adressePostale: `Source en ligne : ${source.url}`,
      commune: 'France / En ligne',
      codePostal: '',
      contactPublic: 'Consulter la source originale via le lien cliquable',
      homonymyWarning: false
    },
    location: {
      lat: 46.603354,
      lng: 1.888334,
      departmentCode: '75',
      departmentName: 'Veille URL personnalisée',
      regionCode: 'IDF',
      regionName: 'France entière',
      countryCode: 'FR',
      countryName: 'France'
    },
    threatType: 'Rançongiciel / Cyberattaque',
    severity: 'critique',
    sensitivityScore: 85,
    sensitivityJustification: `Nouvelle publication issue de votre source veillée « ${source.name} » (${source.url}).`,
    modusOperandi: ['Veille URL personnalisée', kindLabels[source.kind]],
    normalizedConcepts: ['custom_watch', 'osint_source'],
    suspectedActor: 'Publication directe de source veillée',
    suspectedOrigin: source.name,
    reliability: 'À RECOUPER',
    primarySource: {
      mediaName: source.name,
      url: art.url,
      publishedAt: art.publishedAt,
      isPaywalled: false,
      tier: 1
    },
    secondaryMedia: []
  };
}

export interface MultiChannelFetchResult {
  ok: boolean;
  mode: 'native' | 'fallback' | 'failed';
  incidents: Incident[];
  articlesCount: number;
  resolvedUrl: string;
  recoveryMethod?: string;
  recoveryLog: string[];
  latencyMs: number;
  message: string;
}

export async function fetchCustomWatchedSource(
  source: WatchedUrlSource,
  language: string = 'FR'
): Promise<MultiChannelFetchResult> {
  const startedAt = Date.now();
  const recoveryLog: string[] = [];
  let articles: ParsedFeedArticle[] = [];
  let resolvedUrl = source.resolvedUrl || source.url;
  let recoveryMethod: string | undefined;
  let mode: 'native' | 'fallback' | 'failed' = 'failed';

  const primaryUrls =
    source.resolvedUrl &&
    source.resolvedUrl !== source.url &&
    source.recoveryMethod !== 'google-news-rss'
      ? [source.resolvedUrl, source.url]
      : [source.url];

  // Étape 0 : tentative directe si le média autorise CORS
  for (const target of primaryUrls) {
    const directXml = await fetchDirectIfCorsAllows(target);
    if (directXml) {
      const parsed = parseRssOrAtomXml(directXml, target);
      if (parsed.length > 0) {
        articles = parsed;
        resolvedUrl = target;
        recoveryMethod = target === source.url ? 'direct' : 'cached-resolved-url';
        mode = 'native';
        recoveryLog.push(`Direct OK (${parsed.length} articles)`);
        break;
      }
    }
  }

  // Étape 1 : tentative via rss2json (idéal si l'URL est déjà un flux RSS/Atom)
  if (articles.length === 0 && (source.kind === 'rss' || /rss|feed|atom|\.xml/i.test(source.url))) {
    for (const target of primaryUrls) {
      const found = await fetchViaRss2Json(target);
      if (found.length > 0) {
        articles = found;
        resolvedUrl = target;
        recoveryMethod = 'rss2json';
        mode = 'native';
        recoveryLog.push(`Relais rss2json OK (${found.length} articles)`);
        break;
      }
    }
    if (articles.length === 0) recoveryLog.push('Relais rss2json sans résultat');
  }

  // Étape 2 : téléchargement brut XML ou HTML via relais CORS publics + auto-découverte RSS
  if (articles.length === 0) {
    const rawText = await fetchViaCorsProxy(source.url);
    if (rawText) {
      if (/<rss[\s>]|<feed[\s>]|<item[\s>]|<entry[\s>]/i.test(rawText)) {
        articles = parseRssOrAtomXml(rawText, source.url);
        if (articles.length > 0) {
          resolvedUrl = source.url;
          recoveryMethod = 'cors-proxy';
          mode = 'native';
          recoveryLog.push(`Relais CORS XML OK (${articles.length} articles)`);
        }
      } else {
        const discoveredFeed = discoverFeedUrlFromHtml(rawText, source.url);
        if (discoveredFeed) {
          articles = await fetchViaRss2Json(discoveredFeed);
          if (articles.length === 0) {
            const feedXml = await fetchViaCorsProxy(discoveredFeed);
            if (feedXml) articles = parseRssOrAtomXml(feedXml, discoveredFeed);
          }
          if (articles.length > 0) {
            resolvedUrl = discoveredFeed;
            recoveryMethod = 'html-autodiscovery';
            mode = 'native';
            recoveryLog.push(`Auto-découverte HTML OK (${discoveredFeed})`);
          }
        }
        if (articles.length === 0) {
          articles = parseArticlesFromHtml(rawText, source.url);
          if (articles.length > 0) {
            resolvedUrl = source.url;
            recoveryMethod = 'html-extract';
            mode = 'native';
            recoveryLog.push(`Extraction page média OK (${articles.length} articles)`);
          }
        }
      }
    } else {
      recoveryLog.push('Relais CORS directs indisponibles');
    }
  }

  // Étape 3 : sonde des chemins de flux classiques (/rss.xml, /feed/, /rss, /essentiel/rss.xml, /atom.xml)
  if (articles.length === 0) {
    try {
      const origin = new URL(source.url).origin;
      // Essai d'auto-découverte sur la racine du média si l'URL pointait vers un /rss cassé (404)
      const homeHtml = await fetchViaCorsProxy(`${origin}/`);
      if (homeHtml) {
        const homeDiscovered = discoverFeedUrlFromHtml(homeHtml, `${origin}/`);
        if (homeDiscovered && homeDiscovered !== source.url) {
          const found = await fetchViaRss2Json(homeDiscovered);
          if (found.length > 0) {
            articles = found;
            resolvedUrl = homeDiscovered;
            recoveryMethod = 'html-autodiscovery';
            mode = 'native';
            recoveryLog.push(`Auto-découverte racine OK (${homeDiscovered})`);
          }
        }
      }

      if (articles.length === 0) {
        for (const suffix of ['/rss.xml', '/feed/', '/feed', '/rss', '/essentiel/rss.xml', '/atom.xml']) {
          const candidate = `${origin}${suffix}`;
          if (candidate === source.url) continue;
          const found = await fetchViaRss2Json(candidate);
          if (found.length > 0) {
            articles = found;
            resolvedUrl = candidate;
            recoveryMethod = 'common-path';
            mode = 'native';
            recoveryLog.push(`Chemin alternatif OK (${suffix})`);
            break;
          }
        }
      }
    } catch {
      // ignore
    }
  }

  // Étape 4 : repli flux RSS public Google News ciblé sur le domaine exact du média
  if (articles.length === 0) {
    const gnewsUrl = buildGoogleNewsRssFallbackUrl(source.url, language);
    if (gnewsUrl) {
      let gnewsArticles = await fetchViaRss2Json(gnewsUrl);
      if (gnewsArticles.length === 0) {
        const gnewsXml = await fetchViaCorsProxy(gnewsUrl);
        if (gnewsXml) gnewsArticles = parseRssOrAtomXml(gnewsXml, gnewsUrl);
      }
      if (gnewsArticles.length > 0) {
        articles = gnewsArticles;
        resolvedUrl = gnewsUrl;
        recoveryMethod = 'google-news-rss';
        mode = 'fallback';
        recoveryLog.push(`Repli Google News RSS OK (${gnewsArticles.length} articles)`);
      } else {
        recoveryLog.push('Repli Google News RSS indisponible');
      }
    }
  }

  const latencyMs = Date.now() - startedAt;

  if (articles.length === 0) {
    return {
      ok: false,
      mode: 'failed',
      incidents: [],
      articlesCount: 0,
      resolvedUrl: source.url,
      recoveryLog,
      latencyMs,
      message:
        'Flux bloqué sur tous les canaux — nouvelle tentative automatique dans 2h (3 essais max avant report au lendemain).'
    };
  }

  const incidents = articles.map((art) => toWatchedIncident(source, art));
  return {
    ok: true,
    mode,
    incidents,
    articlesCount: articles.length,
    resolvedUrl,
    recoveryMethod,
    recoveryLog,
    latencyMs,
    message:
      mode === 'fallback'
        ? `Flux natif bloqué — ${incidents.length} publication(s) récupérée(s) via repli Google News RSS (reconnexion native reprogrammée).`
        : `${incidents.length} publication(s) récente(s) collectée(s) et datée(s).`
  };
}

/**
 * Force la reconnexion côté navigateur d'un flux du Moniteur RSS (RssFeedHealth)
 * en testant toute la cascade multi-canaux.
 */
export async function forceReconnectRssFeedClient(feed: RssFeedHealth): Promise<MultiChannelFetchResult> {
  const pseudoSource: WatchedUrlSource = {
    id: feed.id,
    name: feed.name,
    url: feed.url,
    kind: 'rss',
    addedAt: feed.lastCollectedAt || new Date().toISOString(),
    articlesFound: feed.articles24h,
    enabled: !feed.disabled,
    resolvedUrl: feed.resolvedUrl,
    recoveryMethod: feed.recoveryMethod
  };
  return fetchCustomWatchedSource(pseudoSource, feed.language || 'FR');
}

// ============================================================================
// 5. SYNCHRONISATION TEMPS RÉEL DU FLUX OSINT (PAGES + GITHUB RAW)
// ============================================================================

export async function fetchLiveOsintData(): Promise<{
  incidents: Incident[];
  rssHealth: RssFeedHealth[];
  trends: TrendsData | null;
  syncedAt: string;
}> {
  const bust = Date.now();
  const localReq = Promise.all([
    fetch(`./data/incidents.json?t=${bust}`, { cache: 'no-store' }).then((r) =>
      r.ok ? r.json() : null
    ),
    fetch(`./data/rss-health.json?t=${bust}`, { cache: 'no-store' }).then((r) =>
      r.ok ? r.json() : null
    ),
    fetch(`./data/trends.json?t=${bust}`, { cache: 'no-store' }).then((r) =>
      r.ok ? r.json() : null
    )
  ]).catch(() => [null, null, null]);

  // Lecture parallèle directe sur GitHub main pour obtenir les mises à jour OSINT en temps réel
  const rawReq = Promise.all([
    fetch(`${LIVE_RAW_BASE}/incidents.json?t=${bust}`, { cache: 'no-store' }).then((r) =>
      r.ok ? r.json() : null
    ),
    fetch(`${LIVE_RAW_BASE}/rss-health.json?t=${bust}`, { cache: 'no-store' }).then((r) =>
      r.ok ? r.json() : null
    ),
    fetch(`${LIVE_RAW_BASE}/trends.json?t=${bust}`, { cache: 'no-store' }).then((r) =>
      r.ok ? r.json() : null
    )
  ]).catch(() => [null, null, null]);

  const [[localInc, localRss, localTrends], [rawInc, rawRss, rawTrends]] = await Promise.all([
    localReq,
    rawReq
  ]);

  const localList: Incident[] = Array.isArray(localInc) ? localInc.filter(hasValidSourceUrl) : [];
  const rawList: Incident[] = Array.isArray(rawInc) ? rawInc.filter(hasValidSourceUrl) : [];

  // Choisit la source la plus fraîche (en comparant la date de génération / dernier fait)
  const localLatest = localList.reduce((m, i) => Math.max(m, getIncidentTimestamp(i)), 0);
  const rawLatest = rawList.reduce((m, i) => Math.max(m, getIncidentTimestamp(i)), 0);

  const primaryIncidents = rawLatest >= localLatest && rawList.length > 0 ? rawList : localList;
  const primaryRss =
    Array.isArray(rawRss) && rawRss.length > 0
      ? (rawRss as RssFeedHealth[])
      : Array.isArray(localRss)
      ? (localRss as RssFeedHealth[])
      : [];
  const primaryTrends = (rawTrends as TrendsData | null) ?? (localTrends as TrendsData | null);

  return {
    incidents: primaryIncidents,
    rssHealth: primaryRss,
    trends: primaryTrends,
    syncedAt: new Date().toISOString()
  };
}
