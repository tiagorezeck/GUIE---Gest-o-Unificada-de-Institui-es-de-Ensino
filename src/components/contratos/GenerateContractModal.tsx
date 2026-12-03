import React, { useState, useMemo, useEffect } from 'react';
import { 
  Contract, ContractTemplate, Student, ClassItem, Course, 
  SchoolInfo, SchoolRepresentative, Colaborador, DefaultWitness 
} from '../../types';
import { 
  buildDataReplacementMap, 
  renderContractFromTemplate, checkMissingContractData, formatBRL 
} from '../../utils/contractEngine';
import { 
  X, FileText, AlertTriangle, Sparkles, Send, Edit, Shuffle, ShieldCheck 
} from 'lucide-react';
import { toast } from 'sonner';

interface Props {
  students: Student[];
  classes: ClassItem[];
  courses: Course[];
  schoolInfo: SchoolInfo;
  templates: ContractTemplate[];
  representatives: SchoolRepresentative[];
  colaboradores?: Colaborador[];
  defaultWitnesses?: DefaultWitness[];
  onRandomizeWitnesses?: () => DefaultWitness[];
  preSelectedStudentId?: string;
  onSaveContract: (contract: Contract) => void;
  onClose: () => void;
  onEditStudentProfile?: (studentId: string) => void;
}

