import React, { useEffect, useMemo, useState } from 'react';
import {
  Mail,
  Send,
  PlusCircle,
  Trash2,
  Clock,
  CheckCircle2,
  Copy,
  Download,
  Users,
  FileDown,
  Eye
} from 'lucide-react';
import {
  DispatchLogEntry,
  DistributionList,
  Dossier,
  Incident,
  NewsletterFrequency
} from '../types';
import { correlateAdHocQuery } from '../services/correlationEngine';
import { buildDeterministicSynthesis } from '../services/aiRelay';
import { exportDossierPdf } from '../services/pdfExport';
import { scopedStorageKey } from '../services/localAuthService';

const LEGACY_STORAGE_LISTS = 'noctua_ie_distribution_lists_v1';
const LEGACY_STORAGE_LOGS = 'noctua_ie_dispatch_logs_v1';

const INITIAL_LISTS: DistributionList[] = [
  {
    id: 'list-cecop-64',
    name: 'Cellule Sûreté & Correspondants CECOP (64 / NAQ)',
    recipients: ['cecop-veille@exemple.fr', 'referent-surete-64@exemple.fr'],
    dossierId: 'dos-aero-64-naq',
    frequency: 'weekly',
    sendTime: '07:30',
    sendDayOfWeek: 'Lundi',
    subjectPrefix: '[Noctua IE — Diffusion Restreinte]',
    introMessage:
      'Veuillez trouver ci-joint le rapport PDF normé de veille économique prédictive établi à partir de sources ouvertes (OSINT).',
    includePdfNotice: true,
    enabled: true
  }
];

interface NewsletterDispatchPanelProps {
  userKey: string;
  dossiers: Dossier[];
  incidents: Incident[];
  analystId: string;
}

const FREQ_LABELS: Record<NewsletterFrequency, string> = {
  manual: 'À la demande uniquement (manuel)',
  daily: 'Automatisé — Quotidien',
  weekly: 'Automatisé — Hebdomadaire',
  monthly: 'Automatisé — Mensuel (1er du mois)'
};

