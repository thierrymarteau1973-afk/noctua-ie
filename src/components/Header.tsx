import React, { useEffect, useState } from 'react';
import {
  Map,
  Search,
  FolderKanban,
  TrendingUp,
  Cpu,
  Maximize2,
  MonitorDown,
  LogOut,
  UserCheck,
  Radar,
  Volume2,
  VolumeX
} from 'lucide-react';
import { TabId } from '../types';
import { NoctuaLogo } from './NoctuaLogo';
import {
  isSpeechSupported,
  subscribeHoverSpeechMode,
  toggleHoverSpeechMode
} from '../services/speechService';

interface HeaderProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  alertCount: number;
  watchedSourcesCount: number;
  onOpenWatchedSources: () => void;
  onOpenBriefing: () => void;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
  sovereignLocalOnly: boolean;
  strictFactualOnly: boolean;
  userEmail: string;
  isAdmin?: boolean;
  onLogout: () => void;
}

const TABS: Array<{ id: TabId; label: string; voiceDesc: string; icon: React.ReactNode }> = [
  {
    id: 'veille',
    label: 'Veille & Carte',
    voiceDesc:
      'Onglet Veille et Carte : carte tactique interactive, signets territoriaux et fil d’actualité OSINT en temps réel.',
    icon: <Map className="w-4 h-4" />
  },
  {
    id: 'criblage',
    label: 'Recherche & Criblage',
    voiceDesc:
      'Onglet Recherche et Criblage : analyse multicritères, corrélations NAF, modes opératoires et graphe de liens.',
    icon: <Search className="w-4 h-4" />
  },
  {
    id: 'dossiers',
    label: 'Dossiers de suivi',
    voiceDesc:
      'Onglet Dossiers de suivi : gestion de vos dossiers d’enquête, alertes de rattachement et export PDF normé.',
    icon: <FolderKanban className="w-4 h-4" />
  },
  {
    id: 'tendances',
    label: 'Tendances & Frise',
    voiceDesc:
      'Onglet Tendances et Frise : évolution hebdomadaire des menaces, secteurs NAF exposés et campagnes sérielles.',
    icon: <TrendingUp className="w-4 h-4" />
  },
  {
    id: 'config',
    label: 'Configuration IA',
    voiceDesc:
      'Onglet Configuration IA : réglages du relais IA souverain, garde-fous et moniteur de santé et reconnexion des flux RSS.',
    icon: <Cpu className="w-4 h-4" />
  }
];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onSelectTab,
  alertCount,
  watchedSourcesCount,
  onOpenWatchedSources,
  onOpenBriefing,
  canInstallPwa,
  onInstallPwa,
  sovereignLocalOnly,
  strictFactualOnly,
  userEmail,
  isAdmin = false,
  onLogout
}) => {
  const [hoverVoiceOn, setHoverVoiceOn] = useState(false);

  useEffect(() => subscribeHoverSpeechMode(setHoverVoiceOn), []);

  return (
    <header className="sticky top-0 z-[1200] border-b border-cyan-electric/30 bg-obsidian-950/95 shadow-lg backdrop-blur-md">
      <div className="mx-auto flex max-w-[1920px] flex-wrap items-center justify-between gap-2 px-3 py-2 lg:flex-nowrap lg:px-4">
        <div className="flex shrink-0 items-center gap-2">
          {/* Coin supérieur gauche : bouton haut-parleur de lecture vocale au survol */}
          {isSpeechSupported() && (
            <button
              type="button"
              onClick={() => toggleHoverSpeechMode()}
              aria-pressed={hoverVoiceOn}
              data-voice-text={
                hoverVoiceOn
                  ? 'Lecture vocale au survol activée. Cliquer pour désactiver la voix.'
                  : 'Activer la lecture vocale au survol des onglets, signets et menus déroulants.'
              }
              title={
                hoverVoiceOn
                  ? 'Lecture vocale au survol ACTIVÉE (onglets, signets, menus déroulants) — Cliquer pour couper'
                  : 'Activer la lecture vocale au survol (onglets, signets et menus déroulants)'
              }
              className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-cyan-electric ${
                hoverVoiceOn
                  ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200 shadow-[0_0_14px_rgba(16,185,129,0.45)]'
                  : 'border-cyan-electric/70 bg-obsidian-900 text-cyan-electric hover:border-cyan-electric hover:bg-cyan-500/15'
              }`}
            >
              {hoverVoiceOn ? (
                <Volume2 className="h-5 w-5 animate-pulse text-emerald-300" />
              ) : (
                <VolumeX className="h-5 w-5 text-cyan-electric" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => onSelectTab('veille')}
            data-voice-text="Noctua IE — Retour à l’onglet Veille et Carte."
            className="shrink-0 text-left focus:outline-none focus:ring-2 focus:ring-cyan-electric rounded-xl cursor-pointer"
            title="Retour à Veille & Carte"
          >
            <NoctuaLogo compact />
          </button>
        </div>

        {/* 5 onglets encadrés compacts et alignés style Google Stitch */}
        <nav
          aria-label="Navigation principale"
          className="flex flex-wrap items-center gap-1.5 lg:flex-nowrap"
        >
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-voice-text={
                  tab.id === 'dossiers' && alertCount > 0
                    ? `${tab.voiceDesc} ${alertCount} alerte${alertCount > 1 ? 's' : ''} en attente.`
                    : tab.voiceDesc
                }
                onClick={() => onSelectTab(tab.id)}
                className={`relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-xs xl:px-3.5 xl:text-sm font-bold border-2 transition-all cursor-pointer ${
                  active
                    ? 'border-cyan-electric bg-cyan-500/15 text-white shadow-cyan-glow'
                    : 'border-slate-700 bg-obsidian-900 text-slate-100 hover:border-cyan-400/80 hover:bg-obsidian-800'
                }`}
              >
                <span className={active ? 'text-cyan-electric' : 'text-slate-300'}>{tab.icon}</span>
                <span>{tab.label}</span>
                {tab.id === 'dossiers' && alertCount > 0 && (
                  <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full border border-red-300 bg-red-600 px-1 text-[10px] font-extrabold text-white">
                    {alertCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Actions droite */}
        <div className="flex shrink-0 items-center gap-1.5">
          <span
            className={`hidden 2xl:inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-[11px] font-bold ${
              strictFactualOnly
                ? 'border-cyan-electric/60 bg-cyan-950/60 text-cyan-200'
                : 'border-amber-400/60 bg-amber-950/60 text-amber-200'
            }`}
            title={
              strictFactualOnly
                ? 'Mode Factuel Strict actif : zéro IA générative, uniquement des faits sourcés'
                : 'Assistance IA contrôlée (Température 0.0 + audit anti-hallucination)'
            }
          >
            <span
              className={`h-2 w-2 rounded-full ${
                strictFactualOnly ? 'bg-cyan-electric' : 'bg-amber-400'
              }`}
            />
            {strictFactualOnly ? 'Factuel 0 % IA' : 'IA T=0.0'}
          </span>

          {sovereignLocalOnly && (
            <span className="hidden xl:inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-emerald-400/70 bg-emerald-950/60 px-2 py-1.5 text-[11px] font-bold text-emerald-200">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Ollama
            </span>
          )}

          <button
            type="button"
            onClick={onOpenWatchedSources}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border-2 border-red-400 bg-red-600/30 px-2.5 py-1.5 text-xs font-extrabold text-white hover:bg-red-600/50 transition-all cursor-pointer"
            title="Enregistrer une URL de média, site web ou blog à veiller en temps réel (nouvelles publications en rouge)"
          >
            <Radar className="w-3.5 h-3.5 text-red-200" />
            <span>Veiller URL</span>
            {watchedSourcesCount > 0 && (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full border border-red-200 bg-red-500 px-1 text-[10px] font-extrabold text-white">
                {watchedSourcesCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onInstallPwa}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border-2 border-emerald-400 bg-emerald-600/25 px-2.5 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-600/45 transition-all cursor-pointer"
            title="Installer le raccourci Noctua IE avec son icône sur votre bureau Windows"
          >
            <img
              src="./icons/icon-192.png"
              alt=""
              aria-hidden="true"
              className="h-4 w-4 rounded-sm"
            />
            <MonitorDown className="w-3.5 h-3.5 text-emerald-300" />
            <span className="hidden xl:inline">Raccourci Bureau</span>
            <span className="xl:hidden">Bureau</span>
          </button>

          <button
            type="button"
            onClick={onOpenBriefing}
            className="stitch-btn-primary whitespace-nowrap py-1.5 px-2.5 text-xs"
            title="Activer le mode Briefing plein écran"
          >
            <Maximize2 className="w-3.5 h-3.5 text-cyan-electric" />
            <span>Briefing</span>
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border-2 border-slate-400 bg-[#14223B] px-2.5 py-1.5 text-xs font-extrabold text-white hover:border-red-400 hover:text-red-200 cursor-pointer"
            title={`Session : ${userEmail}${isAdmin ? ' (Administrateur)' : ''} — Cliquer pour se déconnecter ou changer d'utilisateur`}
          >
            {isAdmin && (
              <span className="rounded bg-amber-500/25 border border-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-200">
                ADMIN
              </span>
            )}
            <UserCheck className="hidden 2xl:block w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden 2xl:inline max-w-[140px] truncate text-cyan-200">{userEmail}</span>
            <LogOut className="w-3.5 h-3.5" />
            <span>Quitter</span>
          </button>
        </div>
      </div>
    </header>
  );
};
