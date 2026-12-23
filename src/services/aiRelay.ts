import { AiConfig, AiRelayResult, CorrelationMatch } from '../types';
import { auditAiSynthesisText, sanitizeAiOutput } from './factGuard';

export const DEFAULT_AI_CONFIG: AiConfig = {
  strictFactualOnly: true, // Par défaut : 100 % factuel & extractif (zéro hallucination IA)
  sovereignLocalOnly: false,
  geminiApiKey: '',
  geminiModel: 'gemini-2.0-flash',
  groqApiKey: '',
  groqModel: 'llama-3.3-70b-versatile',
  openRouterApiKey: '',
  openRouterModel: 'meta-llama/llama-3.3-70b-instruct:free',
  mistralApiKey: '',
  ollamaUrl: 'http://localhost:11434',
  ollamaModel: 'mistral',
  analystId: 'ANALYSTE-IE-01'
};

const SYSTEM_PROMPT = `Tu es l'Agent Corrélateur de Noctua IE en MODE EXTRACTIF STRICT (température 0.0).
RÈGLES ANTI-HALLUCINATION IMPÉRATIVES (CRÉDIBILITÉ OPÉRATIONNELLE) :
1. Tu ne dois utiliser EXCLUSIVEMENT que les faits explicitement présents dans le corpus sourcé ci-dessous. N'ajoute AUCUN fait, date, nom d'entreprise, SIRET, URL ou chiffre qui ne figure pas mot pour mot dans les sources fournies.
2. Chaque affirmation factuelle doit citer explicitement sa référence sous la forme [Réf. #1], [Réf. #2], etc.
3. N'affirme JAMAIS d'attribution étatique, politique ou causale sans confirmation officielle explicite dans les sources. Utilise un vocabulaire strictement prudent (« concordance factuelle observée », « élément à recouper », « source unique »).
4. Si une source porte la mention « abonnement requis / paywall », n'extrapole jamais son contenu au-delà du titre/extrait fourni.
5. Si les sources sont insuffisantes, écris explicitement : « Éléments insuffisants en sources ouvertes pour établir un rapprochement ».
6. Aucune donnée nominative de particulier.
Structure en français clair : (1) Faits sourcés concordants avec [Réf. #], (2) Limites, incertitudes et éléments à recouper, (3) Points de vigilance préventive.`;

async function callGemini(prompt: string, config: AiConfig): Promise<string> {
  if (!config.geminiApiKey.trim()) throw new Error('Clé Google AI Studio non renseignée');
  const model = config.geminiModel || 'gemini-2.0-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(config.geminiApiKey.trim())}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.0, topP: 0.1, maxOutputTokens: 700 }
    })
  });

  if (res.status === 429) throw new Error('HTTP 429 Quota dépassé (Google AI Studio)');
  if (!res.ok) throw new Error(`HTTP ${res.status} (Google AI Studio)`);
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Réponse vide de Google AI Studio');
  return text;
}

async function callOpenAiCompatible(
  url: string,
  apiKey: string,
  model: string,
  providerLabel: string,
  prompt: string,
  extraHeaders?: Record<string, string>
): Promise<string> {
  if (!apiKey.trim()) throw new Error(`Clé ${providerLabel} non renseignée`);
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey.trim()}`,
      ...(extraHeaders ?? {})
    },
    body: JSON.stringify({
      model,
      temperature: 0.0,
      top_p: 0.1,
      max_tokens: 700,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: prompt }
      ]
    })
  });

  if (res.status === 429) throw new Error(`HTTP 429 Quota dépassé (${providerLabel})`);
  if (!res.ok) throw new Error(`HTTP ${res.status} (${providerLabel})`);
  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) throw new Error(`Réponse vide de ${providerLabel}`);
  return text;
}

async function callOllama(prompt: string, config: AiConfig): Promise<string> {
  const baseUrl = (config.ollamaUrl || 'http://localhost:11434').replace(/\/+$/, '');
  const res = await fetch(`${baseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: config.ollamaModel || 'mistral',
      stream: false,
      options: { temperature: 0.0, top_p: 0.1 },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: prompt }
      ]
    })
  });

  if (!res.ok) throw new Error(`HTTP ${res.status} (Ollama local)`);
  const data = await res.json();
  const text = data?.message?.content;
  if (!text) throw new Error('Réponse vide d’Ollama local');
  return text;
}

/**
 * Synthèse 100 % déterministe et extractive (ZÉRO IA générative, ZÉRO hallucination).
 * Cite systématiquement chaque référence [Réf. #N], la date, le statut de fiabilité,
 * l'avertissement éventuel de paywall ou d'homonymie, et l'URL exacte vérifiée.
 */
