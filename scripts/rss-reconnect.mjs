// Moteur de reconnexion multi-stratégies & planificateur 2h x 3 tentatives -> report au lendemain (Europe/Paris)
// Utilisé par scripts/daily-watch.mjs (GitHub Actions / Node.js)

export const RETRY_INTERVAL_MS = 2 * 60 * 60 * 1000; // 2 heures
export const MAX_RETRIES_PER_DAY = 3; // 3 tentatives vaines avant report au lendemain
export const NEXT_DAY_RETRY_HOUR_PARIS = 6; // Reprise le lendemain à 06h00 heure de Paris

const BROWSER_USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'
];

const COMMON_RSS_PATHS = [
  '/rss.xml',
  '/feed/',
  '/feed',
  '/rss',
  '/essentiel/rss.xml',
  '/rss/une',
  '/atom.xml',
  '/index.xml',
  '/feed.xml',
  '/flux/rss.xml'
];

const LANG_GOOGLE_NEWS_PARAMS = {
  FR: 'hl=fr&gl=FR&ceid=FR:fr',
  EN: 'hl=en-US&gl=US&ceid=US:en',
  ES: 'hl=es&gl=ES&ceid=ES:es',
  IT: 'hl=it&gl=IT&ceid=IT:it',
  DE: 'hl=de&gl=DE&ceid=DE:de',
  NL: 'hl=nl&gl=NL&ceid=NL:nl'
};

