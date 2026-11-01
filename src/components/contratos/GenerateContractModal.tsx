import React, { useState, useMemo } from 'react';
import { 
  Contract, ContractTemplate, Student, ClassItem, Course, 
  SchoolInfo, SchoolRepresentative 
} from '../../types';
import { 
  buildDataReplacementMap, replacePlaceholders, 
  renderContractFromTemplate, checkMissingContractData, formatBRL 
} from '../../utils/contractEngine';
import { 
  X, Check, FileText, AlertTriangle, UserCheck, ShieldCheck, Sparkles, Send, Edit
} from 'lucide-react';
import { toast } from 'sonner';

interface Props {
  students: Student[];
  classes: ClassItem[];
  courses: Course[];
  schoolInfo: SchoolInfo;
  templates: ContractTemplate[];
  representatives: SchoolRepresentative[];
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

  const [installments, setInstallments] = useState<number>(12);
  const [installmentValue, setInstallmentValue] = useState<number>(
    selectedStudent?.monthlyFee || 280
  );
  const [enrollmentFee, setEnrollmentFee] = useState<number>(150);
  const [dueDay, setDueDay] = useState<number>(selectedStudent?.dueDay || 10);
  const [startDate, setStartDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );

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
    () => installments * installmentValue,
    [installments, installmentValue]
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
      sellerName: 'Consultor Comercial (Atendimento Presencial)',
      representative: selectedRep,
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
    return renderContractFromTemplate(selectedTemplate, replacementMap);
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
    const contratanteName = isParentContract ? selectedStudent.parent.name : selectedStudent.name;
    const contratanteCpf = isParentContract ? selectedStudent.parent.cpf : selectedStudent.cpf;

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
      sellerName: 'Departamento Comercial',
      schoolRepresentativeName: selectedRep?.name || schoolInfo.directorName,
      totalAmount,
      enrollmentFee,
      installments,
      installmentValue,
      dueDay,
      startDate,
      endDate,
      status,
      templateId: selectedTemplate?.id,
      templateVersion: selectedTemplate?.version,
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
                Preenchimento automático a partir dos dados do cadastro do aluno, empresa e turma.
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
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {/* Top Form Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50 p-5 rounded-2xl border border-slate-200">
            {/* Student Select */}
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

            {/* Template Select */}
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

            {/* School Representative Select */}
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
                    {r.name} ({r.title})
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

          {/* Financial Conditions Override */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 bg-white p-4 rounded-2xl border border-slate-200 text-xs">
            <div>
              <span className="text-slate-500 font-bold block mb-1">Taxa Matrícula</span>
              <input
                type="number"
                value={enrollmentFee}
                onChange={(e) => setEnrollmentFee(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono font-bold outline-none"
              />
            </div>

            <div>
              <span className="text-slate-500 font-bold block mb-1">Parcelas</span>
              <input
                type="number"
                value={installments}
                onChange={(e) => setInstallments(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono font-bold outline-none"
              />
            </div>

            <div>
              <span className="text-slate-500 font-bold block mb-1">Valor Parcela (R$)</span>
              <input
                type="number"
                value={installmentValue}
                onChange={(e) => setInstallmentValue(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono font-bold outline-none"
              />
            </div>

            <div>
              <span className="text-slate-500 font-bold block mb-1">Valor Total (R$)</span>
              <span className="font-mono font-black text-emerald-700 text-base block pt-1">
                {formatBRL(totalAmount)}
              </span>
            </div>
          </div>

          {/* Live Rendered Document Preview */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-indigo-600" />
                <span>Prévia do Documento com Preenchimento Automático</span>
              </span>
              <span className="font-mono text-slate-500 text-[11px]">
                {contractNumber}
              </span>
            </div>

            <div className="bg-slate-100 p-6 rounded-2xl border border-slate-300 max-h-[360px] overflow-y-auto">
              <div className="bg-white p-8 rounded-xl shadow-xs border border-slate-200 text-xs text-slate-800 leading-relaxed space-y-4 font-sans">
                <div className="text-center border-b pb-3 border-slate-200">
                  <h3 className="font-bold text-sm text-slate-900 uppercase">
                    {schoolInfo.razaoSocial || schoolInfo.name}
                  </h3>
                  <p className="text-[11px] text-slate-500">CNPJ: {schoolInfo.cnpj}</p>
                  <h4 className="font-extrabold text-xs text-slate-800 pt-2 uppercase">
                    {selectedTemplate?.title}
                  </h4>
                </div>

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
