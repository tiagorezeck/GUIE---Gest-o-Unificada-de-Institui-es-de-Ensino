import React, { useState, useMemo, useEffect } from 'react';
import {
  Contract,
  ContractClause,
  ContractTemplate,
  Student,
  ClassItem,
  Course,
  SchoolInfo,
  SchoolRepresentative,
  Colaborador,
  UserAccount,
  DefaultWitness,
  CoursePackage,
} from '../../types';
import {
  buildDataReplacementMap,
  calculateInstallmentEndDate,
  renderContractFromTemplate,
  checkMissingContractData,
  formatBRL,
  parseNumericMaterialFallback,
} from '../../utils/contractEngine';
import {
  computeDiscountFromPrice,
  computePriceFromDiscount,
  formatBrl,
  resolvePackageSummary,
} from '../../utils/pricingHelpers';
import {
  getEligibleConsultores,
  getEligibleSchoolRepresentatives,
  getEffectiveContratanteFromStudent,
  isGenericSellerPlaceholder,
  resolveStudentEnrolledCourses,
  summarizeContractedCourses,
} from '../../utils/staffHelpers';
import { useResolvedMediaUrl } from '../../services/offlineStorage';
import { previewNextContractNumber } from '../../services/store';
import {
  X,
  FileText,
  AlertTriangle,
  Sparkles,
  Send,
  Edit,
  Shuffle,
  ShieldCheck,
  UserCheck,
  Plus,
  Trash2,
  ChevronDown,
  ChevronUp,
  FileCheck2,
  Hash,
  Package,
  Percent,
} from 'lucide-react';
import { toast } from 'sonner';

interface Props {
  students: Student[];
  classes: ClassItem[];
  courses: Course[];
  coursePackages?: CoursePackage[];
  schoolInfo: SchoolInfo;
  templates: ContractTemplate[];
  representatives: SchoolRepresentative[];
  colaboradores?: Colaborador[];
  userAccounts?: UserAccount[];
  defaultWitnesses?: DefaultWitness[];
  onRandomizeWitnesses?: () => DefaultWitness[];
  preSelectedStudentId?: string;
  initialTemplateId?: string;
  editingContract?: Contract | null;
  onSaveContract: (contract: Contract) => void;
  onClose: () => void;
  onEditStudentProfile?: (studentId: string) => void;
}

