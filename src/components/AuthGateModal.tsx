import React, { useState } from 'react';
import { Mail, KeyRound, ShieldCheck, ArrowRight, RotateCcw, AlertTriangle, Lock } from 'lucide-react';
import {
  AuthProviderConfig,
  requestEmailOtpCode,
  resolveActiveProvider,
  UserSession,
  verifyEmailOtpCode
} from '../services/emailOtpService';
import { NoctuaLogo } from './NoctuaLogo';

interface AuthGateModalProps {
  authConfig: AuthProviderConfig;
  onAuthenticated: (session: UserSession) => void;
}

export const AuthGateModal: React.FC<AuthGateModalProps> = ({ authConfig, onAuthenticated }) => {
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [localPreviewCode, setLocalPreviewCode] = useState<string | null>(null);

  const activeProvider = resolveActiveProvider(authConfig);

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setLocalPreviewCode(null);
    setLoading(true);

    const res = await requestEmailOtpCode(email, authConfig);
    setLoading(false);

    if (!res.ok) {
      setErrorMsg(res.message);
      return;
    }

    setInfoMsg(res.message);
    if (res.localPreviewCode) {
      setLocalPreviewCode(res.localPreviewCode);
    }
    setCode('');
    setStep('code');
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    const res = await verifyEmailOtpCode(email, code, authConfig);
    setLoading(false);

    if (!res.ok || !res.session) {
      setErrorMsg(res.message);
      return;
    }

    onAuthenticated(res.session);
  };

  return (
    <div className="fixed inset-0 z-[1600] flex items-center justify-center overflow-y-auto bg-[#040812] p-4">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border-2 border-cyan-electric bg-[#0D1628] shadow-2xl">
        {/* En-tête Noctua IE */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-slate-700 bg-[#071020] px-6 py-5">
          <NoctuaLogo compact />
          <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-cyan-electric/70 bg-cyan-950/60 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-cyan-200">
            <Lock className="w-3.5 h-3.5" />
            Session Individuelle
          </span>
        </div>

        <div className="space-y-5 p-6">
          <div>
            <h1 className="text-xl font-extrabold text-white">
              Connexion par adresse email &amp; code à usage unique
            </h1>
            <p className="mt-1 text-sm text-slate-200">
              Chaque utilisateur dispose de sa propre session cloisonnée (dossiers de suivi,
              Watchlist SIRET, listes de diffusion, flux RSS personnels et identifiant PDF).
            </p>
          </div>

          {/* Statut du relais d'envoi email */}
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-bold ${
              activeProvider === 'local_fallback'
                ? 'border-amber-400/80 bg-amber-950/45 text-amber-100'
                : 'border-emerald-400/80 bg-emerald-950/45 text-emerald-100'
            }`}
          >
            {activeProvider === 'supabase' && (
              <span>
                Relais Email actif : <strong>Supabase Auth OTP</strong> — code à 6 chiffres envoyé
                directement sur votre boîte mail.
              </span>
            )}
            {activeProvider === 'emailjs' && (
              <span>
                Relais Email actif : <strong>EmailJS</strong> — code à 6 chiffres envoyé directement
                sur votre boîte mail.
              </span>
            )}
            {activeProvider === 'local_fallback' && (
              <span>
                Relais email externe (Supabase ou EmailJS) non encore connecté : un code temporaire
                à 6 chiffres sera généré pour ouvrir votre session. Vous pourrez connecter l&apos;envoi
                email réel en 2 minutes dans <strong>Configuration IA → Authentification Email</strong>.
              </span>
            )}
          </div>

          {authConfig.allowedDomains.length > 0 && (
            <div className="text-xs font-semibold text-cyan-200">
              Domaines autorisés :{' '}
              <span className="font-mono text-white">{authConfig.allowedDomains.join(', ')}</span>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border-2 border-red-400 bg-red-950/70 p-3 text-xs font-bold text-red-100">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="rounded-xl border-2 border-cyan-electric/70 bg-cyan-950/45 p-3 text-xs font-bold text-cyan-100">
              {infoMsg}
            </div>
          )}

          {localPreviewCode && step === 'code' && (
            <div className="rounded-xl border-2 border-amber-400 bg-amber-950/60 p-3.5 text-center">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-200">
                Code de session temporaire (en attente du relais Email Supabase / EmailJS)
              </div>
              <div className="mt-1 font-mono text-2xl font-extrabold tracking-[0.35em] text-white">
                {localPreviewCode}
              </div>
            </div>
          )}

          {step === 'email' ? (
            <form onSubmit={handleRequestCode} className="space-y-4">
              <div>
                <label
                  htmlFor="auth-email-input"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-cyan-200"
                >
                  <Mail className="w-4 h-4 text-cyan-electric" />
                  Votre adresse email professionnelle
                </label>
                <input
                  id="auth-email-input"
                  type="email"
                  required
                  autoFocus
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ex. prenom.nom@service.fr"
                  className="stitch-input text-base"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="stitch-btn-primary w-full py-3 text-sm"
              >
                <Mail className="w-4 h-4 text-cyan-electric" />
                {loading ? 'Envoi du code en cours...' : 'Recevoir mon code de connexion (6 chiffres)'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyCode} className="space-y-4">
              <div>
                <label
                  htmlFor="auth-code-input"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-cyan-200"
                >
                  <KeyRound className="w-4 h-4 text-cyan-electric" />
                  Code de vérification à 6 chiffres envoyé à {email}
                </label>
                <input
                  id="auth-code-input"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  autoFocus
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="stitch-input text-center font-mono text-2xl tracking-[0.45em]"
                />
              </div>

              <button
                type="submit"
                disabled={loading || code.length !== 6}
                className="stitch-btn-primary w-full py-3 text-sm disabled:opacity-50"
              >
                <ShieldCheck className="w-4 h-4 text-cyan-electric" />
                {loading ? 'Vérification...' : 'Valider le code et ouvrir ma session'}
              </button>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setStep('email');
                    setCode('');
                    setErrorMsg(null);
                    setInfoMsg(null);
                    setLocalPreviewCode(null);
                  }}
                  className="stitch-btn py-1.5 text-xs"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Changer d&apos;adresse email
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={(e) => handleRequestCode(e)}
                  className="stitch-btn py-1.5 text-xs"
                >
                  Renvoyer un nouveau code
                </button>
              </div>
            </form>
          )}

          <p className="border-t border-slate-700 pt-3 text-[11px] text-slate-300">
            Outil d&apos;aide à la décision en sources ouvertes (OSINT) · Personnes morales
            uniquement (RGPD). Votre session est stockée séparément par adresse email.
          </p>
        </div>
      </div>
    </div>
  );
};
