import { jsPDF } from 'jspdf';
import { ClassItem, SchoolInfo, Student } from '../types';
import { extractClassWeekdayIndices } from './classSorting';
import { maskPhone } from './masks';

export const WEEKDAY_CAPITALIZED_PT = [
  'Segunda-Feira',
  'Terça-Feira',
  'Quarta-Feira',
  'Quinta-Feira',
  'Sexta-Feira',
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
  const marginX = 8;
  const usableWidth = pageWidth - marginX * 2; // 281mm

  const colNoW = 8;
  const colNameW = 68;
  const colPhoneW = 30;
  const leftFixedW = colNoW + colNameW + colPhoneW; // 106mm
  const rightAreaW = usableWidth - leftFixedW; // 175mm

  let currentY = 8;

  sheets.forEach((sheet, sheetIdx) => {
    const dates = sheet.dates.length > 0 ? sheet.dates : [''];
    const totalRows = Math.max(sheet.rowCount || 20, sheet.students.length, 1);
    const headerBlockH = 15;
    const rowH = totalRows <= 22 ? 6.2 : Math.max(4.8, Math.min(6.0, 140 / totalRows));
    const totalSheetH = headerBlockH + totalRows * rowH + 6;

    // Quebra de página se não couber na página atual (evita cortar uma turma no meio)
    if (sheetIdx > 0 && currentY + totalSheetH > pageHeight - 8) {
      doc.addPage();
      currentY = 8;
    }

    // Cabeçalho esquerdo (Lista de Chamada + Nome da Turma + sub-headers Nº / Aluno / Contato)
    const leftCenterX = marginX + leftFixedW / 2;
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('Lista de Chamada', leftCenterX, currentY + 3.8, { align: 'center' });

    doc.setFontSize(14);
    const classTitle = sheet.classItem.name || 'Turma';
    doc.text(classTitle, leftCenterX, currentY + 9.5, { align: 'center' });

    // Divisória vertical separando título da turma dos cabeçalhos de data
    doc.setDrawColor(180, 188, 198);
    doc.line(marginX + leftFixedW, currentY, marginX + leftFixedW, currentY + headerBlockH);

    // Sub-cabeçalhos da esquerda (Nº | Aluno | Contato)
    const subHeaderY = currentY + headerBlockH - 1.4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text('Nº', marginX + colNoW / 2, subHeaderY, { align: 'center' });
    doc.text(studentColumnLabel, marginX + colNoW + 1.5, subHeaderY);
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
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(dates.length > 5 ? 6.5 : 7.5);
      doc.text(headerLabel, colCenterX, currentY + 9.2, {
        align: 'center',
        maxWidth: dateColW - 2,
      });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.text('Assinatura', colCenterX, subHeaderY, { align: 'center' });
    });

    const tableTopY = currentY + headerBlockH;
    const tableHeight = totalRows * rowH;

    // Linhas da grade
    doc.setDrawColor(30, 41, 59);
    doc.setLineWidth(0.25);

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
    for (let r = 0; r < totalRows; r++) {
      const rowY = tableTopY + r * rowH;
      if (r > 0) {
        doc.line(marginX, rowY, marginX + usableWidth, rowY);
      }

      const st = sheet.students[r];
      const textY = rowY + rowH * 0.68;

      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.text(String(r + 1), marginX + colNoW / 2, textY, { align: 'center' });

      if (st) {
        const cleanName = String(st.name || '').slice(0, 44);
        doc.text(cleanName, marginX + colNoW + 1.5, textY);

        const formattedPhone = st.phone ? maskPhone(st.phone) : '';
        doc.text(formattedPhone, marginX + colNoW + colNameW + colPhoneW / 2, textY, {
          align: 'center',
        });
      }
    }

    currentY = tableTopY + tableHeight + 6;
  });

  // Rodapé discreto na última página
  doc.setFontSize(6.5);
  doc.setTextColor(120, 130, 145);
  const schoolLabel = schoolInfo?.name ? `${schoolInfo.name} • ` : '';
  doc.text(
    `${schoolLabel}Chamada Manual (${monthRef}) • Gerado em ${new Date().toLocaleDateString('pt-BR')}`,
    marginX,
    pageHeight - 3.5
  );

  const fileSuffix =
    sheets.length === 1
      ? (sheets[0].classItem.name || 'turma').replace(/[^a-zA-Z0-9_-]/g, '_')
      : 'todas_turmas';
  doc.save(`lista_chamada_manual_${fileSuffix}_${monthRef}.pdf`);
}
