import { Incident } from '../types';
import { getIncidentTimestamp } from './customWatchService';

export interface ExtractedEntities {
  cves: string[];
  organizations: string[];
  cyberGroups: string[];
  assets: string[];
}

export interface SerialCluster {
  id: string;
  anchorType: 'CVE' | 'Entité / Organisme' | 'Groupe cyber' | 'Actif & Menace';
  anchorValue: string;
  incidents: Incident[];
  dateRangeLabel: string;
  spanDays: number;
  explanation: string;
}

export interface MatrixComparisonSummary {
  incidents: Incident[];
  sharedCves: string[];
  sharedOrganizations: string[];
  sharedCyberGroups: string[];
  sharedAssets: string[];
  sharedThreatTypes: string[];
  sharedNafPrefixes: string[];
  spanDays: number;
  maxDistanceKm: number | null;
  convergenceScore: number; // 0..100 purement factuel
  convergenceLabel: 'CONVERGENCE FORTE' | 'CONVERGENCE PROBABLE' | 'SIGNAL FAIBLE';
  factualNotes: string[];
}

const KNOWN_ORGS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\b(bercy|dgfip|finances publiques|fisc|imp[oô]ts)\b/i, label: 'Bercy / DGFiP' },
  { pattern: /\b(plan cadastral|cadastre)\b/i, label: 'Plan cadastral' },
  { pattern: /\b(amendes\.gouv|antai)\b/i, label: 'Amendes.gouv / ANTAI' },
  { pattern: /\bsuez\b/i, label: 'Suez' },
  { pattern: /\bagath[eé]o\b/i, label: 'Agathéo (Eau)' },
  { pattern: /\bairbus\b/i, label: 'Airbus' },
  { pattern: /\bdassault\b/i, label: 'Dassault' },
  { pattern: /\bsafran\b/i, label: 'Safran' },
  { pattern: /\bthales\b/i, label: 'Thales' },
  { pattern: /\bnaval group\b/i, label: 'Naval Group' },
  { pattern: /\bmbda\b/i, label: 'MBDA' },
  { pattern: /\btotalenergies?\b/i, label: 'TotalEnergies' },
  { pattern: /\b(edf|enedis|rte|grtgaz|engie)\b/i, label: 'Énergie FR (EDF/RTE/Engie)' },
  { pattern: /\bsncf\b/i, label: 'SNCF' },
  { pattern: /\b(h[oô]pital|chu|chru|ap-hp|clinique)\b/i, label: 'Établissement de santé' },
  { pattern: /\b(mairie|collectivit[eé]|d[eé]partement|r[eé]gion|pr[eé]fecture)\b/i, label: 'Collectivité / Administration' },
  { pattern: /\b(la poste|banque postale)\b/i, label: 'La Poste' },
  { pattern: /\b(orange|sfr|bouygues|free|ovh)\b/i, label: 'Opérateur Télécom / Cloud' },
  { pattern: /\b(cert-fr|anssi)\b/i, label: 'CERT-FR / ANSSI' },
  { pattern: /\bcisa\b/i, label: 'CISA' },
  { pattern: /\benisa\b/i, label: 'ENISA' }
];

const KNOWN_CYBER_GROUPS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\blockbit\b/i, label: 'LockBit' },
  { pattern: /\bqilin\b/i, label: 'Qilin' },
  { pattern: /\b(blackcat|alphv)\b/i, label: 'BlackCat / ALPHV' },
  { pattern: /\bcl0?p\b/i, label: 'Clop' },
  { pattern: /\bakira\b/i, label: 'Akira' },
  { pattern: /\bransomhub\b/i, label: 'RansomHub' },
  { pattern: /\bnoname057/i, label: 'NoName057(16)' },
  { pattern: /\b(apt28|fancy bear)\b/i, label: 'APT28' },
  { pattern: /\b(apt29|cozy bear)\b/i, label: 'APT29' },
  { pattern: /\bsandworm\b/i, label: 'Sandworm' },
  { pattern: /\blazarus\b/i, label: 'Lazarus' },
  { pattern: /\b(volt typhoon|salt typhoon)\b/i, label: 'Typhoon (APT)' },
  { pattern: /\bshinyhunters\b/i, label: 'ShinyHunters' },
  { pattern: /\bdragonforce\b/i, label: 'DragonForce' }
];

