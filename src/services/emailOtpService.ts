/**
 * Service d'authentification par Email + Code OTP à 6 chiffres
 * et d'isolation stricte des sessions utilisateur par adresse email.
 *
 * Supporte 3 modes transparents :
 *  1. Supabase Auth Email OTP (gratuit, envoi & vérification sécurisés côté serveur)
 *  2. EmailJS (gratuit 200 mails/mois, clé publique dédiée aux sites statiques GitHub Pages)
 *  3. Mode autonome local (tant qu'aucun relais email n'est configuré, évite tout blocage)
 */

export type AuthProviderMode = 'supabase' | 'emailjs' | 'local_fallback';

export interface AuthProviderConfig {
  provider: AuthProviderMode;
  allowedDomains: string[]; // Optionnel : ex. ["interieur.gouv.fr", "gendarmerie.interieur.gouv.fr"]
  supabaseUrl: string;
  supabaseAnonKey: string;
  emailjsServiceId: string;
  emailjsTemplateId: string;
  emailjsPublicKey: string;
}

export interface UserSession {
  email: string;
  userKey: string; // Clé unique dérivée de l'email pour isoler les données de session
  authenticatedAt: string;
  providerUsed: AuthProviderMode;
}

export const DEFAULT_AUTH_CONFIG: AuthProviderConfig = {
  provider: 'local_fallback',
  allowedDomains: [],
  supabaseUrl: '',
  supabaseAnonKey: '',
  emailjsServiceId: '',
  emailjsTemplateId: '',
  emailjsPublicKey: ''
};

const STORAGE_SESSION = 'noctua_ie_active_session_v1';
const STORAGE_AUTH_CONFIG = 'noctua_ie_auth_config_v1';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizeEmail(email));
}

export function deriveUserKey(email: string): string {
  const clean = normalizeEmail(email);
  // Empreinte déterministe compacte pour cloisonner le localStorage par adresse email
  let h1 = 0x811c9dc5;
  for (let i = 0; i < clean.length; i++) {
    h1 ^= clean.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  const safePrefix = clean.replace(/[^a-z0-9]/g, '_').slice(0, 18);
  return `${safePrefix}_${(h1 >>> 0).toString(36)}`;
}

export function scopedStorageKey(userKey: string, namespace: string): string {
  return `noctua_ie_u_${userKey}_${namespace}`;
}

export function loadActiveSession(): UserSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_SESSION);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserSession;
    if (!parsed?.email || !parsed?.userKey) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveActiveSession(session: UserSession): void {
  try {
    localStorage.setItem(STORAGE_SESSION, JSON.stringify(session));
  } catch {
    // ignore storage quota errors
  }
}

export function clearActiveSession(): void {
  try {
    localStorage.removeItem(STORAGE_SESSION);
  } catch {
    // ignore
  }
}

export function loadLocalAuthConfig(): AuthProviderConfig | null {
  try {
    const raw = localStorage.getItem(STORAGE_AUTH_CONFIG);
    if (!raw) return null;
    return { ...DEFAULT_AUTH_CONFIG, ...(JSON.parse(raw) as Partial<AuthProviderConfig>) };
  } catch {
    return null;
  }
}

