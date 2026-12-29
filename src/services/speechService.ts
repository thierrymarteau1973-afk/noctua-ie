import { Incident } from '../types';

/**
 * Service de lecture orale en français (Web Speech API native du navigateur — 100 % local,
 * aucune donnée envoyée sur internet, fonctionne sur Chrome, Edge et Firefox).
 * Inclut le mode global « Lecture vocale au survol » pour onglets, signets et menus déroulants.
 */

type Listener = (speakingId: string | null) => void;
type HoverModeListener = (enabled: boolean) => void;

const STORAGE_HOVER_SPEECH_KEY = 'noctua_ie_hover_speech_v1';

let currentSpeakingId: string | null = null;
const listeners = new Set<Listener>();

let hoverSpeechEnabled = false;
const hoverModeListeners = new Set<HoverModeListener>();
let hoverListenersAttached = false;
let hoverDebounceTimer: number | null = null;
let lastHoveredElement: Element | null = null;
let lastSpokenHoverText = '';
let lastSpokenHoverAt = 0;

let cachedVoices: SpeechSynthesisVoice[] = [];

function notify() {
  for (const fn of listeners) {
    fn(currentSpeakingId);
  }
}

function notifyHoverMode() {
  for (const fn of hoverModeListeners) {
    fn(hoverSpeechEnabled);
  }
}

export function subscribeSpeechState(listener: Listener): () => void {
  listeners.add(listener);
  listener(currentSpeakingId);
  return () => {
    listeners.delete(listener);
  };
}

export function subscribeHoverSpeechMode(listener: HoverModeListener): () => void {
  hoverModeListeners.add(listener);
  listener(hoverSpeechEnabled);
  return () => {
    hoverModeListeners.delete(listener);
  };
}

export function isHoverSpeechEnabled(): boolean {
  return hoverSpeechEnabled;
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

function refreshVoices(): SpeechSynthesisVoice[] {
  if (!isSpeechSupported()) return [];
  const list = window.speechSynthesis.getVoices();
  if (list && list.length > 0) {
    cachedVoices = list;
  }
  return cachedVoices;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  refreshVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', () => {
    refreshVoices();
  });
}

/**
 * Sélectionne la voix française la plus naturelle et fluide disponible sur le poste
 * (priorité aux voix neuronales Microsoft Online Natural / Google français / Apple naturelles).
 */
function pickBestFrenchVoice(): SpeechSynthesisVoice | null {
  if (!isSpeechSupported()) return null;
  const voices = refreshVoices();
  if (!voices || voices.length === 0) return null;

  const frVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('fr'));
  if (frVoices.length === 0) return null;

  const scoreVoice = (v: SpeechSynthesisVoice): number => {
    const name = v.name.toLowerCase();
    const lang = v.lang.toLowerCase();
    let score = 0;
    if (lang === 'fr-fr') score += 30;
    else if (lang.startsWith('fr')) score += 10;

    if (/natural|neural|online/i.test(name)) score += 100;
    if (/denise|vivienne|henri|eloise|remy|brigitte/i.test(name)) score += 60;
    if (/google français|google french/i.test(name)) score += 55;
    if (/audrey|thomas|amélie|amelie|aurélie|aurelie/i.test(name)) score += 45;
    if (/hortense|julie|paul/i.test(name)) score += 25;
    if (!v.localService && /natural|online|google/i.test(name)) score += 15;
    return score;
  };

  const sorted = [...frVoices].sort((a, b) => scoreVoice(b) - scoreVoice(a));
  return sorted[0] ?? null;
}

export function stopSpeaking(): void {
  if (!isSpeechSupported()) return;
  if (hoverDebounceTimer !== null) {
    window.clearTimeout(hoverDebounceTimer);
    hoverDebounceTimer = null;
  }
  window.speechSynthesis.cancel();
  currentSpeakingId = null;
  notify();
}