export function getParisDateParts(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(now);

  const map = {};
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

function parisWallTimeToUtcMs(year, month, day, hour, minute = 0) {
  const guessUtc = Date.UTC(year, month - 1, day, hour, minute, 0);
  const parts = getParisDateParts(new Date(guessUtc));
  let offsetHours = parts.hour - hour;
  if (offsetHours > 12) offsetHours -= 24;
  if (offsetHours < -12) offsetHours += 24;
  return guessUtc - offsetHours * 3600 * 1000;
}

/**
 * Calcule le créneau du lendemain à 06h00 (heure de Paris) en ISO UTC.
 */
export function computeNextDayRetryIso(now = new Date()) {
  const p = getParisDateParts(now);
  const tomorrow = new Date(Date.UTC(p.year, p.month - 1, p.day + 1));
  const ms = parisWallTimeToUtcMs(
    tomorrow.getUTCFullYear(),
    tomorrow.getUTCMonth() + 1,
    tomorrow.getUTCDate(),
    NEXT_DAY_RETRY_HOUR_PARIS,
    0
  );
  return new Date(ms).toISOString();
}

/**
 * Détermine si un flux bloqué ou en repli doit être retenté maintenant sur son flux natif.
 */
export function shouldAttemptNativeReconnect(prevHealth, nowMs = Date.now(), forceReconnect = false) {
  if (forceReconnect) return true;
  if (!prevHealth) return true;
  if (prevHealth.status === 'active' && prevHealth.reconnectState !== 'fallback_active') return true;
  if (!prevHealth.nextRetryAt) return true;
  const nextMs = Date.parse(prevHealth.nextRetryAt);
  if (Number.isNaN(nextMs)) return true;
  return nowMs >= nextMs;
}

/**
 * Fait avancer la machine à états de reconnexion après un échec du flux natif :
 * - Blocage initial : 0 tentative de reconnexion effectuée -> prochaine tentative dans 2h
 * - Tentatives 1 et 2 vaines -> prochaine tentative dans 2h
 * - Tentative 3 vaine -> report au lendemain (06h00 heure de Paris)
 */
export function computeFailureRetryMeta(prevHealth, now = new Date(), options = {}) {
  const { forceReconnect = false, fallbackActive = false } = options;
  const nowIso = now.toISOString();
  const todayKey = getParisDateParts(now).dateKey;

  const wasAlreadyBlocked =
    !forceReconnect &&
    prevHealth &&
    (prevHealth.status === 'error' || prevHealth.reconnectState === 'fallback_active');

  const isSameDayCycle = prevHealth?.retryCycleDate === todayKey;
  const wasDeferredAndDue =
    prevHealth?.reconnectState === 'deferred_next_day' &&
    prevHealth?.deferredUntil &&
    now.getTime() >= Date.parse(prevHealth.deferredUntil);

  let nextAttempts;
  if (!wasAlreadyBlocked || forceReconnect || wasDeferredAndDue || !isSameDayCycle) {
    // Premier blocage détecté (ou redémarrage d'un nouveau cycle journalier / forçage)
    // Si c'est un forçage ou reprise du lendemain qui échoue, on compte la tentative 1/3.
    nextAttempts = forceReconnect || wasDeferredAndDue ? 1 : 0;
  } else {
    nextAttempts = (Number(prevHealth?.retryAttemptsToday) || 0) + 1;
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

export function looksLikeRssOrAtom(text = '') {
  return /<rss[\s>]|<feed[\s>]|<rdf:RDF[\s>]|<channel[\s>]|<item[\s>]|<entry[\s>]/i.test(text);
}

export function looksLikeBotChallenge(text = '') {
  return /cf-turnstile|captcha|g-recaptcha|hcaptcha|just a moment\.\.\.|checking your browser|enable javascript and cookies to continue/i.test(
    text.slice(0, 6000)
  );
}

export function buildGoogleNewsFallbackUrl(sourceUrl, language = 'FR') {
  try {
    const hostname = new URL(sourceUrl).hostname.replace(/^www\./i, '');
    if (!hostname || hostname.includes('news.google.com')) return null;
    const params = LANG_GOOGLE_NEWS_PARAMS[language] || LANG_GOOGLE_NEWS_PARAMS.FR;
    return `https://news.google.com/rss/search?q=site:${encodeURIComponent(hostname)}&${params}`;
  } catch {
    return null;
  }
}

function resolveAbsoluteUrl(href, baseUrl) {
  try {
    const u = new URL(href.trim(), baseUrl);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.href;
    return null;
  } catch {
    return null;
  }
}

export function discoverFeedUrlsFromHtml(html, baseUrl) {
  const discovered = [];
  const seen = new Set();

  // 1. Balises <link rel="alternate" type="application/rss+xml|atom+xml">
  const linkTags = html.match(/<link[^>]+>/gi) || [];
  for (const tag of linkTags) {
    if (!/rel=["'][^"']*alternate[^"']*["']/i.test(tag)) continue;
    if (!/type=["']application\/(rss|atom)\+xml["']/i.test(tag)) continue;
    const href = (tag.match(/href=["']([^"']+)["']/i) || [])[1];
    const abs = href ? resolveAbsoluteUrl(href, baseUrl) : null;
    if (abs && !seen.has(abs)) {
      seen.add(abs);
      discovered.push(abs);
    }
  }

  // 2. Liens explicites <a href="...rss..."> ou "...feed..." dans la page
  const anchorTags = html.match(/<a[^>]+href=["']([^"']*(?:rss|feed|atom)[^"']*)["'][^>]*>/gi) || [];
  for (const tag of anchorTags) {
    const href = (tag.match(/href=["']([^"']+)["']/i) || [])[1];
    if (!href || /mailto:|javascript:|#/i.test(href)) continue;
    const abs = resolveAbsoluteUrl(href, baseUrl);
    if (abs && !seen.has(abs)) {
      seen.add(abs);
      discovered.push(abs);
    }
    if (discovered.length >= 5) break;
  }

  return discovered;
}

async function fetchTextWithTimeout(url, headers = {}, timeoutMs = 14000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers
    });
    clearTimeout(timer);
    const text = await res.text();
    return {
      ok: res.ok,
      status: res.status,
      retryAfter: res.headers.get('retry-after'),
      finalUrl: res.url || url,
      text
    };
  } catch (err) {
    clearTimeout(timer);
    return {
      ok: false,
      status: 0,
      retryAfter: null,
      finalUrl: url,
      text: '',
      error: err?.name === 'AbortError' ? 'Timeout réseau' : err?.message || 'Erreur réseau'
    };
  }
}

async function fetchViaRss2Json(feedUrl) {
  const apiUrl = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(feedUrl)}`;
  const res = await fetchTextWithTimeout(
    apiUrl,
    { Accept: 'application/json', 'User-Agent': BROWSER_USER_AGENTS[0] },
    10000
  );
  if (!res.ok) return null;
  try {
    const data = JSON.parse(res.text);
    if (data?.status !== 'ok' || !Array.isArray(data?.items) || data.items.length === 0) return null;
    const items = [];
    for (const item of data.items.slice(0, 25)) {
      const link = item.link || item.guid || '';
      if (!item.title || !link) continue;
      try {
        const parsed = new URL(link.trim());
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue;
        const ms = Date.parse(item.pubDate || '');
        items.push({
          title: String(item.title).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
          url: parsed.href,
          description: String(item.description || item.content || '')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 320),
          publishedAt: Number.isNaN(ms) ? new Date().toISOString() : new Date(ms).toISOString()
        });
      } catch {
        // ignore invalid item url
      }
    }
    return items.length > 0 ? items : null;
  } catch {
    return null;
  }
}

function standardRssHeaders(referer) {
  return {
    'User-Agent':
      'Mozilla/5.0 (compatible; NoctuaIE-OSINT/1.0; +https://thierrymarteau1973-afk.github.io/noctua-ie/)',
    Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
    'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.8',
    'Cache-Control': 'no-cache',
    ...(referer ? { Referer: referer } : {})
  };
}

function browserHeaders(uaIndex, referer) {
  return {
    'User-Agent': BROWSER_USER_AGENTS[uaIndex % BROWSER_USER_AGENTS.length],
    Accept: 'application/rss+xml, application/xml, text/xml, text/html;q=0.9, */*;q=0.8',
    'Accept-Language': 'fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7',
    'Cache-Control': 'no-cache',
    Pragma: 'no-cache',
    ...(referer ? { Referer: referer } : {})
  };
}

/**
 * Exécute la cascade complète de reconnexion multi-canaux pour un flux RSS.
 * @param {object} source - Entrée de RSS_SOURCES
 * @param {Function} parseRssItems - Parseur XML RSS/Atom
 * @param {object} prevHealth - État précédent issu de rss-health.json
 */
export async function fetchFeedWithReconnectStrategies(source, parseRssItems, prevHealth = null) {
  const start = Date.now();
  const recoveryLog = [];

  // Cas spécial : API JSON officielle (ex. BODACC)
  if (source.id === 'rss-bodacc') {
    const res = await fetchTextWithTimeout(source.url, standardRssHeaders(), 15000);
    if (res.ok) {
      return {
        ok: true,
        mode: 'native',
        items: [],
        resolvedUrl: source.url,
        recoveryMethod: 'direct-api',
        latencyMs: Date.now() - start,
        recoveryLog: ['API JSON officielle OK']
      };
    }
    return {
      ok: false,
      mode: 'failed',
      items: [],
      resolvedUrl: source.url,
      recoveryMethod: null,
      latencyMs: Date.now() - start,
      errorMessage: `Collecte indisponible (${res.error || `HTTP ${res.status}`})`,
      recoveryLog: [`API JSON échec (${res.error || `HTTP ${res.status}`})`]
    };
  }

  let origin = '';
  try {
    origin = new URL(source.url).origin;
  } catch {
    origin = '';
  }

  // URL prioritaire : URL native résolue précédemment si différente (hors Google News)
  const primaryUrls = [];
  if (
    prevHealth?.resolvedUrl &&
    prevHealth.resolvedUrl !== source.url &&
    prevHealth.recoveryMethod !== 'google-news-rss'
  ) {
    primaryUrls.push(prevHealth.resolvedUrl);
  }
  primaryUrls.push(source.url);

  let lastError = 'Flux inaccessible';
  let sawChallenge = false;

  // STRATÉGIE 1 : Requête directe standard (+ 1 retry rapide si 5xx / timeout)
  for (const targetUrl of primaryUrls) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await fetchTextWithTimeout(targetUrl, standardRssHeaders(origin), 15000);
      if (res.ok && looksLikeRssOrAtom(res.text)) {
        const items = parseRssItems(res.text);
        if (items.length > 0 || res.text.includes('<channel')) {
          return {
            ok: true,
            mode: 'native',
            items,
            resolvedUrl: res.finalUrl || targetUrl,
            recoveryMethod: targetUrl === source.url ? 'direct' : 'cached-resolved-url',
            latencyMs: Date.now() - start,
            recoveryLog: [...recoveryLog, `Direct OK (${items.length} articles)`]
          };
        }
      }
      if (looksLikeBotChallenge(res.text)) {
        sawChallenge = true;
        lastError = `Protection anti-bot détectée (HTTP ${res.status || 'challenge'})`;
        recoveryLog.push(`Direct bloqué (${lastError})`);
        break;
      }
      lastError = res.error || (res.ok ? 'Contenu non-RSS reçu' : `HTTP ${res.status}`);
      recoveryLog.push(`Direct #${attempt + 1} échec (${lastError})`);
      const isTransient = res.status >= 500 || res.status === 429 || res.status === 0;
      if (!isTransient) break;
      const waitMs = res.retryAfter && Number(res.retryAfter) <= 5 ? Number(res.retryAfter) * 1000 : 1200;
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }

  // STRATÉGIE 2 : En-têtes HTTP navigateur desktop + Referer (si pas de CAPTCHA)
  if (!sawChallenge) {
    for (let uaIdx = 0; uaIdx < BROWSER_USER_AGENTS.length; uaIdx++) {
      const res = await fetchTextWithTimeout(source.url, browserHeaders(uaIdx, `${origin}/`), 12000);
      if (res.ok && looksLikeRssOrAtom(res.text)) {
        const items = parseRssItems(res.text);
        if (items.length > 0) {
          recoveryLog.push(`En-têtes navigateur #${uaIdx + 1} OK (${items.length} articles)`);
          return {
            ok: true,
            mode: 'native',
            items,
            resolvedUrl: res.finalUrl || source.url,
            recoveryMethod: 'browser-headers',
            latencyMs: Date.now() - start,
            recoveryLog
          };
        }
      }
      if (looksLikeBotChallenge(res.text)) {
        sawChallenge = true;
        recoveryLog.push('Protection anti-bot détectée sur profil navigateur');
        break;
      }
      recoveryLog.push(`Profil navigateur #${uaIdx + 1} échec (${res.error || `HTTP ${res.status}`})`);
    }
  }

  // STRATÉGIE 3 : Auto-découverte dynamique <link rel="alternate" type="application/rss+xml"> sur la page d'accueil
  if (origin && !sawChallenge) {
    const homeRes = await fetchTextWithTimeout(`${origin}/`, browserHeaders(0, origin), 10000);
    if (homeRes.ok && !looksLikeBotChallenge(homeRes.text)) {
      const discovered = discoverFeedUrlsFromHtml(homeRes.text, homeRes.finalUrl || `${origin}/`);
      for (const candidate of discovered.slice(0, 3)) {
        if (candidate === source.url) continue;
        const feedRes = await fetchTextWithTimeout(candidate, browserHeaders(0, `${origin}/`), 10000);
        if (feedRes.ok && looksLikeRssOrAtom(feedRes.text)) {
          const items = parseRssItems(feedRes.text);
          if (items.length > 0) {
            recoveryLog.push(`Auto-découverte HTML OK : ${candidate}`);
            return {
              ok: true,
              mode: 'native',
              items,
              resolvedUrl: feedRes.finalUrl || candidate,
              recoveryMethod: 'html-autodiscovery',
              latencyMs: Date.now() - start,
              recoveryLog
            };
          }
        }
      }
      if (discovered.length > 0) {
        recoveryLog.push(`Auto-découverte HTML (${discovered.length} candidat(s) sans RSS valide)`);
      }
    }
  }

  // STRATÉGIE 4 : Sonde des chemins RSS standards connus du média
  if (origin && !sawChallenge) {
    for (const suffix of COMMON_RSS_PATHS) {
      const candidate = `${origin}${suffix}`;
      if (candidate === source.url) continue;
      const feedRes = await fetchTextWithTimeout(candidate, browserHeaders(0, `${origin}/`), 8000);
      if (feedRes.ok && looksLikeRssOrAtom(feedRes.text)) {
        const items = parseRssItems(feedRes.text);
        if (items.length > 0) {
          recoveryLog.push(`Chemin RSS alternatif OK : ${suffix}`);
          return {
            ok: true,
            mode: 'native',
            items,
            resolvedUrl: feedRes.finalUrl || candidate,
            recoveryMethod: 'common-path',
            latencyMs: Date.now() - start,
            recoveryLog
          };
        }
      }
      if (looksLikeBotChallenge(feedRes.text)) {
        sawChallenge = true;
        break;
      }
    }
    recoveryLog.push('Chemins RSS standards épuisés');
  }

  // STRATÉGIE 5 : Relais RSS public rss2json
  const r2jItems = await fetchViaRss2Json(source.url);
  if (r2jItems && r2jItems.length > 0) {
    recoveryLog.push(`Relais rss2json OK (${r2jItems.length} articles)`);
    return {
      ok: true,
      mode: 'native',
      items: r2jItems,
      resolvedUrl: source.url,
      recoveryMethod: 'rss2json',
      latencyMs: Date.now() - start,
      recoveryLog
    };
  }
  recoveryLog.push('Relais rss2json indisponible');

  // STRATÉGIE 6 : Flux RSS public Google News ciblé sur le domaine exact du média (continuité de veille)
  const gnewsUrl = buildGoogleNewsFallbackUrl(source.url, source.language);
  if (gnewsUrl) {
    const gnewsRes = await fetchTextWithTimeout(gnewsUrl, standardRssHeaders(), 12000);
    if (gnewsRes.ok && looksLikeRssOrAtom(gnewsRes.text)) {
      const items = parseRssItems(gnewsRes.text);
      if (items.length > 0) {
        recoveryLog.push(`Repli Google News RSS OK (${items.length} articles)`);
        return {
          ok: true,
          mode: 'fallback',
          items,
          resolvedUrl: gnewsUrl,
          recoveryMethod: 'google-news-rss',
          latencyMs: Date.now() - start,
          errorMessage: `Flux natif bloqué (${lastError}) — repli Google News RSS actif`,
          recoveryLog
        };
      }
    }
    recoveryLog.push('Repli Google News RSS sans résultat');
  }

  return {
    ok: false,
    mode: 'failed',
    items: [],
    resolvedUrl: source.url,
    recoveryMethod: null,
    latencyMs: Date.now() - start,
    errorMessage: `Collecte indisponible (${lastError})`,
    recoveryLog
  };
}

/**
 * Interrogation rapide du flux de repli déjà actif (sans solliciter le flux natif avant son créneau +2h).
 */
export async function fetchFallbackOnly(fallbackUrl, parseRssItems) {
  const start = Date.now();
  const res = await fetchTextWithTimeout(fallbackUrl, standardRssHeaders(), 12000);
  if (res.ok && looksLikeRssOrAtom(res.text)) {
    return {
      ok: true,
      items: parseRssItems(res.text),
      latencyMs: Date.now() - start
    };
  }
  return { ok: false, items: [], latencyMs: Date.now() - start };
}
