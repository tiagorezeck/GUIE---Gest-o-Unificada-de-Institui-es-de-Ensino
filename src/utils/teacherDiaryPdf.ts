import { jsPDF } from 'jspdf';
import {
  AttendanceRecord,
  ClassItem,
  GradeRecord,
  LessonLog,
  PedagogicalOccurrence,
  SchoolInfo,
  Student,
  TeacherDiaryClosingDocument,
} from '../types';
import { resolveMediaUrl } from '../services/offlineStorage';
import { computeSha256Hex, triggerBlobDownload } from './guieSignPdf';
import { getGradeAssessmentEntries } from './gradingConfig';

export interface DiaryPdfPayload {
  schoolInfo: SchoolInfo;
  classItem: ClassItem;
  students: Student[];
  attendanceRecords: AttendanceRecord[];
  gradeRecords: GradeRecord[];
  lessonLogs: LessonLog[];
  occurrences: PedagogicalOccurrence[];
  periodLabel: string;
  startDate: string;
  endDate: string;
  teacherName: string;
  summaryObservations?: string;
  signatureDataUrl?: string;
  signatureSource?: 'cadastro' | 'manuscrita';
  signedBy?: string;
  signedAt?: string;
  closingDoc?: TeacherDiaryClosingDocument;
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
  if (typeof document === 'undefined') return undefined;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 420;
        canvas.height = img.naturalHeight || 140;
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

function fmtDate(iso?: string): string {
  if (!iso) return '-';
  const parts = iso.slice(0, 10).split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function safeFileSlug(val: string): string {
  return String(val || 'diario')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export async function generateTeacherDiaryPdf(
  payload: DiaryPdfPayload,
  options?: { autoDownload?: boolean }
): Promise<{ blob: Blob; sha256: string; fileName: string }> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 12;
  const maxWidth = pageWidth - margin * 2;
  let y = 14;

  const schoolName = payload.schoolInfo.name || payload.schoolInfo.razaoSocial || 'Instituição de Ensino';
  const schoolLogo = await normalizeImageForPdf(payload.schoolInfo.logoUrl);
  const sigImg = await normalizeImageForPdf(payload.signatureDataUrl);

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 16) {
      doc.addPage();
      y = 14;
    }
  };

