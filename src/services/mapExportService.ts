import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { CustomMapTab, TerritorySelection } from '../types';
import { formatParisTime } from './customWatchService';

export interface MapExportOptions {
  element: HTMLElement;
  format: 'png' | 'pdf';
  tabTitle: string;
  territory: TerritorySelection;
  incidentCount: number;
  customTab?: CustomMapTab | null;
  windowBadge?: string;
}

function sanitizeFilename(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

/**
 * Capture la carte tactique (marqueurs, contours GeoJSON, repères enquêteur et légende)
 * et produit un export PNG haute définition ou PDF A4 paysage normé prêt pour transmission.
 */
export async function exportTacticalMap(options: MapExportOptions): Promise<void> {
  const { element, format, tabTitle, territory, incidentCount, customTab, windowBadge } = options;
  const nowIso = new Date().toISOString();
  const parisNow = formatParisTime(nowIso);
  const stamp = nowIso.slice(0, 16).replace(/[:T]/g, '-');
  const safeBase = `noctua-carte-${sanitizeFilename(tabTitle)}-${sanitizeFilename(
    territory.code
  )}-${stamp}`;

  // Capture haute résolution du conteneur cartographique
  const capturedCanvas = await html2canvas(element, {
    useCORS: true,
    allowTaint: false,
    backgroundColor: '#050a16',
    scale: 2,
    logging: false,
    ignoreElements: (el) => el.hasAttribute('data-export-ignore')
  });

  if (format === 'png') {
    // Compose une image finale propre avec bandeau titre + carte + légende complète
    const headerHeight = 88;
    const footerHeight = 96;
    const finalCanvas = document.createElement('canvas');
    finalCanvas.width = capturedCanvas.width;
    finalCanvas.height = capturedCanvas.height + headerHeight + footerHeight;
    const ctx = finalCanvas.getContext('2d');

    if (ctx) {
      // Fond sombre
      ctx.fillStyle = '#050a16';
      ctx.fillRect(0, 0, finalCanvas.width, finalCanvas.height);

      // En-tête institutionnel
      ctx.fillStyle = '#0b1528';
      ctx.fillRect(0, 0, finalCanvas.width, headerHeight);
      ctx.fillStyle = '#00e5ff';
      ctx.fillRect(0, headerHeight - 3, finalCanvas.width, 3);

      ctx.fillStyle = '#00e5ff';
      ctx.font = 'bold 26px "Segoe UI", Arial, sans-serif';
      ctx.fillText(`NOCTUA IE — CARTOGRAPHIE TACTIQUE · ${tabTitle.toUpperCase()}`, 28, 38);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 18px "Segoe UI", Arial, sans-serif';
      const subtitle = `Périmètre : ${territory.label} · ${incidentCount} signet(s) OSINT${
        customTab ? ` · ${customTab.pins.length} repère(s) enquêteur` : ''
      } · Exporté le ${parisNow} (FR)`;
      ctx.fillText(subtitle, 28, 70);

      // Image de la carte
      ctx.drawImage(capturedCanvas, 0, headerHeight);

      // Pied de carte avec légende synthétique lisible
      const fy = headerHeight + capturedCanvas.height;
      ctx.fillStyle = '#0b1528';
      ctx.fillRect(0, fy, finalCanvas.width, footerHeight);
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, fy, finalCanvas.width, 2);

      const legendItems: Array<{ color: string; label: string; diamond?: boolean }> = [
        { color: '#EF4444', label: 'Critique / URL veillée' },
        { color: '#F59E0B', label: 'Vigilance' },
        { color: '#10B981', label: 'Confirmé / Officiel' },
        { color: '#A78BFA', label: 'Blog IE spécialisé' },
        { color: '#E879F9', label: 'Revendication IE' }
      ];
      if (customTab) {
        legendItems.push({
          color: customTab.color,
          label: `Repère enquêteur (${customTab.name})`,
          diamond: true
        });
      }

      ctx.font = 'bold 17px "Segoe UI", Arial, sans-serif';
      let lx = 28;
      const ly = fy + 38;
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('LÉGENDE :', lx, ly);
      lx += 110;

      for (const item of legendItems) {
        ctx.fillStyle = item.color;
        if (item.diamond) {
          ctx.save();
          ctx.translate(lx + 8, ly - 6);
          ctx.rotate(Math.PI / 4);
          ctx.fillRect(-7, -7, 14, 14);
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(lx + 8, ly - 6, 8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(item.label, lx + 24, ly);
        lx += ctx.measureText(item.label).width + 52;
        if (lx > finalCanvas.width - 240) break;
      }

      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 15px "Segoe UI", Arial, sans-serif';
      ctx.fillText(
        windowBadge
          ? `Fenêtre active : ${windowBadge} · Document d'aide à la décision OSINT (personnes morales uniquement)`
          : "Document d'aide à la décision OSINT — Noctua IE (personnes morales uniquement)",
        28,
        fy + 74
      );
    }

    const dataUrl = finalCanvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${safeBase}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return;
  }

  // Export PDF A4 Paysage normé
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  // En-tête sombre institutionnel
  doc.setFillColor(7, 16, 32);
  doc.rect(0, 0, pageW, 22, 'F');
  doc.setDrawColor(0, 229, 255);
  doc.setLineWidth(0.7);
  doc.line(0, 22, pageW, 22);

  doc.setTextColor(0, 229, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(`NOCTUA IE — CARTOGRAPHIE TACTIQUE : ${tabTitle}`, 10, 10);

  doc.setTextColor(226, 232, 240);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `Périmètre : ${territory.label}  |  Signets OSINT : ${incidentCount}${
      customTab ? `  |  Repères enquêteur : ${customTab.pins.length}` : ''
    }  |  Exporté le ${parisNow} (heure de Paris)`,
    10,
    17
  );

  // Insertion de la carte centrée en respectant le ratio
  const imgData = capturedCanvas.toDataURL('image/png');
  const maxW = pageW - 20;
  const maxH = pageH - 62;
  const ratio = Math.min(maxW / capturedCanvas.width, maxH / capturedCanvas.height);
  const drawW = capturedCanvas.width * ratio;
  const drawH = capturedCanvas.height * ratio;
  const drawX = (pageW - drawW) / 2;
  const drawY = 26;

  doc.setDrawColor(51, 65, 85);
  doc.setLineWidth(0.4);
  doc.rect(drawX - 0.5, drawY - 0.5, drawW + 1, drawH + 1);
  doc.addImage(imgData, 'PNG', drawX, drawY, drawW, drawH);

  // Bloc Légende structuré sous la carte
  const legY = drawY + drawH + 5;
  doc.setFillColor(13, 22, 40);
  doc.roundedRect(10, legY, pageW - 20, 24, 2, 2, 'F');

  doc.setTextColor(0, 229, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('LÉGENDE CARTOGRAPHIQUE', 14, legY + 6);

  const pdfLegend: Array<{ rgb: [number, number, number]; text: string }> = [
    { rgb: [239, 68, 68], text: 'Critique / Source veillée (chiffre = sensibilité /100)' },
    { rgb: [245, 158, 11], text: 'Vigilance' },
    { rgb: [16, 185, 129], text: 'Confirmé / Officiel' },
    { rgb: [167, 139, 250], text: 'Blog IE spécialisé' },
    { rgb: [232, 121, 249], text: 'Revendication IE (cyber / site)' },
    { rgb: [0, 229, 255], text: 'Contour cyan = périmètre actif · Zone grisée = hors périmètre' }
  ];

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  pdfLegend.forEach((item, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const x = 14 + col * 92;
    const y = legY + 13 + row * 6;
    doc.setFillColor(item.rgb[0], item.rgb[1], item.rgb[2]);
    doc.circle(x + 1.5, y - 1, 1.5, 'F');
    doc.setTextColor(241, 245, 249);
    doc.text(item.text, x + 5, y);
  });

  // Page 2 optionnelle : inventaire détaillé des repères personnalisés de l'enquêteur
  if (customTab && customTab.pins.length > 0) {
    doc.addPage('a4', 'landscape');
    doc.setFillColor(7, 16, 32);
    doc.rect(0, 0, pageW, 18, 'F');
    doc.setTextColor(0, 229, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(`REPÈRES PERSONNALISÉS DE L'ENQUÊTEUR — ONGLET « ${customTab.name} »`, 10, 12);

    let y = 26;
    doc.setFontSize(9);
    for (const pin of customTab.pins) {
      if (y > pageH - 18) {
        doc.addPage('a4', 'landscape');
        y = 18;
      }
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.text(`• ${pin.title} [${pin.category}]`, 12, y);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text(
        `GPS : ${pin.lat.toFixed(5)}, ${pin.lng.toFixed(5)} · Ajouté le ${formatParisTime(
          pin.createdAt
        )}`,
        16,
        y + 4.5
      );
      if (pin.notes) {
        const lines = doc.splitTextToSize(pin.notes, pageW - 32);
        doc.setTextColor(30, 41, 59);
        doc.text(lines, 16, y + 9);
        y += 11 + lines.length * 4.2;
      } else {
        y += 11;
      }
    }
  }

  doc.save(`${safeBase}.pdf`);
}
