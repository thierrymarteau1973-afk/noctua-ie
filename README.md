# Noctua IE — Veille Économique Prédictive & OSINT

Application web de bureau (PWA installable en un clic sur Windows via Chrome ou Edge) dédiée à la veille économique prédictive, au criblage multi-critères en sources ouvertes (OSINT) et à la protection des entreprises stratégiques françaises.

## Fonctionnalités clés

- **Déploiement sans installation technique** : 100 % côté client (React, TypeScript, Vite, Tailwind CSS, Leaflet) + workflows GitHub Actions gratuits (passe quotidienne RSS 4 niveaux + CERT-FR, passe hebdomadaire GDELT UE + Sirene/INSEE, publication GitHub Pages).
- **Focus cartographique avec mise en grisé** : sélecteur territorial permanent (101 départements français dont outre-mer, 18 régions, France entière, Union européenne) et signets enrichis (GPS précis, adresse Sirene, contact public OSINT, score de sensibilité).
- **Recherche & Criblage multi-critères** : fait recensé ou signalement libre à la volée, normalisation bilingue FR/EN, graphe de liens interactif, classement `[RATTACHEMENT FORT]` / `[RATTACHEMENT PROBABLE]` / `[SIGNAL FAIBLE / À SURVEILLER]`.
- **Dossiers, Alertes & Export PDF normé** : alertes automatiques dans le bandeau supérieur, partage de dossiers `.noctua.json` entre collègues, et rapport PDF normé en 6 sections prêt pour transmission police / gendarmerie / CECOP.
- **Relais IA gratuit 4 niveaux + Souveraineté locale** : Google AI Studio (Gemini) → Groq → OpenRouter / Mistral → Ollama local hors-ligne.

## Lancer en local

```bash
npm install
npm run dev
```

## Compiler pour la production

```bash
npm run build
npm run preview
```
