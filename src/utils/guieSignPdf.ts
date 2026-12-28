import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { Contract, GuieSignContractRecord, SchoolInfo } from '../types';
import { resolveMediaUrl } from '../services/offlineStorage';
import { resolveContractRenderedText } from '../services/store';

export const MANDATORY_CONSENT_TEXT =
  'Declaro que tive acesso ao conteúdo integral deste contrato, realizei sua leitura, compreendi suas condições e concordo livremente com todas as cláusulas, obrigações e disposições nele estabelecidas.';

export interface GeneratedPdfResult {
  blob: Blob;
  bytes: Uint8Array;
  base64: string;
  sha256: string;
  fileName: string;
}

export async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  if (!globalThis.crypto || !globalThis.crypto.subtle) {
    throw new Error('Web Crypto API (crypto.subtle) indisponível neste ambiente.');
  }
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes as unknown as BufferSource);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function uint8ToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function normalizeImageForPdf(dataUrl?: string): Promise<string | undefined> {
  if (!dataUrl || typeof dataUrl !== 'string') return undefined;
  let sourceUrl = dataUrl;
  if (sourceUrl.startsWith('offline-media://')) {
    try {
      sourceUrl = await resolveMediaUrl(sourceUrl);
    } catch {
      return undefined;
    }
  }
  if (!sourceUrl) return undefined;
  if (
    sourceUrl.startsWith('data:image/png') ||
    sourceUrl.startsWith('data:image/jpeg') ||
    sourceUrl.startsWith('data:image/jpg')
  ) {
    return sourceUrl;
  }
  if (typeof document === 'undefined') {
    return undefined;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 360;
        canvas.height = img.naturalHeight || 120;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(undefined);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(undefined);
      }
    };
    img.onerror = () => resolve(undefined);
    img.src = sourceUrl;
  });
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function extractReadableLinesFromHtml(html?: string): string[] {
  if (!html) return [];
  const normalized = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(div|p|h1|h2|h3|h4|li|tr)>/gi, '\n')
    .replace(/<\/(span)>/gi, ' ')
    .replace(/<[^>]+>/g, '');
  return decodeHtmlEntities(normalized)
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0);
}

