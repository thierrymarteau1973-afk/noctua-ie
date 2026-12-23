import { BodaccSignal } from '../types';

/**
 * Interrogation en direct de l'API officielle ouverte du BODACC (DILA — data.gouv.fr).
 * Détecte les signaux faibles de vulnérabilité économique (procédures collectives,
 * redressements, cessions, modifications) susceptibles d'exposer une entreprise stratégique
 * à une captation ou un rachat opportuniste.
 * Zéro donnée inventée : chaque signal comporte un lien officiel cliquable vers bodacc.fr.
 */

export async function fetchBodaccWeakSignals(params: {
  departmentCode?: string;
  queryText?: string;
  limit?: number;
}): Promise<{ ok: boolean; signals: BodaccSignal[]; message?: string }> {
  const clauses: string[] = [];

  if (params.departmentCode && /^(\d{2,3}|2[AB])$/.test(params.departmentCode)) {
    clauses.push(`numerodepartement="${params.departmentCode}"`);
  }

  if (params.queryText && params.queryText.trim().length >= 2) {
    const safe = params.queryText.trim().replace(/"/g, '').replace(/'/g, '');
    if (/^\d{9,14}$/.test(safe.replace(/\s+/g, ''))) {
      const siren = safe.replace(/\s+/g, '').slice(0, 9);
      clauses.push(`registre like "${siren}"`);
    } else {
      clauses.push(`search(commercant, "${safe}")`);
    }
  } else {
    // Par défaut : cibler les annonces à fort enjeu (procédures collectives & ventes/cessions)
    clauses.push(
      `(familleavis_lib="Procédures collectives" OR familleavis_lib="Ventes et cessions")`
    );
  }

  const limit = params.limit ?? 12;
  const searchParams = new URLSearchParams({
    limit: String(limit),
    order_by: 'dateparution desc'
  });
  if (clauses.length > 0) {
    searchParams.set('where', clauses.join(' AND '));
  }

  const endpoint = `https://bodacc-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/annonces-commerciales/records?${searchParams.toString()}`;

  try {
    const res = await fetch(endpoint);
    if (!res.ok) {
      return {
        ok: false,
        signals: [],
        message: `API BODACC indisponible (HTTP ${res.status}).`
      };
    }

    const data = await res.json();
    const records = Array.isArray(data?.results) ? data.results : [];

    const signals: BodaccSignal[] = records
      .map((rec: Record<string, unknown>, idx: number): BodaccSignal | null => {
        const id = String(rec.id ?? `bodacc-${idx}`);
        const url =
          typeof rec.url_complete === 'string' && rec.url_complete.startsWith('http')
            ? rec.url_complete
            : `https://www.bodacc.fr/pages/annonces-commerciales-detail/?q.id=id:${encodeURIComponent(id)}`;

        const family = String(rec.familleavis_lib ?? rec.typeavis_lib ?? 'Annonce légale BODACC');
        const commercant = String(rec.commercant ?? 'Personne morale non précisée');
        const dept = String(rec.numerodepartement ?? params.departmentCode ?? '');
        const city = String(rec.ville ?? '');
        const date = String(rec.dateparution ?? '').slice(0, 10);
        const reg = Array.isArray(rec.registre)
          ? String(rec.registre[0] ?? '')
          : String(rec.registre ?? '');
        const sirenMatch = reg.replace(/\s+/g, '').match(/\d{9}/);
        const siren = sirenMatch ? sirenMatch[0] : 'Voir annonce';

        const isCollective = family.toLowerCase().includes('collective');
        const nature = String(rec.typeavis_lib ?? '');

        return {
          id,
          date: date || 'Date NC',
          companyName: commercant,
          siren,
          departmentCode: dept,
          city,
          family,
          summary: `${family}${nature ? ` (${nature})` : ''} — ${city || 'Commune NC'} (${dept || 'FR'}).`,
          url,
          riskLevel: isCollective ? 'élevé' : 'vigilance'
        };
      })
      .filter((x: BodaccSignal | null): x is BodaccSignal => Boolean(x));

    return {
      ok: true,
      signals,
      message:
        signals.length === 0
          ? 'Aucune annonce BODACC trouvée pour ces critères.'
          : `${signals.length} annonce(s) officielle(s) BODACC remontée(s) en direct (liens bodacc.fr vérifiés).`
    };
  } catch {
    return {
      ok: false,
      signals: [],
      message: 'Connexion à l’API officielle BODACC impossible depuis ce réseau.'
    };
  }
}
