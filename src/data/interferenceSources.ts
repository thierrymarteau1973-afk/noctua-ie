// Référentiel des pays, mouvances et moteurs de recherche OSINT (Google, Baidu, Yandex, DuckDuckGo, GDELT)

export interface InterferenceOption {
  id: string;
  group: 'Pays / Ingérences étatiques (hypothèses OSINT)' | 'Mouvances / Activisme / Cybercriminalité';
  label: string;
  matchKeywords: string[];
  googleQuery: string;
  yandexQuery: string; // Enrichi cyrillique / EN pour couverture Eurasie
  baiduQuery: string; // Enrichi chinois simplifié / EN pour couverture Asie
  gdeltQuery: string;
}

export const INTERFERENCE_OPTIONS: InterferenceOption[] = [
  {
    id: 'ALL',
    group: 'Pays / Ingérences étatiques (hypothèses OSINT)',
    label: 'Tous pays & mouvances (non filtré)',
    matchKeywords: [],
    googleQuery: '',
    yandexQuery: '',
    baiduQuery: '',
    gdeltQuery: '(cyberattack OR ransomware OR espionage OR sabotage OR drone)'
  },
  {
    id: 'russie',
    group: 'Pays / Ingérences étatiques (hypothèses OSINT)',
    label: 'Russie (ingérence, cyber / hybride)',
    matchKeywords: ['russie', 'russe', 'russia', 'kremlin', 'gru', 'sandworm', 'apt28', 'apt29', 'qilin', 'lockbit', 'europe de l\'est', 'hybride'],
    googleQuery: '(Russie OR Russia OR APT28 OR Sandworm OR "hybrid threat" OR ingérence)',
    yandexQuery: '(Россия OR кибератака OR саботаж OR промышленный шпионаж OR БПЛА OR Франция)',
    baiduQuery: '(俄罗斯 OR 网络攻击 OR 欧洲 工业 破坏)',
    gdeltQuery: '(Russia OR Russian OR APT28 OR Sandworm) (cyber OR sabotage OR drone OR espionage)'
  },
  {
    id: 'chine',
    group: 'Pays / Ingérences étatiques (hypothèses OSINT)',
    label: 'Chine (captation PI, IEF, cyber-espionnage)',
    matchKeywords: ['chine', 'chinois', 'china', 'asie de l\'est', 'apt41', 'apt31', 'volt typhoon', 'fonds', 'capitaux', 'ief', 'brevet'],
    googleQuery: '(Chine OR China OR APT31 OR APT41 OR "espionnage industriel" OR "rachat stratégique" OR IEF)',
    yandexQuery: '(China OR Китай OR "industrial espionage" OR "technology transfer" OR France)',
    baiduQuery: '(法国 航空 收购 OR 欧洲 工业 技术 合作 OR 半导体 投资)',
    gdeltQuery: '(China OR Chinese OR APT31 OR APT41) (espionage OR takeover OR semiconductor OR aerospace)'
  },
  {
    id: 'iran',
    group: 'Pays / Ingérences étatiques (hypothèses OSINT)',
    label: 'Iran (cyber-opérations, hacktivisme, sous-traitants)',
    matchKeywords: ['iran', 'iranien', 'apt33', 'apt34', 'apt35', 'muddywater', 'cyberav3ngers', 'moyen-orient'],
    googleQuery: '(Iran OR APT33 OR APT34 OR MuddyWater OR CyberAv3ngers OR SCADA OR OIV)',
    yandexQuery: '(Iran OR Иран OR кибератака OR SCADA OR инфраструктура)',
    baiduQuery: '(伊朗 OR 网络攻击 OR 基础设施)',
    gdeltQuery: '(Iran OR Iranian OR MuddyWater OR APT33) (cyberattack OR infrastructure OR energy)'
  },
  {
    id: 'coree_nord',
    group: 'Pays / Ingérences étatiques (hypothèses OSINT)',
    label: 'Corée du Nord (Lazarus, cyber-financement, défense)',
    matchKeywords: ['corée du nord', 'coree du nord', 'dprk', 'lazarus', 'kimsuky', 'andariel'],
    googleQuery: '("Corée du Nord" OR "North Korea" OR Lazarus OR Kimsuky OR aerospace OR defense)',
    yandexQuery: '(КНДР OR Lazarus OR Kimsuky OR кибератака)',
    baiduQuery: '(朝鲜 OR Lazarus OR 网络攻击)',
    gdeltQuery: '("North Korea" OR Lazarus OR Kimsuky) (cyber OR aerospace OR defense)'
  },
  {
    id: 'usa_extraterritorialite',
    group: 'Pays / Ingérences étatiques (hypothèses OSINT)',
    label: 'États-Unis (extraterritorialité, FCPA, captation économique)',
    matchKeywords: ['états-unis', 'etats-unis', 'usa', 'us', 'extraterritorialité', 'fcpa', 'itar', 'cloud act'],
    googleQuery: '("extraterritorialité" OR ITAR OR FCPA OR "Cloud Act" OR "rachat américain" OR souveraineté)',
    yandexQuery: '(USA OR ITAR OR FCPA OR "economic intelligence" OR France)',
    baiduQuery: '(美国 长臂管辖 OR 法国 企业 收购)',
    gdeltQuery: '(ITAR OR FCPA OR extraterritorial OR acquisition) (France OR Europe) (defense OR aerospace)'
  },
  {
    id: 'turquie_azerbaidjan',
    group: 'Pays / Ingérences étatiques (hypothèses OSINT)',
    label: 'Turquie / Azerbaïdjan (ingérence informationnelle & outre-mer)',
    matchKeywords: ['turquie', 'azerbaïdjan', 'azerbaidjan', 'bakou', 'outre-mer', 'ingérence'],
    googleQuery: '(Turquie OR Azerbaïdjan OR ingérence OR désinformation OR outre-mer OR industrie)',
    yandexQuery: '(Турция OR Азербайджан OR вмешательство OR Франция)',
    baiduQuery: '(土耳其 OR 阿塞拜疆 法国)',
    gdeltQuery: '(Azerbaijan OR Turkey) (interference OR disinformation) (France OR Europe)'
  },
  {
    id: 'ultra_gauche',
    group: 'Mouvances / Activisme / Cybercriminalité',
    label: 'Ultra-gauche (sabotage câbles, fibre, énergie, sites industriels)',
    matchKeywords: ['ultra-gauche', 'ultra gauche', 'sabotage', 'sectionnement', 'fibre optique', 'incendie volontaire', 'pylône', 'antenne', 'dégradation'],
    googleQuery: '("ultra-gauche" OR sabotage OR "sectionnement fibre" OR "incendie volontaire" OR pylône OR "zone industrielle")',
    yandexQuery: '(sabotage OR "fiber optic" OR "ultra-left" OR infrastructure OR France)',
    baiduQuery: '(法国 基础设施 破坏 OR 光缆 切断)',
    gdeltQuery: '(sabotage OR arson OR "fiber optic" OR "rail sabotage") (France OR Germany OR Belgium)'
  },
  {
    id: 'ultra_droite',
    group: 'Mouvances / Activisme / Cybercriminalité',
    label: 'Ultra-droite (actions violentes, menaces ciblées)',
    matchKeywords: ['ultra-droite', 'ultra droite', 'extrême droite', 'intimidation', 'menace'],
    googleQuery: '("ultra-droite" OR "action violente" OR menace OR sûreté OR entreprise OR France)',
    yandexQuery: '("far-right" OR extremism OR security OR France OR Europe)',
    baiduQuery: '(法国 极右翼 安全 事件)',
    gdeltQuery: '("far-right" OR "ultra-droite") (plot OR threat OR security) (France OR Europe)'
  },
  {
    id: 'eco_sabotage',
    group: 'Mouvances / Activisme / Cybercriminalité',
    label: 'Éco-sabotage / Activisme radical anti-industriel',
    matchKeywords: ['éco-sabotage', 'eco-sabotage', 'activisme', 'intrusion site', 'cimenterie', 'seveso', 'énergie', 'chimie', 'agroalimentaire'],
    googleQuery: '("éco-sabotage" OR "intrusion site industriel" OR Seveso OR dégradation OR cimenterie OR énergie)',
    yandexQuery: '(eco-sabotage OR "industrial site intrusion" OR energy OR France)',
    baiduQuery: '(欧洲 环保 破坏 工业 设施)',
    gdeltQuery: '(sabotage OR intrusion OR protest) (chemical OR energy OR factory OR cement) (France OR Europe)'
  },
  {
    id: 'cybercriminalite_rancongiciel',
    group: 'Mouvances / Activisme / Cybercriminalité',
    label: 'Cybercriminalité organisée / Rançongiciels (Qilin, LockBit, Akira...)',
    matchKeywords: ['rançongiciel', 'ransomware', 'qilin', 'lockbit', 'akira', 'blackbasta', 'cybercriminel', 'extorsion', 'vpn', 'cve'],
    googleQuery: '(rançongiciel OR ransomware OR Qilin OR LockBit OR Akira OR "site de fuite" OR CERT-FR)',
    yandexQuery: '(ransomware OR шифровальщик OR Qilin OR LockBit OR утечка)',
    baiduQuery: '(勒索软件 OR Qilin OR LockBit OR 欧洲 企业)',
    gdeltQuery: '(ransomware OR LockBit OR Qilin OR Akira) (France OR Europe OR aerospace OR hospital)'
  },
  {
    id: 'hacktivisme',
    group: 'Mouvances / Activisme / Cybercriminalité',
    label: 'Hacktivisme géopolitique (DDoS, défacement, fuites)',
    matchKeywords: ['hacktivisme', 'hacktivist', 'noname057', 'ddos', 'déni de service', 'revendication'],
    googleQuery: '(hacktivisme OR NoName057 OR DDoS OR "déni de service" OR infrastructure OR France)',
    yandexQuery: '(NoName057 OR DDoS OR хактивисты OR Франция OR Европа)',
    baiduQuery: '(黑客行动主义 OR DDoS OR 法国)',
    gdeltQuery: '(hacktivist OR NoName057 OR DDoS) (France OR Europe OR port OR government)'
  }
];

