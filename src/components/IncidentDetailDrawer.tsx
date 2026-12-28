import React, { useState } from 'react';
import {
  X,
  MapPin,
  Phone,
  Building2,
  ShieldAlert,
  ExternalLink,
  Radar,
  FolderPlus,
  AlertTriangle,
  Lock,
  CheckCircle2,
  Crosshair,
  Search,
  Scale
} from 'lucide-react';
import { BodaccSignal, Dossier, Incident } from '../types';
import { auditIncidentSource } from '../services/factGuard';
import { SpeakButton } from './SpeakButton';
import { formatIncidentDateTime } from '../services/customWatchService';
import { searchSireneCandidates, SireneLookupResult } from '../services/sireneService';
import { fetchBodaccWeakSignals } from '../services/bodaccService';
import { extractFactualEntities } from '../services/entityCorrelationService';

interface IncidentDetailDrawerProps {
  incident: Incident;
  dossiers: Dossier[];
  onClose: () => void;
  onScreenIncident: (incident: Incident) => void;
  onAddToDossier: (dossierId: string, incidentId: string) => void;
  onOpenAssignModal: (incident: Incident) => void;
  onQualifyIncident?: (incidentId: string, candidate: SireneLookupResult) => void;
}

export const IncidentDetailDrawer: React.FC<IncidentDetailDrawerProps> = ({
  incident,
  dossiers,
  onClose,
  onScreenIncident,
  onAddToDossier,
  onOpenAssignModal,
  onQualifyIncident
}) => {
  const [selectedDossierId, setSelectedDossierId] = useState<string>(dossiers[0]?.id ?? '');
  const [addedFeedback, setAddedFeedback] = useState<string | null>(null);
  const sourceAudit = auditIncidentSource(incident);
  const extracted = extractFactualEntities(incident);

  // Qualification officielle en 1 clic Sirene/INSEE + Recoupement BODACC
  const initialQuery =
    incident.sirene.siren && /^\d{9}$/.test(incident.sirene.siren)
      ? incident.sirene.denomination
      : extracted.organizations[0] &&
        !['CERT-FR / ANSSI', 'CISA', 'ENISA'].includes(extracted.organizations[0])
      ? extracted.organizations[0]
      : '';
  const [sireneQuery, setSireneQuery] = useState<string>(initialQuery);
  const [sireneDept, setSireneDept] = useState<string>(
    /^\d{2,3}|2[AB]$/.test(incident.location.departmentCode) ? incident.location.departmentCode : ''
  );
  const [sireneLoading, setSireneLoading] = useState(false);
  const [sireneCandidates, setSireneCandidates] = useState<SireneLookupResult[]>([]);
  const [sireneStatus, setSireneStatus] = useState<string | null>(null);
  const [bodaccLoading, setBodaccLoading] = useState(false);
  const [bodaccSignals, setBodaccSignals] = useState<BodaccSignal[]>([]);
  const [bodaccStatus, setBodaccStatus] = useState<string | null>(null);
  const [qualifiedUrl, setQualifiedUrl] = useState<string | null>(
    incident.sirene.siren && /^\d{9}$/.test(incident.sirene.siren)
      ? `https://annuaire-entreprises.data.gouv.fr/entreprise/${incident.sirene.siren}`
      : null
  );

  const handleSearchSireneBodacc = async () => {
    if (sireneQuery.trim().length < 2) {
      setSireneStatus('Saisissez un nom d’entreprise, un SIREN ou un SIRET.');
      return;
    }
    setSireneLoading(true);
    setSireneStatus(null);
    const res = await searchSireneCandidates(sireneQuery, sireneDept);
    setSireneLoading(false);
    setSireneCandidates(res.candidates);
    setSireneStatus(res.message);

    // Lancer en parallèle le recoupement BODACC sur la requête / premier SIREN
    setBodaccLoading(true);
    const bod = await fetchBodaccWeakSignals({
      queryText: res.candidates[0]?.siren || sireneQuery,
      departmentCode: sireneDept || undefined,
      limit: 6
    });
    setBodaccLoading(false);
    setBodaccSignals(bod.signals);
    setBodaccStatus(bod.message ?? null);
  };

  const handleApplyCandidate = async (cand: SireneLookupResult) => {
    if (onQualifyIncident) {
      onQualifyIncident(incident.id, cand);
    }
    setQualifiedUrl(cand.officialUrl);
    setSireneStatus(`Cible qualifiée et géolocalisée : ${cand.denomination} (SIREN ${cand.siren}).`);
    setSireneCandidates([]);

    setBodaccLoading(true);
    const bod = await fetchBodaccWeakSignals({ queryText: cand.siren, limit: 8 });
    setBodaccLoading(false);
    setBodaccSignals(bod.signals);
    setBodaccStatus(bod.message ?? null);
  };

  const handleAttach = () => {
    if (!selectedDossierId) return;
    onAddToDossier(selectedDossierId, incident.id);
    const target = dossiers.find((d) => d.id === selectedDossierId);
    setAddedFeedback(`Fait ajouté au dossier « ${target?.name ?? ''} »`);
    setTimeout(() => setAddedFeedback(null), 3500);
  };

  const severityBadge =
    incident.severity === 'critique'
      ? 'border-red-400 bg-red-950/75 text-red-100'
      : incident.severity === 'vigilance'
      ? 'border-amber-400 bg-amber-950/75 text-amber-100'
      : 'border-emerald-400 bg-emerald-950/75 text-emerald-100';

  return (
    <div className="fixed inset-0 z-[1400] flex justify-end bg-black/55 backdrop-blur-[2px]" onClick={onClose}>
      <aside
        role="dialog"
        aria-label={`Signet détaillé ${incident.targetCompany}`}
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-[520px] flex-col border-l-2 border-cyan-electric bg-obsidian-900 shadow-2xl"
      >
        {/* En-tête signet fixe */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b-2 border-slate-700 bg-obsidian-950/95 px-5 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded border px-2 py-0.5 text-[11px] font-extrabold uppercase ${severityBadge}`}>
                {incident.severity}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-extrabold ${
                  incident.reliability === 'CONFIRMÉ / OFFICIEL'
                    ? 'border-emerald-400/80 bg-emerald-950/60 text-emerald-200'
                    : 'border-amber-400/80 bg-amber-950/60 text-amber-200'
                }`}
              >
                <CheckCircle2 className="w-3 h-3" />
                {incident.reliability}
              </span>
              {incident.primarySource.isPaywalled && (
                <span className="inline-flex items-center gap-1 rounded border border-orange-400 bg-orange-950/70 px-2 py-0.5 text-[11px] font-extrabold text-orange-200">
                  <Lock className="w-3 h-3" />
                  Contenu partiel / Abonnement requis
                </span>
              )}
            </div>

            <h3 className="mt-2 text-lg font-extrabold text-white leading-snug">
              {incident.targetCompany}
            </h3>
            <p className="mt-0.5 text-xs font-semibold text-cyan-electric">
              {formatIncidentDateTime(incident)} · {incident.threatType} ·{' '}
              {incident.location.departmentName}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <SpeakButton speechId={`drawer-${incident.id}`} incident={incident} compact />
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-lg border-2 border-slate-400 bg-[#14223B] px-2.5 py-1.5 text-xs font-bold text-white hover:border-cyan-electric hover:text-cyan-200"
              title="Fermer la fiche signet"
            >
              <X className="w-4 h-4" />
              Fermer
            </button>
          </div>
        </div>

        {/* Corps défilable du signet enrichi */}
        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4 text-sm">
          {/* Bouclier d'intégrité et origine de la donnée */}
          <div
            className={`rounded-xl border-2 p-3 text-xs ${
              sourceAudit.isDemoFixture
                ? 'border-amber-400/90 bg-amber-950/50 text-amber-100'
                : 'border-emerald-400/80 bg-emerald-950/40 text-emerald-100'
            }`}
          >
            <div className="font-extrabold uppercase tracking-wider">
              {sourceAudit.isDemoFixture
                ? 'Spécimen de démonstration — Ne pas diffuser en opération'
                : 'Fait OSINT réel collecté & tracé'}
            </div>
            {sourceAudit.credibilityFlags.length > 0 && (
              <ul className="mt-1 space-y-0.5 text-[11px]">
                {sourceAudit.credibilityFlags.map((flag) => (
                  <li key={flag}>• {flag}</li>
                ))}
              </ul>
            )}
          </div>
        <p className="font-bold text-white leading-snug">{incident.title}</p>
        <p className="text-xs text-slate-200 leading-relaxed">{incident.summary}</p>

        {/* Extrait de preuve */}
        <blockquote className="rounded-lg border-l-4 border-cyan-electric bg-obsidian-950/90 px-3 py-2 text-xs italic text-slate-200">
          {incident.excerptProof}
        </blockquote>

        {/* Bloc 1, 2, 3 : GPS précis, Adresse postale Sirene, Contact public */}
        <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-700 bg-obsidian-850 p-3 text-xs">
          <div className="flex items-start gap-2">
            <Crosshair className="mt-0.5 h-4 w-4 shrink-0 text-cyan-electric" />
            <div>
              <span className="font-bold text-slate-300">1. Coordonnées GPS précises : </span>
              <span className="font-mono font-bold text-white">
                {incident.location.lat.toFixed(4)}° N, {incident.location.lng.toFixed(4)}° E
              </span>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-cyan-electric" />
            <div>
              <span className="font-bold text-slate-300">2. Adresse postale (Sirene/INSEE) : </span>
              <span className="font-semibold text-white">{incident.sirene.adressePostale}</span>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <Phone className="mt-0.5 h-4 w-4 shrink-0 text-cyan-electric" />
            <div>
              <span className="font-bold text-slate-300">3. Contact / Téléphone public OSINT : </span>
              <span
                className={
                  incident.sirene.contactPublic.includes('Non communiqué')
                    ? 'italic text-slate-400'
                    : 'font-semibold text-white'
                }
              >
                {incident.sirene.contactPublic}
              </span>
            </div>
          </div>

          <div className="flex items-start gap-2 border-t border-slate-700/80 pt-2">
            <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-cyan-electric" />
            <div className="space-y-0.5">
              <div>
                <span className="font-bold text-slate-300">SIRET : </span>
                <span className="font-mono text-white">{incident.sirene.siret}</span>
                <span className="mx-2 text-slate-500">|</span>
                <span className="font-bold text-slate-300">NAF : </span>
                <span className="font-mono text-cyan-300">{incident.sirene.nafCode}</span>
              </div>
              <div className="text-slate-300">
                {incident.sirene.nafLabel} · {incident.sirene.rangSousTraitance ?? incident.sirene.filiereStrategique}
              </div>
            </div>
          </div>

          {/* Garde-fou C : Homonymie Sirene */}
          {incident.sirene.homonymyWarning && (
            <div className="mt-1 flex items-start gap-2 rounded-lg border border-amber-400/90 bg-amber-950/60 p-2 text-amber-100">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <div>
                <div className="font-extrabold uppercase text-[11px]">
                  [Cible Sirene à confirmer manuellement]
                </div>
                <div className="text-[11px]">{incident.sirene.homonymyNote}</div>
              </div>
            </div>
          )}

          {qualifiedUrl && (
            <div className="mt-1 border-t border-slate-700/80 pt-2">
              <a
                href={qualifiedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-extrabold text-emerald-300 underline hover:text-emerald-200"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Fiche officielle Annuaire des Entreprises (INSEE / data.gouv.fr)
              </a>
            </div>
          )}
        </div>

        {/* Proposition 3 : Qualification & Recoupement officiel Sirene/INSEE + BODACC en 1 clic */}
        <div className="rounded-xl border-2 border-emerald-500/70 bg-emerald-950/20 p-3 text-xs space-y-2.5">
          <div className="flex items-center gap-1.5 font-extrabold uppercase tracking-wider text-emerald-200">
            <Scale className="w-4 h-4 text-emerald-400" />
            Qualifier &amp; Recouper via Sirene/INSEE + BODACC (officiel)
          </div>

          <div className="flex flex-wrap gap-1.5">
            <input
              type="text"
              value={sireneQuery}
              onChange={(e) => setSireneQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSearchSireneBodacc();
                }
              }}
              placeholder="Nom société, organisme ou SIREN/SIRET..."
              className="stitch-input flex-1 py-1.5 text-xs"
            />
            <input
              type="text"
              value={sireneDept}
              onChange={(e) => setSireneDept(e.target.value)}
              placeholder="Dép. (ex. 64)"
              className="stitch-input w-24 py-1.5 font-mono text-xs"
            />
            <button
              type="button"
              disabled={sireneLoading || bodaccLoading}
              onClick={handleSearchSireneBodacc}
              className="inline-flex items-center gap-1 rounded-lg border-2 border-emerald-400 bg-emerald-600/35 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-600/55 cursor-pointer disabled:opacity-50"
            >
              <Search className="w-3.5 h-3.5" />
              {sireneLoading ? 'Recherche...' : 'Vérifier'}
            </button>
          </div>

          {sireneStatus && <div className="text-[11px] font-bold text-cyan-200">{sireneStatus}</div>}

          {/* Liste anti-homonymie des candidats Sirene officiels */}
          {sireneCandidates.length > 0 && (
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
              {sireneCandidates.map((cand) => (
                <div
                  key={`${cand.siren}-${cand.siret}`}
                  className="rounded-lg border border-slate-600 bg-obsidian-950 p-2 space-y-1"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-extrabold text-white">{cand.denomination}</div>
                      <div className="font-mono text-[10px] text-cyan-300">
                        SIRET {cand.siret} · NAF {cand.nafCode} · {cand.etablissementsCount} étab.
                      </div>
                      <div className="text-[10px] text-slate-300">{cand.adressePostale}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleApplyCandidate(cand)}
                      className="shrink-0 rounded-md border border-emerald-400 bg-emerald-600/35 px-2 py-1 text-[10px] font-extrabold text-white hover:bg-emerald-600/60 cursor-pointer"
                    >
                      Valider cible
                    </button>
                  </div>
                  <a
                    href={cand.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[10px] font-bold text-cyan-electric underline"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Vérifier sur annuaire-entreprises.data.gouv.fr
                  </a>
                </div>
              ))}
            </div>
          )}

          {/* Résultats recoupement BODACC (procédures collectives, cessions, dirigeants) */}
          {(bodaccLoading || bodaccStatus || bodaccSignals.length > 0) && (
            <div className="border-t border-emerald-500/40 pt-2 space-y-1.5">
              <div className="font-extrabold text-amber-200">
                Recoupement BODACC (fragilité financière / cessions / dirigeants) :
              </div>
              {bodaccLoading ? (
                <div className="text-[11px] text-slate-300">Interrogation BODACC officielle...</div>
              ) : bodaccSignals.length === 0 ? (
                <div className="text-[11px] text-slate-300">
                  {bodaccStatus || 'Aucune annonce BODACC trouvée pour cette entité.'}
                </div>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {bodaccSignals.map((sig) => (
                    <div
                      key={sig.id}
                      className="rounded-lg border border-amber-400/70 bg-amber-950/35 p-2 text-[11px]"
                    >
                      <div className="flex items-center justify-between gap-2 font-bold text-white">
                        <span>{sig.companyName}</span>
                        <span className="font-mono text-amber-200">{sig.date}</span>
                      </div>
                      <div className="text-slate-200">{sig.summary}</div>
                      <a
                        href={sig.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-0.5 inline-flex items-center gap-1 font-bold text-cyan-electric underline"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Consulter l&apos;annonce officielle bodacc.fr
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bloc 4 : Indice de sensibilité */}
        <div className="rounded-xl border border-slate-700 bg-obsidian-850 p-3">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="inline-flex items-center gap-1.5 text-slate-200">
              <ShieldAlert className="w-4 h-4 text-cyan-electric" />
              Indice de sensibilité cible
            </span>
            <span className="font-mono text-sm font-extrabold text-cyan-electric">
              {incident.sensitivityScore} / 100
            </span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full rounded-full ${
                incident.sensitivityScore >= 85
                  ? 'bg-red-500'
                  : incident.sensitivityScore >= 70
                  ? 'bg-amber-400'
                  : 'bg-cyan-electric'
              }`}
              style={{ width: `${incident.sensitivityScore}%` }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-slate-300">{incident.sensitivityJustification}</p>
        </div>

        {/* Modes opératoires & Acteur prudent */}
        <div className="space-y-1.5 text-xs">
          <div className="flex flex-wrap gap-1.5">
            {incident.modusOperandi.map((mo) => (
              <span
                key={mo}
                className="rounded-md border border-slate-600 bg-obsidian-800 px-2 py-0.5 text-[11px] font-semibold text-slate-100"
              >
                {mo}
              </span>
            ))}
          </div>
          <div className="text-[11px] text-slate-300">
            <strong className="text-slate-100">Acteur / Hypothèse :</strong> {incident.suspectedActor}
          </div>
        </div>

        {/* Garde-fou A : Un seul lien cliquable (source libre prioritaire) + médias secondaires sans lien */}
        <div className="rounded-xl border-2 border-cyan-electric/60 bg-obsidian-950 p-3 text-xs">
          <div className="font-extrabold uppercase tracking-wider text-slate-200">
            Source média vérifiée (URL cliquable obligatoire) :
          </div>
          <a
            href={incident.primarySource.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1.5 inline-flex items-start gap-1.5 font-bold text-cyan-electric underline hover:text-cyan-200 break-all"
          >
            <ExternalLink className="mt-0.5 w-3.5 h-3.5 shrink-0" />
            <span>
              {incident.primarySource.mediaName} (Niveau {incident.primarySource.tier}) —{' '}
              {incident.primarySource.url}
            </span>
          </a>
          {incident.secondaryMedia.length > 0 && (
            <p className="mt-1.5 text-[11px] text-slate-400">
              (information également reprise par {incident.secondaryMedia.join(', ')})
            </p>
          )}
        </div>

        </div>

        {/* Actions principales encadrées toujours visibles en bas */}
        <div className="shrink-0 space-y-2 border-t-2 border-slate-700 bg-obsidian-950/95 px-5 py-3.5">
          <button
            type="button"
            onClick={() => onScreenIncident(incident)}
            className="stitch-btn-primary w-full py-2.5"
          >
            <Radar className="w-4 h-4 text-cyan-electric" />
            Cribler ce fait (rechercher faits similaires)
          </button>

          <button
            type="button"
            onClick={() => onOpenAssignModal(incident)}
            className="stitch-btn w-full border-emerald-400/90 bg-emerald-950/40 py-2 text-xs text-emerald-100 hover:border-emerald-300"
          >
            <FolderPlus className="w-4 h-4 text-emerald-300" />
            Classer dans un dossier existant ou créer un nouveau dossier
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Choisir un dossier de rattachement"
              value={selectedDossierId}
              onChange={(e) => setSelectedDossierId(e.target.value)}
              className="flex-1 rounded-lg border-2 border-slate-600 bg-obsidian-800 px-2.5 py-2 text-xs font-semibold text-white focus:border-cyan-electric focus:outline-none"
            >
              {dossiers.map((d) => (
                <option key={d.id} value={d.id} className="bg-obsidian-900 text-white">
                  {d.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleAttach}
              disabled={!selectedDossierId}
              className="stitch-btn py-2 text-xs"
            >
              <FolderPlus className="w-4 h-4 text-cyan-electric" />
              Ajouter à un dossier
            </button>
          </div>

          {addedFeedback && (
            <div className="rounded-lg border border-emerald-400 bg-emerald-950/60 px-3 py-1.5 text-xs font-bold text-emerald-200">
              {addedFeedback}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
