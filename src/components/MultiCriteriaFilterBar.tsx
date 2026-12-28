import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  SlidersHorizontal,
  Calendar,
  X,
  RotateCcw,
  Radar,
  FileDown,
  Check
} from 'lucide-react';
import { INTERFERENCE_OPTIONS } from '../data/interferenceSources';
import {
  countActiveMultiFilters,
  EMPTY_MULTI_FILTERS,
  MultiCriteriaFilters,
  STRATEGIC_SECTOR_OPTIONS,
  THREAT_TYPE_OPTIONS
} from '../data/multiFilters';
import { SeverityLevel, ThreatCategory } from '../types';

interface MultiCriteriaFilterBarProps {
  filters: MultiCriteriaFilters;
  onChange: (next: MultiCriteriaFilters) => void;
  resultCount: number;
  totalCount: number;
  onLaunchScreening?: () => void;
  onExportPrecisionPdf?: () => void;
}

type OpenMenu = 'interference' | 'threats' | 'sectors' | 'quality' | null;

function formatIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export const MultiCriteriaFilterBar: React.FC<MultiCriteriaFilterBarProps> = ({
  filters,
  onChange,
  resultCount,
  totalCount,
  onLaunchScreening,
  onExportPrecisionPdf
}) => {
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [activePreset, setActivePreset] = useState<string>('week_sunday');
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Fermeture propre des menus au clic extérieur ou Échap
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const toggleStringItem = (list: string[], value: string): string[] =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

  const toggleThreat = (val: ThreatCategory) => {
    onChange({
      ...filters,
      threatTypes: filters.threatTypes.includes(val)
        ? filters.threatTypes.filter((v) => v !== val)
        : [...filters.threatTypes, val]
    });
  };

  const toggleSeverity = (val: SeverityLevel) => {
    onChange({
      ...filters,
      severities: filters.severities.includes(val)
        ? filters.severities.filter((v) => v !== val)
        : [...filters.severities, val]
    });
  };

  const applyDatePreset = (preset: 'week_sunday' | '24h' | '7j' | '30j' | '3m' | '1a' | 'all') => {
    setActivePreset(preset);
    if (preset === 'week_sunday') {
      onChange({ ...filters, dateFrom: '', dateTo: '', includeAllHistory: false });
      return;
    }
    if (preset === 'all') {
      onChange({ ...filters, dateFrom: '', dateTo: '', includeAllHistory: true });
      return;
    }
    const refDate = new Date();
    const start = new Date(refDate);
    if (preset === '24h') start.setDate(start.getDate() - 1);
    else if (preset === '7j') start.setDate(start.getDate() - 7);
    else if (preset === '30j') start.setDate(start.getDate() - 30);
    else if (preset === '3m') start.setMonth(start.getMonth() - 3);
    else if (preset === '1a') start.setFullYear(start.getFullYear() - 1);

    onChange({
      ...filters,
      dateFrom: formatIsoDate(start),
      dateTo: formatIsoDate(refDate),
      includeAllHistory: true
    });
  };

  const activeCount = countActiveMultiFilters(filters);
  const qualityCount =
    filters.severities.length +
    (filters.confirmedOnly ? 1 : 0) +
    (filters.highSensitivityOnly ? 1 : 0) +
    (filters.realOsintOnly ? 1 : 0);

  const countryOptions = INTERFERENCE_OPTIONS.filter(
    (o) => o.id !== 'ALL' && o.group === 'Pays / Ingérences étatiques (hypothèses OSINT)'
  );
  const movementOptions = INTERFERENCE_OPTIONS.filter(
    (o) => o.id !== 'ALL' && o.group === 'Mouvances / Activisme / Cybercriminalité'
  );

  return (
    <section
      ref={containerRef}
      className="relative z-[900] rounded-xl border-2 border-slate-700/90 bg-gradient-to-b from-obsidian-850 to-obsidian-900 p-3.5 shadow-panel space-y-3"
    >
      {/* Ligne 1 : Titre + 4 menus déroulants multi-cases à cocher + Actions précises */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-cyan-electric mr-1">
            <SlidersHorizontal className="w-4 h-4" />
            Filtres multi-critères :
          </span>

          {/* 1. Menu multi-choix : Pays & Mouvances (Ingérences) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'interference' ? null : 'interference'))}
              className={`inline-flex items-center gap-2 rounded-lg border-2 px-3 py-1.5 text-xs font-bold transition-all ${
                filters.interferenceIds.length > 0 || openMenu === 'interference'
                  ? 'border-cyan-electric bg-cyan-500/20 text-white shadow-cyan-glow'
                  : 'border-slate-600 bg-obsidian-900 text-slate-100 hover:border-cyan-400'
              }`}
            >
              <span>
                Pays &amp; Mouvances
                {filters.interferenceIds.length > 0 && (
                  <span className="ml-1.5 rounded-full bg-cyan-electric px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950">
                    {filters.interferenceIds.length}
                  </span>
                )}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-cyan-electric" />
            </button>

            {openMenu === 'interference' && (
              <div className="absolute left-0 top-full z-[1100] mt-2 w-[340px] max-w-[90vw] rounded-xl border-2 border-cyan-electric bg-obsidian-950 p-3 shadow-2xl">
                <div className="flex items-center justify-between border-b border-slate-700 pb-2 text-xs font-extrabold text-cyan-electric">
                  <span>Sélection multiple — Pays &amp; Mouvances</span>
                  <button
                    type="button"
                    onClick={() => setOpenMenu(null)}
                    className="rounded border border-slate-600 px-1.5 py-0.5 text-[10px] text-white hover:border-cyan-electric"
                  >
                    OK
                  </button>
                </div>

                <div className="mt-2 max-h-72 space-y-3 overflow-y-auto pr-1">
                  <div>
                    <div className="mb-1 text-[10px] font-extrabold uppercase tracking-wider text-cyan-300">
                      Pays / Ingérences étatiques (hypothèses OSINT)
                    </div>
                    <div className="space-y-1">
                      {countryOptions.map((opt) => {
                        const checked = filters.interferenceIds.includes(opt.id);
                        return (
                          <label
                            key={opt.id}
                            className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                              checked
                                ? 'border-cyan-electric bg-cyan-500/15 text-white font-bold'
                                : 'border-slate-800 bg-obsidian-900 text-slate-200 hover:border-slate-600'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                onChange({
                                  ...filters,
                                  interferenceIds: toggleStringItem(filters.interferenceIds, opt.id)
                                })
                              }
                              className="h-4 w-4 accent-cyan-400"
                            />
                            <span>{opt.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                      Mouvances / Activisme / Cybercriminalité
                    </div>
                    <div className="space-y-1">
                      {movementOptions.map((opt) => {
                        const checked = filters.interferenceIds.includes(opt.id);
                        return (
                          <label
                            key={opt.id}
                            className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                              checked
                                ? 'border-amber-400 bg-amber-500/15 text-white font-bold'
                                : 'border-slate-800 bg-obsidian-900 text-slate-200 hover:border-slate-600'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                onChange({
                                  ...filters,
                                  interferenceIds: toggleStringItem(filters.interferenceIds, opt.id)
                                })
                              }
                              className="h-4 w-4 accent-amber-400"
                            />
                            <span>{opt.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 2. Menu multi-choix : Modes opératoires & Menaces (Drones, Cyber, Sabotage...) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'threats' ? null : 'threats'))}
              className={`inline-flex items-center gap-2 rounded-lg border-2 px-3 py-1.5 text-xs font-bold transition-all ${
                filters.threatTypes.length > 0 || openMenu === 'threats'
                  ? 'border-cyan-electric bg-cyan-500/20 text-white shadow-cyan-glow'
                  : 'border-slate-600 bg-obsidian-900 text-slate-100 hover:border-cyan-400'
              }`}
            >
              <span>
                Menaces &amp; Drones
                {filters.threatTypes.length > 0 && (
                  <span className="ml-1.5 rounded-full bg-cyan-electric px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950">
                    {filters.threatTypes.length}
                  </span>
                )}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-cyan-electric" />
            </button>

            {openMenu === 'threats' && (
              <div className="absolute left-0 top-full z-[1100] mt-2 w-[330px] max-w-[90vw] rounded-xl border-2 border-cyan-electric bg-obsidian-950 p-3 shadow-2xl">
                <div className="flex items-center justify-between border-b border-slate-700 pb-2 text-xs font-extrabold text-cyan-electric">
                  <span>Sélection multiple — Modes opératoires</span>
                  <button
                    type="button"
                    onClick={() => setOpenMenu(null)}
                    className="rounded border border-slate-600 px-1.5 py-0.5 text-[10px] text-white hover:border-cyan-electric"
                  >
                    OK
                  </button>
                </div>
                <div className="mt-2 space-y-1">
                  {THREAT_TYPE_OPTIONS.map((thr) => {
                    const checked = filters.threatTypes.includes(thr);
                    return (
                      <label
                        key={thr}
                        className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                          checked
                            ? 'border-cyan-electric bg-cyan-500/15 text-white font-bold'
                            : 'border-slate-800 bg-obsidian-900 text-slate-200 hover:border-slate-600'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleThreat(thr)}
                          className="h-4 w-4 accent-cyan-400"
                        />
                        <span>{thr}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 3. Menu multi-choix : Filières stratégiques / Industrie de la Défense / NAF */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'sectors' ? null : 'sectors'))}
              className={`inline-flex items-center gap-2 rounded-lg border-2 px-3 py-1.5 text-xs font-bold transition-all ${
                filters.sectorIds.length > 0 || openMenu === 'sectors'
                  ? 'border-cyan-electric bg-cyan-500/20 text-white shadow-cyan-glow'
                  : 'border-slate-600 bg-obsidian-900 text-slate-100 hover:border-cyan-400'
              }`}
            >
              <span>
                Filières &amp; Défense
                {filters.sectorIds.length > 0 && (
                  <span className="ml-1.5 rounded-full bg-cyan-electric px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950">
                    {filters.sectorIds.length}
                  </span>
                )}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-cyan-electric" />
            </button>

            {openMenu === 'sectors' && (
              <div className="absolute left-0 top-full z-[1100] mt-2 w-[360px] max-w-[90vw] rounded-xl border-2 border-cyan-electric bg-obsidian-950 p-3 shadow-2xl">
                <div className="flex items-center justify-between border-b border-slate-700 pb-2 text-xs font-extrabold text-cyan-electric">
                  <span>Sélection multiple — Filières stratégiques</span>
                  <button
                    type="button"
                    onClick={() => setOpenMenu(null)}
                    className="rounded border border-slate-600 px-1.5 py-0.5 text-[10px] text-white hover:border-cyan-electric"
                  >
                    OK
                  </button>
                </div>
                <div className="mt-2 space-y-1">
                  {STRATEGIC_SECTOR_OPTIONS.map((sec) => {
                    const checked = filters.sectorIds.includes(sec.id);
                    return (
                      <label
                        key={sec.id}
                        className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                          checked
                            ? 'border-cyan-electric bg-cyan-500/15 text-white font-bold'
                            : 'border-slate-800 bg-obsidian-900 text-slate-200 hover:border-slate-600'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            onChange({
                              ...filters,
                              sectorIds: toggleStringItem(filters.sectorIds, sec.id)
                            })
                          }
                          className="h-4 w-4 accent-cyan-400"
                        />
                        <span>{sec.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 4. Menu multi-choix : Gravité, Fiabilité & Crédibilité */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'quality' ? null : 'quality'))}
              className={`inline-flex items-center gap-2 rounded-lg border-2 px-3 py-1.5 text-xs font-bold transition-all ${
                qualityCount > 0 || openMenu === 'quality'
                  ? 'border-cyan-electric bg-cyan-500/20 text-white shadow-cyan-glow'
                  : 'border-slate-600 bg-obsidian-900 text-slate-100 hover:border-cyan-400'
              }`}
            >
              <span>
                Gravité &amp; Fiabilité
                {qualityCount > 0 && (
                  <span className="ml-1.5 rounded-full bg-cyan-electric px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950">
                    {qualityCount}
                  </span>
                )}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-cyan-electric" />
            </button>

            {openMenu === 'quality' && (
              <div className="absolute right-0 sm:left-0 top-full z-[1100] mt-2 w-[310px] max-w-[90vw] rounded-xl border-2 border-cyan-electric bg-obsidian-950 p-3 shadow-2xl space-y-2">
                <div className="flex items-center justify-between border-b border-slate-700 pb-2 text-xs font-extrabold text-cyan-electric">
                  <span>Gravité, Fiabilité &amp; Origine</span>
                  <button
                    type="button"
                    onClick={() => setOpenMenu(null)}
                    className="rounded border border-slate-600 px-1.5 py-0.5 text-[10px] text-white hover:border-cyan-electric"
                  >
                    OK
                  </button>
                </div>

                <div className="space-y-1">
                  {(
                    [
                      { id: 'critique', label: 'Gravité : Critique (rouge)' },
                      { id: 'vigilance', label: 'Gravité : Vigilance (ambre)' },
                      { id: 'confirme', label: 'Gravité : Confirmé / Suivi (vert)' }
                    ] as const
                  ).map((sev) => (
                    <label
                      key={sev.id}
                      className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-800 bg-obsidian-900 px-2.5 py-1.5 text-xs text-slate-100 hover:border-slate-600"
                    >
                      <input
                        type="checkbox"
                        checked={filters.severities.includes(sev.id)}
                        onChange={() => toggleSeverity(sev.id)}
                        className="h-4 w-4 accent-cyan-400"
                      />
                      <span>{sev.label}</span>
                    </label>
                  ))}
                </div>

                <div className="border-t border-slate-800 pt-2 space-y-1">
                  <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-800 bg-obsidian-900 px-2.5 py-1.5 text-xs text-emerald-200 hover:border-emerald-500">
                    <input
                      type="checkbox"
                      checked={filters.confirmedOnly}
                      onChange={(e) => onChange({ ...filters, confirmedOnly: e.target.checked })}
                      className="h-4 w-4 accent-emerald-400"
                    />
                    <span>Confirmé / Officiel uniquement</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-800 bg-obsidian-900 px-2.5 py-1.5 text-xs text-amber-200 hover:border-amber-400">
                    <input
                      type="checkbox"
                      checked={filters.highSensitivityOnly}
                      onChange={(e) =>
                        onChange({ ...filters, highSensitivityOnly: e.target.checked })
                      }
                      className="h-4 w-4 accent-amber-400"
                    />
                    <span>Haute sensibilité (≥ 80/100)</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-800 bg-obsidian-900 px-2.5 py-1.5 text-xs text-cyan-200 hover:border-cyan-400">
                    <input
                      type="checkbox"
                      checked={filters.realOsintOnly}
                      onChange={(e) => onChange({ ...filters, realOsintOnly: e.target.checked })}
                      className="h-4 w-4 accent-cyan-400"
                    />
                    <span>Masquer les exemples démo</span>
                  </label>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Compteur + actions directes de criblage et rapport PDF */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-obsidian-950 px-2.5 py-1.5 text-xs font-bold text-slate-200">
            <Check className="w-3.5 h-3.5 text-cyan-electric" />
            <strong className="text-white">{resultCount}</strong> / {totalCount} fait(s)
          </span>

          {activeCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setActivePreset('all');
                onChange(EMPTY_MULTI_FILTERS);
              }}
              className="stitch-btn py-1.5 px-2.5 text-xs"
              title="Réinitialiser tous les filtres"
            >
              <RotateCcw className="w-3.5 h-3.5 text-amber-300" />
              Effacer ({activeCount})
            </button>
          )}

          {onLaunchScreening && (
            <button
              type="button"
              onClick={onLaunchScreening}
              className="stitch-btn-primary py-1.5 text-xs"
              title="Transférer ces critères multi-sélectionnés dans Recherche & Criblage"
            >
              <Radar className="w-3.5 h-3.5 text-cyan-electric" />
              Cribler cette sélection
            </button>
          )}

          {onExportPrecisionPdf && (
            <button
              type="button"
              onClick={onExportPrecisionPdf}
              className="stitch-btn border-emerald-500/80 py-1.5 text-xs text-emerald-100 hover:border-emerald-300"
              title="Générer immédiatement un rapport PDF normé correspondant aux critères cochés"
            >
              <FileDown className="w-3.5 h-3.5 text-emerald-300" />
              Rapport PDF précis
            </button>
          )}
        </div>
      </div>

      {/* Ligne 2 : Période calendaire (Début / Fin + raccourcis) toujours accessible */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-800 pt-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-300">
            <Calendar className="w-3.5 h-3.5 text-cyan-electric" />
            Période :
          </span>

          <div className="flex items-center gap-1.5">
            <label htmlFor="mc-date-from" className="text-[11px] font-bold text-slate-300">
              Du
            </label>
            <input
              id="mc-date-from"
              type="date"
              value={filters.dateFrom}
              onChange={(e) => {
                setActivePreset(e.target.value || filters.dateTo ? 'custom' : 'week_sunday');
                onChange({
                  ...filters,
                  dateFrom: e.target.value,
                  includeAllHistory: Boolean(e.target.value || filters.dateTo)
                });
              }}
              style={{ colorScheme: 'dark' }}
              className="rounded-lg border-2 border-slate-600 bg-obsidian-950 px-2.5 py-1 font-mono text-xs text-white focus:border-cyan-electric focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <label htmlFor="mc-date-to" className="text-[11px] font-bold text-slate-300">
              Au
            </label>
            <input
              id="mc-date-to"
              type="date"
              value={filters.dateTo}
              onChange={(e) => {
                setActivePreset(filters.dateFrom || e.target.value ? 'custom' : 'week_sunday');
                onChange({
                  ...filters,
                  dateTo: e.target.value,
                  includeAllHistory: Boolean(filters.dateFrom || e.target.value)
                });
              }}
              style={{ colorScheme: 'dark' }}
              className="rounded-lg border-2 border-slate-600 bg-obsidian-950 px-2.5 py-1 font-mono text-xs text-white focus:border-cyan-electric focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'week_sunday', label: 'Depuis dim. 23h' },
              { id: '24h', label: '24h' },
              { id: '7j', label: '7 jours' },
              { id: '30j', label: '30 jours' },
              { id: '3m', label: '3 mois' },
              { id: '1a', label: '1 an' },
              { id: 'all', label: 'Tout l’historique' }
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyDatePreset(p.id)}
              className={`rounded-md border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                activePreset === p.id
                  ? 'border-cyan-electric bg-cyan-500/20 text-white'
                  : 'border-slate-600 bg-obsidian-950 text-slate-300 hover:border-cyan-400'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Ligne 3 : Pastilles des critères actifs supprimables en 1 clic */}
      {activeCount > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-800 pt-2">
          {filters.interferenceIds.map((id) => {
            const lbl = INTERFERENCE_OPTIONS.find((o) => o.id === id)?.label ?? id;
            return (
              <span
                key={`chip-int-${id}`}
                className="inline-flex items-center gap-1 rounded-full border border-amber-400/80 bg-amber-950/60 px-2.5 py-0.5 text-[11px] font-bold text-amber-100"
              >
                {lbl.split(' (')[0]}
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...filters,
                      interferenceIds: filters.interferenceIds.filter((x) => x !== id)
                    })
                  }
                  className="hover:text-white"
                  aria-label={`Retirer ${lbl}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            );
          })}

          {filters.threatTypes.map((thr) => (
            <span
              key={`chip-thr-${thr}`}
              className="inline-flex items-center gap-1 rounded-full border border-cyan-electric/80 bg-cyan-950/60 px-2.5 py-0.5 text-[11px] font-bold text-cyan-100"
            >
              {thr}
              <button
                type="button"
                onClick={() => toggleThreat(thr)}
                className="hover:text-white"
                aria-label={`Retirer ${thr}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}

          {filters.sectorIds.map((secId) => {
            const lbl = STRATEGIC_SECTOR_OPTIONS.find((s) => s.id === secId)?.label ?? secId;
            return (
              <span
                key={`chip-sec-${secId}`}
                className="inline-flex items-center gap-1 rounded-full border border-blue-400/80 bg-blue-950/60 px-2.5 py-0.5 text-[11px] font-bold text-blue-100"
              >
                {lbl.split(' (')[0]}
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...filters,
                      sectorIds: filters.sectorIds.filter((x) => x !== secId)
                    })
                  }
                  className="hover:text-white"
                  aria-label={`Retirer ${lbl}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            );
          })}

          {(filters.dateFrom || filters.dateTo) && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/80 bg-emerald-950/60 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-100">
              {filters.dateFrom || '…'} → {filters.dateTo || '…'}
              <button
                type="button"
                onClick={() => {
                  setActivePreset('all');
                  onChange({ ...filters, dateFrom: '', dateTo: '' });
                }}
                className="hover:text-white"
                aria-label="Effacer la période"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
        </div>
      )}
    </section>
  );
};
