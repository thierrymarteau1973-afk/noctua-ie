import React, { useState } from 'react';
import {
  Mail,
  KeyRound,
  ShieldCheck,
  ArrowRight,
  RotateCcw,
  AlertTriangle,
  Lock,
  UserPlus,
  LogIn,
  Building2,
  User,
  Crown
} from 'lucide-react';
import {
  AuthIntent,
  AuthProviderConfig,
  createDirectAdminSession,
  DEFAULT_ADMIN_EMAIL,
  isAdminEmail,
  loadRegisteredUsers,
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
  const registeredUsers = loadRegisteredUsers();
  // Si aucun compte n'existe encore sur ce poste, ouvrir directement sur "S'inscrire"
  const [intent, setIntent] = useState<AuthIntent>(registeredUsers.length > 0 ? 'login' : 'signup');
  const [step, setStep] = useState<'form' | 'code'>('form');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [serviceUnit, setServiceUnit] = useState('');
  const [charterOk, setCharterOk] = useState(false);
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [localPreviewCode, setLocalPreviewCode] = useState<string | null>(null);

  const activeProvider = resolveActiveProvider(authConfig);

  const switchIntent = (next: AuthIntent) => {
    setIntent(next);
    setStep('form');
    setCode('');
    setErrorMsg(null);
    setInfoMsg(null);
    setLocalPreviewCode(null);
  };

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();

    // Dispense totale d'authentification OTP pour l'adresse administrateur
    if (isAdminEmail(email, authConfig)) {
      const adminSession = createDirectAdminSession(email);
      onAuthenticated(adminSession);
      return;
    }

    if (intent === 'signup' && !charterOk) {
      setErrorMsg('Veuillez accepter la charte OSINT / RGPD pour finaliser votre inscription.');
      return;
    }

    setErrorMsg(null);
    setInfoMsg(null);
    setLocalPreviewCode(null);
    setLoading(true);

    const res = await requestEmailOtpCode(email, authConfig, {
      intent,
      displayName,
      serviceUnit
    });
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
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-slate-700 bg-[#071020] px-6 py-4">
          <NoctuaLogo compact />
          <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-cyan-electric/70 bg-cyan-950/60 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-cyan-200">
            <Lock className="w-3.5 h-3.5" />
            Accès par Session
          </span>
        </div>

        {/* Deux gros boutons encadrés : Se connecter / S'inscrire */}
        <div className="grid grid-cols-2 gap-2.5 border-b-2 border-slate-700 bg-[#0A1324] px-6 py-3.5">
          <button
            type="button"
            onClick={() => switchIntent('login')}
            className={`inline-flex items-center justify-center gap-2 rounded-xl border-2 px-4 py-2.5 text-sm font-extrabold transition-all cursor-pointer ${
              intent === 'login'
                ? 'border-cyan-electric bg-cyan-500/25 text-white shadow-cyan-glow'
                : 'border-slate-500 bg-[#13213A] text-slate-200 hover:border-cyan-400 hover:text-white'
            }`}
          >
            <LogIn className="w-4 h-4 text-cyan-electric" />
            Se connecter
          </button>

          <button
            type="button"
            onClick={() => switchIntent('signup')}
            className={`inline-flex items-center justify-center gap-2 rounded-xl border-2 px-4 py-2.5 text-sm font-extrabold transition-all cursor-pointer ${
              intent === 'signup'
                ? 'border-emerald-400 bg-emerald-600/30 text-white shadow-lg'
                : 'border-slate-500 bg-[#13213A] text-slate-200 hover:border-emerald-400 hover:text-white'
            }`}
          >
            <UserPlus className="w-4 h-4 text-emerald-300" />
            S&apos;inscrire
          </button>
        </div>

        <div className="space-y-4 p-6">
          <div>
            <h1 className="text-lg font-extrabold text-white">
              {intent === 'signup'
                ? 'Créer votre session personnelle Noctua IE'
                : 'Se connecter à votre session personnelle'}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-200">
              {intent === 'signup'
                ? 'Renseignez votre adresse email professionnelle pour recevoir un code à 6 chiffres et ouvrir votre espace personnel cloisonné.'
                : 'Saisissez votre adresse email déjà inscrite pour recevoir un nouveau code à usage unique à 6 chiffres.'}
            </p>
          </div>

          {/* Statut du relais d'envoi email */}
          <div
            className={`rounded-xl border px-3.5 py-2 text-xs font-bold ${
              activeProvider === 'local_fallback'
                ? 'border-amber-400/80 bg-amber-950/45 text-amber-100'
                : 'border-emerald-400/80 bg-emerald-950/45 text-emerald-100'
            }`}
          >
            {activeProvider === 'supabase' && (
              <span>
                Relais Email actif : <strong>Supabase Auth OTP</strong> — code à 6 chiffres envoyé
                par email.
              </span>
            )}
            {activeProvider === 'emailjs' && (
              <span>
                Relais Email actif : <strong>EmailJS</strong> — code à 6 chiffres envoyé par email.
              </span>
            )}
            {activeProvider === 'local_fallback' && (
              <span>
                Mode autonome : code à 6 chiffres généré localement (connectez{' '}
                <strong>Supabase</strong> ou <strong>EmailJS</strong> dans{' '}
                <em>Configuration IA</em> pour l&apos;envoi réel par email).
              </span>
            )}
          </div>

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
            <div className="rounded-xl border-2 border-amber-400 bg-amber-950/60 p-3 text-center">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-200">
                Code à 6 chiffres (mode autonome en attente du relais Email)
              </div>
              <div className="mt-1 font-mono text-2xl font-extrabold tracking-[0.35em] text-white">
                {localPreviewCode}
              </div>
            </div>
          )}

          {step === 'form' ? (
            <form onSubmit={handleRequestCode} className="space-y-3.5">
              <div>
                <label
                  htmlFor="auth-email-input"
                  className="mb-1 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-cyan-200"
                >
                  <Mail className="w-4 h-4 text-cyan-electric" />
                  Adresse email professionnelle *
                </label>
                <input
                  id="auth-email-input"
                  type="email"
                  required
                  autoFocus
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ex. prenom.nom@service.fr"
                  className="stitch-input"
                />
              </div>

              {intent === 'signup' && (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="auth-name-input"
                        className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-200"
                      >
                        <User className="w-3.5 h-3.5 text-cyan-electric" />
                        Nom / Identifiant PDF
                      </label>
                      <input
                        id="auth-name-input"
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Ex. Référent Sûreté 64"
                        className="stitch-input py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="auth-unit-input"
                        className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-200"
                      >
                        <Building2 className="w-3.5 h-3.5 text-cyan-electric" />
                        Service / Unité
                      </label>
                      <input
                        id="auth-unit-input"
                        type="text"
                        value={serviceUnit}
                        onChange={(e) => setServiceUnit(e.target.value)}
                        placeholder="Ex. CECOP / Gendarmerie / Police"
                        className="stitch-input py-2 text-xs"
                      />
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border-2 border-slate-500 bg-[#101C33] p-3 text-xs text-slate-100 hover:border-cyan-electric">
                    <input
                      type="checkbox"
                      checked={charterOk}
                      onChange={(e) => setCharterOk(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-cyan-400"
                    />
                    <span>
                      J&apos;accepte la charte Noctua IE (sources ouvertes OSINT uniquement,
                      personnes morales exclusivement conformément au RGPD).
                    </span>
                  </label>
                </>
              )}

              <button
                type="submit"
                disabled={loading}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-xl border-2 px-4 py-3 text-sm font-extrabold transition-all cursor-pointer ${
                  intent === 'signup'
                    ? 'border-emerald-400 bg-emerald-600/35 text-white hover:bg-emerald-600/55'
                    : 'border-cyan-electric bg-cyan-500/20 text-white shadow-cyan-glow hover:bg-cyan-500/35'
                }`}
              >
                {intent === 'signup' ? (
                  <>
                    <UserPlus className="w-4 h-4 text-emerald-300" />
                    {loading
                      ? 'Envoi du code en cours...'
                      : "S'inscrire et recevoir mon code (6 chiffres)"}
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4 text-cyan-electric" />
                    {loading
                      ? 'Envoi du code en cours...'
                      : 'Se connecter et recevoir mon code (6 chiffres)'}
                  </>
                )}
                <ArrowRight className="w-4 h-4" />
              </button>

              {/* Accès direct 1 clic Administrateur (dispensé de code OTP) */}
              <div className="border-t border-slate-700 pt-3">
                <button
                  type="button"
                  onClick={() => onAuthenticated(createDirectAdminSession(DEFAULT_ADMIN_EMAIL))}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border-2 border-amber-400/90 bg-amber-950/45 px-4 py-2.5 text-xs font-extrabold text-amber-100 hover:bg-amber-900/60 hover:border-amber-300 transition-all cursor-pointer"
                >
                  <Crown className="w-4 h-4 text-amber-300" />
                  Accès direct Administrateur ({DEFAULT_ADMIN_EMAIL} — sans code)
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleVerifyCode} className="space-y-4">
              <div>
                <label
                  htmlFor="auth-code-input"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-cyan-200"
                >
                  <KeyRound className="w-4 h-4 text-cyan-electric" />
                  Code unique reçu par email sur {email}
                </label>
                <input
                  id="auth-code-input"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6,8}"
                  maxLength={8}
                  required
                  autoFocus
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                  placeholder="000000"
                  className="stitch-input text-center font-mono text-2xl tracking-[0.35em]"
                />
              </div>

              <button
                type="submit"
                disabled={loading || code.length < 6}
                className="stitch-btn-primary w-full py-3 text-sm disabled:opacity-50"
              >
                <ShieldCheck className="w-4 h-4 text-cyan-electric" />
                {loading
                  ? 'Vérification...'
                  : intent === 'signup'
                  ? "Finaliser mon inscription et ouvrir ma session"
                  : 'Valider le code et me connecter'}
              </button>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setStep('form');
                    setCode('');
                    setErrorMsg(null);
                    setInfoMsg(null);
                    setLocalPreviewCode(null);
                  }}
                  className="stitch-btn py-1.5 text-xs"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Modifier l&apos;adresse email
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={(e) => handleRequestCode(e)}
                  className="stitch-btn py-1.5 text-xs"
                >
                  Renvoyer un code
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
