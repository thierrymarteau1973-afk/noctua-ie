import React, { useRef, useState } from 'react';
import {
  FolderPlus,
  FileDown,
  Upload,
  Download,
  BellRing,
  CheckCircle2,
  XCircle,
  Trash2,
  MapPin,
  ShieldAlert,
  ExternalLink,
  Lock,
  FileSpreadsheet
} from 'lucide-react';
import { Dossier, DossierAlert, Incident, TerritorySelection } from '../../types';
import { correlateAdHocQuery } from '../../services/correlationEngine';
import { exportDossierPdf } from '../../services/pdfExport';
import {
  decryptDossierPackage,
  encryptDossierForExport,
  EncryptedNoctuaPackage,
  exportDossierCsv
} from '../../services/cryptoExport';
import { NewsletterDispatchPanel } from '../NewsletterDispatchPanel';
import { WatchlistBodaccPanel } from '../WatchlistBodaccPanel';
import { SpeakButton } from '../SpeakButton';

interface DossiersTabProps {
  userKey: string;
  dossiers: Dossier[];
  alerts: DossierAlert[];
  incidents: Incident[];
  analystId: string;
  currentTerritory: TerritorySelection;
  onCreateDossier: (dossier: Dossier) => void;
  onUpdateDossier: (dossier: Dossier) => void;
  onDeleteDossier: (dossierId: string) => void;
  onAttachIncident: (dossierId: string, incidentId: string) => void;
  onIgnoreAlert: (dossierId: string, incidentId: string) => void;
  onImportDossier: (dossier: Dossier) => void;
  onInspectIncident: (incident: Incident) => void;
}

