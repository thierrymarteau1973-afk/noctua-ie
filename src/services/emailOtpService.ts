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
  adminEmails?: string[]; // Optionnel : adresses administrateur dispensées du code OTP
  adminEmailHashes?: string[]; // Empreintes SHA-256 des adresses administrateur (ne pas exposer en clair)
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
  displayName?: string;
  serviceUnit?: string;
  isAdmin?: boolean;
  authenticatedAt: string;
  providerUsed: AuthProviderMode | 'admin_direct';
}

export interface RegisteredUserProfile {
  email: string;
  userKey: string;
  displayName: string;
  serviceUnit: string;
  registeredAt: string;
}

export type AuthIntent = 'login' | 'signup';

export const DEFAULT_ADMIN_EMAIL_HASH =
  '8c9d053b76e6acd27829cb5165cf7fba6f7211fded35a4e0be641f768c7a5a39';
export const DEFAULT_SUPABASE_URL = 'https://wfgjvjmvpkuiwheyxdnl.supabase.co';
export const DEFAULT_SUPABASE_KEY = 'sb_publishable_fBJ2pqLtGmOZ5MMg8V1vUg_wUIRvZ0H';

export const DEFAULT_AUTH_CONFIG: AuthProviderConfig = {
  provider: 'supabase',
  adminEmailHashes: [DEFAULT_ADMIN_EMAIL_HASH],
  allowedDomains: [],
  supabaseUrl: DEFAULT_SUPABASE_URL,
  supabaseAnonKey: DEFAULT_SUPABASE_KEY,
  emailjsServiceId: '',
  emailjsTemplateId: '',
  emailjsPublicKey: ''
};

