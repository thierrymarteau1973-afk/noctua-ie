// Agent Qualificateur — Enrichissement Sirene/INSEE (API Recherche Entreprises ouverte) + Garde-fou C (Homonymies)

export interface SireneLookupResult {
  siren: string;
  siret: string;
  denomination: string;
  nafCode: string;
  nafLabel: string;
  adressePostale: string;
  commune: string;
  codePostal: string;
  departmentCode: string;
  lat: number | null;
  lng: number | null;
  etablissementsCount: number;
  dateCreation: string;
  officialUrl: string; // Lien cliquable officiel annuaire-entreprises.data.gouv.fr
  homonymyWarning: boolean;
  homonymyCount: number;
}

function mapRawEnterprise(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  best: any,
  fallbackName: string,
  fallbackDept: string | undefined,
  totalCandidates: number
): SireneLookupResult {
  const siege = best?.siege ?? {};
  const siren = String(best?.siren ?? 'Non renseigné');
  const latNum = siege.latitude != null ? Number(siege.latitude) : NaN;
  const lngNum = siege.longitude != null ? Number(siege.longitude) : NaN;

  return {
    siren,
    siret: String(siege.siret ?? 'Non renseigné'),
    denomination: String(best?.nom_complet ?? fallbackName),
    nafCode: String(best?.activite_principale ?? 'Non renseigné'),
    nafLabel: String(best?.section_activite_principale ? `Section ${best.section_activite_principale} — NAF ${best.activite_principale}` : best?.activite_principale ?? 'Activité Sirene/INSEE'),
    adressePostale: String(siege.adresse ?? 'Adresse non communiquée'),
    commune: String(siege.libelle_commune ?? ''),
    codePostal: String(siege.code_postal ?? ''),
    departmentCode: String(siege.departement ?? fallbackDept ?? ''),
    lat: !Number.isNaN(latNum) && latNum !== 0 ? latNum : null,
    lng: !Number.isNaN(lngNum) && lngNum !== 0 ? lngNum : null,
    etablissementsCount: Number(best?.nombre_etablissements_ouverts ?? best?.nombre_etablissements ?? 1),
    dateCreation: String(best?.date_creation ?? ''),
    officialUrl: /^\d{9}$/.test(siren)
      ? `https://annuaire-entreprises.data.gouv.fr/entreprise/${siren}`
      : `https://annuaire-entreprises.data.gouv.fr/rechercher?terme=${encodeURIComponent(fallbackName)}`,
    homonymyWarning: totalCandidates > 1,
    homonymyCount: totalCandidates
  };
}

/**
 * Retourne jusqu'à 6 candidats Sirene/INSEE officiels (anti-homonymie : choix manuel explicite par l'analyste).
 */
export async function searchSireneCandidates(
  companyName: string,
  departmentCode?: string
): Promise<{ ok: boolean; candidates: SireneLookupResult[]; message: string }> {
  const q = companyName.trim();
  if (q.length < 2) {
    return { ok: false, candidates: [], message: 'Saisissez au moins 2 caractères ou un SIREN/SIRET.' };
  }

  const params = new URLSearchParams({ q, per_page: '6' });
  if (departmentCode && /^(\d{2,3}|2[AB])$/.test(departmentCode.trim())) {
    params.set('departement', departmentCode.trim());
  }

  try {
    const res = await fetch(`https://recherche-entreprises.api.gouv.fr/search?${params.toString()}`);
    if (!res.ok) {
      return { ok: false, candidates: [], message: `API Sirene/INSEE indisponible (HTTP ${res.status}).` };
    }
    const data = await res.json();
    const results = Array.isArray(data?.results) ? data.results : [];
    if (results.length === 0) {
      return {
        ok: true,
        candidates: [],
        message: `Aucune personne morale trouvée dans Sirene/INSEE pour « ${q} ».`
      };
    }

    const mapped = results.map((r: unknown) =>
      mapRawEnterprise(r, q, departmentCode, results.length)
    );

    return {
      ok: true,
      candidates: mapped,
      message: `${mapped.length} établissement(s) officiel(s) Sirene/INSEE trouvé(s) — sélectionnez la cible exacte (anti-homonymie).`
    };
  } catch {
    return {
      ok: false,
      candidates: [],
      message: 'Connexion à l’API officielle Sirene/INSEE impossible depuis ce réseau.'
    };
  }
}

export async function searchSireneCompany(
  companyName: string,
  departmentCode?: string
): Promise<SireneLookupResult | null> {
  const res = await searchSireneCandidates(companyName, departmentCode);
  return res.ok && res.candidates.length > 0 ? res.candidates[0] : null;
}

/**
 * Géocodage d'une commune française via l'API officielle geo.api.gouv.fr (pour le filtre rayon kilométrique GPS).
 */
export async function geocodeFrenchCommune(
  query: string
): Promise<{ label: string; lat: number; lng: number } | null> {
  const q = query.trim();
  if (q.length < 2) return null;
  try {
    const res = await fetch(
      `https://geo.api.gouv.fr/communes?nom=${encodeURIComponent(q)}&fields=nom,codeDepartement,centre&boost=population&limit=1`
    );
    if (!res.ok) return null;
    const rows = await res.json();
    const first = Array.isArray(rows) ? rows[0] : null;
    const coords = first?.centre?.coordinates;
    if (!coords || coords.length < 2) return null;
    return {
      label: `${first.nom} (${first.codeDepartement})`,
      lat: Number(coords[1]),
      lng: Number(coords[0])
    };
  } catch {
    return null;
  }
}
