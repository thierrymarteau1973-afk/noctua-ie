import { CorrelationMatch, Dossier, Incident } from '../types';

/**
 * Chiffrement AES-256-GCM + PBKDF2 (Web Crypto API native du navigateur)
 * pour le partage sécurisé par mot de passe des dossiers sensibles (.noctua.enc.json),
 * ainsi qu'export CSV compatible Microsoft Excel (UTF-8 avec BOM).
 */

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

async function deriveAesKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: 250000,
      hash: 'SHA-256'
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export interface EncryptedNoctuaPackage {
  format: 'noctua-ie-dossier-encrypted';
  version: '1.0';
  cipher: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256-250000';
  salt: string;
  iv: string;
  ciphertext: string;
  exportedAt: string;
}

export async function encryptDossierForExport(
  dossier: Dossier,
  password: string
): Promise<EncryptedNoctuaPackage> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(password, salt);
  const plaintext = new TextEncoder().encode(JSON.stringify({ dossier }));
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    plaintext
  );

  return {
    format: 'noctua-ie-dossier-encrypted',
    version: '1.0',
    cipher: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256-250000',
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(encrypted)),
    exportedAt: new Date().toISOString()
  };
}

export async function decryptDossierPackage(
  pkg: EncryptedNoctuaPackage,
  password: string
): Promise<Dossier> {
  const salt = fromBase64(pkg.salt);
  const iv = fromBase64(pkg.iv);
  const ciphertext = fromBase64(pkg.ciphertext);
  const key = await deriveAesKey(password, salt);

  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    ciphertext as BufferSource
  );
  const parsed = JSON.parse(new TextDecoder().decode(decrypted));
  const dossier: Dossier = parsed.dossier ?? parsed;
  if (!dossier?.name || !dossier?.criteria) {
    throw new Error('Contenu déchiffré invalide.');
  }
  return dossier;
}

function escapeCsvCell(value: string | number | undefined): string {
  const str = String(value ?? '').replace(/\r?\n/g, ' ');
  if (str.includes(';') || str.includes('"')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportDossierCsv(
  dossier: Dossier,
  attachedIncidents: Incident[],
  correlatedMatches: CorrelationMatch[]
): string {
  const headers = [
    'Origine',
    'Statut Dossier',
    'Date',
    'Entreprise / Cible',
    'SIRET',
    'Code NAF',
    'Filière stratégique',
    'Département',
    'Adresse postale Sirene',
    'Contact public OSINT',
    'Latitude',
    'Longitude',
    'Type menace',
    'Sensibilité /100',
    'Fiabilité',
    'Alerte Homonymie',
    'Abonnement requis',
    'Média source libre',
    'URL Source vérifiée',
    'Médias secondaires (sans lien)'
  ];

  const uniqueMap = new Map<string, { inc: Incident; status: string }>();
  for (const inc of attachedIncidents) {
    uniqueMap.set(inc.id, { inc, status: 'RATTACHÉ AU DOSSIER' });
  }
  for (const m of correlatedMatches) {
    if (!uniqueMap.has(m.incident.id)) {
      uniqueMap.set(m.incident.id, { inc: m.incident, status: m.strength });
    }
  }

  const rows: string[] = [headers.map(escapeCsvCell).join(';')];
  for (const { inc, status } of uniqueMap.values()) {
    rows.push(
      [
        inc.dataOrigin === 'DEMO_ILLUSTRATION' ? 'SPÉCIMEN DÉMO' : 'OSINT RÉEL',
        status,
        inc.date,
        inc.targetCompany,
        inc.sirene.siret,
        inc.sirene.nafCode,
        inc.sirene.filiereStrategique,
        `${inc.location.departmentCode} - ${inc.location.departmentName}`,
        inc.sirene.adressePostale,
        inc.sirene.contactPublic,
        inc.location.lat,
        inc.location.lng,
        inc.threatType,
        inc.sensitivityScore,
        inc.reliability,
        inc.sirene.homonymyWarning ? 'OUI (à confirmer)' : 'NON',
        inc.primarySource.isPaywalled ? 'OUI (partiel)' : 'NON',
        inc.primarySource.mediaName,
        inc.primarySource.url,
        inc.secondaryMedia.join(', ')
      ]
        .map(escapeCsvCell)
        .join(';')
    );
  }

  // BOM UTF-8 (\uFEFF) + séparateur ';' pour ouverture directe parfaite dans Excel français
  const csvContent = '\uFEFF' + rows.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const safeRef = dossier.reference.replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `${safeRef}_export_excel.csv`;
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return filename;
}
