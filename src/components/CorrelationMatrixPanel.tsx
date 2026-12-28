import React, { useMemo, useState } from 'react';
import {
  GitCompareArrows,
  Layers,
  X,
  FolderPlus,
  ExternalLink,
  CheckCircle2,
  Calendar,
  MapPin
} from 'lucide-react';
import { Incident } from '../types';
import {
  compareIncidentsMatrix,
  detectSerialClusters,
  extractFactualEntities,
  SerialCluster
} from '../services/entityCorrelationService';
import { formatIncidentDateTime } from '../services/customWatchService';

interface CorrelationMatrixPanelProps {
  incidents: Incident[];
  selectedIds: string[];
  onToggleSelect: (incidentId: string) => void;
  onSetSelectedIds: (ids: string[]) => void;
  onCreateDossierFromCluster: (title: string, naf: string, modus: string, ids: string[]) => void;
  onInspectIncident: (incident: Incident) => void;
}

export const CorrelationMatrixPanel: React.FC<CorrelationMatrixPanelProps> = ({
  incidents,
  selectedIds,
  onToggleSelect,
  onSetSelectedIds,
  onCreateDossierFromCluster,
  onInspectIncident
}) => {
  const [windowDays, setWindowDays] = useState<number>(14);

  const clusters = useMemo(
    () => detectSerialClusters(incidents, windowDays),
    [incidents, windowDays]
  );

  const selectedIncidents = useMemo(
    () =>
      selectedIds
        .map((id) => incidents.find((i) => i.id === id))
        .filter((x): x is Incident => Boolean(x))
        .slice(0, 5),
    [incidents, selectedIds]
  );

  const matrix = useMemo(
    () => (selectedIncidents.length >= 2 ? compareIncidentsMatrix(selectedIncidents) : null),
    [selectedIncidents]
  );

  const handleLoadCluster = (cluster: SerialCluster) => {
    onSetSelectedIds(cluster.incidents.slice(0, 5).map((i) => i.id));
  };

  return (
    <div className="space-y-4">
      {/* 1. Détection automatique des grappes sérielles factuelles (CVE / Entités / Groupes / Actifs) */}
      <section className="stitch-panel p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 pb-2.5">
          <div>
            <h3 className="inline-flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-white">
              <Layers className="w-4 h-4 text-cyan-electric" />
              Grappes sérielles détectées automatiquement ({clusters.length})
            </h3>
            <p className="text-xs text-slate-300">
              Regroupement 100 % factuel par faille CVE, organisme cité, groupe cyber ou actif visé
              — zéro lien inventé.
            </p>
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <span className="font-bold text-slate-300">Fenêtre :</span>
            {[7, 14, 30, 90].map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setWindowDays(days)}
                className={`rounded-md border px-2 py-1 text-[11px] font-extrabold cursor-pointer ${
                  windowDays === days
                    ? 'border-cyan-electric bg-cyan-500/20 text-white'
                    : 'border-slate-600 bg-obsidian-950 text-slate-300 hover:border-cyan-400'
                }`}
              >
                {days} j
              </button>
            ))}
          </div>
        </div>

        {clusters.length === 0 ? (
          <div className="rounded-xl border border-slate-700 bg-obsidian-900 p-3 text-xs text-slate-300">
            Aucune grappe sérielle de 2+ faits détectée sur la fenêtre de {windowDays} jours.
            Élargissez la fenêtre temporelle ou les filtres ci-dessus.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-4">
            {clusters.map((cluster) => (
              <div
                key={cluster.id}
                className="flex flex-col justify-between rounded-xl border-2 border-slate-700 bg-obsidian-900/95 p-3 hover:border-cyan-electric/80 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-1.5 text-[10px]">
                    <span className="rounded border border-cyan-electric/70 bg-cyan-950/60 px-1.5 py-0.5 font-extrabold uppercase text-cyan-200">
                      {cluster.anchorType}
                    </span>
                    <span className="font-mono font-bold text-amber-200">
                      {cluster.incidents.length} fait(s) · {cluster.dateRangeLabel}
                    </span>
                  </div>
                  <div className="mt-1.5 text-sm font-extrabold text-white">
                    {cluster.anchorValue}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-300">{cluster.explanation}</p>
                </div>

                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleLoadCluster(cluster)}
                    className="stitch-btn-primary flex-1 py-1 text-[11px]"
                  >
                    <GitCompareArrows className="w-3 h-3 text-cyan-electric" />
                    Comparer ({Math.min(5, cluster.incidents.length)})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onCreateDossierFromCluster(
                        `Série : ${cluster.anchorValue}`,
                        cluster.incidents[0]?.sirene.nafCode ?? 'Non qualifié',
                        cluster.anchorValue,
                        cluster.incidents.map((i) => i.id)
                      )
                    }
                    className="stitch-btn border-emerald-500/80 py-1 px-2 text-[11px] text-emerald-100 hover:border-emerald-300"
                    title="Créer un dossier de suivi depuis cette grappe sérielle"
                  >
                    <FolderPlus className="w-3 h-3 text-emerald-300" />
                    Dossier
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. Matrice de recoupement côte à côte (2 à 5 faits sélectionnés) */}
      <section className="stitch-panel p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 pb-2.5">
          <div>
            <h3 className="inline-flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-white">
              <GitCompareArrows className="w-4 h-4 text-cyan-electric" />
              Matrice de recoupement comparatif ({selectedIncidents.length}/5 faits sélectionnés)
            </h3>
            <p className="text-xs text-slate-300">
              Cochez 2 à 5 faits dans les résultats ci-dessous (ou cliquez sur « Comparer » dans une
              grappe) pour confronter leurs critères factuels côte à côte.
            </p>
          </div>

          {selectedIncidents.length > 0 && (
            <button
              type="button"
              onClick={() => onSetSelectedIds([])}
              className="stitch-btn py-1 px-2.5 text-xs"
            >
              <X className="w-3.5 h-3.5" />
              Vider la matrice
            </button>
          )}
        </div>

        {!matrix ? (
          <div className="rounded-xl border border-slate-700 bg-obsidian-900 p-4 text-center text-xs text-slate-300">
            Sélectionnez au moins <strong>2 faits</strong> (max. 5) pour afficher la matrice de
            concordance côte à côte.
          </div>
        ) : (
          <div className="space-y-3">
            {/* Synthèse factuelle de convergence */}
            <div className="rounded-xl border-2 border-cyan-electric/70 bg-cyan-950/25 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-lg border-2 px-2.5 py-0.5 text-xs font-extrabold ${
                      matrix.convergenceLabel === 'CONVERGENCE FORTE'
                        ? 'border-emerald-400 bg-emerald-600/35 text-emerald-100'
                        : matrix.convergenceLabel === 'CONVERGENCE PROBABLE'
                        ? 'border-amber-400 bg-amber-600/35 text-amber-100'
                        : 'border-slate-500 bg-slate-800 text-slate-200'
                    }`}
                  >
                    {matrix.convergenceLabel} ({matrix.convergenceScore}/100)
                  </span>
                  <span className="text-xs font-bold text-slate-200">
                    Écart temporel : {matrix.spanDays} jour(s)
                    {matrix.maxDistanceKm !== null ? ` · Distance max. : ~${matrix.maxDistanceKm} km` : ''}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onCreateDossierFromCluster(
                      `Recoupement (${matrix.sharedOrganizations[0] || matrix.sharedCves[0] || matrix.sharedAssets[0] || `${matrix.incidents.length} faits`})`,
                      matrix.incidents[0]?.sirene.nafCode ?? 'Non qualifié',
                      [...matrix.sharedCves, ...matrix.sharedAssets].join(', ') ||
                        matrix.incidents[0]?.threatType ||
                        '',
                      matrix.incidents.map((i) => i.id)
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border-2 border-emerald-400 bg-emerald-600/30 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-600/50 cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5 text-emerald-200" />
                  Créer un dossier depuis cette matrice
                </button>
              </div>

              <ul className="space-y-1 text-xs text-slate-100">
                {matrix.factualNotes.map((note, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-electric" />
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Tableau comparatif côte à côte */}
            <div className="overflow-x-auto rounded-xl border border-slate-700">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-700 bg-obsidian-950">
                    <th className="w-40 p-2.5 font-extrabold uppercase text-slate-300">Critère</th>
                    {matrix.incidents.map((inc) => (
                      <th key={inc.id} className="p-2.5 align-top">
                        <div className="flex items-start justify-between gap-1">
                          <button
                            type="button"
                            onClick={() => onInspectIncident(inc)}
                            className="text-left font-extrabold text-cyan-electric hover:underline cursor-pointer"
                          >
                            {inc.targetCompany}
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleSelect(inc.id)}
                            className="rounded border border-slate-600 p-0.5 text-slate-400 hover:border-red-400 hover:text-red-300 cursor-pointer"
                            title="Retirer de la matrice"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                        <div className="mt-1 line-clamp-2 font-normal text-slate-200">
                          {inc.title}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 bg-obsidian-900/90">
                  <tr>
                    <td className="p-2.5 font-bold text-slate-300">Date &amp; Heure</td>
                    {matrix.incidents.map((inc) => (
                      <td key={inc.id} className="p-2.5 font-mono text-cyan-200">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {formatIncidentDateTime(inc)}
                        </span>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-2.5 font-bold text-slate-300">Zone / GPS</td>
                    {matrix.incidents.map((inc) => (
                      <td key={inc.id} className="p-2.5 text-slate-100">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-cyan-electric" />
                          {inc.location.departmentName}
                        </span>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-2.5 font-bold text-slate-300">Catégorie &amp; NAF</td>
                    {matrix.incidents.map((inc) => (
                      <td key={inc.id} className="p-2.5">
                        <div className="font-bold text-white">{inc.threatType}</div>
                        <div className="font-mono text-[11px] text-slate-300">
                          NAF : {inc.sirene.nafCode}
                        </div>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-2.5 font-bold text-slate-300">Entités &amp; CVE extraites</td>
                    {matrix.incidents.map((inc) => {
                      const ent = extractFactualEntities(inc);
                      const badges = [
                        ...ent.cves,
                        ...ent.cyberGroups,
                        ...ent.organizations,
                        ...ent.assets
                      ];
                      return (
                        <td key={inc.id} className="p-2.5">
                          <div className="flex flex-wrap gap-1">
                            {badges.length === 0 ? (
                              <span className="italic text-slate-400">Aucune entité spécifique</span>
                            ) : (
                              badges.map((b) => {
                                const isShared =
                                  matrix.sharedCves.includes(b) ||
                                  matrix.sharedCyberGroups.includes(b) ||
                                  matrix.sharedOrganizations.includes(b) ||
                                  matrix.sharedAssets.includes(b);
                                return (
                                  <span
                                    key={b}
                                    className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                                      isShared
                                        ? 'border-emerald-400 bg-emerald-950/70 text-emerald-200'
                                        : 'border-slate-600 bg-obsidian-950 text-slate-300'
                                    }`}
                                  >
                                    {b}
                                  </span>
                                );
                              })
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <td className="p-2.5 font-bold text-slate-300">Source vérifiée</td>
                    {matrix.incidents.map((inc) => (
                      <td key={inc.id} className="p-2.5">
                        <a
                          href={inc.primarySource.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-bold text-cyan-electric underline hover:text-cyan-200 break-all"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          {inc.primarySource.mediaName}
                        </a>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