export function speakText(
  id: string,
  text: string,
  options: { rate?: number; pitch?: number; toggleOffIfSame?: boolean } = {}
): void {
  if (!isSpeechSupported()) return;
  const { rate = 1.08, pitch = 1.0, toggleOffIfSame = true } = options;

  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return;

  if (toggleOffIfSame && currentSpeakingId === id) {
    stopSpeaking();
    return;
  }

  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(clean);
  utterance.lang = 'fr-FR';
  utterance.rate = rate;
  utterance.pitch = pitch;
  utterance.volume = 1.0;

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

// ============================================================================
// LECTURE VOCALE AU SURVOL (ONGLETS, SIGNETS, MENUS DÉROULANTS, BOUTONS)
// ============================================================================

const HOVER_TARGET_SELECTOR = [
  '[data-voice-text]',
  'select',
  'option',
  'button',
  'a[href]',
  'summary',
  '[role="tab"]',
  '[role="menuitem"]',
  '[role="option"]',
  '[role="combobox"]',
  '[role="listbox"] > *',
  '.leaflet-marker-icon',
  '.leaflet-interactive',
  '.leaflet-popup-content',
  'label[for]',
  'input[type="checkbox"]',
  'input[type="radio"]'
].join(', ');

function cleanSpokenLabel(raw: string, maxLen = 220): string {
  const cleaned = raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[•·|›»«▸▾▼▲]/g, ', ')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+,/g, ',')
    .replace(/,{2,}/g, ',')
    .trim();
  if (cleaned.length <= maxLen) return cleaned;
  const cut = cleaned.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(' ');
  return `${lastSpace > 80 ? cut.slice(0, lastSpace) : cut}.`;
}

function findAssociatedLabelText(el: HTMLElement): string {
  const aria = el.getAttribute('aria-label');
  if (aria) return aria;

  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    const labelEl = document.getElementById(labelledBy);
    if (labelEl?.textContent) return labelEl.textContent;
  }

  if (el.id) {
    const explicit = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    if (explicit?.textContent) return explicit.textContent;
  }

  const parentLabel = el.closest('label');
  if (parentLabel) {
    const clone = parentLabel.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('select, input, textarea').forEach((n) => n.remove());
    if (clone.textContent?.trim()) return clone.textContent;
  }

  const prevSibling = el.previousElementSibling;
  if (prevSibling && prevSibling.tagName === 'LABEL' && prevSibling.textContent?.trim()) {
    return prevSibling.textContent;
  }

  return el.getAttribute('title') || '';
}

function extractHoverSpeechText(target: Element): string {
  const el = target as HTMLElement;

  // 1. Attribut explicite prioritaire
  const explicitVoice = el.getAttribute('data-voice-text');
  if (explicitVoice) return cleanSpokenLabel(explicitVoice, 260);

  // 2. Menu déroulant natif <select>
  if (el.tagName === 'SELECT') {
    const selectEl = el as HTMLSelectElement;
    const label = cleanSpokenLabel(findAssociatedLabelText(selectEl), 100);
    const selectedText = cleanSpokenLabel(
      selectEl.options[selectEl.selectedIndex]?.text || '',
      100
    );
    const optionCount = selectEl.options.length;
    const parts = [
      label ? `Menu déroulant ${label}` : 'Menu déroulant',
      selectedText ? `sélection actuelle : ${selectedText}` : '',
      optionCount > 1 ? `${optionCount} choix disponibles` : ''
    ].filter(Boolean);
    return cleanSpokenLabel(parts.join('. '), 240);
  }

  // 3. Option d'un menu déroulant natif ou personnalisé
  if (
    el.tagName === 'OPTION' ||
    el.getAttribute('role') === 'option' ||
    el.getAttribute('role') === 'menuitem'
  ) {
    const text = cleanSpokenLabel(el.getAttribute('aria-label') || el.textContent || '', 160);
    return text ? `Option : ${text}` : '';
  }

  // 4. Signet / marqueur sur la carte tactique Leaflet
  if (
    el.classList.contains('leaflet-marker-icon') ||
    el.classList.contains('leaflet-interactive')
  ) {
    const markerText =
      el.getAttribute('aria-label') ||
      el.getAttribute('title') ||
      el.getAttribute('alt') ||
      el.textContent ||
      '';
    const clean = cleanSpokenLabel(markerText, 200);
    return clean ? `Signet carte : ${clean}` : '';
  }

  // 5. Case à cocher / radio
  if (el.tagName === 'INPUT') {
    const input = el as HTMLInputElement;
    const label = cleanSpokenLabel(findAssociatedLabelText(input), 140);
    if (!label) return '';
    return cleanSpokenLabel(`${label}, ${input.checked ? 'activé' : 'désactivé'}`, 180);
  }

  // 6. Onglet, bouton, lien ou résumé dépliable
  const aria = el.getAttribute('aria-label') || '';
  const title = el.getAttribute('title') || '';
  const rawText = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();

  if (el.tagName === 'SUMMARY') {
    return cleanSpokenLabel(`Section déroulante : ${rawText || aria || title}`, 200);
  }

  if (el.getAttribute('role') === 'tab') {
    const desc = title && !title.toLowerCase().includes(rawText.toLowerCase()) ? `. ${title}` : '';
    return cleanSpokenLabel(`Onglet ${rawText || aria}${desc}`, 220);
  }

  if (rawText) {
    // Si le texte visible est très court (ex. badge ou icône + mot) et qu'un title explicatif existe, on l'enrichit
    if (
      title &&
      rawText.length <= 28 &&
      title.length > rawText.length + 6 &&
      !title.toLowerCase().startsWith(rawText.toLowerCase())
    ) {
      return cleanSpokenLabel(`${rawText}. ${title}`, 220);
    }
    return cleanSpokenLabel(rawText, 210);
  }

  if (aria) return cleanSpokenLabel(aria, 200);
  if (title) return cleanSpokenLabel(title, 200);

  return '';
}

