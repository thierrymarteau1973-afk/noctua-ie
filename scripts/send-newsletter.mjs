import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Script d'envoi automatisé de la Newsletter Noctua IE (GitHub Actions).
 * Compatible avec Brevo (Sendinblue) API gratuite ou tout webhook HTTP sécurisé via GitHub Secrets :
 *   - BREVO_API_KEY (clé API gratuite Brevo - 300 mails/jour)
 *   - NEWSLETTER_SENDER_EMAIL (adresse expéditrice validée)
 *   - NEWSLETTER_APP_URL (lien GitHub Pages de votre application Noctua IE)
 */

const DATA_DIR = path.resolve(process.cwd(), 'public', 'data');

async function sendViaBrevo({ apiKey, senderEmail, bccList, subject, htmlContent }) {
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-key': apiKey
    },
    body: JSON.stringify({
      sender: { name: 'Noctua IE — Veille Économique', email: senderEmail },
      to: [{ email: senderEmail, name: 'Diffusion Noctua IE' }],
      bcc: bccList.map((email) => ({ email })),
      subject,
      htmlContent
    })
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Brevo HTTP ${res.status}: ${txt}`);
  }
  return res.json();
}

function buildHtmlBulletin(list, incidents, appUrl) {
  const dateFr = new Date().toLocaleDateString('fr-FR');
  const rows = incidents
    .slice(0, 8)
    .map(
      (inc) => `
      <li style="margin-bottom:12px;padding:10px;background:#0b1222;border:1px solid #1e293b;border-radius:8px;">
        <div style="color:#00e5ff;font-weight:bold;font-size:12px;">${inc.date} · ${inc.location.departmentName} · NAF ${inc.sirene.nafCode} · Sensibilité ${inc.sensitivityScore}/100</div>
        <div style="color:#ffffff;font-weight:bold;font-size:14px;margin-top:4px;">${inc.targetCompany} — ${inc.title}</div>
        <div style="color:#cbd5e1;font-size:12px;margin-top:4px;">${inc.summary}</div>
        <div style="margin-top:6px;"><a href="${inc.primarySource.url}" style="color:#38bdf8;font-size:12px;">Source vérifiée : ${inc.primarySource.mediaName}</a></div>
      </li>`
    )
    .join('');

  return `
    <div style="font-family:Segoe UI,Arial,sans-serif;background:#04070f;color:#f8fafc;padding:24px;">
      <h1 style="color:#00e5ff;margin:0;">NOCTUA IE — Bulletin de Veille (${dateFr})</h1>
      <p style="color:#fbbf24;font-size:12px;font-weight:bold;">AIDE À LA DÉCISION / USAGE RESTREINT — SOURCES OUVERTES UNIQUEMENT</p>
      <p style="color:#e2e8f0;font-size:13px;">${list.introMessage || ''}</p>
      <ul style="list-style:none;padding:0;">${rows}</ul>
      ${
        appUrl
          ? `<p style="margin-top:18px;"><a href="${appUrl}" style="display:inline-block;padding:10px 16px;background:#00e5ff;color:#04070f;font-weight:bold;text-decoration:none;border-radius:6px;">Ouvrir Noctua IE &amp; Télécharger le PDF normé</a></p>`
          : ''
      }
    </div>
  `;
}

async function main() {
  const mode = process.env.DISPATCH_MODE || 'auto'; // 'daily' | 'weekly' | 'monthly' | 'manual'
  const apiKey = process.env.BREVO_API_KEY || '';
  const senderEmail = process.env.NEWSLETTER_SENDER_EMAIL || '';
  const appUrl = process.env.NEWSLETTER_APP_URL || '';

  const configPath = path.join(DATA_DIR, 'newsletter-config.json');
  const incidentsPath = path.join(DATA_DIR, 'incidents.json');

  const config = JSON.parse(await fs.readFile(configPath, 'utf-8'));
  const incidents = JSON.parse(await fs.readFile(incidentsPath, 'utf-8'));

  const now = new Date();
  const isMonday = now.getUTCDay() === 1;
  const isFirstOfMonth = now.getUTCDate() === 1;

  const eligibleLists = (config.lists || []).filter((l) => {
    if (!l.enabled || !Array.isArray(l.recipients) || l.recipients.length === 0) return false;
    if (mode === 'manual') return true;
    if (l.frequency === 'daily') return true;
    if (l.frequency === 'weekly' && isMonday) return true;
    if (l.frequency === 'monthly' && isFirstOfMonth) return true;
    return false;
  });

  if (eligibleLists.length === 0) {
    console.log('[Noctua IE Newsletter] Aucune liste active avec destinataires prévue pour cette fenêtre.');
    return;
  }

  for (const list of eligibleLists) {
    const subject = `${list.subjectPrefix || '[Noctua IE]'} ${list.name} — ${now.toLocaleDateString('fr-FR')}`;
    const htmlContent = buildHtmlBulletin(list, incidents, appUrl);

    if (!apiKey || !senderEmail) {
      console.log(
        `[Noctua IE Newsletter] Mode simulation (ajoutez les secrets GitHub BREVO_API_KEY et NEWSLETTER_SENDER_EMAIL pour activer l'envoi réel) — Prêt pour "${list.name}" (${list.recipients.length} destinataires).`
      );
      continue;
    }

    await sendViaBrevo({
      apiKey,
      senderEmail,
      bccList: list.recipients,
      subject,
      htmlContent
    });
    console.log(`[Noctua IE Newsletter] Bulletin transmis avec succès à "${list.name}" (${list.recipients.length} destinataires en CCI).`);
  }
}

main().catch((err) => {
  console.error('[Noctua IE Newsletter] Erreur:', err);
  process.exit(1);
});
