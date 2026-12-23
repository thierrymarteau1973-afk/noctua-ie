import React, { useState } from 'react';
import { ShieldAlert, CheckSquare, Lock } from 'lucide-react';
import { NoctuaLogo } from './NoctuaLogo';

interface CharterModalProps {
  onAccept: () => void;
}

export const CharterModal: React.FC<CharterModalProps> = ({ onAccept }) => {
  const [checked, setChecked] = useState(false);

  return (
    <div className="fixed inset-0 z-[1500] flex items-center justify-center overflow-y-auto bg-black/85 p-3 sm:p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border-2 border-cyan-electric/80 bg-obsidian-900 shadow-2xl">
        {/* En-tête fixe */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-700 px-5 py-3.5">
          <NoctuaLogo compact />
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/70 bg-amber-950/60 px-3 py-1 text-xs font-bold uppercase tracking-wider text-amber-200">
            <Lock className="w-3.5 h-3.5" />
            Usage Restreint / RGPD
          </span>
        </div>

        {/* Corps défilable si l'écran est compact */}
        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          <div className="flex items-start gap-3 rounded-xl border border-cyan-500/40 bg-obsidian-850 p-3.5">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-cyan-electric" />
            <div>
              <h2 className="text-base font-extrabold text-white">
                Charte d&apos;utilisation obligatoire — Noctua IE
              </h2>
              <p className="mt-0.5 text-xs text-slate-200">
                Outil d&apos;aide à la décision en veille économique prédictive et recoupement en
                sources ouvertes (OSINT) dédié aux analystes, référents sûreté et correspondants
                police / gendarmerie / CECOP.
              </p>
            </div>
          </div>

          <ul className="space-y-2 text-xs sm:text-sm text-slate-100">
            <li className="rounded-lg border border-slate-700 bg-obsidian-850/80 p-2.5">
              <strong className="text-cyan-electric">1. Personnes morales uniquement (RGPD) :</strong>{' '}
              Aucune donnée nominative de particulier, témoin, salarié ou victime ne doit être
              saisie, enregistrée ou exportée dans Noctua IE.
            </li>
            <li className="rounded-lg border border-slate-700 bg-obsidian-850/80 p-2.5">
              <strong className="text-cyan-electric">2. Sources ouvertes exclusives :</strong>{' '}
              L&apos;application agrège uniquement des flux médias publics, CERT-FR, GDELT et
              référentiels Sirene/INSEE. Elle n&apos;interroge aucun fichier interne police ou
              gendarmerie.
            </li>
            <li className="rounded-lg border border-slate-700 bg-obsidian-850/80 p-2.5">
              <strong className="text-cyan-electric">3. Confidentialité &amp; IA locale :</strong> Ne
              saisissez jamais d&apos;information confidentielle ou de signalement terrain sensible
              lorsque les API IA cloud sont actives. Basculez sur{' '}
              <strong>Ollama local (mode souverain hors-ligne)</strong> dans l&apos;onglet
              Configuration IA.
            </li>
            <li className="rounded-lg border border-slate-700 bg-obsidian-850/80 p-2.5">
              <strong className="text-cyan-electric">4. Vocabulaire prudent :</strong> Les
              rattachements affichés constituent des indicateurs factuels d&apos;aide à la décision
              à recouper systématiquement avant toute action opérationnelle.
            </li>
          </ul>
        </div>

        {/* Pied de fenêtre toujours visible (case à cocher + bouton Valider) */}
        <div className="shrink-0 space-y-3 border-t-2 border-slate-700 bg-obsidian-950/95 px-5 py-3.5">
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border-2 border-slate-500 bg-obsidian-800 p-3 hover:border-cyan-electric">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              className="h-5 w-5 shrink-0 accent-cyan-400"
            />
            <span className="text-xs sm:text-sm font-semibold text-white">
              J&apos;ai pris connaissance de cette charte et je m&apos;engage à utiliser Noctua IE
              exclusivement sur des personnes morales et des données compatibles avec le mode choisi.
            </span>
          </label>

          <div className="flex items-center justify-end">
            <button
              type="button"
              disabled={!checked}
              onClick={onAccept}
              className={`inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg border-2 px-6 py-2.5 text-sm font-extrabold transition-all ${
                checked
                  ? 'border-cyan-electric bg-cyan-500 text-slate-950 shadow-cyan-glow hover:bg-cyan-400 cursor-pointer'
                  : 'border-slate-600 bg-slate-800 text-slate-300 cursor-not-allowed opacity-75'
              }`}
            >
              <CheckSquare className="w-4 h-4" />
              Valider et ouvrir Noctua IE
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
