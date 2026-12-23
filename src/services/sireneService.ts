// Agent Qualificateur — Enrichissement Sirene/INSEE (API Recherche Entreprises ouverte) + Garde-fou C (Homonymies)

export interface SireneLookupResult {
  siren: string;
  siret: string;
  denomination: string;
  nafCode: string;
  adressePostale: string;
  commune: string;
  codePostal: string;
  departmentCode: string;
  homonymyWarning: boolean;
  homonymyCount: number;
}

export async function searchSireneCompany(
  companyName: string,
  departmentCode?: string
): Promise<SireneLookupResult | null> {
  const q = companyName.trim();
  if (q.length < 2) return null;

  const params = new URLSearchParams({ q, per_page: '5' });
  if (departmentCode && /^\d{2,3}|2[AB]$/.test(departmentCode)) {
    params.set('departement', departmentCode);
  }

  try {
    const res = await fetch(`https://recherche-entreprises.api.gouv.fr/search?${params.toString()}`);
    if (!res.ok) return null;
    const data = await res.json();
    const results = Array.isArray(data?.results) ? data.results : [];
    if (results.length === 0) return null;

    const best = results[0];
    const siege = best.siege ?? {};
    const homonymyWarning = results.length > 1;

    return {
      siren: best.siren ?? 'Non renseigné',
      siret: siege.siret ?? 'Non renseigné',
      denomination: best.nom_complet ?? q,
      nafCode: best.activite_principale ?? 'Non renseigné',
      adressePostale: siege.adresse ?? 'Adresse non communiquée',
      commune: siege.libelle_commune ?? '',
      codePostal: siege.code_postal ?? '',
      departmentCode: siege.departement ?? departmentCode ?? '',
      homonymyWarning,
      homonymyCount: results.length
    };
  } catch {
    return null;
  }
}
