import React from 'react';
import { CorrelationMatch, Incident } from '../types';

interface CorrelationGraphProps {
  centerLabel: string;
  centerSubLabel: string;
  matches: CorrelationMatch[];
  onSelectIncident: (incident: Incident) => void;
}

export const CorrelationGraph: React.FC<CorrelationGraphProps> = ({
  centerLabel,
  centerSubLabel,
  matches,
  onSelectIncident
}) => {
  const visible = matches.slice(0, 8);
  const width = 760;
  const height = 390;
  const cx = width / 2;
  const cy = height / 2;
  const rx = 250;
  const ry = 135;

  const strengthColor = (strength: CorrelationMatch['strength']) => {
    if (strength === 'RATTACHEMENT FORT') return { stroke: '#00E5FF', badge: '#EF4444', bg: '#0C253D' };
    if (strength === 'RATTACHEMENT PROBABLE') return { stroke: '#F59E0B', badge: '#F59E0B', bg: '#2A1D08' };
    return { stroke: '#64748B', badge: '#64748B', bg: '#111827' };
  };

  return (
    <div className="stitch-panel p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-extrabold uppercase tracking-wider text-white">
          Graphe interactif des liens de criblage ({matches.length} rapprochement(s))
        </h3>
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
          <span className="inline-flex items-center gap-1.5 text-cyan-electric">
            <span className="h-2.5 w-2.5 rounded-full bg-cyan-electric" />
            Rattachement fort (3-4)
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-300">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
            Probable (2)
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-500" />
            Signal faible (1)
          </span>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="flex h-56 items-center justify-center rounded-xl border border-slate-700 bg-obsidian-950 text-sm text-slate-300">
          Sélectionnez un fait recensé ou saisissez un criblage libre pour afficher le graphe de liens.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-700 bg-[#040812]">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-[340px] w-full min-w-[600px]"
            role="img"
            aria-label="Graphe des liens de corrélation OSINT"
          >
            <defs>
              <radialGradient id="graphCenterGrad" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor="#0E305C" />
                <stop offset="100%" stopColor="#071226" />
              </radialGradient>
            </defs>

            {/* Anneaux radar décoratifs */}
            <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke="#1E293B" strokeDasharray="5 5" />
            <ellipse cx={cx} cy={cy} rx={rx * 0.55} ry={ry * 0.55} fill="none" stroke="#17253B" />

            {/* Liens et étiquettes de critères */}
            {visible.map((m, idx) => {
              const angle = (idx / visible.length) * Math.PI * 2 - Math.PI / 2;
              const nx = cx + Math.cos(angle) * rx;
              const ny = cy + Math.sin(angle) * ry;
              const mx = (cx + nx) / 2;
              const my = (cy + ny) / 2;
              const palette = strengthColor(m.strength);

              const critTags: string[] = [];
              if (m.matchedCriteria.naf) critTags.push('NAF');
              if (m.matchedCriteria.modusOperandi) critTags.push('MO');
              if (m.matchedCriteria.actor) critTags.push('Acteur');
              if (m.matchedCriteria.geoTemporal) critTags.push('Géo/Tps');

              return (
                <g key={`edge-${m.incident.id}`}>
                  <line
                    x1={cx}
                    y1={cy}
                    x2={nx}
                    y2={ny}
                    stroke={palette.stroke}
                    strokeWidth={m.score >= 3 ? 2.6 : m.score === 2 ? 2 : 1.3}
                    strokeDasharray={m.score === 1 ? '4 4' : undefined}
                    opacity={0.85}
                  />
                  <rect
                    x={mx - 44}
                    y={my - 10}
                    width={88}
                    height={19}
                    rx={5}
                    fill="#070C18"
                    stroke={palette.stroke}
                    strokeWidth={1}
                  />
                  <text
                    x={mx}
                    y={my + 3}
                    textAnchor="middle"
                    fill="#F8FAFC"
                    fontSize="9.5"
                    fontWeight="700"
                  >
                    {critTags.join(' + ')}
                  </text>
                </g>
              );
            })}

            {/* Nœuds corrélés cliquables */}
            {visible.map((m, idx) => {
              const angle = (idx / visible.length) * Math.PI * 2 - Math.PI / 2;
              const nx = cx + Math.cos(angle) * rx;
              const ny = cy + Math.sin(angle) * ry;
              const palette = strengthColor(m.strength);
              const shortName =
                m.incident.targetCompany.length > 22
                  ? `${m.incident.targetCompany.slice(0, 21)}…`
                  : m.incident.targetCompany;

              return (
                <g
                  key={`node-${m.incident.id}`}
                  onClick={() => onSelectIncident(m.incident)}
                  className="cursor-pointer"
                >
                  <rect
                    x={nx - 78}
                    y={ny - 24}
                    width={156}
                    height={48}
                    rx={10}
                    fill={palette.bg}
                    stroke={palette.stroke}
                    strokeWidth={2}
                  />
                  <text
                    x={nx}
                    y={ny - 5}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="10.5"
                    fontWeight="800"
                  >
                    {shortName}
                  </text>
                  <text
                    x={nx}
                    y={ny + 11}
                    textAnchor="middle"
                    fill="#CBD5E1"
                    fontSize="9.5"
                    fontWeight="600"
                  >
                    {m.incident.location.departmentCode} · {m.score}/4 · {m.incident.date}
                  </text>
                </g>
              );
            })}

            {/* Nœud central analysé */}
            <g>
              <rect
                x={cx - 94}
                y={cy - 32}
                width={188}
                height={64}
                rx={14}
                fill="url(#graphCenterGrad)"
                stroke="#00E5FF"
                strokeWidth={2.8}
              />
              <text
                x={cx}
                y={cy - 8}
                textAnchor="middle"
                fill="#00E5FF"
                fontSize="10"
                fontWeight="800"
                letterSpacing="1"
              >
                CIBLE CRIBLÉE
              </text>
              <text
                x={cx}
                y={cy + 8}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="11.5"
                fontWeight="800"
              >
                {centerLabel.length > 25 ? `${centerLabel.slice(0, 24)}…` : centerLabel}
              </text>
              <text
                x={cx}
                y={cy + 22}
                textAnchor="middle"
                fill="#CBD5E1"
                fontSize="9.5"
              >
                {centerSubLabel.length > 28 ? `${centerSubLabel.slice(0, 27)}…` : centerSubLabel}
              </text>
            </g>
          </svg>
        </div>
      )}
    </div>
  );
};
