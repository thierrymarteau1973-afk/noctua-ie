import { Incident, SeverityLevel, ThreatCategory } from '../types';
import { INTERFERENCE_OPTIONS } from './interferenceSources';
import { haversineDistanceKm } from '../services/entityCorrelationService';

export interface MultiCriteriaFilters {
  interferenceIds: string[]; // Multi-choix : ['ultra_gauche', 'iran', 'russie', ...]
  threatTypes: ThreatCategory[]; // Multi-choix : ['Survol drone / Intrusion site', ...]
  sectorIds: string[]; // Multi-choix : ['defense_aero', 'naval', 'energie_oiv', ...]
  severities: SeverityLevel[]; // Multi-choix : ['critique', 'vigilance', 'confirme']
  confirmedOnly: boolean;
  highSensitivityOnly: boolean; // >= 80/100
  realOsintOnly: boolean;
  dateFrom: string; // YYYY-MM-DD
  dateTo: string; // YYYY-MM-DD
  includeAllHistory?: boolean; // Si true, affiche aussi sur la carte les faits antérieurs au dernier dimanche 23h FR
  // Filtres de haute précision (Proposition 2)
  includeKeywords: string; // Mots-clés obligatoires (séparés par virgule)
  excludeKeywords: string; // Mots-clés à EXCLURE / SAUF (séparés par virgule)
  filterLogic: 'AND' | 'OR'; // Logique entre grandes catégories (ET strict vs OU large)
  customWatchedOnly: boolean; // Sources veillées (rouge) uniquement
  officialOnly: boolean; // Bulletins officiels CERT-FR / CISA / ENISA uniquement
  freeSourcesOnly: boolean; // Sources sans paywall uniquement
  radiusCenterLabel: string; // Ex. "Pau / Lacq (64)"
  radiusCenterLat: number | null;
  radiusCenterLng: number | null;
  radiusKm: number; // 0 = désactivé, sinon 20 / 50 / 100 / 200 km
}

export interface SavedFilterView {
  id: string;
  name: string;
  filters: MultiCriteriaFilters;
  createdAt: string;
}

export const STRATEGIC_GPS_PRESETS: Array<{ label: string; lat: number; lng: number }> = [
  { label: 'Pau / Lacq / Bordes (64)', lat: 43.3183, lng: -0.4914 },
  { label: 'Toulouse / Blagnac (31)', lat: 43.6291, lng: 1.3638 },
  { label: 'Bordeaux / Mérignac (33)', lat: 44.8378, lng: -0.5792 },
  { label: 'Brest / Lorient Naval (29/56)', lat: 48.3904, lng: -4.4861 },
  { label: 'Toulon / Base Navale (83)', lat: 43.1242, lng: 5.928 },
  { label: 'Paris / Saclay / Vélizy (75/91)', lat: 48.732, lng: 2.18 },
  { label: 'Lyon / Vallée Chimie (69)', lat: 45.704, lng: 4.852 },
  { label: 'Grenoble / Microélectronique (38)', lat: 45.1885, lng: 5.7245 },
  { label: 'Dunkerque / Gravelines (59)', lat: 51.015, lng: 2.25 },
  { label: 'Marseille / Fos-sur-Mer (13)', lat: 43.438, lng: 4.945 },
  { label: 'Nantes / Saint-Nazaire (44)', lat: 47.273, lng: -2.213 },
  { label: 'Strasbourg / Frontière DE (67)', lat: 48.5734, lng: 7.7521 }
];

export const EMPTY_MULTI_FILTERS: MultiCriteriaFilters = {
  interferenceIds: [],
  threatTypes: [],
  sectorIds: [],
  severities: [],
  confirmedOnly: false,
  highSensitivityOnly: false,
  realOsintOnly: false,
  dateFrom: '',
  dateTo: '',
  includeAllHistory: false,
  includeKeywords: '',
  excludeKeywords: '',
  filterLogic: 'AND',
  customWatchedOnly: false,
  officialOnly: false,
  freeSourcesOnly: false,
  radiusCenterLabel: '',
  radiusCenterLat: null,
  radiusCenterLng: null,
  radiusKm: 0
};

export interface StrategicSectorOption {
  id: string;
  label: string;
  keywords: string[];
}