export const GenerateContractModal: React.FC<Props> = ({
  students,
  classes,
  courses,
  schoolInfo,
  templates,
  representatives,
  colaboradores = [],
  defaultWitnesses = [],
  onRandomizeWitnesses,
  preSelectedStudentId,
  onSaveContract,
  onClose,
  onEditStudentProfile,
}) => {
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    preSelectedStudentId || students[0]?.id || ''
  );
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    templates.find((t) => t.isDefault)?.id || templates[0]?.id || ''
  );
  const [selectedRepId, setSelectedRepId] = useState<string>(
    representatives.find((r) => r.isDefault)?.id || representatives[0]?.id || ''
  );

  const eligibleSellers = useMemo(
    () =>
      colaboradores.filter(
        (c) => c.status === 'Ativo' && (c.role === 'comercial' || c.department === 'Comercial' || Boolean(c.signatureEnabled))
      ),
    [colaboradores]
  );

  const enabledSellers = useMemo(
    () => eligibleSellers.filter((c) => Boolean(c.signatureEnabled && c.signatureDataUrl)),
    [eligibleSellers]
  );

  const [selectedSellerId, setSelectedSellerId] = useState<string>(
    () => enabledSellers[0]?.id || eligibleSellers[0]?.id || ''
  );
  const [witness1Id, setWitness1Id] = useState<string>(() => defaultWitnesses[0]?.id || '');
  const [witness2Id, setWitness2Id] = useState<string>(() => defaultWitnesses[1]?.id || '');

  // Contract specific editable terms
  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId),
    [students, selectedStudentId]
  );

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === selectedStudent?.classId),
    [classes, selectedStudent]
  );

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === selectedStudent?.courseId),
    [courses, selectedStudent]
  );

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === selectedTemplateId) || templates[0],
    [templates, selectedTemplateId]
  );

  const selectedRep = useMemo(
    () => representatives.find((r) => r.id === selectedRepId) || representatives[0],
    [representatives, selectedRepId]
  );

  const selectedSeller = useMemo(
    () => eligibleSellers.find((s) => s.id === selectedSellerId) || enabledSellers[0] || eligibleSellers[0],
    [eligibleSellers, enabledSellers, selectedSellerId]
  );

  const selectedWitnesses = useMemo(() => {
    const w1 = defaultWitnesses.find((w) => w.id === witness1Id) || defaultWitnesses[0];
    const w2 =
      defaultWitnesses.find((w) => w.id === witness2Id && w.id !== w1?.id) ||
      defaultWitnesses.find((w) => w.id !== w1?.id);
    return [w1, w2].filter(Boolean) as DefaultWitness[];
  }, [defaultWitnesses, witness1Id, witness2Id]);

  const todayIso = new Date().toISOString().split('T')[0];

  const [installments, setInstallments] = useState<number>(12);
  const [installmentValue, setInstallmentValue] = useState<number>(
    selectedStudent?.monthlyFee || 280
  );
  const [enrollmentFee, setEnrollmentFee] = useState<number>(150);
  const [dueDay, setDueDay] = useState<number>(selectedStudent?.dueDay || 10);
  const [startDate, setStartDate] = useState<string>(todayIso);
  const [studentProfession, setStudentProfession] = useState<string>(
    selectedStudent?.profession || 'Estudante'
  );
  const [paymentMethod, setPaymentMethod] = useState<string>('PIX');
  const [entryPaymentDate, setEntryPaymentDate] = useState<string>(todayIso);
  const [punctualityDiscountPercent, setPunctualityDiscountPercent] = useState<number>(10);
  const [workbooksCount, setWorkbooksCount] = useState<number>(4);
  const [materialPaymentMethod, setMaterialPaymentMethod] = useState<string>('Isento');
  const [materialInstallments, setMaterialInstallments] = useState<number>(0);

  useEffect(() => {
    if (selectedStudent) {
      setInstallmentValue(selectedStudent.monthlyFee || 280);
      setDueDay(selectedStudent.dueDay || 10);
      setStudentProfession(selectedStudent.profession || 'Estudante');
    }
  }, [selectedStudent]);

  const endDate = useMemo(() => {
    try {
      const d = new Date(startDate);
      d.setFullYear(d.getFullYear() + 1);
      return d.toISOString().split('T')[0];
    } catch {
      return startDate;
    }
  }, [startDate]);

  const totalAmount = useMemo(
    () => installments * installmentValue + (enrollmentFee || 0),
    [installments, installmentValue, enrollmentFee]
  );

  const contractNumber = useMemo(
    () => `CTR-2026-${Math.floor(1000 + Math.random() * 9000)}`,
    []
  );

  // Missing data alerts check
  const dataMap = useMemo(() => {
    if (!selectedStudent) return null;

    return {
      schoolInfo,
      student: selectedStudent,
      classItem: selectedClass,
      course: selectedCourse,
      contractNumber,
      totalAmount,
      enrollmentFee,
      installments,
      installmentValue,
      dueDay,
      startDate,
      endDate,
      sellerName: selectedSeller?.name || 'Departamento Comercial',
      representative: selectedRep,
      studentProfession,
      paymentMethod,
      entryPaymentDate,
      administrativeFee: 0,
      punctualityDiscountPercent,
      workbooksCount,
      materialPaymentMethod,
      materialInstallments,
    };
  }, [
    schoolInfo,
    selectedStudent,
    selectedClass,
    selectedCourse,
    contractNumber,
    totalAmount,
    enrollmentFee,
    installments,
    installmentValue,
    dueDay,
    startDate,
    endDate,
    selectedRep,
    selectedSeller,
    studentProfession,
    paymentMethod,
    entryPaymentDate,
    punctualityDiscountPercent,
    workbooksCount,
    materialPaymentMethod,
    materialInstallments,
  ]);

  const replacementMap = useMemo(() => {
    if (!dataMap) return {};
    return buildDataReplacementMap(dataMap);
  }, [dataMap]);

  const missingAlerts = useMemo(() => {
    if (!dataMap) return [];
    return checkMissingContractData(dataMap);
  }, [dataMap]);

  const renderedText = useMemo(() => {
    if (!selectedTemplate || !dataMap) return '';
    return renderContractFromTemplate(selectedTemplate, replacementMap, dataMap);
  }, [selectedTemplate, dataMap, replacementMap]);

  const handleGenerate = (status: 'Pendente' | 'Rascunho') => {
    if (!selectedStudent) {
      toast.error('Selecione um aluno cadastrado.');
      return;
    }

    if (missingAlerts.length > 0 && status === 'Pendente') {
      toast.warning('Corrija os dados pendentes no cadastro do aluno antes de disponibilizar para assinatura.');
    }

    const isParentContract = selectedStudent.parent && selectedStudent.parent.isFinancialResponsible;
    const contratanteCpf = isParentContract ? selectedStudent.parent.cpf : selectedStudent.cpf;

    if (selectedSeller && (!selectedSeller.signatureEnabled || !selectedSeller.signatureDataUrl)) {
      toast.warning(
        `O vendedor ${selectedSeller.name} ainda não possui assinatura habilitada no RH. Cadastre a assinatura no perfil para habilitar.`
      );
    }

    const newContract: Contract = {
      id: 'ct-' + Date.now(),
      contractNumber,
      studentId: selectedStudent.id,
      studentName: selectedStudent.name,
      studentCpf: contratanteCpf,
      responsibleName: isParentContract ? selectedStudent.parent.name : undefined,
      responsibleCpf: isParentContract ? selectedStudent.parent.cpf : undefined,
      courseName: selectedStudent.courseName || selectedCourse?.name || 'Curso Regular',
      className: selectedStudent.className || selectedClass?.name || 'Turma Regular',
      sellerName: selectedSeller?.name || 'Departamento Comercial',
      sellerSignatureDataUrl:
        selectedSeller?.signatureEnabled && selectedSeller?.signatureDataUrl
          ? selectedSeller.signatureDataUrl
          : undefined,
      schoolRepresentativeName: selectedRep?.name || schoolInfo.directorName,
      schoolSignatureDataUrl: selectedRep?.signatureDataUrl,
      schoolSignedByName: selectedRep?.signatureDataUrl ? selectedRep.name : undefined,
      schoolSignedAt: selectedRep?.signatureDataUrl ? new Date().toISOString() : undefined,
      selectedWitnessIds: selectedWitnesses.map((w) => w.id),
      witnessSnapshots: selectedWitnesses.map((w) => ({
        id: w.id,
        name: w.name,
        cpf: w.cpf,
        rg: w.rg,
        signatureDataUrl: w.signatureDataUrl,
      })),
      totalAmount,
      enrollmentFee,
      installments,
      installmentValue,
      dueDay,
      studentProfession,
      paymentMethod,
      entryPaymentDate,
      administrativeFee: 0,
      punctualityDiscountPercent,
      workbooksCount,
      materialPaymentMethod,
      materialInstallments,
      startDate,
      endDate,
      status,
      templateId: selectedTemplate?.id,
      templateVersion: selectedTemplate?.version,
      documentVersion: 1,
      renderedText,
      hashValidation: `SHA256:${Math.random().toString(36).substring(2, 15)}${Math.random().toString(36).substring(2, 15)}`,
      createdAt: new Date().toISOString(),
      createdBy: 'Secretaria / Sistema',
    };

    onSaveContract(newContract);
    toast.success(
      status === 'Pendente'
        ? `Contrato ${contractNumber} gerado e liberado para assinatura!`
        : `Rascunho do contrato ${contractNumber} salvo.`
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="relative w-full max-w-5xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-6 flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-3">
            <span className="p-2 bg-indigo-600 rounded-xl">
              <FileText className="w-5 h-5 text-white" />
            </span>
            <div>
              <h3 className="font-extrabold text-base leading-tight">
                Gerar Novo Contrato de Matrícula
              </h3>
              <p className="text-xs text-slate-300">
                Preenchimento automático da Ficha de Matrícula e cláusulas oficiais a partir do sistema.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {/* Top Form Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-200">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Aluno / Matrícula
              </label>
              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.courseName || 'Sem curso'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Modelo Contratual
              </label>
              <select
                value={selectedTemplateId}
                onChange={(e) => setSelectedTemplateId(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} {t.isDefault ? '(Padrão Ativo)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Representante da Escola
              </label>
              <select
                value={selectedRepId}
                onChange={(e) => setSelectedRepId(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {representatives.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.title}) {r.signatureDataUrl ? '✓ Assinatura' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Seller & Default Witnesses Selection */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-indigo-50/50 p-4 rounded-2xl border border-indigo-200/80 text-xs">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" /> Vendedor / Consultor
              </label>
              <select
                value={selectedSellerId}
                onChange={(e) => setSelectedSellerId(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {eligibleSellers.length === 0 && <option value="">Departamento Comercial (Sem vendedor vinculado)</option>}
                {eligibleSellers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.signatureEnabled && s.signatureDataUrl ? 'Habilitado ✓' : 'Assinatura Pendente'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Testemunha 1
              </label>
              <select
                value={witness1Id}
                onChange={(e) => setWitness1Id(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {defaultWitnesses.length === 0 && <option value="">Nenhuma testemunha padrão</option>}
                {defaultWitnesses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.cpf})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  Testemunha 2
                </label>
                {onRandomizeWitnesses && (
                  <button
                    type="button"
                    onClick={() => {
                      const generated = onRandomizeWitnesses();
                      if (generated[0]) setWitness1Id(generated[0].id);
                      if (generated[1]) setWitness2Id(generated[1].id);
                      toast.success('Testemunhas aleatórias preenchidas no contrato!');
                    }}
                    className="text-[10px] font-extrabold text-indigo-700 hover:underline flex items-center gap-1"
                  >
                    <Shuffle className="w-3 h-3" /> Gerar Aleatórias
                  </button>
                )}
              </div>
              <select
                value={witness2Id}
                onChange={(e) => setWitness2Id(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {defaultWitnesses.length === 0 && <option value="">Nenhuma testemunha padrão</option>}
                {defaultWitnesses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.cpf})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Mandatory Fields Alert if missing */}
          {missingAlerts.length > 0 && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl space-y-2">
              <div className="flex items-center gap-2 text-amber-800 font-extrabold text-xs uppercase tracking-wider">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Campos Obrigatórios Incompletos no Cadastro do Aluno</span>
              </div>

              <div className="space-y-1 text-xs text-amber-900">
                {missingAlerts.map((a, i) => (
                  <div key={i} className="flex items-center justify-between">
                    <span>
                      • <strong>{a.field}</strong>: {a.message}
                    </span>
                    {selectedStudent && onEditStudentProfile && (
                      <button
                        onClick={() => onEditStudentProfile(selectedStudent.id)}
                        className="text-[10px] font-bold text-indigo-600 hover:underline uppercase flex items-center gap-1 ml-2"
                      >
                        <Edit className="w-3 h-3" /> Corrigir Cadastro
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Financial & Ficha de Matrícula Conditions Override */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 text-xs space-y-3">
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <div>
                <span className="text-slate-500 font-bold block mb-1">Taxa Matrícula (R$)</span>
                <input
                  type="number"
                  value={enrollmentFee}
                  onChange={(e) => setEnrollmentFee(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono font-bold tabular-nums outline-none"
                />
              </div>

              <div>
                <span className="text-slate-500 font-bold block mb-1">Parcelas</span>
                <input
                  type="number"
                  value={installments}
                  onChange={(e) => setInstallments(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono font-bold tabular-nums outline-none"
                />
              </div>

              <div>
                <span className="text-slate-500 font-bold block mb-1">Valor Parcela (R$)</span>
                <input
                  type="number"
                  value={installmentValue}
                  onChange={(e) => setInstallmentValue(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono font-bold tabular-nums outline-none"
                />
              </div>

              <div>
                <span className="text-slate-500 font-bold block mb-1">Dia Vencimento</span>
                <input
                  type="number"
                  min={1}
                  max={28}
                  value={dueDay}
                  onChange={(e) => setDueDay(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono font-bold tabular-nums outline-none"
                />
              </div>

              <div>
                <span className="text-slate-500 font-bold block mb-1">Valor do Curso (R$)</span>
                <span className="font-mono font-black tabular-nums text-emerald-700 text-base block pt-1">
                  {formatBRL(totalAmount)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-6 gap-3 pt-2 border-t border-slate-100">
              <div className="col-span-2 md:col-span-2">
                <span className="text-slate-500 font-bold block mb-1">Profissão do Aluno</span>
                <input
                  type="text"
                  value={studentProfession}
                  onChange={(e) => setStudentProfession(e.target.value)}
                  placeholder="Ex: Estudante / Auxiliar..."
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-medium outline-none"
                />
              </div>

              <div>
                <span className="text-slate-500 font-bold block mb-1">Forma Pgto</span>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full px-2 py-1.5 border border-slate-300 rounded-lg bg-white font-semibold outline-none"
                >
                  <option value="PIX">PIX</option>
                  <option value="Boleto">Boleto</option>
                  <option value="Cartão de Crédito">Cartão de Crédito</option>
                  <option value="Dinheiro">Dinheiro</option>
                  <option value="Cheque">Cheque</option>
                </select>
              </div>

              <div>
                <span className="text-slate-500 font-bold block mb-1">Data Entrada</span>
                <input
                  type="date"
                  value={entryPaymentDate}
                  onChange={(e) => {
                    setEntryPaymentDate(e.target.value);
                    setStartDate(e.target.value);
                  }}
                  className="w-full px-2 py-1.5 border border-slate-300 rounded-lg font-mono text-[11px] outline-none"
                />
              </div>

              <div>
                <span className="text-slate-500 font-bold block mb-1">Qtd. Apostilas</span>
                <input
                  type="number"
                  min={0}
                  value={workbooksCount}
                  onChange={(e) => setWorkbooksCount(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono font-bold tabular-nums outline-none"
                />
              </div>

              <div>
                <span className="text-slate-500 font-bold block mb-1">Pgto Material</span>
                <div className="flex gap-1">
                  <select
                    value={materialPaymentMethod}
                    onChange={(e) => setMaterialPaymentMethod(e.target.value)}
                    className="w-full px-1.5 py-1.5 border border-slate-300 rounded-lg bg-white font-semibold outline-none"
                  >
                    <option value="Isento">Isento</option>
                    <option value="PIX">PIX</option>
                    <option value="Cartão">Cartão</option>
                    <option value="Boleto">Boleto</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    title="Parcelas do material"
                    value={materialInstallments}
                    onChange={(e) => setMaterialInstallments(Number(e.target.value))}
                    className="w-12 px-1.5 py-1.5 border border-slate-300 rounded-lg font-mono font-bold tabular-nums text-center outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Live Rendered Document Preview */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-indigo-600" />
                <span>Prévia do Documento Oficial (Ficha de Matrícula + Cláusulas)</span>
              </span>
              <span className="font-mono text-slate-500 text-[11px] tabular-nums">
                {contractNumber}
              </span>
            </div>

            <div className="bg-slate-100 p-4 sm:p-6 rounded-2xl border border-slate-300 max-h-[380px] overflow-y-auto">
              <div className="bg-white p-6 rounded-xl shadow-xs border border-slate-200 text-xs text-slate-800 leading-relaxed font-sans">
                <div dangerouslySetInnerHTML={{ __html: renderedText }} />
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-slate-100 border-t border-slate-200 flex items-center justify-between shrink-0">
          <div className="text-xs text-slate-500 font-medium">
            Representante: <strong>{selectedRep?.name}</strong>
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => handleGenerate('Rascunho')}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-xl transition"
            >
              Salvar Rascunho
            </button>
            <button
              type="button"
              onClick={() => handleGenerate('Pendente')}
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition shadow-xs flex items-center space-x-2"
            >
              <Send className="w-4 h-4" />
              <span>Gerar & Liberar p/ Assinatura</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
