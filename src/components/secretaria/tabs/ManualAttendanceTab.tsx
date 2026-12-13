import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CalendarPlus,
  Download,
  Edit3,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  Users,
  ClipboardList,
  Check,
} from 'lucide-react';
import { toast } from 'sonner';
import { ClassItem, SchoolInfo, Student } from '../../../types';
import {
  extractClassWeekdayIndices,
  formatShortScheduleDays,
  sortClassesByWeekday,
  WEEKDAY_SHORT_NAMES,
} from '../../../utils/classSorting';
import { maskPhone } from '../../../utils/masks';
import {
  formatManualAttendanceDateHeader,
  generateManualAttendancePdf,
  getAutoClassDatesForMonth,
  getStudentsForManualAttendanceClass,
  ManualAttendanceSheetData,
} from '../../../utils/manualAttendancePdf';

interface Props {
  classes: ClassItem[];
  students: Student[];
  schoolInfo: SchoolInfo;
  onOpenStudentDetails: (student: Student) => void;
  initialClassFilter?: string;
  headerAction?: React.ReactNode;
}

const STORAGE_KEY_PREFIX = 'gui_escola_manual_attendance_dates_v1_';

function loadSavedMonthOverrides(monthRef: string): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${monthRef}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveMonthOverrides(monthRef: string, overrides: Record<string, string[]>) {
  try {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}${monthRef}`, JSON.stringify(overrides));
  } catch {
    // ignore storage quota errors
  }
}

export const ManualAttendanceTab: React.FC<Props> = ({
  classes,
  students,
  schoolInfo,
  onOpenStudentDetails,
  initialClassFilter = 'all',
  headerAction,
}) => {
  const [monthRef, setMonthRef] = useState<string>(() => new Date().toISOString().slice(0, 7));
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>(initialClassFilter);
  const [selectedWeekdayFilter, setSelectedWeekdayFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [minRows, setMinRows] = useState<number>(20);
  const [studentColumnLabel, setStudentColumnLabel] = useState<'Aluno' | 'Usuário'>('Aluno');

  // Edições personalizadas de datas por (classId) no mês selecionado
  const [customDatesByClass, setCustomDatesByClass] = useState<Record<string, string[]>>(() =>
    loadSavedMonthOverrides(new Date().toISOString().slice(0, 7))
  );
  const [editingDatesClassId, setEditingDatesClassId] = useState<string | null>(null);
  const [newDateInput, setNewDateInput] = useState<string>('');

  useEffect(() => {
    setCustomDatesByClass(loadSavedMonthOverrides(monthRef));
    setEditingDatesClassId(null);
  }, [monthRef]);

  const sortedClasses = useMemo(() => sortClassesByWeekday(classes), [classes]);

  const filteredClasses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return sortedClasses.filter((cls) => {
      if (selectedClassFilter !== 'all' && cls.id !== selectedClassFilter) return false;
      if (selectedWeekdayFilter !== 'all') {
        const targetIdx = Number(selectedWeekdayFilter);
        const clsWeekdays = extractClassWeekdayIndices(cls);
        if (!clsWeekdays.includes(targetIdx)) return false;
      }
      if (!q) return true;
      const classMatch =
        (cls.name || '').toLowerCase().includes(q) ||
        (cls.courseName || '').toLowerCase().includes(q) ||
        (cls.teacherName || '').toLowerCase().includes(q);
      if (classMatch) return true;
      const clsStudents = getStudentsForManualAttendanceClass(cls, students);
      return clsStudents.some((s) => (s.name || '').toLowerCase().includes(q));
    });
  }, [sortedClasses, selectedClassFilter, selectedWeekdayFilter, searchTerm, students]);

  const getDatesForClass = (cls: ClassItem): string[] => {
    if (Object.prototype.hasOwnProperty.call(customDatesByClass, cls.id)) {
      return customDatesByClass[cls.id];
    }
    return getAutoClassDatesForMonth(cls, monthRef);
  };

  const updateClassDates = (classId: string, nextDates: string[]) => {
    const cleaned = Array.from(new Set(nextDates.filter(Boolean))).sort();
    setCustomDatesByClass((prev) => {
      const next = { ...prev, [classId]: cleaned };
      saveMonthOverrides(monthRef, next);
      return next;
    });
  };

  const handleResetClassDates = (cls: ClassItem) => {
    setCustomDatesByClass((prev) => {
      const next = { ...prev };
      delete next[cls.id];
      saveMonthOverrides(monthRef, next);
      return next;
    });
    toast.success(`Datas automáticas de ${cls.name} (${monthRef}) restauradas.`);
  };

  const handleResetAllMonthDates = () => {
    setCustomDatesByClass({});
    saveMonthOverrides(monthRef, {});
    setEditingDatesClassId(null);
    toast.success(`Todas as datas de ${monthRef} foram restauradas para o calendário automático das turmas.`);
  };

  const sheetsData: ManualAttendanceSheetData[] = useMemo(() => {
    return filteredClasses.map((cls) => {
      const clsStudents = getStudentsForManualAttendanceClass(cls, students);
      const dates = getDatesForClass(cls);
      const targetRowCount = Math.max(minRows, cls.maxCapacity || 20, clsStudents.length);
      return {
        classItem: cls,
        students: clsStudents,
        dates,
        rowCount: targetRowCount,
      };
    });
  }, [filteredClasses, students, customDatesByClass, monthRef, minRows]);

  const handleDownloadAllPdf = () => {
    if (sheetsData.length === 0) {
      toast.error('Nenhuma turma selecionada para gerar o PDF.');
      return;
    }
    generateManualAttendancePdf({
      sheets: sheetsData,
      monthRef,
      schoolInfo,
      studentColumnLabel,
    });
    toast.success(
      `PDF gerado com ${sheetsData.length} ${sheetsData.length === 1 ? 'turma' : 'turmas'} (${monthRef})!`
    );
  };

  const handleDownloadSinglePdf = (sheet: ManualAttendanceSheetData) => {
    generateManualAttendancePdf({
      sheets: [sheet],
      monthRef,
      schoolInfo,
      studentColumnLabel,
    });
    toast.success(`Lista de Chamada de ${sheet.classItem.name} (${monthRef}) baixada em PDF!`);
  };

  const handleBrowserPrint = () => {
    if (sheetsData.length === 0) {
      toast.error('Nenhuma turma selecionada para imprimir.');
      return;
    }
    window.print();
  };

  const monthLabelFormatted = useMemo(() => {
    const [y, m] = monthRef.split('-');
    if (!y || !m) return monthRef;
    const d = new Date(Number(y), Number(m) - 1, 1);
    return d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  }, [monthRef]);

  return (
    <div className="space-y-5">
      {/* Barra de Controle e Filtros (Oculta na impressão) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-indigo-600 shrink-0" />
              <span>Lista de Chamada das Turmas (Para Impressão)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
              Datas preenchidas automaticamente conforme o mês vigente e os dias de aula de cada turma.
              <br className="hidden sm:inline" /> Clique no nome de qualquer aluno para abrir sua ficha completa.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-start lg:justify-end gap-2 shrink-0">
            {headerAction}
            {Object.keys(customDatesByClass).length > 0 && (
              <button
                type="button"
                onClick={handleResetAllMonthDates}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
                title="Restaurar todas as datas editadas neste mês"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restaurar Datas do Mês</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleBrowserPrint}
              className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-1.5 transition shadow-2xs whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4 text-slate-600" />
              <span>Imprimir Direto</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadAllPdf}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition shadow-sm whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>
                Baixar PDF ({sheetsData.length}{' '}
                {sheetsData.length === 1 ? 'Turma' : 'Turmas'})
              </span>
            </button>
          </div>
        </div>

        {/* Filtros responsivos sem sobreposição */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 xl:grid-cols-12 gap-3 pt-2 border-t border-slate-100 text-xs">
          <div className="min-w-0 sm:col-span-1 lg:col-span-2 xl:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1 truncate">
              <Calendar className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span className="truncate">Mês da Lista</span>
            </label>
            <input
              type="month"
              value={monthRef}
              onChange={(e) => setMonthRef(e.target.value || new Date().toISOString().slice(0, 7))}
              className="w-full min-w-0 border border-slate-300 rounded-xl px-3 py-2 bg-white font-semibold outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="min-w-0 sm:col-span-1 lg:col-span-2 xl:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1 truncate">Filtrar por Dia</label>
            <select
              value={selectedWeekdayFilter}
              onChange={(e) => setSelectedWeekdayFilter(e.target.value)}
              className="w-full min-w-0 border border-slate-300 rounded-xl px-3 py-2 bg-white font-medium outline-none focus:ring-2 focus:ring-indigo-500 truncate"
            >
              <option value="all">Todos os dias da semana</option>
              {WEEKDAY_SHORT_NAMES.map((shortLabel, idx) => (
                <option key={shortLabel} value={String(idx)}>
                  {shortLabel}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0 sm:col-span-2 lg:col-span-2 xl:col-span-3">
            <label className="block font-semibold text-slate-700 mb-1 truncate">Filtrar Turma</label>
            <select
              value={selectedClassFilter}
              onChange={(e) => setSelectedClassFilter(e.target.value)}
              className="w-full min-w-0 border border-slate-300 rounded-xl px-3 py-2 bg-white font-medium outline-none focus:ring-2 focus:ring-indigo-500 truncate"
            >
              <option value="all">Todas as turmas ({classes.length})</option>
              {sortedClasses.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {formatShortScheduleDays(cls) ? `${formatShortScheduleDays(cls)} • ` : ''}
                  {cls.name} ({cls.courseName})
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0 sm:col-span-1 lg:col-span-3 xl:col-span-3">
            <label className="block font-semibold text-slate-700 mb-1 truncate">Linhas Mín. / Cabeçalho</label>
            <div className="grid grid-cols-2 gap-1.5 min-w-0">
              <select
                value={minRows}
                onChange={(e) => setMinRows(Number(e.target.value))}
                className="w-full min-w-0 border border-slate-300 rounded-xl px-2.5 py-2 bg-white font-medium outline-none focus:ring-2 focus:ring-indigo-500 truncate"
                title="Quantidade mínima de linhas numeradas por folha"
              >
                <option value={15}>Mín. 15 linhas</option>
                <option value={20}>Mín. 20 linhas</option>
                <option value={25}>Mín. 25 linhas</option>
                <option value={30}>Mín. 30 linhas</option>
              </select>
              <select
                value={studentColumnLabel}
                onChange={(e) => setStudentColumnLabel(e.target.value as 'Aluno' | 'Usuário')}
                className="w-full min-w-0 border border-slate-300 rounded-xl px-2.5 py-2 bg-white font-medium outline-none focus:ring-2 focus:ring-indigo-500 truncate"
                title="Título da coluna de nomes"
              >
                <option value="Aluno">Coluna: Aluno</option>
                <option value="Usuário">Coluna: Usuário</option>
              </select>
            </div>
          </div>

          <div className="min-w-0 sm:col-span-1 lg:col-span-3 xl:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1 truncate">Buscar Turma ou Aluno</label>
            <div className="relative min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Ex: PF01, Maria..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full min-w-0 pl-8 pr-3 py-2 border border-slate-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2">
          <span className="capitalize">
            Mês ativo: <strong className="text-slate-800">{monthLabelFormatted}</strong> • Exibindo{' '}
            <strong className="text-indigo-700">{sheetsData.length}</strong> lista(s)
          </span>
          <span>
            Dica: clique em <strong>Editar Datas</strong> em qualquer turma para remover feriados, trocar uma data ou adicionar aula extra neste mês.
          </span>
        </div>
      </div>

      {/* Folhas de Chamada Manual */}
      {sheetsData.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500 text-xs">
          Nenhuma turma encontrada para os filtros selecionados.
        </div>
      ) : (
        <div className="space-y-8 print:space-y-6">
          {sheetsData.map((sheet) => {
            const { classItem: cls, students: clsStudents, dates, rowCount } = sheet;
            const isEditingDates = editingDatesClassId === cls.id;
            const isCustomized = Object.prototype.hasOwnProperty.call(
              customDatesByClass,
              cls.id
            );

            return (
              <div
                key={cls.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden print:rounded-none print:border-0 print:shadow-none print:break-inside-avoid"
              >
                {/* Barra de ações por turma (oculta na impressão) */}
                <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs print:hidden">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-slate-900 text-sm">{cls.name}</span>
                    <span className="text-slate-500">
                      {cls.courseName} •{' '}
                      <strong>{formatShortScheduleDays(cls) || 'Dias a definir'}</strong>{' '}
                      {cls.scheduleTime ? `(${cls.scheduleTime})` : ''}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800 font-bold text-[10px] flex items-center gap-1">
                      <Users className="w-3 h-3" />
                      {clsStudents.length}/{cls.maxCapacity || rowCount} alunos
                    </span>
                    {isCustomized && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 font-bold text-[10px]">
                        Datas editadas
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingDatesClassId(isEditingDates ? null : cls.id);
                        setNewDateInput(`${monthRef}-01`);
                      }}
                      className={`px-3 py-1.5 rounded-lg font-bold text-[11px] flex items-center gap-1.5 border transition ${
                        isEditingDates
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white hover:bg-indigo-50 text-indigo-700 border-indigo-200'
                      }`}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>{isEditingDates ? 'Fechar Edição de Datas' : 'Editar Datas do Mês'}</span>
                    </button>

                    {isCustomized && (
                      <button
                        type="button"
                        onClick={() => handleResetClassDates(cls)}
                        className="px-2.5 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 rounded-lg font-semibold text-[11px] flex items-center gap-1 transition"
                        title="Voltar para as datas automáticas do mês"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Auto</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDownloadSinglePdf(sheet)}
                      className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-bold text-[11px] flex items-center gap-1.5 transition"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>PDF da Turma</span>
                    </button>
                  </div>
                </div>

                {/* Painel Inline para Editar Datas da Turma no Mês (oculto na impressão) */}
                {isEditingDates && (
                  <div className="bg-indigo-50/70 border-b border-indigo-200 p-4 space-y-3 text-xs print:hidden animate-in fade-in">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-indigo-950">
                          Editar Datas de {cls.name} em {monthLabelFormatted}
                        </h4>
                        <p className="text-[11px] text-indigo-800">
                          Altere qualquer data diretamente, remova feriados ou adicione aulas extras para a folha impressa.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingDatesClassId(null)}
                        className="px-2.5 py-1 bg-white border border-indigo-200 text-indigo-800 rounded-lg font-bold text-[11px] flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Concluir</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {dates.map((isoDate, idx) => (
                        <div
                          key={`${isoDate}-${idx}`}
                          className="bg-white border border-indigo-200 rounded-xl px-2.5 py-1.5 flex items-center gap-2 shadow-2xs"
                        >
                          <span className="text-[10px] font-bold text-slate-400">Col {idx + 1}</span>
                          <input
                            type="date"
                            value={isoDate}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              if (!nextVal) return;
                              const nextArr = [...dates];
                              nextArr[idx] = nextVal;
                              updateClassDates(cls.id, nextArr);
                            }}
                            className="border border-slate-300 rounded-md px-2 py-1 text-[11px] font-mono font-semibold"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const nextArr = dates.filter((_, dIdx) => dIdx !== idx);
                              updateClassDates(cls.id, nextArr);
                            }}
                            className="p-1 text-rose-500 hover:bg-rose-50 rounded-md transition"
                            title="Remover esta data"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}

                      {/* Adicionar nova data */}
                      <div className="bg-white border border-dashed border-indigo-300 rounded-xl px-2.5 py-1.5 flex items-center gap-1.5">
                        <input
                          type="date"
                          value={newDateInput}
                          onChange={(e) => setNewDateInput(e.target.value)}
                          className="border border-slate-300 rounded-md px-2 py-1 text-[11px] font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!newDateInput) return;
                            if (dates.includes(newDateInput)) {
                              toast.info('Esta data já está na lista.');
                              return;
                            }
                            updateClassDates(cls.id, [...dates, newDateInput]);
                            toast.success('Data adicionada à lista de chamada!');
                          }}
                          className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md font-bold text-[11px] flex items-center gap-1 transition"
                        >
                          <CalendarPlus className="w-3.5 h-3.5" />
                          <span>Adicionar Data</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Grade Visual (Espelho idêntico à impressão / imagem modelo) */}
                <div className="p-4 sm:p-5 overflow-x-auto print:p-0">
                  <table className="w-full border-collapse text-slate-900 min-w-[780px] print:min-w-0">
                    <thead>
                      {/* Linha de Título Superior */}
                      <tr>
                        <th colSpan={3} className="pb-1 pt-1 text-center align-bottom font-bold">
                          <div className="text-[13px] leading-tight font-extrabold text-slate-900">
                            Lista de Chamada
                          </div>
                          <div className="text-[20px] leading-tight font-black tracking-tight text-slate-950 mt-0.5">
                            {cls.name}
                          </div>
                        </th>
                        {dates.length > 0 ? (
                          dates.map((isoDate, idx) => (
                            <th
                              key={`hdr-${isoDate}-${idx}`}
                              className="px-1.5 pt-2 pb-1 text-center align-bottom border-l border-slate-300 font-bold"
                            >
                              <div className="text-[11px] leading-tight text-slate-900 whitespace-nowrap">
                                {formatManualAttendanceDateHeader(isoDate)}
                              </div>
                              <div className="text-[10.5px] font-normal text-slate-700 mt-1">
                                Assinatura
                              </div>
                            </th>
                          ))
                        ) : (
                          <th className="px-2 pt-2 pb-1 text-center align-bottom border-l border-slate-300 text-[11px] font-bold">
                            Sem datas configuradas — clique em Editar Datas
                          </th>
                        )}
                      </tr>

                      {/* Linha de Sub-cabeçalho das colunas esquerdas + Assinatura */}
                      <tr className="text-[11px] font-bold text-slate-900">
                        <th className="w-9 px-1.5 py-1 text-center border-b border-slate-800">Nº</th>
                        <th className="min-w-[230px] px-2 py-1 text-left border-b border-slate-800">
                          {studentColumnLabel}
                        </th>
                        <th className="w-[118px] px-1.5 py-1 text-center border-b border-slate-800">
                          Contato
                        </th>
                        {dates.length > 0 ? (
                          dates.map((_, idx) => (
                            <th
                              key={`sub-${idx}`}
                              className="border-b border-slate-800 min-w-[125px]"
                            />
                          ))
                        ) : (
                          <th className="border-b border-slate-800 min-w-[140px]" />
                        )}
                      </tr>
                    </thead>

                    <tbody>
                      {Array.from({ length: rowCount }).map((_, rowIdx) => {
                        const st = clsStudents[rowIdx];
                        return (
                          <tr key={rowIdx} className="text-[12.5px] leading-snug hover:bg-indigo-50/30 print:hover:bg-transparent">
                            <td className="border border-slate-800 px-2 py-2 print:py-2.5 text-center font-medium tabular-nums text-[13px]">
                              {rowIdx + 1}
                            </td>
                            <td className="border border-slate-800 px-2.5 py-2 print:py-2.5 text-left text-[13px]">
                              {st ? (
                                <div className="flex items-center justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() => onOpenStudentDetails(st)}
                                    title="Clique para abrir a ficha do aluno"
                                    className="text-left font-medium text-slate-900 hover:text-indigo-700 hover:underline cursor-pointer print:no-underline print:text-black"
                                  >
                                    {st.name}
                                  </button>
                                  {st.status === 'Suspenso' && (
                                    <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 text-[9px] font-bold shrink-0 print:hidden">
                                      Suspenso
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="inline-block h-4" />
                              )}
                            </td>
                            <td className="border border-slate-800 px-2 py-2 print:py-2.5 text-center font-mono whitespace-nowrap text-[12px]">
                              {st?.phone ? maskPhone(st.phone) : ''}
                            </td>
                            {dates.length > 0 ? (
                              dates.map((_, dIdx) => (
                                <td
                                  key={`cell-${rowIdx}-${dIdx}`}
                                  className="border border-slate-800 px-2 py-2 print:py-2.5"
                                />
                              ))
                            ) : (
                              <td className="border border-slate-800 px-2 py-2 print:py-2.5" />
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