export async function generateContractPdf(
  contract: Contract,
  schoolInfo: SchoolInfo,
  options?: {
    guieSignOverride?: Partial<GuieSignContractRecord>;
    clientSignatureOverride?: string;
    schoolSignatureOverride?: string;
    sellerSignatureOverride?: string;
    witnessSnapshotsOverride?: Contract['witnessSnapshots'];
  }
): Promise<GeneratedPdfResult> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 14;
  const maxWidth = pageWidth - margin * 2;
  let y = 16;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 16) {
      doc.addPage();
      y = 16;
    }
  };

  const addWrappedText = (
    text: string,
    opts?: { size?: number; bold?: boolean; color?: [number, number, number]; lineHeight?: number; spaceAfter?: number }
  ) => {
    const size = opts?.size ?? 9.2;
    const lh = opts?.lineHeight ?? 4.2;
    doc.setFont('helvetica', opts?.bold ? 'bold' : 'normal');
    const [r, g, b] = opts?.color ?? [30, 41, 59];
    doc.setTextColor(r, g, b);
    doc.setFontSize(size);
    const wrapped = doc.splitTextToSize(text, maxWidth) as string[];
    wrapped.forEach((line) => {
      ensureSpace(lh + 2);
      doc.text(line, margin, y);
      y += lh;
    });
    if (opts?.spaceAfter) y += opts.spaceAfter;
  };

  // Cabeçalho institucional com Logo da Contratada
  const schoolLogoImg = await normalizeImageForPdf(schoolInfo.logoUrl);
  doc.setFillColor(15, 23, 42);
  doc.rect(margin, y - 4, maxWidth, 23, 'F');
  let textStartX = margin + 4;
  if (schoolLogoImg) {
    try {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(margin + 3, y - 1.5, 18, 18, 2, 2, 'F');
      doc.addImage(schoolLogoImg, 'PNG', margin + 4, y - 0.5, 16, 16);
      textStartX = margin + 24;
    } catch {
      textStartX = margin + 4;
    }
  }
  doc.setTextColor(165, 180, 252);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text('CONTRATADA • INSTITUIÇÃO DE ENSINO', textStartX, y + 0.5);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(10.5);
  doc.text((schoolInfo.name || schoolInfo.razaoSocial || 'CONTRATO EDUCACIONAL').toUpperCase(), textStartX, y + 5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.text(`${schoolInfo.razaoSocial} • CNPJ: ${schoolInfo.cnpj}`, textStartX, y + 9.5);
  doc.text(
    `${schoolInfo.address || ''} — ${schoolInfo.city || ''}/${schoolInfo.state || ''}`,
    textStartX,
    y + 13.5
  );
  doc.text(
    `Tel: ${schoolInfo.phone || '-'} • E-mail: ${schoolInfo.email || '-'}`,
    textStartX,
    y + 17.3
  );
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.text(`CONTRATO Nº ${contract.contractNumber} (V${contract.documentVersion || 1})`, pageWidth - margin - 4, y + 5, {
    align: 'right',
  });
  doc.setFont('helvetica', 'normal');
  doc.text(`Status: ${contract.status}`, pageWidth - margin - 4, y + 10.5, { align: 'right' });
  y += 25;

  // Conteúdo integral extraído do renderedText (ou renderizado sob demanda do modelo oficial)
  const resolvedHtml = contract.renderedText || resolveContractRenderedText(contract);
  const lines = extractReadableLinesFromHtml(resolvedHtml);
  if (lines.length > 0) {
    lines.forEach((line) => {
      const isHeading =
        line === line.toUpperCase() &&
        line.length >= 5 &&
        line.length <= 75 &&
        !line.startsWith('(') &&
        !line.startsWith('CPF');
      if (isHeading) {
        ensureSpace(9);
        y += 1.5;
        doc.setFillColor(241, 245, 249);
        doc.rect(margin, y - 3.5, maxWidth, 5.8, 'F');
        addWrappedText(line, { size: 9.2, bold: true, color: [15, 23, 42], lineHeight: 4.5, spaceAfter: 1.5 });
      } else {
        addWrappedText(line, { size: 8.8, bold: false, color: [30, 41, 59], lineHeight: 4.0, spaceAfter: 1.0 });
      }
    });
  } else {
    addWrappedText(`Contratante: ${contract.responsibleName || contract.studentName} — CPF: ${contract.responsibleCpf || contract.studentCpf}`, {
      bold: true,
      spaceAfter: 2,
    });
    addWrappedText(`Aluno: ${contract.studentName} | Curso: ${contract.courseName} | Turma: ${contract.className}`, {
      spaceAfter: 2,
    });
    addWrappedText(
      `Valor Total: R$ ${contract.totalAmount.toFixed(2)} | ${contract.installments}x de R$ ${contract.installmentValue.toFixed(2)} | Início: ${contract.startDate} | Término: ${contract.endDate}`,
      { spaceAfter: 3 }
    );
  }

  // Bloco de Assinaturas
  ensureSpace(64);
  y += 4;
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y, pageWidth - margin, y);
  y += 5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('QUADRO OFICIAL DE ASSINATURAS E TESTEMUNHAS', margin, y);
  y += 5;

  const clientSig = await normalizeImageForPdf(options?.clientSignatureOverride || contract.signatureDataUrl);
  const schoolSig = await normalizeImageForPdf(options?.schoolSignatureOverride || contract.schoolSignatureDataUrl);
  const sellerSig = await normalizeImageForPdf(options?.sellerSignatureOverride || contract.sellerSignatureDataUrl);

  const colW = (maxWidth - 8) / 2;
  const drawSigBox = async (
    x: number,
    topY: number,
    label: string,
    signerName: string,
    docInfo: string,
    sigUrl?: string
  ) => {
    doc.setDrawColor(203, 213, 225);
    doc.rect(x, topY, colW, 26);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(label, x + 2.5, topY + 4);
    if (sigUrl) {
      try {
        doc.addImage(sigUrl, 'PNG', x + 4, topY + 5.5, colW - 8, 12);
      } catch {
        // fallback text if image invalid
      }
    } else {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.text('(Aguardando assinatura)', x + 4, topY + 13);
    }
    doc.setDrawColor(148, 163, 184);
    doc.line(x + 3, topY + 18.5, x + colW - 3, topY + 18.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(15, 23, 42);
    doc.text((signerName || 'Não informado').slice(0, 42), x + 3, topY + 21.8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(docInfo.slice(0, 46), x + 3, topY + 24.8);
  };

  await drawSigBox(
    margin,
    y,
    'CONTRATANTE / RESPONSÁVEL LEGAL',
    contract.signedByName || contract.responsibleName || contract.studentName,
    `CPF: ${contract.responsibleCpf || contract.studentCpf}`,
    clientSig
  );
  await drawSigBox(
    margin + colW + 8,
    y,
    'CONTRATADA (INSTITUIÇÃO DE ENSINO)',
    contract.schoolSignedByName || contract.schoolRepresentativeName || schoolInfo.directorName,
    `CNPJ: ${schoolInfo.cnpj}`,
    schoolSig
  );
  y += 29;

  if (contract.sellerName || sellerSig) {
    ensureSpace(30);
    await drawSigBox(
      margin,
      y,
      'CONSULTOR / VENDEDOR HABILITADO',
      contract.sellerName || 'Comercial',
      'Habilitado com assinatura registrada',
      sellerSig
    );
    y += 29;
  }

  const witnesses = (options?.witnessSnapshotsOverride || contract.witnessSnapshots || []).slice(0, 2);
  ensureSpace(32);
  for (let i = 0; i < 2; i++) {
    const w = witnesses[i];
    const wSig = w ? await normalizeImageForPdf(w.signatureDataUrl) : undefined;
    const wx = i === 0 ? margin : margin + colW + 8;
    await drawSigBox(
      wx,
      y,
      `TESTEMUNHA ${i + 1}`,
      w?.name || '__________________________________',
      `CPF: ${w?.cpf || '___.___.___-__'}`,
      wSig
    );
  }
  y += 29;

  // Card de Biometria (Impressão Digital estilo carteira de identidade) quando cadastrado
  const fpCard = contract.fingerprintCard || options?.guieSignOverride?.fingerprintCard || contract.guieSign?.fingerprintCard;
  if (fpCard && (fpCard.imageDataUrl || fpCard.templateHashSha256)) {
    ensureSpace(44);
    const fpImg = await normalizeImageForPdf(fpCard.imageDataUrl);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(148, 163, 184);
    doc.rect(margin, y, maxWidth, 38, 'FD');

    // Quadro da digital (padrão carteira de identidade)
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(100, 116, 139);
    doc.rect(margin + 3, y + 3, 25, 32, 'FD');
    if (fpImg) {
      try {
        doc.addImage(fpImg, 'PNG', margin + 4, y + 4, 23, 30);
      } catch {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(6.5);
        doc.setTextColor(148, 163, 184);
        doc.text('Imagem', margin + 15.5, y + 18, { align: 'center' });
        doc.text('indisponível', margin + 15.5, y + 21.5, { align: 'center' });
      }
    } else {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(6.5);
      doc.setTextColor(148, 163, 184);
      doc.text('Digital', margin + 15.5, y + 18, { align: 'center' });
      doc.text('registrada', margin + 15.5, y + 21.5, { align: 'center' });
    }

    const tx = margin + 32;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(15, 23, 42);
    doc.text('IDENTIFICAÇÃO BIOMÉTRICA — IMPRESSÃO DIGITAL (LGPD)', tx, y + 8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(51, 65, 85);
    doc.text(`Dedo registrado: ${fpCard.fingerLabel}`, tx, y + 13.5);
    doc.text(
      `Origem: ${
        fpCard.captureSource === 'leitor_usb'
          ? `Leitor Biométrico USB${fpCard.readerModel ? ` (${fpCard.readerModel})` : ''}`
          : fpCard.captureSource === 'passkey_dispositivo'
          ? 'Passkey do Dispositivo'
          : 'Imagem Importada'
      }`,
      tx,
      y + 18.2
    );
    doc.text(
      `Capturado em: ${new Date(fpCard.capturedAt).toLocaleString('pt-BR')}   |   Consentimento LGPD Art. 11: Confirmado`,
      tx,
      y + 22.9
    );
    doc.setFont('courier', 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(49, 46, 129);
    doc.text(`SHA-256 Digital: ${fpCard.templateHashSha256}`, tx, y + 28.2);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(6.3);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Registro biométrico vinculado ao contrato em conjunto com a assinatura manuscrita digital do titular/responsável.',
      tx,
      y + 33
    );
    y += 42;
  }

  // Registro GUIE SIGN embutido no PDF do contrato quando concluído
  const gs = options?.guieSignOverride || contract.guieSign;
  if (gs && (gs.verificationCode || gs.operationId)) {
    ensureSpace(26);
    doc.setFillColor(238, 242, 255);
    doc.setDrawColor(165, 180, 252);
    doc.rect(margin, y, maxWidth, 22, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(49, 46, 129);
    doc.text('VALIDAÇÃO ELETRÔNICA GUIE SIGN', margin + 3, y + 5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(30, 41, 59);
    doc.text(
      `Operação: ${gs.operationId || '-'} | Código: ${gs.verificationCode || '-'} | Método: ${(gs.method || 'tablet').toUpperCase()}`,
      margin + 3,
      y + 10
    );
    doc.text(
      `Concordância em: ${gs.consentAt ? new Date(gs.consentAt).toLocaleString('pt-BR') : '-'} | IP: ${gs.signerIp || '-'} | Concluído: ${gs.completedAt ? new Date(gs.completedAt).toLocaleString('pt-BR') : '-'}`,
      margin + 3,
      y + 14.5
    );
    doc.text(
      'Comprovação técnica privada gerada pelo GUIE SIGN (não substitui certificado ICP-Brasil quando legalmente exigido).',
      margin + 3,
      y + 19
    );
    y += 24;
  }

  // Termos Aditivos vinculados ao contrato (cada aditivo gera uma página adicional formal ao final do contrato)
  const activeAddendums = (contract.addendums || []).filter((a) => a.status !== 'Cancelado');
  for (let adIdx = 0; adIdx < activeAddendums.length; adIdx++) {
    const ad = activeAddendums[adIdx];
    doc.addPage();
    y = 14;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(79, 70, 229);
    doc.text(
      `PÁGINA ADICIONAL ${adIdx + 1}/${activeAddendums.length} — ANEXO INTEGRANTE DO CONTRATO Nº ${contract.contractNumber}`,
      margin,
      y
    );
    y += 3.5;

    doc.setFillColor(15, 23, 42);
    doc.rect(margin, y, maxWidth, 18, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text(ad.title || `TERMO ADITIVO ${ad.addendumNumber}`, margin + 4, y + 6.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(199, 210, 254);
    doc.text(
      `${ad.addendumNumber} • Motivo: ${ad.reason} • Vigência: ${ad.effectiveDate} • Status: ${ad.status}`,
      margin + 4,
      y + 13
    );
    y += 22;

    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(
      `CONTRATADA: ${schoolInfo.razaoSocial || schoolInfo.name} (CNPJ ${schoolInfo.cnpj || '—'})`,
      margin,
      y
    );
    y += 4;
    doc.text(
      `CONTRATANTE: ${contract.responsibleName || contract.studentName} (CPF ${contract.responsibleCpf || contract.studentCpf || '—'}) • ALUNO(A): ${contract.studentName}`,
      margin,
      y
    );
    y += 5;

    const adLines = extractReadableLinesFromHtml(ad.renderedHtml);
    adLines.forEach((line) => {
      addWrappedText(line, { size: 8.8, bold: false, color: [30, 41, 59], lineHeight: 4.1, spaceAfter: 1.2 });
    });

    ensureSpace(42);
    y += 4;
    const adCity = `${schoolInfo.city || 'Cidade'}${schoolInfo.state ? `/${schoolInfo.state}` : ''}`;
    const adDateStr = ad.effectiveDate
      ? new Date(`${ad.effectiveDate.split('T')[0]}T12:00:00`).toLocaleDateString('pt-BR', {
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        })
      : new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text(`${adCity}, ${adDateStr}.`, margin, y);
    y += 5;

    const adClientSig = await normalizeImageForPdf(ad.clientSignatureDataUrl);
    const adSchoolSig = await normalizeImageForPdf(ad.schoolSignatureDataUrl);
    await drawSigBox(
      margin,
      y,
      `CONTRATANTE (ADITIVO ${ad.addendumNumber})`,
      ad.clientSignedByName || contract.responsibleName || contract.studentName,
      `CPF: ${contract.responsibleCpf || contract.studentCpf}${ad.clientSignedAt ? ` • Assinado em ${new Date(ad.clientSignedAt).toLocaleDateString('pt-BR')}` : ''}`,
      adClientSig
    );
    await drawSigBox(
      margin + colW + 8,
      y,
      `CONTRATADA (ADITIVO ${ad.addendumNumber})`,
      ad.schoolSignedByName || contract.schoolRepresentativeName || schoolInfo.directorName,
      `CNPJ: ${schoolInfo.cnpj}${ad.schoolSignedAt ? ` • Assinado em ${new Date(ad.schoolSignedAt).toLocaleDateString('pt-BR')}` : ''}`,
      adSchoolSig
    );
    y += 28;
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.4);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Nota: Este Termo Aditivo integra o Contrato nº ${contract.contractNumber} mantendo inalteradas todas as demais cláusulas e assinaturas originais.`,
      margin,
      y
    );
  }

  const arrayBuffer = doc.output('arraybuffer');
  const bytes = new Uint8Array(arrayBuffer);
  const sha256 = await computeSha256Hex(bytes);
  const base64 = uint8ToBase64(bytes);
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const safeNum = (contract.contractNumber || 'contrato').replace(/[^a-zA-Z0-9_-]/g, '_');

  return {
    blob,
    bytes,
    base64,
    sha256,
    fileName: `Contrato_${safeNum}_${contract.status === 'Assinado' ? 'Assinado' : 'Documento'}.pdf`,
  };
}

export async function generateGuieSignCertificatePdf(
  contract: Contract,
  schoolInfo: SchoolInfo,
  guieSign: GuieSignContractRecord,
  verifyUrl: string
): Promise<GeneratedPdfResult> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const margin = 15;
  const pageWidth = 210;
  const maxWidth = pageWidth - margin * 2;
  let y = 16;

  // Header
  doc.setFillColor(15, 23, 42);
  doc.rect(margin, y - 4, maxWidth, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('CERTIFICADO DE COMPROVAÇÃO DE ASSINATURA ELETRÔNICA', margin + 5, y + 3);
  doc.setFontSize(9);
  doc.setTextColor(165, 180, 252);
  doc.text(`MÓDULO GUIE SIGN • ${schoolInfo.name || schoolInfo.razaoSocial}`, margin + 5, y + 9);
  doc.setTextColor(226, 232, 240);
  doc.setFontSize(8);
  doc.text(
    `Certificado Nº: ${guieSign.certificateNumber}   |   Código de Verificação: ${guieSign.verificationCode}`,
    margin + 5,
    y + 15
  );
  y += 28;

  const drawRow = (label: string, value: string) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(71, 85, 105);
    doc.text(label, margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    const wrapped = doc.splitTextToSize(value || '-', maxWidth - 48) as string[];
    wrapped.forEach((line, i) => {
      doc.text(line, margin + 48, y + i * 4.2);
    });
    y += Math.max(6, wrapped.length * 4.4);
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('1. IDENTIFICAÇÃO DO DOCUMENTO E DAS PARTES', margin, y);
  y += 5;
  drawRow('Contrato / Versão:', `${contract.contractNumber} (Versão ${guieSign.version || 1})`);
  drawRow('Instituição Contratada:', `${schoolInfo.razaoSocial} (CNPJ: ${schoolInfo.cnpj})`);
  drawRow('Aluno Vinculado:', `${contract.studentName} • ${contract.courseName} (${contract.className})`);
  drawRow('Contratante Signatário:', `${guieSign.signerName} • CPF: ${guieSign.signerCpf}`);
  drawRow('Contatos:', `${guieSign.signerPhone || '-'} • ${guieSign.signerEmail || '-'}`);
  y += 3;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('2. TRILHA TÉCNICA E EVIDÊNCIAS DA OPERAÇÃO', margin, y);
  y += 5;
  drawRow('ID da Operação:', guieSign.operationId);
  drawRow('Fluxo Utilizado:', guieSign.method === 'qrcode' ? 'Computador + QR Code no Celular' : 'Assinatura Direta em Tablet');
  drawRow('Concordância Expressa:', `Aceita em ${new Date(guieSign.consentAt).toLocaleString('pt-BR')}`);
  drawRow('Texto Declarado:', `"${guieSign.consentText}"`);
  drawRow(
    'Registro Fotográfico:',
    guieSign.photoCapturedAt
      ? `Selfie frontal capturada em ${new Date(guieSign.photoCapturedAt).toLocaleString('pt-BR')}`
      : `Exceção registrada: ${guieSign.photoFailureReason || 'Câmera indisponível'}`
  );
  drawRow(
    'Validação OTP:',
    guieSign.otpValidation?.valid
      ? `Validado via ${guieSign.otpValidation.channel} (${guieSign.otpValidation.destinationMasked || ''}) em ${guieSign.otpValidation.validatedAt ? new Date(guieSign.otpValidation.validatedAt).toLocaleString('pt-BR') : '-'}`
      : guieSign.otpValidation?.methodNote || 'Sem canal externo de OTP configurado no ambiente'
  );
  drawRow('Assinatura Manuscrita:', `Capturada em ${new Date(guieSign.signatureCapturedAt).toLocaleString('pt-BR')}`);
  drawRow('IP / Dispositivo:', `${guieSign.signerIp} — ${guieSign.signerDevice}`);
  drawRow('Conclusão da Operação:', new Date(guieSign.completedAt).toLocaleString('pt-BR'));
  const certFpCard = contract.fingerprintCard || guieSign.fingerprintCard;
  if (certFpCard?.templateHashSha256) {
    drawRow(
      'Biometria (Digital):',
      `${certFpCard.fingerLabel} — SHA-256: ${certFpCard.templateHashSha256.slice(0, 28)}...`
    );
  }
  y += 3;

  // Hash & Assinatura + QR Code lado a lado
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.rect(margin, y, maxWidth, 44, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(15, 23, 42);
  doc.text('3. INTEGRIDADE CRIPTOGRÁFICA (SHA-256 DO PDF FINAL) & AUTENTICAÇÃO', margin + 4, y + 6);
  doc.setFont('courier', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(30, 58, 138);
  const hashLines = doc.splitTextToSize(`SHA-256: ${guieSign.finalPdfHash}`, maxWidth - 46) as string[];
  hashLines.forEach((l, i) => doc.text(l, margin + 4, y + 12 + i * 4));

  const sigPng = await normalizeImageForPdf(contract.signatureDataUrl);
  if (sigPng) {
    try {
      doc.addImage(sigPng, 'PNG', margin + 4, y + 21, 62, 16);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(71, 85, 105);
      doc.text(`Assinatura de ${guieSign.signerName}`, margin + 4, y + 40);
    } catch {
      // ignore
    }
  }

  try {
    const qrDataUrl = await QRCode.toDataURL(verifyUrl, { width: 160, margin: 1 });
    doc.addImage(qrDataUrl, 'PNG', pageWidth - margin - 36, y + 7, 31, 31);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(15, 23, 42);
    doc.text('Verificar Autenticidade', pageWidth - margin - 20.5, y + 41, { align: 'center' });
  } catch {
    // ignore qr fallback
  }

  y += 49;

  // Nota técnica / jurídica transparente
  doc.setFillColor(254, 243, 199);
  doc.setDrawColor(245, 158, 11);
  doc.rect(margin, y, maxWidth, 20, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(146, 64, 14);
  doc.text('OBSERVAÇÃO TÉCNICA SOBRE VALIDADE JURÍDICA', margin + 3, y + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.1);
  const legalLines = doc.splitTextToSize(
    'Este certificado é uma comprovação técnica privada gerada pelo GUIE SIGN com registro de concordância, imagem facial (ou justificativa técnica), assinatura manuscrita, endereço IP, data/hora e resumo criptográfico SHA-256 do PDF final, nos termos de assinatura eletrônica avançada/privada. Não constitui certificado digital emitido pela cadeia ICP-Brasil.',
    maxWidth - 6
  ) as string[];
  legalLines.forEach((l, i) => doc.text(l, margin + 3, y + 10 + i * 3.5));

  const arrayBuffer = doc.output('arraybuffer');
  const bytes = new Uint8Array(arrayBuffer);
  const sha256 = await computeSha256Hex(bytes);
  const base64 = uint8ToBase64(bytes);
  const blob = new Blob([bytes], { type: 'application/pdf' });

  return {
    blob,
    bytes,
    base64,
    sha256,
    fileName: `Certificado_GUIE_SIGN_${guieSign.verificationCode}.pdf`,
  };
}

export function triggerBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
