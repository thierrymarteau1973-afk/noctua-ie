import React, { useMemo, useState } from 'react';
import { CalendarClock, BarChart3, Layers, Radar, MapPin, ShieldCheck, FolderPlus, ExternalLink } from 'lucide-react';
import { Incident, TrendsData } from '../../types';
import { SpeakButton } from '../SpeakButton';
import { formatIncidentDateTime, formatParisTime, getIncidentTimestamp } from '../../services/customWatchService';

interface TrendsTimelineTabProps {
  incidents: Incident[];
  trends: TrendsData | null;
  onInspectIncident: (incident: Incident) => void;
  onScreenIncident: (incident: Incident) => void;
  onOpenAssignDossier: (incident: Incident) => void;
}

export const TrendsTimelineTab: React.FC<TrendsTimelineTabProps> = ({
  incidents,
  trends,
  onInspectIncident,
  onScreenIncident,
  onOpenAssignDossier
}) => {
  const [selectedCampaign, setSelectedCampaign] = useState<string>('ALL');

  const sortedTimeline = useMemo(() => {
    const base =
      selectedCampaign === 'ALL'
        ? incidents
        : incidents.filter((inc) => inc.campaignTag === selectedCampaign);
    return [...base].sort((a, b) => getIncidentTimestamp(b) - getIncidentTimestamp(a));
  }, [incidents, selectedCampaign]);

  const maxWeeklyTotal = useMemo(() => {
    if (!trends) return 10;
    return Math.max(
      1,
      ...trends.weeklySeries.map(
        (w) => w.cyber + w.droneIntrusion + w.espionnageIngerence + w.sabotageSupplyChain
      )
    );
  }, [trends]);

  return (
    <div className="space-y-4">
      {/* KPI consolidés (Passe quotidienne + Passe hebdomadaire GDELT/Sirene) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="stitch-panel p-4">
          <div className="text-xs font-bold uppercase text-slate-400">Faits qualifiés (FR + UE)</div>
          <div className="mt-1 text-2xl font-extrabold text-white">{incidents.length}</div>
          <div className="mt-1 text-[11px] text-cyan-electric">
            100 % avec URL source vérifiable
          </div>
        </div>

        <div className="stitch-panel p-4">
          <div className="text-xs font-bold uppercase text-slate-400">Dépêches analysées / Dédoublonnées</div>
          <div className="mt-1 text-2xl font-extrabold text-white">
            {trends?.totalAnalyzedSources ?? 647}{' '}
            <span className="text-sm font-bold text-emerald-300">
              (-{trends?.deduplicatedRatio ?? 68} %)
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-300">Règle A : 1 source libre conservée</div>
        </div>

        <div className="stitch-panel p-4">
          <div className="text-xs font-bold uppercase text-slate-400">Campagnes sérielles actives</div>
          <div className="mt-1 text-2xl font-extrabold text-amber-300">
            {trends?.serialCampaigns.length ?? 3}
          </div>
          <div className="mt-1 text-[11px] text-slate-300">Recoupement France &amp; UE</div>
        </div>

        <div className="stitch-panel p-4">
          <div className="text-xs font-bold uppercase text-slate-400">Passes auto &amp; Maps (dim. 23h FR)</div>
          <div className="mt-1 text-xs font-mono font-bold text-white">
            Fil RSS : {trends ? formatParisTime(trends.lastDailyPass) : 'Temps réel'}
          </div>
          <div className="mt-0.5 text-xs font-mono text-cyan-electric">
            Maps / Hebdo : {trends ? formatParisTime(trends.mapLastRefreshedAt || trends.lastWeeklyPass) : 'Dim. 23h00 FR'}
          </div>
        </div>
      </div>

      {/* Statistiques : Cadence hebdomadaire + Filières NAF ciblées */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <section className="stitch-panel p-4 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 pb-2.5">
            <h2 className="inline-flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-white">
              <BarChart3 className="w-4 h-4 text-cyan-electric" />
              Cadence hebdomadaire des incidents par typologie
            </h2>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
              <span className="text-cyan-electric">■ Cyber/Rançongiciel</span>
              <span className="text-amber-400">■ Drones/Intrusions</span>
              <span className="text-purple-400">■ Espionnage/Ingérence</span>
              <span className="text-red-400">■ Sabotage/Supply Chain</span>
            </div>
          </div>

          <div className="mt-4 flex h-56 items-end justify-between gap-3 px-2 pt-4">
            {(trends?.weeklySeries ?? []).map((w) => {
              const total =
                w.cyber + w.droneIntrusion + w.espionnageIngerence + w.sabotageSupplyChain;
              const pct = (val: number) => `${Math.max(4, Math.round((val / maxWeeklyTotal) * 165))}px`;
              return (
                <div key={w.week} className="flex flex-1 flex-col items-center gap-1.5">
                  <span className="font-mono text-xs font-extrabold text-white">{total}</span>
                  <div className="flex w-full max-w-[54px] flex-col-reverse overflow-hidden rounded-t-md border border-slate-600 bg-obsidian-950">
                    <div style={{ height: pct(w.cyber) }} className="bg-cyan-500/85" title={`Cyber: ${w.cyber}`} />
                    <div style={{ height: pct(w.droneIntrusion) }} className="bg-amber-400/90" title={`Drones: ${w.droneIntrusion}`} />
                    <div style={{ height: pct(w.espionnageIngerence) }} className="bg-purple-500/85" title={`Espionnage: ${w.espionnageIngerence}`} />
                    <div style={{ height: pct(w.sabotageSupplyChain) }} className="bg-red-500/85" title={`Sabotage: ${w.sabotageSupplyChain}`} />
                  </div>
                  <span className="text-[11px] font-bold text-slate-300">{w.week}</span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Filières NAF les plus ciblées */}
        <section className="stitch-panel p-4 xl:col-span-5">
          <h2 className="inline-flex items-center gap-2 border-b border-slate-700 pb-2.5 text-sm font-extrabold uppercase tracking-wider text-white w-full">
            <Layers className="w-4 h-4 text-cyan-electric" />
            Filières NAF / APE les plus ciblées
          </h2>

          <div className="mt-3 space-y-3">
            {(trends?.topNafSectors ?? []).map((sec) => (
              <div key={sec.naf} className="rounded-xl border border-slate-700 bg-obsidian-900 p-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-extrabold text-white">
                    <span className="font-mono text-cyan-electric">{sec.naf}</span> — {sec.label}
                  </span>
                  <span className="font-mono font-bold text-amber-300">
                    {sec.count} faits · Moy. {sec.avgSensitivity}/100
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cobalt-electric to-cyan-electric"
                    style={{ width: `${Math.min(100, sec.count * 16)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Campagnes sérielles détectées + Frise chronologique (Timeline) */}
      <section className="stitch-panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700 pb-3">
          <h2 className="inline-flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-white">
            <CalendarClock className="w-4 h-4 text-cyan-electric" />
            Frise Chronologique (Timeline) &amp; Détection de Campagnes Sérielles
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedCampaign('ALL')}
              className={`rounded-lg border-2 px-3 py-1 text-xs font-bold ${
                selectedCampaign === 'ALL'
                  ? 'border-cyan-electric bg-cyan-500/20 text-white'
                  : 'border-slate-600 bg-obsidian-900 text-slate-300'
              }`}
            >
              Tous les faits ({incidents.length})
            </button>
            {(trends?.serialCampaigns ?? []).map((camp) => (
              <button
                key={camp.id}
                type="button"
                onClick={() => setSelectedCampaign(camp.id)}
                className={`rounded-lg border-2 px-3 py-1 text-xs font-bold ${
                  selectedCampaign === camp.id
                    ? 'border-amber-400 bg-amber-950/60 text-amber-100'
                    : 'border-slate-600 bg-obsidian-900 text-slate-200 hover:border-amber-400'
                }`}
              >
                {camp.id} ({camp.incidentCount})
              </button>
            ))}
          </div>
        </div>

        {/* Cartes campagnes sérielles */}
        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-3">
          {(trends?.serialCampaigns ?? []).map((camp) => (
            <div
              key={camp.id}
              onClick={() => setSelectedCampaign(camp.id)}
              className={`cursor-pointer rounded-xl border-2 p-3 transition-all ${
                selectedCampaign === camp.id
                  ? 'border-cyan-electric bg-cyan-950/35'
                  : 'border-slate-700 bg-obsidian-900 hover:border-slate-500'
              }`}
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-mono font-extrabold text-cyan-electric">{camp.period}</span>
                <span className="inline-flex items-center gap-1 rounded border border-emerald-400/70 bg-emerald-950/60 px-1.5 py-0.5 font-bold text-emerald-200">
                  <ShieldCheck className="w-3 h-3" />
                  {camp.confidence}
                </span>
              </div>
              <h3 className="mt-1 text-sm font-extrabold text-white">{camp.name}</h3>
              <p className="mt-1 text-xs text-slate-300">{camp.modusSummary}</p>
              <div className="mt-2 text-[11px] font-semibold text-amber-200">
                Zones : {camp.affectedScope}
              </div>
            </div>
          ))}
        </div>

        {/* Frise chronologique verticale structurée */}
        <div className="relative mt-5 space-y-3 border-l-2 border-cyan-electric/60 pl-5">
          {sortedTimeline.map((inc) => {
            const isCustom = Boolean(inc.isCustomWatchedSource);
            return (
              <div
                key={inc.id}
                className={`relative rounded-xl border-2 p-3.5 transition-colors ${
                  isCustom
                    ? 'border-red-500 bg-red-950/40'
                    : 'border-slate-700 bg-obsidian-900 hover:border-cyan-electric/80'
                }`}
              >
                <span
                  className={`absolute -left-[27px] top-4 h-3.5 w-3.5 rounded-full border-2 border-obsidian-950 ${
                    isCustom || inc.severity === 'critique'
                      ? 'bg-red-500'
                      : inc.severity === 'vigilance'
                      ? 'bg-amber-400'
                      : 'bg-emerald-400'
                  }`}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`rounded border px-2 py-0.5 font-mono font-extrabold ${
                        isCustom
                          ? 'border-red-400 bg-red-600/35 text-red-100'
                          : 'border-cyan-electric/60 bg-cyan-950/60 text-cyan-200'
                      }`}
                    >
                      {formatIncidentDateTime(inc)}
                    </span>
                    {isCustom && (
                      <span className="rounded border border-red-300 bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-white">
                        SOURCE VEILLÉE
                      </span>
                    )}
                    <span className={`font-extrabold ${isCustom ? 'text-red-200' : 'text-white'}`}>
                      {inc.targetCompany}
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-300">
                      <MapPin className={`w-3 h-3 ${isCustom ? 'text-red-300' : 'text-cyan-electric'}`} />
                      {inc.location.departmentName}
                    </span>
                    {inc.campaignTag && (
                      <span className="rounded border border-amber-400/70 bg-amber-950/50 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                        {inc.campaignTag}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <SpeakButton speechId={`timeline-${inc.id}`} incident={inc} compact />
                    <button
                      type="button"
                      onClick={() => onOpenAssignDossier(inc)}
                      className="stitch-btn border-emerald-500/80 py-1 px-2.5 text-xs text-emerald-100 hover:border-emerald-300"
                    >
                      <FolderPlus className="w-3.5 h-3.5 text-emerald-300" />
                      + Dossier
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspectIncident(inc)}
                      className="stitch-btn py-1 px-2.5 text-xs"
                    >
                      Ouvrir sur la carte
                    </button>
                    <button
                      type="button"
                      onClick={() => onScreenIncident(inc)}
                      className="stitch-btn-primary py-1 px-2.5 text-xs"
                    >
                      <Radar className="w-3.5 h-3.5 text-cyan-electric" />
                      Cribler
                    </button>
                  </div>
                </div>

                <p className={`mt-1.5 text-xs font-bold ${isCustom ? 'text-red-100' : 'text-slate-100'}`}>
                  {inc.title}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-300">
                  NAF {inc.sirene.nafCode} · {inc.threatType} · Sensibilité {inc.sensitivityScore}/100
                </p>
                <div
                  className={`mt-1.5 flex flex-wrap items-center gap-2 text-[11px] ${
                    isCustom ? 'rounded-lg border border-red-400 bg-red-600/35 px-2.5 py-1.5' : ''
                  }`}
                >
                  <a
                    href={inc.primarySource.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-1 font-extrabold underline break-all ${
                      isCustom
                        ? 'text-white hover:text-red-100'
                        : 'text-cyan-electric hover:text-cyan-200'
                    }`}
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    <span>
                      Source : {inc.primarySource.mediaName} — {inc.primarySource.url}
                    </span>
                  </a>
                  {inc.secondaryMedia.length > 0 && (
                    <span className="text-[10px] text-slate-400">
                      (information également reprise par {inc.secondaryMedia.join(', ')})
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
