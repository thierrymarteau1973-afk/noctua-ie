import {
  AdHocQuery,
  CorrelationMatch,
  CorrelationStrength,
  Dossier,
  DossierAlert,
  Incident,
  TerritorySelection
} from '../types';
import { getConceptLabelFr, normalizeTextToConcepts } from '../data/bilingualLexicon';
import { INTERFERENCE_OPTIONS } from '../data/interferenceSources';
import { extractFactualEntities } from './entityCorrelationService';

function normalizeStr(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function filterIncidentsByTerritory(
  incidents: Incident[],
  territory: TerritorySelection
): Incident[] {
  switch (territory.level) {
    case 'eu':
      return incidents;
    case 'national':
      return incidents.filter((inc) => inc.location.countryCode === 'FR');
    case 'region':
      return incidents.filter((inc) => inc.location.regionCode === territory.code);
    case 'department':
      return incidents.filter((inc) => inc.location.departmentCode === territory.code);
    default:
      return incidents;
  }
}

function classifyStrength(score: number): CorrelationStrength {
  if (score >= 3) return 'RATTACHEMENT FORT';
  if (score === 2) return 'RATTACHEMENT PROBABLE';
  return 'SIGNAL FAIBLE / À SURVEILLER';
}

function daysBetween(dateA: string, dateB: string): number {
  const a = new Date(dateA).getTime();
  const b = new Date(dateB).getTime();
  return Math.abs(a - b) / (1000 * 60 * 60 * 24);
}

function isCrossBorderClose(a: Incident, b: Incident): boolean {
  const dLat = a.location.lat - b.location.lat;
  const dLng = a.location.lng - b.location.lng;
  const approxKm = Math.hypot(dLat * 111, dLng * 80);
  return approxKm <= 220;
}

export function correlateIncident(
  source: Incident,
  allIncidents: Incident[]
): CorrelationMatch[] {
  const srcEntities = extractFactualEntities(source);
  const srcNafPrefix = /^\d{2}/.test(source.sirene.nafCode) ? source.sirene.nafCode.slice(0, 2) : '';
  const srcConcepts = new Set([
    ...source.normalizedConcepts,
    ...normalizeTextToConcepts(`${source.title} ${source.modusOperandi.join(' ')}`)
  ]);
  const srcActorNorm = normalizeStr(source.suspectedActor);
  const genericActor =
    srcActorNorm.includes('non identifi') ||
    srcActorNorm.includes('non attribu') ||
    srcActorNorm.includes('inconnu') ||
    srcActorNorm.includes('opportuniste');

  const results: CorrelationMatch[] = [];

  for (const candidate of allIncidents) {
    if (candidate.id === source.id) continue;

    const reasons: string[] = [];
    const candEntities = extractFactualEntities(candidate);

    const sharedCves = srcEntities.cves.filter((c) => candEntities.cves.includes(c));
    const sharedOrgs = srcEntities.organizations.filter(
      (o) =>
        o !== 'CERT-FR / ANSSI' &&
        o !== 'CISA' &&
        o !== 'ENISA' &&
        candEntities.organizations.includes(o)
    );
    const sharedGroups = srcEntities.cyberGroups.filter((g) =>
      candEntities.cyberGroups.includes(g)
    );
    const sharedAssets = srcEntities.assets.filter((a) => candEntities.assets.includes(a));

    // 1. Critère NAF / Filière stratégique ou Entité / Organisme commun factuel
    const candNafPrefix = /^\d{2}/.test(candidate.sirene.nafCode)
      ? candidate.sirene.nafCode.slice(0, 2)
      : '';
    const sameNaf =
      (srcNafPrefix.length === 2 && srcNafPrefix === candNafPrefix) ||
      sharedOrgs.length > 0;

    if (sameNaf) {
      reasons.push(
        sharedOrgs.length > 0
          ? `Entité / organisme commun cité dans les sources : ${sharedOrgs.join(', ')}`
          : `Filière / NAF concordant (${candidate.sirene.nafCode} — ${candidate.sirene.filiereStrategique})`
      );
    }

    // 2. Critère Mode opératoire / CVE / Actif (normalisation multilingue FR/EN incluse)
    const candConcepts = new Set([
      ...candidate.normalizedConcepts,
      ...normalizeTextToConcepts(`${candidate.title} ${candidate.modusOperandi.join(' ')}`)
    ]);
    const sharedConcepts = Array.from(srcConcepts).filter(
      (c) =>
        candConcepts.has(c) &&
        !['aerospace_defense', 'energy_oiv', 'health_biotech', 'agro_food'].includes(c)
    );
    const sameThreat = candidate.threatType === source.threatType;
    const modusMatch =
      sharedCves.length > 0 || sharedAssets.length > 0 || sharedConcepts.length > 0 || sameThreat;

    if (modusMatch) {
      if (sharedCves.length > 0) {
        reasons.push(`Faille technique CVE identique : ${sharedCves.join(', ')}`);
      } else if (sharedAssets.length > 0) {
        reasons.push(`Actif / cible technique similaire : ${sharedAssets.join(', ')}`);
      } else {
        const labels = sharedConcepts.map(getConceptLabelFr);
        reasons.push(
          labels.length > 0
            ? `Mode opératoire concordant (FR/EN) : ${labels.join(', ')}`
            : `Catégorie de menace identique : ${candidate.threatType}`
        );
      }
    }

    // 3. Critère Acteur / Groupe cyber / Campagne suspectée (règle D : formulation prudente)
    const candActorNorm = normalizeStr(candidate.suspectedActor);
    const sameCampaign = Boolean(source.campaignTag && source.campaignTag === candidate.campaignTag);
    const sameSpecificActor =
      !genericActor &&
      candActorNorm.length > 8 &&
      (candActorNorm.includes(srcActorNorm.slice(0, 18)) ||
        srcActorNorm.includes(candActorNorm.slice(0, 18)));
    const actorMatch = sameCampaign || sameSpecificActor || sharedGroups.length > 0;

    if (actorMatch) {
      reasons.push(
        sharedGroups.length > 0
          ? `Groupe cyber cité dans les deux sources : ${sharedGroups.join(', ')} (à recouper)`
          : sameCampaign
          ? `Concordance technique de campagne observée (${source.campaignTag}, à recouper)`
          : `Hypothèse d'acteur convergente (${candidate.suspectedActor})`
      );
    }

    // 4. Critère Zone géographique / Temporalité rapprochée
    const deltaDays = daysBetween(source.date, candidate.date);
    const sameGeo =
      candidate.location.departmentCode === source.location.departmentCode ||
      (candidate.location.regionCode === source.location.regionCode &&
        candidate.location.regionCode !== 'EU') ||
      isCrossBorderClose(source, candidate);
    const geoTemporalMatch = (sameGeo && deltaDays <= 21) || deltaDays <= 5;

    if (geoTemporalMatch) {
      const geoDetail = sameGeo
        ? `proximité géographique (${candidate.location.departmentName})`
        : `fenêtre temporelle resserrée (${Math.round(deltaDays)} j)`;
      reasons.push(`Concordance spatio-temporelle : ${geoDetail} (écart ${Math.round(deltaDays)} j)`);
    }

    const score =
      (sameNaf ? 1 : 0) +
      (modusMatch ? 1 : 0) +
      (actorMatch ? 1 : 0) +
      (geoTemporalMatch ? 1 : 0);

    if (score >= 1) {
      results.push({
        incident: candidate,
        score,
        strength: classifyStrength(score),
        matchedCriteria: {
          naf: sameNaf,
          modusOperandi: modusMatch,
          actor: actorMatch,
          geoTemporal: geoTemporalMatch
        },
        reasons
      });
    }
  }

  return results.sort((a, b) => b.score - a.score || b.incident.sensitivityScore - a.incident.sensitivityScore);
}

export function correlateAdHocQuery(
  query: AdHocQuery,
  allIncidents: Incident[]
): CorrelationMatch[] {
  const interferenceOpt = INTERFERENCE_OPTIONS.find((o) => o.id === query.interferenceCategory);
  const interferenceKeywords = interferenceOpt?.matchKeywords ?? [];

  // Filtrage strict par plage calendaire (Date début / Date fin) si renseignée
  const dateFilteredIncidents = allIncidents.filter((inc) => {
    if (query.dateFrom && inc.date < query.dateFrom) return false;
    if (query.dateTo && inc.date > query.dateTo) return false;
    return true;
  });

  const combinedText = [
    query.titleOrCompany,
    query.nafOrSector,
    query.modusOperandi,
    query.suspectedActor,
    interferenceOpt && interferenceOpt.id !== 'ALL' ? interferenceOpt.label : '',
    query.geoZone,
    query.freeNotes
  ].join(' ');

  const queryConcepts = new Set(normalizeTextToConcepts(combinedText));
  const nafQuery = normalizeStr(query.nafOrSector);
  const modusQuery = normalizeStr(query.modusOperandi);
  const actorQuery = normalizeStr(query.suspectedActor);
  const geoQuery = normalizeStr(query.geoZone);
  const freeNorm = normalizeStr(combinedText);

  const results: CorrelationMatch[] = [];

  for (const inc of dateFilteredIncidents) {
    const reasons: string[] = [];

    // 1. NAF / Secteur
    const incNafBlob = normalizeStr(
      `${inc.sirene.nafCode} ${inc.sirene.nafLabel} ${inc.sirene.filiereStrategique} ${inc.targetCompany}`
    );
    const sectorConcepts = ['aerospace_defense', 'energy_oiv', 'health_biotech', 'agro_food'];
    const sharedSectorConcept = sectorConcepts.some(
      (sc) => queryConcepts.has(sc) && inc.normalizedConcepts.includes(sc)
    );
    const nafMatch =
      sharedSectorConcept ||
      (nafQuery.length >= 2 &&
        nafQuery
          .split(/[\s,;/-]+/)
          .filter((w) => w.length >= 2)
          .some((tok) => incNafBlob.includes(tok)));

    if (nafMatch) {
      reasons.push(`Filière / NAF compatible (${inc.sirene.nafCode} — ${inc.sirene.filiereStrategique})`);
    }

    // 2. Mode opératoire (FR/EN)
    const incModusBlob = normalizeStr(
      `${inc.threatType} ${inc.modusOperandi.join(' ')} ${inc.title} ${inc.summary}`
    );
    const sharedThreatConcepts = Array.from(queryConcepts).filter(
      (c) => !sectorConcepts.includes(c) && inc.normalizedConcepts.includes(c)
    );
    const modusTokens = modusQuery.split(/[\s,;/-]+/).filter((w) => w.length >= 4);
    const modusMatch =
      sharedThreatConcepts.length > 0 ||
      modusTokens.some((tok) => incModusBlob.includes(tok));

    if (modusMatch) {
      const labels = sharedThreatConcepts.map(getConceptLabelFr);
      reasons.push(
        labels.length > 0
          ? `Mode opératoire aligné FR/EN : ${labels.join(', ')}`
          : `Concordance mode opératoire : ${inc.threatType}`
      );
    }

    // 3. Acteur / Pays ou Mouvance (menu déroulant Ingérence inclus)
    const incActorBlob = normalizeStr(
      `${inc.suspectedActor} ${inc.suspectedOrigin} ${inc.campaignTag ?? ''} ${inc.title} ${inc.summary} ${inc.modusOperandi.join(' ')}`
    );
    const actorTokens = actorQuery.split(/[\s,;/-]+/).filter((w) => w.length >= 3);
    const interferenceMatch =
      interferenceKeywords.length > 0 &&
      interferenceKeywords.some((kw) => incActorBlob.includes(normalizeStr(kw)));
    const actorMatch = interferenceMatch || actorTokens.some((tok) => incActorBlob.includes(tok));
    if (actorMatch) {
      reasons.push(
        interferenceMatch && interferenceOpt
          ? `Concordance thématique « ${interferenceOpt.label} » (à recouper)`
          : `Concordance d'indice acteur/origine : ${inc.suspectedActor}`
      );
    }

    // 4. Zone géographique
    const incGeoBlob = normalizeStr(
      `${inc.location.departmentCode} ${inc.location.departmentName} ${inc.location.regionName} ${inc.location.countryName} ${inc.sirene.commune}`
    );
    const geoTokens = geoQuery.split(/[\s,;/-]+/).filter((w) => w.length >= 2);
    const geoMatch =
      geoTokens.some((tok) => incGeoBlob.includes(tok)) ||
      (freeNorm.includes('ue') && inc.location.regionCode === 'EU');
    if (geoMatch) {
      reasons.push(`Périmètre géographique concordant (${inc.location.departmentName})`);
    }

    const score =
      (nafMatch ? 1 : 0) +
      (modusMatch ? 1 : 0) +
      (actorMatch ? 1 : 0) +
      (geoMatch ? 1 : 0);

    if (score >= 1) {
      results.push({
        incident: inc,
        score,
        strength: classifyStrength(score),
        matchedCriteria: {
          naf: nafMatch,
          modusOperandi: modusMatch,
          actor: actorMatch,
          geoTemporal: geoMatch
        },
        reasons
      });
    }
  }

  return results.sort((a, b) => b.score - a.score || b.incident.sensitivityScore - a.incident.sensitivityScore);
}

export function computeDossierAlerts(
  dossiers: Dossier[],
  allIncidents: Incident[]
): DossierAlert[] {
  const alerts: DossierAlert[] = [];

  for (const dossier of dossiers) {
    const query: AdHocQuery = {
      titleOrCompany: dossier.name,
      nafOrSector: dossier.criteria.nafPrefixes.join(' '),
      modusOperandi: dossier.criteria.modusOperandi.join(' '),
      suspectedActor: dossier.criteria.suspectedActors.join(' '),
      geoZone: dossier.territory.level === 'eu' ? 'UE France' : dossier.territory.label,
      freeNotes: dossier.criteria.keywords.join(' ')
    };

    const matches = correlateAdHocQuery(query, allIncidents);
    for (const m of matches) {
      if (m.score < 2) continue;
      if (dossier.incidentIds.includes(m.incident.id)) continue;
      if (dossier.dismissedIncidentIds.includes(m.incident.id)) continue;

      alerts.push({
        id: `${dossier.id}::${m.incident.id}`,
        dossierId: dossier.id,
        dossierName: dossier.name,
        incident: m.incident,
        match: m
      });
    }
  }

  return alerts.sort((a, b) => b.match.score - a.match.score);
}

export function getFlashMatinal(
  incidents: Incident[],
  territory: TerritorySelection
): { items: Incident[]; isStrict24h: boolean } {
  const scoped = filterIncidentsByTerritory(incidents, territory).sort(
    (a, b) =>
      new Date(b.detectedAt).getTime() - new Date(a.detectedAt).getTime() ||
      b.sensitivityScore - a.sensitivityScore
  );

  // Référence sur le dernier incident de la base (ou maintenant) pour rester cohérent en mode démo & prod
  const latestTs = incidents.reduce(
    (max, inc) => Math.max(max, new Date(inc.detectedAt).getTime()),
    0
  );
  const cutoff24h = latestTs - 36 * 60 * 60 * 1000;

  const recent = scoped.filter((inc) => new Date(inc.detectedAt).getTime() >= cutoff24h);
  if (recent.length >= 1) {
    return { items: recent.slice(0, 3), isStrict24h: true };
  }
  return { items: scoped.slice(0, 3), isStrict24h: false };
}
