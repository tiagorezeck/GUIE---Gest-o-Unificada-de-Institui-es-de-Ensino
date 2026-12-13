import { jsPDF } from 'jspdf';
import { ClassItem, SchoolInfo, Student } from '../types';
import { extractClassWeekdayIndices } from './classSorting';
import { maskPhone } from './masks';

export const WEEKDAY_CAPITALIZED_PT = [
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
  'Domingo',
] as const;

export interface ManualAttendanceSheetData {
  classItem: ClassItem;
  students: Student[];
  dates: string[]; // YYYY-MM-DD[]
  rowCount: number;
}

export function getWeekdayCapitalizedFromIso(isoDate: string): string {
  const clean = String(isoDate || '').split('T')[0];
  const parts = clean.split('-');
  if (parts.length !== 3) return '';
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(d.getTime())) return '';
  const classWeekdayIdx = (d.getDay() + 6) % 7;
  return WEEKDAY_CAPITALIZED_PT[classWeekdayIdx] || '';
}

export function formatIsoDateBR(isoDate: string): string {
  const clean = String(isoDate || '').split('T')[0];
  const parts = clean.split('-');
  if (parts.length !== 3) return clean;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatManualAttendanceDateHeader(isoDate: string): string {
  const br = formatIsoDateBR(isoDate);
  const weekday = getWeekdayCapitalizedFromIso(isoDate);
  return weekday ? `${br} - ${weekday}` : br;
}

export function getAutoClassDatesForMonth(cls: ClassItem, monthYYYYMM: string): string[] {
  const [yearStr, monthStr] = String(monthYYYYMM || '').split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
    return [];
  }

  let weekdayIndices = extractClassWeekdayIndices(cls);
  if (weekdayIndices.length === 0) {
    // Fallback para terça-feira se a turma não possuir dia cadastrado
    weekdayIndices = [1];
  }

  const daysInMonth = new Date(year, month, 0).getDate();
  const result: string[] = [];

  for (let day = 1; day <= daysInMonth; day++) {
    const dt = new Date(year, month - 1, day);
    const classIdx = (dt.getDay() + 6) % 7;
    if (weekdayIndices.includes(classIdx)) {
      const mm = String(month).padStart(2, '0');
      const dd = String(day).padStart(2, '0');
      result.push(`${year}-${mm}-${dd}`);
    }
  }

  return result;
}

export function getStudentsForManualAttendanceClass(
  cls: ClassItem,
  allStudents: Student[]
): Student[] {
  const enrolledSet = new Set(cls.enrolledStudentIds || []);
  const normClassName = String(cls.name || '').trim().toLowerCase();

  return (allStudents || [])
    .filter((s) => {
      if (s.status === 'Cancelado') return false;
      if (enrolledSet.has(s.id)) return true;
      if (s.classId === cls.id) return true;
      if (normClassName && String(s.className || '').trim().toLowerCase() === normClassName) {
        return true;
      }
      return false;
    })
    .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'pt-BR', { sensitivity: 'base' }));
}

