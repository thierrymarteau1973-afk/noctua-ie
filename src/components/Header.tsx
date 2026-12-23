import React from 'react';
import {
  Map,
  Search,
  FolderKanban,
  TrendingUp,
  Cpu,
  Maximize2,
  Download
} from 'lucide-react';
import { TabId } from '../types';
import { NoctuaLogo } from './NoctuaLogo';

interface HeaderProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  alertCount: number;
  onOpenBriefing: () => void;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
  sovereignLocalOnly: boolean;
  strictFactualOnly: boolean;
}

const TABS: Array<{ id: TabId; label: string; icon: React.ReactNode }> = [
  { id: 'veille', label: 'Veille & Carte', icon: <Map className="w-4 h-4" /> },
  { id: 'criblage', label: 'Recherche & Criblage', icon: <Search className="w-4 h-4" /> },
  { id: 'dossiers', label: 'Dossiers de suivi', icon: <FolderKanban className="w-4 h-4" /> },
  { id: 'tendances', label: 'Tendances & Frise', icon: <TrendingUp className="w-4 h-4" /> },
  { id: 'config', label: 'Configuration IA', icon: <Cpu className="w-4 h-4" /> }
];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onSelectTab,
  alertCount,
  onOpenBriefing,
  canInstallPwa,
  onInstallPwa,
  sovereignLocalOnly,
  strictFactualOnly
}) => {
  return (
    <header className="sticky top-0 z-[1200] border-b-2 border-slate-700/90 bg-obsidian-900/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1920px] flex-wrap items-center justify-between gap-3 px-4 py-2.5">
        <button
          type="button"
          onClick={() => onSelectTab('veille')}
          className="text-left focus:outline-none focus:ring-2 focus:ring-cyan-electric rounded-xl"
          title="Retour à Veille & Carte"
        >
          <NoctuaLogo />
        </button>

        {/* 5 onglets encadrés */}
        <nav aria-label="Navigation principale" className="flex flex-wrap items-center gap-2">
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`relative inline-flex items-center gap-2 rounded-lg px-3.5 py-2.5 text-sm font-bold border-2 transition-all ${
                  active
                    ? 'border-cyan-electric bg-cyan-500/15 text-white shadow-cyan-glow'
                    : 'border-slate-600 bg-obsidian-850 text-slate-100 hover:border-cyan-400/80 hover:bg-obsidian-800'
                }`}
              >
                <span className={active ? 'text-cyan-electric' : 'text-slate-300'}>{tab.icon}</span>
                <span>{tab.label}</span>
                {tab.id === 'dossiers' && alertCount > 0 && (
                  <span className="ml-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-red-300 bg-red-600 px-1.5 text-[11px] font-extrabold text-white">
                    {alertCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Actions droite : bouclier anti-hallucination + mode souverain + Installer PWA + Mode Briefing */}
        <div className="flex items-center gap-2">
          <span
            className={`hidden xl:inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold ${
              strictFactualOnly
                ? 'border-cyan-electric/70 bg-cyan-950/60 text-cyan-200'
                : 'border-amber-400/70 bg-amber-950/60 text-amber-200'
            }`}
            title={
              strictFactualOnly
                ? 'Mode Factuel Strict actif : zéro IA générative, uniquement des faits sourcés et vérifiables'
                : 'Assistance IA activée avec verrouillage Température 0.0 et audit anti-hallucination'
            }
          >
            <span
              className={`h-2 w-2 rounded-full ${
                strictFactualOnly ? 'bg-cyan-electric' : 'bg-amber-400'
              }`}
            />
            {strictFactualOnly ? 'Factuel Strict (0 % IA)' : 'IA Contrôlée (T=0.0)'}
          </span>

          {sovereignLocalOnly && (
            <span
              className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/70 bg-emerald-950/60 px-2.5 py-1.5 text-xs font-bold text-emerald-200"
              title="Mode souverain activé : aucune donnée transmise vers une IA cloud"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Ollama Local
            </span>
          )}

          {canInstallPwa && (
            <button
              type="button"
              onClick={onInstallPwa}
              className="stitch-btn border-emerald-400/80 text-emerald-200 hover:border-emerald-300"
              title="Installer le raccourci Noctua IE sur votre bureau Windows"
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">Installer sur le bureau</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenBriefing}
            className="stitch-btn-primary"
            title="Activer le mode Briefing plein écran pour point de situation"
          >
            <Maximize2 className="w-4 h-4 text-cyan-electric" />
            <span>Briefing</span>
          </button>
        </div>
      </div>
    </header>
  );
};
