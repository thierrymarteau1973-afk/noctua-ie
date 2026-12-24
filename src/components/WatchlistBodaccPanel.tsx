import React, { useEffect, useState } from 'react';
import {
  ShieldAlert,
  Building2,
  PlusCircle,
  Trash2,
  Search,
  ExternalLink,
  AlertTriangle,
  Landmark
} from 'lucide-react';
import { BodaccSignal, Incident, WatchlistEntity } from '../types';
import { FRENCH_DEPARTMENTS } from '../data/territories';
import { searchSireneCompany } from '../services/sireneService';
import { fetchBodaccWeakSignals } from '../services/bodaccService';
import { scopedStorageKey } from '../services/localAuthService';

const LEGACY_STORAGE_WATCHLIST = 'noctua_ie_watchlist_v1';

const INITIAL_WATCHLIST: WatchlistEntity[] = [
  {
    id: 'wl-aero-64',
    name: 'AéroPrécision Béarn SAS',
    siret: '48291045200038',
    nafCode: '30.30Z',
    departmentCode: '64',
    filiere: 'Aéronautique & Défense (BITD)',
    rangSousTraitance: 'Rang 2 (Safran / Dassault / Airbus)',
    notes: 'Sous-traitant critique du bassin de Pau-Bordes.',
    addedAt: '2026-12-20T09:00:00+01:00'
  },
  {
    id: 'wl-lacq-64',
    name: 'Plateforme IndusLacq Énergie & Chimie',
    siret: '51934021800014',
    nafCode: '20.14Z',
    departmentCode: '64',
    filiere: 'Énergie & Chimie (OIV / Seveso)',
    rangSousTraitance: 'Opérateur Seveso seuil haut',
    notes: 'Surveillance périmétrique et vulnérabilités fournisseurs.',
    addedAt: '2026-12-21T10:00:00+01:00'
  }
];

interface WatchlistBodaccPanelProps {
  userKey: string;
  incidents: Incident[];
  defaultDepartmentCode?: string;
  onInspectIncident: (incident: Incident) => void;
}

