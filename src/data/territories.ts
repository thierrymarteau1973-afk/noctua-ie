export interface RegionMeta {
  code: string;
  name: string;
  center: [number, number];
  zoom: number;
  overseas?: boolean;
}

export interface DepartmentMeta {
  code: string;
  name: string;
  regionCode: string;
  center: [number, number];
  zoom: number;
  overseas?: boolean;
}

export const FRENCH_REGIONS: RegionMeta[] = [
  { code: 'ARA', name: 'Auvergne-Rhône-Alpes', center: [45.55, 4.6], zoom: 7 },
  { code: 'BFC', name: 'Bourgogne-Franche-Comté', center: [47.25, 4.9], zoom: 7 },
  { code: 'BRE', name: 'Bretagne', center: [48.18, -2.9], zoom: 8 },
  { code: 'CVL', name: 'Centre-Val de Loire', center: [47.55, 1.75], zoom: 7 },
  { code: 'COR', name: 'Corse', center: [42.15, 9.1], zoom: 8 },
  { code: 'GES', name: 'Grand Est', center: [48.7, 5.8], zoom: 7 },
  { code: 'HDF', name: 'Hauts-de-France', center: [49.95, 2.75], zoom: 7 },
  { code: 'IDF', name: 'Île-de-France', center: [48.75, 2.45], zoom: 9 },
  { code: 'NOR', name: 'Normandie', center: [49.15, 0.1], zoom: 7 },
  { code: 'NAQ', name: 'Nouvelle-Aquitaine', center: [45.1, 0.25], zoom: 7 },
  { code: 'OCC', name: 'Occitanie', center: [43.75, 2.15], zoom: 7 },
  { code: 'PDL', name: 'Pays de la Loire', center: [47.45, -0.8], zoom: 7 },
  { code: 'PAC', name: "Provence-Alpes-Côte d'Azur", center: [43.95, 6.0], zoom: 7 },
  { code: 'GUA', name: 'Guadeloupe (Outre-mer)', center: [16.25, -61.55], zoom: 9, overseas: true },
  { code: 'MTQ', name: 'Martinique (Outre-mer)', center: [14.64, -61.02], zoom: 10, overseas: true },
  { code: 'GUF', name: 'Guyane (Outre-mer)', center: [3.95, -53.1], zoom: 7, overseas: true },
  { code: 'REU', name: 'La Réunion (Outre-mer)', center: [-21.11, 55.53], zoom: 10, overseas: true },
  { code: 'MAY', name: 'Mayotte (Outre-mer)', center: [-12.82, 45.16], zoom: 10, overseas: true }
];

