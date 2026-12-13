import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { jsPDF } from 'jspdf';
import { Colaborador, PontoRecord, SchoolInfo } from '../types';
import { resolveMediaUrl } from '../services/offlineStorage';
import {
  computeExpectedDailyWorkloadMinutes,
  extractLunchTimesFromPonto,
  formatMinutesHM,
  formatSignedMinutesHM,
} from './pontoUtils';

async function fetchUrlAsArrayBuffer(url: string): Promise<ArrayBuffer> {
  const resolved = await resolveMediaUrl(url);
  const target = resolved || url;
  if (!target) {
    throw new Error('URL do documento indisponível para leitura.');
  }
  const resp = await fetch(target);
  if (!resp.ok) {
    throw new Error(`Falha ao carregar o arquivo (${resp.status}).`);
  }
  return resp.arrayBuffer();
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const parts = dataUrl.split(',');
  const base64 = parts.length > 1 ? parts[1] : parts[0];
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function computeSha256Hex(buffer: ArrayBuffer | Uint8Array): Promise<string> {
  try {
    const view = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const copy = new Uint8Array(view.byteLength);
    copy.set(view);
    const hashBuffer = await crypto.subtle.digest('SHA-256', copy.buffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return `HASH-${Date.now().toString(16).toUpperCase()}`;
  }
}

function buildSignedPdfFileName(originalName: string): string {
  const cleaned = (originalName || 'documento').trim();
  const lastDot = cleaned.lastIndexOf('.');
  const base = lastDot > 0 ? cleaned.slice(0, lastDot) : cleaned;
  return `${base} - Assinado.pdf`;
}

/**
 * Estampa a assinatura manuscrita PNG + bloco de autenticação digital (nome, CPF, data/hora, SHA-256)
 * diretamente na última página de PDFs existentes (via pdf-lib, espelhando SignedDocumentService.java do pontoHM)
 * ou encapsula imagens (PNG/JPG) em um PDF assinado pronto para download/arquivo.
 */
export async function stampSignatureOnEmployeeDocument(params: {
  fileUrl: string;
  fileName: string;
  mimeType: string;
  signatureDataUrl: string;
  signerName: string;
  signerCpf?: string;
  schoolName?: string;
}): Promise<{
  signedBlob: Blob;
  signedFileName: string;
  signedAtIso: string;
  signatureHash: string;
}> {
  const signedAt = new Date();
  const signedAtIso = signedAt.toISOString();
  const signedAtDisplay = signedAt.toLocaleString('pt-BR');
  const signedFileName = buildSignedPdfFileName(params.fileName);

  const sourceBuf = await fetchUrlAsArrayBuffer(params.fileUrl);
  const sigBytes = dataUrlToUint8Array(params.signatureDataUrl);
  const isPdf =
    (params.mimeType || '').toLowerCase().includes('pdf') ||
    (params.fileName || '').toLowerCase().endsWith('.pdf');

  let finalBytes: Uint8Array;

  if (isPdf) {
    const pdfDoc = await PDFDocument.load(sourceBuf, { ignoreEncryption: true });
    const pages = pdfDoc.getPages();
    const targetPage = pages[pages.length - 1] || pdfDoc.addPage([595.28, 841.89]);
    const { width } = targetPage.getSize();
    const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const pngImage = await pdfDoc.embedPng(sigBytes);
    const boxWidth = Math.min(310, width - 64);
    const boxHeight = 86;
    const x = width - boxWidth - 32;
    const y = 28;

    // Caixa translúcida com borda discreta no rodapé da última página
    targetPage.drawRectangle({
      x,
      y,
      width: boxWidth,
      height: boxHeight,
      color: rgb(0.98, 0.99, 1),
      borderColor: rgb(0.24, 0.32, 0.65),
      borderWidth: 0.9,
      opacity: 0.94,
    });

    const sigMaxW = 140;
    const sigMaxH = 38;
    const ratio = Math.min(sigMaxW / Math.max(1, pngImage.width), sigMaxH / Math.max(1, pngImage.height));
    const drawW = pngImage.width * ratio;
    const drawH = pngImage.height * ratio;

    targetPage.drawImage(pngImage, {
      x: x + 12,
      y: y + boxHeight - drawH - 10,
      width: drawW,
      height: drawH,
    });

    const hashPreview = (await computeSha256Hex(sourceBuf)).slice(0, 18).toUpperCase();

    targetPage.drawText('ASSINATURA ELETRÔNICA DO COLABORADOR', {
      x: x + 12,
      y: y + 32,
      size: 6.5,
      font: helveticaBold,
      color: rgb(0.15, 0.25, 0.55),
    });

    const signerLine = `${params.signerName}${params.signerCpf ? ` • CPF ${params.signerCpf}` : ''}`;
    targetPage.drawText(signerLine.slice(0, 56), {
      x: x + 12,
      y: y + 22,
      size: 7.5,
      font: helveticaBold,
      color: rgb(0.08, 0.1, 0.16),
    });

    targetPage.drawText(`Assinado em ${signedAtDisplay} • ID ${hashPreview}`, {
      x: x + 12,
      y: y + 11,
      size: 6.5,
      font: helvetica,
      color: rgb(0.35, 0.4, 0.48),
    });

    finalBytes = await pdfDoc.save();
  } else {
    // Imagem (PNG/JPG/WEBP): encapsula em PDF A4 limpo com assinatura e dados de verificação
    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([595.28, 841.89]);
    const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    page.drawText(params.schoolName || 'Documento Institucional - RH', {
      x: 40,
      y: 800,
      size: 13,
      font: helveticaBold,
      color: rgb(0.1, 0.14, 0.24),
    });
    page.drawText(`Documento: ${params.fileName}`, {
      x: 40,
      y: 782,
      size: 9,
      font: helvetica,
      color: rgb(0.35, 0.4, 0.48),
    });

    const isPng =
      (params.mimeType || '').toLowerCase().includes('png') ||
      (params.fileName || '').toLowerCase().endsWith('.png');
    try {
      const embeddedImg = isPng
        ? await pdfDoc.embedPng(new Uint8Array(sourceBuf))
        : await pdfDoc.embedJpg(new Uint8Array(sourceBuf));
      const maxW = 515;
      const maxH = 560;
      const scale = Math.min(maxW / embeddedImg.width, maxH / embeddedImg.height, 1);
      const w = embeddedImg.width * scale;
      const h = embeddedImg.height * scale;
      page.drawImage(embeddedImg, {
        x: 40 + (maxW - w) / 2,
        y: 750 - h,
        width: w,
        height: h,
      });
    } catch {
      page.drawText('Arquivo anexado pelo RH convertido para validação digital.', {
        x: 40,
        y: 700,
        size: 10,
        font: helvetica,
        color: rgb(0.3, 0.35, 0.45),
      });
    }

    const pngSig = await pdfDoc.embedPng(sigBytes);
    const sigScale = Math.min(180 / Math.max(1, pngSig.width), 52 / Math.max(1, pngSig.height));
    page.drawRectangle({
      x: 40,
      y: 44,
      width: 515,
      height: 112,
      color: rgb(0.97, 0.98, 1),
      borderColor: rgb(0.24, 0.32, 0.65),
      borderWidth: 1,
    });
    page.drawImage(pngSig, {
      x: 56,
      y: 92,
      width: pngSig.width * sigScale,
      height: pngSig.height * sigScale,
    });
    page.drawText('ASSINATURA ELETRÔNICA DO COLABORADOR', {
      x: 56,
      y: 78,
      size: 8,
      font: helveticaBold,
      color: rgb(0.15, 0.25, 0.55),
    });
    page.drawText(`${params.signerName}${params.signerCpf ? ` • CPF ${params.signerCpf}` : ''}`, {
      x: 56,
      y: 65,
      size: 9.5,
      font: helveticaBold,
      color: rgb(0.08, 0.1, 0.16),
    });
    page.drawText(`Assinado em ${signedAtDisplay}`, {
      x: 56,
      y: 52,
      size: 8,
      font: helvetica,
      color: rgb(0.35, 0.4, 0.48),
    });

    finalBytes = await pdfDoc.save();
  }

  const signatureHash = await computeSha256Hex(finalBytes);
  const blobBuffer = new Uint8Array(finalBytes.byteLength);
  blobBuffer.set(finalBytes);
  const signedBlob = new Blob([blobBuffer.buffer], { type: 'application/pdf' });

  return {
    signedBlob,
    signedFileName,
    signedAtIso,
    signatureHash,
  };
}

/**
 * Gera o PDF oficial do Espelho de Ponto Mensal + Saldo de Banco de Horas
 * para impressão e arquivo do colaborador / RH.
 */
export function generateEspelhoPontoPdf(params: {
  schoolInfo: SchoolInfo;
  colaborador: Colaborador;
  pontos: PontoRecord[];
  monthRef: string; // YYYY-MM ou 'todos'
}): void {
  const { schoolInfo, colaborador, pontos, monthRef } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const filtered = pontos
    .filter((p) => p.colaboradorId === colaborador.id && (monthRef === 'todos' || p.date.startsWith(monthRef)))
    .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));

  const expectedDayMin = computeExpectedDailyWorkloadMinutes(colaborador);

  // Header
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 30, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('ESPELHO DE PONTO ELETRÔNICO & BANCO DE HORAS', 14, 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`${schoolInfo.name || 'Instituição de Ensino'}${schoolInfo.cnpj ? ` • CNPJ: ${schoolInfo.cnpj}` : ''}`, 14, 20);
  doc.text(`Período: ${monthRef === 'todos' ? 'Histórico Completo' : monthRef} • Emissão: ${new Date().toLocaleString('pt-BR')}`, 14, 25);

  // Dados do colaborador
  doc.setTextColor(15, 23, 42);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 35, 182, 24, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(colaborador.name, 18, 42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Cargo / Função: ${colaborador.jobTitle} • Regime: ${colaborador.contractType}`, 18, 48);
  doc.text(`CPF: ${colaborador.cpf || '—'} • Jornada Diária Esperada: ${formatMinutesHM(expectedDayMin)}`, 18, 54);

  let totalWorked = 0;
  let totalPeriodBalance = 0;

  const rows = filtered.map((p) => {
    const lunch = extractLunchTimesFromPonto(p);
    const worked = p.durationMinutes || 0;
    const expected = p.expectedWorkloadMinutes ?? expectedDayMin;
    const dayOvertime =
      p.status === 'em_andamento'
        ? 0
        : p.overtimeMinutes !== undefined
        ? p.overtimeMinutes
        : worked - expected;

    if (p.status !== 'em_andamento') {
      totalWorked += worked;
      totalPeriodBalance += dayOvertime;
    }

    return [
      new Date(p.date + 'T00:00:00').toLocaleDateString('pt-BR'),
      p.startTime || '--:--',
      lunch.lunchStart || '—',
      lunch.lunchEnd || '—',
      p.realEndTime || (p.status === 'em_andamento' ? 'Aberto' : '--:--'),
      p.status === 'em_andamento' ? 'Em aberto' : formatMinutesHM(worked),
      p.status === 'em_andamento' ? '—' : formatSignedMinutesHM(dayOvertime),
      p.locationName ? p.locationName.slice(0, 26) : 'Sede',
    ];
  });

  const colWidths = [21, 16, 19, 18, 16, 19, 21, 52]; // sum = 182mm
  const colHeaders = ['Data', 'Entrada', 'Inic. Alm.', 'Fim Alm.', 'Saida', 'Liquido', 'Saldo Dia', 'Local'];
  const startX = 14;
  let yPos = 64;

  const drawTableHeader = (y: number) => {
    doc.setFillColor(30, 41, 59);
    doc.rect(startX, y, 182, 7.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    let x = startX;
    colHeaders.forEach((header, idx) => {
      doc.text(header, x + 1.8, y + 5);
      x += colWidths[idx];
    });
    return y + 7.5;
  };

  yPos = drawTableHeader(yPos);

  const tableRows = rows.length > 0 ? rows : [['—', '—', '—', '—', '—', 'Sem registros', '—', '—']];
  tableRows.forEach((row, rIdx) => {
    if (yPos > 258) {
      doc.addPage();
      yPos = 16;
      yPos = drawTableHeader(yPos);
    }
    if (rIdx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(startX, yPos, 182, 6.8, 'F');
    }
    doc.setDrawColor(226, 232, 240);
    doc.line(startX, yPos + 6.8, startX + 182, yPos + 6.8);

    doc.setTextColor(30, 41, 59);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    let x = startX;
    row.forEach((cell, idx) => {
      const clipped = String(cell || '').slice(0, idx === 7 ? 28 : 14);
      doc.text(clipped, x + 1.8, yPos + 4.7);
      x += colWidths[idx];
    });
    yPos += 6.8;
  });

  if (yPos > 235) {
    doc.addPage();
    yPos = 18;
  }
  const finalY = yPos + 8;
  const hourBankTotal = colaborador.hourBankMinutes || 0;

  doc.setFillColor(238, 242, 255);
  doc.roundedRect(14, finalY, 182, 20, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  doc.text(`Total Trabalhado no Período: ${formatMinutesHM(totalWorked)}`, 18, finalY + 7);
  doc.text(`Saldo do Período: ${formatSignedMinutesHM(totalPeriodBalance)}`, 18, finalY + 14);
  doc.text(`Banco de Horas Acumulado Atual: ${formatSignedMinutesHM(hourBankTotal)}`, 110, finalY + 10.5);

  const sigY = Math.min(265, finalY + 40);
  doc.setDrawColor(100, 116, 139);
  doc.line(18, sigY, 92, sigY);
  doc.line(118, sigY, 192, sigY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(colaborador.name, 55, sigY + 5, { align: 'center' });
  doc.text(schoolInfo.directorName || 'Direção / RH', 155, sigY + 5, { align: 'center' });

  const safeName = (colaborador.name || 'colaborador').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`espelho_ponto_${safeName}_${monthRef}.pdf`);
}