export function generateManualAttendancePdf(params: {
  sheets: ManualAttendanceSheetData[];
  monthRef: string;
  schoolInfo?: SchoolInfo;
  studentColumnLabel?: string;
}): void {
  const { sheets, monthRef, schoolInfo, studentColumnLabel = 'Aluno' } = params;
  if (!sheets || sheets.length === 0) return;

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = 297;
  const pageHeight = 210;
  const marginX = 7;
  const topMargin = 7;
  const bottomMargin = 8; // reserva espaço para o rodapé
  const usableWidth = pageWidth - marginX * 2; // 283mm
  const usablePageHeight = pageHeight - topMargin - bottomMargin; // 195mm

  const colNoW = 10;
  const colNameW = 76;
  const colPhoneW = 27;
  const leftFixedW = colNoW + colNameW + colPhoneW; // 113mm
  const rightAreaW = usableWidth - leftFixedW; // 170mm

  const fitTextToWidth = (text: string, maxW: number): string => {
    const clean = String(text || '').trim();
    if (!clean) return '';
    if (doc.getTextWidth(clean) <= maxW) return clean;
    let truncated = clean;
    while (truncated.length > 3 && doc.getTextWidth(`${truncated}...`) > maxW) {
      truncated = truncated.slice(0, -1);
    }
    return `${truncated}...`;
  };

  let currentY = topMargin;

  sheets.forEach((sheet, sheetIdx) => {
    const dates = sheet.dates.length > 0 ? sheet.dates : [''];
    const totalRows = Math.max(sheet.rowCount || 20, sheet.students.length, 1);
    const headerBlockH = 16;
    const availableRowsH = usablePageHeight - headerBlockH; // 179mm
    const rowH = Math.max(5.5, Math.min(10.8, availableRowsH / totalRows));
    const totalSheetH = headerBlockH + totalRows * rowH;

    // Quebra de página se não couber na página atual (evita cortar uma turma no meio)
    if (sheetIdx > 0 && currentY + totalSheetH > pageHeight - bottomMargin) {
      doc.addPage();
      currentY = topMargin;
    }

    // Cabeçalho esquerdo (Lista de Chamada + Nome da Turma + sub-headers Nº / Aluno / Contato)
    const leftCenterX = marginX + leftFixedW / 2;
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text('Lista de Chamada', leftCenterX, currentY + 4.0, { align: 'center' });

    doc.setFontSize(15.5);
    const classTitle = sheet.classItem.name || 'Turma';
    doc.text(classTitle, leftCenterX, currentY + 10.0, { align: 'center' });

    // Divisória vertical separando título da turma dos cabeçalhos de data
    doc.setDrawColor(180, 188, 198);
    doc.line(marginX + leftFixedW, currentY, marginX + leftFixedW, currentY + headerBlockH);

    // Sub-cabeçalhos da esquerda (Nº | Aluno | Contato)
    const subHeaderY = currentY + headerBlockH - 1.5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('Nº', marginX + colNoW / 2, subHeaderY, { align: 'center' });
    doc.text(studentColumnLabel, marginX + colNoW + 2, subHeaderY);
    doc.text('Contato', marginX + colNoW + colNameW + colPhoneW / 2, subHeaderY, { align: 'center' });

    // Colunas de Datas & Assinatura
    const dateColW = rightAreaW / dates.length;
    dates.forEach((isoDate, dIdx) => {
      const colX = marginX + leftFixedW + dIdx * dateColW;
      const colCenterX = colX + dateColW / 2;

      if (dIdx > 0) {
        doc.setDrawColor(203, 213, 225);
        doc.line(colX, currentY + 2, colX, currentY + headerBlockH);
      }

      const headerLabel = isoDate ? formatManualAttendanceDateHeader(isoDate) : 'Data / Aula';
      let hdrFontSize = dates.length > 5 ? 6.8 : 7.8;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(hdrFontSize);
      while (hdrFontSize > 5.5 && doc.getTextWidth(headerLabel) > dateColW - 2.5) {
        hdrFontSize -= 0.3;
        doc.setFontSize(hdrFontSize);
      }
      doc.text(headerLabel, colCenterX, currentY + 10.0, {
        align: 'center',
      });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.text('Assinatura', colCenterX, subHeaderY, { align: 'center' });
    });

    const tableTopY = currentY + headerBlockH;
    const tableHeight = totalRows * rowH;

    // Linhas da grade
    doc.setDrawColor(30, 41, 59);
    doc.setLineWidth(0.28);

    // Retângulo externo da tabela
    doc.rect(marginX, tableTopY, usableWidth, tableHeight);

    // Linhas verticais
    doc.line(marginX + colNoW, tableTopY, marginX + colNoW, tableTopY + tableHeight);
    doc.line(
      marginX + colNoW + colNameW,
      tableTopY,
      marginX + colNoW + colNameW,
      tableTopY + tableHeight
    );
    doc.line(marginX + leftFixedW, tableTopY, marginX + leftFixedW, tableTopY + tableHeight);

    for (let dIdx = 1; dIdx < dates.length; dIdx++) {
      const x = marginX + leftFixedW + dIdx * dateColW;
      doc.line(x, tableTopY, x, tableTopY + tableHeight);
    }

    // Linhas horizontais e dados dos alunos
    const numFontSize = rowH >= 7.5 ? 10.5 : rowH >= 6.2 ? 9.5 : 8.5;
    const nameFontSize = rowH >= 7.5 ? 10 : rowH >= 6.2 ? 9 : 8.2;
    const phoneFontSize = rowH >= 7.5 ? 8.8 : rowH >= 6.2 ? 8.2 : 7.5;

    for (let r = 0; r < totalRows; r++) {
      const rowY = tableTopY + r * rowH;
      if (r > 0) {
        doc.line(marginX, rowY, marginX + usableWidth, rowY);
      }

      const st = sheet.students[r];
      const textY = rowY + rowH * 0.63;

      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(numFontSize);
      doc.text(String(r + 1), marginX + colNoW / 2, textY, { align: 'center' });

      if (st) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(nameFontSize);
        const fittedName = fitTextToWidth(st.name || '', colNameW - 3.5);
        doc.text(fittedName, marginX + colNoW + 2, textY);

        doc.setFontSize(phoneFontSize);
        const formattedPhone = st.phone ? maskPhone(st.phone) : '';
        doc.text(formattedPhone, marginX + colNoW + colNameW + colPhoneW / 2, textY, {
          align: 'center',
        });
      }
    }

    currentY = tableTopY + tableHeight + 6;
  });

  // Rodapé discreto em todas as páginas
  const totalPages = doc.getNumberOfPages();
  const schoolLabel = schoolInfo?.name ? `${schoolInfo.name} • ` : '';
  const generatedStr = new Date().toLocaleDateString('pt-BR');
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(120, 130, 145);
    doc.text(
      `${schoolLabel}Lista de Chamada (${monthRef}) • Gerado em ${generatedStr}`,
      marginX,
      pageHeight - 3.5
    );
    if (totalPages > 1) {
      doc.text(`Página ${p} de ${totalPages}`, pageWidth - marginX, pageHeight - 3.5, {
        align: 'right',
      });
    }
  }

  const fileSuffix =
    sheets.length === 1
      ? (sheets[0].classItem.name || 'turma').replace(/[^a-zA-Z0-9_-]/g, '_')
      : 'todas_turmas';
  doc.save(`lista_chamada_${fileSuffix}_${monthRef}.pdf`);
}