export const STRATEGIC_SECTOR_OPTIONS: StrategicSectorOption[] = [
  {
    id: 'defense_aero',
    label: 'Industrie de la Défense & Aéronautique (BITD / 30.30Z / 26.51B)',
    keywords: ['30.30', '26.51', 'aeronautique', 'defense', 'bitd', 'dassault', 'airbus', 'safran', 'thales', 'mbda', 'optronique']
  },
  {
    id: 'naval_maritime',
    label: 'Naval, Portuaire & Sous-marin (33.15Z / 52.22Z)',
    keywords: ['33.15', '52.22', 'naval', 'portuaire', 'maritime', 'brest', 'toulon', 'anvers', 'sous-marin']
  },
  {
    id: 'energie_seveso',
    label: 'Énergie, Nucléaire & Chimie Seveso / OIV (20.14Z / 35.12Z)',
    keywords: ['20.14', '35.12', 'energie', 'seveso', 'oiv', 'electrique', 'chimie', 'hydrogene', 'lacq', 'gravelines', 'eau', 'suez']
  },
  {
    id: 'sante_biotech',
    label: 'Santé, Hôpitaux & Biotechnologies (21.20Z / 62.01Z)',
    keywords: ['21.20', '62.01', 'sante', 'biotech', 'pharmaceutique', 'hopitaux', 'hopital', 'chu', 'medical']
  },
  {
    id: 'agroalimentaire',
    label: 'Agroalimentaire & Chaîne du froid (10.51A)',
    keywords: ['10.51', 'agroalimentaire', 'lait', 'froid', 'alimentaire']
  },
  {
    id: 'spatial_telecoms',
    label: 'Spatial, Télécoms & Infrastructures Fibre (71.12B / CSG)',
    keywords: ['71.12', 'spatial', 'kourou', 'fibre', 'telecom', 'telemesure', 'bercy', 'cadastre', 'administration']
  }
];

export const THREAT_TYPE_OPTIONS: ThreatCategory[] = [
  'Rançongiciel / Cyberattaque',
  'Survol drone / Intrusion site',
  'Espionnage industriel / Captation PI',
  'Prise de contrôle / Ingérence capitalistique',
  'Sabotage / Dégradation infrastructure',
  'Compromission chaîne logistique',
  'Hameçonnage ciblé / Fraude dirigeant'
];

