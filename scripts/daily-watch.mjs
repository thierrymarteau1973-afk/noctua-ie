import fs from 'node:fs/promises';
import path from 'node:path';
import { RSS_SOURCES, RELEVANT_KEYWORDS } from './rss-sources.mjs';
import {
  MAX_RETRIES_PER_DAY,
  computeFailureRetryMeta,
  fetchFallbackOnly,
  fetchFeedWithReconnectStrategies,
  shouldAttemptNativeReconnect
} from './rss-reconnect.mjs';

const DATA_DIR = path.resolve(process.cwd(), 'public', 'data');
const FORCE_RECONNECT =
  process.env.FORCE_RECONNECT === 'true' || process.argv.includes('--force-reconnect');

const MAJOR_FR_CITIES = [
  'Pau', 'Bayonne', 'Biarritz', 'Lacq', 'Bordes', 'Bordeaux', 'Mérignac', 'Toulouse', 'Blagnac',
  'Brest', 'Lorient', 'Rennes', 'Nantes', 'Saint-Nazaire', 'Toulon', 'Marseille', 'Nice', 'Lyon',
  'Grenoble', 'Lille', 'Dunkerque', 'Gravelines', 'Strasbourg', 'Metz', 'Nancy', 'Dijon', 'Rouen',
  'Le Havre', 'Cherbourg', 'Orléans', 'Tours', 'Clermont-Ferrand', 'Montpellier', 'Perpignan',
  'Ajaccio', 'Bastia', 'Kourou', 'Cayenne', 'Pointe-à-Pitre', 'Fort-de-France', 'Saint-Denis',
  'Mamoudzou', 'Paris', 'Meudon', 'Saclay', 'Vélizy'
];

async function geocodeFrenchText(text) {
  const hitCity = MAJOR_FR_CITIES.find((c) => new RegExp(`\\b${c}\\b`, 'i').test(text));
  if (!hitCity) return null;
  try {
    const res = await fetch(
      `https://geo.api.gouv.fr/communes?nom=${encodeURIComponent(hitCity)}&fields=nom,codeDepartement,codeRegion,centre&boost=population&limit=1`
    );
    if (!res.ok) return null;
    const rows = await res.json();
    const first = Array.isArray(rows) ? rows[0] : null;
    const coords = first?.centre?.coordinates;
    if (!coords || coords.length < 2) return null;
    return {
      commune: first.nom,
      departmentCode: first.codeDepartement,
      lat: coords[1],
      lng: coords[0]
    };
  } catch {
    return null;
  }
}