const KNOWN_ASSETS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bvpn\b/i, label: 'VPN périmétrique' },
  { pattern: /\berp\b/i, label: 'ERP / Gestion' },
  { pattern: /\b(vol de donn[eé]es|fuite de donn[eé]es|exfiltration)\b/i, label: 'Vol / Fuite de données' },
  { pattern: /\b(ran[çc]ongiciel|ransomware)\b/i, label: 'Rançongiciel' },
  { pattern: /\b(drone|uav|survol)\b/i, label: 'Drone / Survol' },
  { pattern: /\b(eau|assainissement|station d['’]épuration)\b/i, label: 'Gestion de l’eau' },
  { pattern: /\b(fibre optique|c[aâ]ble sous-marin|pyl[oô]ne)\b/i, label: 'Infrastructure Télécom' },
  { pattern: /\b(seveso|nucl[eé]aire|centrale|poste [eé]lectrique)\b/i, label: 'Site OIV / Énergie' },
  { pattern: /\b(linux|ubuntu|debian|noyau|kernel)\b/i, label: 'Linux / Noyau' },
  { pattern: /\b(windows|microsoft|exchange|active directory)\b/i, label: 'Microsoft / Windows' },
  { pattern: /\b(fortinet|ivanti|cisco|palo alto|citrix|vmware)\b/i, label: 'Équipement réseau / Virt.' },
  { pattern: /\b(ics|scada|automate|industriel)\b/i, label: 'Système industriel (ICS/SCADA)' }
];

export function extractFactualEntities(incident: Incident): ExtractedEntities {
  const blob = [
    incident.title,
    incident.summary,
    incident.excerptProof,
    incident.targetCompany,
    incident.sirene?.denomination ?? '',
    incident.modusOperandi.join(' ')
  ].join(' ');

  const cves = Array.from(
    new Set((blob.match(/\bCVE-\d{4}-\d{4,7}\b/gi) || []).map((c) => c.toUpperCase()))
  );

  const organizations: string[] = [];
  for (const org of KNOWN_ORGS) {
    if (org.pattern.test(blob)) organizations.push(org.label);
  }
  // Inclure la dénomination Sirene officielle si l'analyste a qualifié la fiche
  if (
    incident.sirene?.siren &&
    /^\d{9}$/.test(incident.sirene.siren) &&
    incident.sirene.denomination &&
    !organizations.includes(incident.sirene.denomination)
  ) {
    organizations.unshift(incident.sirene.denomination);
  }

  const cyberGroups: string[] = [];
  for (const grp of KNOWN_CYBER_GROUPS) {
    if (grp.pattern.test(blob)) cyberGroups.push(grp.label);
  }

  const assets: string[] = [];
  for (const asset of KNOWN_ASSETS) {
    if (asset.pattern.test(blob)) assets.push(asset.label);
  }

  return {
    cves,
    organizations: Array.from(new Set(organizations)),
    cyberGroups: Array.from(new Set(cyberGroups)),
    assets: Array.from(new Set(assets))
  };
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function detectSerialClusters(
  incidents: Incident[],
  windowDays = 14
): SerialCluster[] {
  const buckets = new Map<
    string,
    { anchorType: SerialCluster['anchorType']; anchorValue: string; items: Incident[] }
  >();

  const addToBucket = (
    key: string,
    anchorType: SerialCluster['anchorType'],
    anchorValue: string,
    inc: Incident
  ) => {
    const existing = buckets.get(key) ?? { anchorType, anchorValue, items: [] };
    if (!existing.items.some((x) => x.id === inc.id)) {
      existing.items.push(inc);
    }
    buckets.set(key, existing);
  };

  for (const inc of incidents) {
    const ent = extractFactualEntities(inc);

    for (const cve of ent.cves) {
      addToBucket(`cve:${cve}`, 'CVE', cve, inc);
    }
    for (const grp of ent.cyberGroups) {
      addToBucket(`grp:${grp}`, 'Groupe cyber', grp, inc);
    }
    for (const org of ent.organizations) {
      // Éviter les regroupements purement "source officielle" trop larges (CERT-FR / CISA)
      if (org === 'CERT-FR / ANSSI' || org === 'CISA' || org === 'ENISA') continue;
      addToBucket(`org:${org}`, 'Entité / Organisme', org, inc);
    }
    for (const asset of ent.assets) {
      addToBucket(`asset:${asset}|${inc.threatType}`, 'Actif & Menace', `${asset} (${inc.threatType})`, inc);
    }
  }

  const clusters: SerialCluster[] = [];
  const windowMs = windowDays * 24 * 60 * 60 * 1000;

  for (const [key, bucket] of buckets.entries()) {
    if (bucket.items.length < 2) continue;

    // Filtrer sur les faits qui tombent dans la fenêtre temporelle choisie par rapport au plus récent du groupe
    const sorted = [...bucket.items].sort(
      (a, b) => getIncidentTimestamp(b) - getIncidentTimestamp(a)
    );
    const newestMs = getIncidentTimestamp(sorted[0]);
    const inWindow = sorted.filter((it) => newestMs - getIncidentTimestamp(it) <= windowMs);
    if (inWindow.length < 2) continue;

    const oldestMs = getIncidentTimestamp(inWindow[inWindow.length - 1]);
    const spanDays = Math.max(0, Math.round((newestMs - oldestMs) / (1000 * 60 * 60 * 24)));
    const firstDate = inWindow[inWindow.length - 1].date;
    const lastDate = inWindow[0].date;

    clusters.push({
      id: `cluster-${key}`,
      anchorType: bucket.anchorType,
      anchorValue: bucket.anchorValue,
      incidents: inWindow,
      dateRangeLabel: firstDate === lastDate ? lastDate : `${firstDate} → ${lastDate}`,
      spanDays,
      explanation: `${inWindow.length} fait(s) partagent le point factuel « ${bucket.anchorValue} » sur ${
        spanDays === 0 ? 'la même journée' : `${spanDays} jour(s)`
      }.`
    });
  }

  // Trier par pertinence : CVE / Groupe cyber / Entité d'abord, puis nombre d'incidents
  const priorityWeight: Record<SerialCluster['anchorType'], number> = {
    CVE: 4,
    'Groupe cyber': 3,
    'Entité / Organisme': 2,
    'Actif & Menace': 1
  };

  return clusters
    .sort((a, b) => {
      const pDiff = priorityWeight[b.anchorType] - priorityWeight[a.anchorType];
      if (pDiff !== 0) return pDiff;
      return b.incidents.length - a.incidents.length;
    })
    .slice(0, 8);
}

function intersectLists(lists: string[][]): string[] {
  if (lists.length < 2) return [];
  const counts = new Map<string, number>();
  for (const list of lists) {
    for (const item of new Set(list)) {
      counts.set(item, (counts.get(item) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .map(([val]) => val);
}

export function compareIncidentsMatrix(selected: Incident[]): MatrixComparisonSummary {
  const entitiesList = selected.map(extractFactualEntities);
  const sharedCves = intersectLists(entitiesList.map((e) => e.cves));
  const sharedOrganizations = intersectLists(entitiesList.map((e) => e.organizations));
  const sharedCyberGroups = intersectLists(entitiesList.map((e) => e.cyberGroups));
  const sharedAssets = intersectLists(entitiesList.map((e) => e.assets));
  const sharedThreatTypes = intersectLists(selected.map((i) => [i.threatType]));
  const sharedNafPrefixes = intersectLists(
    selected.map((i) =>
      i.sirene?.nafCode && /^\d{2}/.test(i.sirene.nafCode) ? [i.sirene.nafCode.slice(0, 2)] : []
    )
  );

  const timestamps = selected.map(getIncidentTimestamp).filter((t) => t > 0);
  const spanDays =
    timestamps.length >= 2
      ? Math.round((Math.max(...timestamps) - Math.min(...timestamps)) / (1000 * 60 * 60 * 24))
      : 0;

  let maxDistanceKm: number | null = null;
  if (selected.length >= 2) {
    let maxD = 0;
    for (let i = 0; i < selected.length; i++) {
      for (let j = i + 1; j < selected.length; j++) {
        const d = haversineDistanceKm(
          selected[i].location.lat,
          selected[i].location.lng,
          selected[j].location.lat,
          selected[j].location.lng
        );
        if (d > maxD) maxD = d;
      }
    }
    maxDistanceKm = Math.round(maxD);
  }

  // Score factuel transparent et prudent (jamais d'attribution non prouvée)
  let score = 0;
  const factualNotes: string[] = [];

  if (sharedCves.length > 0) {
    score += 35;
    factualNotes.push(`Vulnérabilité(s) technique(s) identique(s) : ${sharedCves.join(', ')}.`);
  }
  if (sharedCyberGroups.length > 0) {
    score += 30;
    factualNotes.push(`Même groupe cyber cité dans les sources : ${sharedCyberGroups.join(', ')}.`);
  }
  if (sharedOrganizations.length > 0) {
    score += 25;
    factualNotes.push(`Organisme / cible commune mentionnée : ${sharedOrganizations.join(', ')}.`);
  }
  if (sharedAssets.length > 0) {
    score += 20;
    factualNotes.push(`Actif / mode opératoire commun : ${sharedAssets.join(', ')}.`);
  }
  if (sharedNafPrefixes.length > 0) {
    score += 15;
    factualNotes.push(`Filière NAF concordante (division ${sharedNafPrefixes.join(', ')}).`);
  }
  if (sharedThreatTypes.length > 0) {
    score += 10;
    factualNotes.push(`Catégorie de menace identique : ${sharedThreatTypes.join(', ')}.`);
  }
  if (spanDays <= 7 && selected.length >= 2) {
    score += 15;
    factualNotes.push(`Fenêtre temporelle resserrée : écart de ${spanDays} jour(s).`);
  } else if (spanDays <= 21 && selected.length >= 2) {
    score += 8;
    factualNotes.push(`Fenêtre temporelle rapprochée : écart de ${spanDays} jour(s).`);
  }
  if (maxDistanceKm !== null && maxDistanceKm <= 150) {
    score += 10;
    factualNotes.push(`Proximité géographique observée (distance max. ~${maxDistanceKm} km).`);
  }

  const boundedScore = Math.min(100, score);
  const convergenceLabel: MatrixComparisonSummary['convergenceLabel'] =
    boundedScore >= 55
      ? 'CONVERGENCE FORTE'
      : boundedScore >= 30
      ? 'CONVERGENCE PROBABLE'
      : 'SIGNAL FAIBLE';

  if (factualNotes.length === 0) {
    factualNotes.push(
      'Aucune concordance technique ou sectorielle directe relevée automatiquement : vérification manuelle des articles sources recommandée.'
    );
  }

  return {
    incidents: selected,
    sharedCves,
    sharedOrganizations,
    sharedCyberGroups,
    sharedAssets,
    sharedThreatTypes,
    sharedNafPrefixes,
    spanDays,
    maxDistanceKm,
    convergenceScore: boundedScore,
    convergenceLabel,
    factualNotes
  };
}