export function saveLocalAuthConfig(cfg: AuthProviderConfig): void {
  try {
    localStorage.setItem(STORAGE_AUTH_CONFIG, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

export async function loadEffectiveAuthConfig(): Promise<AuthProviderConfig> {
  const local = loadLocalAuthConfig();
  try {
    const res = await fetch('./data/auth-config.json');
    if (res.ok) {
      const remote = (await res.json()) as Partial<AuthProviderConfig>;
      // La config locale override uniquement si l'utilisateur l'a explicitement renseignée
      const merged: AuthProviderConfig = {
        ...DEFAULT_AUTH_CONFIG,
        ...remote,
        ...(local && (local.supabaseUrl || local.emailjsServiceId || local.allowedDomains.length > 0)
          ? local
          : {})
      };
      return merged;
    }
  } catch {
    // fallback to local
  }
  return local ?? DEFAULT_AUTH_CONFIG;
}

export function resolveActiveProvider(cfg: AuthProviderConfig): AuthProviderMode {
  if (cfg.provider === 'supabase' && cfg.supabaseUrl.trim() && cfg.supabaseAnonKey.trim()) {
    return 'supabase';
  }
  if (
    cfg.provider === 'emailjs' &&
    cfg.emailjsServiceId.trim() &&
    cfg.emailjsTemplateId.trim() &&
    cfg.emailjsPublicKey.trim()
  ) {
    return 'emailjs';
  }
  return 'local_fallback';
}

export function isDomainAllowed(email: string, cfg: AuthProviderConfig): boolean {
  if (!cfg.allowedDomains || cfg.allowedDomains.length === 0) return true;
  const domain = normalizeEmail(email).split('@')[1] ?? '';
  return cfg.allowedDomains.some((d) => domain === d.trim().toLowerCase());
}

// Stockage éphémère en mémoire (jamais persisté en clair) pour EmailJS / Local Fallback
interface PendingOtpRecord {
  email: string;
  codeHash: string;
  expiresAt: number;
  attemptsLeft: number;
  provider: AuthProviderMode;
}

let pendingOtp: PendingOtpRecord | null = null;

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateSixDigitCode(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(arr[0] % 1000000).padStart(6, '0');
}

export interface SendOtpResult {
  ok: boolean;
  providerUsed: AuthProviderMode;
  message: string;
  localPreviewCode?: string; // Uniquement si aucun relais email (Supabase/EmailJS) n'est encore configuré
}

export async function requestEmailOtpCode(
  rawEmail: string,
  config: AuthProviderConfig
): Promise<SendOtpResult> {
  const email = normalizeEmail(rawEmail);
  if (!isValidEmail(email)) {
    return {
      ok: false,
      providerUsed: 'local_fallback',
      message: 'Veuillez saisir une adresse email valide.'
    };
  }

  if (!isDomainAllowed(email, config)) {
    return {
      ok: false,
      providerUsed: resolveActiveProvider(config),
      message: `Accès restreint : seuls les domaines autorisés (${config.allowedDomains.join(
        ', '
      )}) peuvent ouvrir une session.`
    };
  }

  const provider = resolveActiveProvider(config);

  // 1. SUPABASE AUTH EMAIL OTP (envoi réel sécurisé côté serveur)
  if (provider === 'supabase') {
    try {
      const base = config.supabaseUrl.replace(/\/+$/, '');
      const res = await fetch(`${base}/auth/v1/otp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: config.supabaseAnonKey.trim(),
          Authorization: `Bearer ${config.supabaseAnonKey.trim()}`
        },
        body: JSON.stringify({
          email,
          create_user: true
        })
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.msg || errData?.error_description || `HTTP ${res.status}`);
      }
      pendingOtp = {
        email,
        codeHash: '',
        expiresAt: Date.now() + 10 * 60 * 1000,
        attemptsLeft: 5,
        provider: 'supabase'
      };
      return {
        ok: true,
        providerUsed: 'supabase',
        message: `Un code de vérification à 6 chiffres vient d'être envoyé par email à ${email}. Vérifiez votre boîte de réception (et vos courriers indésirables).`
      };
    } catch (err) {
      return {
        ok: false,
        providerUsed: 'supabase',
        message: `Erreur d'envoi Supabase Auth : ${(err as Error).message}`
      };
    }
  }

  // 2. EMAILJS (envoi réel depuis site statique GitHub Pages)
  const code = generateSixDigitCode();
  const codeHash = await sha256Hex(`${email}::${code}`);

  if (provider === 'emailjs') {
    try {
      const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service_id: config.emailjsServiceId.trim(),
          template_id: config.emailjsTemplateId.trim(),
          user_id: config.emailjsPublicKey.trim(),
          template_params: {
            to_email: email,
            user_email: email,
            otp_code: code,
            code,
            app_name: 'Noctua IE',
            expires_minutes: '10'
          }
        })
      });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(txt || `HTTP ${res.status}`);
      }
      pendingOtp = {
        email,
        codeHash,
        expiresAt: Date.now() + 10 * 60 * 1000,
        attemptsLeft: 5,
        provider: 'emailjs'
      };
      return {
        ok: true,
        providerUsed: 'emailjs',
        message: `Un code de connexion à 6 chiffres a été envoyé par email à ${email} (valable 10 minutes).`
      };
    } catch (err) {
      return {
        ok: false,
        providerUsed: 'emailjs',
        message: `Erreur d'envoi EmailJS : ${(err as Error).message}`
      };
    }
  }

  // 3. MODE AUTONOME LOCAL (aucun relais email externe encore configuré)
  pendingOtp = {
    email,
    codeHash,
    expiresAt: Date.now() + 10 * 60 * 1000,
    attemptsLeft: 5,
    provider: 'local_fallback'
  };

  return {
    ok: true,
    providerUsed: 'local_fallback',
    localPreviewCode: code,
    message: `Relais d'envoi email (Supabase ou EmailJS) non encore relié : code temporaire de session généré localement pour ${email}.`
  };
}