function decodeXml(str = '') {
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
    .replace(/&ndash;/g, '–')
    .replace(/&mdash;/g, '—')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseRssItems(xml) {
  const items = [];
  const itemMatches = xml.match(/<item[\s\S]*?<\/item>|<entry[\s\S]*?<\/entry>/gi) || [];
  for (const raw of itemMatches.slice(0, 25)) {
    const title = decodeXml((raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
    const linkTag = (raw.match(/<link[^>]*href="([^"]+)"/i) || [])[1] ||
      decodeXml((raw.match(/<link[^>]*>([\s\S]*?)<\/link>/i) || [])[1] || '');
    const desc = decodeXml(
      (raw.match(/<description[^>]*>([\s\S]*?)<\/description>/i) ||
        raw.match(/<summary[^>]*>([\s\S]*?)<\/summary>/i) || [])[1] || ''
    );
    const pubDateRaw = decodeXml(
      (raw.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i) ||
        raw.match(/<updated[^>]*>([\s\S]*?)<\/updated>/i) || [])[1] || ''
    );
    if (title && linkTag && !/\$content\.|TitleNoTags/i.test(title)) {
      try {
        const parsed = new URL(linkTag.trim());
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          items.push({
            title,
            url: parsed.href,
            description: desc.slice(0, 320),
            publishedAt: Number.isNaN(Date.parse(pubDateRaw))
              ? new Date().toISOString()
              : new Date(pubDateRaw).toISOString()
          });
        }
      } catch {
        // Rejet strict : aucune information sans URL valide n'est admise
      }
    }
  }
  return items;
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const KEYWORD_PATTERNS = RELEVANT_KEYWORDS.map((kw) => ({
  kw,
  regex: new RegExp(`(?<![a-z0-9à-öø-ÿ])${escapeRegex(kw)}(?![a-z0-9à-öø-ÿ])`, 'i')
}));

// Sources officielles cyber/IE : tous leurs avis/alertes sont intrinsèquement pertinents
const ALWAYS_RELEVANT_SOURCE_IDS = new Set([
  'rss-certfr',
  'rss-anssi-actus',
  'rss-sisse-dge',
  'rss-dgsi-ingerence',
  'rss-sgdsn-viginum',
  'rss-drsd-bitd',
  'rss-tresor-ief',
  'rss-certeu-adv',
  'rss-certeu-ti',
  'rss-cybermalveillance',
  'rss-enisa',
  'rss-cisa'
]);

// Filtre strict IE pour les flux de revendications actions directes (zéro hors-sujet politique)
const STRICT_INFRA_CLAIM_REGEX =
  /(sabotage|seveso|usine|pyl[ôo]ne|fibre optique|sous-station|transformateur|c[âa]ble|chantier|centrale|nucl[ée]aire|gazoduc|ol[ée]oduc|raffinerie|entrep[ôo]t|plateforme logistique|site industriel|a[ée]roport|port maritime|antenne relais|data\s?center|datacenter|entreprise|sous-traitant|armement|thales|airbus|safran|dassault|naval group|totalenergies|edf|enedis|rte|sncf|bouygues|vinci|lafarge)/i;

// Filtre géographique / filière pour Ransomware.live (revendications visant la France ou filières stratégiques)
const RANSOMWARE_FR_STRATEGIC_REGEX =
  /(france|french|\.fr\b|paris|lyon|marseille|toulouse|bordeaux|nantes|lille|strasbourg|rennes|nice|grenoble|pau|brest|toulon|airbus|safran|thales|dassault|naval|aerospace|defense|energy|hospital|chu\b|mairie|commune|d[ée]partement)/i;

function getMatchedKeywords(item) {
  const blob = `${item.title} ${item.description}`;
  return KEYWORD_PATTERNS.filter((p) => p.regex.test(blob)).map((p) => p.kw);
}

function isRelevantArticle(item, source) {
  if (source && ALWAYS_RELEVANT_SOURCE_IDS.has(source.id)) return true;
  const blob = `${item.title} ${item.description}`;
  if (source?.id === 'claim-ransomwarelive') {
    return RANSOMWARE_FR_STRATEGIC_REGEX.test(blob);
  }
  if (source?.sourceCategory === 'claim') {
    // Exige un lien explicite avec un site industriel, une infrastructure critique ou une entreprise
    return STRICT_INFRA_CLAIM_REGEX.test(blob);
  }
  const matched = getMatchedKeywords(item);
  // Exclure le mot "liquidation" seul s'il s'agit d'un magasin grand public sans dimension industrielle/judiciaire
  if (matched.length === 1 && matched[0] === 'liquidation') {
    return /liquidation judiciaire|tribunal de commerce|redressement|usine|industrie|sous-traitant/i.test(
      blob
    );
  }
  return matched.length > 0;
}

function classifyThreatFactual(title, description, sourceId) {
  const text = `${title} ${description}`.toLowerCase();
  if (ALWAYS_RELEVANT_SOURCE_IDS.has(sourceId)) {
    return {
      threatType: 'Rançongiciel / Cyberattaque',
      concepts: ['vulnerability_exploit', 'official_advisory'],
      modus: 'Bulletin officiel cyber (CERT-FR / CISA / ENISA)'
    };
  }
  // Priorité 1 : signaux explicitement cyber (évite qu'une "intrusion informatique" soit classée en "Survol drone")
  if (
    /(cyberattaque|rançongiciel|rancongiciel|ransomware|vol de données|fuite de données|piratage|exfiltration|vulnérabilité|cve-|malware|ddos|déni de service|intrusion informatique|intrusion sur le site)/i.test(
      text
    )
  ) {
    return {
      threatType: 'Rançongiciel / Cyberattaque',
      concepts: ['cyberattack', 'data_breach'],
      modus: 'Cyberattaque / intrusion SI (source média)'
    };
  }
  if (/(?<![a-z])(drone|uav|survol)(?![a-z])|intrusion physique|effraction/i.test(text)) {
    return {
      threatType: 'Survol drone / Intrusion site',
      concepts: ['uav_drone', 'physical_intrusion'],
      modus: 'Signalement survol / intrusion physique (source média)'
    };
  }
  if (/(espionnage|espionage|propriété intellectuelle|ingérence|ingerence|secret industriel)/i.test(text)) {
    return {
      threatType: 'Espionnage industriel / Captation PI',
      concepts: ['industrial_espionage', 'interference'],
      modus: 'Signalement espionnage / ingérence (source média)'
    };
  }
  if (/(sabotage|câble sous-marin|pylône|fibre optique|ultra-gauche|ultra-droite|infrastructure critique|seveso)/i.test(text)) {
    return {
      threatType: 'Sabotage / Dégradation infrastructure',
      concepts: ['infrastructure_sabotage'],
      modus: 'Atteinte ou menace sur infrastructure (source média)'
    };
  }
  if (/(rachat hostile|redressement judiciaire|liquidation judiciaire|bodacc|prise de contrôle)/i.test(text)) {
    return {
      threatType: 'Prise de contrôle / Ingérence capitalistique',
      concepts: ['economic_vulnerability', 'hostile_takeover'],
      modus: 'Signalement vulnérabilité financière / capitalistique'
    };
  }
  if (/(supply chain|chaîne logistique|sous-traitant|airbus|dassault|naval group|safran|thales|aéronautique)/i.test(text)) {
    return {
      threatType: 'Compromission chaîne logistique',
      concepts: ['supply_chain', 'strategic_industry'],
      modus: 'Fait concernant une filière stratégique / sous-traitance'
    };
  }
  if (/(hameçonnage|phishing|fraude)/i.test(text)) {
    return {
      threatType: 'Hameçonnage ciblé / Fraude dirigeant',
      concepts: ['phishing_fraud'],
      modus: 'Signalement fraude / hameçonnage'
    };
  }
  return {
    threatType: 'Rançongiciel / Cyberattaque',
    concepts: ['cyberattack', 'osint_signal'],
    modus: 'Signalement OSINT à qualifier (source média)'
  };
}

function normalizeHeadlineKey(title) {
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 4)
    .slice(0, 6)
    .sort()
    .join('_');
}

async function fetchFeed(source, prevHealth) {
  const now = new Date();
  const nowMs = now.getTime();
  const baseMeta = {
    id: source.id,
    name: source.name,
    tier: source.tier,
    tierLabel: source.tierLabel,
    sourceCategory: source.sourceCategory || 'press',
    regionHint: source.regionHint,
    url: source.url,
    language: source.language
  };

  // Politique de reconnexion : si le flux natif est bloqué et que le délai (+2h ou lendemain 06h00) n'est pas écoulé,
  // ne pas marteler le média natif (continuer toutefois sur le repli Google News si actif).
  if (!shouldAttemptNativeReconnect(prevHealth, nowMs, FORCE_RECONNECT)) {
    if (prevHealth?.reconnectState === 'fallback_active' && prevHealth?.resolvedUrl) {
      const fb = await fetchFallbackOnly(prevHealth.resolvedUrl, parseRssItems);
      if (fb.ok) {
        return {
          health: {
            ...baseMeta,
            ...prevHealth,
            lastCollectedAt: fb.items[0]?.publishedAt || prevHealth.lastCollectedAt || now.toISOString(),
            articles24h: fb.items.length,
            latencyMs: fb.latencyMs
          },
          relevantItems: fb.items
            .filter((it) => isRelevantArticle(it, source))
            .map((it) => ({ ...it, source }))
        };
      }
    }

    return {
      health: {
        ...baseMeta,
        ...prevHealth
      },
      relevantItems: []
    };
  }

  // Tentative de collecte avec cascade multi-stratégies de reconnexion
  const result = await fetchFeedWithReconnectStrategies(source, parseRssItems, prevHealth);

  if (result.ok && result.mode === 'native') {
    const lastCollectedAt = result.items[0]?.publishedAt || now.toISOString();
    return {
      health: {
        ...baseMeta,
        status: 'active',
        lastCollectedAt,
        articles24h: result.items.length,
        latencyMs: result.latencyMs,
        reconnectState: 'ok',
        retryAttemptsToday: 0,
        maxRetriesPerDay: MAX_RETRIES_PER_DAY,
        lastAttemptAt: now.toISOString(),
        resolvedUrl: result.resolvedUrl,
        recoveryMethod: result.recoveryMethod,
        recoveryLog: result.recoveryLog.slice(-4)
      },
      relevantItems: result.items
        .filter((it) => isRelevantArticle(it, source))
        .map((it) => ({ ...it, source }))
    };
  }

  if (result.ok && result.mode === 'fallback') {
    const retryMeta = computeFailureRetryMeta(prevHealth, now, {
      forceReconnect: FORCE_RECONNECT,
      fallbackActive: true
    });
    const lastCollectedAt = result.items[0]?.publishedAt || now.toISOString();
    return {
      health: {
        ...baseMeta,
        status: 'active',
        lastCollectedAt,
        articles24h: result.items.length,
        latencyMs: result.latencyMs,
        errorMessage: result.errorMessage,
        resolvedUrl: result.resolvedUrl,
        recoveryMethod: result.recoveryMethod,
        recoveryLog: result.recoveryLog.slice(-5),
        ...retryMeta
      },
      relevantItems: result.items
        .filter((it) => isRelevantArticle(it, source))
        .map((it) => ({ ...it, source }))
    };
  }

  // Échec complet sur tous les canaux -> planification +2h (3 tentatives max) puis report au lendemain
  const retryMeta = computeFailureRetryMeta(prevHealth, now, {
    forceReconnect: FORCE_RECONNECT,
    fallbackActive: false
  });
  return {
    health: {
      ...baseMeta,
      status: 'error',
      lastCollectedAt: prevHealth?.lastCollectedAt || now.toISOString(),
      articles24h: 0,
      latencyMs: result.latencyMs,
      errorMessage: result.errorMessage,
      resolvedUrl: source.url,
      recoveryMethod: undefined,
      recoveryLog: result.recoveryLog.slice(-5),
      ...retryMeta
    },
    relevantItems: []
  };
}

async function fetchFeedsInBatches(sources, prevHealthMap, batchSize = 8) {
  const allResults = [];
  for (let i = 0; i < sources.length; i += batchSize) {
    const batch = sources.slice(i, i + batchSize);
    const batchRes = await Promise.all(batch.map((src) => fetchFeed(src, prevHealthMap.get(src.id))));
    allResults.push(...batchRes);
  }
  return allResults;
}

async function loadPreviousRssHealth() {
  const healthPath = path.join(DATA_DIR, 'rss-health.json');
  try {
    const raw = JSON.parse(await fs.readFile(healthPath, 'utf-8'));
    if (!Array.isArray(raw)) return new Map();
    return new Map(raw.map((entry) => [entry.id, entry]));
  } catch {
    return new Map();
  }
}

async function main() {
  const prevHealthMap = await loadPreviousRssHealth();
  console.log(
    `[Noctua IE] Démarrage de la passe temps réel OSINT (${RSS_SOURCES.length} flux RSS${
      FORCE_RECONNECT ? ' — RECONNAISSANCE & RECONNEXION FORCÉE' : ''
    })...`
  );
  const results = await fetchFeedsInBatches(RSS_SOURCES, prevHealthMap, 8);

  const healthList = results.map((r) => r.health);
  const allRelevant = results.flatMap((r) => r.relevantItems);

  // Garde-fou A : Dédoublonnage et sélection de la source la plus libre (non paywall prioritaire)
  const clusters = new Map();
  for (const entry of allRelevant) {
    const key = normalizeHeadlineKey(entry.title);
    if (!key) continue;
    const existing = clusters.get(key) || [];
    existing.push(entry);
    clusters.set(key, existing);
  }

  const existingIncidentsPath = path.join(DATA_DIR, 'incidents.json');
  const rawExisting = JSON.parse(await fs.readFile(existingIncidentsPath, 'utf-8'));
  // Zéro fiction & zéro faux positif : ne conserver que les fiches OSINT réelles vérifiées et pertinentes
  const existingIncidents = rawExisting
    .filter((i) => {
      if (i.dataOrigin === 'DEMO_ILLUSTRATION' || !i.primarySource?.url) return false;
      if (/\$content\.|TitleNoTags/i.test(i.title || '')) return false;
      if (/CERT-FR|CISA|ENISA/i.test(i.primarySource.mediaName || '')) return true;
      return isRelevantArticle({ title: i.title || '', description: i.summary || '' }, null);
    })
    .map((i) => {
      const cls = classifyThreatFactual(i.title || '', i.summary || '', '');
      return {
        ...i,
        threatType: /CERT-FR|CISA|ENISA/i.test(i.primarySource?.mediaName || '')
          ? 'Rançongiciel / Cyberattaque'
          : cls.threatType
      };
    });
  const knownUrls = new Set(existingIncidents.map((i) => i.primarySource?.url));

  const addedIncidents = [];
  for (const [, entries] of clusters.entries()) {
    // Préférer une source gratuite / officielle (CERT-FR, non paywall)
    entries.sort((a, b) => Number(a.source.paywalled) - Number(b.source.paywalled));
    const best = entries[0];
    if (knownUrls.has(best.url)) continue;

    const secondaryMedia = Array.from(
      new Set(entries.slice(1).map((e) => e.source.name).filter((n) => n !== best.source.name))
    );
    const today = best.publishedAt.slice(0, 10);
    const isOfficial = ALWAYS_RELEVANT_SOURCE_IDS.has(best.source.id);
    const classification = classifyThreatFactual(best.title, best.description, best.source.id);
    const geoMatch =
      best.source.tier !== 4 ? await geocodeFrenchText(`${best.title} ${best.description}`) : null;

    addedIncidents.push({
      id: `INC-RSS-${Date.now()}-${addedIncidents.length + 1}`,
      dataOrigin: 'VERIFIED_OSINT',
      sourceCategory: best.source.sourceCategory || (isOfficial ? 'official' : 'press'),
      date: today,
      detectedAt: best.publishedAt,
      title: best.title,
      summary: best.source.paywalled
        ? 'Contenu soumis à abonnement : seul le titre public est repris sans aucune extrapolation (Garde-fou B).'
        : best.description || 'Extrait verbatim non disponible dans le flux RSS — consulter le lien source vérifié.',
      excerptProof: `« ${best.title} »`,
      targetCompany: isOfficial
        ? `Bulletin officiel ${best.source.name}`
        : `Fait OSINT (${best.source.name}) — entité à confirmer`,
      sirene: {
        siret: 'Non qualifié — vérification Sirene requise',
        siren: 'Non qualifié',
        denomination: isOfficial
          ? `BULLETIN OFFICIEL ${best.source.name.toUpperCase()}`
          : 'Entité à identifier manuellement',
        nafCode: 'Non qualifié',
        nafLabel: 'Secteur à confirmer via Sirene/INSEE',
        filiereStrategique: isOfficial
          ? 'Cybersécurité & Bulletins officiels (CERT-FR / CISA / ENISA)'
          : 'Veille OSINT à qualifier',
        adressePostale: geoMatch
          ? `${geoMatch.commune} (${geoMatch.departmentCode}) — localisation auto geo.api.gouv.fr à confirmer`
          : 'Non communiquée dans le flux RSS — à vérifier via source primaire',
        commune: geoMatch ? geoMatch.commune : 'Non précisée',
        codePostal: '',
        contactPublic: 'Non communiqué en source ouverte',
        homonymyWarning: !isOfficial,
        homonymyNote: !isOfficial
          ? 'Fiche collectée automatiquement depuis un flux RSS : confirmer la personne morale et le SIRET avant toute diffusion.'
          : undefined
      },
      location: {
        lat: geoMatch ? geoMatch.lat : best.source.tier === 4 ? 50.85 : 46.6,
        lng: geoMatch ? geoMatch.lng : best.source.tier === 4 ? 4.35 : 2.35,
        departmentCode: geoMatch ? geoMatch.departmentCode : best.source.tier === 4 ? 'EU-INT' : '75',
        departmentName: geoMatch
          ? `${geoMatch.commune} (${geoMatch.departmentCode} — auto à confirmer)`
          : best.source.tier === 4
          ? 'Union européenne'
          : 'France (à localiser)',
        regionCode: best.source.tier === 4 ? 'EU' : 'IDF',
        regionName: best.source.tier === 4 ? 'Union européenne' : 'France',
        countryCode: best.source.tier === 4 ? 'EU' : 'FR',
        countryName: best.source.tier === 4 ? 'Union européenne' : 'France'
      },
      threatType: classification.threatType,
      severity: isOfficial ? 'critique' : 'vigilance',
      sensitivityScore: isOfficial ? 85 : 72,
      sensitivityJustification: 'Alerte factuelle collectée automatiquement (filtrage strict mot entier).',
      modusOperandi: [classification.modus],
      normalizedConcepts: classification.concepts,
      suspectedActor: 'Non attribué (source ouverte à recouper)',
      suspectedOrigin: 'Indéterminé',
      reliability: isOfficial || secondaryMedia.length >= 1 ? 'CONFIRMÉ / OFFICIEL' : 'À RECOUPER',
      primarySource: {
        mediaName: best.source.name,
        url: best.url,
        publishedAt: best.publishedAt,
        isPaywalled: Boolean(best.source.paywalled),
        tier: best.source.tier
      },
      secondaryMedia
    });

    if (addedIncidents.length >= 15) break;
  }

  const mergedIncidents = [...addedIncidents, ...existingIncidents]
    .sort((a, b) => Date.parse(b.detectedAt || b.date) - Date.parse(a.detectedAt || a.date))
    .slice(0, 200);
  await fs.writeFile(path.join(DATA_DIR, 'rss-health.json'), JSON.stringify(healthList, null, 2));
  await fs.writeFile(existingIncidentsPath, JSON.stringify(mergedIncidents, null, 2));

  const trendsPath = path.join(DATA_DIR, 'trends.json');
  const trends = JSON.parse(await fs.readFile(trendsPath, 'utf-8'));
  trends.lastDailyPass = new Date().toISOString();
  trends.generatedAt = new Date().toISOString();
  await fs.writeFile(trendsPath, JSON.stringify(trends, null, 2));

  const activeFeeds = healthList.filter((h) => h.status === 'active' && h.reconnectState !== 'fallback_active').length;
  const fallbackFeeds = healthList.filter((h) => h.reconnectState === 'fallback_active').length;
  const scheduledFeeds = healthList.filter((h) => h.reconnectState === 'scheduled').length;
  const deferredFeeds = healthList.filter((h) => h.reconnectState === 'deferred_next_day').length;
  console.log(
    `[Noctua IE] Passe terminée : ${activeFeeds} directs actifs, ${fallbackFeeds} en repli Google News, ${scheduledFeeds} en reconnexion (+2h), ${deferredFeeds} reportés au lendemain, ${addedIncidents.length} nouvelle(s) fiche(s).`
  );
}

main().catch((err) => {
  console.error('[Noctua IE] Erreur passe quotidienne:', err);
  process.exit(1);
});
