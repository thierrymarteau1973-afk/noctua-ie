import React, { useEffect, useMemo, useState } from 'react';
import {
  Cpu,
  KeyRound,
  Server,
  Radio,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Save,
  Bot,
  PlusCircle,
  Trash2,
  ExternalLink,
  Search,
  Mail,
  Download
} from 'lucide-react';
import { AiConfig, RssFeedHealth } from '../../types';
import { testOllamaConnection } from '../../services/aiRelay';
import {
  AuthProviderConfig,
  AuthProviderMode,
  scopedStorageKey
} from '../../services/emailOtpService';

const LEGACY_CUSTOM_RSS = 'noctua_ie_custom_rss_v1';
const LEGACY_DISABLED_RSS = 'noctua_ie_disabled_rss_v1';

interface ConfigAiTabProps {
  userKey: string;
  userEmail: string;
  aiConfig: AiConfig;
  onSaveConfig: (next: AiConfig) => void;
  authConfig: AuthProviderConfig;
  onSaveAuthConfig: (next: AuthProviderConfig) => void;
  rssHealth: RssFeedHealth[];
}

export const ConfigAiTab: React.FC<ConfigAiTabProps> = ({
  userKey,
  userEmail,
  aiConfig,
  onSaveConfig,
  authConfig,
  onSaveAuthConfig,
  rssHealth
}) => {
  const [form, setForm] = useState<AiConfig>(aiConfig);
  const [authForm, setAuthForm] = useState<AuthProviderConfig>(authConfig);
  const [domainsInput, setDomainsInput] = useState(authConfig.allowedDomains.join(', '));
  const [authSavedNotice, setAuthSavedNotice] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [ollamaStatus, setOllamaStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [testingOllama, setTestingOllama] = useState(false);

  const customRssKey = scopedStorageKey(userKey, 'custom_rss');
  const disabledRssKey = scopedStorageKey(userKey, 'disabled_rss');

  useEffect(() => {
    setForm(aiConfig);
  }, [aiConfig]);

  useEffect(() => {
    setAuthForm(authConfig);
    setDomainsInput(authConfig.allowedDomains.join(', '));
  }, [authConfig]);

  // Gestion personnalisée des flux RSS + filtres sur les 81+ sources (cloisonné par session)
  const [customFeeds, setCustomFeeds] = useState<RssFeedHealth[]>(() => {
    try {
      const saved = localStorage.getItem(customRssKey) ?? localStorage.getItem(LEGACY_CUSTOM_RSS);
      return saved ? (JSON.parse(saved) as RssFeedHealth[]) : [];
    } catch {
      return [];
    }
  });
  const [disabledIds, setDisabledIds] = useState<string[]>(() => {
    try {
      const saved =
        localStorage.getItem(disabledRssKey) ?? localStorage.getItem(LEGACY_DISABLED_RSS);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const savedC = localStorage.getItem(customRssKey);
      const savedD = localStorage.getItem(disabledRssKey);
      setCustomFeeds(savedC ? (JSON.parse(savedC) as RssFeedHealth[]) : []);
      setDisabledIds(savedD ? (JSON.parse(savedD) as string[]) : []);
    } catch {
      setCustomFeeds([]);
      setDisabledIds([]);
    }
  }, [customRssKey, disabledRssKey]);
  const [tierFilter, setTierFilter] = useState<'ALL' | 'CUSTOM' | 1 | 2 | 3 | 4>('ALL');
  const [feedSearch, setFeedSearch] = useState('');
  const [newFeedName, setNewFeedName] = useState('');
  const [newFeedUrl, setNewFeedUrl] = useState('');
  const [newFeedRegion, setNewFeedRegion] = useState('');
  const [newFeedTier, setNewFeedTier] = useState<1 | 2 | 3 | 4>(1);
  const [feedFeedback, setFeedFeedback] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(customRssKey, JSON.stringify(customFeeds));
    } catch {
      // ignore
    }
  }, [customFeeds, customRssKey]);

  useEffect(() => {
    try {
      localStorage.setItem(disabledRssKey, JSON.stringify(disabledIds));
    } catch {
      // ignore
    }
  }, [disabledIds, disabledRssKey]);

  const handleSaveAuth = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedDomains = domainsInput
      .split(',')
      .map((d) => d.trim().toLowerCase().replace(/^@/, ''))
      .filter(Boolean);
    const nextCfg: AuthProviderConfig = {
      ...authForm,
      allowedDomains: cleanedDomains
    };
    onSaveAuthConfig(nextCfg);
    setAuthSavedNotice('Paramètres d’authentification Email OTP enregistrés.');
    setTimeout(() => setAuthSavedNotice(null), 4000);
  };

  const handleExportAuthConfigJson = () => {
    const cleanedDomains = domainsInput
      .split(',')
      .map((d) => d.trim().toLowerCase().replace(/^@/, ''))
      .filter(Boolean);
    const payload: AuthProviderConfig = {
      ...authForm,
      allowedDomains: cleanedDomains
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'auth-config.json';
    a.click();
    URL.revokeObjectURL(url);
    setAuthSavedNotice(
      'Fichier auth-config.json téléchargé : placez-le dans public/data/ de votre dépôt GitHub pour activer l’envoi réel des codes OTP pour tous vos collègues.'
    );
  };

  const allFeeds = useMemo(
    () =>
      [...customFeeds, ...rssHealth].map((f) => ({
        ...f,
        disabled: disabledIds.includes(f.id)
      })),
    [customFeeds, rssHealth, disabledIds]
  );

  const filteredFeeds = useMemo(() => {
    const q = feedSearch.trim().toLowerCase();
    return allFeeds.filter((f) => {
      if (tierFilter === 'CUSTOM' && !f.custom) return false;
      if (typeof tierFilter === 'number' && f.tier !== tierFilter) return false;
      if (!q) return true;
      return `${f.name} ${f.regionHint ?? ''} ${f.url} ${f.language}`
        .toLowerCase()
        .includes(q);
    });
  }, [allFeeds, tierFilter, feedSearch]);

  const handleAddCustomFeed = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFeedName.trim() || !newFeedUrl.trim()) return;
    try {
      const parsed = new URL(newFeedUrl.trim());
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        setFeedFeedback('URL invalide : utilisez un lien commençant par https://');
        return;
      }
      const tierLabels: Record<1 | 2 | 3 | 4, string> = {
        1: 'Niveau 1 — Presse départementale, régionale & Outre-mer',
        2: 'Niveau 2 — Presse nationale généraliste',
        3: 'Niveau 3 — Éco, industrie, cyber & officiels',
        4: 'Niveau 4 — Internationale, UE & Frontaliers'
      };
      const added: RssFeedHealth = {
        id: `rss-custom-${Date.now()}`,
        name: newFeedName.trim(),
        tier: newFeedTier,
        tierLabel: tierLabels[newFeedTier],
        regionHint: newFeedRegion.trim() || 'Flux personnel',
        url: parsed.href,
        language: 'FR',
        status: 'active',
        lastCollectedAt: new Date().toISOString(),
        articles24h: 0,
        latencyMs: 0,
        custom: true
      };
      setCustomFeeds((prev) => [added, ...prev]);
      setNewFeedName('');
      setNewFeedUrl('');
      setNewFeedRegion('');
      setFeedFeedback(`Flux personnel « ${added.name} » ajouté à votre veille locale.`);
      setTimeout(() => setFeedFeedback(null), 4000);
    } catch {
      setFeedFeedback('URL invalide : vérifiez le format du lien RSS.');
    }
  };

  const toggleFeedDisabled = (id: string) => {
    setDisabledIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveConfig(form);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  const handleTestOllama = async () => {
    setTestingOllama(true);
    const res = await testOllamaConnection(form.ollamaUrl);
    setOllamaStatus({ ok: res.ok, message: res.message });
    if (res.ok && res.models.length > 0 && !res.models.includes(form.ollamaModel)) {
      setForm((prev) => ({ ...prev, ollamaModel: res.models[0] }));
    }
    setTestingOllama(false);
  };

  const activeCount = allFeeds.filter((f) => f.status === 'active' && !f.disabled).length;
  const errorCount = allFeeds.filter((f) => f.status === 'error' && !f.disabled).length;

  return (
    <div className="space-y-4">
      {/* Nouveau bloc : Configuration de l'Authentification par Email + Code OTP à 6 chiffres */}
      <section className="stitch-panel border-2 border-cyan-electric/70 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700 pb-3">
          <div>
            <h2 className="inline-flex items-center gap-2 text-base font-extrabold text-white">
              <Mail className="w-5 h-5 text-cyan-electric" />
              Authentification par Email &amp; Envoi de Code OTP (Sessions Individuelles)
            </h2>
            <p className="text-xs text-slate-200">
              Session active : <strong className="text-cyan-electric">{userEmail}</strong> · Connectez
              un relais gratuit (<strong>Supabase Auth</strong> ou <strong>EmailJS</strong>) pour
              envoyer automatiquement un vrai code à 6 chiffres par email à chaque utilisateur.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportAuthConfigJson}
              className="stitch-btn py-1.5 text-xs"
            >
              <Download className="w-3.5 h-3.5 text-cyan-electric" />
              Exporter auth-config.json (GitHub)
            </button>
          </div>
        </div>

        {authSavedNotice && (
          <div className="rounded-lg border-2 border-emerald-400 bg-emerald-950/65 px-3.5 py-2 text-xs font-bold text-emerald-100">
            {authSavedNotice}
          </div>
        )}

        <form onSubmit={handleSaveAuth} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-200">
                Relais d&apos;envoi des codes par email
              </label>
              <select
                value={authForm.provider}
                onChange={(e) =>
                  setAuthForm((p) => ({ ...p, provider: e.target.value as AuthProviderMode }))
                }
                className="stitch-input py-2 text-xs font-bold"
              >
                <option value="supabase" className="bg-obsidian-900 text-white">
                  Supabase Auth OTP (Gratuit — 50 000 utilisateurs/mois, recommandé)
                </option>
                <option value="emailjs" className="bg-obsidian-900 text-white">
                  EmailJS (Gratuit — 200 emails/mois, clé publique GitHub Pages)
                </option>
                <option value="local_fallback" className="bg-obsidian-900 text-white">
                  Mode autonome local (code affiché à l&apos;écran avant branchement email)
                </option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-200">
                Restriction aux domaines autorisés (facultatif, séparés par virgule)
              </label>
              <input
                type="text"
                value={domainsInput}
                onChange={(e) => setDomainsInput(e.target.value)}
                placeholder="Ex. interieur.gouv.fr, gendarmerie.interieur.gouv.fr (vide = tous)"
                className="stitch-input py-2 text-xs"
              />
            </div>
          </div>

          {authForm.provider === 'supabase' && (
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-cyan-electric/50 bg-obsidian-900 p-3.5 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-cyan-200">
                  Supabase Project URL
                </label>
                <input
                  type="url"
                  value={authForm.supabaseUrl}
                  onChange={(e) => setAuthForm((p) => ({ ...p, supabaseUrl: e.target.value }))}
                  placeholder="https://xxxxxxxx.supabase.co"
                  className="stitch-input py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-cyan-200">
                  Supabase Publishable / Anon Key (clé publique autorisée côté navigateur)
                </label>
                <input
                  type="text"
                  value={authForm.supabaseAnonKey}
                  onChange={(e) => setAuthForm((p) => ({ ...p, supabaseAnonKey: e.target.value }))}
                  placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6..."
                  className="stitch-input py-2 font-mono text-xs"
                />
              </div>
            </div>
          )}

          {authForm.provider === 'emailjs' && (
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-cyan-electric/50 bg-obsidian-900 p-3.5 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-cyan-200">
                  EmailJS Service ID
                </label>
                <input
                  type="text"
                  value={authForm.emailjsServiceId}
                  onChange={(e) => setAuthForm((p) => ({ ...p, emailjsServiceId: e.target.value }))}
                  placeholder="service_xxxxxx"
                  className="stitch-input py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-cyan-200">
                  EmailJS Template ID (variables : to_email, otp_code)
                </label>
                <input
                  type="text"
                  value={authForm.emailjsTemplateId}
                  onChange={(e) =>
                    setAuthForm((p) => ({ ...p, emailjsTemplateId: e.target.value }))
                  }
                  placeholder="template_xxxxxx"
                  className="stitch-input py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-cyan-200">
                  EmailJS Public Key
                </label>
                <input
                  type="text"
                  value={authForm.emailjsPublicKey}
                  onChange={(e) => setAuthForm((p) => ({ ...p, emailjsPublicKey: e.target.value }))}
                  placeholder="Votre clé publique EmailJS"
                  className="stitch-input py-2 font-mono text-xs"
                />
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <button type="submit" className="stitch-btn-primary py-2 text-xs">
              <Save className="w-4 h-4 text-cyan-electric" />
              Enregistrer la configuration Email OTP
            </button>
          </div>
        </form>
      </section>

      {/* Architecture 4 Agents + Relais IA Gratuit BYOK */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <form onSubmit={handleSave} className="stitch-panel space-y-4 p-5 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 pb-3">
            <div>
              <h2 className="inline-flex items-center gap-2 text-base font-extrabold text-white">
                <KeyRound className="w-5 h-5 text-cyan-electric" />
                Relais IA Gratuit (BYOK + Fallback automatique HTTP 429)
              </h2>
              <p className="text-xs text-slate-300">
                Clés stockées exclusivement dans le navigateur local (jamais envoyées sur GitHub).
              </p>
            </div>
            <button type="submit" className="stitch-btn-primary">
              <Save className="w-4 h-4 text-cyan-electric" />
              Enregistrer
            </button>
          </div>

          {savedNotice && (
            <div className="rounded-lg border border-emerald-400 bg-emerald-950/70 px-3.5 py-2 text-xs font-bold text-emerald-200">
              Configuration enregistrée localement sur ce poste.
            </div>
          )}

          {/* Bouclier Anti-Hallucination : Mode Factuel Strict (Zéro IA générative) */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-cyan-electric/80 bg-cyan-950/30 p-3.5">
            <div>
              <div className="text-sm font-extrabold text-cyan-electric">
                Mode Factuel Strict — Zéro IA générative (Anti-Hallucination absolu)
              </div>
              <p className="text-xs text-slate-200">
                Activé par défaut : toutes les synthèses sont assemblées mécaniquement à partir des
                seuls faits sourcés et URL vérifiées. Décochez uniquement si vous souhaitez une
                reformulation assistée (verrouillée à Température 0.0 + filtre post-génération).
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border-2 border-cyan-electric bg-obsidian-900 px-3 py-1.5 text-xs font-extrabold text-white">
              <input
                type="checkbox"
                checked={form.strictFactualOnly}
                onChange={(e) => setForm((p) => ({ ...p, strictFactualOnly: e.target.checked }))}
                className="h-4 w-4 accent-cyan-400"
              />
              {form.strictFactualOnly ? 'ACTIVÉ (0 % IA)' : 'IA CONTRÔLÉE (T=0.0)'}
            </label>
          </div>

          {/* Mode souverain local uniquement */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-emerald-500/70 bg-emerald-950/30 p-3.5">
            <div>
              <div className="text-sm font-extrabold text-emerald-200">
                Mode Souverain Local uniquement (Ollama hors-ligne)
              </div>
              <p className="text-xs text-slate-200">
                Bloque tout appel vers les API cloud. Recommandé pour l&apos;analyse de signalements
                terrain sensibles.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border-2 border-emerald-400 bg-obsidian-900 px-3 py-1.5 text-xs font-extrabold text-white">
              <input
                type="checkbox"
                checked={form.sovereignLocalOnly}
                onChange={(e) => setForm((p) => ({ ...p, sovereignLocalOnly: e.target.checked }))}
                className="h-4 w-4 accent-emerald-400"
              />
              {form.sovereignLocalOnly ? 'ACTIVÉ' : 'DÉSACTIVÉ'}
            </label>
          </div>

          {/* Identifiant analyste (pour en-tête PDF) */}
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-200">
              Identifiant Analyste (affiché dans l&apos;en-tête institutionnel des exports PDF)
            </label>
            <input
              type="text"
              value={form.analystId}
              onChange={(e) => setForm((p) => ({ ...p, analystId: e.target.value }))}
              placeholder="Ex. REF-SURETE-64 / CECOP-01"
              className="stitch-input"
            />
          </div>

          {/* 4 niveaux de priorité */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-slate-700 bg-obsidian-900 p-3 space-y-2">
              <div className="text-xs font-extrabold text-cyan-electric">
                Priorité 1 — Google AI Studio (Gemini Flash)
              </div>
              <input
                type="password"
                value={form.geminiApiKey}
                onChange={(e) => setForm((p) => ({ ...p, geminiApiKey: e.target.value }))}
                placeholder="Clé API gratuite Google AI Studio (AIza...)"
                className="stitch-input py-2 text-xs"
              />
              <input
                type="text"
                value={form.geminiModel}
                onChange={(e) => setForm((p) => ({ ...p, geminiModel: e.target.value }))}
                placeholder="gemini-2.0-flash ou gemini-2.0-flash-lite"
                className="stitch-input py-1.5 font-mono text-xs"
              />
            </div>

            <div className="rounded-xl border border-slate-700 bg-obsidian-900 p-3 space-y-2">
              <div className="text-xs font-extrabold text-cyan-electric">
                Priorité 2 — Groq (Llama / Qwen rapide)
              </div>
              <input
                type="password"
                value={form.groqApiKey}
                onChange={(e) => setForm((p) => ({ ...p, groqApiKey: e.target.value }))}
                placeholder="Clé API gratuite Groq (gsk_...)"
                className="stitch-input py-2 text-xs"
              />
              <input
                type="text"
                value={form.groqModel}
                onChange={(e) => setForm((p) => ({ ...p, groqModel: e.target.value }))}
                placeholder="llama-3.3-70b-versatile"
                className="stitch-input py-1.5 font-mono text-xs"
              />
            </div>

            <div className="rounded-xl border border-slate-700 bg-obsidian-900 p-3 space-y-2">
              <div className="text-xs font-extrabold text-cyan-electric">
                Priorité 3 — OpenRouter (modèles :free) ou Mistral
              </div>
              <input
                type="password"
                value={form.openRouterApiKey}
                onChange={(e) => setForm((p) => ({ ...p, openRouterApiKey: e.target.value }))}
                placeholder="Clé OpenRouter (sk-or-...)"
                className="stitch-input py-2 text-xs"
              />
              <input
                type="password"
                value={form.mistralApiKey}
                onChange={(e) => setForm((p) => ({ ...p, mistralApiKey: e.target.value }))}
                placeholder="Ou clé API Mistral (secours 3B)"
                className="stitch-input py-2 text-xs"
              />
            </div>

            <div className="rounded-xl border-2 border-emerald-500/60 bg-obsidian-900 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-xs font-extrabold text-emerald-300">
                  <Server className="w-3.5 h-3.5" />
                  Priorité 4 — Ollama Local (Souverain)
                </span>
                <button
                  type="button"
                  onClick={handleTestOllama}
                  disabled={testingOllama}
                  className="stitch-btn py-1 px-2 text-[11px]"
                >
                  {testingOllama ? 'Test...' : 'Tester Ollama'}
                </button>
              </div>
              <input
                type="text"
                value={form.ollamaUrl}
                onChange={(e) => setForm((p) => ({ ...p, ollamaUrl: e.target.value }))}
                placeholder="http://localhost:11434"
                className="stitch-input py-1.5 font-mono text-xs"
              />
              <input
                type="text"
                value={form.ollamaModel}
                onChange={(e) => setForm((p) => ({ ...p, ollamaModel: e.target.value }))}
                placeholder="mistral, llama3.1, qwen2.5..."
                className="stitch-input py-1.5 font-mono text-xs"
              />
              {ollamaStatus && (
                <div
                  className={`text-[11px] font-bold ${
                    ollamaStatus.ok ? 'text-emerald-300' : 'text-amber-300'
                  }`}
                >
                  {ollamaStatus.message}
                </div>
              )}
            </div>
          </div>
        </form>

        {/* Architecture des 4 Agents Spécialisés & 6 Garde-fous */}
        <div className="stitch-panel space-y-3 p-5 xl:col-span-5">
          <h2 className="inline-flex items-center gap-2 border-b border-slate-700 pb-2.5 text-base font-extrabold text-white w-full">
            <Bot className="w-5 h-5 text-cyan-electric" />
            Architecture Multi-Agents &amp; 6 Garde-fous
          </h2>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {[
              {
                name: '1. Agent Veilleur',
                role: 'Collecte RSS 4 niveaux (81 flux PQR/PQD, Outre-mer, officiels), BODACC, GDELT et CERT-FR.'
              },
              {
                name: '2. Agent Extracteur',
                role: 'Produit une fiche JSON normée (GPS, adresse, contact, preuve, source libre).'
              },
              {
                name: '3. Agent Qualificateur',
                role: 'Enrichit via Sirene/INSEE, détecte les homonymies et calcule la sensibilité.'
              },
              {
                name: '4. Agent Corrélateur',
                role: 'Criblage multi-critères FR/EN et alertes automatiques sur dossiers ouverts.'
              }
            ].map((ag) => (
              <div key={ag.name} className="rounded-xl border border-slate-700 bg-obsidian-900 p-3">
                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-cyan-electric">
                  <Cpu className="w-3.5 h-3.5" />
                  {ag.name}
                </div>
                <p className="mt-1 text-[11px] text-slate-200">{ag.role}</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-700 bg-obsidian-950 p-3.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase text-emerald-300">
              <ShieldCheck className="w-4 h-4" />6 Garde-fous actifs en permanence
            </div>
            <ul className="mt-2 space-y-1 text-[11px] text-slate-200">
              <li>• <strong>A.</strong> Dédoublonnage strict &amp; 1 seul lien vers la source la plus libre.</li>
              <li>• <strong>B.</strong> Paywalls signalés [Contenu partiel / Abonnement requis] sans extrapolation.</li>
              <li>• <strong>C.</strong> Contrôle homonymie Sirene/INSEE (nom + département + NAF).</li>
              <li>• <strong>D.</strong> Vocabulaire prudent anti-hallucination (zéro attribution non prouvée).</li>
              <li>• <strong>E.</strong> Normalisation bilingue FR/EN (rançongiciel/ransomware, drone/UAV).</li>
              <li>• <strong>F.</strong> Moniteur de santé temps réel de chaque flux RSS ci-dessous.</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Garde-fou F : Moniteur de santé des flux RSS + Gestionnaire de flux personnalisés */}
      <section className="stitch-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700 pb-3">
          <div>
            <h2 className="inline-flex items-center gap-2 text-base font-extrabold text-white">
              <Radio className="w-5 h-5 text-cyan-electric" />
              Moniteur &amp; Gestion des Flux RSS ({allFeeds.length} sources — PQR/PQD, Outre-mer, Officiels &amp; UE)
            </h2>
            <p className="text-xs text-slate-300">
              Couverture complète de la presse départementale, régionale, ultramarine, nationale,
              officielle (CERT-FR, ENISA, CISA, BODACC) et européenne. Ajoutez ou désactivez vos
              propres flux ci-dessous.
            </p>
          </div>

          <div className="flex items-center gap-3 text-xs font-extrabold">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/70 bg-emerald-950/60 px-3 py-1.5 text-emerald-200">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
              {activeCount} actifs
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/70 bg-red-950/60 px-3 py-1.5 text-red-200">
              <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
              {errorCount} en erreur
            </span>
          </div>
        </div>

        {/* Formulaire d'ajout de flux RSS personnalisé */}
        <form
          onSubmit={handleAddCustomFeed}
          className="grid grid-cols-1 gap-2 rounded-xl border border-cyan-electric/50 bg-obsidian-900 p-3 md:grid-cols-12"
        >
          <input
            type="text"
            required
            value={newFeedName}
            onChange={(e) => setNewFeedName(e.target.value)}
            placeholder="Nom du média / flux RSS personnalisé..."
            className="stitch-input py-1.5 text-xs md:col-span-3"
          />
          <input
            type="url"
            required
            value={newFeedUrl}
            onChange={(e) => setNewFeedUrl(e.target.value)}
            placeholder="https://exemple.fr/rss.xml"
            className="stitch-input py-1.5 font-mono text-xs md:col-span-4"
          />
          <input
            type="text"
            value={newFeedRegion}
            onChange={(e) => setNewFeedRegion(e.target.value)}
            placeholder="Département / Région / Secteur..."
            className="stitch-input py-1.5 text-xs md:col-span-2"
          />
          <select
            value={newFeedTier}
            onChange={(e) => setNewFeedTier(Number(e.target.value) as 1 | 2 | 3 | 4)}
            className="stitch-input py-1.5 text-xs md:col-span-1"
          >
            <option value={1} className="bg-obsidian-900">Niv. 1</option>
            <option value={2} className="bg-obsidian-900">Niv. 2</option>
            <option value={3} className="bg-obsidian-900">Niv. 3</option>
            <option value={4} className="bg-obsidian-900">Niv. 4</option>
          </select>
          <button type="submit" className="stitch-btn-primary py-1.5 text-xs md:col-span-2">
            <PlusCircle className="w-3.5 h-3.5 text-cyan-electric" />
            Ajouter ce flux
          </button>
        </form>

        {feedFeedback && (
          <div className="rounded-lg border border-emerald-400 bg-emerald-950/60 px-3 py-2 text-xs font-bold text-emerald-200">
            {feedFeedback}
          </div>
        )}

        {/* Barre de filtres par niveau + recherche */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'ALL', label: `Tous (${allFeeds.length})` },
                { id: 1, label: `Niv. 1 PQR / PQD / Outre-mer (${allFeeds.filter((f) => f.tier === 1).length})` },
                { id: 2, label: `Niv. 2 National (${allFeeds.filter((f) => f.tier === 2).length})` },
                { id: 3, label: `Niv. 3 Éco / Cyber / Officiels (${allFeeds.filter((f) => f.tier === 3).length})` },
                { id: 4, label: `Niv. 4 UE & Frontaliers (${allFeeds.filter((f) => f.tier === 4).length})` },
                { id: 'CUSTOM', label: `Mes flux (${customFeeds.length})` }
              ] as const
            ).map((btn) => (
              <button
                key={String(btn.id)}
                type="button"
                onClick={() => setTierFilter(btn.id)}
                className={`rounded-lg border-2 px-2.5 py-1 text-xs font-bold ${
                  tierFilter === btn.id
                    ? 'border-cyan-electric bg-cyan-500/20 text-white'
                    : 'border-slate-600 bg-obsidian-900 text-slate-300 hover:border-cyan-400'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-cyan-electric" />
            <input
              type="text"
              value={feedSearch}
              onChange={(e) => setFeedSearch(e.target.value)}
              placeholder="Filtrer (ex. 64, Bretagne, Guyane, BODACC)..."
              className="stitch-input py-1.5 pl-8 text-xs"
            />
          </div>
        </div>

        <div className="max-h-[460px] overflow-auto">
          <table className="w-full min-w-[900px] border-collapse text-left text-xs">
            <thead className="sticky top-0 bg-obsidian-900">
              <tr className="border-b-2 border-slate-700 text-[11px] uppercase tracking-wider text-slate-300">
                <th className="py-2.5 pr-3">Voyant</th>
                <th className="py-2.5 pr-3">Source média / officielle</th>
                <th className="py-2.5 pr-3">Couverture / Territoire</th>
                <th className="py-2.5 pr-3">Niveau</th>
                <th className="py-2.5 pr-3">Dernier article</th>
                <th className="py-2.5 pr-3">Vol. 24h</th>
                <th className="py-2.5 pr-3">Diagnostic / Lien RSS</th>
                <th className="py-2.5">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {filteredFeeds.map((feed) => (
                <tr key={feed.id} className={`hover:bg-obsidian-800/60 ${feed.disabled ? 'opacity-45' : ''}`}>
                  <td className="py-2 pr-3">
                    {feed.disabled ? (
                      <span className="rounded-full border border-slate-500 bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-slate-300">
                        Désactivé
                      </span>
                    ) : feed.status === 'active' ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/80 bg-emerald-950/70 px-2 py-0.5 font-extrabold text-emerald-200">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        Actif
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-red-400/80 bg-red-950/70 px-2 py-0.5 font-extrabold text-red-200">
                        <XCircle className="w-3.5 h-3.5 text-red-400" />
                        Erreur
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-3 font-bold text-white">
                    {feed.name}
                    {feed.custom && (
                      <span className="ml-1.5 rounded bg-cyan-900 px-1.5 py-0.5 text-[10px] text-cyan-200">
                        Perso
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-3 text-cyan-200">{feed.regionHint ?? '—'}</td>
                  <td className="py-2 pr-3 font-mono text-slate-300">
                    N{feed.tier} · {feed.language}
                  </td>
                  <td className="py-2 pr-3 font-mono text-slate-200">
                    {new Date(feed.lastCollectedAt).toLocaleDateString('fr-FR')}
                  </td>
                  <td className="py-2 pr-3 font-mono font-bold text-white">{feed.articles24h}</td>
                  <td className="py-2 pr-3">
                    <a
                      href={feed.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-cyan-electric underline hover:text-cyan-200"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      Flux RSS
                    </a>
                    {feed.status === 'error' && feed.errorMessage && (
                      <div className="text-[10px] font-semibold text-red-300">{feed.errorMessage}</div>
                    )}
                  </td>
                  <td className="py-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleFeedDisabled(feed.id)}
                        className="rounded border border-slate-500 bg-obsidian-900 px-2 py-0.5 text-[10px] font-bold text-white hover:border-cyan-electric"
                      >
                        {feed.disabled ? 'Activer' : 'Pause'}
                      </button>
                      {feed.custom && (
                        <button
                          type="button"
                          onClick={() =>
                            setCustomFeeds((prev) => prev.filter((x) => x.id !== feed.id))
                          }
                          className="rounded border border-red-500 bg-red-950/60 p-1 text-red-200 hover:bg-red-900"
                          title="Supprimer ce flux personnalisé"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
