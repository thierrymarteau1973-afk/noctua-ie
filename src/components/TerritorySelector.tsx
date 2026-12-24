import React from 'react';
import { Globe2, MapPin, Flag, Compass } from 'lucide-react';
import { TerritoryLevel, TerritorySelection } from '../types';
import { FRENCH_DEPARTMENTS, FRENCH_REGIONS } from '../data/territories';

interface TerritorySelectorProps {
  value: TerritorySelection;
  onChange: (next: TerritorySelection) => void;
  incidentCount: number;
}

export const TerritorySelector: React.FC<TerritorySelectorProps> = ({
  value,
  onChange,
  incidentCount
}) => {
  const handleLevelClick = (level: TerritoryLevel) => {
    if (level === 'national') {
      onChange({ level: 'national', code: 'FR', label: 'France entière' });
    } else if (level === 'eu') {
      onChange({ level: 'eu', code: 'EU', label: 'Union européenne (27 États)' });
    } else if (level === 'region') {
      const currentRegion =
        value.level === 'region'
          ? FRENCH_REGIONS.find((r) => r.code === value.code)
          : FRENCH_REGIONS.find((r) => r.code === 'NAQ') ?? FRENCH_REGIONS[0];
      const reg = currentRegion ?? FRENCH_REGIONS[0];
      onChange({ level: 'region', code: reg.code, label: reg.name });
    } else {
      const currentDept =
        value.level === 'department'
          ? FRENCH_DEPARTMENTS.find((d) => d.code === value.code)
          : FRENCH_DEPARTMENTS.find((d) => d.code === '64') ?? FRENCH_DEPARTMENTS[0];
      const dept = currentDept ?? FRENCH_DEPARTMENTS[0];
      onChange({ level: 'department', code: dept.code, label: `${dept.code} - ${dept.name}` });
    }
  };

  return (
    <div className="rounded-xl border-2 border-cyan-electric/50 bg-gradient-to-r from-obsidian-850 via-obsidian-900 to-obsidian-850 p-3 shadow-panel">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* 4 boutons d'échelle territoriale */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-cyan-electric mr-1">
            <Compass className="w-4 h-4" />
            Périmètre Google Maps :
          </span>

          <button
            type="button"
            onClick={() => handleLevelClick('department')}
            className={`inline-flex items-center gap-1.5 rounded-lg border-2 px-3 py-1.5 text-xs font-bold transition-all ${
              value.level === 'department'
                ? 'border-cyan-electric bg-cyan-500/20 text-white shadow-cyan-glow'
                : 'border-slate-600 bg-obsidian-900 text-slate-200 hover:border-cyan-400'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            Départemental
          </button>

          <button
            type="button"
            onClick={() => handleLevelClick('region')}
            className={`inline-flex items-center gap-1.5 rounded-lg border-2 px-3 py-1.5 text-xs font-bold transition-all ${
              value.level === 'region'
                ? 'border-cyan-electric bg-cyan-500/20 text-white shadow-cyan-glow'
                : 'border-slate-600 bg-obsidian-900 text-slate-200 hover:border-cyan-400'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            Régional
          </button>

          <button
            type="button"
            onClick={() => handleLevelClick('national')}
            className={`inline-flex items-center gap-1.5 rounded-lg border-2 px-3 py-1.5 text-xs font-bold transition-all ${
              value.level === 'national'
                ? 'border-cyan-electric bg-cyan-500/20 text-white shadow-cyan-glow'
                : 'border-slate-600 bg-obsidian-900 text-slate-200 hover:border-cyan-400'
            }`}
          >
            <Flag className="w-3.5 h-3.5" />
            National (France)
          </button>

          <button
            type="button"
            onClick={() => handleLevelClick('eu')}
            className={`inline-flex items-center gap-1.5 rounded-lg border-2 px-3 py-1.5 text-xs font-bold transition-all ${
              value.level === 'eu'
                ? 'border-cyan-electric bg-cyan-500/20 text-white shadow-cyan-glow'
                : 'border-slate-600 bg-obsidian-900 text-slate-200 hover:border-cyan-400'
            }`}
          >
            <Globe2 className="w-3.5 h-3.5" />
            Union européenne
          </button>
        </div>

        {/* Menus déroulants Départements (101) & Régions (18) TOUJOURS VISIBLES */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Choisir un département français"
            value={value.level === 'department' ? value.code : ''}
            onChange={(e) => {
              const d = FRENCH_DEPARTMENTS.find((item) => item.code === e.target.value);
              if (d) {
                onChange({ level: 'department', code: d.code, label: `${d.code} - ${d.name}` });
              }
            }}
            className={`rounded-lg border-2 bg-obsidian-950 px-2.5 py-1.5 text-xs font-bold text-white focus:outline-none focus:ring-2 focus:ring-cyan-400 ${
              value.level === 'department'
                ? 'border-cyan-electric shadow-cyan-glow'
                : 'border-slate-600 hover:border-cyan-400'
            }`}
          >
            <option value="" className="bg-obsidian-950 text-slate-300">
              Département (101)…
            </option>
            {FRENCH_DEPARTMENTS.map((d) => (
              <option key={d.code} value={d.code} className="bg-obsidian-950 text-white">
                {d.code} - {d.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Choisir une région française"
            value={value.level === 'region' ? value.code : ''}
            onChange={(e) => {
              const r = FRENCH_REGIONS.find((item) => item.code === e.target.value);
              if (r) {
                onChange({ level: 'region', code: r.code, label: r.name });
              }
            }}
            className={`rounded-lg border-2 bg-obsidian-950 px-2.5 py-1.5 text-xs font-bold text-white focus:outline-none focus:ring-2 focus:ring-cyan-400 ${
              value.level === 'region'
                ? 'border-cyan-electric shadow-cyan-glow'
                : 'border-slate-600 hover:border-cyan-400'
            }`}
          >
            <option value="" className="bg-obsidian-950 text-slate-300">
              Région (18)…
            </option>
            {FRENCH_REGIONS.map((r) => (
              <option key={r.code} value={r.code} className="bg-obsidian-950 text-white">
                {r.name}
              </option>
            ))}
          </select>

          <div className="rounded-lg border border-slate-600 bg-obsidian-950 px-2.5 py-1.5 text-xs font-bold text-slate-200">
            <span className="text-cyan-electric">{value.label}</span> ·{' '}
            <span className="text-white">{incidentCount} fait(s)</span>
          </div>
        </div>
      </div>
    </div>
  );
};