function buildSupabaseHeaders(apiKey: string): Record<string, string> {
  const key = apiKey.trim();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: key
  };
  // Les clés JWT historiques (eyJ...) acceptent Authorization: Bearer,
  // tandis que les clés modernes sb_publishable_... utilisent exclusivement apikey.
  if (key.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

export async function isAdminEmail(email: string, cfg?: AuthProviderConfig): Promise<boolean> {
  const clean = normalizeEmail(email);
  if (!clean) return false;
  if (cfg?.adminEmails?.length) {
    if (cfg.adminEmails.map(normalizeEmail).includes(clean)) return true;
  }
  const hash = await sha256Hex(clean);
  const hashes = (
    cfg?.adminEmailHashes?.length ? cfg.adminEmailHashes : [DEFAULT_ADMIN_EMAIL_HASH]
  ).map((h) => h.trim().toLowerCase());
  return hashes.includes(hash);
}

export function createDirectAdminSession(email: string): UserSession {
  const clean = normalizeEmail(email);
  const userKey = deriveUserKey(clean);
  const existing = findRegisteredUser(clean);
  const session: UserSession = {
    email: clean,
    userKey,
    displayName: existing?.displayName || 'Administrateur Noctua IE',
    serviceUnit: existing?.serviceUnit || 'Administration Noctua IE',
    isAdmin: true,
    authenticatedAt: new Date().toISOString(),
    providerUsed: 'admin_direct'
  };
  upsertRegisteredUser({
    email: clean,
    userKey,
    displayName: session.displayName || 'Administrateur Noctua IE',
    serviceUnit: session.serviceUnit || 'Administration Noctua IE',
    registeredAt: existing?.registeredAt || new Date().toISOString()
  });
  saveActiveSession(session);
  return session;
}

const STORAGE_SESSION = 'noctua_ie_active_session_v1';
const STORAGE_AUTH_CONFIG = 'noctua_ie_auth_config_v1';
const STORAGE_REGISTERED_USERS = 'noctua_ie_registered_users_v1';

export function loadRegisteredUsers(): RegisteredUserProfile[] {
  try {
    const raw = localStorage.getItem(STORAGE_REGISTERED_USERS);
    return raw ? (JSON.parse(raw) as RegisteredUserProfile[]) : [];
  } catch {
    return [];
  }
}

export function findRegisteredUser(email: string): RegisteredUserProfile | undefined {
  const clean = normalizeEmail(email);
  return loadRegisteredUsers().find((u) => u.email === clean);
}

export function upsertRegisteredUser(profile: RegisteredUserProfile): void {
  try {
    const list = loadRegisteredUsers().filter((u) => u.email !== profile.email);
    list.unshift(profile);
    localStorage.setItem(STORAGE_REGISTERED_USERS, JSON.stringify(list));
  } catch {
    // ignore
  }
}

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
  let baseConfig: AuthProviderConfig = { ...DEFAULT_AUTH_CONFIG };

  try {
    const res = await fetch('./data/auth-config.json', { cache: 'no-store' });
    if (res.ok) {
      const remote = (await res.json()) as Partial<AuthProviderConfig>;
      baseConfig = { ...DEFAULT_AUTH_CONFIG, ...remote };
    }
  } catch {
    // utilise DEFAULT_AUTH_CONFIG si hors ligne
  }

  if (!local) return baseConfig;

  const hasCustomSupabase =
    local.provider === 'supabase' && !!local.supabaseUrl?.trim() && !!local.supabaseAnonKey?.trim();
  const hasCustomEmailJs =
    local.provider === 'emailjs' &&
    !!local.emailjsServiceId?.trim() &&
    !!local.emailjsTemplateId?.trim() &&
    !!local.emailjsPublicKey?.trim();

  if (hasCustomSupabase || hasCustomEmailJs) {
    return { ...baseConfig, ...local };
  }

  // Conserve uniquement les domaines autorisés personnalisés sans écraser Supabase par un ancien local_fallback
  if (local.allowedDomains && local.allowedDomains.length > 0) {
    return { ...baseConfig, allowedDomains: local.allowedDomains };
  }

  return baseConfig;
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
  intent: AuthIntent;
  displayName?: string;
  serviceUnit?: string;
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
  config: AuthProviderConfig,
  options?: {
    intent?: AuthIntent;
    displayName?: string;
    serviceUnit?: string;
  }
): Promise<SendOtpResult> {
  const intent: AuthIntent = options?.intent ?? 'login';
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

  // Contrôle S'inscrire vs Se connecter (en mode EmailJS / local autonome)
  if (provider !== 'supabase') {
    const existing = findRegisteredUser(email);
    if (intent === 'login' && !existing) {
      return {
        ok: false,
        providerUsed: provider,
        message: `Aucun compte trouvé pour ${email} sur ce poste. Cliquez sur l’onglet « S’inscrire » pour créer votre session.`
      };
    }
    if (intent === 'signup' && existing) {
      return {
        ok: false,
        providerUsed: provider,
        message: `Un compte existe déjà pour ${email}. Utilisez l’onglet « Se connecter » pour recevoir votre code d’accès.`
      };
    }
  }

  // 1. SUPABASE AUTH EMAIL OTP (envoi réel sécurisé côté serveur)
  if (provider === 'supabase') {
    try {
      const base = config.supabaseUrl.replace(/\/+$/, '');
      const res = await fetch(`${base}/auth/v1/otp`, {
        method: 'POST',
        headers: buildSupabaseHeaders(config.supabaseAnonKey),
        body: JSON.stringify({
          email,
          create_user: intent === 'signup',
          data:
            intent === 'signup'
              ? {
                  display_name: options?.displayName?.trim() || '',
                  service_unit: options?.serviceUnit?.trim() || ''
                }
              : undefined
        })
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        const rawErr =
          errData?.msg || errData?.error_description || errData?.message || `HTTP ${res.status}`;
        if (intent === 'login' && /signups not allowed|not found|user not found/i.test(rawErr)) {
          throw new Error(
            `Aucun compte inscrit pour ${email}. Cliquez sur l'onglet « S’inscrire » pour créer votre session et recevoir votre code.`
          );
        }
        if (res.status === 429 || /rate limit|security purposes|over_email_send_rate_limit/i.test(rawErr)) {
          throw new Error(
            `Délai de sécurité Supabase actif : attendez 60 secondes avant de redemander un code (ou quota horaire d'emails gratuits temporairement atteint).`
          );
        }
        throw new Error(rawErr);
      }
      pendingOtp = {
        email,
        intent,
        displayName: options?.displayName?.trim(),
        serviceUnit: options?.serviceUnit?.trim(),
        codeHash: '',
        expiresAt: Date.now() + 15 * 60 * 1000,
        attemptsLeft: 5,
        provider: 'supabase'
      };
      return {
        ok: true,
        providerUsed: 'supabase',
        message: `Un code unique de vérification vient d'être envoyé par email à ${email}. Vérifiez votre boîte de réception (et éventuellement vos courriers indésirables).`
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
            action_label: intent === 'signup' ? 'Inscription Noctua IE' : 'Connexion Noctua IE',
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
        intent,
        displayName: options?.displayName?.trim(),
        serviceUnit: options?.serviceUnit?.trim(),
        codeHash,
        expiresAt: Date.now() + 10 * 60 * 1000,
        attemptsLeft: 5,
        provider: 'emailjs'
      };
      return {
        ok: true,
        providerUsed: 'emailjs',
        message: `Un code à 6 chiffres a été envoyé par email à ${email} (valable 10 minutes).`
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
    intent,
    displayName: options?.displayName?.trim(),
    serviceUnit: options?.serviceUnit?.trim(),
    codeHash,
    expiresAt: Date.now() + 10 * 60 * 1000,
    attemptsLeft: 5,
    provider: 'local_fallback'
  };

  return {
    ok: true,
    providerUsed: 'local_fallback',
    localPreviewCode: code,
    message:
      intent === 'signup'
        ? `Code d’inscription à 6 chiffres généré localement pour ${email} (relais email externe non encore configuré).`
        : `Code de connexion à 6 chiffres généré localement pour ${email} (relais email externe non encore configuré).`
  };
}

export async function verifyEmailOtpCode(
  rawEmail: string,
  rawCode: string,
  config: AuthProviderConfig
): Promise<{ ok: boolean; session?: UserSession; message: string }> {
  const email = normalizeEmail(rawEmail);
  const code = rawCode.replace(/\s+/g, '').trim();

  if (!/^\d{6,8}$/.test(code)) {
    return {
      ok: false,
      message: 'Le code doit comporter 6 à 8 chiffres (recopiez exactement le code reçu par email).'
    };
  }

  if (!pendingOtp || pendingOtp.email !== email) {
    return { ok: false, message: 'Aucun code en attente pour cette adresse email. Demandez un nouveau code.' };
  }

  if (Date.now() > pendingOtp.expiresAt) {
    pendingOtp = null;
    return { ok: false, message: 'Ce code a expiré. Veuillez demander un nouveau code.' };
  }

  if (pendingOtp.attemptsLeft <= 0) {
    pendingOtp = null;
    return { ok: false, message: 'Trop de tentatives erronées. Veuillez demander un nouveau code.' };
  }

  // Vérification serveur Supabase
  if (pendingOtp.provider === 'supabase') {
    try {
      const base = config.supabaseUrl.replace(/\/+$/, '');
      const headers = buildSupabaseHeaders(config.supabaseAnonKey);

      let res = await fetch(`${base}/auth/v1/verify`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          email,
          token: code,
          type: 'email'
        })
      });

      // Lors d'une toute première inscription, Supabase peut attendre type: "signup"
      if (!res.ok && pendingOtp.intent === 'signup') {
        res = await fetch(`${base}/auth/v1/verify`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            email,
            token: code,
            type: 'signup'
          })
        });
      }

      if (!res.ok) {
        pendingOtp.attemptsLeft -= 1;
        return {
          ok: false,
          message: `Code invalide ou expiré (${pendingOtp.attemptsLeft} essai(s) restant(s)).`
        };
      }

      const verifyData = await res.json().catch(() => ({}));
      const meta = verifyData?.user?.user_metadata ?? {};
      const existingProfile = findRegisteredUser(email);
      const userKey = deriveUserKey(email);
      const displayName =
        pendingOtp.displayName || existingProfile?.displayName || meta?.display_name || '';
      const serviceUnit =
        pendingOtp.serviceUnit || existingProfile?.serviceUnit || meta?.service_unit || '';

      if (pendingOtp.intent === 'signup' || !existingProfile) {
        upsertRegisteredUser({
          email,
          userKey,
          displayName,
          serviceUnit,
          registeredAt: new Date().toISOString()
        });
      }

      const session: UserSession = {
        email,
        userKey,
        displayName,
        serviceUnit,
        authenticatedAt: new Date().toISOString(),
        providerUsed: 'supabase'
      };
      pendingOtp = null;
      saveActiveSession(session);
      return { ok: true, session, message: 'Authentification Supabase vérifiée.' };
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

  const existingProfile = findRegisteredUser(email);
  const userKey = deriveUserKey(email);
  const displayName = pendingOtp.displayName || existingProfile?.displayName || '';
  const serviceUnit = pendingOtp.serviceUnit || existingProfile?.serviceUnit || '';

  if (pendingOtp.intent === 'signup' || !existingProfile) {
    upsertRegisteredUser({
      email,
      userKey,
      displayName,
      serviceUnit,
      registeredAt: new Date().toISOString()
    });
  }

  const session: UserSession = {
    email,
    userKey,
    displayName,
    serviceUnit,
    authenticatedAt: new Date().toISOString(),
    providerUsed: pendingOtp.provider
  };
  pendingOtp = null;
  saveActiveSession(session);
  return { ok: true, session, message: 'Session ouverte avec succès.' };
}
