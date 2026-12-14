import React, { useMemo, useState } from 'react';
import {
  ClassItem,
  Contract,
  ContractAddendumReason,
  Course,
  CoursePackage,
  SchoolInfo,
  Student,
  StudentCourseEnrollment,
} from '../../types';
import {
  calculateInstallmentEndDate,
  formatBRL,
  formatDateBRL,
} from '../../utils/contractEngine';
import {
  computeDiscountFromPrice,
  computePriceFromDiscount,
  formatBrl,
  resolvePackageSummary,
} from '../../utils/pricingHelpers';
import {
  X,
  FilePlus2,
  ShieldCheck,
  Calendar,
  DollarSign,
  Plus,
  Trash2,
  BookOpen,
  Package,
  Percent,
} from 'lucide-react';
import { toast } from 'sonner';

interface Props {
  contract: Contract;
  student?: Student;
  courses: Course[];
  coursePackages?: CoursePackage[];
  classes: ClassItem[];
  schoolInfo: SchoolInfo;
  onSaveAddendum: (
    contractId: string,
    input: {
      title?: string;
      reason: ContractAddendumReason;
      effectiveDate: string;
      newEndDate?: string;
      additionalMonths?: number;
      newTotalAmount?: number;
      additionalInstallments?: number;
      newInstallmentValue?: number;
      newPaymentMethod?: string;
      newDueDay?: number;
      addedOrAdjustedServices?: string;
      newCourses?: StudentCourseEnrollment[];
      newRulesAndClauses: string;
      notes?: string;
    },
    options?: {
      generateExtraBillets?: boolean;
      extraStartBaseDate?: string;
      updateStudentTerms?: boolean;
    }
  ) => void;
  onClose: () => void;
}

