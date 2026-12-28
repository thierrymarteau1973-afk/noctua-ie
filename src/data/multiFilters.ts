import { Incident, SeverityLevel, ThreatCategory } from '../types';
import { INTERFERENCE_OPTIONS } from './interferenceSources';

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
}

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
  includeAllHistory: false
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
    keywords: ['20.14', '35.12', 'energie', 'seveso', 'oiv', 'electrique', 'chimie', 'hydrogene', 'lacq', 'gravelines']
  },
  {
    id: 'sante_biotech',
    label: 'Santé, Hôpitaux & Biotechnologies (21.20Z / 62.01Z)',
    keywords: ['21.20', '62.01', 'sante', 'biotech', 'pharmaceutique', 'hopitaux', 'medical']
  },
  {
    id: 'agroalimentaire',
    label: 'Agroalimentaire & Chaîne du froid (10.51A)',
    keywords: ['10.51', 'agroalimentaire', 'lait', 'froid', 'alimentaire']
  },
  {
    id: 'spatial_telecoms',
    label: 'Spatial, Télécoms & Infrastructures Fibre (71.12B / CSG)',
    keywords: ['71.12', 'spatial', 'kourou', 'fibre', 'telecom', 'telemesure']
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

export function countActiveMultiFilters(filters: MultiCriteriaFilters): number {
  return (
    filters.interferenceIds.length +
    filters.threatTypes.length +
    filters.sectorIds.length +
    filters.severities.length +
    (filters.confirmedOnly ? 1 : 0) +
    (filters.highSensitivityOnly ? 1 : 0) +
    (filters.realOsintOnly ? 1 : 0) +
    (filters.dateFrom ? 1 : 0) +
    (filters.dateTo ? 1 : 0)
  );
}

/**
 * Applique tous les filtres multi-critères (cases à cocher + période calendaire)
 * sur une liste d'incidents OSINT.
 * Logique :
 *  - Au sein d'une même catégorie (ex. Ultra-gauche OU Iran), l'union (OU) élargit la sélection.
 *  - Entre catégories distinctes (ex. [Pays/Mouvance] ET [Filière] ET [Période]), l'intersection (ET) affine précisément.
 */
export function applyMultiCriteriaFilters(
  incidents: Incident[],
  filters: MultiCriteriaFilters
): Incident[] {
  return incidents.filter((inc) => {
    if (filters.realOsintOnly && inc.dataOrigin === 'DEMO_ILLUSTRATION') return false;
    if (filters.confirmedOnly && inc.reliability !== 'CONFIRMÉ / OFFICIEL') return false;
    if (filters.highSensitivityOnly && inc.sensitivityScore < 80) return false;
    if (filters.dateFrom && inc.date < filters.dateFrom) return false;
    if (filters.dateTo && inc.date > filters.dateTo) return false;

    if (filters.severities.length > 0 && !filters.severities.includes(inc.severity)) {
      return false;
    }

    if (filters.threatTypes.length > 0 && !filters.threatTypes.includes(inc.threatType)) {
      return false;
    }

    const fullBlob = norm(
      `${inc.title} ${inc.summary} ${inc.targetCompany} ${inc.sirene.nafCode} ${inc.sirene.nafLabel} ${inc.sirene.filiereStrategique} ${inc.sirene.rangSousTraitance ?? ''} ${inc.threatType} ${inc.modusOperandi.join(' ')} ${inc.suspectedActor} ${inc.suspectedOrigin} ${inc.location.departmentName} ${inc.campaignTag ?? ''}`
    );

    if (filters.interferenceIds.length > 0) {
      const matchesAnyInterference = filters.interferenceIds.some((id) => {
        const opt = INTERFERENCE_OPTIONS.find((o) => o.id === id);
        if (!opt || opt.id === 'ALL') return true;
        return opt.matchKeywords.some((kw) => fullBlob.includes(norm(kw)));
      });
      if (!matchesAnyInterference) return false;
    }

    if (filters.sectorIds.length > 0) {
      const matchesAnySector = filters.sectorIds.some((secId) => {
        const sec = STRATEGIC_SECTOR_OPTIONS.find((s) => s.id === secId);
        if (!sec) return true;
        return sec.keywords.some((kw) => fullBlob.includes(norm(kw)));
      });
      if (!matchesAnySector) return false;
    }

    return true;
  });
}

export function summarizeActiveFilters(filters: MultiCriteriaFilters): string[] {
  const parts: string[] = [];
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
  if (filters.dateFrom || filters.dateTo) {
    parts.push(`Période : ${filters.dateFrom || 'début libre'} → ${filters.dateTo || 'aujourd’hui'}`);
  }
  if (filters.confirmedOnly) parts.push('Fiabilité : Confirmé / Officiel uniquement');
  if (filters.highSensitivityOnly) parts.push('Sensibilité cible : >= 80/100');
  if (filters.realOsintOnly) parts.push('Origine : OSINT réels uniquement');
  return parts;
}