export interface SearchEngineLink {
  id: 'google' | 'yandex' | 'baidu' | 'duckduckgo' | 'gdelt';
  name: string;
  regionHint: string;
  url: string;
  queryPreview: string;
}

export function buildOsintSearchUrls(params: {
  keywords: string;
  interferenceId?: string;
  interferenceIds?: string[];
  extraTerms?: string[];
  territoryLabel: string;
  dateFrom?: string;
  dateTo?: string;
}): SearchEngineLink[] {
  const activeIds =
    params.interferenceIds && params.interferenceIds.length > 0
      ? params.interferenceIds
      : params.interferenceId && params.interferenceId !== 'ALL'
      ? [params.interferenceId]
      : [];

  const activeOpts = activeIds
    .map((id) => INTERFERENCE_OPTIONS.find((o) => o.id === id))
    .filter((o): o is InterferenceOption => Boolean(o && o.id !== 'ALL'));

  const extraStr = (params.extraTerms ?? []).filter(Boolean).join(' ');
  const baseTerms = [
    params.keywords.trim(),
    extraStr,
    params.territoryLabel === 'Union européenne (27 États)' ? 'Europe' : params.territoryLabel
  ]
    .filter(Boolean)
    .join(' ');

  const googleOptQuery = activeOpts.map((o) => o.googleQuery).filter(Boolean).join(' OR ');
  const yandexOptQuery = activeOpts.map((o) => o.yandexQuery).filter(Boolean).join(' OR ');
  const baiduOptQuery = activeOpts.map((o) => o.baiduQuery).filter(Boolean).join(' OR ');
  const gdeltOptQuery =
    activeOpts.length > 0
      ? activeOpts.map((o) => `(${o.gdeltQuery})`).join(' OR ')
      : INTERFERENCE_OPTIONS[0].gdeltQuery;

  const dateOpsGoogle = [
    params.dateFrom ? `after:${params.dateFrom}` : '',
    params.dateTo ? `before:${params.dateTo}` : ''
  ]
    .filter(Boolean)
    .join(' ');

  const googleQ = [baseTerms, googleOptQuery ? `(${googleOptQuery})` : '', dateOpsGoogle]
    .filter(Boolean)
    .join(' ')
    .trim();

  // Yandex date operator: date:YYYYMMDD..YYYYMMDD
  const yFrom = params.dateFrom ? params.dateFrom.replace(/-/g, '') : '';
  const yTo = params.dateTo ? params.dateTo.replace(/-/g, '') : '';
  const yDate = yFrom || yTo ? `date:${yFrom || '20240101'}..${yTo || '20261231'}` : '';
  const yandexQ = [params.keywords.trim(), extraStr, yandexOptQuery || baseTerms, yDate]
    .filter(Boolean)
    .join(' ')
    .trim();

  // Baidu time filter via gpc=stf (unix timestamps)
  const baiduQ = [params.keywords.trim(), extraStr, baiduOptQuery || baseTerms]
    .filter(Boolean)
    .join(' ')
    .trim();
  let baiduDateParam = '';
  if (params.dateFrom || params.dateTo) {
    const startSec = params.dateFrom
      ? Math.floor(new Date(`${params.dateFrom}T00:00:00Z`).getTime() / 1000)
      : Math.floor(Date.now() / 1000) - 90 * 86400;
    const endSec = params.dateTo
      ? Math.floor(new Date(`${params.dateTo}T23:59:59Z`).getTime() / 1000)
      : Math.floor(Date.now() / 1000);
    baiduDateParam = `&gpc=${encodeURIComponent(`stf=${startSec},${endSec}|stftype=2`)}`;
  }

  // DuckDuckGo date range df=YYYY-MM-DD..YYYY-MM-DD
  const ddgQ = [baseTerms, googleOptQuery ? `(${googleOptQuery})` : ''].filter(Boolean).join(' ').trim();
  const ddgDateParam =
    params.dateFrom && params.dateTo
      ? `&df=${encodeURIComponent(`${params.dateFrom}..${params.dateTo}`)}`
      : '';

  // GDELT 2.0 Web Explorer / API
  const gdeltQ = [params.keywords.trim(), extraStr, gdeltOptQuery].filter(Boolean).join(' ').trim();
  const gStart = params.dateFrom ? `${params.dateFrom.replace(/-/g, '')}000000` : '';
  const gEnd = params.dateTo ? `${params.dateTo.replace(/-/g, '')}235959` : '';
  const gdeltDateParams =
    gStart && gEnd ? `&startdatetime=${gStart}&enddatetime=${gEnd}` : '&timespan=30d';

  return [
    {
      id: 'google',
      name: 'Google OSINT',
      regionHint: 'Monde / FR / UE (opérateurs after:/before:)',
      url: `https://www.google.com/search?q=${encodeURIComponent(googleQ)}`,
      queryPreview: googleQ
    },
    {
      id: 'yandex',
      name: 'Yandex',
      regionHint: 'Russie / CEI / Europe de l’Est (cyrillique + date)',
      url: `https://yandex.com/search/?text=${encodeURIComponent(yandexQ)}`,
      queryPreview: yandexQ
    },
    {
      id: 'baidu',
      name: 'Baidu (百度)',
      regionHint: 'Chine / Asie (mots-clés CN + filtre temporel)',
      url: `https://www.baidu.com/s?wd=${encodeURIComponent(baiduQ)}${baiduDateParam}`,
      queryPreview: baiduQ
    },
    {
      id: 'duckduckgo',
      name: 'DuckDuckGo',
      regionHint: 'Recherche discrète sans traçage',
      url: `https://duckduckgo.com/?q=${encodeURIComponent(ddgQ)}${ddgDateParam}`,
      queryPreview: ddgQ
    },
    {
      id: 'gdelt',
      name: 'GDELT 2.0 Presse Mondiale',
      regionHint: 'Base mondiale médias multilingues (API ouverte)',
      url: `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(
        gdeltQ
      )}&mode=artlist&maxrecords=25&format=html${gdeltDateParams}`,
      queryPreview: gdeltQ
    }
  ];
}