export const GenerateContractModal: React.FC<Props> = ({
  students,
  classes,
  courses,
  coursePackages = [],
  schoolInfo,
  templates,
  representatives,
  colaboradores = [],
  userAccounts = [],
  defaultWitnesses = [],
  onRandomizeWitnesses,
  preSelectedStudentId,
  initialTemplateId,
  editingContract,
  onSaveContract,
  onClose,
  onEditStudentProfile,
}) => {
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    editingContract?.studentId || preSelectedStudentId || students[0]?.id || ''
  );
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    editingContract?.templateId ||
      initialTemplateId ||
      templates.find((t) => t.isDefault)?.id ||
      templates[0]?.id ||
      ''
  );

  const consultorOptions = useMemo(
    () =>
      getEligibleConsultores({
        colaboradores,
        userAccounts,
        representatives,
        schoolInfo,
      }),
    [colaboradores, userAccounts, representatives, schoolInfo]
  );

  const representativePool = useMemo(
    () =>
      getEligibleSchoolRepresentatives({
        colaboradores,
        userAccounts,
        representatives,
        schoolInfo,
      }),
    [colaboradores, userAccounts, representatives, schoolInfo]
  );

  const [selectedRepName, setSelectedRepName] = useState<string>(
    () => editingContract?.schoolRepresentativeName || representativePool.defaultName || ''
  );

  useEffect(() => {
    if (!selectedRepName && representativePool.defaultName) {
      setSelectedRepName(representativePool.defaultName);
    }
  }, [representativePool.defaultName, selectedRepName]);

  const [selectedSellerName, setSelectedSellerName] = useState<string>(() =>
    isGenericSellerPlaceholder(editingContract?.sellerName)
      ? ''
      : editingContract?.sellerName?.trim() || ''
  );
  const [witness1Id, setWitness1Id] = useState<string>(
    () => editingContract?.selectedWitnessIds?.[0] || defaultWitnesses[0]?.id || ''
  );
  const [witness2Id, setWitness2Id] = useState<string>(
    () => editingContract?.selectedWitnessIds?.[1] || defaultWitnesses[1]?.id || ''
  );

  const resolvedLogoUrl = useResolvedMediaUrl(schoolInfo.logoUrl);

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId),
    [students, selectedStudentId]
  );

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === selectedStudent?.classId || c.name === selectedStudent?.className),
    [classes, selectedStudent]
  );

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === selectedStudent?.courseId || c.name === selectedStudent?.courseName),
    [courses, selectedStudent]
  );

  const studentCourses = useMemo(
    () => (selectedStudent ? resolveStudentEnrolledCourses(selectedStudent, classes, courses) : []),
    [selectedStudent, classes, courses]
  );

  const studentCoursesSummary = useMemo(
    () => summarizeContractedCourses(studentCourses),
    [studentCourses]
  );

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === selectedTemplateId) || templates[0],
    [templates, selectedTemplateId]
  );

  const selectedRepOpt = useMemo(
    () =>
      representativePool.options.find((r) => r.name === selectedRepName) ||
      representativePool.options[0],
    [representativePool.options, selectedRepName]
  );

  const selectedSellerOpt = useMemo(
    () =>
      consultorOptions.find(
        (s) => s.name.trim().toLowerCase() === selectedSellerName.trim().toLowerCase()
      ),
    [consultorOptions, selectedSellerName]
  );

  const selectedWitnesses = useMemo(() => {
    const w1 = defaultWitnesses.find((w) => w.id === witness1Id) || defaultWitnesses[0];
    const w2 =
      defaultWitnesses.find((w) => w.id === witness2Id && w.id !== w1?.id) ||
      defaultWitnesses.find((w) => w.id !== w1?.id);
    return [w1, w2].filter(Boolean) as DefaultWitness[];
  }, [defaultWitnesses, witness1Id, witness2Id]);

  const todayIso = new Date().toISOString().split('T')[0];

  const [installments, setInstallments] = useState<number>(editingContract?.installments ?? 12);
  const [originalInstallmentValue, setOriginalInstallmentValue] = useState<number>(
    editingContract?.originalInstallmentValue ??
      selectedStudent?.baseMonthlyFee ??
      editingContract?.installmentValue ??
      selectedStudent?.monthlyFee ??
      280
  );
  const [installmentValue, setInstallmentValue] = useState<number>(
    editingContract?.installmentValue ?? selectedStudent?.monthlyFee ?? 280
  );
  const [discountPercent, setDiscountPercent] = useState<number>(
    editingContract?.discountPercent ?? selectedStudent?.discountPercent ?? 0
  );
  const [discountReason, setDiscountReason] = useState<string>(
    editingContract?.discountReason || selectedStudent?.discountReason || ''
  );
  const [selectedPackageId, setSelectedPackageId] = useState<string>(
    editingContract?.packageId || selectedStudent?.packageId || ''
  );
  const [packageName, setPackageName] = useState<string>(
    editingContract?.packageName || selectedStudent?.packageName || ''
  );
  const [enrollmentFee, setEnrollmentFee] = useState<number>(editingContract?.enrollmentFee ?? 150);
  const [dueDay, setDueDay] = useState<number>(editingContract?.dueDay ?? selectedStudent?.dueDay ?? 10);
  const [startDate, setStartDate] = useState<string>(editingContract?.startDate || todayIso);
  const [studentProfession, setStudentProfession] = useState<string>(
    editingContract?.studentProfession || selectedStudent?.profession || 'Estudante'
  );
  const [paymentMethod, setPaymentMethod] = useState<string>(editingContract?.paymentMethod || 'PIX');
  const [entryPaymentDate, setEntryPaymentDate] = useState<string>(
    editingContract?.entryPaymentDate || editingContract?.startDate || todayIso
  );
  const [punctualityDiscountPercent, setPunctualityDiscountPercent] = useState<number>(
    editingContract?.punctualityDiscountPercent ?? 10
  );
  const initialExplicitMatFee = editingContract?.materialFee ?? selectedStudent?.materialFee;
  const initialRawMatMethod =
    editingContract?.materialPaymentMethod || selectedStudent?.materialPaymentMethod || '';
  const initialLegacyMatFee =
    initialExplicitMatFee === undefined ? parseNumericMaterialFallback(initialRawMatMethod) : 0;

  const [materialFee, setMaterialFee] = useState<number>(
    Number((initialExplicitMatFee ?? initialLegacyMatFee ?? 0).toFixed(2))
  );
  const [workbooksCount, setWorkbooksCount] = useState<number>(
    editingContract?.workbooksCount ?? selectedStudent?.workbooksCount ?? 4
  );
  const [materialPaymentMethod, setMaterialPaymentMethod] = useState<string>(
    initialLegacyMatFee > 0
      ? editingContract?.paymentMethod || 'Boleto'
      : initialRawMatMethod || 'Isento'
  );
  const [materialInstallments, setMaterialInstallments] = useState<number>(
    editingContract?.materialInstallments ?? selectedStudent?.materialInstallments ?? 0
  );

  // Turma, Horário e Pormenores (puxados do sistema e editáveis após o cadastro)
  const [customClassName, setCustomClassName] = useState<string>(
    editingContract?.className || selectedStudent?.className || selectedClass?.name || ''
  );
  const [customScheduleTime, setCustomScheduleTime] = useState<string>(
    editingContract?.classScheduleOverride ||
      (selectedClass?.scheduleTime ? `${selectedClass.scheduleTime.replace('-', ' às ')} horas` : '19:00 às 20:30 horas')
  );
  const [customNotes, setCustomNotes] = useState<string>(editingContract?.notes || '');

  // Customização pontual de textos/cláusulas apenas para este contrato
  const [customizeTextsHere, setCustomizeTextsHere] = useState<boolean>(false);
  const [localPresentation, setLocalPresentation] = useState<string>(selectedTemplate?.presentationText || '');
  const [localClauses, setLocalClauses] = useState<ContractClause[]>(() =>
    (selectedTemplate?.clauses || []).map((c) => ({ ...c }))
  );

  const handleBaseFeeChange = (nextBase: number) => {
    const safeBase = Math.max(0, Number(nextBase) || 0);
    setOriginalInstallmentValue(safeBase);
    setInstallmentValue(computePriceFromDiscount(safeBase, discountPercent).negotiatedPrice);
  };

  const handleDiscountPercentChange = (nextPct: number) => {
    const safePct = Math.max(0, Math.min(100, Number(nextPct) || 0));
    setDiscountPercent(safePct);
    if (originalInstallmentValue > 0) {
      setInstallmentValue(computePriceFromDiscount(originalInstallmentValue, safePct).negotiatedPrice);
    }
  };

  const handleNegotiatedFeeChange = (nextFinal: number) => {
    const safeFinal = Math.max(0, Number(nextFinal) || 0);
    setInstallmentValue(safeFinal);
    if (originalInstallmentValue <= 0) {
      setOriginalInstallmentValue(safeFinal);
      setDiscountPercent(0);
    } else {
      const calc = computeDiscountFromPrice(originalInstallmentValue, safeFinal);
      setDiscountPercent(calc.discountPercent);
    }
  };

  const handleApplyPackage = (pkgId: string) => {
    setSelectedPackageId(pkgId);
    if (!pkgId) {
      setPackageName('');
      return;
    }
    const pkg = coursePackages.find((p) => p.id === pkgId);
    if (!pkg) return;
    const summary = resolvePackageSummary(pkg, courses);
    setPackageName(pkg.name);
    setInstallments(summary.effectiveMonths);
    setOriginalInstallmentValue(summary.effectiveMonthlyFee);
    const nextFinal = computePriceFromDiscount(summary.effectiveMonthlyFee, discountPercent).negotiatedPrice;
    setInstallmentValue(nextFinal);
    toast.success(`Pacote "${pkg.name}" aplicado (${summary.effectiveMonths} meses • ${formatBrl(summary.effectiveMonthlyFee)}/mês).`);
  };

  useEffect(() => {
    if (!editingContract && selectedStudent) {
      setSelectedPackageId(selectedStudent.packageId || '');
      setPackageName(selectedStudent.packageName || '');
      setDiscountReason(selectedStudent.discountReason || '');

      let baseFee = 280;
      let targetMonths = 12;

      if (studentCourses.length > 1) {
        targetMonths =
          selectedStudent.packageDurationMonths || studentCoursesSummary.totalDurationMonths;
        baseFee =
          selectedStudent.baseMonthlyFee ??
          (studentCoursesSummary.equivalentMonthlyFee || selectedStudent.monthlyFee || 280);
        setCustomClassName(
          studentCoursesSummary.combinedActiveClassNames ||
            selectedStudent.className ||
            selectedClass?.name ||
            'Turma Regular'
        );
        setCustomScheduleTime(
          studentCoursesSummary.combinedSchedulesSummary ||
            (selectedClass?.scheduleTime
              ? `${selectedClass.scheduleTime.replace('-', ' às ')} horas`
              : '19:00 às 20:30 horas')
        );
      } else {
        targetMonths =
          selectedStudent.packageDurationMonths ||
          studentCourses[0]?.durationMonths ||
          selectedCourse?.durationMonths ||
          12;
        baseFee =
          selectedStudent.baseMonthlyFee ??
          selectedCourse?.monthlyFee ??
          selectedStudent.monthlyFee ??
          280;
        setCustomClassName(selectedStudent.className || selectedClass?.name || 'Turma Regular');
        setCustomScheduleTime(
          selectedClass?.scheduleTime
            ? `${selectedClass.scheduleTime.replace('-', ' às ')} horas`
            : '19:00 às 20:30 horas'
        );
      }

      const finalFee =
        selectedStudent.monthlyFee ??
        computePriceFromDiscount(baseFee, selectedStudent.discountPercent ?? 0).negotiatedPrice;
      const calcDisc =
        selectedStudent.discountPercent ??
        computeDiscountFromPrice(baseFee, finalFee).discountPercent;

      setInstallments(targetMonths);
      setOriginalInstallmentValue(baseFee);
      setInstallmentValue(finalFee);
      setDiscountPercent(calcDisc);

      if (typeof selectedStudent.enrollmentFee === 'number') {
        setEnrollmentFee(selectedStudent.enrollmentFee);
      }
      if (typeof selectedStudent.materialFee === 'number') {
        setMaterialFee(selectedStudent.materialFee);
      } else {
        const legacyStudentMat = parseNumericMaterialFallback(selectedStudent.materialPaymentMethod);
        if (legacyStudentMat > 0) setMaterialFee(legacyStudentMat);
      }
      if (typeof selectedStudent.workbooksCount === 'number') {
        setWorkbooksCount(selectedStudent.workbooksCount);
      }
      if (selectedStudent.materialPaymentMethod) {
        setMaterialPaymentMethod(
          parseNumericMaterialFallback(selectedStudent.materialPaymentMethod) > 0
            ? 'Boleto'
            : selectedStudent.materialPaymentMethod
        );
      }
      if (typeof selectedStudent.materialInstallments === 'number') {
        setMaterialInstallments(selectedStudent.materialInstallments);
      }
      if (selectedStudent.enrollmentDate) {
        setStartDate(selectedStudent.enrollmentDate);
        setEntryPaymentDate(selectedStudent.enrollmentDate);
      }
      setDueDay(selectedStudent.dueDay || 10);
      setStudentProfession(selectedStudent.profession || 'Estudante');
    }
  }, [selectedStudent, selectedClass, selectedCourse, studentCourses, studentCoursesSummary, editingContract]);

  useEffect(() => {
    if (selectedTemplate && !customizeTextsHere) {
      setLocalPresentation(selectedTemplate.presentationText || '');
      setLocalClauses((selectedTemplate.clauses || []).map((c) => ({ ...c })));
    }
  }, [selectedTemplate, customizeTextsHere]);

  const endDate = useMemo(() => {
    const baseEntry = entryPaymentDate || startDate;
    if (
      editingContract?.endDate &&
      (editingContract.entryPaymentDate || editingContract.startDate) === baseEntry &&
      editingContract.installments === installments
    ) {
      return editingContract.endDate;
    }
    return calculateInstallmentEndDate(baseEntry, installments) || baseEntry || startDate;
  }, [startDate, entryPaymentDate, installments, editingContract]);

  const courseSubtotal = useMemo(
    () => Number((installments * installmentValue).toFixed(2)),
    [installments, installmentValue]
  );

  const totalAmount = useMemo(
    () => Number((courseSubtotal + (enrollmentFee || 0) + (materialFee || 0)).toFixed(2)),
    [courseSubtotal, enrollmentFee, materialFee]
  );

  const [contractNumber, setContractNumber] = useState<string>(
    () => editingContract?.contractNumber || previewNextContractNumber(schoolInfo)
  );
  const [manualSigned, setManualSigned] = useState<boolean>(Boolean(editingContract?.manualSigned));

  const effectiveTemplate = useMemo<ContractTemplate | undefined>(() => {
    if (!selectedTemplate) return undefined;
    if (!customizeTextsHere) return selectedTemplate;
    return {
      ...selectedTemplate,
      presentationText: localPresentation,
      clauses: localClauses,
    };
  }, [selectedTemplate, customizeTextsHere, localPresentation, localClauses]);

  const dataMap = useMemo(() => {
    if (!selectedStudent) return null;

    return {
      schoolInfo,
      resolvedLogoUrl,
      student: selectedStudent,
      classItem: selectedClass,
      course: selectedCourse,
      contractNumber,
      totalAmount,
      courseAmount: courseSubtotal,
      enrollmentFee,
      enrollmentDueDate:
        editingContract?.enrollmentDueDate ||
        selectedStudent.enrollmentDueDate ||
        selectedStudent.enrollmentDate ||
        startDate,
      enrollmentDate: selectedStudent.enrollmentDate || startDate,
      installments,
      installmentValue,
      originalInstallmentValue,
      discountPercent,
      discountReason: discountReason.trim() || undefined,
      packageName: packageName.trim() || undefined,
      dueDay,
      startDate,
      endDate,
      sellerName: selectedSellerName.trim(),
      representative: selectedRepOpt?.representativeRef,
      schoolRepresentativeName: selectedRepName || selectedRepOpt?.name || schoolInfo.directorName || '',
      contractedCourses: studentCourses.length > 0 ? studentCourses : undefined,
      courseDeliveryMode: studentCourses.length > 0 ? studentCoursesSummary.deliveryMode : undefined,
      customCourseName: studentCoursesSummary.combinedCourseNames || selectedStudent.courseName || undefined,
      studentProfession,
      paymentMethod,
      entryPaymentDate,
      administrativeFee: editingContract?.administrativeFee ?? 0,
      punctualityDiscountPercent,
      materialFee: Math.max(0, Number(materialFee || 0)),
      workbooksCount,
      materialPaymentMethod,
      materialInstallments,
      customClassName: customClassName.trim() || undefined,
      customScheduleTime: customScheduleTime.trim() || undefined,
      customNotes: customNotes.trim() || undefined,
    };
  }, [
    schoolInfo,
    resolvedLogoUrl,
    selectedStudent,
    selectedClass,
    selectedCourse,
    studentCourses,
    studentCoursesSummary,
    contractNumber,
    totalAmount,
    courseSubtotal,
    enrollmentFee,
    installments,
    installmentValue,
    originalInstallmentValue,
    discountPercent,
    discountReason,
    packageName,
    dueDay,
    startDate,
    endDate,
    selectedRepName,
    selectedRepOpt,
    selectedSellerName,
    studentProfession,
    paymentMethod,
    entryPaymentDate,
    punctualityDiscountPercent,
    materialFee,
    workbooksCount,
    materialPaymentMethod,
    materialInstallments,
    customClassName,
    customScheduleTime,
    customNotes,
    editingContract,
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
    if (!effectiveTemplate || !dataMap) return '';
    return renderContractFromTemplate(effectiveTemplate, replacementMap, dataMap);
  }, [effectiveTemplate, dataMap, replacementMap]);

  const handleAddLocalClause = () => {
    setLocalClauses((prev) => [
      ...prev,
      {
        id: `cls-local-${Date.now()}`,
        title: `CLÁUSULA ${prev.length + 1} - DISPOSIÇÃO ESPECÍFICA`,
        body: 'Descreva aqui a condição específica negociada para este contrato.',
      },
    ]);
  };

  const handleGenerate = (status: 'Pendente' | 'Rascunho' | 'Assinado') => {
    if (!selectedStudent) {
      toast.error('Selecione um aluno cadastrado.');
      return;
    }

    const trimmedContractNumber = contractNumber.trim();
    if (!trimmedContractNumber) {
      toast.error('Informe o número do contrato.');
      return;
    }

    if (!manualSigned && missingAlerts.length > 0 && status === 'Pendente') {
      toast.warning('Corrija os dados pendentes no cadastro do aluno antes de disponibilizar para assinatura.');
    }

    const contratante = getEffectiveContratanteFromStudent(selectedStudent);

    if (
      !manualSigned &&
      selectedSellerOpt &&
      selectedSellerOpt.source === 'colaborador' &&
      (!selectedSellerOpt.signatureEnabled || !selectedSellerOpt.signatureDataUrl)
    ) {
      toast.warning(
        `O consultor ${selectedSellerOpt.name} ainda não possui assinatura habilitada no RH. Cadastre a assinatura no perfil se desejar assinatura digital.`
      );
    }

    const finalStatus: Contract['status'] = manualSigned ? 'Assinado' : status;
    const effectiveRepName = selectedRepName || selectedRepOpt?.name || schoolInfo.directorName || '';

    const contractPayload: Contract = {
      ...(editingContract || {}),
      id: editingContract?.id || 'ct-' + Date.now(),
      contractNumber: trimmedContractNumber,
      studentId: selectedStudent.id,
      studentName: selectedStudent.name,
      studentCpf: selectedStudent.cpf || contratante.cpf,
      responsibleName: contratante.name || selectedStudent.name,
      responsibleCpf: contratante.cpf || selectedStudent.cpf,
      courseName:
        studentCoursesSummary.combinedCourseNames ||
        selectedStudent.courseName ||
        selectedCourse?.name ||
        'Curso Regular',
      className:
        customClassName.trim() ||
        studentCoursesSummary.combinedActiveClassNames ||
        selectedStudent.className ||
        selectedClass?.name ||
        'Turma Regular',
      contractedCourses: studentCourses.length > 0 ? studentCourses : undefined,
      courseDeliveryMode: studentCourses.length > 0 ? studentCoursesSummary.deliveryMode : undefined,
      classScheduleOverride: customScheduleTime.trim() || undefined,
      sellerName: selectedSellerName.trim(),
      sellerSignatureDataUrl:
        selectedSellerOpt?.signatureEnabled && selectedSellerOpt?.signatureDataUrl
          ? selectedSellerOpt.signatureDataUrl
          : undefined,
      schoolRepresentativeName: effectiveRepName,
      schoolSignatureDataUrl: selectedRepOpt?.signatureDataUrl,
      schoolSignedByName: selectedRepOpt?.signatureDataUrl ? effectiveRepName : undefined,
      schoolSignedAt: selectedRepOpt?.signatureDataUrl
        ? editingContract?.schoolSignedAt || new Date().toISOString()
        : undefined,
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
      enrollmentDueDate:
        editingContract?.enrollmentDueDate ||
        selectedStudent.enrollmentDueDate ||
        selectedStudent.enrollmentDate ||
        startDate,
      enrollmentPaymentStatus:
        editingContract?.enrollmentPaymentStatus ?? selectedStudent.enrollmentPaymentStatus,
      installments,
      installmentValue,
      originalInstallmentValue: originalInstallmentValue > 0 ? originalInstallmentValue : installmentValue,
      discountPercent: discountPercent > 0 ? discountPercent : undefined,
      discountAmount:
        originalInstallmentValue > installmentValue
          ? Number((originalInstallmentValue - installmentValue).toFixed(2))
          : undefined,
      discountReason: discountReason.trim() || undefined,
      packageId: selectedPackageId || undefined,
      packageName: packageName.trim() || undefined,
      dueDay,
      studentProfession,
      paymentMethod,
      entryPaymentDate,
      administrativeFee: editingContract?.administrativeFee ?? 0,
      punctualityDiscountPercent,
      materialFee: Math.max(0, Number(materialFee || 0)),
      workbooksCount,
      materialPaymentMethod,
      materialInstallments,
      startDate,
      endDate,
      status: finalStatus,
      manualSigned: manualSigned || undefined,
      signedAt: manualSigned ? editingContract?.signedAt || `${startDate}T12:00:00.000Z` : editingContract?.signedAt,
      signedByName: manualSigned
        ? editingContract?.signedByName || contratante.name || selectedStudent.name
        : editingContract?.signedByName,
      templateId: manualSigned ? undefined : effectiveTemplate?.id,
      templateVersion: manualSigned ? undefined : effectiveTemplate?.version,
      documentVersion: editingContract?.documentVersion || 1,
      hasCustomClauses: manualSigned ? false : Boolean(customizeTextsHere || editingContract?.hasCustomClauses),
      renderedText: manualSigned
        ? undefined
        : customizeTextsHere ||
          editingContract?.hasCustomClauses ||
          editingContract?.isLockedSigned ||
          editingContract?.status === 'Assinado'
        ? renderedText
        : undefined,
      notes: customNotes.trim() || undefined,
      hashValidation:
        editingContract?.hashValidation ||
        `SHA256:${Math.random().toString(36).substring(2, 15)}${Math.random().toString(36).substring(2, 15)}`,
      createdAt: editingContract?.createdAt || new Date().toISOString(),
      createdBy: editingContract?.createdBy || 'Secretaria / Sistema',
    };

    try {
      onSaveContract(contractPayload);
      toast.success(
        manualSigned
          ? `Contrato nº ${trimmedContractNumber} registrado como já assinado manualmente!`
          : editingContract
          ? `Contrato ${trimmedContractNumber} atualizado com sucesso!`
          : status === 'Pendente'
          ? `Contrato ${trimmedContractNumber} gerado e liberado para assinatura!`
          : `Rascunho do contrato ${trimmedContractNumber} salvo.`
      );
      onClose();
    } catch (err: any) {
      toast.error(err?.message || 'Não foi possível salvar este contrato.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
      <div className="relative w-full max-w-5xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-4 flex flex-col max-h-[93vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-3">
            <span className="p-2 bg-indigo-600 rounded-xl">
              <FileText className="w-5 h-5 text-white" />
            </span>
            <div>
              <h3 className="font-extrabold text-base leading-tight">
                {editingContract ? `Editar Contrato ${contractNumber}` : 'Gerar Novo Contrato de Matrícula'}
              </h3>
              <p className="text-xs text-slate-300">
                Os dados pessoais, turma, horário e pagamentos são puxados do sistema e podem ser ajustados abaixo antes da assinatura.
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

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {/* Manual Contract Number & Legacy Signed Toggle */}
          <div
            className={`p-4 rounded-2xl border grid grid-cols-1 md:grid-cols-12 gap-4 items-center transition ${
              manualSigned
                ? 'bg-emerald-50 border-emerald-300'
                : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="md:col-span-4">
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1 flex items-center gap-1">
                <Hash className="w-3.5 h-3.5 text-indigo-600" /> Número do Contrato *
              </label>
              <input
                type="text"
                value={contractNumber}
                onChange={(e) => setContractNumber(e.target.value)}
                placeholder="Ex: 045/2026 ou CTR-2026-0001"
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="md:col-span-8">
              <label className="flex items-start gap-2.5 cursor-pointer select-none p-2 rounded-xl hover:bg-white/60 transition">
                <input
                  type="checkbox"
                  checked={manualSigned}
                  onChange={(e) => setManualSigned(e.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-emerald-600 rounded"
                />
                <span className="text-xs">
                  <strong className="text-slate-900 flex items-center gap-1.5">
                    <FileCheck2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    Contrato já assinado manualmente (aluno antigo / papel)
                  </strong>
                  <span className="text-[11px] text-slate-600 block mt-0.5">
                    Marque para registrar apenas o número e os dados financeiros deste contrato, sem gerar nem abrir o modelo de contrato do sistema.
                  </span>
                </span>
              </label>
            </div>
          </div>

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
                    {s.name} {s.enrollmentNumber ? `[#${s.enrollmentNumber}]` : ''} ({s.courseName || 'Sem curso'})
                  </option>
                ))}
              </select>
            </div>

            {!manualSigned && (
              <>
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
                        {t.title} {t.isDefault ? '(Padrão do Sistema)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Representante Autorizado da Escola
                  </label>
                  <select
                    value={selectedRepName}
                    onChange={(e) => setSelectedRepName(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {representativePool.options.length === 0 && (
                      <option value="">Nenhum Diretor/Comercial/Secretária cadastrado</option>
                    )}
                    {representativePool.options.map((r) => (
                      <option key={r.id} value={r.name}>
                        {r.name} ({r.roleLabel}) {r.signatureDataUrl ? '✓ Assinatura' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}
          </div>

          {/* Automatic Pulled Data Summary Card */}
          {dataMap && (
            <div className="bg-emerald-50/50 border border-emerald-200 rounded-2xl p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-emerald-900 uppercase tracking-wider flex items-center gap-1.5 text-[11px]">
                  <UserCheck className="w-4 h-4 text-emerald-600" />
                  Dados Puxados Automaticamente do Cadastro
                </span>
                <span className="text-[11px] text-emerald-700 font-semibold">
                  Sem marcação manual de dias da semana
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-[11px] text-slate-700">
                <div className="bg-white p-2.5 rounded-xl border border-emerald-100">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Contratante & CPF</span>
                  <strong className="text-slate-900 block">{replacementMap['{{contratante.nome}}']}</strong>
                  <span className="font-mono">{replacementMap['{{contratante.cpf_cnpj}}']}</span>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-emerald-100">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Aluno & CPF</span>
                  <strong className="text-slate-900 block">{replacementMap['{{aluno.nome}}']}</strong>
                  <span className="font-mono">{replacementMap['{{aluno.cpf}}']}</span>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-emerald-100">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Endereço</span>
                  <span className="text-slate-800 line-clamp-2">{replacementMap['{{aluno.endereco}}']}</span>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-emerald-100">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Turma, Hora & Total</span>
                  <strong className="text-slate-900 block">
                    {replacementMap['{{plano.nome}}']} • {replacementMap['{{turma.horario}}']}
                  </strong>
                  <span className="font-mono text-emerald-700 font-bold">
                    {replacementMap['{{contrato.valor_parcela}}']}/mês • Total {replacementMap['{{contrato.valor_total}}']}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Seller & Default Witnesses Selection */}
          {!manualSigned && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-indigo-50/50 p-4 rounded-2xl border border-indigo-200/80 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" /> Consultor / Vendedor Responsável
                </label>
                <select
                  value={selectedSellerName}
                  onChange={(e) => setSelectedSellerName(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">— Em branco (não atribuído) —</option>
                  {consultorOptions.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name} ({s.roleLabel}{s.signatureEnabled && s.signatureDataUrl ? ' • Assinatura ✓' : ''})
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
          )}

          {/* Mandatory Fields Alert if missing */}
          {!manualSigned && missingAlerts.length > 0 && (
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
                        type="button"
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

          {/* Turma, Horário, Pormenores & Condições Financeiras */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 text-xs space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pb-3 border-b border-slate-100">
              <div>
                <span className="text-slate-500 font-bold block mb-1">Turma no Contrato</span>
                <input
                  type="text"
                  value={customClassName}
                  onChange={(e) => setCustomClassName(e.target.value)}
                  placeholder="Ex: ING-A1-NOTURNO"
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-semibold outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <span className="text-slate-500 font-bold block mb-1">Horário das Aulas</span>
                <input
                  type="text"
                  value={customScheduleTime}
                  onChange={(e) => setCustomScheduleTime(e.target.value)}
                  placeholder="Ex: 19:00 às 20:30 horas"
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono font-semibold outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <span className="text-slate-500 font-bold block mb-1">Pormenores / Observações Específicas</span>
                <input
                  type="text"
                  value={customNotes}
                  onChange={(e) => setCustomNotes(e.target.value)}
                  placeholder="Ex: Aulas VIP às sextas / bolsa parcial..."
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            {(coursePackages.length > 0 || packageName) && (
              <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-indigo-950">
                  <Package className="w-4 h-4 text-indigo-600 shrink-0" />
                  <div>
                    <span className="font-bold text-xs block">
                      {packageName ? `Pacote Vinculado: ${packageName}` : 'Aplicar Pacote / Combo Promocional'}
                    </span>
                    <span className="text-[11px] text-indigo-800">
                      Aplica automaticamente o nome do projeto, duração ({installments}x) e valor base do pacote no contrato.
                    </span>
                  </div>
                </div>
                {coursePackages.length > 0 && (
                  <select
                    value={selectedPackageId}
                    onChange={(e) => handleApplyPackage(e.target.value)}
                    className="px-3 py-1.5 bg-white border border-indigo-300 rounded-lg text-xs font-bold text-indigo-950 outline-none"
                  >
                    <option value="">Sem pacote vinculado...</option>
                    {coursePackages
                      .filter((p) => p.active !== false || p.id === selectedPackageId)
                      .map((p) => {
                        const s = resolvePackageSummary(p, courses);
                        return (
                          <option key={p.id} value={p.id}>
                            {p.name} ({s.effectiveMonths}m • {formatBrl(s.effectiveMonthlyFee)}/mês)
                          </option>
                        );
                      })}
                  </select>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
              <div>
                <span className="text-slate-500 font-bold block mb-1">Taxa Matrícula (R$)</span>
                <input
                  type="number"
                  step="0.01"
                  value={enrollmentFee}
                  onChange={(e) => setEnrollmentFee(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono font-bold tabular-nums outline-none"
                />
              </div>

              <div>
                <span className="text-slate-500 font-bold block mb-1">Parcelas (Meses)</span>
                <input
                  type="number"
                  min={1}
                  max={72}
                  value={installments}
                  onChange={(e) => setInstallments(Math.max(1, Number(e.target.value || 1)))}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono font-bold tabular-nums outline-none"
                />
              </div>

              <div>
                <span className="text-slate-500 font-bold block mb-1">Valor Tabela (R$)</span>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={originalInstallmentValue}
                  onChange={(e) => handleBaseFeeChange(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono font-semibold tabular-nums outline-none"
                />
              </div>

              <div>
                <span className="text-slate-500 font-bold block mb-1 flex items-center gap-1">
                  <Percent className="w-3 h-3 text-emerald-600" /> Desconto (%)
                </span>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  max={100}
                  value={discountPercent}
                  onChange={(e) => handleDiscountPercentChange(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-emerald-300 bg-emerald-50/40 rounded-lg font-mono font-bold text-emerald-800 tabular-nums outline-none"
                />
              </div>

              <div>
                <span className="text-slate-500 font-bold block mb-1">Valor Negociado (R$)</span>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={installmentValue}
                  onChange={(e) => handleNegotiatedFeeChange(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-indigo-300 bg-indigo-50/40 rounded-lg font-mono font-black text-indigo-900 tabular-nums outline-none"
                />
              </div>

              <div>
                <span className="text-slate-500 font-bold block mb-1">Total do Contrato</span>
                <span className="font-mono font-black tabular-nums text-emerald-700 text-base block pt-1">
                  {formatBRL(totalAmount)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] font-mono tabular-nums">
              <div>
                <span className="text-[10px] font-sans font-bold uppercase text-slate-400 block">Matrícula</span>
                <strong className="text-slate-900">{formatBRL(enrollmentFee || 0)}</strong>
              </div>
              <div>
                <span className="text-[10px] font-sans font-bold uppercase text-slate-400 block">
                  Valor do Curso ({installments}x)
                </span>
                <strong className="text-slate-900">{formatBRL(courseSubtotal)}</strong>
              </div>
              <div>
                <span className="text-[10px] font-sans font-bold uppercase text-slate-400 block">Valor de Material</span>
                <strong className="text-slate-900">{formatBRL(materialFee || 0)}</strong>
              </div>
              <div className="sm:text-right">
                <span className="text-[10px] font-sans font-bold uppercase text-indigo-700 block">Valor Total</span>
                <strong className="text-emerald-700 font-black">{formatBRL(totalAmount)}</strong>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <span className="text-slate-500 font-bold block mb-1">Dia Vencimento</span>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={dueDay}
                  onChange={(e) =>
                    setDueDay(Math.max(1, Math.min(31, Number(e.target.value || 1))))
                  }
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono font-bold tabular-nums outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <span className="text-slate-500 font-bold block mb-1">
                  Motivo / Campanha de Oferta (Opcional)
                  {originalInstallmentValue > installmentValue && (
                    <span className="ml-2 text-emerald-700 font-mono">
                      Economia de {formatBrl(originalInstallmentValue - installmentValue)}/mês
                    </span>
                  )}
                </span>
                <input
                  type="text"
                  value={discountReason}
                  onChange={(e) => setDiscountReason(e.target.value)}
                  placeholder="Ex: Campanha de Ofertas R$ 159,90, Convênio, Bolsa Indicação..."
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-7 gap-3 pt-2 border-t border-slate-100">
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
                <span className="text-slate-500 font-bold block mb-1">Valor Material (R$)</span>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={materialFee}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setMaterialFee(Math.max(0, Number(e.target.value || 0)))}
                  className="w-full px-2.5 py-1.5 border border-indigo-300 bg-indigo-50/40 rounded-lg font-mono font-bold text-indigo-900 tabular-nums outline-none"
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

          {/* Optional Per-Contract Text & Clause Customization OR Manual Signed Notice */}
          {manualSigned ? (
            <div className="p-5 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-start gap-3 text-xs text-emerald-900">
              <FileCheck2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h4 className="font-bold text-sm">Contrato Já Assinado Manualmente — Sem Abertura do Contrato do Sistema</h4>
                <p className="text-emerald-800 leading-relaxed">
                  O número <strong className="font-mono">{contractNumber || '(não informado)'}</strong> será salvo diretamente com status <strong>Assinado</strong>. Nenhum documento ou tela de assinatura eletrônica será gerado ou aberto pelo sistema.
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="bg-slate-50 rounded-2xl border border-slate-200 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setCustomizeTextsHere((prev) => !prev)}
                  className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-100 transition"
                >
                  <div>
                    <span className="text-xs font-extrabold text-slate-900">
                      Personalizar Textos e Cláusulas Apenas para Este Contrato (Opcional)
                    </span>
                    <p className="text-[11px] text-slate-500">
                      {customizeTextsHere
                        ? 'Editando cópia exclusiva deste contrato (o modelo padrão do sistema permanece intacto).'
                        : 'Clique se precisar adicionar, remover ou alterar cláusulas pontualmente para este aluno.'}
                    </p>
                  </div>
                  {customizeTextsHere ? (
                    <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                  )}
                </button>

                {customizeTextsHere && (
                  <div className="p-4 border-t border-slate-200 bg-white space-y-4">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                        Texto de Apresentação deste Contrato
                      </label>
                      <textarea
                        rows={3}
                        value={localPresentation}
                        onChange={(e) => setLocalPresentation(e.target.value)}
                        className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">
                        Cláusulas deste Contrato ({localClauses.length})
                      </span>
                      <button
                        type="button"
                        onClick={handleAddLocalClause}
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Nova Cláusula
                      </button>
                    </div>

                    <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                      {localClauses.map((cls, idx) => (
                        <div key={cls.id} className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={cls.title}
                              onChange={(e) => {
                                const copy = [...localClauses];
                                copy[idx] = { ...copy[idx], title: e.target.value };
                                setLocalClauses(copy);
                              }}
                              className="flex-1 px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900"
                            />
                            <button
                              type="button"
                              onClick={() => setLocalClauses((prev) => prev.filter((c) => c.id !== cls.id))}
                              className="p-1 text-rose-600 hover:bg-rose-50 rounded-lg"
                              title="Remover cláusula"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                          <textarea
                            rows={3}
                            value={cls.body}
                            onChange={(e) => {
                              const copy = [...localClauses];
                              copy[idx] = { ...copy[idx], body: e.target.value };
                              setLocalClauses(copy);
                            }}
                            className="w-full p-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-800"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Live Rendered Document Preview */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-indigo-600" />
                    <span>Prévia do Documento Oficial (Ficha de Matrícula + Cláusulas)</span>
                  </span>
                  <span className="font-mono text-slate-500 text-[11px] tabular-nums">{contractNumber}</span>
                </div>

                <div className="bg-slate-100 p-4 sm:p-6 rounded-2xl border border-slate-300 max-h-[380px] overflow-y-auto">
                  <div className="bg-white p-6 rounded-xl shadow-xs border border-slate-200 text-xs text-slate-800 leading-relaxed font-sans">
                    <div dangerouslySetInnerHTML={{ __html: renderedText }} />
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-slate-100 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="text-xs text-slate-500 font-medium">
            {manualSigned ? (
              <span>Modo: <strong>Contrato já assinado manualmente</strong></span>
            ) : (
              <span>Representante: <strong>{selectedRepName || selectedRepOpt?.name || '—'}</strong></span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition"
            >
              Cancelar
            </button>
            {!manualSigned && (
              <button
                type="button"
                onClick={() => handleGenerate('Rascunho')}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-xl transition"
              >
                Salvar Rascunho
              </button>
            )}
            <button
              type="button"
              onClick={() => handleGenerate(manualSigned ? 'Assinado' : 'Pendente')}
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition shadow-xs flex items-center space-x-2"
            >
              {manualSigned ? <FileCheck2 className="w-4 h-4" /> : <Send className="w-4 h-4" />}
              <span>
                {manualSigned
                  ? editingContract
                    ? 'Salvar Registro Manual'
                    : 'Registrar Contrato Já Assinado'
                  : editingContract
                  ? 'Salvar Alterações no Contrato'
                  : 'Gerar & Liberar p/ Assinatura'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