export async function verifyEmailOtpCode(
  rawEmail: string,
  rawCode: string,
  config: AuthProviderConfig
): Promise<{ ok: boolean; session?: UserSession; message: string }> {
  const email = normalizeEmail(rawEmail);
  const code = rawCode.replace(/\s+/g, '').trim();

  if (!/^\d{6}$/.test(code)) {
    return { ok: false, message: 'Le code doit comporter exactement 6 chiffres.' };
  }

  if (!pendingOtp || pendingOtp.email !== email) {
    return { ok: false, message: 'Aucun code en attente pour cette adresse email. Demandez un nouveau code.' };
  }

  if (Date.now() > pendingOtp.expiresAt) {
    pendingOtp = null;
    return { ok: false, message: 'Ce code a expiré (délai de 10 minutes dépassé). Demandez un nouveau code.' };
  }

  if (pendingOtp.attemptsLeft <= 0) {
    pendingOtp = null;
    return { ok: false, message: 'Trop de tentatives erronées. Veuillez demander un nouveau code.' };
  }

  // Vérification serveur Supabase
  if (pendingOtp.provider === 'supabase') {
    try {
      const base = config.supabaseUrl.replace(/\/+$/, '');
      const res = await fetch(`${base}/auth/v1/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: config.supabaseAnonKey.trim(),
          Authorization: `Bearer ${config.supabaseAnonKey.trim()}`
        },
        body: JSON.stringify({
          email,
          token: code,
          type: 'email'
        })
      });
      if (!res.ok) {
        pendingOtp.attemptsLeft -= 1;
        return {
          ok: false,
          message: `Code invalide (${pendingOtp.attemptsLeft} essai(s) restant(s)).`
        };
      }
      const session: UserSession = {
        email,
        userKey: deriveUserKey(email),
        authenticatedAt: new Date().toISOString(),
        providerUsed: 'supabase'
      };
      pendingOtp = null;
      saveActiveSession(session);
      return { ok: true, session, message: 'Authentification vérifiée.' };
    } catch (err) {
      return { ok: false, message: `Erreur de vérification Supabase : ${(err as Error).message}` };
    }
  }

  // Vérification par empreinte SHA-256 (EmailJS ou Mode autonome local)
  const candidateHash = await sha256Hex(`${email}::${code}`);
  if (candidateHash !== pendingOtp.codeHash) {
    pendingOtp.attemptsLeft -= 1;
    return {
      ok: false,
      message: `Code incorrect (${pendingOtp.attemptsLeft} essai(s) restant(s)).`
    };
  }

  const session: UserSession = {
    email,
    userKey: deriveUserKey(email),
    authenticatedAt: new Date().toISOString(),
    providerUsed: pendingOtp.provider
  };
  pendingOtp = null;
  saveActiveSession(session);
  return { ok: true, session, message: 'Session ouverte avec succès.' };
}