export interface LiveGdeltArticle {
  title: string;
  url: string;
  domain: string;
  seendate: string;
  sourcecountry: string;
  language: string;
}

export async function fetchLiveGdeltArticles(params: {
  keywords: string;
  interferenceId?: string;
  interferenceIds?: string[];
  dateFrom?: string;
  dateTo?: string;
}): Promise<{ ok: boolean; articles: LiveGdeltArticle[]; message?: string }> {
  const activeIds =
    params.interferenceIds && params.interferenceIds.length > 0
      ? params.interferenceIds
      : params.interferenceId && params.interferenceId !== 'ALL'
      ? [params.interferenceId]
      : [];

  const activeOpts = activeIds
    .map((id) => INTERFERENCE_OPTIONS.find((o) => o.id === id))
    .filter((o): o is InterferenceOption => Boolean(o && o.id !== 'ALL'));

  const gdeltPart =
    activeOpts.length > 0
      ? activeOpts.map((o) => `(${o.gdeltQuery})`).join(' OR ')
      : INTERFERENCE_OPTIONS[0].gdeltQuery;

  const rawQuery = [params.keywords.trim(), gdeltPart].filter(Boolean).join(' ');
  const gStart = params.dateFrom ? `${params.dateFrom.replace(/-/g, '')}000000` : '';
  const gEnd = params.dateTo ? `${params.dateTo.replace(/-/g, '')}235959` : '';
  const datePart =
    gStart && gEnd ? `&startdatetime=${gStart}&enddatetime=${gEnd}` : '&timespan=30d';

  const url = `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(
    rawQuery
  )}&mode=artlist&maxrecords=8&format=json${datePart}`;

  try {
    const res = await fetch(url);
    if (!res.ok) {
      return { ok: false, articles: [], message: `GDELT a répondu HTTP ${res.status}` };
    }
    const data = await res.json();
    const list: LiveGdeltArticle[] = Array.isArray(data?.articles)
      ? data.articles.map((a: Record<string, string>) => ({
          title: a.title ?? 'Article sans titre',
          url: a.url ?? '#',
          domain: a.domain ?? 'source externe',
          seendate: a.seendate ?? '',
          sourcecountry: a.sourcecountry ?? 'International',
          language: a.language ?? ''
        }))
      : [];
    return {
      ok: true,
      articles: list,
      message:
        list.length === 0
          ? 'Aucun article GDELT trouvé sur cette fenêtre calendaire précise.'
          : undefined
    };
  } catch {
    return {
      ok: false,
      articles: [],
      message: 'API GDELT temporairement injoignable (utilisez les boutons Google / Yandex / Baidu ci-dessus).'
    };
  }
}
