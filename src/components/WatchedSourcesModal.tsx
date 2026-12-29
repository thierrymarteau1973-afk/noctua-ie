import React, { useState } from 'react';
import {
  Radar,
  PlusCircle,
  Trash2,
  RefreshCw,
  ExternalLink,
  X,
  CheckCircle2,
  AlertTriangle,
  Globe,
  Rss,
  Newspaper,
  BookOpen,
  Clock
} from 'lucide-react';
import { WatchedUrlSource } from '../types';
import { formatParisTime } from '../services/customWatchService';
import { describeRecoveryMethod, MAX_RETRIES_PER_DAY } from '../services/rssReconnectService';

interface WatchedSourcesModalProps {
  sources: WatchedUrlSource[];
  scanning: boolean;
  onAddSource: (payload: { name: string; url: string; kind: WatchedUrlSource['kind'] }) => Promise<void>;
  onToggleSource: (id: string) => void;
  onDeleteSource: (id: string) => void;
  onScanNow: () => Promise<void>;
  onForceReconnectSource?: (id: string) => Promise<void>;
  onClose: () => void;
}

const KIND_OPTIONS: Array<{
  id: WatchedUrlSource['kind'];
  label: string;
  icon: React.ReactNode;
}> = [
  { id: 'media', label: 'Média / Presse', icon: <Newspaper className="w-3.5 h-3.5" /> },
  { id: 'site', label: 'Site Web', icon: <Globe className="w-3.5 h-3.5" /> },
  { id: 'blog', label: 'Blog / Veille', icon: <BookOpen className="w-3.5 h-3.5" /> },
  { id: 'rss', label: 'Flux RSS / Atom', icon: <Rss className="w-3.5 h-3.5" /> }
];

