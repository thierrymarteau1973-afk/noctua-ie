import React, { useState } from 'react';
import { FolderPlus, FolderCheck, PlusCircle, X, CheckCircle2, MapPin } from 'lucide-react';
import { Dossier, Incident, TerritorySelection } from '../types';

interface AssignToDossierModalProps {
  incident: Incident;
  dossiers: Dossier[];
  analystId: string;
  onClose: () => void;
  onAttachToExisting: (dossierId: string, incidentId: string) => void;
  onCreateAndAttach: (newDossier: Dossier) => void;
}

export const AssignToDossierModal: React.FC<AssignToDossierModalProps> = ({
  incident,
  dossiers,
  analystId,
  onClose,
  onAttachToExisting,
  onCreateAndAttach
}) => {
  const [creatingNew, setCreatingNew] = useState(false);
  const [name, setName] = useState(`Suivi — ${incident.targetCompany}`);
  const [description, setDescription] = useState(
    `Dossier de suivi initié à partir du fait du ${incident.date} (${incident.threatType}).`
  );
  const [nafPrefixes, setNafPrefixes] = useState(incident.sirene.nafCode);
  const [modusOperandi, setModusOperandi] = useState(incident.modusOperandi.join(', '));
  const [keywords, setKeywords] = useState(
    `${incident.targetCompany}, ${incident.sirene.filiereStrategique}`
  );
  const [justAddedId, setJustAddedId] = useState<string | null>(null);

  const handlePickExisting = (dossierId: string) => {
    onAttachToExisting(dossierId, incident.id);
    setJustAddedId(dossierId);
    setTimeout(() => {
      onClose();
    }, 650);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const now = new Date().toISOString();
    const territory: TerritorySelection =
      incident.location.countryCode === 'FR'
        ? {
            level: 'department',
            code: incident.location.departmentCode,
            label: `${incident.location.departmentCode} - ${incident.location.departmentName}`
          }
        : {
            level: 'eu',
            code: 'EU',
            label: 'Union européenne (27 États)'
          };

    const created: Dossier = {
      id: `dos-${Date.now()}`,
      reference: `DOS-${new Date().getFullYear()}-${String(dossiers.length + 1).padStart(3, '0')}`,
      name: name.trim(),
      description: description.trim(),
      analystId,
      createdAt: now,
      updatedAt: now,
      territory,
      criteria: {
        nafPrefixes: nafPrefixes
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        modusOperandi: modusOperandi
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        suspectedActors: [],
        keywords: keywords
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      },
      incidentIds: [incident.id],
      dismissedIncidentIds: [],
      notes: ''
    };

    onCreateAndAttach(created);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[1500] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Classer ce fait dans un dossier de suivi"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border-2 border-cyan-electric bg-obsidian-900 shadow-2xl"
      >
        {/* En-tête */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b-2 border-slate-700 bg-obsidian-950 px-5 py-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-cyan-electric">
              <FolderPlus className="w-4 h-4" />
              Alimenter un dossier de suivi
            </div>
            <h3 className="mt-1 text-base font-extrabold text-white">{incident.targetCompany}</h3>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-300">
              <MapPin className="w-3.5 h-3.5 text-cyan-electric" />
              {incident.location.departmentName} · {incident.date} · {incident.threatType}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-lg border-2 border-slate-500 bg-obsidian-800 px-2.5 py-1.5 text-xs font-bold text-white hover:border-cyan-electric"
          >
            <X className="w-4 h-4" />
            Fermer
          </button>
        </div>

        {/* Sélecteur : dossiers existants OU créer un nouveau dossier */}
        <div className="flex shrink-0 gap-2 border-b border-slate-700 bg-obsidian-900 px-5 py-3">
          <button
            type="button"
            onClick={() => setCreatingNew(false)}
            className={`flex-1 rounded-lg border-2 px-3 py-2 text-xs font-extrabold transition-all ${
              !creatingNew
                ? 'border-cyan-electric bg-cyan-500/20 text-white shadow-cyan-glow'
                : 'border-slate-600 bg-obsidian-850 text-slate-200 hover:border-cyan-400'
            }`}
          >
            Dossiers existants ({dossiers.length})
          </button>
          <button
            type="button"
            onClick={() => setCreatingNew(true)}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border-2 px-3 py-2 text-xs font-extrabold transition-all ${
              creatingNew
                ? 'border-emerald-400 bg-emerald-600/25 text-white'
                : 'border-slate-600 bg-obsidian-850 text-slate-200 hover:border-emerald-400'
            }`}
          >
            <PlusCircle className="w-4 h-4 text-emerald-300" />
            Créer un nouveau dossier
          </button>
        </div>

        {/* Contenu défilable */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {!creatingNew ? (
            <div className="space-y-2.5">
              {dossiers.length === 0 ? (
                <div className="rounded-xl border border-slate-700 bg-obsidian-850 p-4 text-center text-xs text-slate-300">
                  Aucun dossier de suivi n&apos;existe encore. Cliquez sur{' '}
                  <strong>Créer un nouveau dossier</strong> ci-dessus.
                </div>
              ) : (
                dossiers.map((d) => {
                  const alreadyIn = d.incidentIds.includes(incident.id);
                  const justAdded = justAddedId === d.id;
                  return (
                    <div
                      key={d.id}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 p-3.5 transition-colors ${
                        alreadyIn || justAdded
                          ? 'border-emerald-500/80 bg-emerald-950/30'
                          : 'border-slate-700 bg-obsidian-850 hover:border-cyan-electric/80'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-mono text-[11px] font-bold text-cyan-electric">
                          {d.reference} · {d.territory.label}
                        </div>
                        <div className="mt-0.5 text-sm font-extrabold text-white">{d.name}</div>
                        <div className="mt-0.5 text-[11px] text-slate-300">
                          {d.incidentIds.length} fait(s) déjà classé(s)
                        </div>
                      </div>

                      {alreadyIn || justAdded ? (
                        <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-emerald-400 bg-emerald-600/25 px-3 py-1.5 text-xs font-extrabold text-emerald-100">
                          <CheckCircle2 className="w-4 h-4" />
                          {justAdded ? 'Ajouté !' : 'Déjà dans ce dossier'}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handlePickExisting(d.id)}
                          className="stitch-btn-primary py-2 text-xs shrink-0"
                        >
                          <FolderCheck className="w-4 h-4 text-cyan-electric" />
                          Ajouter ici
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <form onSubmit={handleCreateSubmit} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-200">
                  Nom du nouveau dossier de suivi *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex. Veille Sous-traitants Aéronautique 64"
                  className="stitch-input"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-200">
                  Objet / Description du suivi
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="stitch-input"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-200">
                    Code(s) NAF surveillé(s)
                  </label>
                  <input
                    type="text"
                    value={nafPrefixes}
                    onChange={(e) => setNafPrefixes(e.target.value)}
                    placeholder="Ex. 30.30Z, 20.14Z"
                    className="stitch-input"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-200">
                    Mots-clés de veille automatique
                  </label>
                  <input
                    type="text"
                    value={keywords}
                    onChange={(e) => setKeywords(e.target.value)}
                    placeholder="Ex. Safran, Lacq, drone..."
                    className="stitch-input"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-200">
                  Modes opératoires suivis (pré-remplis depuis ce fait)
                </label>
                <input
                  type="text"
                  value={modusOperandi}
                  onChange={(e) => setModusOperandi(e.target.value)}
                  className="stitch-input"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreatingNew(false)}
                  className="stitch-btn text-xs"
                >
                  Retour aux dossiers
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-lg border-2 border-emerald-400 bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
                >
                  <FolderPlus className="w-4 h-4" />
                  Créer le dossier et y classer ce fait
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
