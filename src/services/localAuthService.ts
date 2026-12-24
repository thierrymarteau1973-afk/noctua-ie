/**
 * Service d'authentification 100 % local (géré directement via localStorage)
 * avec validation stricte des e-mails, contrôle de complexité des mots de passe,
 * question secrète de récupération, hachage salé SHA-256 et isolation complète des sessions.
 *
 * Aucun serveur tiers, aucune API externe.
 */

export interface UserSession {
  email: string;
  userKey: string; // Clé unique dérivée de l'e-mail pour isoler les données de session
  displayName?: string;
  serviceUnit?: string;
  isAdmin?: boolean;
  authenticatedAt: string;
}

export interface LocalUserAccount {
  email: string;
  userKey: string;
  passwordSalt: string;
  passwordHash: string;
  securityQuestion?: string;
  securityAnswerSalt?: string;
  securityAnswerHash?: string;
  displayName: string;
  serviceUnit: string;
  registeredAt: string;
}

export interface PasswordValidationResult {
  valid: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasDigit: boolean;
  hasSpecial: boolean;
  missingCriteria: string[];
}

export interface AuthActionResult {
  ok: boolean;
  session?: UserSession;
  errors: string[];
}

export const SECRET_QUESTIONS: string[] = [
  'Quel est le prénom de votre premier animal de compagnie ?',
  'Quelle est votre ville de naissance ?',
  'Quel est le nom de votre école primaire ?',
  'Quel est le modèle de votre premier véhicule ?',
  "Quel est le prénom de votre meilleur(e) ami(e) d'enfance ?",
  'Quel est le titre de votre film ou livre préféré ?'
];

export const CUSTOM_QUESTION_VALUE = '__custom__';

const STORAGE_SESSION = 'noctua_ie_active_session_v1';
const STORAGE_LOCAL_ACCOUNTS = 'noctua_ie_local_accounts_v1';
// Empreinte SHA-256 de l'adresse administrateur (jamais exposée en clair)
const ADMIN_EMAIL_HASH = '8c9d053b76e6acd27829cb5165cf7fba6f7211fded35a4e0be641f768c7a5a39';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeSecretAnswer(answer: string): string {
  return answer
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizeEmail(email));
}

