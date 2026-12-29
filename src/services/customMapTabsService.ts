import { CustomMapPin, CustomMapTab, Incident, SourceCategory } from '../types';
import { scopedStorageKey } from './localAuthService';

export const CUSTOM_TAB_COLORS: Array<{ hex: string; label: string }> = [
  { hex: '#00E5FF', label: 'Cyan' },
  { hex: '#EF4444', label: 'Rouge' },
  { hex: '#F59E0B', label: 'Ambre' },
  { hex: '#10B981', label: 'Émeraude' },
  { hex: '#A78BFA', label: 'Violet' },
  { hex: '#E879F9', label: 'Fuchsia' },
  { hex: '#38BDF8', label: 'Bleu' },
  { hex: '#F8FAFC', label: 'Blanc' }
];

export const CUSTOM_PIN_CATEGORIES: CustomMapPin['category'][] = [
  'Site sensible / OIV',
  'Entreprise cible',
  'Observation drone / intrusion',
  'Infrastructure critique',
  'Acteur / Point d’enquête',
  'Autre repère'
];

export function loadCustomMapTabs(userKey: string): CustomMapTab[] {
  try {
    const raw = localStorage.getItem(scopedStorageKey(userKey, 'custom_map_tabs_v1'));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CustomMapTab[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomMapTabs(userKey: string, tabs: CustomMapTab[]): void {
  try {
    localStorage.setItem(scopedStorageKey(userKey, 'custom_map_tabs_v1'), JSON.stringify(tabs));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Géocodage rapide d'une commune / adresse française via l'API officielle Etalab / Géo.
 */
export async function geocodeFrenchLocation(
  query: string
): Promise<{ lat: number; lng: number; label: string } | null> {
  const clean = query.trim();
  if (!clean) return null;
  try {
    const res = await fetch(
      `https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(clean)}&limit=1`
    );
    if (res.ok) {
      const data = await res.json();
      const feat = data?.features?.[0];
      const coords = feat?.geometry?.coordinates;
      if (Array.isArray(coords) && coords.length >= 2) {
        return {
          lat: Number(coords[1]),
          lng: Number(coords[0]),
          label: feat.properties?.label || clean
        };
      }
    }
  } catch {
    // fallback geo.api.gouv.fr
  }
  try {
    const res = await fetch(
      `https://geo.api.gouv.fr/communes?nom=${encodeURIComponent(clean)}&fields=nom,codeDepartement,centre&boost=population&limit=1`
    );
    if (!res.ok) return null;
    const rows = await res.json();
    const first = Array.isArray(rows) ? rows[0] : null;
    const coords = first?.centre?.coordinates;
    if (!coords || coords.length < 2) return null;
    return {
      lat: Number(coords[1]),
      lng: Number(coords[0]),
      label: `${first.nom} (${first.codeDepartement})`
    };
  } catch {
    return null;
  }
}

/**
 * Déduit la catégorie de source d'un incident (presse, officiel, blog IE, revendication)
 * afin d'appliquer un code couleur cohérent même sur les fiches antérieures.
 */
export function resolveSourceCategory(inc: Incident): SourceCategory {
  if (inc.sourceCategory) return inc.sourceCategory;
  const media = (inc.primarySource?.mediaName || '').toLowerCase();
  const url = (inc.primarySource?.url || '').toLowerCase();

  if (
    /ransomware\.live|ransomlook|indymedia|paris-luttes|reporterre|basta!/i.test(media) ||
    /ransomware\.live|indymedia|paris-luttes|reporterre\.net|basta\.media/i.test(url)
  ) {
    return 'claim';
  }
  if (
    /opex360|lignes de d[ée]fense|a[ée]robuzz|connaissance des [ée]nergies|sekoia|harfanglab|undernews|bellingcat|the record|krebs|dark reading|securityweek|zataz|bleepingcomputer|the hacker news/i.test(
      media
    ) ||
    /opex360|lignesdedefense|aerobuzz|sekoia\.io|harfanglab|undernews|bellingcat|therecord\.media|krebsonsecurity|darkreading|securityweek/i.test(
      url
    )
  ) {
    return 'blog';
  }
  if (
    /cert-fr|cert-eu|anssi|enisa|cisa|bodacc|cybermalveillance|autorit[ée] de la concurrence|sisse|dgsi|sgdsn|drsd|tr[ée]sor/i.test(
      media
    ) ||
    /\.gouv\.fr|europa\.eu|cisa\.gov/i.test(url)
  ) {
    return 'official';
  }
  return 'press';
}
