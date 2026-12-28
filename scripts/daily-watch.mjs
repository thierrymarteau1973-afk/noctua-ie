import fs from 'node:fs/promises';
import path from 'node:path';
import { RSS_SOURCES, RELEVANT_KEYWORDS } from './rss-sources.mjs';

const DATA_DIR = path.resolve(process.cwd(), 'public', 'data');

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
    if (title && linkTag) {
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

function isRelevantArticle(item) {
  const blob = `${item.title} ${item.description}`.toLowerCase();
  return RELEVANT_KEYWORDS.some((kw) => blob.includes(kw));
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

async function fetchFeed(source) {
  const start = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(source.url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'NoctuaIE-OSINT-Bot/1.0 (+https://github.com)' }
    });
    clearTimeout(timer);
    const latencyMs = Date.now() - start;
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const xml = await res.text();
    const items = parseRssItems(xml);
    const lastCollectedAt = items[0]?.publishedAt || new Date().toISOString();

    return {
      health: {
        id: source.id,
        name: source.name,
        tier: source.tier,
        tierLabel: source.tierLabel,
        url: source.url,
        language: source.language,
        status: 'active',
        lastCollectedAt,
        articles24h: items.length,
        latencyMs
      },
      relevantItems: items.filter(isRelevantArticle).map((it) => ({ ...it, source }))
    };
  } catch (err) {
    clearTimeout(timer);
    return {
      health: {
        id: source.id,
        name: source.name,
        tier: source.tier,
        tierLabel: source.tierLabel,
        url: source.url,
        language: source.language,
        status: 'error',
        lastCollectedAt: new Date().toISOString(),
        articles24h: 0,
        latencyMs: Date.now() - start,
        errorMessage: `Collecte indisponible (${err.message})`
      },
      relevantItems: []
    };
  }
}

async function main() {
  console.log('[Noctua IE] Démarrage de la passe quotidienne OSINT (27 flux RSS + CERT-FR)...');
  const results = await Promise.all(RSS_SOURCES.map(fetchFeed));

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
  const existingIncidents = JSON.parse(await fs.readFile(existingIncidentsPath, 'utf-8'));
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
    const isCert = best.source.id === 'rss-certfr';
    const geoMatch =
      best.source.tier !== 4 ? await geocodeFrenchText(`${best.title} ${best.description}`) : null;

    addedIncidents.push({
      id: `INC-RSS-${Date.now()}-${addedIncidents.length + 1}`,
      dataOrigin: 'VERIFIED_OSINT',
      date: today,
      detectedAt: best.publishedAt,
      title: best.title,
      summary: best.source.paywalled
        ? 'Contenu soumis à abonnement : seul le titre public est repris sans aucune extrapolation (Garde-fou B).'
        : best.description || 'Extrait verbatim non disponible dans le flux RSS — consulter le lien source vérifié.',
      excerptProof: `« ${best.title} »`,
      targetCompany: isCert ? 'Bulletin officiel CERT-FR (cibles multiples)' : `Fait OSINT (${best.source.name}) — entité à confirmer`,
      sirene: {
        siret: 'Non qualifié — vérification Sirene requise',
        siren: 'Non qualifié',
        denomination: isCert ? 'BULLETIN OFFICIEL CERT-FR' : 'Entité à identifier manuellement',
        nafCode: 'Non qualifié',
        nafLabel: 'Secteur à confirmer via Sirene/INSEE',
        filiereStrategique: isCert ? 'Cybersécurité & Entreprises (CERT-FR)' : 'Veille OSINT à qualifier',
        adressePostale: geoMatch
          ? `${geoMatch.commune} (${geoMatch.departmentCode}) — localisation auto geo.api.gouv.fr à confirmer`
          : 'Non communiquée dans le flux RSS — à vérifier via source primaire',
        commune: geoMatch ? geoMatch.commune : 'Non précisée',
        codePostal: '',
        contactPublic: 'Non communiqué en source ouverte',
        homonymyWarning: !isCert,
        homonymyNote: !isCert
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
      threatType: best.title.toLowerCase().includes('drone')
        ? 'Survol drone / Intrusion site'
        : 'Rançongiciel / Cyberattaque',
      severity: isCert ? 'critique' : 'vigilance',
      sensitivityScore: isCert ? 85 : 70,
      sensitivityJustification: 'Alerte détectée automatiquement par la passe quotidienne RSS.',
      modusOperandi: [isCert ? 'Alerte vulnérabilité / CERT-FR' : 'Signal média OSINT à qualifier'],
      normalizedConcepts: best.title.toLowerCase().includes('drone')
        ? ['uav_drone']
        : ['ransomware', 'vulnerability_exploit'],
      suspectedActor: 'Non attribué (source ouverte à recouper)',
      suspectedOrigin: 'Indéterminé',
      reliability: isCert || secondaryMedia.length >= 1 ? 'CONFIRMÉ / OFFICIEL' : 'À RECOUPER',
      primarySource: {
        mediaName: best.source.name,
        url: best.url,
        publishedAt: best.publishedAt,
        isPaywalled: Boolean(best.source.paywalled),
        tier: best.source.tier
      },
      secondaryMedia
    });

    if (addedIncidents.length >= 8) break;
  }

  const mergedIncidents = [...addedIncidents, ...existingIncidents].slice(0, 60);
  await fs.writeFile(path.join(DATA_DIR, 'rss-health.json'), JSON.stringify(healthList, null, 2));
  await fs.writeFile(existingIncidentsPath, JSON.stringify(mergedIncidents, null, 2));

  const trendsPath = path.join(DATA_DIR, 'trends.json');
  const trends = JSON.parse(await fs.readFile(trendsPath, 'utf-8'));
  trends.lastDailyPass = new Date().toISOString();
  trends.generatedAt = new Date().toISOString();
  await fs.writeFile(trendsPath, JSON.stringify(trends, null, 2));

  const activeFeeds = healthList.filter((h) => h.status === 'active').length;
  console.log(
    `[Noctua IE] Passe quotidienne terminée : ${activeFeeds}/${healthList.length} flux actifs, ${addedIncidents.length} nouvelle(s) fiche(s).`
  );
}

main().catch((err) => {
  console.error('[Noctua IE] Erreur passe quotidienne:', err);
  process.exit(1);
});