  const addSectionTitle = (num: string, title: string) => {
    ensureSpace(12);
    y += 2;
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.rect(margin, y, maxWidth, 7, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(15, 23, 42);
    doc.text(`${num}. ${title.toUpperCase()}`, margin + 3, y + 4.8);
    y += 10;
  };

  const addWrappedLines = (
    text: string,
    x: number,
    width: number,
    opts?: { size?: number; bold?: boolean; color?: [number, number, number]; lineHeight?: number }
  ) => {
    const size = opts?.size ?? 8.2;
    const lh = opts?.lineHeight ?? 3.8;
    doc.setFont('helvetica', opts?.bold ? 'bold' : 'normal');
    const [r, g, b] = opts?.color ?? [30, 41, 59];
    doc.setTextColor(r, g, b);
    doc.setFontSize(size);
    const wrapped = doc.splitTextToSize(text || '-', width) as string[];
    wrapped.forEach((line) => {
      ensureSpace(lh + 2);
      doc.text(line, x, y);
      y += lh;
    });
  };

  // CABEÇALHO INSTITUCIONAL
  doc.setFillColor(15, 23, 42);
  doc.rect(margin, y - 3, maxWidth, 24, 'F');
  let headX = margin + 4;
  if (schoolLogo) {
    try {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(margin + 3, y - 0.5, 18, 18, 2, 2, 'F');
      doc.addImage(schoolLogo, 'PNG', margin + 4, y + 0.5, 16, 16);
      headX = margin + 24;
    } catch {
      headX = margin + 4;
    }
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(165, 180, 252);
  doc.text('DIÁRIO DE CLASSE • DOCUMENTO OFICIAL DE FECHAMENTO PEDAGÓGICO', headX, y + 1.5);
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  doc.text(schoolName.toUpperCase(), headX, y + 6.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(226, 232, 240);
  doc.text(
    `${payload.schoolInfo.razaoSocial || schoolName} • CNPJ: ${payload.schoolInfo.cnpj || '-'}`,
    headX,
    y + 11
  );
  doc.text(
    `${payload.schoolInfo.address || ''} ${payload.schoolInfo.city ? `— ${payload.schoolInfo.city}/${payload.schoolInfo.state || ''}` : ''}`,
    headX,
    y + 15
  );
  doc.text(`Emitido em ${new Date().toLocaleString('pt-BR')}`, pageWidth - margin - 3, y + 6.5, {
    align: 'right',
  });
  doc.text(
    payload.closingDoc ? 'STATUS: ASSINADO' : 'STATUS: PRÉVIA / ARQUIVO',
    pageWidth - margin - 3,
    y + 11.5,
    { align: 'right' }
  );
  y += 26;

  // QUADRO DE IDENTIFICAÇÃO DA TURMA E PERÍODO
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.rect(margin, y, maxWidth, 21, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text(`Turma: ${payload.classItem.name}`, margin + 3, y + 5.5);
  doc.text(`Curso: ${payload.classItem.courseName}`, margin + 68, y + 5.5);
  doc.text(`Período: ${payload.periodLabel}`, margin + 3, y + 10.5);
  doc.text(`Intervalo: ${fmtDate(payload.startDate)} a ${fmtDate(payload.endDate)}`, margin + 68, y + 10.5);
  doc.text(`Professor(a) Responsável: ${payload.teacherName}`, margin + 3, y + 15.5);
  doc.text(
    `Sala/Horário: ${payload.classItem.room || '-'} (${payload.classItem.scheduleTime || '-'})`,
    margin + 68,
    y + 15.5
  );
  y += 25;

  // Ordenar registros cronologicamente
  const sortedAttendance = [...payload.attendanceRecords].sort((a, b) => a.date.localeCompare(b.date));
  const sortedLogs = [...payload.lessonLogs].sort((a, b) => a.date.localeCompare(b.date));
  const sortedOccurrences = [...payload.occurrences].sort((a, b) => a.date.localeCompare(b.date));
  const sortedStudents = [...payload.students].sort((a, b) => a.name.localeCompare(b.name));

  // Estatísticas consolidadas
  let totalStudentPresences = 0;
  let totalStudentAbsences = 0;
  let totalStudentJustified = 0;
  let totalStudentEntries = 0;

  const studentStatsMap = new Map<
    string,
    { p: number; f: number; fj: number; total: number; freqPct: number; grades: GradeRecord[] }
  >();

  sortedStudents.forEach((st) => {
    let p = 0;
    let f = 0;
    let fj = 0;
    sortedAttendance.forEach((rec) => {
      const entry = rec.entries.find((e) => e.studentId === st.id);
      if (!entry) return;
      if (entry.status === 'P') p++;
      else if (entry.status === 'F') f++;
      else if (entry.status === 'FJ') fj++;
    });
    const total = p + f + fj;
    const freqPct = total > 0 ? Math.round(((p + fj) / total) * 100) : 100;
    totalStudentPresences += p;
    totalStudentAbsences += f;
    totalStudentJustified += fj;
    totalStudentEntries += total;

    const stGrades = payload.gradeRecords.filter((g) => g.studentId === st.id);
    studentStatsMap.set(st.id, { p, f, fj, total, freqPct, grades: stGrades });
  });

  const avgClassFreq =
    totalStudentEntries > 0
      ? Math.round(((totalStudentPresences + totalStudentJustified) / totalStudentEntries) * 100)
      : 100;

  // 1. RESUMO EXECUTIVO DO PERÍODO
  addSectionTitle('1', 'Resumo Executivo do Período');
  const boxW = (maxWidth - 9) / 4;
  const kpis = [
    { label: 'Alunos na Turma', val: String(sortedStudents.length) },
    { label: 'Chamadas / Aulas', val: `${sortedAttendance.length} / ${sortedLogs.length}` },
    { label: 'Frequência Média', val: `${avgClassFreq}%` },
    { label: 'Ocorrências / Faltas', val: `${sortedOccurrences.length} / ${totalStudentAbsences}` },
  ];
  ensureSpace(16);
  kpis.forEach((k, idx) => {
    const bx = margin + idx * (boxW + 3);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.rect(bx, y, boxW, 13, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(k.label, bx + 2.5, y + 4.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(k.val, bx + 2.5, y + 10.5);
  });
  y += 17;

  // 2. CONSOLIDADO DE FREQUÊNCIA E NOTAS POR ALUNO E MÓDULO
  addSectionTitle('2', 'Mapa Consolidado de Frequência, Módulos e Resultados');
  const drawConsolidatedHeader = () => {
    ensureSpace(10);
    doc.setFillColor(15, 23, 42);
    doc.rect(margin, y, maxWidth, 6.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(255, 255, 255);
    doc.text('ALUNO / STATUS', margin + 2, y + 4.4);
    doc.text('P', margin + 62, y + 4.4);
    doc.text('F', margin + 70, y + 4.4);
    doc.text('FJ', margin + 78, y + 4.4);
    doc.text('FREQ%', margin + 87, y + 4.4);
    doc.text('MÓDULOS, AVALIAÇÕES, MÉDIA E SITUAÇÃO', margin + 100, y + 4.4);
    y += 7;
  };

  drawConsolidatedHeader();

  if (sortedStudents.length === 0) {
    addWrappedLines('Nenhum aluno matriculado nesta turma.', margin + 2, maxWidth - 4);
  } else {
    sortedStudents.forEach((st, idx) => {
      const stats = studentStatsMap.get(st.id)!;
      const gradeLines =
        stats.grades.length > 0
          ? stats.grades.map((g) => {
              const assessmentSummary = getGradeAssessmentEntries(g)
                .map((av) => `${av.name} ${av.score.toFixed(1)}`)
                .join(' | ');
              return `${g.moduleName || 'Módulo Geral'}: ${assessmentSummary} | Média ${g.finalAverage.toFixed(1)} (${g.status})${
                g.teacherObservations ? ` — ${g.teacherObservations}` : ''
              }`;
            })
          : ['Sem notas lançadas para este aluno no período.'];

      const wrappedGrades: string[] = [];
      doc.setFontSize(7.1);
      gradeLines.forEach((gl) => {
        const split = doc.splitTextToSize(gl, maxWidth - 102) as string[];
        wrappedGrades.push(...split);
      });

      const rowH = Math.max(8, wrappedGrades.length * 3.5 + 3.5);
      if (y + rowH > pageHeight - 16) {
        doc.addPage();
        y = 14;
        drawConsolidatedHeader();
      }

      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, maxWidth, rowH, 'F');
      }
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y + rowH, margin + maxWidth, y + rowH);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(15, 23, 42);
      doc.text(`${idx + 1}. ${st.name}`.slice(0, 34), margin + 2, y + 4.2);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.6);
      doc.setTextColor(100, 116, 139);
      doc.text(st.status || 'Ativo', margin + 2, y + 7.2);

      doc.setFont('courier', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(21, 128, 61);
      doc.text(String(stats.p), margin + 62, y + 4.5);
      doc.setTextColor(190, 18, 60);
      doc.text(String(stats.f), margin + 70, y + 4.5);
      doc.setTextColor(180, 83, 9);
      doc.text(String(stats.fj), margin + 78, y + 4.5);
      doc.setTextColor(15, 23, 42);
      doc.text(`${stats.freqPct}%`, margin + 87, y + 4.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.1);
      doc.setTextColor(30, 41, 59);
      wrappedGrades.forEach((line, lIdx) => {
        doc.text(line, margin + 100, y + 4 + lIdx * 3.5);
      });

      y += rowH;
    });
  }
  y += 4;

  // 3. DETALHAMENTO DE FALTAS E JUSTIFICATIVAS DOS ALUNOS
  addSectionTitle('3', 'Registro de Faltas, Justificativas e Alterações de Chamada');
  const absenceEvents: Array<{
    date: string;
    studentName: string;
    status: 'F' | 'FJ';
    note: string;
    moduleName?: string;
    lessonJustification?: string;
  }> = [];

  sortedAttendance.forEach((rec) => {
    rec.entries.forEach((entry) => {
      if (entry.status === 'F' || entry.status === 'FJ' || (entry.notes && entry.notes.trim())) {
        absenceEvents.push({
          date: rec.date,
          studentName: entry.studentName,
          status: entry.status === 'FJ' ? 'FJ' : 'F',
          note: entry.notes || '',
          moduleName: rec.moduleName,
          lessonJustification: rec.lessonJustification,
        });
      }
    });
  });

  if (absenceEvents.length === 0) {
    addWrappedLines(
      'Nenhuma falta ou observação individual de chamada registrada no período selecionado.',
      margin + 2,
      maxWidth - 4,
      { color: [100, 116, 139] }
    );
    y += 2;
  } else {
    absenceEvents.forEach((ev) => {
      const desc = `${fmtDate(ev.date)} — ${ev.studentName} [${
        ev.status === 'FJ' ? 'Falta Justificada (FJ)' : 'Falta (F)'
      }]${ev.moduleName ? ` • Módulo: ${ev.moduleName}` : ''} | Justificativa: ${
        ev.note || 'Sem justificativa informada'
      }${ev.lessonJustification ? ` (Obs. Aula: ${ev.lessonJustification})` : ''}`;
      addWrappedLines(desc, margin + 2, maxWidth - 4, { size: 7.6, lineHeight: 3.7 });
      y += 0.8;
    });
  }

  // 4. DIÁRIO DE AULAS MINISTRADAS & JUSTIFICATIVAS DE AULA
  addSectionTitle('4', 'Conteúdo Ministrado, Módulos e Justificativas das Aulas');
  if (sortedLogs.length === 0) {
    addWrappedLines('Nenhum registro de aula ministrada lançado neste período.', margin + 2, maxWidth - 4, {
      color: [100, 116, 139],
    });
    y += 2;
  } else {
    sortedLogs.forEach((log) => {
      ensureSpace(15);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text(
        `${fmtDate(log.date)} • ${log.topic}${log.moduleName ? ` [${log.moduleName}]` : ''}`,
        margin + 2,
        y
      );
      y += 4;
      if (log.summary) {
        addWrappedLines(`Resumo: ${log.summary}`, margin + 4, maxWidth - 6, { size: 7.6, lineHeight: 3.6 });
      }
      if (log.justification) {
        addWrappedLines(`Justificativa / Ocorrência da Aula: ${log.justification}`, margin + 4, maxWidth - 6, {
          size: 7.6,
          bold: true,
          color: [146, 64, 14],
          lineHeight: 3.6,
        });
      }
      if (log.homework) {
        addWrappedLines(`Tarefa / Atividade: ${log.homework}`, margin + 4, maxWidth - 6, {
          size: 7.4,
          color: [71, 85, 105],
          lineHeight: 3.5,
        });
      }
      doc.setDrawColor(226, 232, 240);
      doc.line(margin + 2, y + 0.5, pageWidth - margin - 2, y + 0.5);
      y += 3;
    });
  }

  // 5. OCORRÊNCIAS PEDAGÓGICAS, COMPORTAMENTAIS E DISCIPLINARES
  addSectionTitle('5', 'Ocorrências Pedagógicas, Comportamentais e Disciplinares');
  if (sortedOccurrences.length === 0) {
    addWrappedLines(
      'Nenhuma ocorrência pedagógica ou disciplinar registrada para esta turma no período.',
      margin + 2,
      maxWidth - 4,
      { color: [100, 116, 139] }
    );
    y += 2;
  } else {
    sortedOccurrences.forEach((occ) => {
      ensureSpace(14);
      const header = `${fmtDate(occ.date)} • ${occ.studentName} • [${occ.category || 'Pedagógica'} / ${
        occ.type
      } / Gravidade: ${occ.severity}] — ${occ.title}`;
      addWrappedLines(header, margin + 2, maxWidth - 4, {
        size: 7.8,
        bold: true,
        color: occ.severity === 'alta' ? [190, 18, 60] : [15, 23, 42],
        lineHeight: 3.7,
      });
      addWrappedLines(
        `${occ.description} (Registrado por: ${occ.registeredBy}${
          occ.showInParentsPortalAndHistory ? ' • Visível aos Pais/Aluno' : ''
        })`,
        margin + 4,
        maxWidth - 6,
        { size: 7.5, color: [51, 65, 85], lineHeight: 3.6 }
      );
      y += 1.5;
    });
  }

  // 6. PARECER FINAL DE FECHAMENTO E ASSINATURAS
  addSectionTitle('6', 'Parecer de Fechamento & Assinatura do Professor');
  if (payload.summaryObservations && payload.summaryObservations.trim()) {
    addWrappedLines(payload.summaryObservations.trim(), margin + 2, maxWidth - 4, {
      size: 8.1,
      lineHeight: 4,
    });
    y += 3;
  } else {
    addWrappedLines(
      'Declaro que os registros de frequência, justificativas de aulas, notas por módulo e ocorrências pedagógicas deste período foram conferidos e validados para entrega institucional e arquivamento.',
      margin + 2,
      maxWidth - 4,
      { size: 7.8, color: [71, 85, 105], lineHeight: 3.8 }
    );
    y += 3;
  }

  ensureSpace(44);
  const sigColW = (maxWidth - 8) / 2;

  // Caixa 1: Assinatura do Professor
  doc.setDrawColor(148, 163, 184);
  doc.rect(margin, y, sigColW, 34);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(71, 85, 105);
  doc.text('PROFESSOR(A) RESPONSÁVEL', margin + 3, y + 4.5);

  if (sigImg) {
    try {
      doc.addImage(sigImg, 'PNG', margin + 6, y + 6, sigColW - 12, 15);
    } catch {
      // fallback text below
    }
  } else {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.2);
    doc.setTextColor(148, 163, 184);
    doc.text('(Documento ainda não assinado digitalmente)', margin + 4, y + 15);
  }
  doc.line(margin + 4, y + 22.5, margin + sigColW - 4, y + 22.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(15, 23, 42);
  doc.text((payload.signedBy || payload.teacherName || 'Professor').slice(0, 40), margin + 4, y + 26.2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(100, 116, 139);
  const methodLabel =
    payload.signatureSource === 'cadastro'
      ? 'Assinatura vinculada ao cadastro'
      : payload.signatureSource === 'manuscrita'
      ? 'Assinatura manuscrita em tela'
      : 'Assinatura física / pendente';
  const signedDateLabel = payload.signedAt ? ` em ${new Date(payload.signedAt).toLocaleString('pt-BR')}` : '';
  doc.text(`${methodLabel}${signedDateLabel}`.slice(0, 52), margin + 4, y + 30);

  // Caixa 2: Coordenação / Direção
  const coordX = margin + sigColW + 8;
  doc.rect(coordX, y, sigColW, 34);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(71, 85, 105);
  doc.text('COORDENAÇÃO PEDAGÓGICA / DIREÇÃO', coordX + 3, y + 4.5);
  doc.line(coordX + 4, y + 22.5, coordX + sigColW - 4, y + 22.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(15, 23, 42);
  doc.text((payload.schoolInfo.directorName || 'Visto da Coordenação / Secretaria').slice(0, 40), coordX + 4, y + 26.2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(100, 116, 139);
  doc.text(`Recebimento e Arquivamento • ${schoolName}`.slice(0, 52), coordX + 4, y + 30);
  y += 38;

  // Rodapé de autenticação em todas as páginas
  const arrayBufferPre = doc.output('arraybuffer');
  const bytesPre = new Uint8Array(arrayBufferPre);
  let sha256 = payload.closingDoc?.verificationHash || '';
  if (!sha256) {
    try {
      sha256 = await computeSha256Hex(bytesPre);
    } catch {
      sha256 = `DIARIO-${Date.now().toString(36).toUpperCase()}`;
    }
  }

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('courier', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Autenticidade: ${sha256.slice(0, 24)}... | Turma ${payload.classItem.name} (${payload.periodLabel}) | Pág. ${p}/${totalPages}`,
      margin,
      pageHeight - 6
    );
  }

  const finalBytes = new Uint8Array(doc.output('arraybuffer'));
  const blob = new Blob([finalBytes], { type: 'application/pdf' });
  const fileName = `Diario_${safeFileSlug(payload.classItem.name)}_${safeFileSlug(payload.periodLabel)}_${payload.startDate}.pdf`;

  if (options?.autoDownload !== false) {
    triggerBlobDownload(blob, fileName);
  }

  return { blob, sha256, fileName };
}
