import { jsPDF } from 'jspdf';
import { CorrelationMatch, Dossier, Incident } from '../types';
import { buildDeterministicSynthesis } from './aiRelay';

export interface PdfReportOptions {
  dossier: Dossier;
  incidents: Incident[];
  matches: CorrelationMatch[];
  analystId: string;
  customSynthesis?: string;
}

function generateReportUid(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `NIE-${y}${m}${d}-${rand}`;
}

function formatDateTimeFr(date: Date): string {
  return date.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function exportDossierPdf(options: PdfReportOptions): string {
  const { dossier, incidents, matches, analystId, customSynthesis } = options;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;
  const reportUid = generateReportUid();
  const generatedAt = formatDateTimeFr(new Date());

  let y = 14;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 18) {
      doc.addPage();
      y = 18;
    }
  };

  const drawSectionTitle = (num: string, title: string) => {
    ensureSpace(14);
    doc.setFillColor(11, 22, 44);
    doc.roundedRect(margin, y, contentWidth, 8.5, 1.5, 1.5, 'F');
    doc.setDrawColor(0, 180, 216);
    doc.setLineWidth(0.4);
    doc.line(margin, y, margin, y + 8.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(240, 249, 255);
    doc.text(`${num}. ${title.toUpperCase()}`, margin + 3.5, y + 5.7);
    y += 11.5;
    doc.setTextColor(25, 35, 50);
  };

  // =========================================================================
  // 1. EN-TÊTE INSTITUTIONNEL NOCTUA IE
  // =========================================================================
  doc.setFillColor(7, 12, 24);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setDrawColor(0, 229, 255);
  doc.setLineWidth(0.8);
  doc.line(0, 34, pageWidth, 34);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(0, 229, 255);
  doc.text('NOCTUA IE', margin, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text('VEILLE ÉCONOMIQUE PRÉDICTIVE & CRIBLAGE SOURCES OUVERTES (OSINT)', margin, 18.5);

  // Mention obligatoire
  doc.setFillColor(153, 27, 27);
  doc.roundedRect(pageWidth - margin - 66, 7.5, 66, 7, 1.2, 1.2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(255, 255, 255);
  doc.text('AIDE À LA DÉCISION / USAGE RESTREINT', pageWidth - margin - 33, 12.1, {
    align: 'center'
  });

  // Métadonnées d'en-tête
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(226, 232, 240);
  doc.text(`N° unique : ${reportUid}`, margin, 26);
  doc.text(`Date / Heure : ${generatedAt}`, margin + 58, 26);
  doc.text(`Identifiant analyste : ${analystId || dossier.analystId}`, pageWidth - margin, 26, {
    align: 'right'
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(255, 255, 255);
  doc.text(`Dossier : ${dossier.name} (${dossier.reference})`, margin, 31.3);

  const hasDemoItems =
    incidents.some((i) => i.dataOrigin === 'DEMO_ILLUSTRATION') ||
    matches.some((m) => m.incident.dataOrigin === 'DEMO_ILLUSTRATION');

  y = 41;

  if (hasDemoItems) {
    doc.setFillColor(254, 243, 199);
    doc.setDrawColor(217, 119, 6);
    doc.setLineWidth(0.5);
    doc.roundedRect(margin, y, contentWidth, 10, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(146, 64, 14);
    doc.text(
      'SPÉCIMEN DE DÉMONSTRATION — CONTIENT DES FICHES ILLUSTRATIVES (NE PAS DIFFUSER EN OPÉRATION)',
      pageWidth / 2,
      y + 6.2,
      { align: 'center' }
    );
    y += 13;
  }

  // =========================================================================
  // 2. ENCART « MÉTHODOLOGIE »
  // =========================================================================
  drawSectionTitle('2', 'Méthodologie de veille et de criblage');

  const methLines = [
    `Périmètre géographique : ${dossier.territory.label} (Échelle : ${dossier.territory.level.toUpperCase()}).`,
    `Critères activés : Codes NAF [${dossier.criteria.nafPrefixes.join(', ') || 'Tous'}] | Modes opératoires [${dossier.criteria.modusOperandi.join(', ') || 'Multi-menaces'}] | Acteurs/indices [${dossier.criteria.suspectedActors.join(', ') || 'Non restreint'}].`,
    'Sources interrogées : Flux OSINT 4 niveaux (presse locale/régionale, nationale, économique/cyber spécialisée, CERT-FR, presse européenne & GDELT) + référentiel Sirene/INSEE. Aucun fichier interne police/gendarmerie interrogé.',
    'Échelle de rattachement : [RATTACHEMENT FORT] (>= 3 critères concordants) | [RATTACHEMENT PROBABLE] (2 critères) | [SIGNAL FAIBLE / À SURVEILLER] (1 critère).',
    'Garde-fous anti-hallucination appliqués : mode extractif strict (zéro invention IA), dédoublonnage strict (1 lien source libre vérifiable obligatoire), signalement des paywalls sans extrapolation, contrôle homonymie Sirene, distinction explicite entre faits OSINT réels et spécimens de démonstration, aucune donnée nominative de particulier.'
  ];

  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  const methWrapped = methLines.flatMap((line) => doc.splitTextToSize(`• ${line}`, contentWidth - 8));
  const methBoxHeight = methWrapped.length * 4.2 + 5;
  ensureSpace(methBoxHeight + 4);
  doc.roundedRect(margin, y, contentWidth, methBoxHeight, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(30, 41, 59);
  let my = y + 4.8;
  for (const line of methWrapped) {
    doc.text(line, margin + 4, my);
    my += 4.2;
  }
  y += methBoxHeight + 6;

  // =========================================================================
  // 3. FICHE D'IDENTITÉ SIRENE / INSEE
  // =========================================================================
  drawSectionTitle('3', "Fiche d'identité Sirene / INSEE des cibles du dossier");

  if (incidents.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.text('Aucun fait encore rattaché directement à ce dossier.', margin, y + 4);
    y += 10;
  } else {
    for (const inc of incidents) {
      ensureSpace(34);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(margin, y, contentWidth, 29, 1.2, 1.2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(15, 23, 42);
      doc.text(`${inc.targetCompany} — ${inc.sirene.denomination}`, margin + 3, y + 5.2);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(51, 65, 85);
      doc.text(
        `SIRET : ${inc.sirene.siret}   |   NAF / APE : ${inc.sirene.nafCode} (${inc.sirene.nafLabel})`,
        margin + 3,
        y + 10.2
      );
      doc.text(
        `Adresse : ${inc.sirene.adressePostale}   |   GPS : ${inc.location.lat.toFixed(4)}, ${inc.location.lng.toFixed(4)}`,
        margin + 3,
        y + 15.0
      );
      doc.text(
        `Contact public OSINT : ${inc.sirene.contactPublic}   |   Sensibilité : ${inc.sensitivityScore}/100 (${inc.sirene.filiereStrategique})`,
        margin + 3,
        y + 19.8
      );

      if (inc.sirene.homonymyWarning) {
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(180, 83, 9);
        doc.text(
          `[CIBLE SIRENE À CONFIRMER MANUELLEMENT] ${inc.sirene.homonymyNote ?? 'Homonymie détectée.'}`,
          margin + 3,
          y + 25.0
        );
      } else {
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(21, 128, 61);
        doc.text(
          `Contrôle homonymie Sirene : Concordance nom / commune / NAF validée (${inc.reliability}).`,
          margin + 3,
          y + 25.0
        );
      }

      y += 32;
    }
  }

  // =========================================================================
  // 4. AXES DE RAPPROCHEMENT CLASSÉS PAR CATÉGORIE ET PARAGRAPHE
  // =========================================================================
  drawSectionTitle('4', 'Axes de rapprochement classés par catégorie');

  const categories: Array<{ label: string; items: CorrelationMatch[] }> = [
    {
      label: '[RATTACHEMENT FORT] — 3 critères factuels ou plus',
      items: matches.filter((m) => m.strength === 'RATTACHEMENT FORT')
    },
    {
      label: '[RATTACHEMENT PROBABLE] — 2 critères factuels',
      items: matches.filter((m) => m.strength === 'RATTACHEMENT PROBABLE')
    },
    {
      label: '[SIGNAL FAIBLE / À SURVEILLER] — 1 critère factuel',
      items: matches.filter((m) => m.strength === 'SIGNAL FAIBLE / À SURVEILLER')
    }
  ];

  for (const cat of categories) {
    ensureSpace(14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(15, 23, 42);
    doc.text(`${cat.label} (${cat.items.length})`, margin, y + 4);
    y += 6.5;

    if (cat.items.length === 0) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text('Aucun fait recensé dans cette catégorie sur le corpus analysé.', margin + 3, y + 2);
      y += 6.5;
      continue;
    }

    for (const item of cat.items) {
      const para = `${item.incident.date} — ${item.incident.targetCompany} (${item.incident.location.departmentName}) [${item.incident.reliability}] : ${item.incident.title}. Critères relevés : ${item.reasons.join(' ; ')}.`;
      const wrapped = doc.splitTextToSize(para, contentWidth - 4);
      ensureSpace(wrapped.length * 4.2 + 4);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(30, 41, 59);
      doc.text(wrapped, margin + 3, y + 2.5);
      y += wrapped.length * 4.2 + 3.5;
    }
  }

  // =========================================================================
  // 5. SYNTHÈSE GLOBALE ARGUMENTÉE EN LITTÉRAL
  // =========================================================================
  drawSectionTitle('5', 'Synthèse globale argumentée (aide à la décision)');

  const synthesisText =
    customSynthesis?.trim() ||
    buildDeterministicSynthesis(dossier.name, matches) +
      (dossier.notes ? `\n\nNotes d'analyste : ${dossier.notes}` : '');

  const synthParagraphs = synthesisText.split('\n').filter((p) => p.trim().length > 0);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.4);
  doc.setTextColor(30, 41, 59);

  for (const p of synthParagraphs) {
    const wrapped = doc.splitTextToSize(p, contentWidth);
    ensureSpace(wrapped.length * 4.3 + 3);
    doc.text(wrapped, margin, y + 2.5);
    y += wrapped.length * 4.3 + 2.5;
  }
  y += 3;

  // =========================================================================
  // 6. ANNEXE DES SOURCES VÉRIFIÉES (LIEN ACTIF + MÉDIAS SECONDAIRES SANS LIEN)
  // =========================================================================
  drawSectionTitle('6', 'Annexe des sources vérifiées (Règle source libre prioritaire)');

  const uniqueSourcesMap = new Map<string, Incident>();
  for (const inc of incidents) uniqueSourcesMap.set(inc.id, inc);
  for (const m of matches) uniqueSourcesMap.set(m.incident.id, m.incident);
  const allReferenced = Array.from(uniqueSourcesMap.values());

  if (allReferenced.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.2);
    doc.text('Aucune source référencée.', margin, y + 4);
  } else {
    allReferenced.forEach((inc, idx) => {
      ensureSpace(16);
      const paywallTag = inc.primarySource.isPaywalled
        ? ' [Contenu partiel / Abonnement requis]'
        : '';
      const secondaryMention =
        inc.secondaryMedia.length > 0
          ? ` (information également reprise par ${inc.secondaryMedia.join(', ')})`
          : '';

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(15, 23, 42);
      const titleLine = `[${idx + 1}] ${inc.date} — ${inc.targetCompany} — ${inc.primarySource.mediaName}${paywallTag}`;
      doc.text(doc.splitTextToSize(titleLine, contentWidth), margin, y + 3);
      y += 4.6;

      // Lien hypertexte cliquable actif
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(3, 105, 161);
      doc.textWithLink(inc.primarySource.url, margin + 3, y + 2.5, { url: inc.primarySource.url });
      y += 4.4;

      if (secondaryMention) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(7.6);
        doc.setTextColor(100, 116, 139);
        const secLines = doc.splitTextToSize(secondaryMention.trim(), contentWidth - 3);
        doc.text(secLines, margin + 3, y + 2);
        y += secLines.length * 3.8 + 2;
      } else {
        y += 2;
      }
    });
  }

  // Pied de page paginé sur toutes les pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Noctua IE — Document ${reportUid} — Aide à la décision / Usage restreint (Sources ouvertes uniquement)`,
      margin,
      pageHeight - 7.5
    );
    doc.text(`Page ${p} / ${totalPages}`, pageWidth - margin, pageHeight - 7.5, { align: 'right' });
  }

  const safeName = dossier.reference.replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `${safeName}_${reportUid}.pdf`;
  doc.save(filename);
  return filename;
}