export const NewsletterDispatchPanel: React.FC<NewsletterDispatchPanelProps> = ({
  userKey,
  dossiers,
  incidents,
  analystId
}) => {
  const listsKey = scopedStorageKey(userKey, 'distribution_lists');
  const logsKey = scopedStorageKey(userKey, 'dispatch_logs');

  const [lists, setLists] = useState<DistributionList[]>(() => {
    try {
      const saved = localStorage.getItem(listsKey) ?? localStorage.getItem(LEGACY_STORAGE_LISTS);
      return saved ? (JSON.parse(saved) as DistributionList[]) : INITIAL_LISTS;
    } catch {
      return INITIAL_LISTS;
    }
  });

  const [logs, setLogs] = useState<DispatchLogEntry[]>(() => {
    try {
      const saved = localStorage.getItem(logsKey) ?? localStorage.getItem(LEGACY_STORAGE_LOGS);
      return saved ? (JSON.parse(saved) as DispatchLogEntry[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const savedL = localStorage.getItem(listsKey);
      const savedLog = localStorage.getItem(logsKey);
      setLists(savedL ? (JSON.parse(savedL) as DistributionList[]) : INITIAL_LISTS);
      setLogs(savedLog ? (JSON.parse(savedLog) as DispatchLogEntry[]) : []);
    } catch {
      setLists(INITIAL_LISTS);
      setLogs([]);
    }
  }, [listsKey, logsKey]);

  const [selectedListId, setSelectedListId] = useState<string>(lists[0]?.id ?? '');
  const [newListName, setNewListName] = useState('');
  const [newEmailInput, setNewEmailInput] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(listsKey, JSON.stringify(lists));
    } catch {
      // ignore
    }
  }, [lists, listsKey]);

  useEffect(() => {
    try {
      localStorage.setItem(logsKey, JSON.stringify(logs));
    } catch {
      // ignore
    }
  }, [logs, logsKey]);

  const activeList = lists.find((l) => l.id === selectedListId) ?? lists[0] ?? null;

  const targetDossier = useMemo(() => {
    if (!activeList) return dossiers[0] ?? null;
    return dossiers.find((d) => d.id === activeList.dossierId) ?? dossiers[0] ?? null;
  }, [activeList, dossiers]);

  const targetIncidents = useMemo(() => {
    if (!targetDossier) return incidents.slice(0, 5);
    return incidents.filter((inc) => targetDossier.incidentIds.includes(inc.id));
  }, [targetDossier, incidents]);

  const targetMatches = useMemo(() => {
    if (!targetDossier) return [];
    return correlateAdHocQuery(
      {
        titleOrCompany: targetDossier.name,
        nafOrSector: targetDossier.criteria.nafPrefixes.join(' '),
        modusOperandi: targetDossier.criteria.modusOperandi.join(' '),
        suspectedActor: targetDossier.criteria.suspectedActors.join(' '),
        geoZone:
          targetDossier.territory.level === 'eu' ? 'UE France' : targetDossier.territory.label,
        freeNotes: targetDossier.criteria.keywords.join(' ')
      },
      incidents
    );
  }, [targetDossier, incidents]);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4500);
  };

  const updateActiveList = (patch: Partial<DistributionList>) => {
    if (!activeList) return;
    setLists((prev) => prev.map((l) => (l.id === activeList.id ? { ...l, ...patch } : l)));
  };

  const handleCreateList = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListName.trim()) return;
    const created: DistributionList = {
      id: `list-${Date.now()}`,
      name: newListName.trim(),
      recipients: [],
      dossierId: dossiers[0]?.id ?? 'ALL',
      frequency: 'manual',
      sendTime: '07:30',
      sendDayOfWeek: 'Lundi',
      subjectPrefix: '[Noctua IE — Newsletter Veille]',
      introMessage:
        'Bonjour,\nVeuillez trouver ci-joint le rapport PDF normé Noctua IE établi à partir de sources ouvertes.',
      includePdfNotice: true,
      enabled: true
    };
    setLists((prev) => [created, ...prev]);
    setSelectedListId(created.id);
    setNewListName('');
    notify(`Liste de diffusion « ${created.name} » créée.`);
  };

  const handleAddRecipient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeList) return;
    const email = newEmailInput.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      notify('Veuillez saisir une adresse email professionnelle valide.');
      return;
    }
    if (activeList.recipients.includes(email)) {
      notify('Cette adresse figure déjà dans la liste.');
      return;
    }
    updateActiveList({ recipients: [...activeList.recipients, email] });
    setNewEmailInput('');
  };

  const buildNewsletterText = (pdfFilename?: string): { subject: string; body: string } => {
    const title = targetDossier ? targetDossier.name : 'Synthèse Générale Noctua IE';
    const dateFr = new Date().toLocaleDateString('fr-FR');
    const subject = `${activeList?.subjectPrefix || '[Noctua IE]'} ${title} — ${dateFr}`;
    const synthesis = buildDeterministicSynthesis(title, targetMatches);

    const factsList = targetIncidents
      .map(
        (inc, i) =>
          `${i + 1}. [${inc.date}] ${inc.targetCompany} (${inc.location.departmentName}, NAF ${inc.sirene.nafCode}) — ${inc.title}\n   Source vérifiée : ${inc.primarySource.url}`
      )
      .join('\n');

    const body = [
      activeList?.introMessage || '',
      '',
      `=== BULLETIN NOCTUA IE (${dateFr}) ===`,
      `Dossier : ${title}`,
      `Expéditeur / Analyste : ${analystId}`,
      `Mention : AIDE À LA DÉCISION / USAGE RESTREINT (Sources ouvertes uniquement)`,
      '',
      '--- FAITS RATTACHÉS ---',
      factsList || 'Aucun fait rattaché.',
      '',
      '--- SYNTHÈSE ---',
      synthesis,
      '',
      pdfFilename
        ? `Pièce jointe PDF normée générée : ${pdfFilename} (à joindre depuis votre dossier Téléchargements)`
        : 'Rapport PDF normé disponible via le bouton Exporter PDF normé de Noctua IE.'
    ].join('\n');

    return { subject, body };
  };

  const handleManualDispatch = () => {
    if (!activeList || !targetDossier) return;
    const pdfFilename = exportDossierPdf({
      dossier: targetDossier,
      incidents: targetIncidents,
      matches: targetMatches,
      analystId
    });

    const { subject, body } = buildNewsletterText(pdfFilename);
    const bcc = activeList.recipients.join(',');
    const mailtoUrl = `mailto:?bcc=${encodeURIComponent(bcc)}&subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(body)}`;

    const entry: DispatchLogEntry = {
      id: `log-${Date.now()}`,
      listId: activeList.id,
      listName: activeList.name,
      sentAt: new Date().toISOString(),
      mode: 'manuel',
      recipientCount: activeList.recipients.length,
      pdfFilename,
      status: 'PDF téléchargé + brouillon messagerie ouvert (destinataires en CCI)'
    };

    setLogs((prev) => [entry, ...prev].slice(0, 20));
    updateActiveList({ lastSentAt: entry.sentAt });

    // Ouvre la messagerie locale (Outlook / Thunderbird / Webmail par défaut)
    window.location.href = mailtoUrl;
    notify(
      `Rapport ${pdfFilename} téléchargé et messagerie ouverte (${activeList.recipients.length} destinataire(s) en CCI). Pensez à glisser le PDF en pièce jointe.`
    );
  };

  const handleCopyNewsletter = async () => {
    const { subject, body } = buildNewsletterText();
    try {
      await navigator.clipboard.writeText(`Objet : ${subject}\n\n${body}`);
      notify('Contenu complet de la Newsletter copié dans le presse-papiers.');
    } catch {
      notify('Impossible de copier automatiquement (utilisez l’aperçu ci-dessous).');
    }
  };

  const handleExportAutomationConfig = () => {
    const payload = {
      format: 'noctua-ie-newsletter-config',
      updatedAt: new Date().toISOString(),
      analystId,
      lists
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'newsletter-config.json';
    a.click();
    URL.revokeObjectURL(url);
    notify(
      'Fichier newsletter-config.json téléchargé : placez-le dans public/data/ de votre dépôt GitHub pour activer les envois automatisés.'
    );
  };

  const previewData = useMemo(() => buildNewsletterText('RAPPORT_NOCTUA_IE.pdf'), [activeList, targetDossier, targetIncidents, targetMatches, analystId]);

  return (
    <section className="stitch-panel space-y-4 border-2 border-cyan-electric/60 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700 pb-3">
        <div>
          <h2 className="inline-flex items-center gap-2 text-base font-extrabold uppercase tracking-wider text-white">
            <Mail className="w-5 h-5 text-cyan-electric" />
            Listes de Diffusion &amp; Newsletter Rapport PDF (À la demande ou Automatisé)
          </h2>
          <p className="text-xs text-slate-300">
            Diffusez vos rapports PDF normés vers vos destinataires professionnels en CCI, à la
            demande ou selon un calendrier automatisé.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportAutomationConfig}
          className="stitch-btn py-1.5 text-xs"
          title="Télécharger la configuration pour l'envoi automatique via GitHub Actions"
        >
          <Download className="w-3.5 h-3.5 text-cyan-electric" />
          Exporter config automatisée (.json)
        </button>
      </div>

      {toast && (
        <div className="rounded-xl border-2 border-emerald-400 bg-emerald-950/70 px-4 py-2.5 text-xs font-bold text-emerald-100">
          {toast}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Colonne gauche : gestion des listes de diffusion */}
        <div className="xl:col-span-4 space-y-3">
          <form onSubmit={handleCreateList} className="flex gap-2">
            <input
              type="text"
              value={newListName}
              onChange={(e) => setNewListName(e.target.value)}
              placeholder="Nouvelle liste (ex. Préfecture / CECOP)..."
              className="stitch-input py-2 text-xs"
            />
            <button type="submit" className="stitch-btn-primary shrink-0 py-2 text-xs">
              <PlusCircle className="w-4 h-4 text-cyan-electric" />
              Créer
            </button>
          </form>

          <div className="space-y-2">
            {lists.map((l) => {
              const selected = activeList?.id === l.id;
              return (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setSelectedListId(l.id)}
                  className={`w-full rounded-xl border-2 p-3 text-left transition-all ${
                    selected
                      ? 'border-cyan-electric bg-cyan-500/15 shadow-cyan-glow'
                      : 'border-slate-700 bg-obsidian-900 hover:border-slate-500'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-white">
                      <Users className="w-3.5 h-3.5 text-cyan-electric" />
                      {l.name}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                        l.frequency === 'manual'
                          ? 'bg-slate-700 text-slate-200'
                          : 'bg-emerald-900/80 text-emerald-200 border border-emerald-500/60'
                      }`}
                    >
                      {l.frequency === 'manual' ? 'Manuel' : 'Auto'}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-300">
                    {l.recipients.length} destinataire(s) · {FREQ_LABELS[l.frequency]}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Colonne droite : paramétrage, destinataires, envoi manuel & planning auto */}
        <div className="xl:col-span-8">
          {activeList ? (
            <div className="space-y-4 rounded-xl border border-slate-700 bg-obsidian-900 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 pb-3">
                <div>
                  <h3 className="text-base font-extrabold text-white">{activeList.name}</h3>
                  <p className="text-[11px] text-slate-300">
                    {activeList.lastSentAt
                      ? `Dernière diffusion : ${new Date(activeList.lastSentAt).toLocaleString('fr-FR')}`
                      : 'Aucune diffusion enregistrée pour le moment.'}
                  </p>
                </div>

                {lists.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setLists((prev) => prev.filter((x) => x.id !== activeList.id))}
                    className="stitch-btn-danger py-1.5 px-2.5 text-xs"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Supprimer
                  </button>
                )}
              </div>

              {/* Paramètres : dossier lié + fréquence (manuel ou automatisé) */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-200">
                    Dossier PDF à diffuser
                  </label>
                  <select
                    value={activeList.dossierId}
                    onChange={(e) => updateActiveList({ dossierId: e.target.value })}
                    className="stitch-input py-2 text-xs"
                  >
                    {dossiers.map((d) => (
                      <option key={d.id} value={d.id} className="bg-obsidian-900 text-white">
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-200">
                    Mode &amp; cadence d&apos;envoi
                  </label>
                  <select
                    value={activeList.frequency}
                    onChange={(e) =>
                      updateActiveList({ frequency: e.target.value as NewsletterFrequency })
                    }
                    className="stitch-input py-2 text-xs font-bold text-cyan-200"
                  >
                    <option value="manual" className="bg-obsidian-900 text-white">
                      À la demande (envoi manuel)
                    </option>
                    <option value="daily" className="bg-obsidian-900 text-white">
                      Automatisé — Quotidien
                    </option>
                    <option value="weekly" className="bg-obsidian-900 text-white">
                      Automatisé — Hebdomadaire
                    </option>
                    <option value="monthly" className="bg-obsidian-900 text-white">
                      Automatisé — Mensuel (1er du mois)
                    </option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-200">
                    Horaire prévu (mode auto)
                  </label>
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-cyan-electric shrink-0" />
                    <input
                      type="time"
                      value={activeList.sendTime}
                      onChange={(e) => updateActiveList({ sendTime: e.target.value })}
                      style={{ colorScheme: 'dark' }}
                      className="stitch-input py-2 font-mono text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Destinataires (adresses institutionnelles en CCI) */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-200">
                  Destinataires de la liste de diffusion ({activeList.recipients.length} adresse(s)
                  — envoi systématique en CCI)
                </label>

                <form onSubmit={handleAddRecipient} className="flex gap-2">
                  <input
                    type="email"
                    value={newEmailInput}
                    onChange={(e) => setNewEmailInput(e.target.value)}
                    placeholder="Ajouter une boîte pro (ex. cecop-dept@interieur.gouv.fr)..."
                    className="stitch-input py-2 text-xs"
                  />
                  <button type="submit" className="stitch-btn shrink-0 py-2 text-xs">
                    <PlusCircle className="w-3.5 h-3.5 text-emerald-300" />
                    Ajouter
                  </button>
                </form>

                <div className="flex flex-wrap gap-2 pt-1">
                  {activeList.recipients.length === 0 ? (
                    <span className="text-xs italic text-slate-400">
                      Aucun destinataire enregistré dans cette liste.
                    </span>
                  ) : (
                    activeList.recipients.map((email) => (
                      <span
                        key={email}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/60 bg-obsidian-950 px-2.5 py-1 text-xs font-semibold text-white"
                      >
                        {email}
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveList({
                              recipients: activeList.recipients.filter((r) => r !== email)
                            })
                          }
                          className="text-slate-400 hover:text-red-400"
                          title="Retirer cette adresse"
                        >
                          ×
                        </button>
                      </span>
                    ))
                  )}
                </div>
              </div>

              {/* Objet & message d'accompagnement */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-200">
                    Préfixe d&apos;objet de la Newsletter
                  </label>
                  <input
                    type="text"
                    value={activeList.subjectPrefix}
                    onChange={(e) => updateActiveList({ subjectPrefix: e.target.value })}
                    className="stitch-input py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-200">
                    Message d&apos;accompagnement
                  </label>
                  <input
                    type="text"
                    value={activeList.introMessage}
                    onChange={(e) => updateActiveList({ introMessage: e.target.value })}
                    className="stitch-input py-2 text-xs"
                  />
                </div>
              </div>

              {/* Boutons d'action Newsletter (Envoi immédiat PDF + Messagerie / Copie / Aperçu) */}
              <div className="flex flex-wrap items-center gap-2 border-t border-slate-700 pt-3">
                <button
                  type="button"
                  onClick={handleManualDispatch}
                  className="stitch-btn-primary"
                >
                  <Send className="w-4 h-4 text-cyan-electric" />
                  Générer le PDF &amp; Diffuser maintenant (à la demande)
                </button>

                <button type="button" onClick={handleCopyNewsletter} className="stitch-btn text-xs">
                  <Copy className="w-3.5 h-3.5 text-cyan-electric" />
                  Copier la Newsletter (texte)
                </button>

                <button
                  type="button"
                  onClick={() => setShowPreview((v) => !v)}
                  className="stitch-btn text-xs"
                >
                  <Eye className="w-3.5 h-3.5 text-cyan-electric" />
                  {showPreview ? 'Masquer l’aperçu' : 'Aperçu Newsletter'}
                </button>
              </div>

              {showPreview && (
                <div className="rounded-xl border border-cyan-electric/50 bg-obsidian-950 p-3.5 text-xs">
                  <div className="font-bold text-cyan-electric">
                    Objet : {previewData.subject}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    CCI : {activeList.recipients.join(', ') || '(aucun destinataire)'}
                  </div>
                  <pre className="mt-2.5 max-h-56 overflow-y-auto whitespace-pre-wrap font-sans text-xs text-slate-100">
                    {previewData.body}
                  </pre>
                </div>
              )}

              {/* Journal des diffusions */}
              {logs.length > 0 && (
                <div className="rounded-xl border border-slate-700 bg-obsidian-950 p-3">
                  <div className="text-xs font-extrabold uppercase text-slate-300">
                    Journal des diffusions récentes
                  </div>
                  <div className="mt-2 space-y-1.5">
                    {logs.slice(0, 4).map((lg) => (
                      <div
                        key={lg.id}
                        className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-200"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          <strong>{lg.listName}</strong> ({lg.recipientCount} dest. · {lg.mode})
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono text-cyan-300">
                          <FileDown className="w-3 h-3" />
                          {lg.pdfFilename} · {new Date(lg.sentAt).toLocaleTimeString('fr-FR')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
};