export const DossiersTab: React.FC<DossiersTabProps> = ({
  userKey,
  dossiers,
  alerts,
  incidents,
  analystId,
  currentTerritory,
  onCreateDossier,
  onUpdateDossier,
  onDeleteDossier,
  onAttachIncident,
  onIgnoreAlert,
  onImportDossier,
  onInspectIncident
}) => {
  const [selectedId, setSelectedId] = useState<string>(dossiers[0]?.id ?? '');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newNaf, setNewNaf] = useState('30.30Z');
  const [newModus, setNewModus] = useState('rançongiciel, VPN, drone');
  const [newKeywords, setNewKeywords] = useState('');
  const [feedSearch, setFeedSearch] = useState('');
  const [showFeedPicker, setShowFeedPicker] = useState(false);
  const [encryptPassword, setEncryptPassword] = useState('');
  const [showEncryptBar, setShowEncryptBar] = useState(false);
  const [pendingEncryptedPkg, setPendingEncryptedPkg] = useState<EncryptedNoctuaPackage | null>(null);
  const [decryptPassword, setDecryptPassword] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeDossier = dossiers.find((d) => d.id === selectedId) ?? dossiers[0] ?? null;

  const attachedIncidents = activeDossier
    ? incidents.filter((inc) => activeDossier.incidentIds.includes(inc.id))
    : [];

  const correlatedMatches = activeDossier
    ? correlateAdHocQuery(
        {
          titleOrCompany: activeDossier.name,
          nafOrSector: activeDossier.criteria.nafPrefixes.join(' '),
          modusOperandi: activeDossier.criteria.modusOperandi.join(' '),
          suspectedActor: activeDossier.criteria.suspectedActors.join(' '),
          geoZone:
            activeDossier.territory.level === 'eu' ? 'UE France' : activeDossier.territory.label,
          freeNotes: activeDossier.criteria.keywords.join(' ')
        },
        incidents
      )
    : [];

  const showToast = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const now = new Date().toISOString();
    const created: Dossier = {
      id: `dos-${Date.now()}`,
      reference: `DOS-${new Date().getFullYear()}-${String(dossiers.length + 1).padStart(3, '0')}`,
      name: newName.trim(),
      description:
        newDescription.trim() ||
        `Dossier de suivi créé sur le périmètre ${currentTerritory.label}.`,
      analystId,
      createdAt: now,
      updatedAt: now,
      territory: currentTerritory,
      criteria: {
        nafPrefixes: newNaf
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        modusOperandi: newModus
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        suspectedActors: [],
        keywords: newKeywords
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      },
      incidentIds: [],
      dismissedIncidentIds: [],
      notes: ''
    };
    onCreateDossier(created);
    setSelectedId(created.id);
    setNewName('');
    setNewDescription('');
    setNewKeywords('');
    setShowCreateForm(false);
    showToast(`Dossier de suivi « ${created.name} » créé.`);
  };

  const handleExportJson = (dossier: Dossier) => {
    const payload = {
      format: 'noctua-ie-dossier',
      version: '1.0',
      exportedAt: new Date().toISOString(),
      dossier
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${dossier.reference.toLowerCase()}.noctua.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Dossier exporté (${dossier.reference.toLowerCase()}.noctua.json).`);
  };

  const handleExportEncrypted = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDossier || encryptPassword.trim().length < 6) {
      showToast('Choisissez un mot de passe d’au moins 6 caractères pour chiffrer le dossier.');
      return;
    }
    const pkg = await encryptDossierForExport(activeDossier, encryptPassword.trim());
    const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeDossier.reference.toLowerCase()}.noctua.enc.json`;
    a.click();
    URL.revokeObjectURL(url);
    setEncryptPassword('');
    setShowEncryptBar(false);
    showToast(
      `Dossier chiffré AES-256 exporté (${activeDossier.reference.toLowerCase()}.noctua.enc.json).`
    );
  };

  const handleExportCsv = () => {
    if (!activeDossier) return;
    const filename = exportDossierCsv(activeDossier, attachedIncidents, correlatedMatches);
    showToast(`Tableau Excel / CSV généré : ${filename}`);
  };

  const handleDecryptPending = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingEncryptedPkg) return;
    try {
      const decrypted = await decryptDossierPackage(pendingEncryptedPkg, decryptPassword);
      const cloned: Dossier = {
        ...decrypted,
        id: `dos-dec-${Date.now()}`,
        updatedAt: new Date().toISOString()
      };
      onImportDossier(cloned);
      setSelectedId(cloned.id);
      setPendingEncryptedPkg(null);
      setDecryptPassword('');
      showToast(`Dossier chiffré « ${cloned.name} » déchiffré et importé avec succès.`);
    } catch {
      showToast('Mot de passe incorrect ou fichier chiffré endommagé.');
    }
  };

  const handleImportJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (parsed?.format === 'noctua-ie-dossier-encrypted') {
          setPendingEncryptedPkg(parsed as EncryptedNoctuaPackage);
          showToast('Fichier chiffré AES-256 détecté : saisissez le mot de passe pour le déchiffrer.');
          return;
        }
        const incoming: Dossier = parsed.dossier ?? parsed;
        if (!incoming.name || !incoming.criteria) {
          throw new Error('Structure de dossier .noctua.json invalide.');
        }
        const cloned: Dossier = {
          ...incoming,
          id: `dos-imp-${Date.now()}`,
          updatedAt: new Date().toISOString()
        };
        onImportDossier(cloned);
        setSelectedId(cloned.id);
        showToast(`Dossier « ${cloned.name} » importé avec succès.`);
      } catch (err) {
        showToast(`Erreur d'import : ${(err as Error).message}`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportPdf = () => {
    if (!activeDossier) return;
    const filename = exportDossierPdf({
      dossier: activeDossier,
      incidents: attachedIncidents,
      matches: correlatedMatches,
      analystId
    });
    showToast(`Rapport PDF normé généré : ${filename}`);
  };

  return (
    <div className="space-y-4">
      {feedback && (
        <div className="rounded-xl border-2 border-emerald-400 bg-emerald-950/75 px-4 py-2.5 text-sm font-bold text-emerald-100">
          {feedback}
        </div>
      )}

      {pendingEncryptedPkg && (
        <form
          onSubmit={handleDecryptPending}
          className="flex flex-wrap items-center gap-3 rounded-xl border-2 border-cyan-electric bg-obsidian-900 p-4"
        >
          <Lock className="h-5 w-5 shrink-0 text-cyan-electric" />
          <span className="text-xs font-extrabold text-white">
            Dossier chiffré AES-256 détecté — saisissez le mot de passe d&apos;échange :
          </span>
          <input
            type="password"
            required
            value={decryptPassword}
            onChange={(e) => setDecryptPassword(e.target.value)}
            placeholder="Mot de passe du dossier..."
            className="stitch-input w-64 py-1.5 text-xs"
          />
          <button type="submit" className="stitch-btn-primary py-1.5 text-xs">
            Déchiffrer &amp; Importer
          </button>
          <button
            type="button"
            onClick={() => {
              setPendingEncryptedPkg(null);
              setDecryptPassword('');
            }}
            className="stitch-btn py-1.5 text-xs"
          >
            Annuler
          </button>
        </form>
      )}

      {/* File d'alertes de rattachement automatique */}
      {alerts.length > 0 && (
        <section className="stitch-panel border-2 border-amber-500/70 p-4">
          <h2 className="inline-flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-amber-300">
            <BellRing className="w-4 h-4" />
            Alertes de rattachement en attente ({alerts.length})
          </h2>
          <div className="mt-3 grid grid-cols-1 gap-2.5 lg:grid-cols-2">
            {alerts.map((al) => (
              <div
                key={al.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/50 bg-obsidian-900 p-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-extrabold text-amber-200">
                    Dossier [{al.dossierName}] · [{al.match.strength}] ({al.match.score}/4)
                  </div>
                  <div className="mt-0.5 text-sm font-bold text-white">
                    {al.incident.targetCompany} ({al.incident.location.departmentName})
                  </div>
                  <div className="text-xs text-slate-300">{al.match.reasons.join(' ; ')}</div>
                  <a
                    href={al.incident.primarySource.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-cyan-electric underline hover:text-cyan-200 break-all"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    <span>
                      {al.incident.primarySource.mediaName} — {al.incident.primarySource.url}
                    </span>
                  </a>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <SpeakButton speechId={`dos-alert-${al.id}`} incident={al.incident} compact />
                  <button
                    type="button"
                    onClick={() => onAttachIncident(al.dossierId, al.incident.id)}
                    className="inline-flex items-center gap-1 rounded-lg border-2 border-emerald-400 bg-emerald-600/25 px-3 py-1.5 text-xs font-bold text-emerald-100 hover:bg-emerald-600/40"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Rattacher
                  </button>
                  <button
                    type="button"
                    onClick={() => onIgnoreAlert(al.dossierId, al.incident.id)}
                    className="stitch-btn py-1.5 text-xs"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Ignorer
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Liste des dossiers + import / création */}
        <div className="xl:col-span-4 space-y-3">
          <div className="stitch-panel p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 pb-3">
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-white">
                Mes Dossiers ({dossiers.length})
              </h2>
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,.noctua.json"
                  onChange={handleImportJsonFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="stitch-btn py-1.5 text-xs"
                >
                  <Upload className="w-3.5 h-3.5 text-cyan-electric" />
                  Importer un dossier
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateForm((v) => !v)}
                  className="stitch-btn-primary py-1.5 text-xs"
                >
                  <FolderPlus className="w-3.5 h-3.5 text-cyan-electric" />
                  Créer un dossier
                </button>
              </div>
            </div>

            {showCreateForm && (
              <form
                onSubmit={handleCreate}
                className="mt-3 space-y-2.5 rounded-xl border-2 border-cyan-electric/60 bg-obsidian-900 p-3"
              >
                <div className="text-xs font-extrabold uppercase text-cyan-electric">
                  Nouveau dossier de suivi (périmètre : {currentTerritory.label})
                </div>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Nom du dossier (ex. Filière Aéronautique 64/33)"
                  className="stitch-input py-2 text-xs"
                />
                <input
                  type="text"
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Objet / description du suivi (facultatif)"
                  className="stitch-input py-2 text-xs"
                />
                <input
                  type="text"
                  value={newNaf}
                  onChange={(e) => setNewNaf(e.target.value)}
                  placeholder="Codes NAF surveillés (séparés par virgule)"
                  className="stitch-input py-2 text-xs"
                />
                <input
                  type="text"
                  value={newModus}
                  onChange={(e) => setNewModus(e.target.value)}
                  placeholder="Modes opératoires surveillés (ex. rançongiciel, VPN, drone)"
                  className="stitch-input py-2 text-xs"
                />
                <input
                  type="text"
                  value={newKeywords}
                  onChange={(e) => setNewKeywords(e.target.value)}
                  placeholder="Mots-clés de veille (ex. Dassault, Safran, Lacq)"
                  className="stitch-input py-2 text-xs"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCreateForm(false)}
                    className="stitch-btn py-1.5 text-xs"
                  >
                    Annuler
                  </button>
                  <button type="submit" className="stitch-btn-primary py-1.5 text-xs">
                    Créer le dossier
                  </button>
                </div>
              </form>
            )}

            <div className="mt-3 space-y-2">
              {dossiers.map((d) => {
                const isSelected = activeDossier?.id === d.id;
                const dAlerts = alerts.filter((a) => a.dossierId === d.id).length;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setSelectedId(d.id)}
                    className={`w-full rounded-xl border-2 p-3 text-left transition-all ${
                      isSelected
                        ? 'border-cyan-electric bg-cyan-500/15 shadow-cyan-glow'
                        : 'border-slate-700 bg-obsidian-900 hover:border-slate-500'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-cyan-electric">
                        {d.reference}
                      </span>
                      {dAlerts > 0 && (
                        <span className="rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                          {dAlerts} alerte(s)
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-sm font-extrabold text-white">{d.name}</div>
                    <div className="mt-1 text-[11px] text-slate-300">
                      {d.territory.label} · {d.incidentIds.length} fait(s) rattaché(s)
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Détail du dossier sélectionné, partage .noctua.json & Export PDF normé */}
        <div className="xl:col-span-8">
          {activeDossier ? (
            <div className="stitch-panel space-y-4 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-700 pb-4">
                <div>
                  <span className="font-mono text-xs font-extrabold text-cyan-electric">
                    {activeDossier.reference} · Périmètre : {activeDossier.territory.label}
                  </span>
                  <h2 className="mt-0.5 text-xl font-extrabold text-white">{activeDossier.name}</h2>
                  <p className="mt-1 text-xs text-slate-300">{activeDossier.description}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportPdf}
                    className="stitch-btn-primary"
                    title="Générer le rapport PDF normé en 6 sections (Police / Gendarmerie / CECOP)"
                  >
                    <FileDown className="w-4 h-4 text-cyan-electric" />
                    Exporter PDF normé
                  </button>

                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="stitch-btn text-xs"
                    title="Exporter toutes les cibles, SIRET, GPS et URLs vérifiées au format Excel (.csv)"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-emerald-300" />
                    Export Excel (.csv)
                  </button>

                  <button
                    type="button"
                    onClick={() => handleExportJson(activeDossier)}
                    className="stitch-btn text-xs"
                  >
                    <Download className="w-4 h-4 text-cyan-electric" />
                    Export (.noctua.json)
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowEncryptBar((v) => !v)}
                    className="stitch-btn border-amber-400/80 text-xs text-amber-100 hover:border-amber-300"
                    title="Exporter ce dossier protégé par mot de passe (chiffrement AES-256-GCM)"
                  >
                    <Lock className="w-4 h-4 text-amber-300" />
                    Export chiffré (AES-256)
                  </button>

                  {dossiers.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteDossier(activeDossier.id)}
                      className="stitch-btn-danger px-2.5"
                      title="Supprimer ce dossier"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {showEncryptBar && (
                <form
                  onSubmit={handleExportEncrypted}
                  className="flex flex-wrap items-center gap-2.5 rounded-xl border-2 border-amber-400/80 bg-amber-950/35 p-3"
                >
                  <Lock className="h-4 w-4 shrink-0 text-amber-300" />
                  <span className="text-xs font-bold text-amber-100">
                    Chiffrement local AES-256-GCM :
                  </span>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={encryptPassword}
                    onChange={(e) => setEncryptPassword(e.target.value)}
                    placeholder="Mot de passe (min. 6 caractères)..."
                    className="stitch-input w-64 py-1.5 text-xs"
                  />
                  <button type="submit" className="stitch-btn-amber py-1.5 text-xs">
                    Télécharger .noctua.enc.json
                  </button>
                </form>
              )}

              {/* Signature de surveillance */}
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-700 bg-obsidian-900 p-3.5 md:grid-cols-3 text-xs">
                <div>
                  <div className="font-bold text-slate-400">Codes NAF surveillés</div>
                  <div className="mt-1 font-mono font-bold text-cyan-200">
                    {activeDossier.criteria.nafPrefixes.join(', ') || 'Tous'}
                  </div>
                </div>
                <div>
                  <div className="font-bold text-slate-400">Modes opératoires</div>
                  <div className="mt-1 font-semibold text-white">
                    {activeDossier.criteria.modusOperandi.join(', ') || 'Multi-menaces'}
                  </div>
                </div>
                <div>
                  <div className="font-bold text-slate-400">Mots-clés signature</div>
                  <div className="mt-1 font-semibold text-white">
                    {activeDossier.criteria.keywords.join(', ') || 'Aucun'}
                  </div>
                </div>
              </div>

              {/* Faits rattachés + alimentation directe depuis le flux d'infos */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold uppercase tracking-wider text-white">
                    Faits rattachés au dossier ({attachedIncidents.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowFeedPicker((v) => !v)}
                    className="stitch-btn-primary py-1.5 text-xs"
                  >
                    <FolderPlus className="w-3.5 h-3.5 text-cyan-electric" />
                    {showFeedPicker
                      ? 'Masquer le flux d’infos'
                      : 'Alimenter depuis le flux d’infos'}
                  </button>
                </div>

                {showFeedPicker && (
                  <div className="mt-3 rounded-xl border-2 border-cyan-electric/60 bg-obsidian-950 p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold uppercase text-cyan-electric">
                        Flux d&apos;informations OSINT disponibles à classer dans ce dossier
                      </span>
                      <input
                        type="text"
                        value={feedSearch}
                        onChange={(e) => setFeedSearch(e.target.value)}
                        placeholder="Filtrer par entreprise, département, mot-clé..."
                        className="stitch-input w-full sm:w-72 py-1.5 text-xs"
                      />
                    </div>
                    <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                      {incidents
                        .filter((inc) => !activeDossier.incidentIds.includes(inc.id))
                        .filter((inc) => {
                          if (!feedSearch.trim()) return true;
                          const q = feedSearch.toLowerCase();
                          return `${inc.targetCompany} ${inc.title} ${inc.location.departmentName} ${inc.sirene.nafCode} ${inc.threatType}`
                            .toLowerCase()
                            .includes(q);
                        })
                        .map((inc) => (
                          <div
                            key={inc.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-700 bg-obsidian-900 p-2.5"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-extrabold text-white">
                                {inc.targetCompany}{' '}
                                <span className="font-normal text-cyan-300">
                                  ({inc.location.departmentName} · {inc.date})
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-300 line-clamp-1">
                                {inc.title}
                              </div>
                              <a
                                href={inc.primarySource.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-bold text-cyan-electric underline hover:text-cyan-200 break-all"
                              >
                                <ExternalLink className="w-3 h-3 shrink-0" />
                                <span>
                                  {inc.primarySource.mediaName} — {inc.primarySource.url}
                                </span>
                              </a>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <SpeakButton speechId={`feed-${inc.id}`} incident={inc} compact />
                              <button
                                type="button"
                                onClick={() => {
                                  onAttachIncident(activeDossier.id, inc.id);
                                  showToast(`« ${inc.targetCompany} » ajouté au dossier.`);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border-2 border-emerald-400 bg-emerald-600/25 px-2.5 py-1 text-xs font-extrabold text-emerald-100 hover:bg-emerald-600/40 shrink-0"
                              >
                                <FolderPlus className="w-3.5 h-3.5" />
                                Ajouter au dossier
                              </button>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                <div className="mt-2.5 space-y-2.5">
                  {attachedIncidents.length === 0 ? (
                    <p className="rounded-xl border border-slate-700 bg-obsidian-900 p-3 text-xs text-slate-300">
                      Aucun fait rattaché. Ouvrez un signet sur la carte ou acceptez une alerte
                      ci-dessus pour alimenter ce dossier.
                    </p>
                  ) : (
                    attachedIncidents.map((inc) => (
                      <div
                        key={inc.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-700 bg-obsidian-900 p-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-extrabold text-white">{inc.targetCompany}</span>
                            <span className="font-mono text-cyan-300">
                              SIRET {inc.sirene.siret}
                            </span>
                            <span className="inline-flex items-center gap-1 text-slate-300">
                              <MapPin className="w-3 h-3 text-cyan-electric" />
                              {inc.location.departmentName}
                            </span>
                            <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                              <ShieldAlert className="w-3 h-3" />
                              {inc.sensitivityScore}/100
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-200">{inc.title}</p>
                          <div className="mt-1 text-[11px]">
                            <a
                              href={inc.primarySource.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-bold text-cyan-electric underline hover:text-cyan-200 break-all"
                            >
                              <ExternalLink className="w-3 h-3 shrink-0" />
                              <span>
                                Source : {inc.primarySource.mediaName} — {inc.primarySource.url}
                              </span>
                            </a>
                            {inc.secondaryMedia.length > 0 && (
                              <span className="ml-2 text-[10px] text-slate-400">
                                (également reprise par {inc.secondaryMedia.join(', ')})
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <SpeakButton speechId={`dos-inc-${inc.id}`} incident={inc} compact />
                          <button
                            type="button"
                            onClick={() => onInspectIncident(inc)}
                            className="stitch-btn py-1.5 text-xs"
                          >
                            Signet
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateDossier({
                                ...activeDossier,
                                incidentIds: activeDossier.incidentIds.filter((id) => id !== inc.id),
                                updatedAt: new Date().toISOString()
                              })
                            }
                            className="stitch-btn-danger py-1.5 px-2.5 text-xs"
                          >
                            Retirer
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Notes analytiques intégrées au PDF */}
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-200">
                  Notes d&apos;analyste (intégrées dans la section 5 du rapport PDF — aucune donnée
                  nominative)
                </label>
                <textarea
                  rows={3}
                  value={activeDossier.notes}
                  onChange={(e) =>
                    onUpdateDossier({
                      ...activeDossier,
                      notes: e.target.value,
                      updatedAt: new Date().toISOString()
                    })
                  }
                  placeholder="Saisissez vos observations de synthèse, points de vigilance pour la prévention des entreprises stratégiques..."
                  className="stitch-input mt-1.5"
                />
              </div>
            </div>
          ) : (
            <div className="stitch-panel p-6 text-sm text-slate-300">
              Créez ou importez un dossier pour commencer.
            </div>
          )}
        </div>
      </div>

      {/* Portefeuille Entreprises Stratégiques (Watchlist SIRET) & Signaux faibles BODACC */}
      <WatchlistBodaccPanel
        userKey={userKey}
        incidents={incidents}
        defaultDepartmentCode={
          currentTerritory.level === 'department' ? currentTerritory.code : '64'
        }
        onInspectIncident={onInspectIncident}
      />

      {/* Module Liste de Diffusion & Newsletter PDF (Envoi à la demande ou Automatisé) */}
      <NewsletterDispatchPanel
        userKey={userKey}
        dossiers={dossiers}
        incidents={incidents}
        analystId={analystId}
      />
    </div>
  );
};