export function buildDeterministicSynthesis(
  subject: string,
  matches: CorrelationMatch[]
): string {
  const strong = matches.filter((m) => m.strength === 'RATTACHEMENT FORT');
  const probable = matches.filter((m) => m.strength === 'RATTACHEMENT PROBABLE');
  const weak = matches.filter((m) => m.strength === 'SIGNAL FAIBLE / À SURVEILLER');
  const demoCount = matches.filter((m) => m.incident.dataOrigin === 'DEMO_ILLUSTRATION').length;

  const lines: string[] = [];
  lines.push(`SYNTHÈSE FACTUELLE EXTRACTIVE (ZÉRO IA GÉNÉRATIVE) — Cible : ${subject}`);
  if (demoCount > 0) {
    lines.push(
      `[AVERTISSEMENT] ${demoCount} fiche(s) ci-dessous proviennent du jeu de démonstration (spécimen pédagogique — ne pas diffuser comme fait opérationnel).`
    );
  }
  lines.push('');
  lines.push(
    `1. Concordances factuelles sourcées : ${matches.length} fait(s) identifié(s) (${strong.length} fort(s), ${probable.length} probable(s), ${weak.length} signal/signaux faible(s)).`
  );

  const topList = (strong.length > 0 ? strong : probable.length > 0 ? probable : weak).slice(0, 4);
  if (topList.length > 0) {
    topList.forEach((m, idx) => {
      const inc = m.incident;
      const flags: string[] = [inc.reliability];
      if (inc.primarySource.isPaywalled) flags.push('Abonnement requis / partiel');
      if (inc.sirene.homonymyWarning) flags.push('Homonymie Sirene à confirmer');
      if (inc.dataOrigin === 'DEMO_ILLUSTRATION') flags.push('DÉMO');
      lines.push(
        `• [Réf. #${idx + 1}] ${inc.date} — ${inc.targetCompany} (${inc.location.departmentName}, NAF ${inc.sirene.nafCode}) [${flags.join(' | ')}] : ${m.reasons.join(' ; ')}. Source : ${inc.primarySource.mediaName} (${inc.primarySource.url})`
      );
    });
  } else {
    lines.push(
      '• Éléments insuffisants en sources ouvertes dans le corpus actuel pour établir un rapprochement.'
    );
  }

  lines.push('');
  lines.push(
    '2. Limites, fiabilité et garde-fous : Synthèse construite strictement par extraction mécanique sans reformulation générative. Aucune attribution étatique ou causale n’est affirmée. Toute fiche marquée [À RECOUPER], [Abonnement requis] ou [Homonymie Sirene] impose une vérification humaine préalable.'
  );
  lines.push('');
  lines.push(
    '3. Vigilance préventive : Vérifier la source primaire cliquable de chaque [Réf. #] avant toute diffusion institutionnelle ou sensibilisation de sous-traitants du même code NAF.'
  );

  return lines.join('\n');
}

