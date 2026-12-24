import React, { useEffect, useState } from 'react';
import { Volume2, Square } from 'lucide-react';
import {
  formatIncidentForSpeech,
  isSpeechSupported,
  speakText,
  subscribeSpeechState
} from '../services/speechService';
import { Incident } from '../types';

interface SpeakButtonProps {
  speechId: string;
  incident?: Incident;
  customText?: string;
  label?: string;
  compact?: boolean;
}

export const SpeakButton: React.FC<SpeakButtonProps> = ({
  speechId,
  incident,
  customText,
  label = 'Écouter',
  compact = false
}) => {
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => subscribeSpeechState(setActiveId), []);

  if (!isSpeechSupported()) return null;

  const isSpeaking = activeId === speechId;

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    const text = customText ?? (incident ? formatIncidentForSpeech(incident) : '');
    if (!text) return;
    speakText(speechId, text);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-pressed={isSpeaking}
      title={isSpeaking ? 'Arrêter la lecture orale' : 'Lire cette actualité à voix haute'}
      className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border-2 font-extrabold transition-all cursor-pointer select-none ${
        compact ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-xs sm:text-sm'
      } ${
        isSpeaking
          ? 'border-red-400 bg-red-600/85 text-white shadow-lg'
          : 'border-sky-400/90 bg-sky-950/75 text-white hover:border-cyan-electric hover:bg-sky-900'
      }`}
    >
      {isSpeaking ? (
        <>
          <Square className="w-3.5 h-3.5 fill-current" />
          <span>Arrêter</span>
        </>
      ) : (
        <>
          <Volume2 className="w-4 h-4 text-cyan-electric" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
};
