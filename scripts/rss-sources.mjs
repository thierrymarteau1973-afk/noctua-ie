// Référentiel étendu des 78 flux OSINT sur 4 niveaux + sources officielles (Agent Veilleur)
// Couvre toutes les régions métropolitaines, l'Outre-mer (DROM), la presse nationale, éco/cyber,
// les bulletins officiels (CERT-FR, ENISA, CISA, BODACC) et la presse européenne / frontalière.

export const RSS_SOURCES = [
  // =========================================================================
  // NIVEAU 1 — PRESSE DÉPARTEMENTALE, RÉGIONALE & OUTRE-MER (PQR / PQD / DROM)
  // =========================================================================
  // Nouvelle-Aquitaine & Occitanie
  { id: 'rss-sudouest', name: 'Sud Ouest', tier: 1, regionHint: 'Nouvelle-Aquitaine (64, 33, 40, 17...)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.sudouest.fr/essentiel/rss.xml', language: 'FR', paywalled: false },
  { id: 'rss-larepubliquedespyrenees', name: 'La République des Pyrénées', tier: 1, regionHint: 'Pyrénées-Atlantiques (64)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.larepubliquedespyrenees.fr/essentiel/rss.xml', language: 'FR', paywalled: true },
  { id: 'rss-charentelibre', name: 'Charente Libre', tier: 1, regionHint: 'Charente (16)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.charentelibre.fr/essentiel/rss.xml', language: 'FR', paywalled: true },
  { id: 'rss-lamontagne', name: 'La Montagne', tier: 1, regionHint: 'Auvergne / Limousin (63, 19, 23, 87)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.lamontagne.fr/rss', language: 'FR', paywalled: true },
  { id: 'rss-lepopulaire', name: 'Le Populaire du Centre', tier: 1, regionHint: 'Haute-Vienne (87)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.lepopulaire.fr/rss', language: 'FR', paywalled: true },
  { id: 'rss-ladepeche', name: 'La Dépêche du Midi', tier: 1, regionHint: 'Occitanie (31, 65, 81, 82, 46, 09)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.ladepeche.fr/rss.xml', language: 'FR', paywalled: false },
  { id: 'rss-midilibre', name: 'Midi Libre', tier: 1, regionHint: 'Occitanie Est (34, 30, 11, 12, 48)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.midilibre.fr/rss.xml', language: 'FR', paywalled: true },
  { id: 'rss-lindependant', name: "L'Indépendant", tier: 1, regionHint: 'Pyrénées-Orientales / Aude (66, 11)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.lindependant.fr/rss.xml', language: 'FR', paywalled: true },

  // Bretagne, Pays de la Loire & Normandie
  { id: 'rss-ouestfrance', name: 'Ouest-France', tier: 1, regionHint: 'Bretagne / PDL / Normandie', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.ouest-france.fr/rss/une', language: 'FR', paywalled: false },
  { id: 'rss-letelegramme', name: 'Le Télégramme', tier: 1, regionHint: 'Bretagne (29, 22, 56, 35)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.letelegramme.fr/rss.xml', language: 'FR', paywalled: true },
  { id: 'rss-presseocean', name: 'Presse Océan', tier: 1, regionHint: 'Loire-Atlantique (44)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.ouest-france.fr/pays-de-la-loire/nantes-44000/rss', language: 'FR', paywalled: false },
  { id: 'rss-courrierouest', name: "Le Courrier de l'Ouest", tier: 1, regionHint: 'Maine-et-Loire / Deux-Sèvres (49, 79)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.ouest-france.fr/pays-de-la-loire/angers-49000/rss', language: 'FR', paywalled: false },
  { id: 'rss-parisnormandie', name: 'Paris-Normandie', tier: 1, regionHint: 'Normandie (76, 27, 14, 50, 61)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.paris-normandie.fr/rss', language: 'FR', paywalled: true },
  { id: 'rss-lamanchelibre', name: 'La Manche Libre', tier: 1, regionHint: 'Manche / Calvados (50, 14)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.lamanchelibre.fr/rss', language: 'FR', paywalled: false },

  // Hauts-de-France & Grand Est
  { id: 'rss-lavoixdunord', name: 'La Voix du Nord', tier: 1, regionHint: 'Nord / Pas-de-Calais (59, 62)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.lavoixdunord.fr/rss', language: 'FR', paywalled: true },
  { id: 'rss-courrierpicard', name: 'Le Courrier Picard', tier: 1, regionHint: 'Somme / Oise / Aisne (80, 60, 02)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.courrier-picard.fr/rss', language: 'FR', paywalled: true },
  { id: 'rss-lunion', name: "L'Union", tier: 1, regionHint: 'Marne / Ardennes / Aisne (51, 08, 02)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.lunion.fr/rss', language: 'FR', paywalled: true },
  { id: 'rss-lestrepublicain', name: "L'Est Républicain", tier: 1, regionHint: 'Lorraine / Franche-Comté (54, 55, 25, 70, 90)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.estrepublicain.fr/rss', language: 'FR', paywalled: true },
  { id: 'rss-republicainlorrain', name: 'Le Républicain Lorrain', tier: 1, regionHint: 'Moselle (57)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.republicain-lorrain.fr/rss', language: 'FR', paywalled: true },
  { id: 'rss-dna', name: "Dernières Nouvelles d'Alsace (DNA)", tier: 1, regionHint: 'Bas-Rhin / Haut-Rhin (67, 68)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.dna.fr/rss', language: 'FR', paywalled: true },
  { id: 'rss-lalsace', name: "L'Alsace", tier: 1, regionHint: 'Haut-Rhin (68)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.lalsace.fr/rss', language: 'FR', paywalled: true },
  { id: 'rss-vosgesmatin', name: 'Vosges Matin', tier: 1, regionHint: 'Vosges (88)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.vosgesmatin.fr/rss', language: 'FR', paywalled: true },

  // Auvergne-Rhône-Alpes, BFC, PACA & Corse
  { id: 'rss-leprogres', name: 'Le Progrès', tier: 1, regionHint: 'Rhône / Loire / Ain / Jura (69, 42, 01, 39)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.leprogres.fr/rss', language: 'FR', paywalled: true },
  { id: 'rss-ledauphine', name: 'Le Dauphiné Libéré', tier: 1, regionHint: 'Isère / Savoies / Drôme / Ardèche / Vaucluse (38, 73, 74, 26, 07, 84)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.ledauphine.com/rss', language: 'FR', paywalled: true },
  { id: 'rss-bienpublic', name: 'Le Bien Public', tier: 1, regionHint: "Côte-d'Or (21)", tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.bienpublic.com/rss', language: 'FR', paywalled: true },
  { id: 'rss-jsl', name: 'Le Journal de Saône-et-Loire', tier: 1, regionHint: 'Saône-et-Loire (71)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.lejsl.com/rss', language: 'FR', paywalled: true },
  { id: 'rss-laprovence', name: 'La Provence', tier: 1, regionHint: 'Bouches-du-Rhône / Vaucluse / 04 (13, 84, 04)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.laprovence.com/rss', language: 'FR', paywalled: true },
  { id: 'rss-nicematin', name: 'Nice-Matin', tier: 1, regionHint: 'Alpes-Maritimes (06)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.nicematin.com/rss', language: 'FR', paywalled: true },
  { id: 'rss-varmatin', name: 'Var-Matin', tier: 1, regionHint: 'Var (83)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.varmatin.com/rss', language: 'FR', paywalled: true },
  { id: 'rss-corsematin', name: 'Corse-Matin', tier: 1, regionHint: 'Corse (2A, 2B)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.corsematin.com/rss', language: 'FR', paywalled: true },

  // Île-de-France & Centre-Val de Loire
  { id: 'rss-leparisien', name: 'Le Parisien', tier: 1, regionHint: 'Île-de-France & Oise (75, 77, 78, 91-95, 60)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://feeds.leparisien.fr/leparisien/rss/economie', language: 'FR', paywalled: true },
  { id: 'rss-lanouvellerepublique', name: 'La Nouvelle République', tier: 1, regionHint: 'Centre-Val de Loire / Poitou (37, 41, 36, 86, 79)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.lanouvellerepublique.fr/rss', language: 'FR', paywalled: false },
  { id: 'rss-larep', name: 'La République du Centre', tier: 1, regionHint: 'Loiret (45)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.larep.fr/rss', language: 'FR', paywalled: true },
  { id: 'rss-lechorepublicain', name: "L'Écho Républicain", tier: 1, regionHint: 'Eure-et-Loir (28)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.lechorepublicain.fr/rss', language: 'FR', paywalled: true },

  // Outre-mer (DROM 971, 972, 973, 974, 976) + Réseaux publics locaux
  { id: 'rss-outremer1ere', name: 'Outre-mer la 1ère', tier: 1, regionHint: 'Outre-mer (971, 972, 973, 974, 976)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://la1ere.francetvinfo.fr/rss', language: 'FR', paywalled: false },
  { id: 'rss-franceantilles-gua', name: 'France-Antilles Guadeloupe', tier: 1, regionHint: 'Guadeloupe (971)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.guadeloupe.franceantilles.fr/rss', language: 'FR', paywalled: true },
  { id: 'rss-franceantilles-mtq', name: 'France-Antilles Martinique', tier: 1, regionHint: 'Martinique (972)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.martinique.franceantilles.fr/rss', language: 'FR', paywalled: true },
  { id: 'rss-franceguyane', name: 'France-Guyane', tier: 1, regionHint: 'Guyane (973)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.franceguyane.fr/rss', language: 'FR', paywalled: true },
  { id: 'rss-imazpress', name: 'Imaz Press Réunion', tier: 1, regionHint: 'La Réunion (974)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://imazpress.com/rss', language: 'FR', paywalled: false },
  { id: 'rss-jdm-mayotte', name: 'Le Journal de Mayotte', tier: 1, regionHint: 'Mayotte (976)', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://lejournaldemayotte.yt/feed/', language: 'FR', paywalled: false },
  { id: 'rss-francebleu', name: 'ICI (France Bleu — Réseau local)', tier: 1, regionHint: '44 stations départementales', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://www.francebleu.fr/rss/a-la-une.xml', language: 'FR', paywalled: false },
  { id: 'rss-france3', name: 'France 3 Régions', tier: 1, regionHint: 'Toutes régions métropolitaines', tierLabel: 'Niveau 1 — Presse départementale, régionale & Outre-mer', url: 'https://france3-regions.francetvinfo.fr/rss', language: 'FR', paywalled: false },

  // =========================================================================
  // NIVEAU 2 — PRESSE NATIONALE GÉNÉRALISTE
  // =========================================================================
  { id: 'rss-lemonde', name: 'Le Monde', tier: 2, regionHint: 'National', tierLabel: 'Niveau 2 — Presse nationale généraliste', url: 'https://www.lemonde.fr/economie/rss_full.xml', language: 'FR', paywalled: true },
  { id: 'rss-lefigaro', name: 'Le Figaro', tier: 2, regionHint: 'National', tierLabel: 'Niveau 2 — Presse nationale généraliste', url: 'https://www.lefigaro.fr/rss/figaro_economie.xml', language: 'FR', paywalled: true },
  { id: 'rss-france24', name: 'France 24', tier: 2, regionHint: 'National / International', tierLabel: 'Niveau 2 — Presse nationale généraliste', url: 'https://www.france24.com/fr/economie/rss', language: 'FR', paywalled: false },
  { id: 'rss-rfi', name: 'RFI', tier: 2, regionHint: 'National / International', tierLabel: 'Niveau 2 — Presse nationale généraliste', url: 'https://www.rfi.fr/fr/economie/rss', language: 'FR', paywalled: false },
  { id: 'rss-liberation', name: 'Libération', tier: 2, regionHint: 'National', tierLabel: 'Niveau 2 — Presse nationale généraliste', url: 'https://www.liberation.fr/arc/outboundfeeds/rss-all/', language: 'FR', paywalled: true },
  { id: 'rss-franceinfo', name: 'Franceinfo Éco & Tech', tier: 2, regionHint: 'National', tierLabel: 'Niveau 2 — Presse nationale généraliste', url: 'https://www.francetvinfo.fr/economie.rss', language: 'FR', paywalled: false },
  { id: 'rss-lacroix', name: 'La Croix (Économie)', tier: 2, regionHint: 'National', tierLabel: 'Niveau 2 — Presse nationale généraliste', url: 'https://www.la-croix.com/RSS/UNIVERS_ECO', language: 'FR', paywalled: true },

  // =========================================================================
  // NIVEAU 3 — ÉCO, INDUSTRIE, CYBER SPÉCIALISÉE & BULLETINS OFFICIELS
  // =========================================================================
  { id: 'rss-certfr', name: 'CERT-FR / ANSSI (Alertes & Avis officiels)', tier: 3, regionHint: 'Officiel FR', tierLabel: 'Niveau 3 — Éco, industrie, cyber & officiels', url: 'https://www.cert.ssi.gouv.fr/feed/', language: 'FR', paywalled: false },
  { id: 'rss-enisa', name: 'ENISA (Agence cybersécurité UE)', tier: 3, regionHint: 'Officiel UE', tierLabel: 'Niveau 3 — Éco, industrie, cyber & officiels', url: 'https://www.enisa.europa.eu/news/enisa-news/RSS', language: 'EN', paywalled: false },
  { id: 'rss-cisa', name: 'CISA Alerts (Vulnérabilités KEV)', tier: 3, regionHint: 'Officiel US/INT', tierLabel: 'Niveau 3 — Éco, industrie, cyber & officiels', url: 'https://www.cisa.gov/cybersecurity-advisories/all.xml', language: 'EN', paywalled: false },
  { id: 'rss-bodacc', name: 'BODACC (API Annonces légales & Procédures)', tier: 3, regionHint: 'Officiel FR (DILA)', tierLabel: 'Niveau 3 — Éco, industrie, cyber & officiels', url: 'https://bodacc-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/annonces-commerciales/records?limit=20', language: 'FR', paywalled: false },
  { id: 'rss-lesechos', name: 'Les Échos (Industrie)', tier: 3, regionHint: 'Éco / Industrie', tierLabel: 'Niveau 3 — Éco, industrie, cyber & officiels', url: 'https://syndication.lesechos.fr/rss/rss_industrie.xml', language: 'FR', paywalled: true },
  { id: 'rss-latribune', name: 'La Tribune', tier: 3, regionHint: 'Éco / Défense', tierLabel: 'Niveau 3 — Éco, industrie, cyber & officiels', url: 'https://www.latribune.fr/rss/rubriques/entreprises-finance.html', language: 'FR', paywalled: true },
  { id: 'rss-usinenouvelle', name: "L'Usine Nouvelle", tier: 3, regionHint: 'Industrie / Filières', tierLabel: 'Niveau 3 — Éco, industrie, cyber & officiels', url: 'https://www.usinenouvelle.com/rss/', language: 'FR', paywalled: true },
  { id: 'rss-challenges', name: 'Challenges', tier: 3, regionHint: 'Éco / Entreprises', tierLabel: 'Niveau 3 — Éco, industrie, cyber & officiels', url: 'https://www.challenges.fr/entreprise/rss.xml', language: 'FR', paywalled: true },
  { id: 'rss-bfmbusiness', name: 'BFM Business', tier: 3, regionHint: 'Éco / Entreprises', tierLabel: 'Niveau 3 — Éco, industrie, cyber & officiels', url: 'https://www.bfmtv.com/rss/economie/', language: 'FR', paywalled: false },
  { id: 'rss-linforme', name: "L'Informé", tier: 3, regionHint: 'Enquêtes éco / IE', tierLabel: 'Niveau 3 — Éco, industrie, cyber & officiels', url: 'https://www.linforme.com/rss.xml', language: 'FR', paywalled: true },
  { id: 'rss-aircosmos', name: 'Air & Cosmos', tier: 3, regionHint: 'Aéronautique / Spatial / BITD', tierLabel: 'Niveau 3 — Éco, industrie, cyber & officiels', url: 'https://air-cosmos.com/rss', language: 'FR', paywalled: true },
  { id: 'rss-meretmarine', name: 'Mer et Marine', tier: 3, regionHint: 'Naval / Maritime / Défense', tierLabel: 'Niveau 3 — Éco, industrie, cyber & officiels', url: 'https://www.meretmarine.com/fr/rss', language: 'FR', paywalled: true },
  { id: 'rss-actuenv', name: 'Actu-Environnement (Seveso / Énergie)', tier: 3, regionHint: 'Industrie / Seveso / Énergie', tierLabel: 'Niveau 3 — Éco, industrie, cyber & officiels', url: 'https://www.actu-environnement.com/flux/rss/actualites.xml', language: 'FR', paywalled: false },
  { id: 'rss-lemagit', name: 'LeMagIT', tier: 3, regionHint: 'Cyber / SI', tierLabel: 'Niveau 3 — Éco, industrie, cyber & officiels', url: 'https://www.lemagit.fr/rss/ContentSyndication.xml', language: 'FR', paywalled: false },
  { id: 'rss-zataz', name: 'Zataz', tier: 3, regionHint: 'Cyber / Fuites FR', tierLabel: 'Niveau 3 — Éco, industrie, cyber & officiels', url: 'https://www.zataz.com/feed/', language: 'FR', paywalled: false },
  { id: 'rss-next', name: 'Next (ex-Next INpact)', tier: 3, regionHint: 'Numérique / Cyber / Droit', tierLabel: 'Niveau 3 — Éco, industrie, cyber & officiels', url: 'https://next.ink/feed/', language: 'FR', paywalled: false },
  { id: 'rss-thn', name: 'The Hacker News', tier: 3, regionHint: 'Cyber mondial', tierLabel: 'Niveau 3 — Éco, industrie, cyber & officiels', url: 'https://feeds.feedburner.com/TheHackersNews', language: 'EN', paywalled: false },
  { id: 'rss-bleeping', name: 'BleepingComputer', tier: 3, regionHint: 'Cyber / Rançongiciels', tierLabel: 'Niveau 3 — Éco, industrie, cyber & officiels', url: 'https://www.bleepingcomputer.com/feed/', language: 'EN', paywalled: false },

  // =========================================================================
  // NIVEAU 4 — PRESSE INTERNATIONALE, EUROPÉENNE & FRONTALIÈRE
  // =========================================================================
  { id: 'rss-reuters', name: 'Reuters (Business & Cyber)', tier: 4, regionHint: 'International', tierLabel: 'Niveau 4 — Internationale, UE & Frontaliers', url: 'https://news.google.com/rss/search?q=site:reuters.com+cyber+OR+defense+OR+aerospace&hl=en', language: 'EN', paywalled: false },
  { id: 'rss-politico', name: 'Politico Europe', tier: 4, regionHint: 'Union européenne', tierLabel: 'Niveau 4 — Internationale, UE & Frontaliers', url: 'https://www.politico.eu/feed/', language: 'EN', paywalled: false },
  { id: 'rss-euractiv', name: 'Euractiv', tier: 4, regionHint: 'Union européenne', tierLabel: 'Niveau 4 — Internationale, UE & Frontaliers', url: 'https://www.euractiv.com/feed/', language: 'EN', paywalled: false },
  { id: 'rss-euronews', name: 'Euronews (FR)', tier: 4, regionHint: 'Union européenne', tierLabel: 'Niveau 4 — Internationale, UE & Frontaliers', url: 'https://fr.euronews.com/rss', language: 'FR', paywalled: false },
  { id: 'rss-elpais', name: 'El País (Espagne)', tier: 4, regionHint: 'Espagne (Frontalier Sud-Ouest)', tierLabel: 'Niveau 4 — Internationale, UE & Frontaliers', url: 'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/economia/portada', language: 'ES', paywalled: false },
  { id: 'rss-lavanguardia', name: 'La Vanguardia (Espagne)', tier: 4, regionHint: 'Catalogne / Espagne', tierLabel: 'Niveau 4 — Internationale, UE & Frontaliers', url: 'https://www.lavanguardia.com/rss/economia.xml', language: 'ES', paywalled: false },
  { id: 'rss-corriere', name: 'Corriere della Sera (Italie)', tier: 4, regionHint: 'Italie (Frontalier Sud-Est)', tierLabel: 'Niveau 4 — Internationale, UE & Frontaliers', url: 'https://xml2.corriereobjects.it/rss/economia.xml', language: 'IT', paywalled: false },
  { id: 'rss-ansa', name: 'ANSA (Agence Italie)', tier: 4, regionHint: 'Italie', tierLabel: 'Niveau 4 — Internationale, UE & Frontaliers', url: 'https://www.ansa.it/sito/notizie/economia/economia_rss.xml', language: 'IT', paywalled: false },
  { id: 'rss-spiegel', name: 'Der Spiegel (Allemagne)', tier: 4, regionHint: 'Allemagne (Frontalier Est)', tierLabel: 'Niveau 4 — Internationale, UE & Frontaliers', url: 'https://www.spiegel.de/wirtschaft/index.rss', language: 'DE', paywalled: false },
  { id: 'rss-handelsblatt', name: 'Handelsblatt (Allemagne)', tier: 4, regionHint: 'Allemagne Éco / Industrie', tierLabel: 'Niveau 4 — Internationale, UE & Frontaliers', url: 'https://www.handelsblatt.com/contentexport/feed/wirtschaft', language: 'DE', paywalled: true },
  { id: 'rss-lesoir', name: 'Le Soir (Belgique)', tier: 4, regionHint: 'Belgique (Frontalier Nord)', tierLabel: 'Niveau 4 — Internationale, UE & Frontaliers', url: 'https://www.lesoir.be/rss2/2/cible_principale', language: 'FR', paywalled: true },
  { id: 'rss-rtbf', name: 'RTBF Info (Belgique)', tier: 4, regionHint: 'Belgique', tierLabel: 'Niveau 4 — Internationale, UE & Frontaliers', url: 'https://rss.rtbf.be/article/rss/highlight_rtbfinfo_info-accueil.xml', language: 'FR', paywalled: false },
  { id: 'rss-rts', name: 'RTS Info (Suisse)', tier: 4, regionHint: 'Suisse (Frontalier Est)', tierLabel: 'Niveau 4 — Internationale, UE & Frontaliers', url: 'https://www.rts.ch/info/economie/?format=rss/news', language: 'FR', paywalled: false },
  { id: 'rss-nos', name: 'NOS Nieuws (Pays-Bas)', tier: 4, regionHint: 'Pays-Bas / Benelux', tierLabel: 'Niveau 4 — Internationale, UE & Frontaliers', url: 'https://feeds.nos.nl/nosnieuwseconomie', language: 'NL', paywalled: false }
];

export const RELEVANT_KEYWORDS = [
  'cyberattaque', 'rançongiciel', 'rancongiciel', 'ransomware', 'cert-fr', 'intrusion',
  'espionnage', 'espionage', 'sabotage', 'drone', 'uav', 'survol', 'ingérence', 'ingerence',
  'sous-traitant', 'aéronautique', 'airbus', 'dassault', 'naval group', 'safran', 'thales',
  'oiv', 'seveso', 'exfiltration', 'supply chain', 'vulnérabilité', 'cve-', 'rachat hostile',
  'propriété intellectuelle', 'infrastructure critique', 'redressement judiciaire', 'liquidation',
  'ultra-gauche', 'ultra-droite', 'fibre optique', 'pylône', 'câble sous-marin', 'bodacc'
];