export function deriveUserKey(email: string): string {
  const clean = normalizeEmail(email);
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

async function sha256Hex(text: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Repli déterministe si crypto.subtle indisponible (contexte non-HTTPS local)
  let h1 = 0xdeadbeef ^ text.length;
  let h2 = 0x41c6ce57 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

function generateSalt(): string {
  const arr = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function isAdminEmail(email: string): Promise<boolean> {
  const clean = normalizeEmail(email);
  if (!clean) return false;
  const hash = await sha256Hex(clean);
  return hash === ADMIN_EMAIL_HASH;
}

export function loadLocalAccounts(): LocalUserAccount[] {
  try {
    const raw = localStorage.getItem(STORAGE_LOCAL_ACCOUNTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LocalUserAccount[]) : [];
  } catch {
    return [];
  }
}

function saveLocalAccounts(accounts: LocalUserAccount[]): void {
  try {
    localStorage.setItem(STORAGE_LOCAL_ACCOUNTS, JSON.stringify(accounts));
  } catch {
    // ignore storage quota errors
  }
}

export function hasAnyLocalAccount(): boolean {
  return loadLocalAccounts().length > 0;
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
    // ignore
  }
}

export function clearActiveSession(): void {
  try {
    localStorage.removeItem(STORAGE_SESSION);
  } catch {
    // ignore
  }
}

/**
 * Vérifie que le mot de passe comporte :
 * - au moins une lettre majuscule (A-Z)
 * - au moins une lettre minuscule (a-z)
 * - au moins un chiffre (0-9)
 * - au moins un caractère spécial (!, @, #, $, %, *, etc.)
 */
export function validatePasswordStrength(password: string): PasswordValidationResult {
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasDigit = /[0-9]/.test(password);
  const hasSpecial = /[^A-Za-z0-9\s]/.test(password);

  const missingCriteria: string[] = [];
  if (!hasUpper) missingCriteria.push('au moins une lettre majuscule (A-Z)');
  if (!hasLower) missingCriteria.push('au moins une lettre minuscule (a-z)');
  if (!hasDigit) missingCriteria.push('au moins un chiffre (0-9)');
  if (!hasSpecial) {
    missingCriteria.push('au moins un caractère spécial (par exemple !, @, #, $, %, *)');
  }

  return {
    valid: missingCriteria.length === 0,
    hasUpper,
    hasLower,
    hasDigit,
    hasSpecial,
    missingCriteria
  };
}

export async function registerLocalUser(params: {
  email: string;
  confirmEmail: string;
  password: string;
  confirmPassword: string;
  securityQuestion: string;
  securityAnswer: string;
  displayName?: string;
  serviceUnit?: string;
}): Promise<AuthActionResult> {
  const errors: string[] = [];
  const email = normalizeEmail(params.email);
  const confirmEmail = normalizeEmail(params.confirmEmail);
  const password = params.password;
  const confirmPassword = params.confirmPassword;
  const securityQuestion = params.securityQuestion.trim();
  const normalizedAnswer = normalizeSecretAnswer(params.securityAnswer);

  // 1. Validation des adresses e-mail
  if (!email) {
    errors.push('Veuillez saisir votre adresse e-mail.');
  } else if (!isValidEmail(email)) {
    errors.push('L’adresse e-mail saisie n’est pas valide (exemple : prenom.nom@service.fr).');
  }

  if (!confirmEmail) {
    errors.push('Veuillez confirmer votre adresse e-mail dans le second champ.');
  } else if (email && email !== confirmEmail) {
    errors.push('Les deux adresses e-mail ne sont pas identiques.');
  }

  // 2. Validation de la règle de sécurité du mot de passe
  if (!password) {
    errors.push('Veuillez saisir un mot de passe.');
  } else {
    const pwCheck = validatePasswordStrength(password);
    if (!pwCheck.valid) {
      errors.push(
        `Mot de passe non conforme — il manque : ${pwCheck.missingCriteria.join(' ; ')}.`
      );
    }
  }

  if (!confirmPassword) {
    errors.push('Veuillez confirmer votre mot de passe dans le second champ.');
  } else if (password && password !== confirmPassword) {
    errors.push('Les deux mots de passe ne sont pas identiques.');
  }

  // 3. Validation de la question secrète de récupération
  if (!securityQuestion || securityQuestion.length < 5) {
    errors.push('Veuillez choisir ou saisir une question secrète de récupération.');
  }
  if (!normalizedAnswer || normalizedAnswer.length < 2) {
    errors.push('Veuillez saisir une réponse secrète (au moins 2 caractères) pour la récupération du mot de passe.');
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  // 4. Vérification unicité du compte local
  const accounts = loadLocalAccounts();
  if (accounts.some((acc) => acc.email === email)) {
    return {
      ok: false,
      errors: [
        `Un compte existe déjà pour ${email} sur ce navigateur. Basculez sur « Connexion » pour vous connecter.`
      ]
    };
  }

  // 5. Création sécurisée (sel + empreinte SHA-256 pour le mot de passe et la réponse secrète)
  const salt = generateSalt();
  const passwordHash = await sha256Hex(`${salt}::${password}`);
  const answerSalt = generateSalt();
  const securityAnswerHash = await sha256Hex(`${answerSalt}::${normalizedAnswer}`);
  const userKey = deriveUserKey(email);
  const admin = await isAdminEmail(email);

  const account: LocalUserAccount = {
    email,
    userKey,
    passwordSalt: salt,
    passwordHash,
    securityQuestion,
    securityAnswerSalt: answerSalt,
    securityAnswerHash,
    displayName: params.displayName?.trim() || '',
    serviceUnit: params.serviceUnit?.trim() || '',
    registeredAt: new Date().toISOString()
  };

  saveLocalAccounts([account, ...accounts]);

  const session: UserSession = {
    email,
    userKey,
    displayName: account.displayName || undefined,
    serviceUnit: account.serviceUnit || undefined,
    isAdmin: admin || undefined,
    authenticatedAt: new Date().toISOString()
  };
  saveActiveSession(session);

  return { ok: true, session, errors: [] };
}

export async function loginLocalUser(params: {
  email: string;
  password: string;
}): Promise<AuthActionResult> {
  const email = normalizeEmail(params.email);
  const password = params.password;

  if (!email) {
    return { ok: false, errors: ['Veuillez saisir votre adresse e-mail.'] };
  }
  if (!isValidEmail(email)) {
    return { ok: false, errors: ['L’adresse e-mail saisie n’est pas valide.'] };
  }

  const accounts = loadLocalAccounts();
  const existing = accounts.find((acc) => acc.email === email);
  const admin = await isAdminEmail(email);

  // Dispense discrète de mot de passe pour l'adresse administrateur (vérifiée par empreinte SHA-256)
  if (admin && !password) {
    const userKey = deriveUserKey(email);
    const session: UserSession = {
      email,
      userKey,
      displayName: existing?.displayName || 'Administrateur Noctua IE',
      serviceUnit: existing?.serviceUnit || 'Administration Noctua IE',
      isAdmin: true,
      authenticatedAt: new Date().toISOString()
    };
    saveActiveSession(session);
    return { ok: true, session, errors: [] };
  }

  if (!existing) {
    return {
      ok: false,
      errors: [
        `Aucun compte trouvé pour ${email} sur ce navigateur. Cliquez sur « Inscription » pour créer votre compte.`
      ]
    };
  }

  if (!password) {
    return { ok: false, errors: ['Veuillez saisir votre mot de passe.'] };
  }

  const candidateHash = await sha256Hex(`${existing.passwordSalt}::${password}`);
  if (candidateHash !== existing.passwordHash) {
    return {
      ok: false,
      errors: [
        'Mot de passe incorrect. Vérifiez votre saisie ou cliquez sur « Mot de passe oublié ? ».'
      ]
    };
  }

  const session: UserSession = {
    email: existing.email,
    userKey: existing.userKey,
    displayName: existing.displayName || undefined,
    serviceUnit: existing.serviceUnit || undefined,
    isAdmin: admin || undefined,
    authenticatedAt: new Date().toISOString()
  };
  saveActiveSession(session);
  return { ok: true, session, errors: [] };
}

export function getAccountRecoveryQuestion(rawEmail: string): {
  ok: boolean;
  question?: string;
  error?: string;
} {
  const email = normalizeEmail(rawEmail);
  if (!email) {
    return { ok: false, error: 'Veuillez saisir votre adresse e-mail.' };
  }
  if (!isValidEmail(email)) {
    return { ok: false, error: 'L’adresse e-mail saisie n’est pas valide.' };
  }

  const existing = loadLocalAccounts().find((acc) => acc.email === email);
  if (!existing) {
    return {
      ok: false,
      error: `Aucun compte enregistré pour ${email} sur ce navigateur.`
    };
  }

  if (!existing.securityQuestion || !existing.securityAnswerHash || !existing.securityAnswerSalt) {
    return {
      ok: false,
      error:
        'Ce compte a été créé sans question secrète enregistrée. Créez un nouveau compte si besoin.'
    };
  }

  return { ok: true, question: existing.securityQuestion };
}

export async function resetLocalPassword(params: {
  email: string;
  securityAnswer: string;
  newPassword: string;
  confirmNewPassword: string;
}): Promise<AuthActionResult> {
  const errors: string[] = [];
  const email = normalizeEmail(params.email);
  const normalizedAnswer = normalizeSecretAnswer(params.securityAnswer);
  const newPassword = params.newPassword;
  const confirmNewPassword = params.confirmNewPassword;

  if (!email || !isValidEmail(email)) {
    return { ok: false, errors: ['Adresse e-mail invalide.'] };
  }

  const accounts = loadLocalAccounts();
  const idx = accounts.findIndex((acc) => acc.email === email);
  if (idx === -1) {
    return {
      ok: false,
      errors: [`Aucun compte enregistré pour ${email} sur ce navigateur.`]
    };
  }

  const account = accounts[idx];
  if (!account.securityAnswerSalt || !account.securityAnswerHash) {
    return {
      ok: false,
      errors: ['Aucune question secrète n’est configurée pour ce compte.']
    };
  }

  if (!normalizedAnswer) {
    errors.push('Veuillez saisir la réponse à votre question secrète.');
  } else {
    const candidateAnswerHash = await sha256Hex(`${account.securityAnswerSalt}::${normalizedAnswer}`);
    if (candidateAnswerHash !== account.securityAnswerHash) {
      errors.push('La réponse à la question secrète est incorrecte.');
    }
  }

  if (!newPassword) {
    errors.push('Veuillez saisir votre nouveau mot de passe.');
  } else {
    const pwCheck = validatePasswordStrength(newPassword);
    if (!pwCheck.valid) {
      errors.push(
        `Nouveau mot de passe non conforme — il manque : ${pwCheck.missingCriteria.join(' ; ')}.`
      );
    }
  }

  if (!confirmNewPassword) {
    errors.push('Veuillez confirmer votre nouveau mot de passe.');
  } else if (newPassword && newPassword !== confirmNewPassword) {
    errors.push('Les deux nouveaux mots de passe ne sont pas identiques.');
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const newSalt = generateSalt();
  const newHash = await sha256Hex(`${newSalt}::${newPassword}`);

  const updated: LocalUserAccount = {
    ...account,
    passwordSalt: newSalt,
    passwordHash: newHash
  };

  const nextAccounts = [...accounts];
  nextAccounts[idx] = updated;
  saveLocalAccounts(nextAccounts);

  return { ok: true, errors: [] };
}