export async function runAiRelaySynthesis(
  subject: string,
  matches: CorrelationMatch[],
  config: AiConfig
): Promise<AiRelayResult> {
  const fallbackChain: string[] = [];
  const contextMatches = matches.slice(0, 6);
  const allowedIncidents = contextMatches.map((m) => m.incident);

  // Mode Factuel Strict (Zéro IA générative — garanti sans hallucination)
  if (config.strictFactualOnly) {
    const text = buildDeterministicSynthesis(subject, matches);
    fallbackChain.push('Mode Factuel Strict (100 % extractif, aucune IA générative invoquée)');
    return {
      providerUsed: 'Moteur Factuel Extractif Strict (0 % hallucination)',
      fallbackChain,
      text,
      isOfflineDeterministic: true,
      audit: auditAiSynthesisText(text, allowedIncidents, 0.0)
    };
  }

  const compactContext = contextMatches
    .map(
      (m, idx) =>
        `[Réf. #${idx + 1}] Date: ${m.incident.date} | Entreprise: ${m.incident.targetCompany} | Zone: ${m.incident.location.departmentName} | NAF: ${m.incident.sirene.nafCode} | SIRET: ${m.incident.sirene.siret} | Force: ${m.strength} | Critères: ${m.reasons.join(' ; ')} | Fiabilité: ${m.incident.reliability}${m.incident.primarySource.isPaywalled ? ' | PAYWALL (ne pas extrapoler)' : ''}${m.incident.dataOrigin === 'DEMO_ILLUSTRATION' ? ' | SPÉCIMEN DÉMO' : ''} | Source: ${m.incident.primarySource.mediaName} (${m.incident.primarySource.url}) | Extrait verbatim: ${m.incident.excerptProof}`
    )
    .join('\n');

  const prompt = `Sujet du criblage : ${subject}\n\nCorpus sourcé strict (seules informations autorisées) :\n${
    compactContext || 'Aucun fait sourcé dans le corpus.'
  }\n\nRédige une synthèse strictement factuelle (max 220 mots) en citant [Réf. #N] pour chaque fait et sans rien inventer hors du corpus.`;

  const finalizeAiText = (raw: string, providerUsed: string): AiRelayResult => {
    const cleaned = sanitizeAiOutput(raw, allowedIncidents);
    const audit = auditAiSynthesisText(cleaned, allowedIncidents, 0.0);
    return {
      providerUsed,
      fallbackChain,
      text: cleaned,
      isOfflineDeterministic: false,
      audit
    };
  };

  // Mode souverain local uniquement (Ollama)
  if (config.sovereignLocalOnly) {
    try {
      fallbackChain.push('Priorité 4 : Ollama local (Température 0.0 · Mode souverain strict)');
      const raw = await callOllama(prompt, config);
      return finalizeAiText(raw, `Ollama local (${config.ollamaModel}) — Temp 0.0`);
    } catch (err) {
      fallbackChain.push(`Ollama indisponible (${(err as Error).message}) -> Moteur factuel extractif`);
      const text = buildDeterministicSynthesis(subject, matches);
      return {
        providerUsed: 'Moteur Factuel Extractif Strict (repli hors-ligne)',
        fallbackChain,
        text,
        isOfflineDeterministic: true,
        audit: auditAiSynthesisText(text, allowedIncidents, 0.0)
      };
    }
  }

  // Relais automatique 4 niveaux verrouillé à Température 0.0
  const providers: Array<{ label: string; run: () => Promise<string>; enabled: boolean }> = [
    {
      label: `Priorité 1 : Google AI Studio (${config.geminiModel}) — Temp 0.0`,
      enabled: Boolean(config.geminiApiKey.trim()),
      run: () => callGemini(prompt, config)
    },
    {
      label: `Priorité 2 : Groq (${config.groqModel}) — Temp 0.0`,
      enabled: Boolean(config.groqApiKey.trim()),
      run: () =>
        callOpenAiCompatible(
          'https://api.groq.com/openai/v1/chat/completions',
          config.groqApiKey,
          config.groqModel || 'llama-3.3-70b-versatile',
          'Groq',
          prompt
        )
    },
    {
      label: `Priorité 3A : OpenRouter (${config.openRouterModel}) — Temp 0.0`,
      enabled: Boolean(config.openRouterApiKey.trim()),
      run: () =>
        callOpenAiCompatible(
          'https://openrouter.ai/api/v1/chat/completions',
          config.openRouterApiKey,
          config.openRouterModel || 'meta-llama/llama-3.3-70b-instruct:free',
          'OpenRouter',
          prompt,
          { 'X-Title': 'Noctua IE' }
        )
    },
    {
      label: 'Priorité 3B : Mistral AI (mistral-small-latest) — Temp 0.0',
      enabled: Boolean(config.mistralApiKey.trim()),
      run: () =>
        callOpenAiCompatible(
          'https://api.mistral.ai/v1/chat/completions',
          config.mistralApiKey,
          'mistral-small-latest',
          'Mistral',
          prompt
        )
    },
    {
      label: `Priorité 4 : Ollama local (${config.ollamaModel}) — Temp 0.0`,
      enabled: Boolean(config.ollamaUrl.trim()),
      run: () => callOllama(prompt, config)
    }
  ];

  for (const provider of providers) {
    if (!provider.enabled) continue;
    try {
      const raw = await provider.run();
      fallbackChain.push(`${provider.label} -> Succès + Audit Anti-Hallucination`);
      return finalizeAiText(raw, provider.label);
    } catch (err) {
      fallbackChain.push(`${provider.label} -> Bascule (${(err as Error).message})`);
    }
  }

  fallbackChain.push('Moteur Factuel Extractif Strict -> Actif (aucune donnée envoyée)');
  const text = buildDeterministicSynthesis(subject, matches);
  return {
    providerUsed: 'Moteur Factuel Extractif Strict (0 % hallucination)',
    fallbackChain,
    text,
    isOfflineDeterministic: true,
    audit: auditAiSynthesisText(text, allowedIncidents, 0.0)
  };
}

export async function testOllamaConnection(
  ollamaUrl: string
): Promise<{ ok: boolean; models: string[]; message: string }> {
  try {
    const baseUrl = ollamaUrl.replace(/\/+$/, '');
    const res = await fetch(`${baseUrl}/api/tags`);
    if (!res.ok) return { ok: false, models: [], message: `Réponse HTTP ${res.status}` };
    const data = await res.json();
    const models = Array.isArray(data?.models) ? data.models.map((m: { name: string }) => m.name) : [];
    return {
      ok: true,
      models,
      message:
        models.length > 0
          ? `Connecté (${models.length} modèle(s) détecté(s))`
          : 'Connecté (aucun modèle téléchargé)'
    };
  } catch {
    return {
      ok: false,
      models: [],
      message: 'Ollama non joignable sur ce poste (vérifiez qu’Ollama est démarré et autorise CORS)'
    };
  }
}
