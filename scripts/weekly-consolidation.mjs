import fs from 'node:fs/promises';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), 'public', 'data');

async function queryGdeltEu() {
  const query = encodeURIComponent(
    '(ransomware OR espionage OR sabotage OR "drone overflight" OR "supply chain attack") (aerospace OR defense OR energy OR nuclear OR semiconductor) (France OR Germany OR Spain OR Belgium OR Italy)'
  );
  const url = `https://api.gdeltproject.org/api/v2/doc/doc?query=${query}&mode=artlist&maxrecords=10&format=json&timespan=7d`;

  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'NoctuaIE-OSINT-Bot/1.0' } });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.articles) ? data.articles : [];
  } catch {
    return [];
  }
}

async function enrichSireneIfFrench(incident) {
  if (incident.location?.countryCode !== 'FR') return incident;
  if (incident.sirene?.siret && !incident.sirene.siret.includes('À qualifier')) return incident;

  try {
    const q = encodeURIComponent(incident.targetCompany);
    const res = await fetch(
      `https://recherche-entreprises.api.gouv.fr/search?q=${q}&per_page=3`
    );
    if (!res.ok) return incident;
    const data = await res.json();
    const results = Array.isArray(data?.results) ? data.results : [];
    if (results.length === 0) return incident;

    const best = results[0];
    const siege = best.siege || {};
    return {
      ...incident,
      sirene: {
        ...incident.sirene,
        siren: best.siren || incident.sirene.siren,
        siret: siege.siret || incident.sirene.siret,
        denomination: best.nom_complet || incident.sirene.denomination,
        nafCode: best.activite_principale || incident.sirene.nafCode,
        adressePostale: siege.adresse || incident.sirene.adressePostale,
        homonymyWarning: results.length > 1,
        homonymyNote:
          results.length > 1
            ? `${results.length} établissements candidats dans Sirene/INSEE : confirmation manuelle requise.`
            : undefined
      }
    };
  } catch {
    return incident;
  }
}

async function main() {
  console.log('[Noctua IE] Démarrage de la passe hebdomadaire (GDELT UE + Sirene INSEE + Tendances)...');

  const incidentsPath = path.join(DATA_DIR, 'incidents.json');
  const trendsPath = path.join(DATA_DIR, 'trends.json');

  const incidents = JSON.parse(await fs.readFile(incidentsPath, 'utf-8'));
  const trends = JSON.parse(await fs.readFile(trendsPath, 'utf-8'));

  // 1. Interrogation GDELT internationale / UE
  const gdeltArticles = await queryGdeltEu();
  const knownUrls = new Set(incidents.map((i) => i.primarySource?.url));
  let gdeltAdded = 0;

  for (const art of gdeltArticles) {
    if (!art.url || !art.title || knownUrls.has(art.url)) continue;
    let verifiedUrl = '';
    try {
      const parsed = new URL(art.url.trim());
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue;
      verifiedUrl = parsed.href;
    } catch {
      continue;
    }
    knownUrls.add(verifiedUrl);
    const pubDate = new Date().toISOString().slice(0, 10);

    incidents.unshift({
      id: `INC-GDELT-${Date.now()}-${gdeltAdded + 1}`,
      dataOrigin: 'VERIFIED_OSINT',
      date: pubDate,
      detectedAt: new Date().toISOString(),
      title: art.title,
      summary: `Dépêche internationale sourcée via GDELT (${art.domain || 'média externe'}). Aucune extrapolation ajoutée : consulter directement l'article vérifié.`,
      excerptProof: `« ${art.title} »`,
      targetCompany: `Dépêche ${art.sourcecountry || 'UE'} — entité à confirmer`,
      sirene: {
        siret: 'Non qualifié (Entité étrangère / GDELT)',
        siren: 'Non qualifié',
        denomination: 'Entité à confirmer depuis l’article source',
        nafCode: 'Non qualifié',
        nafLabel: 'Secteur à confirmer manuellement (aucune déduction automatique)',
        filiereStrategique: 'Veille européenne GDELT (à qualifier)',
        adressePostale: `${art.sourcecountry || 'Union européenne'} — localisation précise à vérifier dans l’article`,
        commune: art.sourcecountry || 'UE',
        codePostal: '',
        contactPublic: 'Non communiqué en source ouverte',
        homonymyWarning: true,
        homonymyNote: 'Signal GDELT brut : vérifier la société cible et le pays dans l’article source avant diffusion.'
      },
      location: {
        lat: 50.11,
        lng: 8.68,
        departmentCode: 'EU-GDELT',
        departmentName: `${art.sourcecountry || 'Union européenne'} (GDELT)`,
        regionCode: 'EU',
        regionName: 'Union européenne',
        countryCode: 'EU',
        countryName: art.sourcecountry || 'Union européenne'
      },
      threatType: 'Rançongiciel / Cyberattaque',
      severity: 'vigilance',
      sensitivityScore: 78,
      sensitivityJustification: 'Consolidation hebdomadaire GDELT sur les filières stratégiques européennes.',
      modusOperandi: ['Signal GDELT UE (normalisation FR/EN)'],
      normalizedConcepts: ['ransomware', 'supply_chain'],
      suspectedActor: 'Non attribué (consolidation GDELT)',
      suspectedOrigin: 'Indéterminé',
      reliability: 'À RECOUPER',
      primarySource: {
        mediaName: art.domain || 'GDELT Europe',
        url: verifiedUrl,
        publishedAt: new Date().toISOString(),
        isPaywalled: false,
        tier: 4
      },
      secondaryMedia: []
    });

    gdeltAdded++;
    if (gdeltAdded >= 3) break;
  }

  // 2. Enrichissement Sirene/INSEE pour les fiches françaises non encore qualifiées
  const enriched = [];
  for (const inc of incidents.slice(0, 60)) {
    enriched.push(await enrichSireneIfFrench(inc));
  }

  // 3. Recalcul des tendances par NAF
  const nafCounts = new Map();
  for (const inc of enriched) {
    const key = inc.sirene?.nafCode || 'Autre';
    const cur = nafCounts.get(key) || {
      naf: key,
      label: inc.sirene?.nafLabel || 'Autres secteurs',
      count: 0,
      sumSens: 0
    };
    cur.count += 1;
    cur.sumSens += inc.sensitivityScore || 75;
    nafCounts.set(key, cur);
  }

  const nowIso = new Date().toISOString();
  trends.lastWeeklyPass = nowIso;
  trends.mapLastRefreshedAt = nowIso;
  trends.generatedAt = nowIso;
  trends.totalAnalyzedSources = (trends.totalAnalyzedSources || 600) + gdeltArticles.length;
  trends.topNafSectors = Array.from(nafCounts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
    .map((x) => ({
      naf: x.naf,
      label: x.label,
      count: x.count,
      avgSensitivity: Math.round(x.sumSens / x.count)
    }));

  await fs.writeFile(incidentsPath, JSON.stringify(enriched, null, 2));
  await fs.writeFile(trendsPath, JSON.stringify(trends, null, 2));

  console.log(
    `[Noctua IE] Consolidation hebdomadaire terminée : ${gdeltAdded} signal(aux) GDELT ajouté(s), ${enriched.length} fiches consolidées.`
  );
}

main().catch((err) => {
  console.error('[Noctua IE] Erreur passe hebdomadaire:', err);
  process.exit(1);
});