function scheduleHoverRead(target: Element | null, immediate = false) {
  if (!hoverSpeechEnabled || !target) return;

  const matched = target.closest(HOVER_TARGET_SELECTOR);
  if (!matched) {
    lastHoveredElement = null;
    return;
  }

  if (!immediate && matched === lastHoveredElement) return;
  lastHoveredElement = matched;

  const text = extractHoverSpeechText(matched);
  if (!text) return;

  const now = Date.now();
  if (!immediate && text === lastSpokenHoverText && now - lastSpokenHoverAt < 1800) {
    return;
  }

  if (hoverDebounceTimer !== null) {
    window.clearTimeout(hoverDebounceTimer);
    hoverDebounceTimer = null;
  }

  const run = () => {
    if (!hoverSpeechEnabled) return;
    lastSpokenHoverText = text;
    lastSpokenHoverAt = Date.now();
    // Débit fluide et réactif (1.18x) avec la voix française la plus naturelle
    speakText(`hover-${lastSpokenHoverAt}`, text, {
      rate: 1.18,
      pitch: 1.0,
      toggleOffIfSame: false
    });
  };

  if (immediate) {
    run();
  } else {
    hoverDebounceTimer = window.setTimeout(run, 150);
  }
}

function onGlobalPointerOver(e: Event) {
  if (!hoverSpeechEnabled) return;
  if (!(e.target instanceof Element)) return;
  scheduleHoverRead(e.target, false);
}

function onGlobalFocusIn(e: Event) {
  if (!hoverSpeechEnabled) return;
  if (!(e.target instanceof Element)) return;
  scheduleHoverRead(e.target, false);
}

function onGlobalChange(e: Event) {
  if (!hoverSpeechEnabled) return;
  const target = e.target;
  if (target instanceof HTMLSelectElement) {
    const selectedText = cleanSpokenLabel(
      target.options[target.selectedIndex]?.text || '',
      140
    );
    if (selectedText) {
      speakText(`select-change-${Date.now()}`, `Sélectionné : ${selectedText}`, {
        rate: 1.18,
        pitch: 1.0,
        toggleOffIfSame: false
      });
    }
  }
}

function attachGlobalHoverListeners() {
  if (hoverListenersAttached || typeof document === 'undefined') return;
  document.addEventListener('mouseover', onGlobalPointerOver, true);
  document.addEventListener('focusin', onGlobalFocusIn, true);
  document.addEventListener('change', onGlobalChange, true);
  hoverListenersAttached = true;
}

export function initHoverSpeechFromStorage(): boolean {
  if (typeof window === 'undefined') return false;
  attachGlobalHoverListeners();
  try {
    const saved = localStorage.getItem(STORAGE_HOVER_SPEECH_KEY);
    hoverSpeechEnabled = saved === 'true';
  } catch {
    hoverSpeechEnabled = false;
  }
  notifyHoverMode();
  return hoverSpeechEnabled;
}

export function setHoverSpeechEnabled(enabled: boolean, announce = true): void {
  attachGlobalHoverListeners();
  hoverSpeechEnabled = enabled;
  lastHoveredElement = null;
  try {
    localStorage.setItem(STORAGE_HOVER_SPEECH_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore
  }
  notifyHoverMode();

  if (!enabled) {
    stopSpeaking();
    return;
  }

  if (announce) {
    speakText(
      'hover-mode-activated',
      'Lecture vocale au survol activée. Passez le curseur sur un onglet, un signet ou un menu déroulant pour l’écouter.',
      { rate: 1.15, pitch: 1.0, toggleOffIfSame: false }
    );
  }
}

export function toggleHoverSpeechMode(): boolean {
  const next = !hoverSpeechEnabled;
  setHoverSpeechEnabled(next, true);
  return next;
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