export const ContractAddendumModal: React.FC<Props> = ({
  contract,
  student,
  courses,
  coursePackages = [],
  classes,
  schoolInfo,
  onSaveAddendum,
  onClose,
}) => {
  const todayIso = new Date().toISOString().split('T')[0];
  const nextSeq = (contract.addendums?.length || 0) + 1;

  const [reason, setReason] = useState<ContractAddendumReason>('Prorrogação de Prazo');
  const [title, setTitle] = useState(
    `Termo Aditivo nº ${String(nextSeq).padStart(2, '0')} — Contrato ${contract.contractNumber}`
  );
  const [effectiveDate, setEffectiveDate] = useState(todayIso);

  // Prorrogação / Prazo
  const [additionalMonths, setAdditionalMonths] = useState<number>(6);
  const [newEndDate, setNewEndDate] = useState<string>(() => {
    const base = contract.endDate || contract.startDate || todayIso;
    return calculateInstallmentEndDate(base, 6) || base;
  });

  // Valores e Pagamento
  const [additionalInstallments, setAdditionalInstallments] = useState<number>(6);
  const [baseUnitValue, setBaseUnitValue] = useState<number>(
    contract.originalInstallmentValue || contract.installmentValue || student?.baseMonthlyFee || student?.monthlyFee || 0
  );
  const [unitDiscountPercent, setUnitDiscountPercent] = useState<number>(0);
  const [newInstallmentValue, setNewInstallmentValue] = useState<number>(
    contract.installmentValue || student?.monthlyFee || 0
  );
  const [newTotalAmount, setNewTotalAmount] = useState<number>(() => {
    const addAmt = 6 * (contract.installmentValue || student?.monthlyFee || 0);
    return Number(((contract.totalAmount || 0) + addAmt).toFixed(2));
  });
  const [newPaymentMethod, setNewPaymentMethod] = useState<string>(
    contract.paymentMethod || 'PIX'
  );
  const [newDueDay, setNewDueDay] = useState<number>(
    contract.dueDay || student?.dueDay || 10
  );

  // Serviços & Cursos adicionais
  const [addedOrAdjustedServices, setAddedOrAdjustedServices] = useState<string>('');
  const [newCourses, setNewCourses] = useState<StudentCourseEnrollment[]>([]);
  const [pickedCourseName, setPickedCourseName] = useState<string>('');
  const [pickedClassId, setPickedClassId] = useState<string>('');
  const [pickedMode, setPickedMode] = useState<'simultaneo' | 'sequencial'>('sequencial');
  const [pickedPackageId, setPickedPackageId] = useState<string>('');

  // Regras e Cláusulas
  const [newRulesAndClauses, setNewRulesAndClauses] = useState<string>(
    '1. Fica prorrogada a vigência contratual conforme a nova data de término e condições pactuadas neste Termo Aditivo.\n' +
      '2. As parcelas adicionais serão cobradas nas datas de vencimento estipuladas acima.\n' +
      '3. Permanecem inalteradas e ratificadas todas as demais cláusulas e assinaturas do contrato principal.'
  );
  const [notes, setNotes] = useState<string>('');

  // Opções operacionais
  const [generateExtraBillets, setGenerateExtraBillets] = useState<boolean>(true);
  const [updateStudentTerms, setUpdateStudentTerms] = useState<boolean>(true);

  const handleMonthsChange = (months: number) => {
    const safeMonths = Math.max(0, Math.min(60, Number(months) || 0));
    setAdditionalMonths(safeMonths);
    const base = contract.endDate || effectiveDate || todayIso;
    if (safeMonths > 0) {
      setNewEndDate(calculateInstallmentEndDate(base, safeMonths) || base);
      setAdditionalInstallments(safeMonths);
      const extraVal = safeMonths * (newInstallmentValue || 0);
      setNewTotalAmount(Number(((contract.totalAmount || 0) + extraVal).toFixed(2)));
    } else {
      setNewEndDate(base);
    }
  };

  const handleInstallmentParamsChange = (count: number, unitVal: number) => {
    const safeCount = Math.max(0, Math.min(72, Number(count) || 0));
    const safeUnit = Math.max(0, Number(unitVal) || 0);
    setAdditionalInstallments(safeCount);
    setNewInstallmentValue(safeUnit);
    setNewTotalAmount(Number(((contract.totalAmount || 0) + safeCount * safeUnit).toFixed(2)));
    if (baseUnitValue > 0) {
      setUnitDiscountPercent(computeDiscountFromPrice(baseUnitValue, safeUnit).discountPercent);
    } else {
      setBaseUnitValue(safeUnit);
      setUnitDiscountPercent(0);
    }
  };

  const handleBaseUnitChange = (val: number) => {
    const safeBase = Math.max(0, Number(val) || 0);
    setBaseUnitValue(safeBase);
    const nextFinal = computePriceFromDiscount(safeBase, unitDiscountPercent).negotiatedPrice;
    setNewInstallmentValue(nextFinal);
    setNewTotalAmount(
      Number(((contract.totalAmount || 0) + additionalInstallments * nextFinal).toFixed(2))
    );
  };

  const handleDiscountPercentChange = (pct: number) => {
    const safePct = Math.max(0, Math.min(100, Number(pct) || 0));
    setUnitDiscountPercent(safePct);
    const nextFinal = computePriceFromDiscount(baseUnitValue, safePct).negotiatedPrice;
    setNewInstallmentValue(nextFinal);
    setNewTotalAmount(
      Number(((contract.totalAmount || 0) + additionalInstallments * nextFinal).toFixed(2))
    );
  };

  const handleApplyPackageToAddendum = () => {
    const pkg = coursePackages.find((p) => p.id === pickedPackageId);
    if (!pkg) {
      toast.error('Selecione um pacote para incluir neste aditivo.');
      return;
    }
    const summary = resolvePackageSummary(pkg, courses);
    const addedList: StudentCourseEnrollment[] = (pkg.items || []).map((item, idx) => {
      const catCourse = courses.find(
        (c) => c.id === item.courseId || c.name.toLowerCase() === item.courseName.toLowerCase()
      );
      const fitClass = classes.find(
        (cl) => (cl.courseName || '').trim().toLowerCase() === item.courseName.trim().toLowerCase()
      );
      const mode = pkg.deliveryMode || 'simultaneo';
      return {
        id: `ce-ad-pkg-${Date.now()}-${idx + 1}`,
        courseId: catCourse?.id || item.courseId,
        courseName: item.courseName,
        classId: fitClass?.id,
        className: fitClass?.name || 'Turma a definir',
        mode,
        sequenceOrder: (student?.enrolledCourses?.length || 0) + newCourses.length + idx + 1,
        status: mode === 'sequencial' ? 'Aguardando' : 'Em andamento',
        scheduleDays: fitClass?.scheduleDays || [],
        scheduleTime: fitClass?.scheduleTime || '',
        room: fitClass?.room || '',
        durationMonths: item.durationMonths || catCourse?.durationMonths || 12,
        monthlyFee: summary.effectiveMonthlyFee,
      };
    });
    setNewCourses((prev) => [...prev, ...addedList]);
    setAddedOrAdjustedServices((prev) => {
      const desc = `Pacote "${pkg.name}" (${summary.courseNamesLabel} • ${summary.effectiveMonths} meses)`;
      return prev.trim() ? `${prev.trim()} + ${desc}` : desc;
    });
    setBaseUnitValue(summary.effectiveMonthlyFee);
    setUnitDiscountPercent(0);
    setNewInstallmentValue(summary.effectiveMonthlyFee);
    setAdditionalMonths(summary.effectiveMonths);
    setAdditionalInstallments(summary.effectiveMonths);
    const baseEnd = contract.endDate || effectiveDate || todayIso;
    setNewEndDate(calculateInstallmentEndDate(baseEnd, summary.effectiveMonths) || baseEnd);
    setNewTotalAmount(
      Number(((contract.totalAmount || 0) + summary.effectiveMonths * summary.effectiveMonthlyFee).toFixed(2))
    );
    setPickedPackageId('');
    toast.success(`Pacote "${pkg.name}" incluído no Termo Aditivo!`);
  };

  const classesForPickedCourse = useMemo(() => {
    if (!pickedCourseName) return classes;
    return classes.filter(
      (c) => (c.courseName || '').trim().toLowerCase() === pickedCourseName.trim().toLowerCase()
    );
  }, [classes, pickedCourseName]);

  const handleAddCourseToAddendum = () => {
    const cls = classes.find((c) => c.id === pickedClassId);
    const course = courses.find(
      (co) =>
        co.name.toLowerCase() === (pickedCourseName || cls?.courseName || '').toLowerCase()
    );
    const finalCourseName = course?.name || cls?.courseName || pickedCourseName;
    if (!finalCourseName) {
      toast.error('Selecione um curso ou turma para adicionar ao aditivo.');
      return;
    }

    const item: StudentCourseEnrollment = {
      id: `ce-ad-${Date.now()}-${newCourses.length + 1}`,
      courseId: course?.id || cls?.courseId,
      courseName: finalCourseName,
      classId: cls?.id,
      className: cls?.name || 'Turma a definir',
      mode: pickedMode,
      sequenceOrder: (student?.enrolledCourses?.length || 0) + newCourses.length + 1,
      status: pickedMode === 'simultaneo' ? 'Em andamento' : 'Aguardando',
      scheduleDays: cls?.scheduleDays || [],
      scheduleTime: cls?.scheduleTime || '',
      room: cls?.room || '',
      durationMonths: course?.durationMonths || 12,
      monthlyFee: course?.monthlyFee || newInstallmentValue,
    };

    setNewCourses((prev) => [...prev, item]);
    setPickedCourseName('');
    setPickedClassId('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRulesAndClauses.trim() && !addedOrAdjustedServices.trim() && newCourses.length === 0) {
      toast.error('Informe as regras/cláusulas ou os serviços pactuados neste aditivo.');
      return;
    }

    onSaveAddendum(
      contract.id,
      {
        title: title.trim() || undefined,
        reason,
        effectiveDate,
        newEndDate: newEndDate || undefined,
        additionalMonths: additionalMonths > 0 ? additionalMonths : undefined,
        newTotalAmount,
        additionalInstallments: additionalInstallments > 0 ? additionalInstallments : undefined,
        newInstallmentValue,
        newPaymentMethod,
        newDueDay,
        addedOrAdjustedServices: addedOrAdjustedServices.trim() || undefined,
        newCourses: newCourses.length > 0 ? newCourses : undefined,
        newRulesAndClauses: newRulesAndClauses.trim(),
        notes: notes.trim() || undefined,
      },
      {
        generateExtraBillets: generateExtraBillets && additionalInstallments > 0,
        updateStudentTerms,
      }
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-3xl w-full overflow-hidden my-6 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="p-2 bg-indigo-600 rounded-xl shrink-0">
              <FilePlus2 className="w-5 h-5 text-white" />
            </span>
            <div className="min-w-0">
              <h3 className="font-extrabold text-sm sm:text-base truncate">
                Novo Aditivo de Contrato
              </h3>
              <p className="text-xs text-slate-300 font-mono truncate tabular-nums">
                Contrato Base: {contract.contractNumber} • {contract.studentName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto flex-1 p-6 space-y-5 text-xs">
          {/* Preservation Guarantee Banner */}
          <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-start gap-2.5 text-emerald-950">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold">Contrato Principal e Assinaturas Originais Preservados</p>
              <p className="text-[11px] text-emerald-800 leading-relaxed">
                O documento original ({contract.contractNumber} • Contratante:{' '}
                <strong>{contract.responsibleName || contract.studentName}</strong> • Valor atual:{' '}
                <strong className="font-mono tabular-nums">{formatBRL(contract.totalAmount)}</strong> • Término:{' '}
                <strong className="font-mono tabular-nums">{formatDateBRL(contract.endDate) || '—'}</strong>) e suas assinaturas permanecem intactos; apenas o novo acordo abaixo será vinculado como Termo Aditivo nº {String(nextSeq).padStart(2, '0')}.
              </p>
            </div>
          </div>

          {/* 1. Identificação do Aditivo */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Motivo do Aditivo</label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value as ContractAddendumReason)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 bg-white outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
              >
                <option value="Prorrogação de Prazo">Prorrogação de Prazo</option>
                <option value="Ajuste de Valores e Parcelas">Ajuste de Valores e Parcelas</option>
                <option value="Inclusão de Cursos ou Serviços">Inclusão de Cursos ou Serviços</option>
                <option value="Alteração de Forma de Pagamento">Alteração de Forma de Pagamento</option>
                <option value="Novas Regras / Acordo Específico">Novas Regras / Acordo Específico</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Título do Termo</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Data de Vigência</label>
              <input
                type="date"
                value={effectiveDate}
                onChange={(e) => setEffectiveDate(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 font-mono outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {/* 2. Prorrogação e Prazo */}
          <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-indigo-600" />
                <span>Prorrogação de Prazo</span>
              </h4>
              <div className="flex items-center gap-1.5">
                {[0, 3, 6, 12].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => handleMonthsChange(m)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition whitespace-nowrap ${
                      additionalMonths === m
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {m === 0 ? 'Sem prorrogar' : `+${m} meses`}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Término Anterior</label>
                <input
                  type="text"
                  readOnly
                  value={formatDateBRL(contract.endDate) || '—'}
                  className="w-full border border-slate-200 bg-slate-100 rounded-xl px-3 py-2 font-mono text-slate-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Meses Adicionais</label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={additionalMonths}
                  onChange={(e) => handleMonthsChange(Number(e.target.value))}
                  className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 font-mono outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nova Data de Término</label>
                <input
                  type="date"
                  value={newEndDate}
                  onChange={(e) => setNewEndDate(e.target.value)}
                  className="w-full border border-indigo-300 bg-white rounded-xl px-3 py-2 font-mono font-bold text-indigo-900 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>
          </div>

          {/* 3. Valores e Forma de Pagamento */}
          <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
            <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
              <DollarSign className="w-4 h-4 text-emerald-600" />
              <span>Ajustes de Valores, Parcelas &amp; Pagamento</span>
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Parcelas Extras</label>
                <input
                  type="number"
                  min={0}
                  max={72}
                  value={additionalInstallments}
                  onChange={(e) =>
                    handleInstallmentParamsChange(Number(e.target.value), newInstallmentValue)
                  }
                  className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 font-mono outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Valor Base (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={baseUnitValue}
                  onChange={(e) => handleBaseUnitChange(Number(e.target.value))}
                  className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 font-mono outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                  <Percent className="w-3 h-3 text-emerald-600" /> Desconto (%)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  max={100}
                  value={unitDiscountPercent}
                  onChange={(e) => handleDiscountPercentChange(Number(e.target.value))}
                  className="w-full border border-emerald-300 bg-emerald-50/40 rounded-xl px-3 py-2 font-mono font-bold text-emerald-800 outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nova Parcela (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={newInstallmentValue}
                  onChange={(e) =>
                    handleInstallmentParamsChange(additionalInstallments, Number(e.target.value))
                  }
                  className="w-full border border-indigo-300 bg-indigo-50/40 rounded-xl px-3 py-2 font-mono font-bold text-indigo-900 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Total Atualizado (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={newTotalAmount}
                  onChange={(e) => setNewTotalAmount(Number(e.target.value))}
                  className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 font-mono font-bold outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Dia Vencimento</label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={newDueDay}
                  onChange={(e) => setNewDueDay(Math.max(1, Math.min(31, Number(e.target.value || 10))))}
                  className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 font-mono outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Forma Pagamento</label>
                <select
                  value={newPaymentMethod}
                  onChange={(e) => setNewPaymentMethod(e.target.value)}
                  className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="PIX">PIX</option>
                  <option value="Boleto">Boleto Bancário</option>
                  <option value="PIX / Boleto">PIX / Boleto</option>
                  <option value="Cartão de Crédito">Cartão de Crédito</option>
                  <option value="Cartão de Débito">Cartão de Débito</option>
                  <option value="Dinheiro">Dinheiro</option>
                  <option value="Transferência">Transferência</option>
                </select>
              </div>
              {baseUnitValue > newInstallmentValue && (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-900">
                  Desconto negociado no aditivo: <strong className="font-mono">{unitDiscountPercent}%</strong> (economia de{' '}
                  <strong className="font-mono">{formatBrl(baseUnitValue - newInstallmentValue)}/mês</strong> em relação ao valor base).
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-4 pt-1">
              <label className="flex items-center gap-2 cursor-pointer text-[11px] font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={generateExtraBillets}
                  onChange={(e) => setGenerateExtraBillets(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600"
                />
                <span>
                  Gerar {additionalInstallments} boleto(s) adicional(is) automaticamente no Financeiro
                </span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-[11px] font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={updateStudentTerms}
                  onChange={(e) => setUpdateStudentTerms(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600"
                />
                <span>Sincronizar nova mensalidade, vencimento e cursos na ficha do aluno</span>
              </label>
            </div>
          </div>

          {/* 4. Inclusão de Cursos ou Serviços */}
          <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3">
            <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-indigo-600" />
              <span>Serviços &amp; Cursos Adicionados / Alterados</span>
            </h4>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Descrição dos Serviços Contratados / Ajustes de Serviço
              </label>
              <input
                type="text"
                value={addedOrAdjustedServices}
                onChange={(e) => setAddedOrAdjustedServices(e.target.value)}
                placeholder="Ex: Inclusão do módulo de Informática Avançada, reforço semanal ou material didático extra..."
                className="w-full border border-slate-300 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {coursePackages.length > 0 && (
              <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 flex flex-wrap items-center gap-2">
                <Package className="w-4 h-4 text-indigo-600 shrink-0" />
                <span className="font-bold text-indigo-950 text-[11px]">Incluir Pacote Pronto:</span>
                <select
                  value={pickedPackageId}
                  onChange={(e) => setPickedPackageId(e.target.value)}
                  className="flex-1 min-w-[200px] border border-indigo-300 bg-white rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value="">Selecionar pacote de cursos...</option>
                  {coursePackages
                    .filter((p) => p.active !== false)
                    .map((p) => {
                      const s = resolvePackageSummary(p, courses);
                      return (
                        <option key={p.id} value={p.id}>
                          {p.name} — {s.courseNamesLabel} ({s.effectiveMonths}m • {formatBrl(s.effectiveMonthlyFee)}/mês)
                        </option>
                      );
                    })}
                </select>
                <button
                  type="button"
                  onClick={handleApplyPackageToAddendum}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-xs whitespace-nowrap transition"
                >
                  Aplicar Pacote
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div className="sm:col-span-4">
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Incluir Curso
                </label>
                <select
                  value={pickedCourseName}
                  onChange={(e) => {
                    setPickedCourseName(e.target.value);
                    setPickedClassId('');
                  }}
                  className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs"
                >
                  <option value="">Selecionar curso...</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name} ({c.durationMonths} meses)
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-4">
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Turma &amp; Horário
                </label>
                <select
                  value={pickedClassId}
                  onChange={(e) => setPickedClassId(e.target.value)}
                  className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs"
                >
                  <option value="">Turma a definir...</option>
                  {classesForPickedCourse.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name} ({cls.scheduleDays.join('/')} {cls.scheduleTime})
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Regime
                </label>
                <select
                  value={pickedMode}
                  onChange={(e) => setPickedMode(e.target.value as 'simultaneo' | 'sequencial')}
                  className="w-full border border-slate-300 bg-white rounded-lg px-2 py-1.5 text-xs"
                >
                  <option value="sequencial">Sequencial</option>
                  <option value="simultaneo">Simultâneo</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <button
                  type="button"
                  onClick={handleAddCourseToAddendum}
                  className="w-full px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-xs flex items-center justify-center gap-1 transition whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Incluir</span>
                </button>
              </div>
            </div>

            {newCourses.length > 0 && (
              <div className="space-y-1.5">
                {newCourses.map((nc) => (
                  <div
                    key={nc.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-indigo-50/70 border border-indigo-200 text-xs"
                  >
                    <div>
                      <strong className="text-slate-900">{nc.courseName}</strong>{' '}
                      <span className="text-slate-600">
                        • Turma: {nc.className} •{' '}
                        {nc.mode === 'sequencial' ? 'Sequencial' : 'Simultâneo'} (
                        {(nc.scheduleDays || []).join('/')} {nc.scheduleTime || 'a definir'})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setNewCourses((prev) => prev.filter((item) => item.id !== nc.id))}
                      className="p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 5. Novas Regras / Cláusulas */}
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Novas Regras e Cláusulas Pactuadas *
            </label>
            <textarea
              rows={4}
              value={newRulesAndClauses}
              onChange={(e) => setNewRulesAndClauses(e.target.value)}
              className="w-full border border-slate-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-indigo-500 leading-relaxed"
              placeholder="Descreva as novas regras, reajustes, acordos ou condições especiais deste aditivo..."
              required
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Observações Internas (Opcional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Observação complementar exibida no termo aditivo..."
              className="w-full border border-slate-300 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 hover:bg-slate-50 font-semibold"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-xs flex items-center gap-1.5"
            >
              <FilePlus2 className="w-4 h-4" />
              <span>Gerar Termo Aditivo</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
