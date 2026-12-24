import { Incident } from '../types';

/**
 * Service de lecture orale en français (Web Speech API native du navigateur — 100 % local,
 * aucune donnée envoyée sur internet, fonctionne sur Chrome, Edge et Firefox).
 */

type Listener = (speakingId: string | null) => void;

let currentSpeakingId: string | null = null;
const listeners = new Set<Listener>();

function notify() {
  for (const fn of listeners) {
    fn(currentSpeakingId);
  }
}

export function subscribeSpeechState(listener: Listener): () => void {
  listeners.add(listener);
  listener(currentSpeakingId);
  return () => {
    listeners.delete(listener);
  };
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

function pickBestFrenchVoice(): SpeechSynthesisVoice | null {
  if (!isSpeechSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  // Préférer une voix française naturelle (Microsoft Denise/Henri/Hortense ou Google français)
  const frVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('fr'));
  if (frVoices.length === 0) return null;

  const preferred =
    frVoices.find((v) => /natural|denise|henri|google|hortense|paul/i.test(v.name)) ??
    frVoices.find((v) => v.lang.toLowerCase() === 'fr-fr') ??
    frVoices[0];

  return preferred ?? null;
}

export function stopSpeaking(): void {
  if (!isSpeechSupported()) return;
  window.speechSynthesis.cancel();
  currentSpeakingId = null;
  notify();
}

export function speakText(id: string, text: string): void {
  if (!isSpeechSupported()) return;

  // Si on clique sur l'élément déjà en cours de lecture, on arrête la lecture
  if (currentSpeakingId === id) {
    stopSpeaking();
    return;
  }

  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'fr-FR';
  utterance.rate = 1.02;
  utterance.pitch = 1.0;

  const voice = pickBestFrenchVoice();
  if (voice) {
    utterance.voice = voice;
  }

  utterance.onend = () => {
    if (currentSpeakingId === id) {
      currentSpeakingId = null;
      notify();
    }
  };

  utterance.onerror = () => {
    if (currentSpeakingId === id) {
      currentSpeakingId = null;
      notify();
    }
  };

  currentSpeakingId = id;
  notify();
  window.speechSynthesis.speak(utterance);
}

export function formatIncidentForSpeech(inc: Incident): string {
  const dateFormatted = new Date(inc.date).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  const parts = [
    `Actualité du ${dateFormatted}.`,
    `Cible : ${inc.targetCompany}, ${inc.location.departmentName}.`,
    `Gravité ${inc.severity}, indice de sensibilité ${inc.sensitivityScore} sur 100.`,
    `${inc.title}.`,
    inc.summary,
    `Source : ${inc.primarySource.mediaName}.`
  ];

  return parts.filter(Boolean).join(' ');
}

export function formatFlashMatinalForSpeech(incidents: Incident[], territoryLabel: string): string {
  if (incidents.length === 0) {
    return `Flash matinal Noctua IE pour ${territoryLabel}. Aucun fait majeur signalé sur cette sélection.`;
  }
  const intro = `Flash matinal Noctua IE pour ${territoryLabel}. ${incidents.length} fait${
    incidents.length > 1 ? 's' : ''
  } majeur${incidents.length > 1 ? 's' : ''}. `;
  const body = incidents
    .map(
      (inc, idx) =>
        `Fait numéro ${idx + 1}. ${inc.targetCompany}, ${inc.location.departmentName}. ${
          inc.title
        }. ${inc.summary} Source : ${inc.primarySource.mediaName}.`
    )
    .join(' ');
  return intro + body;
}
