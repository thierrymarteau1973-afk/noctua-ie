// Garde-fou E : Normalisation multilingue FR/EN avant criblage européen ou GDELT

export interface ConceptAlignment {
  canonical: string;
  labelFr: string;
  synonyms: string[];
}

export const BILINGUAL_CONCEPTS: ConceptAlignment[] = [
  {
    canonical: 'ransomware',
    labelFr: 'Rançongiciel',
    synonyms: ['rançongiciel', 'rancongiciel', 'ransomware', 'chiffrement', 'extorsion', 'lockbit', 'akira', 'play', 'qilin', 'blackbasta', 'ransomhub']
  },
  {
    canonical: 'uav_drone',
    labelFr: 'Survol de drone (UAV/UAS)',
    synonyms: ['drone', 'drones', 'uav', 'uas', 'survol', 'overflight', 'unmanned aerial', 'quadricoptère', 'aéronef télépiloté']
  },
  {
    canonical: 'industrial_espionage',
    labelFr: 'Espionnage industriel / Captation PI',
    synonyms: ['espionnage', 'espionage', 'ip theft', 'propriété intellectuelle', 'secret des affaires', 'trade secret', 'captation', 'exfiltration', 'brevet', 'patent']
  },
  {
    canonical: 'supply_chain',
    labelFr: 'Compromission chaîne logistique',
    synonyms: ['chaîne logistique', 'chaine logistique', 'supply chain', 'sous-traitant', 'subcontractor', 'fournisseur', 'tier 2', 'tier 3', 'rang 2', 'rang 3', 'prestataire']
  },
  {
    canonical: 'sabotage',
    labelFr: 'Sabotage / Dégradation infrastructure',
    synonyms: ['sabotage', 'dégradation', 'degradation', 'coupure câble', 'cable cut', 'câble sous-marin', 'subsea cable', 'fibre optique', 'incendie volontaire', 'arson', 'disruption']
  },
  {
    canonical: 'foreign_interference',
    labelFr: 'Ingérence / Prise de contrôle stratégique',
    synonyms: ['ingérence', 'ingerence', 'foreign interference', 'rachat hostile', 'hostile takeover', 'participation stratégique', 'contrôle étranger', 'fdi screening', 'ief']
  },
  {
    canonical: 'phishing_bec',
    labelFr: 'Hameçonnage ciblé / Fraude dirigeant',
    synonyms: ['hameçonnage', 'hameconnage', 'phishing', 'spear-phishing', 'spearphishing', 'bec', 'fovi', 'fraude au président', 'usurpation', 'credential harvesting']
  },
  {
    canonical: 'vulnerability_exploit',
    labelFr: 'Exploitation de vulnérabilité (CVE / Zero-Day)',
    synonyms: ['vulnérabilité', 'vulnerabilite', 'vulnerability', 'zero-day', '0-day', 'cve', 'vpn', 'ivanti', 'fortinet', 'palo alto', 'citrix', 'cert-fr', 'intrusion']
  },
  {
    canonical: 'aerospace_defense',
    labelFr: 'Filière Aéronautique & Défense',
    synonyms: ['aéronautique', 'aeronautique', 'aerospace', 'défense', 'defense', 'dassault', 'airbus', 'naval group', 'safran', 'thales', 'mbda', 'bitd', 'armement']
  },
  {
    canonical: 'energy_oiv',
    labelFr: 'Filière Énergie & OIV',
    synonyms: ['énergie', 'energie', 'energy', 'nucléaire', 'nuclear', 'réseau électrique', 'grid', 'pipeline', 'oiv', 'ose', 'hydrogène', 'photovoltaïque', 'éolien']
  },
  {
    canonical: 'health_biotech',
    labelFr: 'Filière Santé & Biotechnologies',
    synonyms: ['santé', 'sante', 'health', 'hôpital', 'hospital', 'chu', 'laboratoire', 'pharma', 'biotech', 'médical', 'dispositif médical']
  },
  {
    canonical: 'agro_food',
    labelFr: 'Filière Agroalimentaire',
    synonyms: ['agroalimentaire', 'agro', 'agri-food', 'food supply', 'coopérative', 'abattoir', 'laiterie', 'semences', 'logistique froid']
  }
];

export function normalizeTextToConcepts(text: string): string[] {
  const lower = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const matched = new Set<string>();
  for (const concept of BILINGUAL_CONCEPTS) {
    for (const syn of concept.synonyms) {
      const normSyn = syn
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      if (lower.includes(normSyn)) {
        matched.add(concept.canonical);
        break;
      }
    }
  }
  return Array.from(matched);
}

export function getConceptLabelFr(canonical: string): string {
  return BILINGUAL_CONCEPTS.find((c) => c.canonical === canonical)?.labelFr ?? canonical;
}