export const WatchlistBodaccPanel: React.FC<WatchlistBodaccPanelProps> = ({
  userKey,
  incidents,
  defaultDepartmentCode = '64',
  onInspectIncident
}) => {
  const storageKey = scopedStorageKey(userKey, 'watchlist');
  const [watchlist, setWatchlist] = useState<WatchlistEntity[]>(() => {
    try {
      const saved =
        localStorage.getItem(storageKey) ?? localStorage.getItem(LEGACY_STORAGE_WATCHLIST);
      return saved ? (JSON.parse(saved) as WatchlistEntity[]) : INITIAL_WATCHLIST;
    } catch {
      return INITIAL_WATCHLIST;
    }
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      setWatchlist(saved ? (JSON.parse(saved) as WatchlistEntity[]) : INITIAL_WATCHLIST);
    } catch {
      setWatchlist(INITIAL_WATCHLIST);
    }
  }, [storageKey]);

  const [name, setName] = useState('');
  const [siret, setSiret] = useState('');
  const [nafCode, setNafCode] = useState('');
  const [deptCode, setDeptCode] = useState(
    /^\d{2,3}|2[AB]$/.test(defaultDepartmentCode) ? defaultDepartmentCode : '64'
  );
  const [filiere, setFiliere] = useState('Aéronautique / Défense / OIV');
  const [sireneBusy, setSireneBusy] = useState(false);

  // BODACC Live State
  const [bodaccDept, setBodaccDept] = useState(
    /^\d{2,3}|2[AB]$/.test(defaultDepartmentCode) ? defaultDepartmentCode : '64'
  );
  const [bodaccQuery, setBodaccQuery] = useState('');
  const [bodaccSignals, setBodaccSignals] = useState<BodaccSignal[]>([]);
  const [bodaccLoading, setBodaccLoading] = useState(false);
  const [bodaccStatus, setBodaccStatus] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(watchlist));
    } catch {
      // ignore
    }
  }, [watchlist, storageKey]);

  const handleSireneAutofill = async () => {
    if (!name.trim()) return;
    setSireneBusy(true);
    const res = await searchSireneCompany(name, deptCode);
    if (res) {
      setName(res.denomination);
      setSiret(res.siret);
      setNafCode(res.nafCode);
      if (res.departmentCode) setDeptCode(res.departmentCode);
    }
    setSireneBusy(false);
  };

  const handleAddWatched = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const item: WatchlistEntity = {
      id: `wl-${Date.now()}`,
      name: name.trim(),
      siret: siret.trim() || 'À renseigner',
      nafCode: nafCode.trim() || 'Non renseigné',
      departmentCode: deptCode,
      filiere: filiere.trim() || 'Entreprise stratégique',
      addedAt: new Date().toISOString()
    };
    setWatchlist((prev) => [item, ...prev]);
    setName('');
    setSiret('');
    setNafCode('');
  };

  const runBodaccSearch = async (overrideDept?: string, overrideQuery?: string) => {
    setBodaccLoading(true);
    setBodaccStatus(null);
    const res = await fetchBodaccWeakSignals({
      departmentCode: overrideDept ?? bodaccDept,
      queryText: overrideQuery ?? bodaccQuery,
      limit: 10
    });
    setBodaccSignals(res.signals);
    setBodaccStatus(res.message ?? null);
    setBodaccLoading(false);
  };

  const findWatchlistHits = (entity: WatchlistEntity): Incident[] => {
    const cleanSiret = entity.siret.replace(/\s+/g, '');
    const normName = entity.name.toLowerCase();
    return incidents.filter((inc) => {
      const sameSiret = cleanSiret.length >= 9 && inc.sirene.siret.replace(/\s+/g, '').startsWith(cleanSiret.slice(0, 9));
      const sameName = inc.targetCompany.toLowerCase().includes(normName.slice(0, 10));
      const sameNafAndDept =
        entity.nafCode.length >= 4 &&
        inc.sirene.nafCode === entity.nafCode &&
        inc.location.departmentCode === entity.departmentCode;
      return sameSiret || sameName || sameNafAndDept;
    });
  };

  return (
    <section className="stitch-panel space-y-5 border-2 border-amber-400/60 p-5">
      <div className="border-b border-slate-700 pb-3">
        <h2 className="inline-flex items-center gap-2 text-base font-extrabold uppercase tracking-wider text-white">
          <ShieldAlert className="w-5 h-5 text-amber-300" />
          Portefeuille Entreprises Stratégiques (Watchlist SIRET) &amp; Signaux Faibles BODACC
        </h2>
        <p className="mt-0.5 text-xs text-slate-300">
          Surveillez vos entreprises sensibles (sous-traitants rang 2/3, OIV, Seveso) et détectez en
          direct les fragilités financières officielles au <strong>BODACC (DILA / État)</strong>{' '}
          pouvant précéder une tentative de captation ou de rachat opportuniste.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Colonne gauche : Watchlist SIRET */}
        <div className="xl:col-span-6 space-y-3">
          <h3 className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-cyan-electric">
            <Building2 className="w-4 h-4" />
            Ma Watchlist d&apos;entreprises stratégiques ({watchlist.length})
          </h3>

          <form
            onSubmit={handleAddWatched}
            className="space-y-2 rounded-xl border border-slate-700 bg-obsidian-900 p-3"
          >
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Raison sociale à surveiller (personne morale uniquement)..."
                className="stitch-input py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={handleSireneAutofill}
                disabled={sireneBusy}
                className="stitch-btn shrink-0 py-1.5 px-2.5 text-xs"
                title="Pré-remplir SIRET et NAF via l'API Sirene officielle"
              >
                {sireneBusy ? '...' : 'Sirene'}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                type="text"
                value={siret}
                onChange={(e) => setSiret(e.target.value)}
                placeholder="SIRET / SIREN"
                className="stitch-input py-1.5 font-mono text-xs"
              />
              <input
                type="text"
                value={nafCode}
                onChange={(e) => setNafCode(e.target.value)}
                placeholder="Code NAF (ex. 30.30Z)"
                className="stitch-input py-1.5 font-mono text-xs"
              />
              <select
                value={deptCode}
                onChange={(e) => setDeptCode(e.target.value)}
                className="stitch-input py-1.5 text-xs"
              >
                {FRENCH_DEPARTMENTS.map((d) => (
                  <option key={d.code} value={d.code} className="bg-obsidian-900 text-white">
                    {d.code} - {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={filiere}
                onChange={(e) => setFiliere(e.target.value)}
                placeholder="Filière / Rang sous-traitance (ex. Rang 2 Dassault)"
                className="stitch-input py-1.5 text-xs"
              />
              <button type="submit" className="stitch-btn-primary shrink-0 py-1.5 text-xs">
                <PlusCircle className="w-3.5 h-3.5 text-cyan-electric" />
                Surveiller
              </button>
            </div>
          </form>

          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {watchlist.map((ent) => {
              const hits = findWatchlistHits(ent);
              return (
                <div
                  key={ent.id}
                  className={`rounded-xl border-2 p-3 ${
                    hits.length > 0
                      ? 'border-red-400/80 bg-red-950/25'
                      : 'border-slate-700 bg-obsidian-900'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-extrabold text-white">{ent.name}</span>
                        <span className="font-mono text-cyan-300">Dept {ent.departmentCode}</span>
                        <span className="font-mono text-slate-300">NAF {ent.nafCode}</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-300">
                        SIRET : <span className="font-mono text-white">{ent.siret}</span> ·{' '}
                        {ent.filiere}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setBodaccDept(ent.departmentCode);
                          setBodaccQuery(ent.siret.replace(/\s+/g, '').length >= 9 ? ent.siret : ent.name);
                          runBodaccSearch(
                            ent.departmentCode,
                            ent.siret.replace(/\s+/g, '').length >= 9 ? ent.siret : ent.name
                          );
                        }}
                        className="stitch-btn py-1 px-2 text-[11px]"
                        title="Vérifier les annonces légales BODACC de cette entreprise"
                      >
                        <Landmark className="w-3 h-3 text-amber-300" />
                        BODACC
                      </button>
                      <button
                        type="button"
                        onClick={() => setWatchlist((prev) => prev.filter((w) => w.id !== ent.id))}
                        className="stitch-btn-danger py-1 px-2 text-[11px]"
                        title="Retirer de la Watchlist"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {hits.length > 0 && (
                    <div className="mt-2 space-y-1 border-t border-red-500/40 pt-2">
                      <div className="inline-flex items-center gap-1 text-[11px] font-extrabold text-red-200">
                        <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
                        {hits.length} alerte(s) OSINT sur cette cible ou son secteur local :
                      </div>
                      {hits.map((h) => (
                        <div
                          key={h.id}
                          className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
                        >
                          <a
                            href={h.primarySource.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-cyan-200 underline hover:text-white"
                          >
                            <ExternalLink className="w-3 h-3 shrink-0" />
                            [{h.date}] {h.title} ({h.primarySource.mediaName})
                          </a>
                          <button
                            type="button"
                            onClick={() => onInspectIncident(h)}
                            className="rounded border border-slate-500 bg-obsidian-800 px-2 py-0.5 text-[10px] font-bold text-white hover:border-cyan-electric"
                          >
                            Signet
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Colonne droite : API officielle BODACC (Signaux faibles financiers / procédures collectives) */}
        <div className="xl:col-span-6 space-y-3">
          <h3 className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300">
            <Landmark className="w-4 h-4" />
            Détecteur officiel BODACC (Procédures collectives, Redressements, Cessions)
          </h3>

          <div className="rounded-xl border border-slate-700 bg-obsidian-900 p-3 space-y-2.5">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <select
                aria-label="Département BODACC"
                value={bodaccDept}
                onChange={(e) => setBodaccDept(e.target.value)}
                className="stitch-input py-1.5 text-xs"
              >
                <option value="" className="bg-obsidian-900 text-white">
                  France entière
                </option>
                {FRENCH_DEPARTMENTS.map((d) => (
                  <option key={d.code} value={d.code} className="bg-obsidian-900 text-white">
                    {d.code} - {d.name}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={bodaccQuery}
                onChange={(e) => setBodaccQuery(e.target.value)}
                placeholder="Nom d'entreprise ou SIREN (facultatif)..."
                className="stitch-input py-1.5 text-xs"
              />
            </div>

            <button
              type="button"
              onClick={() => runBodaccSearch()}
              disabled={bodaccLoading}
              className="stitch-btn-primary w-full py-2 text-xs"
            >
              <Search className="w-3.5 h-3.5 text-cyan-electric" />
              {bodaccLoading
                ? 'Interrogation officielle BODACC (DILA) en cours...'
                : 'Interroger le BODACC officiel en direct (liens bodacc.fr vérifiés)'}
            </button>

            {bodaccStatus && (
              <div className="text-xs font-bold text-cyan-200">{bodaccStatus}</div>
            )}
          </div>

          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {bodaccSignals.length === 0 ? (
              <div className="rounded-xl border border-slate-700 bg-obsidian-900/70 p-4 text-xs text-slate-300">
                Cliquez sur <strong>Interroger le BODACC officiel en direct</strong> pour charger
                les dernières annonces légales officielles (procédures collectives, cessions,
                redressements) sur le département choisi — chaque ligne comporte son lien direct
                cliquable vers <strong>bodacc.fr</strong>.
              </div>
            ) : (
              bodaccSignals.map((sig) => (
                <div
                  key={sig.id}
                  className="rounded-xl border border-slate-700 bg-obsidian-900 p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-extrabold text-white">{sig.companyName}</span>
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-extrabold uppercase ${
                        sig.riskLevel === 'élevé'
                          ? 'border-red-400 bg-red-950/70 text-red-200'
                          : 'border-amber-400 bg-amber-950/70 text-amber-200'
                      }`}
                    >
                      {sig.family}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-300">
                    {sig.date} · SIREN <span className="font-mono text-white">{sig.siren}</span> ·{' '}
                    {sig.summary}
                  </div>
                  <a
                    href={sig.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-cyan-electric underline hover:text-cyan-200 break-all"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    Source officielle BODACC : {sig.url}
                  </a>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
