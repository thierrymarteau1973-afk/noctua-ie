import React, { useMemo, useState } from 'react';
import {
  Mail,
  Lock,
  ShieldCheck,
  ArrowRight,
  AlertTriangle,
  UserPlus,
  LogIn,
  Building2,
  User,
  Eye,
  EyeOff,
  CheckCircle2,
  Circle
} from 'lucide-react';
import {
  hasAnyLocalAccount,
  isValidEmail,
  loginLocalUser,
  normalizeEmail,
  registerLocalUser,
  UserSession,
  validatePasswordStrength
} from '../services/localAuthService';
import { NoctuaLogo } from './NoctuaLogo';

interface AuthGateModalProps {
  onAuthenticated: (session: UserSession) => void;
}

type AuthMode = 'login' | 'signup';

export const AuthGateModal: React.FC<AuthGateModalProps> = ({ onAuthenticated }) => {
  // Si aucun compte n'existe encore sur ce navigateur, ouvrir sur "Inscription"
  const [mode, setMode] = useState<AuthMode>(() => (hasAnyLocalAccount() ? 'login' : 'signup'));

  // Champs communs / Inscription
  const [email, setEmail] = useState('');
  const [confirmEmail, setConfirmEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [serviceUnit, setServiceUnit] = useState('');
  const [charterOk, setCharterOk] = useState(false);

  // Affichage / masquage des mots de passe
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const pwCheck = useMemo(() => validatePasswordStrength(password), [password]);
  const emailsMatch =
    email.trim().length > 0 &&
    confirmEmail.trim().length > 0 &&
    normalizeEmail(email) === normalizeEmail(confirmEmail) &&
    isValidEmail(email);
  const passwordsMatch = password.length > 0 && confirmPassword.length > 0 && password === confirmPassword;

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrors([]);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors([]);

    if (mode === 'signup') {
      const localErrors: string[] = [];

      const cleanEmail = normalizeEmail(email);
      const cleanConfirm = normalizeEmail(confirmEmail);

      if (!cleanEmail) {
        localErrors.push('Veuillez saisir votre adresse e-mail.');
      } else if (!isValidEmail(cleanEmail)) {
        localErrors.push('L’adresse e-mail saisie n’est pas valide (exemple : prenom.nom@service.fr).');
      }

      if (!cleanConfirm) {
        localErrors.push('Veuillez confirmer votre adresse e-mail.');
      } else if (cleanEmail && cleanEmail !== cleanConfirm) {
        localErrors.push('Les deux adresses e-mail ne sont pas identiques.');
      }

      if (!password) {
        localErrors.push('Veuillez saisir un mot de passe.');
      } else if (!pwCheck.valid) {
        localErrors.push(
          `Mot de passe non conforme — il manque : ${pwCheck.missingCriteria.join(' ; ')}.`
        );
      }

      if (!confirmPassword) {
        localErrors.push('Veuillez confirmer votre mot de passe.');
      } else if (password && password !== confirmPassword) {
        localErrors.push('Les deux mots de passe ne sont pas identiques.');
      }

      if (!charterOk) {
        localErrors.push('Veuillez accepter la charte OSINT / RGPD pour finaliser votre inscription.');
      }

      if (localErrors.length > 0) {
        setErrors(localErrors);
        return;
      }

      setSubmitting(true);
      const res = await registerLocalUser({
        email,
        confirmEmail,
        password,
        confirmPassword,
        displayName,
        serviceUnit
      });
      setSubmitting(false);

      if (!res.ok || !res.session) {
        setErrors(res.errors);
        return;
      }

      onAuthenticated(res.session);
      return;
    }

    // Mode Connexion
    setSubmitting(true);
    const res = await loginLocalUser({ email, password });
    setSubmitting(false);

    if (!res.ok || !res.session) {
      setErrors(res.errors);
      return;
    }

    onAuthenticated(res.session);
  };

  return (
    <div className="fixed inset-0 z-[1600] flex items-center justify-center overflow-y-auto bg-[#040812] p-4">
      <div className="my-auto w-full max-w-lg overflow-hidden rounded-2xl border-2 border-cyan-electric bg-[#0D1628] shadow-2xl">
        {/* En-tête Noctua IE */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-slate-700 bg-[#071020] px-6 py-4">
          <NoctuaLogo compact />
          <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-cyan-electric/70 bg-cyan-950/60 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-cyan-200">
            <Lock className="w-3.5 h-3.5" />
            Accès Session Locale
          </span>
        </div>

        {/* Bascule rapide Connexion / Inscription */}
        <div className="grid grid-cols-2 gap-2.5 border-b-2 border-slate-700 bg-[#0A1324] px-6 py-3.5">
          <button
            type="button"
            onClick={() => switchMode('login')}
            className={`inline-flex items-center justify-center gap-2 rounded-xl border-2 px-4 py-2.5 text-sm font-extrabold transition-all cursor-pointer ${
              mode === 'login'
                ? 'border-cyan-electric bg-cyan-500/25 text-white shadow-cyan-glow'
                : 'border-slate-500 bg-[#13213A] text-slate-200 hover:border-cyan-400 hover:text-white'
            }`}
          >
            <LogIn className="w-4 h-4 text-cyan-electric" />
            Connexion
          </button>

          <button
            type="button"
            onClick={() => switchMode('signup')}
            className={`inline-flex items-center justify-center gap-2 rounded-xl border-2 px-4 py-2.5 text-sm font-extrabold transition-all cursor-pointer ${
              mode === 'signup'
                ? 'border-emerald-400 bg-emerald-600/30 text-white shadow-lg'
                : 'border-slate-500 bg-[#13213A] text-slate-200 hover:border-emerald-400 hover:text-white'
            }`}
          >
            <UserPlus className="w-4 h-4 text-emerald-300" />
            Inscription
          </button>
        </div>

        <div className="space-y-4 p-6">
          <div>
            <h1 className="text-lg font-extrabold text-white">
              {mode === 'signup'
                ? 'Créer votre compte personnel Noctua IE'
                : 'Connexion à votre session Noctua IE'}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-200">
              {mode === 'signup'
                ? 'Votre compte et vos dossiers de suivi sont enregistrés localement sur votre poste, en totale autonomie.'
                : 'Saisissez votre adresse e-mail et votre mot de passe pour ouvrir votre espace de travail cloisonné.'}
            </p>
          </div>

          {/* Messages d'erreur détaillés */}
          {errors.length > 0 && (
            <div
              role="alert"
              className="space-y-1.5 rounded-xl border-2 border-red-400 bg-red-950/75 p-3.5 text-xs font-bold text-red-100"
            >
              <div className="flex items-center gap-2 text-red-200">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-300" />
                <span>Impossible de valider — veuillez corriger les points suivants :</span>
              </div>
              <ul className="list-disc space-y-1 pl-6 text-red-100">
                {errors.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
            {/* Champ Adresse e-mail */}
            <div>
              <label
                htmlFor="auth-email-input"
                className="mb-1 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-cyan-200"
              >
                <Mail className="w-4 h-4 text-cyan-electric" />
                Adresse e-mail *
              </label>
              <input
                id="auth-email-input"
                type="email"
                autoComplete="email"
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ex. prenom.nom@service.fr"
                className="stitch-input"
              />
            </div>

            {/* Champ Confirmer l'adresse e-mail (Inscription uniquement) */}
            {mode === 'signup' && (
              <div>
                <label
                  htmlFor="auth-confirm-email-input"
                  className="mb-1 flex items-center justify-between gap-1.5 text-xs font-extrabold uppercase tracking-wider text-cyan-200"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="w-4 h-4 text-cyan-electric" />
                    Confirmer l&apos;adresse e-mail *
                  </span>
                  {confirmEmail.trim().length > 0 && (
                    <span
                      className={`text-[11px] normal-case font-bold ${
                        emailsMatch ? 'text-emerald-300' : 'text-red-300'
                      }`}
                    >
                      {emailsMatch ? '✓ Identiques' : '✗ Différentes ou invalides'}
                    </span>
                  )}
                </label>
                <input
                  id="auth-confirm-email-input"
                  type="email"
                  autoComplete="email"
                  value={confirmEmail}
                  onChange={(e) => setConfirmEmail(e.target.value)}
                  placeholder="Ressaisissez votre adresse e-mail"
                  className="stitch-input"
                />
              </div>
            )}

            {/* Champ Mot de passe */}
            <div>
              <label
                htmlFor="auth-password-input"
                className="mb-1 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-cyan-200"
              >
                <Lock className="w-4 h-4 text-cyan-electric" />
                Mot de passe *
              </label>
              <div className="relative">
                <input
                  id="auth-password-input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    mode === 'signup'
                      ? 'Ex. Noctua2026! (majuscule, minuscule, chiffre, spécial)'
                      : 'Votre mot de passe'
                  }
                  className="stitch-input pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md border border-slate-600 bg-[#13213A] p-1.5 text-slate-200 hover:border-cyan-electric hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Champ Confirmer le mot de passe + Checklist sécurité (Inscription uniquement) */}
            {mode === 'signup' && (
              <>
                <div>
                  <label
                    htmlFor="auth-confirm-password-input"
                    className="mb-1 flex items-center justify-between gap-1.5 text-xs font-extrabold uppercase tracking-wider text-cyan-200"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Lock className="w-4 h-4 text-cyan-electric" />
                      Confirmer le mot de passe *
                    </span>
                    {confirmPassword.length > 0 && (
                      <span
                        className={`text-[11px] normal-case font-bold ${
                          passwordsMatch ? 'text-emerald-300' : 'text-red-300'
                        }`}
                      >
                        {passwordsMatch ? '✓ Identiques' : '✗ Différents'}
                      </span>
                    )}
                  </label>
                  <div className="relative">
                    <input
                      id="auth-confirm-password-input"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ressaisissez votre mot de passe"
                      className="stitch-input pr-11"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      aria-label={
                        showConfirmPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md border border-slate-600 bg-[#13213A] p-1.5 text-slate-200 hover:border-cyan-electric hover:text-white cursor-pointer"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Indicateur en direct des règles de sécurité du mot de passe */}
                <div className="rounded-xl border border-slate-600 bg-[#081224] p-3 text-xs space-y-1.5">
                  <div className="font-extrabold text-cyan-200">
                    Critères de sécurité obligatoires du mot de passe :
                  </div>
                  <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                    {[
                      { ok: pwCheck.hasUpper, label: 'Au moins 1 majuscule (A-Z)' },
                      { ok: pwCheck.hasLower, label: 'Des lettres minuscules (a-z)' },
                      { ok: pwCheck.hasDigit, label: 'Des chiffres (0-9)' },
                      { ok: pwCheck.hasSpecial, label: '1 caractère spécial (! @ # $ % *...)' }
                    ].map((rule) => (
                      <div
                        key={rule.label}
                        className={`flex items-center gap-1.5 font-semibold ${
                          rule.ok ? 'text-emerald-300' : 'text-slate-300'
                        }`}
                      >
                        {rule.ok ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                        ) : (
                          <Circle className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                        )}
                        <span>{rule.label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Informations profil optionnelles pour les rapports PDF */}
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

                {/* Acceptation charte OSINT / RGPD */}
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border-2 border-slate-500 bg-[#101C33] p-3 text-xs text-slate-100 hover:border-cyan-electric">
                  <input
                    type="checkbox"
                    checked={charterOk}
                    onChange={(e) => setCharterOk(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-cyan-400"
                  />
                  <span>
                    J&apos;accepte la charte Noctua IE (sources ouvertes OSINT uniquement, personnes
                    morales exclusivement conformément au RGPD).
                  </span>
                </label>
              </>
            )}

            {/* Bouton principal de validation */}
            <button
              type="submit"
              disabled={submitting}
              className={`inline-flex w-full items-center justify-center gap-2 rounded-xl border-2 px-4 py-3 text-sm font-extrabold transition-all cursor-pointer disabled:opacity-60 ${
                mode === 'signup'
                  ? 'border-emerald-400 bg-emerald-600/35 text-white hover:bg-emerald-600/55'
                  : 'border-cyan-electric bg-cyan-500/20 text-white shadow-cyan-glow hover:bg-cyan-500/35'
              }`}
            >
              {mode === 'signup' ? (
                <>
                  <ShieldCheck className="w-4 h-4 text-emerald-300" />
                  {submitting ? 'Création du compte...' : 'Valider mon inscription et ouvrir ma session'}
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4 text-cyan-electric" />
                  {submitting ? 'Vérification...' : 'Se connecter'}
                </>
              )}
              <ArrowRight className="w-4 h-4" />
            </button>

            {/* Lien explicite de bascule en pied de formulaire */}
            <div className="border-t border-slate-700 pt-3 text-center">
              {mode === 'login' ? (
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="text-xs font-bold text-cyan-200 underline hover:text-cyan-electric cursor-pointer"
                >
                  Pas encore de compte sur ce poste ? Passer à l&apos;Inscription
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="text-xs font-bold text-cyan-200 underline hover:text-cyan-electric cursor-pointer"
                >
                  Vous avez déjà un compte ? Passer à la Connexion
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