export const WatchedSourcesModal: React.FC<WatchedSourcesModalProps> = ({
  sources,
  scanning,
  onAddSource,
  onToggleSource,
  onDeleteSource,
  onScanNow,
  onForceReconnectSource,
  onClose
}) => {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [kind, setKind] = useState<WatchedUrlSource['kind']>('media');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const rawUrl = url.trim();
    if (!rawUrl) {
      setErrorMsg('Veuillez saisir l’URL du média, site ou blog à veiller.');
      return;
    }

    const normalizedUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    let parsed: URL;
    try {
      parsed = new URL(normalizedUrl);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        throw new Error('Protocole invalide');
      }
    } catch {
      setErrorMsg('Adresse URL invalide (exemple : https://www.cert.ssi.gouv.fr/feed/ ou https://www.lemagit.fr).');
      return;
    }

    if (sources.some((s) => s.url.toLowerCase() === parsed.href.toLowerCase())) {
      setErrorMsg('Cette URL est déjà enregistrée dans votre veille personnalisée.');
      return;
    }

    const cleanName = name.trim() || parsed.hostname.replace(/^www\./, '');
    setAdding(true);
    try {
      await onAddSource({ name: cleanName, url: parsed.href, kind });
      setName('');
      setUrl('');
    } finally {
      setAdding(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1500] flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Veiller une URL (média, site ou blog)"
        onClick={(e) => e.stopPropagation()}
        className="my-auto flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border-2 border-red-400 bg-[#0D1628] shadow-2xl"
      >
        {/* En-tête */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-slate-700 bg-[#071020] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-red-400 bg-red-600/25 text-red-300">
              <Radar className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-white">
                Veiller une URL — Média, Site Web ou Blog
              </h2>
              <p className="text-xs text-red-200">
                Les nouvelles publications apparaissent <strong>en rouge</strong> dans le fil
                d&apos;actualité en temps réel, datées et avec leur lien cliquable mis en évidence.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-lg border-2 border-slate-400 bg-[#14223B] px-2.5 py-1.5 text-xs font-bold text-white hover:border-cyan-electric cursor-pointer"
          >
            <X className="w-4 h-4" />
            Fermer
          </button>
        </div>

        {/* Corps défilant */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Formulaire d'ajout */}
          <form
            onSubmit={handleSubmit}
            className="space-y-3 rounded-xl border-2 border-cyan-electric/60 bg-[#081224] p-4"
          >
            <div className="text-xs font-extrabold uppercase tracking-wider text-cyan-electric">
              Enregistrer une nouvelle source à surveiller en continu
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-lg border-2 border-red-400 bg-red-950/70 p-2.5 text-xs font-bold text-red-100">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="watch-source-name"
                  className="mb-1 block text-xs font-bold text-slate-200"
                >
                  Nom du média / site / blog
                </label>
                <input
                  id="watch-source-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex. Blog Cyber Défense, Ouest-France..."
                  className="stitch-input py-2 text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-200">Type de source</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {KIND_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setKind(opt.id)}
                      className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-extrabold transition-all cursor-pointer ${
                        kind === opt.id
                          ? 'border-cyan-electric bg-cyan-500/20 text-white'
                          : 'border-slate-600 bg-[#101C33] text-slate-300 hover:border-cyan-400'
                      }`}
                    >
                      {opt.icon}
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="watch-source-url"
                className="mb-1 block text-xs font-bold text-cyan-200"
              >
                Adresse URL à veiller * (page d&apos;accueil, blog ou flux RSS)
              </label>
              <input
                id="watch-source-url"
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://www.cert.ssi.gouv.fr/feed/  ou  https://www.zataz.com"
                className="stitch-input py-2 font-mono text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-slate-300">
                Détection automatique des flux RSS/Atom et articles datés (zéro hallucination).
              </span>
              <button
                type="submit"
                disabled={adding || scanning}
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-red-400 bg-red-600/35 px-4 py-2 text-xs font-extrabold text-white hover:bg-red-600/55 transition-all cursor-pointer disabled:opacity-50"
              >
                <PlusCircle className="w-4 h-4 text-red-200" />
                {adding ? 'Collecte en cours...' : 'Enregistrer et veiller maintenant'}
              </button>
            </div>
          </form>

          {/* Liste des URLs surveillées */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">
                Vos URLs sous veille ({sources.length})
              </h3>
              {sources.length > 0 && (
                <button
                  type="button"
                  disabled={scanning}
                  onClick={() => onScanNow()}
                  className="stitch-btn-primary py-1.5 px-3 text-xs disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-cyan-electric ${scanning ? 'animate-spin' : ''}`} />
                  {scanning ? 'Actualisation...' : 'Scanner toutes mes URLs'}
                </button>
              )}
            </div>

            {sources.length === 0 ? (
              <div className="rounded-xl border border-slate-700 bg-[#0A1324] p-4 text-center text-xs text-slate-300">
                Aucune URL personnalisée enregistrée pour cette session. Ajoutez ci-dessus l&apos;adresse
                d&apos;un média, d&apos;un site spécialisé ou d&apos;un blog pour recevoir ses
                nouvelles publications <strong>en rouge</strong> dans votre fil d&apos;actualité.
              </div>
            ) : (
              <div className="space-y-2">
                {sources.map((src) => (
                  <div
                    key={src.id}
                    className={`rounded-xl border-2 p-3 transition-all ${
                      src.enabled
                        ? 'border-red-500/70 bg-red-950/20'
                        : 'border-slate-700 bg-[#0A1324] opacity-70'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-white">{src.name}</span>
                          <span className="rounded border border-red-400/80 bg-red-600/30 px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-red-100">
                            {src.kind}
                          </span>
                          {src.lastStatus === 'ok' && src.reconnectState !== 'fallback_active' && (
                            <span className="inline-flex items-center gap-1 rounded border border-emerald-400/80 bg-emerald-950/70 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                              <CheckCircle2 className="w-3 h-3" />
                              {src.articlesFound} publication(s)
                            </span>
                          )}
                          {src.reconnectState === 'fallback_active' && (
                            <span className="inline-flex items-center gap-1 rounded border border-amber-400/80 bg-amber-950/70 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                              <AlertTriangle className="w-3 h-3" />
                              Repli Google News ({src.articlesFound})
                            </span>
                          )}
                          {src.lastStatus === 'error' && src.reconnectState === 'deferred_next_day' && (
                            <span className="inline-flex items-center gap-1 rounded border border-orange-400/80 bg-orange-950/70 px-1.5 py-0.5 text-[10px] font-bold text-orange-200">
                              <Clock className="w-3 h-3" />
                              Reporté demain ({src.retryAttemptsToday ?? MAX_RETRIES_PER_DAY}/{src.maxRetriesPerDay ?? MAX_RETRIES_PER_DAY})
                            </span>
                          )}
                          {src.lastStatus === 'error' && src.reconnectState !== 'deferred_next_day' && (
                            <span className="inline-flex items-center gap-1 rounded border border-amber-400/80 bg-amber-950/70 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                              <AlertTriangle className="w-3 h-3" />
                              Bloqué · essai {src.retryAttemptsToday ?? 0}/{src.maxRetriesPerDay ?? MAX_RETRIES_PER_DAY}
                            </span>
                          )}
                          {src.recoveryMethod && (
                            <span className="rounded border border-cyan-500/50 bg-cyan-950/60 px-1.5 py-0.5 text-[10px] font-bold text-cyan-200">
                              {describeRecoveryMethod(src.recoveryMethod)}
                            </span>
                          )}
                        </div>

                        <a
                          href={src.resolvedUrl || src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-xs font-mono text-cyan-electric underline hover:text-cyan-200 break-all"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          {src.url}
                        </a>

                        <div className="mt-1 text-[11px] text-slate-300">
                          {src.lastCheckedAt
                            ? `Dernier contrôle : ${formatParisTime(src.lastCheckedAt)}`
                            : `Ajoutée le ${formatParisTime(src.addedAt)}`}
                          {src.lastMessage ? ` · ${src.lastMessage}` : ''}
                        </div>
                        {src.nextRetryAt && (src.lastStatus === 'error' || src.reconnectState === 'fallback_active') && (
                          <div className="mt-0.5 text-[11px] font-semibold text-amber-200">
                            {src.reconnectState === 'deferred_next_day'
                              ? `Prochaine tentative reportée au lendemain : ${formatParisTime(src.nextRetryAt)}`
                              : `Prochaine tentative automatique (+2h) : ${formatParisTime(src.nextRetryAt)}`}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {onForceReconnectSource && src.enabled && (
                          <button
                            type="button"
                            disabled={scanning}
                            onClick={() => onForceReconnectSource(src.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-400 bg-cyan-950/60 px-2.5 py-1 text-[11px] font-extrabold text-cyan-100 hover:bg-cyan-800/70 disabled:opacity-50 cursor-pointer"
                            title="Forcer immédiatement la reconnexion multi-canaux"
                          >
                            <RefreshCw className={`w-3 h-3 ${scanning ? 'animate-spin' : ''}`} />
                            Forcer
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onToggleSource(src.id)}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-extrabold cursor-pointer ${
                            src.enabled
                              ? 'border-emerald-400 bg-emerald-950/60 text-emerald-200 hover:bg-emerald-900/60'
                              : 'border-slate-500 bg-slate-800 text-slate-300 hover:text-white'
                          }`}
                        >
                          {src.enabled ? 'Active' : 'En pause'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSource(src.id)}
                          className="rounded-lg border border-red-500/70 bg-red-950/50 p-1.5 text-red-200 hover:bg-red-800/70 cursor-pointer"
                          title="Supprimer cette source"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