export const FRENCH_DEPARTMENTS: DepartmentMeta[] = [
  { code: '01', name: 'Ain', regionCode: 'ARA', center: [46.1, 5.35], zoom: 9 },
  { code: '02', name: 'Aisne', regionCode: 'HDF', center: [49.55, 3.55], zoom: 9 },
  { code: '03', name: 'Allier', regionCode: 'ARA', center: [46.39, 3.18], zoom: 9 },
  { code: '04', name: 'Alpes-de-Haute-Provence', regionCode: 'PAC', center: [44.1, 6.24], zoom: 9 },
  { code: '05', name: 'Hautes-Alpes', regionCode: 'PAC', center: [44.66, 6.26], zoom: 9 },
  { code: '06', name: 'Alpes-Maritimes', regionCode: 'PAC', center: [43.93, 7.11], zoom: 9 },
  { code: '07', name: 'Ardèche', regionCode: 'ARA', center: [44.75, 4.42], zoom: 9 },
  { code: '08', name: 'Ardennes', regionCode: 'GES', center: [49.61, 4.64], zoom: 9 },
  { code: '09', name: 'Ariège', regionCode: 'OCC', center: [42.94, 1.5], zoom: 9 },
  { code: '10', name: 'Aube', regionCode: 'GES', center: [48.3, 4.16], zoom: 9 },
  { code: '11', name: 'Aude', regionCode: 'OCC', center: [43.1, 2.41], zoom: 9 },
  { code: '12', name: 'Aveyron', regionCode: 'OCC', center: [44.28, 2.68], zoom: 9 },
  { code: '13', name: 'Bouches-du-Rhône', regionCode: 'PAC', center: [43.54, 5.08], zoom: 9 },
  { code: '14', name: 'Calvados', regionCode: 'NOR', center: [49.1, -0.36], zoom: 9 },
  { code: '15', name: 'Cantal', regionCode: 'ARA', center: [45.03, 2.67], zoom: 9 },
  { code: '16', name: 'Charente', regionCode: 'NAQ', center: [45.72, 0.2], zoom: 9 },
  { code: '17', name: 'Charente-Maritime', regionCode: 'NAQ', center: [45.78, -0.82], zoom: 9 },
  { code: '18', name: 'Cher', regionCode: 'CVL', center: [47.06, 2.5], zoom: 9 },
  { code: '19', name: 'Corrèze', regionCode: 'NAQ', center: [45.35, 1.87], zoom: 9 },
  { code: '2A', name: 'Corse-du-Sud', regionCode: 'COR', center: [41.86, 8.99], zoom: 9 },
  { code: '2B', name: 'Haute-Corse', regionCode: 'COR', center: [42.4, 9.21], zoom: 9 },
  { code: '21', name: "Côte-d'Or", regionCode: 'BFC', center: [47.42, 4.77], zoom: 9 },
  { code: '22', name: "Côtes-d'Armor", regionCode: 'BRE', center: [48.44, -2.86], zoom: 9 },
  { code: '23', name: 'Creuse', regionCode: 'NAQ', center: [46.09, 2.02], zoom: 9 },
  { code: '24', name: 'Dordogne', regionCode: 'NAQ', center: [45.1, 0.74], zoom: 9 },
  { code: '25', name: 'Doubs', regionCode: 'BFC', center: [47.16, 6.36], zoom: 9 },
  { code: '26', name: 'Drôme', regionCode: 'ARA', center: [44.68, 5.16], zoom: 9 },
  { code: '27', name: 'Eure', regionCode: 'NOR', center: [49.11, 0.99], zoom: 9 },
  { code: '28', name: 'Eure-et-Loir', regionCode: 'CVL', center: [48.39, 1.37], zoom: 9 },
  { code: '29', name: 'Finistère', regionCode: 'BRE', center: [48.26, -4.06], zoom: 9 },
  { code: '30', name: 'Gard', regionCode: 'OCC', center: [43.99, 4.18], zoom: 9 },
  { code: '31', name: 'Haute-Garonne', regionCode: 'OCC', center: [43.36, 1.17], zoom: 9 },
  { code: '32', name: 'Gers', regionCode: 'OCC', center: [43.69, 0.45], zoom: 9 },
  { code: '33', name: 'Gironde', regionCode: 'NAQ', center: [44.82, -0.57], zoom: 9 },
  { code: '34', name: 'Hérault', regionCode: 'OCC', center: [43.58, 3.37], zoom: 9 },
  { code: '35', name: 'Ille-et-Vilaine', regionCode: 'BRE', center: [48.15, -1.64], zoom: 9 },
  { code: '36', name: 'Indre', regionCode: 'CVL', center: [46.78, 1.57], zoom: 9 },
  { code: '37', name: 'Indre-et-Loire', regionCode: 'CVL', center: [47.26, 0.69], zoom: 9 },
  { code: '38', name: 'Isère', regionCode: 'ARA', center: [45.26, 5.57], zoom: 9 },
  { code: '39', name: 'Jura', regionCode: 'BFC', center: [46.73, 5.7], zoom: 9 },
  { code: '40', name: 'Landes', regionCode: 'NAQ', center: [43.96, -0.78], zoom: 9 },
  { code: '41', name: 'Loir-et-Cher', regionCode: 'CVL', center: [47.62, 1.43], zoom: 9 },
  { code: '42', name: 'Loire', regionCode: 'ARA', center: [45.73, 4.16], zoom: 9 },
  { code: '43', name: 'Haute-Loire', regionCode: 'ARA', center: [45.13, 3.8], zoom: 9 },
  { code: '44', name: 'Loire-Atlantique', regionCode: 'PDL', center: [47.36, -1.68], zoom: 9 },
  { code: '45', name: 'Loiret', regionCode: 'CVL', center: [47.91, 2.34], zoom: 9 },
  { code: '46', name: 'Lot', regionCode: 'OCC', center: [44.62, 1.6], zoom: 9 },
  { code: '47', name: 'Lot-et-Garonne', regionCode: 'NAQ', center: [44.36, 0.46], zoom: 9 },
  { code: '48', name: 'Lozère', regionCode: 'OCC', center: [44.52, 3.5], zoom: 9 },
  { code: '49', name: 'Maine-et-Loire', regionCode: 'PDL', center: [47.39, -0.56], zoom: 9 },
  { code: '50', name: 'Manche', regionCode: 'NOR', center: [49.08, -1.32], zoom: 9 },
  { code: '51', name: 'Marne', regionCode: 'GES', center: [48.95, 4.24], zoom: 9 },
  { code: '52', name: 'Haute-Marne', regionCode: 'GES', center: [48.11, 5.22], zoom: 9 },
  { code: '53', name: 'Mayenne', regionCode: 'PDL', center: [48.15, -0.66], zoom: 9 },
  { code: '54', name: 'Meurthe-et-Moselle', regionCode: 'GES', center: [48.79, 6.16], zoom: 9 },
  { code: '55', name: 'Meuse', regionCode: 'GES', center: [48.99, 5.38], zoom: 9 },
  { code: '56', name: 'Morbihan', regionCode: 'BRE', center: [47.85, -2.81], zoom: 9 },
  { code: '57', name: 'Moselle', regionCode: 'GES', center: [49.04, 6.66], zoom: 9 },
  { code: '58', name: 'Nièvre', regionCode: 'BFC', center: [47.11, 3.5], zoom: 9 },
  { code: '59', name: 'Nord', regionCode: 'HDF', center: [50.44, 3.22], zoom: 9 },
  { code: '60', name: 'Oise', regionCode: 'HDF', center: [49.41, 2.42], zoom: 9 },
  { code: '61', name: 'Orne', regionCode: 'NOR', center: [48.62, 0.13], zoom: 9 },
  { code: '62', name: 'Pas-de-Calais', regionCode: 'HDF', center: [50.49, 2.29], zoom: 9 },
  { code: '63', name: 'Puy-de-Dôme', regionCode: 'ARA', center: [45.73, 3.14], zoom: 9 },
  { code: '64', name: 'Pyrénées-Atlantiques', regionCode: 'NAQ', center: [43.26, -0.76], zoom: 9 },
  { code: '65', name: 'Hautes-Pyrénées', regionCode: 'OCC', center: [43.05, 0.16], zoom: 9 },
  { code: '66', name: 'Pyrénées-Orientales', regionCode: 'OCC', center: [42.6, 2.52], zoom: 9 },
  { code: '67', name: 'Bas-Rhin', regionCode: 'GES', center: [48.67, 7.55], zoom: 9 },
  { code: '68', name: 'Haut-Rhin', regionCode: 'GES', center: [47.86, 7.27], zoom: 9 },
  { code: '69', name: 'Rhône', regionCode: 'ARA', center: [45.87, 4.64], zoom: 9 },
  { code: '70', name: 'Haute-Saône', regionCode: 'BFC', center: [47.64, 6.08], zoom: 9 },
  { code: '71', name: 'Saône-et-Loire', regionCode: 'BFC', center: [46.64, 4.54], zoom: 9 },
  { code: '72', name: 'Sarthe', regionCode: 'PDL', center: [47.99, 0.22], zoom: 9 },
  { code: '73', name: 'Savoie', regionCode: 'ARA', center: [45.48, 6.44], zoom: 9 },
  { code: '74', name: 'Haute-Savoie', regionCode: 'ARA', center: [46.03, 6.43], zoom: 9 },
  { code: '75', name: 'Paris', regionCode: 'IDF', center: [48.8566, 2.3522], zoom: 11 },
  { code: '76', name: 'Seine-Maritime', regionCode: 'NOR', center: [49.65, 1.03], zoom: 9 },
  { code: '77', name: 'Seine-et-Marne', regionCode: 'IDF', center: [48.62, 2.93], zoom: 9 },
  { code: '78', name: 'Yvelines', regionCode: 'IDF', center: [48.81, 1.84], zoom: 10 },
  { code: '79', name: 'Deux-Sèvres', regionCode: 'NAQ', center: [46.55, -0.32], zoom: 9 },
  { code: '80', name: 'Somme', regionCode: 'HDF', center: [49.96, 2.28], zoom: 9 },
  { code: '81', name: 'Tarn', regionCode: 'OCC', center: [43.78, 2.2], zoom: 9 },
  { code: '82', name: 'Tarn-et-Garonne', regionCode: 'OCC', center: [44.08, 1.28], zoom: 9 },
  { code: '83', name: 'Var', regionCode: 'PAC', center: [43.44, 6.24], zoom: 9 },
  { code: '84', name: 'Vaucluse', regionCode: 'PAC', center: [44.0, 5.18], zoom: 9 },
  { code: '85', name: 'Vendée', regionCode: 'PDL', center: [46.67, -1.3], zoom: 9 },
  { code: '86', name: 'Vienne', regionCode: 'NAQ', center: [46.56, 0.46], zoom: 9 },
  { code: '87', name: 'Haute-Vienne', regionCode: 'NAQ', center: [45.89, 1.24], zoom: 9 },
  { code: '88', name: 'Vosges', regionCode: 'GES', center: [48.2, 6.38], zoom: 9 },
  { code: '89', name: 'Yonne', regionCode: 'BFC', center: [47.84, 3.56], zoom: 9 },
  { code: '90', name: 'Territoire de Belfort', regionCode: 'BFC', center: [47.63, 6.93], zoom: 10 },
  { code: '91', name: 'Essonne', regionCode: 'IDF', center: [48.52, 2.24], zoom: 10 },
  { code: '92', name: 'Hauts-de-Seine', regionCode: 'IDF', center: [48.84, 2.24], zoom: 11 },
  { code: '93', name: 'Seine-Saint-Denis', regionCode: 'IDF', center: [48.91, 2.48], zoom: 11 },
  { code: '94', name: 'Val-de-Marne', regionCode: 'IDF', center: [48.78, 2.47], zoom: 11 },
  { code: '95', name: "Val-d'Oise", regionCode: 'IDF', center: [49.08, 2.13], zoom: 10 },
  { code: '971', name: 'Guadeloupe', regionCode: 'GUA', center: [16.25, -61.55], zoom: 9, overseas: true },
  { code: '972', name: 'Martinique', regionCode: 'MTQ', center: [14.64, -61.02], zoom: 10, overseas: true },
  { code: '973', name: 'Guyane', regionCode: 'GUF', center: [3.95, -53.1], zoom: 7, overseas: true },
  { code: '974', name: 'La Réunion', regionCode: 'REU', center: [-21.11, 55.53], zoom: 10, overseas: true },
  { code: '976', name: 'Mayotte', regionCode: 'MAY', center: [-12.82, 45.16], zoom: 10, overseas: true }
];

export function getDepartmentByCode(code: string): DepartmentMeta | undefined {
  return FRENCH_DEPARTMENTS.find((d) => d.code === code);
}

export function getRegionByCode(code: string): RegionMeta | undefined {
  return FRENCH_REGIONS.find((r) => r.code === code);
}

export function getDepartmentsInRegion(regionCode: string): DepartmentMeta[] {
  return FRENCH_DEPARTMENTS.filter((d) => d.regionCode === regionCode);
}