function norm(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function splitTerms(raw: string): string[] {
  return raw
    .split(/[,;]+/)
    .map((t) => norm(t.trim()))
    .filter((t) => t.length >= 2);
}

export function countActiveMultiFilters(filters: MultiCriteriaFilters): number {
  return (
    filters.interferenceIds.length +
    filters.threatTypes.length +
    filters.sectorIds.length +
    filters.severities.length +
    (filters.confirmedOnly ? 1 : 0) +
    (filters.highSensitivityOnly ? 1 : 0) +
    (filters.realOsintOnly ? 1 : 0) +
    (filters.customWatchedOnly ? 1 : 0) +
    (filters.officialOnly ? 1 : 0) +
    (filters.freeSourcesOnly ? 1 : 0) +
    (filters.includeKeywords.trim() ? 1 : 0) +
    (filters.excludeKeywords.trim() ? 1 : 0) +
    (filters.radiusKm > 0 && filters.radiusCenterLat !== null ? 1 : 0) +
    (filters.dateFrom ? 1 : 0) +
    (filters.dateTo ? 1 : 0)
  );
}

/**
 * Applique tous les filtres multi-critères (cases à cocher, mots-clés, exclusions SAUF,
 * bascule ET/OU, origine de source, rayon kilométrique GPS et période calendaire).
 */
export function applyMultiCriteriaFilters(
  incidents: Incident[],
  filters: MultiCriteriaFilters
): Incident[] {
  const includeTerms = splitTerms(filters.includeKeywords || '');
  const excludeTerms = splitTerms(filters.excludeKeywords || '');
  const useRadius =
    filters.radiusKm > 0 &&
    filters.radiusCenterLat !== null &&
    filters.radiusCenterLng !== null;

  return incidents.filter((inc) => {
    // Contraintes dures (toujours appliquées)
    if (filters.realOsintOnly && inc.dataOrigin === 'DEMO_ILLUSTRATION') return false;
    if (filters.confirmedOnly && inc.reliability !== 'CONFIRMÉ / OFFICIEL') return false;
    if (filters.highSensitivityOnly && inc.sensitivityScore < 80) return false;
    if (filters.customWatchedOnly && !inc.isCustomWatchedSource) return false;
    if (
      filters.officialOnly &&
      !/CERT-FR|CISA|ENISA|ANSSI|BODACC/i.test(inc.primarySource.mediaName)
    ) {
      return false;
    }
    if (filters.freeSourcesOnly && inc.primarySource.isPaywalled) return false;
    if (filters.dateFrom && inc.date < filters.dateFrom) return false;
    if (filters.dateTo && inc.date > filters.dateTo) return false;

    if (filters.severities.length > 0 && !filters.severities.includes(inc.severity)) {
      return false;
    }

    if (useRadius) {
      const dist = haversineDistanceKm(
        filters.radiusCenterLat as number,
        filters.radiusCenterLng as number,
        inc.location.lat,
        inc.location.lng
      );
      if (dist > filters.radiusKm) return false;
    }

    const fullBlob = norm(
      `${inc.title} ${inc.summary} ${inc.targetCompany} ${inc.primarySource.mediaName} ${inc.sirene.nafCode} ${inc.sirene.nafLabel} ${inc.sirene.filiereStrategique} ${inc.sirene.rangSousTraitance ?? ''} ${inc.threatType} ${inc.modusOperandi.join(' ')} ${inc.suspectedActor} ${inc.suspectedOrigin} ${inc.location.departmentName} ${inc.campaignTag ?? ''}`
    );

    // Exclusions SAUF : si un seul terme exclu est présent, la fiche est écartée
    if (excludeTerms.length > 0 && excludeTerms.some((term) => fullBlob.includes(term))) {
      return false;
    }

    // Mots-clés inclus (obligatoires)
    if (includeTerms.length > 0) {
      const okInclude =
        filters.filterLogic === 'OR'
          ? includeTerms.some((term) => fullBlob.includes(term))
          : includeTerms.every((term) => fullBlob.includes(term));
      if (!okInclude) return false;
    }

    // Grandes catégories thématiques (combinées en ET strict ou OU large selon le choix de l'analyste)
    const categoryChecks: boolean[] = [];

    if (filters.threatTypes.length > 0) {
      categoryChecks.push(filters.threatTypes.includes(inc.threatType));
    }

    if (filters.interferenceIds.length > 0) {
      categoryChecks.push(
        filters.interferenceIds.some((id) => {
          const opt = INTERFERENCE_OPTIONS.find((o) => o.id === id);
          if (!opt || opt.id === 'ALL') return true;
          return opt.matchKeywords.some((kw) => fullBlob.includes(norm(kw)));
        })
      );
    }

    if (filters.sectorIds.length > 0) {
      categoryChecks.push(
        filters.sectorIds.some((secId) => {
          const sec = STRATEGIC_SECTOR_OPTIONS.find((s) => s.id === secId);
          if (!sec) return true;
          return sec.keywords.some((kw) => fullBlob.includes(norm(kw)));
        })
      );
    }

    if (categoryChecks.length > 0) {
      return filters.filterLogic === 'OR'
        ? categoryChecks.some(Boolean)
        : categoryChecks.every(Boolean);
    }

    return true;
  });
}

export function summarizeActiveFilters(filters: MultiCriteriaFilters): string[] {
  const parts: string[] = [];
  if (filters.includeKeywords?.trim()) {
    parts.push(`Mots-clés inclus : ${filters.includeKeywords.trim()}`);
  }
  if (filters.excludeKeywords?.trim()) {
    parts.push(`Exclusions (SAUF) : ${filters.excludeKeywords.trim()}`);
  }
  if (filters.interferenceIds.length > 0) {
    const labels = filters.interferenceIds
      .map((id) => INTERFERENCE_OPTIONS.find((o) => o.id === id)?.label ?? id)
      .join(' ; ');
    parts.push(`Ingérences / Mouvances : ${labels}`);
  }
  if (filters.threatTypes.length > 0) {
    parts.push(`Modes opératoires : ${filters.threatTypes.join(' ; ')}`);
  }
  if (filters.sectorIds.length > 0) {
    const labels = filters.sectorIds
      .map((id) => STRATEGIC_SECTOR_OPTIONS.find((s) => s.id === id)?.label ?? id)
      .join(' ; ');
    parts.push(`Filières stratégiques : ${labels}`);
  }
  if (filters.severities.length > 0) {
    parts.push(`Gravité : ${filters.severities.join(', ')}`);
  }
  if (filters.radiusKm > 0 && filters.radiusCenterLabel) {
    parts.push(`Rayon GPS : ${filters.radiusKm} km autour de ${filters.radiusCenterLabel}`);
  }
  if (filters.dateFrom || filters.dateTo) {
    parts.push(`Période : ${filters.dateFrom || 'début libre'} → ${filters.dateTo || 'aujourd’hui'}`);
  }
  if (filters.customWatchedOnly) parts.push('Origine : Sources veillées (rouge) uniquement');
  if (filters.officialOnly) parts.push('Origine : Bulletins officiels (CERT-FR / CISA / ENISA)');
  if (filters.freeSourcesOnly) parts.push('Accès : Sources libres sans paywall uniquement');
  if (filters.confirmedOnly) parts.push('Fiabilité : Confirmé / Officiel uniquement');
  if (filters.highSensitivityOnly) parts.push('Sensibilité cible : >= 80/100');
  if (filters.realOsintOnly) parts.push('Origine : OSINT réels uniquement');
  if (filters.filterLogic === 'OR') parts.push('Logique inter-catégories : OU (élargi)');
  return parts;
}
