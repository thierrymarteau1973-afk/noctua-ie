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
    <section className="rounded-xl border-2 border-cyan-electric bg-[#0D1A30] p-4 shadow-panel space-y-3">
      {/* Ligne 1 : Titre + 4 gros boutons d'échelle territoriale + compteur actif */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-cyan-electric mr-1">
            <Compass className="w-5 h-5" />
            Périmètre Google Maps :
          </span>

          <button
            type="button"
            onClick={() => handleLevelClick('department')}
            className={`inline-flex items-center gap-1.5 rounded-lg border-2 px-3.5 py-2 text-sm font-extrabold transition-all ${
              value.level === 'department'
                ? 'border-cyan-electric bg-cyan-500/25 text-white shadow-cyan-glow'
                : 'border-slate-400 bg-[#13233E] text-white hover:border-cyan-electric'
            }`}
          >
            <MapPin className="w-4 h-4 text-cyan-electric" />
            Départemental
          </button>

          <button
            type="button"
            onClick={() => handleLevelClick('region')}
            className={`inline-flex items-center gap-1.5 rounded-lg border-2 px-3.5 py-2 text-sm font-extrabold transition-all ${
              value.level === 'region'
                ? 'border-cyan-electric bg-cyan-500/25 text-white shadow-cyan-glow'
                : 'border-slate-400 bg-[#13233E] text-white hover:border-cyan-electric'
            }`}
          >
            <MapPin className="w-4 h-4 text-cyan-electric" />
            Régional
          </button>

          <button
            type="button"
            onClick={() => handleLevelClick('national')}
            className={`inline-flex items-center gap-1.5 rounded-lg border-2 px-3.5 py-2 text-sm font-extrabold transition-all ${
              value.level === 'national'
                ? 'border-cyan-electric bg-cyan-500/25 text-white shadow-cyan-glow'
                : 'border-slate-400 bg-[#13233E] text-white hover:border-cyan-electric'
            }`}
          >
            <Flag className="w-4 h-4 text-cyan-electric" />
            National (France)
          </button>

          <button
            type="button"
            onClick={() => handleLevelClick('eu')}
            className={`inline-flex items-center gap-1.5 rounded-lg border-2 px-3.5 py-2 text-sm font-extrabold transition-all ${
              value.level === 'eu'
                ? 'border-cyan-electric bg-cyan-500/25 text-white shadow-cyan-glow'
                : 'border-slate-400 bg-[#13233E] text-white hover:border-cyan-electric'
            }`}
          >
            <Globe2 className="w-4 h-4 text-cyan-electric" />
            Union européenne
          </button>
        </div>

        <div className="rounded-lg border-2 border-cyan-electric/70 bg-[#081020] px-3.5 py-2 text-sm font-extrabold text-white">
          Zone active : <span className="text-cyan-electric">{value.label}</span> ·{' '}
          <span>{incidentCount} fait(s)</span>
        </div>
      </div>

      {/* Ligne 2 : Deux grands menus déroulants dédiés Départements (101) et Régions (18) TOUJOURS VISIBLES */}
      <div className="grid grid-cols-1 gap-3 border-t border-slate-600/70 pt-3 md:grid-cols-2">
        <div className="flex flex-col gap-1">
          <label
            htmlFor="territory-dept-select"
            className="text-xs font-extrabold uppercase tracking-wider text-cyan-200"
          >
            Affiner sur un département français (101 départements dont Outre-mer)
          </label>
          <select
            id="territory-dept-select"
            aria-label="Choisir un département français"
            value={value.level === 'department' ? value.code : ''}
            onChange={(e) => {
              const d = FRENCH_DEPARTMENTS.find((item) => item.code === e.target.value);
              if (d) {
                onChange({ level: 'department', code: d.code, label: `${d.code} - ${d.name}` });
              }
            }}
            className={`w-full rounded-lg border-2 bg-[#071021] px-3.5 py-2.5 text-sm font-bold text-white focus:outline-none focus:ring-2 focus:ring-cyan-electric ${
              value.level === 'department'
                ? 'border-cyan-electric shadow-cyan-glow'
                : 'border-slate-400 hover:border-cyan-electric'
            }`}
          >
            <option value="" className="bg-[#071021] text-slate-200">
              -- Sélectionner un département (ex. 64 - Pyrénées-Atlantiques) --
            </option>
            {FRENCH_DEPARTMENTS.map((d) => (
              <option key={d.code} value={d.code} className="bg-[#071021] text-white">
                {d.code} - {d.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label
            htmlFor="territory-region-select"
            className="text-xs font-extrabold uppercase tracking-wider text-cyan-200"
          >
            Affiner sur une région française (18 régions dont Outre-mer)
          </label>
          <select
            id="territory-region-select"
            aria-label="Choisir une région française"
            value={value.level === 'region' ? value.code : ''}
            onChange={(e) => {
              const r = FRENCH_REGIONS.find((item) => item.code === e.target.value);
              if (r) {
                onChange({ level: 'region', code: r.code, label: r.name });
              }
            }}
            className={`w-full rounded-lg border-2 bg-[#071021] px-3.5 py-2.5 text-sm font-bold text-white focus:outline-none focus:ring-2 focus:ring-cyan-electric ${
              value.level === 'region'
                ? 'border-cyan-electric shadow-cyan-glow'
                : 'border-slate-400 hover:border-cyan-electric'
            }`}
          >
            <option value="" className="bg-[#071021] text-slate-200">
              -- Sélectionner une région (ex. Nouvelle-Aquitaine) --
            </option>
            {FRENCH_REGIONS.map((r) => (
              <option key={r.code} value={r.code} className="bg-[#071021] text-white">
                {r.name}
              </option>
            ))}
          </select>
        </div>
      </div>
    </section>
  );
};
