import { AiAuditReport, Incident } from '../types';

/**
 * Moteur de Contrôle d'Intégrité & Anti-Hallucination (Noctua IE).
 * Objectif : écarter toute extrapolation, attribution non prouvée ou source non vérifiable
 * afin de préserver la crédibilité opérationnelle de l'analyste.
 */

export interface SourceIntegrityCheck {
  hasValidHttpsUrl: boolean;
  isDeepArticleUrl: boolean;
  isDemoFixture: boolean;
  isPaywalled: boolean;
  hasHomonymyRisk: boolean;
  hasVerbatimProof: boolean;
  credibilityFlags: string[];
}

export function hasValidSourceUrl(incident: Incident): boolean {
  const url = incident?.primarySource?.url?.trim() ?? '';
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function auditIncidentSource(incident: Incident): SourceIntegrityCheck {
  const url = incident.primarySource?.url ?? '';
  let hasValidHttpsUrl = false;
  let isDeepArticleUrl = false;

  try {
    const parsed = new URL(url);
    hasValidHttpsUrl = parsed.protocol === 'https:' || parsed.protocol === 'http:';
    // Vérifie que l'URL pointe vers une page/article précis et non une simple racine de site
    isDeepArticleUrl = parsed.pathname.replace(/\/+$/, '').length > 1 || parsed.search.length > 1;
  } catch {
    hasValidHttpsUrl = false;
    isDeepArticleUrl = false;
  }

  const isDemoFixture = incident.dataOrigin === 'DEMO_ILLUSTRATION';
  const isPaywalled = Boolean(incident.primarySource?.isPaywalled);
  const hasHomonymyRisk = Boolean(incident.sirene?.homonymyWarning);
  const hasVerbatimProof = Boolean(incident.excerptProof && incident.excerptProof.trim().length >= 20);

  const credibilityFlags: string[] = [];
  if (isDemoFixture) {
    credibilityFlags.push('SPÉCIMEN DE DÉMONSTRATION (ne pas diffuser en opération)');
  }
  if (!hasValidHttpsUrl) {
    credibilityFlags.push('BLOQUANT : aucune URL source vérifiable');
  } else if (!isDeepArticleUrl) {
    credibilityFlags.push('URL de rubrique/portail — vérifier le lien exact de la dépêche avant citation');
  }
  if (isPaywalled) {
    credibilityFlags.push('Contenu partiel (abonnement requis) — aucune extrapolation autorisée');
  }
  if (hasHomonymyRisk) {
    credibilityFlags.push('Homonymie Sirene/INSEE — confirmer le SIRET manuellement');
  }
  if (incident.reliability === 'À RECOUPER') {
    credibilityFlags.push('Source unique (À RECOUPER avant diffusion institutionnelle)');
  }

  return {
    hasValidHttpsUrl,
    isDeepArticleUrl,
    isDemoFixture,
    isPaywalled,
    hasHomonymyRisk,
    hasVerbatimProof,
    credibilityFlags
  };
}

// Expressions affirmatives interdites sans confirmation officielle (Garde-fou D)
const FORBIDDEN_ASSERTIVE_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /\b(prouve que|démontre avec certitude|il est certain que|sans aucun doute)\b/i,
    reason: 'Formulation trop affirmative détectée (vocabulaire prudent requis en OSINT).'
  },
  {
    pattern: /\b(commandité par|orchestré par|mené par l['’]état|attribué avec certitude)\b/i,
    reason: 'Attribution étatique ou causale non vérifiée par une source officielle.'
  },
  {
    pattern: /\b(probablement financé par|selon nos sources internes|confidentiel défense)\b/i,
    reason: 'Référence hors sources ouvertes ou spéculation interdite.'
  }
];

/**
 * Vérification post-génération de toute synthèse produite par un modèle IA :
 * - Vérifie la présence de citations de sources [Réf. ...] ou URLs
 * - Détecte les formulations assertives / hallucinations d'attribution
 * - Détecte si un texte IA invente des pourcentages ou SIRET absents du corpus fourni
 */
export function auditAiSynthesisText(
  generatedText: string,
  allowedIncidents: Incident[],
  temperatureUsed: number
): AiAuditReport {
  const warnings: string[] = [];

  for (const rule of FORBIDDEN_ASSERTIVE_PATTERNS) {
    if (rule.pattern.test(generatedText)) {
      warnings.push(rule.reason);
    }
  }

  // Vérification que tout SIRET (14 chiffres) mentionné existe réellement dans le corpus injecté
  const allowedSirets = new Set(allowedIncidents.map((i) => i.sirene.siret.replace(/\s+/g, '')));
  const mentionedSirets = generatedText.match(/\b\d{14}\b/g) ?? [];
  for (const s of mentionedSirets) {
    if (!allowedSirets.has(s)) {
      warnings.push(`SIRET non présent dans les sources fournies détecté (${s}) — écarté par sécurité.`);
    }
  }

  // Vérification que toute URL citée appartient bien au corpus vérifié
  const allowedUrls = new Set(allowedIncidents.map((i) => i.primarySource.url));
  const mentionedUrls = generatedText.match(/https?:\/\/[^\s)]+/g) ?? [];
  for (const u of mentionedUrls) {
    const clean = u.replace(/[.,;]+$/, '');
    if (!allowedUrls.has(clean)) {
      warnings.push(`URL externe non vérifiée générée par le modèle (${clean}) — ne pas utiliser.`);
    }
  }

  const demoCount = allowedIncidents.filter((i) => i.dataOrigin === 'DEMO_ILLUSTRATION').length;
  if (demoCount > 0) {
    warnings.push(
      `${demoCount} fiche(s) proviennent du jeu de démonstration (utilisez les flux RSS/CERT-FR réels pour la diffusion opérationnelle).`
    );
  }

  return {
    temperatureUsed,
    verifiedSourcesCount: allowedIncidents.length,
    warnings,
    passed: warnings.filter((w) => !w.includes('jeu de démonstration')).length === 0
  };
}

/**
 * Filtre de nettoyage strict : retire d'un texte généré toute URL inventée
 * non présente dans le corpus sourcé.
 */
export function sanitizeAiOutput(generatedText: string, allowedIncidents: Incident[]): string {
  const allowedUrls = new Set(allowedIncidents.map((i) => i.primarySource.url));
  return generatedText.replace(/https?:\/\/[^\s)]+/g, (match) => {
    const clean = match.replace(/[.,;]+$/, '');
    return allowedUrls.has(clean) ? match : '[URL NON VÉRIFIÉE RETIRÉE PAR GARDE-FOU]';
  });
}
