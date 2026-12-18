import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Student,
  ClassItem,
  Course,
  Contract,
  SchoolInfo,
  Billet,
  Colaborador,
  UserAccount,
  SchoolRepresentative,
  StudentCourseEnrollment,
  CourseStudyMode,
  CoursePackage,
} from '../../types';
import {
  X,
  Save,
  Camera,
  Upload,
  QrCode,
  CheckCircle,
  Link as LinkIcon,
  Plus,
  Layers,
  BookOpen,
  User,
  MapPin,
  Users,
  CalendarClock,
  FileText,
  Search,
  Loader2,
  Edit3,
  Lock,
  GitBranch,
  RotateCcw,
  Calculator,
  Sparkles,
  AlertTriangle,
  Clock,
  Award,
  Trash2,
  ArrowRightCircle,
  FilePlus2,
  Package,
  Percent,
} from 'lucide-react';
import { toast } from 'sonner';
import { StudentPhotoModal } from '../estudante/StudentPhotoModal';
import { ResolvedImage } from './ResolvedImage';
import { attachPatchTargetToQueuedMedia } from '../../services/offlineStorage';
import { formatShortScheduleDays, sortClassesByWeekday } from '../../utils/classSorting';
import {
  maskCEP,
  maskCPF,
  maskCpfOrCnpj,
  maskPhone,
  maskRG,
  maskUF,
  normalizeEmail,
  STANDARD_PLACEHOLDERS,
} from '../../utils/masks';
import { fetchAddressByCep } from '../../utils/cep';
import {
  calculateInstallmentEndDate,
  calculateInstallmentScheduleDates,
  formatBRL,
  formatDateBRL,
  getCertificateReleaseStatus,
  getEnrollmentFeeStatusInfo,
  parseNumericMaterialFallback,
} from '../../utils/contractEngine';
import {
  getEligibleConsultores,
  getEligibleSchoolRepresentatives,
  isGenericSellerPlaceholder,
  isStudentSelfResponsible,
  normalizeCourseEnrollmentStatuses,
  resolveStudentEnrolledCourses,
  summarizeContractedCourses,
} from '../../utils/staffHelpers';
import {
  computeDiscountFromPrice,
  computePriceFromDiscount,
  formatBrl,
  resolvePackageSummary,
} from '../../utils/pricingHelpers';

const WEEKDAYS_OPTIONS = [
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
  'Domingo',
];

interface Props {
  student: Student | null;
  classes: ClassItem[];
  courses?: Course[];
  coursePackages?: CoursePackage[];
  contracts?: Contract[];
  billets?: Billet[];
  schoolInfo?: SchoolInfo;
  colaboradores?: Colaborador[];
  userAccounts?: UserAccount[];
  representatives?: SchoolRepresentative[];
  onClose: () => void;
  onSave: (id: string, updates: Partial<Student>) => void;
  onUpdateClass?: (classId: string, updates: Partial<ClassItem>) => void;
  onUpdateContract?: (contractId: string, updates: Partial<Contract>) => void;
  onCreateContractVersion?: (contractId: string, createdBy?: string) => Contract | undefined;
  onCreateContractForStudent?: (student: Student) => Contract | undefined;
  onOpenContractAddendum?: (contract: Contract) => void;
  onAddModuleToCourse?: (
    courseIdOrName: string,
    moduleName: string
  ) => { course: Course; added: boolean } | null;
}

type EditTab = 'pessoal' | 'endereco' | 'responsaveis' | 'turma_horarios' | 'contratual';

export const EditStudentModal: React.FC<Props> = ({
  student,
  classes,
  courses = [],
  coursePackages = [],
  contracts = [],
  billets = [],
  schoolInfo,
  colaboradores = [],
  userAccounts = [],
  representatives = [],
  onClose,
  onSave,
  onUpdateClass,
  onUpdateContract,
  onCreateContractVersion,
  onCreateContractForStudent,
  onOpenContractAddendum,
  onAddModuleToCourse,
}) => {
  if (!student) return null;

  const [activeTab, setActiveTab] = useState<EditTab>('pessoal');

  // --- Dados Pessoais ---
  const [name, setName] = useState(student.name || '');
  const [enrollmentNumber, setEnrollmentNumber] = useState(student.enrollmentNumber || '');
  const [cpf, setCpf] = useState(maskCPF(student.cpf || ''));
  const [rg, setRg] = useState(maskRG(student.rg || ''));
  const [birthDate, setBirthDate] = useState(student.birthDate || '2005-01-01');
  const [gender, setGender] = useState<Student['gender']>(student.gender || 'Feminino');
  const [profession, setProfession] = useState(student.profession || '');
  const [email, setEmail] = useState(normalizeEmail(student.email || ''));
  const [phone, setPhone] = useState(maskPhone(student.phone || ''));
  const [status, setStatus] = useState<Student['status']>(student.status);
  const [notes, setNotes] = useState(student.notes || '');
  const [photoUrl, setPhotoUrl] = useState(student.photoUrl || '');

  // --- Endereço & CEP ---
  const [zip, setZip] = useState(maskCEP(student.address?.zip || ''));
  const [street, setStreet] = useState(student.address?.street || '');
  const [number, setNumber] = useState(student.address?.number || '');
  const [complement, setComplement] = useState(student.address?.complement || '');
  const [neighborhood, setNeighborhood] = useState(student.address?.neighborhood || '');
  const [city, setCity] = useState(student.address?.city || '');
  const [stateUf, setStateUf] = useState(maskUF(student.address?.state || ''));
  const [loadingCep, setLoadingCep] = useState(false);
  const [cepAutoResolved, setCepAutoResolved] = useState(false);
  const [manualAddressEdit, setManualAddressEdit] = useState(true);
  const [cepStatusMessage, setCepStatusMessage] = useState<string | null>(null);
  const lastFetchedCepRef = useRef<string>('');
  const numberInputRef = useRef<HTMLInputElement>(null);

  const initialSelfResp = isStudentSelfResponsible(student.parent, student);
  const [isSelfResponsible, setIsSelfResponsible] = useState<boolean>(initialSelfResp);
  const [parentName, setParentName] = useState(
    initialSelfResp ? student.name || '' : student.parent?.name || ''
  );
  const [parentCpf, setParentCpf] = useState(
    maskCpfOrCnpj(initialSelfResp ? student.cpf || '' : student.parent?.cpf || '')
  );
  const [parentRg, setParentRg] = useState(
    maskRG(initialSelfResp ? student.rg || '' : student.parent?.rg || '')
  );
  const [parentProfession, setParentProfession] = useState(
    initialSelfResp ? student.profession || '' : student.parent?.profession || ''
  );
  const [parentBirthDate, setParentBirthDate] = useState(
    initialSelfResp ? student.birthDate || '' : student.parent?.birthDate || ''
  );
  const [parentRelationship, setParentRelationship] = useState(
    initialSelfResp ? 'Próprio' : student.parent?.relationship || 'Mãe'
  );
  const [parentPhone, setParentPhone] = useState(
    maskPhone(initialSelfResp ? student.phone || '' : student.parent?.phone || '')
  );
  const [parentEmail, setParentEmail] = useState(
    normalizeEmail(initialSelfResp ? student.email || '' : student.parent?.email || '')
  );
  const [isFinancialResponsible, setIsFinancialResponsible] = useState(
    !initialSelfResp && Boolean(student.parent?.isFinancialResponsible)
  );

  // --- Turma, Cursos (Simultâneos / Sequenciais) & Horários ---
  const [enrolledCourses, setEnrolledCourses] = useState<StudentCourseEnrollment[]>(() =>
    resolveStudentEnrolledCourses(student, classes, courses)
  );
  const [showAddCoursePanel, setShowAddCoursePanel] = useState(false);
  const [draftCourseName, setDraftCourseName] = useState('');
  const [draftClassId, setDraftClassId] = useState('');
  const [draftInitialModule, setDraftInitialModule] = useState('');
  const [draftMode, setDraftMode] = useState<CourseStudyMode>('simultaneo');
  const [draftDurationMonths, setDraftDurationMonths] = useState<number>(12);
  const [draftMonthlyFee, setDraftMonthlyFee] = useState<number>(0);

  const [classId, setClassId] = useState(student.classId || '');
  const [individualCourseName, setIndividualCourseName] = useState(
    student.individualCourseName || student.courseName || ''
  );
  const [currentModule, setCurrentModule] = useState(student.currentModule || '');
  const [showAddModuleBox, setShowAddModuleBox] = useState(false);
  const [newModuleName, setNewModuleName] = useState('');
  const [addModuleTargetCourse, setAddModuleTargetCourse] = useState<string>('');

  const initialClassObj = useMemo(
    () => classes.find((c) => c.id === student.classId),
    [classes, student.classId]
  );
  const [useCustomSchedule, setUseCustomSchedule] = useState(
    Boolean(
      (student.customScheduleDays && student.customScheduleDays.length > 0) ||
        student.customScheduleTime ||
        student.customRoom
    )
  );
  const [scheduleDays, setScheduleDays] = useState<string[]>(
    student.customScheduleDays && student.customScheduleDays.length > 0
      ? student.customScheduleDays
      : initialClassObj?.scheduleDays || []
  );
  const [scheduleTime, setScheduleTime] = useState(
    student.customScheduleTime || initialClassObj?.scheduleTime || ''
  );
  const [scheduleRoom, setScheduleRoom] = useState(
    student.customRoom || initialClassObj?.room || ''
  );
  const [alsoUpdateClassSchedule, setAlsoUpdateClassSchedule] = useState(false);

  const studentContracts = useMemo(
    () => contracts.filter((c) => c.studentId === student.id),
    [contracts, student.id]
  );
  const [selectedContractId, setSelectedContractId] = useState<string>(
    studentContracts[0]?.id || ''
  );

  const selectedContract = useMemo(
    () =>
      studentContracts.find((c) => c.id === selectedContractId) ||
      studentContracts[0] ||
      null,
    [studentContracts, selectedContractId]
  );

  const isContractImmutable = Boolean(
    selectedContract && selectedContract.isLockedSigned && !selectedContract.manualSigned
  );

  // --- Dados da Matrícula (separados das parcelas mensais) ---
  const studentBillets = useMemo(
    () => billets.filter((b) => b.studentId === student.id),
    [billets, student.id]
  );

  const [enrollmentDate, setEnrollmentDate] = useState(
    (student.enrollmentDate || '').split('T')[0] || new Date().toISOString().split('T')[0]
  );
  const [enrollmentFee, setEnrollmentFee] = useState<number>(
    Number(student.enrollmentFee ?? selectedContract?.enrollmentFee ?? 0)
  );
  const [enrollmentDueDate, setEnrollmentDueDate] = useState(
    (student.enrollmentDueDate || selectedContract?.enrollmentDueDate || student.enrollmentDate || '').split('T')[0] || ''
  );
  const [enrollmentPaymentStatus, setEnrollmentPaymentStatus] = useState<'Pago' | 'Agendado'>(() =>
    getEnrollmentFeeStatusInfo({
      enrollmentPaymentStatus:
        student.enrollmentPaymentStatus || selectedContract?.enrollmentPaymentStatus,
      enrollmentDueDate:
        student.enrollmentDueDate || selectedContract?.enrollmentDueDate || student.enrollmentDate,
      enrollmentDate: student.enrollmentDate,
      studentBillets,
    }).rawStatus
  );
  const [packageId, setPackageId] = useState<string>(
    student.packageId || selectedContract?.packageId || ''
  );
  const [packageName, setPackageName] = useState<string>(
    student.packageName || selectedContract?.packageName || ''
  );
  const [packageDurationMonths, setPackageDurationMonths] = useState<number | undefined>(
    student.packageDurationMonths ?? (student.packageId ? selectedContract?.installments : undefined)
  );
  const [baseMonthlyFee, setBaseMonthlyFee] = useState<number>(() =>
    Number(
      student.baseMonthlyFee ??
        selectedContract?.originalInstallmentValue ??
        student.monthlyFee ??
        selectedContract?.installmentValue ??
        0
    )
  );
  const [monthlyFee, setMonthlyFee] = useState<number>(
    Number(student.monthlyFee || selectedContract?.installmentValue || 0)
  );
  const [discountPercent, setDiscountPercent] = useState<number>(() => {
    const orig = Number(
      student.baseMonthlyFee ??
        selectedContract?.originalInstallmentValue ??
        student.monthlyFee ??
        selectedContract?.installmentValue ??
        0
    );
    const fin = Number(student.monthlyFee || selectedContract?.installmentValue || 0);
    return (
      student.discountPercent ??
      selectedContract?.discountPercent ??
      computeDiscountFromPrice(orig, fin).discountPercent
    );
  });
  const [discountReason, setDiscountReason] = useState<string>(
    student.discountReason || selectedContract?.discountReason || ''
  );
  const [dueDay, setDueDay] = useState<number>(
    Math.max(1, Math.min(31, Number(selectedContract?.dueDay || student.dueDay || 10)))
  );

  const enrollmentStatusInfo = useMemo(
    () =>
      getEnrollmentFeeStatusInfo({
        enrollmentPaymentStatus,
        enrollmentDueDate,
        enrollmentDate,
        studentBillets,
      }),
    [enrollmentPaymentStatus, enrollmentDueDate, enrollmentDate, studentBillets]
  );

  const eligibleConsultores = useMemo(
    () =>
      getEligibleConsultores({
        colaboradores,
        userAccounts,
        representatives,
        schoolInfo,
      }),
    [colaboradores, userAccounts, representatives, schoolInfo]
  );

  const repPool = useMemo(
    () =>
      getEligibleSchoolRepresentatives({
        colaboradores,
        userAccounts,
        representatives,
        schoolInfo,
      }),
    [colaboradores, userAccounts, representatives, schoolInfo]
  );

  const [ctrNumber, setCtrNumber] = useState(selectedContract?.contractNumber || '');
  const [ctrStatus, setCtrStatus] = useState<Contract['status']>(
    selectedContract?.status || 'Pendente'
  );
  const [ctrResponsibleName, setCtrResponsibleName] = useState(
    selectedContract?.responsibleName ||
      (initialSelfResp ? student.name : student.parent?.name) ||
      student.name ||
      ''
  );
  const [ctrResponsibleCpf, setCtrResponsibleCpf] = useState(
    maskCpfOrCnpj(
      selectedContract?.responsibleCpf ||
        (initialSelfResp ? student.cpf : student.parent?.cpf) ||
        student.cpf ||
        ''
    )
  );
  const [ctrStartDate, setCtrStartDate] = useState(
    (selectedContract?.entryPaymentDate || selectedContract?.startDate || '').split('T')[0] || ''
  );
  const initialExplicitMatFee = selectedContract?.materialFee ?? student.materialFee;
  const initialLegacyMatMethod =
    selectedContract?.materialPaymentMethod || student.materialPaymentMethod || '';
  const initialLegacyMatFee =
    initialExplicitMatFee === undefined ? parseNumericMaterialFallback(initialLegacyMatMethod) : 0;
  const initialResolvedMatFee = Number((initialExplicitMatFee ?? initialLegacyMatFee ?? 0).toFixed(2));
  const initialEnrFee = Number(selectedContract?.enrollmentFee ?? student.enrollmentFee ?? 0);
  const initialInstCount = Number(selectedContract?.installments || 12);
  const initialInstVal = Number(selectedContract?.installmentValue || student.monthlyFee || 0);

  const [ctrInstallments, setCtrInstallments] = useState<number>(initialInstCount);
  const [ctrInstallmentValue, setCtrInstallmentValue] = useState<number>(initialInstVal);
  const [ctrTotalAmount, setCtrTotalAmount] = useState<number>(() => {
    const storedTotal = Number(selectedContract?.totalAmount || 0);
    if (initialLegacyMatFee > 0 || storedTotal <= 0) {
      return Number(
        (initialEnrFee + initialInstCount * initialInstVal + initialResolvedMatFee).toFixed(2)
      );
    }
    return storedTotal;
  });
  const [ctrDueDay, setCtrDueDay] = useState<number>(
    Math.max(1, Math.min(31, Number(selectedContract?.dueDay || student.dueDay || 10)))
  );
  const [ctrPaymentMethod, setCtrPaymentMethod] = useState(
    selectedContract?.paymentMethod || 'PIX'
  );
  const [ctrEntryPaymentDate, setCtrEntryPaymentDate] = useState(
    (selectedContract?.entryPaymentDate || selectedContract?.startDate || '').split('T')[0] || ''
  );
  const [ctrEndDate, setCtrEndDate] = useState(() => {
    const existingEnd = (selectedContract?.endDate || '').split('T')[0] || '';
    if (existingEnd) return existingEnd;
    const baseDate =
      (selectedContract?.entryPaymentDate || selectedContract?.startDate || '').split('T')[0] || '';
    return calculateInstallmentEndDate(baseDate, Number(selectedContract?.installments || 12));
  });
  const [ctrAdminFee, setCtrAdminFee] = useState<number>(
    Number(selectedContract?.administrativeFee || 0)
  );
  const [ctrPunctualityDiscount, setCtrPunctualityDiscount] = useState<number>(
    Number(selectedContract?.punctualityDiscountPercent ?? 10)
  );
  const [ctrMaterialFee, setCtrMaterialFee] = useState<number>(initialResolvedMatFee);
  const [ctrWorkbooksCount, setCtrWorkbooksCount] = useState<number>(
    Number(selectedContract?.workbooksCount ?? student.workbooksCount ?? 4)
  );
  const [ctrMaterialPaymentMethod, setCtrMaterialPaymentMethod] = useState(
    initialLegacyMatFee > 0
      ? selectedContract?.paymentMethod || 'Boleto'
      : initialLegacyMatMethod || 'Isento'
  );
  const [ctrMaterialInstallments, setCtrMaterialInstallments] = useState<number>(
    Number(selectedContract?.materialInstallments ?? student.materialInstallments ?? 0)
  );
  const lastSyncedTotalInputsRef = useRef({
    contractId: selectedContract?.id || '',
    enrollmentFee: initialEnrFee,
    installments: initialInstCount,
    installmentValue: initialInstVal,
    materialFee: initialResolvedMatFee,
  });
  const [ctrSellerName, setCtrSellerName] = useState(() =>
    isGenericSellerPlaceholder(selectedContract?.sellerName) ? '' : selectedContract?.sellerName || ''
  );
  const [ctrSchoolRepName, setCtrSchoolRepName] = useState(
    selectedContract?.schoolRepresentativeName || repPool.defaultName || ''
  );
  const [ctrNotes, setCtrNotes] = useState(selectedContract?.notes || '');

  const calculatedCtrEndDate = useMemo(
    () =>
      calculateInstallmentEndDate(
        ctrEntryPaymentDate || ctrStartDate,
        ctrInstallments
      ),
    [ctrEntryPaymentDate, ctrStartDate, ctrInstallments]
  );

  const installmentSchedule = useMemo(
    () =>
      calculateInstallmentScheduleDates(
        ctrEntryPaymentDate || ctrStartDate || enrollmentDate,
        ctrInstallments,
        ctrDueDay
      ),
    [ctrEntryPaymentDate, ctrStartDate, enrollmentDate, ctrInstallments, ctrDueDay]
  );

  const certificateRelease = useMemo(
    () => getCertificateReleaseStatus(student.id, billets, selectedContract),
    [student.id, billets, selectedContract]
  );

  // Propaga dados do aluno automaticamente quando "Próprio responsável (+18)" está marcado
  useEffect(() => {
    if (isSelfResponsible) {
      setParentName(name.trim());
      setParentCpf(maskCpfOrCnpj(cpf));
      setParentRg(maskRG(rg));
      setParentProfession(profession);
      setParentBirthDate(birthDate);
      setParentRelationship('Próprio');
      setParentPhone(maskPhone(phone));
      setParentEmail(normalizeEmail(email));
      setIsFinancialResponsible(false);
    }
  }, [isSelfResponsible, name, cpf, rg, birthDate, profession, phone, email]);

  // Mantém Contratante do contrato sincronizado com a Ficha (responsável ou aluno +18)
  useEffect(() => {
    if (isContractImmutable) return;
    if (isSelfResponsible) {
      setCtrResponsibleName(name.trim());
      setCtrResponsibleCpf(maskCpfOrCnpj(cpf));
    } else if (isFinancialResponsible && parentName.trim()) {
      setCtrResponsibleName(parentName.trim());
      setCtrResponsibleCpf(maskCpfOrCnpj(parentCpf || cpf));
    } else {
      setCtrResponsibleName(name.trim());
      setCtrResponsibleCpf(maskCpfOrCnpj(cpf));
    }
  }, [isContractImmutable, isSelfResponsible, isFinancialResponsible, name, cpf, parentName, parentCpf]);

  // Sincroniza campos quando o usuário troca de contrato no seletor
  useEffect(() => {
    if (!selectedContract) return;
    const nextDue = Math.max(1, Math.min(31, Number(selectedContract.dueDay || dueDay || 10)));
    const nextInst = Number(selectedContract.installments || 12);
    const nextStart = (selectedContract.entryPaymentDate || selectedContract.startDate || '').split('T')[0] || '';
    const nextEntry = (selectedContract.entryPaymentDate || selectedContract.startDate || '').split('T')[0] || '';
    const nextEnd =
      (selectedContract.endDate || '').split('T')[0] ||
      calculateInstallmentEndDate(nextEntry || nextStart, nextInst);

    setCtrNumber(selectedContract.contractNumber || '');
    setCtrStatus(selectedContract.status || 'Pendente');
    setCtrResponsibleName(
      selectedContract.responsibleName ||
        (isSelfResponsible ? name.trim() : parentName.trim()) ||
        name.trim()
    );
    setCtrResponsibleCpf(
      maskCpfOrCnpj(
        selectedContract.responsibleCpf ||
          (isSelfResponsible ? cpf : parentCpf || cpf)
      )
    );
    setCtrStartDate(nextStart);
    setCtrEndDate(nextEnd);
    const nextEnrFee = Number(selectedContract.enrollmentFee ?? student.enrollmentFee ?? 0);
    const nextInstVal = Number(selectedContract.installmentValue || 0);
    const explicitMat = selectedContract.materialFee ?? student.materialFee;
    const rawMatPay = selectedContract.materialPaymentMethod || student.materialPaymentMethod || '';
    const legacyMat = explicitMat === undefined ? parseNumericMaterialFallback(rawMatPay) : 0;
    const nextMatFee = Number((explicitMat ?? legacyMat ?? 0).toFixed(2));
    const storedTotal = Number(selectedContract.totalAmount || 0);
    const nextTotal =
      legacyMat > 0 || storedTotal <= 0
        ? Number((nextEnrFee + nextInst * nextInstVal + nextMatFee).toFixed(2))
        : storedTotal;

    setEnrollmentFee(nextEnrFee);
    if (selectedContract.enrollmentDueDate) {
      setEnrollmentDueDate(selectedContract.enrollmentDueDate.split('T')[0]);
    }
    if (selectedContract.enrollmentPaymentStatus) {
      setEnrollmentPaymentStatus(selectedContract.enrollmentPaymentStatus);
    }
    setCtrInstallments(nextInst);
    setCtrInstallmentValue(nextInstVal);
    const origVal = Number(
      selectedContract.originalInstallmentValue ??
        selectedContract.installmentValue ??
        student.baseMonthlyFee ??
        0
    );
    setBaseMonthlyFee(origVal);
    setDiscountPercent(
      selectedContract.discountPercent ??
        computeDiscountFromPrice(origVal, nextInstVal).discountPercent
    );
    setDiscountReason(selectedContract.discountReason || student.discountReason || '');
    if (selectedContract.packageId) setPackageId(selectedContract.packageId);
    if (selectedContract.packageName) setPackageName(selectedContract.packageName);
    lastSyncedTotalInputsRef.current = {
      contractId: selectedContract.id,
      enrollmentFee: nextEnrFee,
      installments: nextInst,
      installmentValue: nextInstVal,
      materialFee: nextMatFee,
    };
    setCtrTotalAmount(nextTotal);
    setCtrDueDay(nextDue);
    setDueDay(nextDue);
    setCtrPaymentMethod(selectedContract.paymentMethod || 'PIX');
    setCtrEntryPaymentDate(nextEntry);
    setCtrAdminFee(Number(selectedContract.administrativeFee || 0));
    setCtrPunctualityDiscount(Number(selectedContract.punctualityDiscountPercent ?? 10));
    setCtrMaterialFee(nextMatFee);
    setCtrWorkbooksCount(Number(selectedContract.workbooksCount ?? student.workbooksCount ?? 4));
    setCtrMaterialPaymentMethod(
      legacyMat > 0 ? selectedContract.paymentMethod || 'Boleto' : rawMatPay || 'Isento'
    );
    setCtrMaterialInstallments(Number(selectedContract.materialInstallments ?? student.materialInstallments ?? 0));
    setCtrSellerName(
      isGenericSellerPlaceholder(selectedContract.sellerName) ? '' : selectedContract.sellerName || ''
    );
    setCtrSchoolRepName(selectedContract.schoolRepresentativeName || repPool.defaultName || '');
    setCtrNotes(selectedContract.notes || '');
  }, [selectedContract?.id]);

  // Mantém Valor Total sempre recalculado automaticamente quando Matrícula, Parcelas, Valor da Parcela ou Valor do Material mudar
  useEffect(() => {
    if (isContractImmutable) return;
    const prev = lastSyncedTotalInputsRef.current;
    const currContractId = selectedContract?.id || '';
    if (prev.contractId !== currContractId) {
      lastSyncedTotalInputsRef.current = {
        contractId: currContractId,
        enrollmentFee,
        installments: ctrInstallments,
        installmentValue: ctrInstallmentValue,
        materialFee: ctrMaterialFee,
      };
      return;
    }
    const changed =
      prev.enrollmentFee !== enrollmentFee ||
      prev.installments !== ctrInstallments ||
      prev.installmentValue !== ctrInstallmentValue ||
      prev.materialFee !== ctrMaterialFee;
    if (!changed) return;

    lastSyncedTotalInputsRef.current = {
      contractId: currContractId,
      enrollmentFee,
      installments: ctrInstallments,
      installmentValue: ctrInstallmentValue,
      materialFee: ctrMaterialFee,
    };
    const nextAutoTotal = Number(
      (
        Math.max(0, Number(enrollmentFee || 0)) +
        Math.max(0, Number(ctrInstallments || 0)) * Math.max(0, Number(ctrInstallmentValue || 0)) +
        Math.max(0, Number(ctrMaterialFee || 0))
      ).toFixed(2)
    );
    setCtrTotalAmount(nextAutoTotal);
  }, [
    selectedContract?.id,
    isContractImmutable,
    enrollmentFee,
    ctrInstallments,
    ctrInstallmentValue,
    ctrMaterialFee,
  ]);

  // Photo modal state
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [photoModalTab, setPhotoModalTab] = useState<'webcam' | 'upload' | 'qrcode' | 'url'>('webcam');

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === classId),
    [classes, classId]
  );

  const courseSummary = useMemo(
    () => summarizeContractedCourses(enrolledCourses),
    [enrolledCourses]
  );

  const syncPrimaryFieldsFromEnrolledList = (list: StudentCourseEnrollment[]) => {
    const primary =
      list.find((ec) => ec.status === 'Em andamento' && ec.isPrimary) ||
      list.find((ec) => ec.status === 'Em andamento') ||
      list[0];
    if (!primary) return;
    if (primary.classId) setClassId(primary.classId);
    if (primary.courseName) setIndividualCourseName(primary.courseName);
    setCurrentModule(primary.currentModule || primary.initialModule || '');
    if (primary.scheduleDays) setScheduleDays(primary.scheduleDays);
    if (primary.scheduleTime !== undefined) setScheduleTime(primary.scheduleTime || '');
    if (primary.room !== undefined) setScheduleRoom(primary.room || '');
  };

  const syncContractTotalsFromCourseList = (list: StudentCourseEnrollment[]) => {
    const summary = summarizeContractedCourses(list);
    if (isContractImmutable) return;
    if (list.length > 0) {
      const nextMonths = Math.max(1, summary.totalDurationMonths);
      const nextEqFee = summary.equivalentMonthlyFee || monthlyFee;
      const nextTotal = Number(
        (Number(enrollmentFee || 0) + summary.totalTuitionAmount + Number(ctrMaterialFee || 0)).toFixed(2)
      );
      setCtrInstallments(nextMonths);
      setCtrInstallmentValue(nextEqFee);
      setMonthlyFee(nextEqFee);
      setCtrTotalAmount(nextTotal);
      const computedEnd = calculateInstallmentEndDate(
        ctrEntryPaymentDate || ctrStartDate || enrollmentDate,
        nextMonths
      );
      if (computedEnd) setCtrEndDate(computedEnd);
    }
  };

  const applyEnrolledCourseUpdate = (
    nextList: StudentCourseEnrollment[],
    recalcContract = false
  ) => {
    const normalized = normalizeCourseEnrollmentStatuses(nextList);
    setEnrolledCourses(normalized);
    syncPrimaryFieldsFromEnrolledList(normalized);
    if (recalcContract) {
      syncContractTotalsFromCourseList(normalized);
    }
  };

  const handleSelectClass = (newClassId: string) => {
    setClassId(newClassId);
    const nextCls = classes.find((c) => c.id === newClassId);
    if (nextCls && !useCustomSchedule) {
      setScheduleDays(nextCls.scheduleDays || []);
      setScheduleTime(nextCls.scheduleTime || '');
      setScheduleRoom(nextCls.room || '');
    }
    if (enrolledCourses.length > 0) {
      const primaryIdx = enrolledCourses.findIndex(
        (ec) => ec.status === 'Em andamento' && ec.isPrimary
      );
      const fallbackIdx =
        primaryIdx >= 0
          ? primaryIdx
          : Math.max(
              0,
              enrolledCourses.findIndex((ec) => ec.status === 'Em andamento')
            );
      const nextList = enrolledCourses.map((item, idx) =>
        idx === fallbackIdx
          ? {
              ...item,
              classId: newClassId,
              className: nextCls?.name || item.className,
              scheduleDays: !useCustomSchedule && nextCls ? nextCls.scheduleDays : item.scheduleDays,
              scheduleTime: !useCustomSchedule && nextCls ? nextCls.scheduleTime : item.scheduleTime,
              room: !useCustomSchedule && nextCls ? nextCls.room : item.room,
            }
          : item
      );
      setEnrolledCourses(normalizeCourseEnrollmentStatuses(nextList));
    }
  };

  const effectiveCourseName = (individualCourseName || selectedClass?.courseName || '').trim();

  const registeredCourseOptions = useMemo(() => {
    const map = new Map<string, string>();
    const addUnique = (raw?: string) => {
      const clean = String(raw || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!map.has(key)) map.set(key, clean);
    };
    courses.forEach((c) => addUnique(c.name));
    classes.forEach((c) => addUnique(c.courseName));
    addUnique(student.individualCourseName);
    addUnique(student.courseName);
    addUnique(individualCourseName);
    return Array.from(map.values());
  }, [courses, classes, student.individualCourseName, student.courseName, individualCourseName]);

  const matchedCourse = useMemo(() => {
    const norm = effectiveCourseName.toLowerCase();
    if (norm) {
      const byName = courses.find((c) => (c.name || '').trim().toLowerCase() === norm);
      if (byName) return byName;
    }
    if (selectedClass?.courseId) {
      return courses.find((c) => c.id === selectedClass.courseId);
    }
    return undefined;
  }, [courses, effectiveCourseName, selectedClass]);

  const draftMatchedCourse = useMemo(() => {
    const clean = draftCourseName.trim().toLowerCase();
    if (!clean) return undefined;
    return courses.find((c) => (c.name || '').trim().toLowerCase() === clean);
  }, [courses, draftCourseName]);

  const handleOpenAddCoursePanel = () => {
    const firstCourse = courses[0];
    const defaultClass = classes[0];
    const seedCourse = firstCourse?.name || defaultClass?.courseName || '';
    const matchingClass =
      classes.find((c) => c.courseName?.toLowerCase() === seedCourse.toLowerCase()) ||
      defaultClass;
    const matchedC = courses.find(
      (cr) => cr.name?.toLowerCase() === (matchingClass?.courseName || seedCourse).toLowerCase()
    );
    setDraftCourseName(matchingClass?.courseName || seedCourse);
    setDraftClassId(matchingClass?.id || '');
    setDraftInitialModule(matchedC?.modules?.[0] || '');
    setDraftDurationMonths(Math.max(1, Number(matchedC?.durationMonths || 12)));
    setDraftMonthlyFee(Number(matchedC?.monthlyFee ?? monthlyFee ?? 0));
    setDraftMode(
      enrolledCourses.some((ec) => ec.mode === 'sequencial') ? 'sequencial' : 'simultaneo'
    );
    setShowAddCoursePanel((prev) => !prev);
  };

  const handleAddCourseToStudent = () => {
    const chosenClass = classes.find((c) => c.id === draftClassId);
    const chosenCourseName = (draftCourseName || chosenClass?.courseName || '').trim();
    if (!chosenCourseName) {
      toast.error('Selecione o curso para adicionar.');
      return;
    }
    const matchedC = courses.find(
      (cr) => (cr.name || '').trim().toLowerCase() === chosenCourseName.toLowerCase()
    );
    const durMonths = Math.max(1, Number(draftDurationMonths || matchedC?.durationMonths || 12));
    const mFee = Math.max(0, Number(draftMonthlyFee ?? matchedC?.monthlyFee ?? 0));
    const newItem: StudentCourseEnrollment = {
      id: `enr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      courseId: matchedC?.id || chosenClass?.courseId,
      courseName: chosenCourseName,
      classId: chosenClass?.id || undefined,
      className: chosenClass?.name || undefined,
      initialModule: draftInitialModule.trim() || undefined,
      currentModule: draftInitialModule.trim() || undefined,
      mode: draftMode,
      sequenceOrder: enrolledCourses.length + 1,
      status: draftMode === 'sequencial' && enrolledCourses.some((c) => c.status === 'Em andamento' && c.mode === 'sequencial')
        ? 'Aguardando'
        : 'Em andamento',
      scheduleDays: chosenClass?.scheduleDays || [],
      scheduleTime: chosenClass?.scheduleTime || '',
      room: chosenClass?.room || '',
      durationMonths: durMonths,
      monthlyFee: mFee,
      totalCourseAmount: Number((durMonths * mFee).toFixed(2)),
      isPrimary: enrolledCourses.length === 0,
    };

    const nextList = [...enrolledCourses, newItem];
    applyEnrolledCourseUpdate(nextList, true);
    setShowAddCoursePanel(false);
    toast.success(`Curso "${chosenCourseName}" adicionado (${draftMode === 'sequencial' ? 'Sequencial' : 'Simultâneo'})!`);
  };

  const handleUpdateCourseItem = (
    itemId: string,
    patch: Partial<StudentCourseEnrollment>,
    recalcContract = false
  ) => {
    const nextList = enrolledCourses.map((ec) => {
      if (ec.id !== itemId) return ec;
      const merged = { ...ec, ...patch };
      const months = Math.max(1, Number(merged.durationMonths || 12));
      const fee = Math.max(0, Number(merged.monthlyFee || 0));
      merged.totalCourseAmount = Number((months * fee).toFixed(2));
      return merged;
    });
    applyEnrolledCourseUpdate(nextList, recalcContract);
  };

  const handleRemoveCourseItem = (itemId: string) => {
    if (enrolledCourses.length <= 1) {
      toast.warning('O aluno precisa manter ao menos 1 curso vinculado.');
      return;
    }
    const filtered = enrolledCourses.filter((ec) => ec.id !== itemId);
    if (!filtered.some((ec) => ec.isPrimary)) {
      filtered[0] = { ...filtered[0], isPrimary: true };
    }
    applyEnrolledCourseUpdate(filtered, true);
  };

  const handleSetAllCoursesMode = (mode: CourseStudyMode) => {
    const nextList = enrolledCourses.map((ec, idx) => ({
      ...ec,
      mode,
      status:
        ec.status === 'Concluído'
          ? ('Concluído' as const)
          : mode === 'simultaneo'
          ? ('Em andamento' as const)
          : idx === 0
          ? ('Em andamento' as const)
          : ('Aguardando' as const),
    }));
    applyEnrolledCourseUpdate(nextList, true);
    toast.info(
      mode === 'simultaneo'
        ? 'Modo alterado para Simultâneo: todas as turmas ficam ativas ao mesmo tempo.'
        : 'Modo alterado para Sequencial: apenas a turma vigente fica ativa por vez.'
    );
  };

  const handleAdvanceSequentialCourse = (currentActiveId: string) => {
    let activatedNext = false;
    const nextList = enrolledCourses.map((ec) => {
      if (ec.id === currentActiveId) {
        return { ...ec, status: 'Concluído' as const, isPrimary: false };
      }
      if (!activatedNext && ec.status === 'Aguardando') {
        activatedNext = true;
        return { ...ec, status: 'Em andamento' as const, isPrimary: true };
      }
      return ec;
    });
    applyEnrolledCourseUpdate(nextList, false);
    toast.success('Turma vigente concluída e próxima turma sequencial ativada!');
  };

  const handleActivateSequentialCourse = (targetId: string) => {
    const nextList = enrolledCourses.map((ec) => {
      if (ec.id === targetId) {
        return { ...ec, status: 'Em andamento' as const, isPrimary: true };
      }
      if (ec.mode === 'sequencial' && ec.status === 'Em andamento') {
        return { ...ec, status: 'Aguardando' as const, isPrimary: false };
      }
      return ec;
    });
    applyEnrolledCourseUpdate(nextList, false);
    toast.success('Turma vigente alterada!');
  };

  const handleQuickAddModule = (moduleToAdd?: string, targetCourseOverride?: string) => {
    const targetCourse = targetCourseOverride || addModuleTargetCourse || matchedCourse?.name || effectiveCourseName;
    if (!targetCourse) {
      toast.error('Selecione ou informe primeiro o curso do aluno para cadastrar o módulo.');
      return;
    }
    const cleanMod = String(moduleToAdd ?? newModuleName).trim();
    if (!cleanMod) {
      toast.error('Digite o nome do módulo antes de cadastrar.');
      return;
    }
    if (onAddModuleToCourse) {
      const targetCourseObj = courses.find(
        (c) => c.name.trim().toLowerCase() === targetCourse.trim().toLowerCase()
      );
      const res = onAddModuleToCourse(targetCourseObj?.id || targetCourse, cleanMod);
      if (res) {
        if (!addModuleTargetCourse && !individualCourseName.trim()) {
          setIndividualCourseName(res.course.name);
        }
        if (addModuleTargetCourse) {
          setDraftInitialModule(cleanMod);
        } else {
          setCurrentModule(cleanMod);
        }
        setNewModuleName('');
        setAddModuleTargetCourse('');
        setShowAddModuleBox(false);
        if (res.added) {
          toast.success(
            `Módulo "${cleanMod}" cadastrado no curso "${res.course.name}" e já disponível para todos os alunos!`
          );
        } else {
          toast.info(
            `Módulo "${cleanMod}" já estava cadastrado em "${res.course.name}" e foi selecionado.`
          );
        }
      }
    } else {
      setCurrentModule(cleanMod);
      setNewModuleName('');
      setAddModuleTargetCourse('');
      setShowAddModuleBox(false);
    }
  };

  // --- Busca CEP Automática & Manual ---
  const handleLookupCep = async (rawCepValue?: string, isAuto = false) => {
    const targetCep = rawCepValue ?? zip;
    const cleanZip = targetCep.replace(/\D/g, '');
    if (cleanZip.length !== 8) {
      if (!isAuto) toast.error('Informe um CEP completo com 8 dígitos.');
      return;
    }
    if (isAuto && lastFetchedCepRef.current === cleanZip) return;
    lastFetchedCepRef.current = cleanZip;

    setLoadingCep(true);
    setCepStatusMessage(null);
    const result = await fetchAddressByCep(cleanZip);
    setLoadingCep(false);

    if (result.found) {
      setZip(result.cep);
      if (result.street) setStreet(result.street);
      if (result.neighborhood) setNeighborhood(result.neighborhood);
      if (result.city) setCity(result.city);
      if (result.state) setStateUf(result.state);
      if (result.complement && !complement) setComplement(result.complement);

      const hasFullStreet = Boolean(result.street && result.city && result.state);
      setCepAutoResolved(true);
      setManualAddressEdit(!hasFullStreet);
      setCepStatusMessage(
        hasFullStreet
          ? 'Endereço localizado pelo CEP. Preencha apenas Número e Complemento (ou clique em editar manualmente).'
          : 'CEP geral da cidade encontrado. Complete a Rua/Bairro manualmente e informe Número.'
      );
      setTimeout(() => {
        numberInputRef.current?.focus();
      }, 60);
    } else {
      setCepAutoResolved(false);
      setManualAddressEdit(true);
      setCepStatusMessage(
        result.error || 'CEP não localizado. Preencha ou edite o endereço manualmente.'
      );
      if (!isAuto) {
        toast.warning(result.error || 'CEP não encontrado. Edite o endereço manualmente.');
      }
    }
  };

  const handleZipChange = (rawVal: string) => {
    const masked = maskCEP(rawVal);
    setZip(masked);
    const digits = masked.replace(/\D/g, '');
    if (digits.length === 8) {
      void handleLookupCep(masked, true);
    } else {
      lastFetchedCepRef.current = '';
      if (cepAutoResolved) {
        setCepAutoResolved(false);
        setManualAddressEdit(true);
        setCepStatusMessage(null);
      }
    }
  };

  const handleToggleSelfResponsible = (checked: boolean) => {
    setIsSelfResponsible(checked);
    if (checked) {
      setIsFinancialResponsible(false);
      setParentName(name.trim() || student.name);
      setParentCpf(maskCpfOrCnpj(cpf));
      setParentRg(maskRG(rg));
      setParentProfession(profession);
      setParentBirthDate(birthDate);
      setParentRelationship('Próprio');
      setParentPhone(maskPhone(phone));
      setParentEmail(normalizeEmail(email));
    } else {
      setIsFinancialResponsible(true);
      if (parentRelationship === 'Próprio') setParentRelationship('Mãe');
      if (parentName.trim().toLowerCase() === name.trim().toLowerCase()) {
        setParentName('');
        setParentCpf('');
        setParentRg('');
        setParentProfession('');
        setParentBirthDate('');
        setParentPhone('');
        setParentEmail('');
      }
    }
  };

  const handleRecalcContractTotal = () => {
    const nextTotal =
      Number(enrollmentFee || 0) +
      Number(ctrInstallments || 0) * Number(ctrInstallmentValue || 0) +
      Number(ctrMaterialFee || 0);
    setCtrTotalAmount(Number(nextTotal.toFixed(2)));
  };

  const handleBaseFeeChange = (nextBase: number, applyToContract = true) => {
    const safeBase = Math.max(0, Number(nextBase) || 0);
    setBaseMonthlyFee(safeBase);
    const nextFinal = computePriceFromDiscount(safeBase, discountPercent).negotiatedPrice;
    setMonthlyFee(nextFinal);
    if (applyToContract && !isContractImmutable) {
      setCtrInstallmentValue(nextFinal);
      setCtrTotalAmount(
        Number(
          (
            Number(enrollmentFee || 0) +
            Number(ctrInstallments || 1) * nextFinal +
            Number(ctrMaterialFee || 0)
          ).toFixed(2)
        )
      );
    }
  };

  const handleDiscountPercentChange = (nextPct: number, applyToContract = true) => {
    const safePct = Math.max(0, Math.min(100, Number(nextPct) || 0));
    setDiscountPercent(safePct);
    const refBase = baseMonthlyFee > 0 ? baseMonthlyFee : monthlyFee;
    if (baseMonthlyFee <= 0 && refBase > 0) setBaseMonthlyFee(refBase);
    const nextFinal = computePriceFromDiscount(refBase, safePct).negotiatedPrice;
    setMonthlyFee(nextFinal);
    if (applyToContract && !isContractImmutable) {
      setCtrInstallmentValue(nextFinal);
      setCtrTotalAmount(
        Number(
          (
            Number(enrollmentFee || 0) +
            Number(ctrInstallments || 1) * nextFinal +
            Number(ctrMaterialFee || 0)
          ).toFixed(2)
        )
      );
    }
  };

  const handleFinalPriceChange = (nextFinal: number, applyToContract = true) => {
    const safeFinal = Math.max(0, Number(nextFinal) || 0);
    setMonthlyFee(safeFinal);
    if (baseMonthlyFee <= 0) {
      setBaseMonthlyFee(safeFinal);
      setDiscountPercent(0);
    } else {
      setDiscountPercent(computeDiscountFromPrice(baseMonthlyFee, safeFinal).discountPercent);
    }
    if (applyToContract && !isContractImmutable) {
      setCtrInstallmentValue(safeFinal);
      setCtrTotalAmount(
        Number(
          (
            Number(enrollmentFee || 0) +
            Number(ctrInstallments || 1) * safeFinal +
            Number(ctrMaterialFee || 0)
          ).toFixed(2)
        )
      );
    }
  };

  const handleApplyCoursePackageToStudent = (pkgId: string) => {
    if (!pkgId) {
      setPackageId('');
      setPackageName('');
      setPackageDurationMonths(undefined);
      return;
    }
    const pkg = coursePackages.find((p) => p.id === pkgId);
    if (!pkg) return;
    const pkgSummary = resolvePackageSummary(pkg, courses);
    const builtCourses: StudentCourseEnrollment[] = (pkg.items || []).map((item, idx) => {
      const catCourse = courses.find(
        (c) => c.id === item.courseId || c.name.toLowerCase() === item.courseName.toLowerCase()
      );
      const fitClass = classes.find(
        (cl) => (cl.courseName || '').trim().toLowerCase() === item.courseName.trim().toLowerCase()
      );
      const durMonths = Math.max(1, Number(item.durationMonths || catCourse?.durationMonths || 12));
      const mode = pkg.deliveryMode || 'simultaneo';
      return {
        id: `enr-pkg-${Date.now()}-${idx + 1}`,
        courseId: catCourse?.id || item.courseId,
        courseName: item.courseName,
        classId: fitClass?.id,
        className: fitClass?.name,
        initialModule: catCourse?.modules?.[0] || undefined,
        currentModule: catCourse?.modules?.[0] || undefined,
        mode,
        sequenceOrder: idx + 1,
        status: mode === 'sequencial' && idx > 0 ? 'Aguardando' : 'Em andamento',
        scheduleDays: fitClass?.scheduleDays || [],
        scheduleTime: fitClass?.scheduleTime || '',
        room: fitClass?.room || '',
        durationMonths: durMonths,
        monthlyFee: pkgSummary.effectiveMonthlyFee,
        baseMonthlyFee: pkgSummary.effectiveMonthlyFee,
        totalCourseAmount: Number((durMonths * pkgSummary.effectiveMonthlyFee).toFixed(2)),
        isPrimary: idx === 0,
      };
    });

    const normalized = normalizeCourseEnrollmentStatuses(builtCourses);
    setEnrolledCourses(normalized);
    syncPrimaryFieldsFromEnrolledList(normalized);
    setPackageId(pkg.id);
    setPackageName(pkg.name);
    setPackageDurationMonths(pkgSummary.effectiveMonths);
    setBaseMonthlyFee(pkgSummary.effectiveMonthlyFee);
    setDiscountPercent(0);
    setDiscountReason('');
    setMonthlyFee(pkgSummary.effectiveMonthlyFee);
    if (!isContractImmutable) {
      setCtrInstallments(pkgSummary.effectiveMonths);
      setCtrInstallmentValue(pkgSummary.effectiveMonthlyFee);
      setCtrTotalAmount(
        Number(
          (
            Number(enrollmentFee || 0) +
            pkgSummary.effectiveMonths * pkgSummary.effectiveMonthlyFee +
            Number(ctrMaterialFee || 0)
          ).toFixed(2)
        )
      );
      const computedEnd = calculateInstallmentEndDate(
        ctrEntryPaymentDate || ctrStartDate || enrollmentDate,
        pkgSummary.effectiveMonths
      );
      if (computedEnd) setCtrEndDate(computedEnd);
    }
    toast.success(
      `Pacote "${pkg.name}" aplicado (${pkgSummary.effectiveMonths} meses • ${formatBrl(pkgSummary.effectiveMonthlyFee)}/mês)!`
    );
  };

  const syncEndDateFromInputs = (
    nextEntry: string,
    nextStart: string,
    nextInstallments: number
  ) => {
    const computed = calculateInstallmentEndDate(
      nextEntry || nextStart,
      nextInstallments
    );
    if (computed) {
      setCtrEndDate(computed);
    }
  };

  const buildFinalEnrolledCourses = (): StudentCourseEnrollment[] => {
    if (enrolledCourses.length > 0) {
      return normalizeCourseEnrollmentStatuses(enrolledCourses);
    }
    const chosenCourseName =
      individualCourseName.trim() || (selectedClass ? selectedClass.courseName : student.courseName);
    const durMonths = Math.max(1, Number(matchedCourse?.durationMonths || 12));
    return [
      {
        id: `enr-${student.id}-1`,
        courseId: selectedClass?.courseId || matchedCourse?.id || student.courseId,
        courseName: chosenCourseName,
        classId,
        className: selectedClass?.name || student.className,
        initialModule: currentModule.trim() || undefined,
        currentModule: currentModule.trim() || undefined,
        mode: 'simultaneo',
        sequenceOrder: 1,
        status: status === 'Concluído' ? 'Concluído' : 'Em andamento',
        scheduleDays: WEEKDAYS_OPTIONS.filter((d) => scheduleDays.includes(d)),
        scheduleTime: scheduleTime.trim(),
        room: scheduleRoom.trim(),
        durationMonths: durMonths,
        monthlyFee: Number(monthlyFee || 0),
        totalCourseAmount: Number((durMonths * Number(monthlyFee || 0)).toFixed(2)),
        isPrimary: true,
      },
    ];
  };

  const handleCreateContractNow = () => {
    if (!onCreateContractForStudent) return;
    const effectiveDue = Math.max(1, Math.min(31, Number(dueDay || 10)));
    const finalCourses = buildFinalEnrolledCourses();
    const summary = summarizeContractedCourses(finalCourses);
    const primary =
      finalCourses.find((ec) => ec.status === 'Em andamento' && ec.isPrimary) ||
      finalCourses.find((ec) => ec.status === 'Em andamento') ||
      finalCourses[0];
    const primaryClass = classes.find((c) => c.id === (primary?.classId || classId));

    const effectiveParent = isSelfResponsible
      ? {
          name: name.trim() || student.name,
          cpf: maskCPF(cpf) || student.cpf,
          rg: maskRG(rg) || student.rg || undefined,
          profession: profession.trim() || undefined,
          birthDate: birthDate || undefined,
          relationship: 'Próprio',
          phone: maskPhone(phone),
          email: normalizeEmail(email),
          isFinancialResponsible: false,
          isSelfResponsible: true,
        }
      : {
          name: parentName.trim() || name.trim(),
          cpf: parentCpf.trim() || cpf.trim(),
          rg: maskRG(parentRg) || undefined,
          profession: parentProfession.trim() || undefined,
          birthDate: parentBirthDate || undefined,
          relationship: parentRelationship,
          phone: maskPhone(parentPhone) || maskPhone(phone),
          email: normalizeEmail(parentEmail) || normalizeEmail(email),
          isFinancialResponsible,
          isSelfResponsible: false,
        };

    const draftStudent: Student = {
      ...student,
      name: name.trim() || student.name,
      cpf: cpf.trim() || student.cpf,
      rg: rg.trim(),
      birthDate,
      gender,
      profession: profession.trim() || undefined,
      email: normalizeEmail(email),
      phone: maskPhone(phone),
      classId: primary?.classId || classId,
      className: summary.combinedActiveClassNames || primaryClass?.name || student.className,
      courseId: primary?.courseId || primaryClass?.courseId || matchedCourse?.id || student.courseId,
      courseName: summary.combinedCourseNames || primary?.courseName || student.courseName,
      individualCourseName: summary.combinedCourseNames || primary?.courseName || student.courseName,
      enrolledCourses: finalCourses,
      enrollmentNumber: enrollmentNumber.trim() || student.enrollmentNumber,
      enrollmentDate,
      enrollmentFee: Math.max(0, Number(enrollmentFee || 0)),
      enrollmentDueDate: enrollmentDueDate || undefined,
      enrollmentPaymentStatus,
      enrollmentPaidDate:
        enrollmentPaymentStatus === 'Pago'
          ? student.enrollmentPaidDate || new Date().toISOString().split('T')[0]
          : undefined,
      materialFee: Math.max(0, Number(ctrMaterialFee || 0)),
      workbooksCount: Math.max(0, Number(ctrWorkbooksCount ?? 0)),
      materialPaymentMethod: ctrMaterialPaymentMethod.trim() || 'Isento',
      materialInstallments: Math.max(0, Number(ctrMaterialInstallments ?? 0)),
      monthlyFee: Number(monthlyFee || 0),
      baseMonthlyFee: baseMonthlyFee > 0 ? baseMonthlyFee : Number(monthlyFee || 0),
      discountPercent: discountPercent > 0 ? discountPercent : undefined,
      discountReason: discountReason.trim() || undefined,
      packageId: packageId || undefined,
      packageName: packageName.trim() || undefined,
      packageDurationMonths: packageId ? packageDurationMonths : undefined,
      dueDay: effectiveDue,
      address: {
        street: street.trim(),
        number: number.trim(),
        complement: complement.trim() || undefined,
        neighborhood: neighborhood.trim(),
        city: city.trim(),
        state: maskUF(stateUf),
        zip: maskCEP(zip),
      },
      parent: effectiveParent,
    };
    const created = onCreateContractForStudent(draftStudent);
    if (created) {
      setSelectedContractId(created.id);
      toast.success(`Contrato ${created.contractNumber} criado para o aluno!`);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalCourses = buildFinalEnrolledCourses();
    const summary = summarizeContractedCourses(finalCourses);
    const primary =
      finalCourses.find((ec) => ec.status === 'Em andamento' && ec.isPrimary) ||
      finalCourses.find((ec) => ec.status === 'Em andamento') ||
      finalCourses[0];
    const primaryClass = classes.find((c) => c.id === (primary?.classId || classId));

    const chosenCourseName =
      primary?.courseName ||
      individualCourseName.trim() ||
      (primaryClass ? primaryClass.courseName : student.courseName);

    const normalizedStudentEmail = normalizeEmail(email);
    const normalizedParentEmail = isSelfResponsible
      ? normalizedStudentEmail
      : normalizeEmail(parentEmail);

    const orderedCustomDays =
      primary?.scheduleDays && primary.scheduleDays.length > 0
        ? WEEKDAYS_OPTIONS.filter((d) => primary.scheduleDays!.includes(d))
        : WEEKDAYS_OPTIONS.filter((d) => scheduleDays.includes(d));
    const effectiveDueDay = Math.max(
      1,
      Math.min(31, Number((selectedContract ? ctrDueDay : dueDay) || 10))
    );
    const effectiveMonthlyFee = Math.max(
      0,
      Number((selectedContract ? ctrInstallmentValue : monthlyFee) || 0)
    );
    const effectiveEnrollmentFee = Math.max(0, Number(enrollmentFee || 0));

    const updates: Partial<Student> = {
      name: name.trim(),
      enrollmentNumber: enrollmentNumber.trim() || undefined,
      cpf: maskCPF(cpf),
      rg: maskRG(rg),
      birthDate,
      gender,
      profession: profession.trim() || undefined,
      email: normalizedStudentEmail,
      phone: maskPhone(phone),
      photoUrl: photoUrl || undefined,
      status,
      enrollmentDate,
      enrollmentFee: effectiveEnrollmentFee,
      enrollmentDueDate: enrollmentDueDate || undefined,
      enrollmentPaymentStatus,
      enrollmentPaidDate:
        enrollmentPaymentStatus === 'Pago'
          ? student.enrollmentPaidDate || new Date().toISOString().split('T')[0]
          : undefined,
      materialFee: Math.max(0, Number(ctrMaterialFee || 0)),
      workbooksCount: Math.max(0, Number(ctrWorkbooksCount ?? 0)),
      materialPaymentMethod: ctrMaterialPaymentMethod.trim() || 'Isento',
      materialInstallments: Math.max(0, Number(ctrMaterialInstallments ?? 0)),
      monthlyFee: effectiveMonthlyFee,
      baseMonthlyFee: baseMonthlyFee > 0 ? baseMonthlyFee : effectiveMonthlyFee,
      discountPercent: discountPercent > 0 ? discountPercent : undefined,
      discountReason: discountReason.trim() || undefined,
      packageId: packageId || undefined,
      packageName: packageName.trim() || undefined,
      packageDurationMonths: packageId ? packageDurationMonths : undefined,
      dueDay: effectiveDueDay,
      classId: primary?.classId || classId,
      className: primaryClass ? primaryClass.name : primary?.className || student.className,
      courseId: primary?.courseId || (primaryClass ? primaryClass.courseId : matchedCourse?.id || student.courseId),
      courseName:
        summary.combinedCourseNames ||
        (primaryClass ? primaryClass.courseName : matchedCourse?.name || student.courseName),
      individualCourseName: summary.combinedCourseNames || chosenCourseName,
      currentModule: (primary?.currentModule || primary?.initialModule || currentModule).trim(),
      enrolledCourses: finalCourses,
      customScheduleDays: orderedCustomDays.length > 0 ? orderedCustomDays : undefined,
      customScheduleTime: (primary?.scheduleTime || scheduleTime).trim() || undefined,
      customRoom: (primary?.room || scheduleRoom).trim() || undefined,
      address: {
        street: street.trim(),
        number: number.trim(),
        complement: complement.trim() || undefined,
        neighborhood: neighborhood.trim(),
        city: city.trim(),
        state: maskUF(stateUf),
        zip: maskCEP(zip),
      },
      parent: isSelfResponsible
        ? {
            name: name.trim(),
            cpf: maskCPF(cpf),
            rg: maskRG(rg) || undefined,
            profession: profession.trim() || undefined,
            birthDate: birthDate || undefined,
            relationship: 'Próprio',
            phone: maskPhone(phone),
            email: normalizedStudentEmail,
            isFinancialResponsible: false,
            isSelfResponsible: true,
          }
        : {
            name: parentName.trim(),
            cpf: parentCpf.trim(),
            rg: maskRG(parentRg) || undefined,
            profession: parentProfession.trim() || undefined,
            birthDate: parentBirthDate || undefined,
            relationship: parentRelationship,
            phone: maskPhone(parentPhone),
            email: normalizedParentEmail,
            isFinancialResponsible,
            isSelfResponsible: false,
          },
      notes: notes.trim(),
    };

    onSave(student.id, updates);

    if (alsoUpdateClassSchedule && primaryClass && onUpdateClass) {
      onUpdateClass(primaryClass.id, {
        scheduleDays: orderedCustomDays.length > 0 ? orderedCustomDays : primaryClass.scheduleDays,
        scheduleTime: (primary?.scheduleTime || scheduleTime).trim() || primaryClass.scheduleTime,
        room: (primary?.room || scheduleRoom).trim() || primaryClass.room,
      });
    }

    if (selectedContract && !isContractImmutable && onUpdateContract) {
      try {
        const effectiveEntryDate = ctrEntryPaymentDate || ctrStartDate || selectedContract.startDate;
        const effectiveEndDate = ctrEndDate || calculatedCtrEndDate || selectedContract.endDate;
        const resolvedRespName = isSelfResponsible
          ? name.trim()
          : ctrResponsibleName.trim() || (isFinancialResponsible ? parentName.trim() : name.trim());
        const resolvedRespCpf = isSelfResponsible
          ? maskCPF(cpf)
          : ctrResponsibleCpf.trim() || (isFinancialResponsible ? parentCpf.trim() : maskCPF(cpf));

        onUpdateContract(selectedContract.id, {
          contractNumber: ctrNumber.trim() || selectedContract.contractNumber,
          status: ctrStatus,
          studentName: name.trim(),
          studentCpf: maskCPF(cpf),
          studentProfession: profession.trim() || undefined,
          responsibleName: resolvedRespName,
          responsibleCpf: resolvedRespCpf,
          courseName: summary.combinedCourseNames || chosenCourseName,
          className: summary.combinedActiveClassNames || (primaryClass ? primaryClass.name : selectedContract.className),
          contractedCourses: finalCourses,
          courseDeliveryMode: summary.deliveryMode,
          startDate: effectiveEntryDate,
          endDate: effectiveEndDate,
          enrollmentFee: effectiveEnrollmentFee,
          enrollmentDueDate: enrollmentDueDate || undefined,
          enrollmentPaymentStatus,
          installments: Math.max(1, Number(ctrInstallments || 1)),
          installmentValue: Math.max(0, Number(ctrInstallmentValue || 0)),
          originalInstallmentValue: baseMonthlyFee > 0 ? baseMonthlyFee : Math.max(0, Number(ctrInstallmentValue || 0)),
          discountPercent: discountPercent > 0 ? discountPercent : undefined,
          discountAmount:
            baseMonthlyFee > Number(ctrInstallmentValue || 0)
              ? Number((baseMonthlyFee - Number(ctrInstallmentValue || 0)).toFixed(2))
              : undefined,
          discountReason: discountReason.trim() || undefined,
          packageId: packageId || undefined,
          packageName: packageName.trim() || undefined,
          totalAmount: Math.max(0, Number(ctrTotalAmount || 0)),
          dueDay: effectiveDueDay,
          paymentMethod: ctrPaymentMethod.trim() || 'PIX',
          entryPaymentDate: effectiveEntryDate || undefined,
          administrativeFee: Math.max(0, Number(ctrAdminFee || 0)),
          punctualityDiscountPercent: Math.max(0, Number(ctrPunctualityDiscount ?? 10)),
          materialFee: Math.max(0, Number(ctrMaterialFee || 0)),
          workbooksCount: Math.max(0, Number(ctrWorkbooksCount ?? 0)),
          materialPaymentMethod: ctrMaterialPaymentMethod.trim() || 'Isento',
          materialInstallments: Math.max(0, Number(ctrMaterialInstallments ?? 0)),
          sellerName: isGenericSellerPlaceholder(ctrSellerName) ? '' : ctrSellerName.trim(),
          schoolRepresentativeName: ctrSchoolRepName.trim() || repPool.defaultName || undefined,
          notes: ctrNotes.trim() || undefined,
        });
      } catch (err: any) {
        toast.warning(err?.message || 'Dados do aluno salvos; contrato bloqueado mantido.');
      }
    }

    if (photoUrl && photoUrl.startsWith('offline-media://')) {
      void attachPatchTargetToQueuedMedia(photoUrl, {
        collection: 'students',
        recordId: student.id,
        field: 'photoUrl',
      });
    }

    toast.success(`Cadastro completo de ${name.trim()} atualizado!`);
    onClose();
  };

  const tabItems: { id: EditTab; label: string; icon: React.ReactNode }[] = [
    { id: 'pessoal', label: 'Dados Pessoais', icon: <User className="w-3.5 h-3.5" /> },
    { id: 'endereco', label: 'Endereço & CEP', icon: <MapPin className="w-3.5 h-3.5" /> },
    { id: 'responsaveis', label: 'Responsáveis', icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'turma_horarios', label: 'Turma & Horários', icon: <CalendarClock className="w-3.5 h-3.5" /> },
    { id: 'contratual', label: 'Contratual & Fin.', icon: <FileText className="w-3.5 h-3.5" /> },
  ];

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
        <div className="relative w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-6 animate-in fade-in zoom-in-95 flex flex-col max-h-[92vh]">
          {/* Header */}
          <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center space-x-3 min-w-0">
              <div className="w-9 h-9 rounded-full overflow-hidden bg-slate-700 border border-slate-600 shrink-0">
                {photoUrl ? (
                  <ResolvedImage src={photoUrl} alt={student.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-300">
                    <Camera className="w-4 h-4" />
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-sm sm:text-base truncate">Editar Ficha Completa: {student.name}</h3>
                <p className="text-[11px] text-slate-300 truncate">
                  {enrollmentNumber ? `Matrícula ${enrollmentNumber} • ` : ''}
                  {selectedClass?.name || student.className || 'Sem turma'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-300 hover:text-white transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Tabs */}
          <div className="flex border-b border-slate-200 bg-slate-50 px-4 pt-2 gap-1 overflow-x-auto shrink-0">
            {tabItems.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-2.5 text-xs font-semibold rounded-t-xl border border-b-0 flex items-center gap-1.5 whitespace-nowrap transition ${
                    active
                      ? 'bg-white text-indigo-700 border-slate-200 shadow-2xs'
                      : 'bg-transparent text-slate-600 border-transparent hover:text-slate-900 hover:bg-slate-100/80'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
            <div className="p-5 sm:p-6 space-y-5 text-xs overflow-y-auto flex-1">
              {/* TAB 1: DADOS PESSOAIS */}
              {activeTab === 'pessoal' && (
                <div className="space-y-4 animate-in fade-in">
                  {/* Foto */}
                  <div className="p-4 bg-gradient-to-r from-indigo-50 via-slate-50 to-indigo-50/40 rounded-2xl border border-indigo-100 flex flex-col sm:flex-row items-center gap-4">
                    <div className="relative group shrink-0">
                      <div className="w-20 h-20 rounded-full border-4 border-white shadow-md overflow-hidden bg-slate-200 flex items-center justify-center">
                        {photoUrl ? (
                          <ResolvedImage src={photoUrl} alt="Foto do Aluno" className="w-full h-full object-cover" />
                        ) : (
                          <Camera className="w-8 h-8 text-slate-400" />
                        )}
                      </div>
                      {photoUrl && (
                        <span className="absolute bottom-0 right-0 p-1 bg-emerald-600 text-white rounded-full shadow-xs">
                          <CheckCircle className="w-3 h-3" />
                        </span>
                      )}
                    </div>

                    <div className="space-y-1.5 text-center sm:text-left flex-1">
                      <h4 className="font-bold text-slate-900 text-sm">Foto de Identificação do Aluno</h4>
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setPhotoModalTab('webcam');
                            setShowPhotoModal(true);
                          }}
                          className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>Webcam</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPhotoModalTab('upload');
                            setShowPhotoModal(true);
                          }}
                          className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
                        >
                          <Upload className="w-3.5 h-3.5 text-slate-500" />
                          <span>Arquivo</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPhotoModalTab('qrcode');
                            setShowPhotoModal(true);
                          }}
                          className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
                        >
                          <QrCode className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Celular (QR)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPhotoModalTab('url');
                            setShowPhotoModal(true);
                          }}
                          className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
                        >
                          <LinkIcon className="w-3.5 h-3.5 text-indigo-600" />
                          <span>URL</span>
                        </button>
                        {photoUrl && (
                          <button
                            type="button"
                            onClick={() => setPhotoUrl('')}
                            className="text-xs text-rose-600 hover:underline px-1.5"
                          >
                            Remover
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
                    <div className="md:col-span-2">
                      <label className="block font-semibold text-slate-700 mb-1">Nome Completo *</label>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                        required
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Nº da Matrícula</label>
                      <input
                        type="text"
                        placeholder="Ex: 2026001"
                        value={enrollmentNumber}
                        onChange={(e) => setEnrollmentNumber(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-mono font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Situação / Status</label>
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value as Student['status'])}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-semibold"
                      >
                        <option value="Ativo">Ativo</option>
                        <option value="Suspenso">Suspenso (Falta de Pagamento)</option>
                        <option value="Inativo">Inativo</option>
                        <option value="Trancado">Trancado</option>
                        <option value="Concluído">Concluído</option>
                        <option value="Cancelado">Cancelado</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">CPF</label>
                      <input
                        type="text"
                        placeholder={STANDARD_PLACEHOLDERS.cpf}
                        value={cpf}
                        onChange={(e) => setCpf(maskCPF(e.target.value))}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">RG</label>
                      <input
                        type="text"
                        placeholder={STANDARD_PLACEHOLDERS.rg}
                        value={rg}
                        onChange={(e) => setRg(maskRG(e.target.value))}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Data de Nascimento</label>
                      <input
                        type="date"
                        value={birthDate}
                        onChange={(e) => setBirthDate(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Gênero</label>
                      <select
                        value={gender}
                        onChange={(e) => setGender(e.target.value as Student['gender'])}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                      >
                        <option value="Feminino">Feminino</option>
                        <option value="Masculino">Masculino</option>
                        <option value="Outro">Outro</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">E-mail</label>
                      <input
                        type="email"
                        placeholder={STANDARD_PLACEHOLDERS.email}
                        value={email}
                        onChange={(e) => setEmail(normalizeEmail(e.target.value))}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Contato / WhatsApp</label>
                      <input
                        type="tel"
                        placeholder={STANDARD_PLACEHOLDERS.phone}
                        value={phone}
                        onChange={(e) => setPhone(maskPhone(e.target.value))}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Profissão</label>
                      <input
                        type="text"
                        placeholder="Ex: Estudante, Técnico..."
                        value={profession}
                        onChange={(e) => setProfession(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Observações da Secretaria</label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              )}

              {/* TAB 2: ENDEREÇO & BUSCA POR CEP */}
              {activeTab === 'endereco' && (
                <div className="space-y-4 animate-in fade-in">
                  <div className="p-4 bg-indigo-50/70 border border-indigo-200 rounded-2xl space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-indigo-950 text-sm flex items-center gap-1.5">
                          <MapPin className="w-4 h-4 text-indigo-600" />
                          <span>Busca Automática por CEP</span>
                        </h4>
                        <p className="text-[11px] text-indigo-800">
                          Digite os 8 dígitos do CEP para preencher rua, bairro e cidade automaticamente. Se não for o endereço desejado, clique em editar manualmente.
                        </p>
                      </div>
                      {cepAutoResolved && (
                        <button
                          type="button"
                          onClick={() => setManualAddressEdit((prev) => !prev)}
                          className="px-3 py-1.5 bg-white hover:bg-indigo-100 border border-indigo-300 text-indigo-800 rounded-lg font-bold text-[11px] flex items-center gap-1.5 transition"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>
                            {manualAddressEdit
                              ? 'Fixar endereço do CEP'
                              : 'Não é esse endereço? Editar manualmente'}
                          </span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">CEP</label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            placeholder={STANDARD_PLACEHOLDERS.cep}
                            value={zip}
                            onChange={(e) => handleZipChange(e.target.value)}
                            className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-mono bg-white font-semibold"
                          />
                          <button
                            type="button"
                            onClick={() => handleLookupCep(zip, false)}
                            disabled={loadingCep}
                            className="px-3.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-lg font-bold flex items-center justify-center gap-1.5 shrink-0 transition"
                            title="Consultar CEP"
                          >
                            {loadingCep ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Search className="w-4 h-4" />
                            )}
                            <span>Buscar</span>
                          </button>
                        </div>
                      </div>

                      {cepAutoResolved && !manualAddressEdit && (
                        <div className="sm:col-span-2 bg-white border border-emerald-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <span className="text-[10px] font-bold uppercase text-emerald-700 tracking-wide block">
                              Localizado via CEP {zip}
                            </span>
                            <p className="font-bold text-slate-900 truncate">
                              {street || 'Logradouro geral'} — {neighborhood || 'Centro'}
                            </p>
                            <p className="text-[11px] text-slate-600">
                              {city} - {stateUf}
                            </p>
                          </div>
                          <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
                        </div>
                      )}
                    </div>

                    {cepStatusMessage && (
                      <p className="text-[11px] font-medium text-indigo-900 bg-white/80 border border-indigo-100 rounded-lg px-3 py-1.5">
                        {cepStatusMessage}
                      </p>
                    )}
                  </div>

                  {/* Número e Complemento sempre em destaque para edição rápida após CEP */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <div>
                      <label className="block font-bold text-slate-800 mb-1">Número *</label>
                      <input
                        ref={numberInputRef}
                        type="text"
                        placeholder="Ex: 120, S/N..."
                        value={number}
                        onChange={(e) => setNumber(e.target.value)}
                        className="w-full border border-indigo-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-800 mb-1">Complemento</label>
                      <input
                        type="text"
                        placeholder="Casa 2, Apto 301, Bloco B..."
                        value={complement}
                        onChange={(e) => setComplement(e.target.value)}
                        className="w-full border border-indigo-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                      />
                    </div>
                  </div>

                  {/* Demais campos (editáveis manualmente se não travados pelo CEP ou quando o usuário clicar em editar manualmente) */}
                  {manualAddressEdit && (
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5 animate-in fade-in">
                      <div className="sm:col-span-2">
                        <label className="block font-semibold text-slate-700 mb-1">
                          Logradouro / Rua / Avenida
                        </label>
                        <input
                          type="text"
                          value={street}
                          onChange={(e) => setStreet(e.target.value)}
                          className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Bairro</label>
                        <input
                          type="text"
                          value={neighborhood}
                          onChange={(e) => setNeighborhood(e.target.value)}
                          className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div className="col-span-2">
                          <label className="block font-semibold text-slate-700 mb-1">Cidade</label>
                          <input
                            type="text"
                            value={city}
                            onChange={(e) => setCity(e.target.value)}
                            className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">UF</label>
                          <input
                            type="text"
                            maxLength={2}
                            placeholder={STANDARD_PLACEHOLDERS.uf}
                            value={stateUf}
                            onChange={(e) => setStateUf(maskUF(e.target.value))}
                            className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 uppercase text-center font-bold"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: RESPONSÁVEIS */}
              {activeTab === 'responsaveis' && (
                <div className="space-y-4 animate-in fade-in">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm">
                        Responsável Legal & Financeiro
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Utilizado nos boletos, declarações, portal do responsável e contratos escolares.
                      </p>
                    </div>
                    <label className="flex items-center gap-2 text-indigo-700 font-semibold cursor-pointer bg-indigo-50 px-3 py-1.5 rounded-lg border border-indigo-200">
                      <input
                        type="checkbox"
                        checked={isSelfResponsible}
                        onChange={(e) => handleToggleSelfResponsible(e.target.checked)}
                        className="rounded text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>O aluno é o próprio responsável (+18)</span>
                    </label>
                  </div>

                  {isSelfResponsible && (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2 text-[11px] text-emerald-900 font-semibold">
                      <Lock className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>
                        Campos separados de responsável invalidados: o sistema utilizará automaticamente os dados do próprio aluno (+18) em contratos, ficha de matrícula e boletos.
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="md:col-span-2">
                      <label className="block font-semibold text-slate-700 mb-1">
                        Nome Completo do Responsável
                      </label>
                      <input
                        type="text"
                        placeholder="Ex: Maria Aparecida da Silva"
                        disabled={isSelfResponsible}
                        value={parentName}
                        onChange={(e) => setParentName(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-semibold disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Grau de Parentesco
                      </label>
                      <select
                        disabled={isSelfResponsible}
                        value={parentRelationship}
                        onChange={(e) => setParentRelationship(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                      >
                        <option value="Mãe">Mãe</option>
                        <option value="Pai">Pai</option>
                        <option value="Avó/Avô">Avó / Avô</option>
                        <option value="Tio/Tia">Tio / Tia</option>
                        <option value="Cônjuge">Cônjuge</option>
                        <option value="Próprio">Próprio (+18)</option>
                        <option value="Outro Responsável Legal">Outro Responsável Legal</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        CPF / CNPJ do Responsável
                      </label>
                      <input
                        type="text"
                        placeholder={STANDARD_PLACEHOLDERS.cpf}
                        disabled={isSelfResponsible}
                        value={parentCpf}
                        onChange={(e) => setParentCpf(maskCpfOrCnpj(e.target.value))}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-mono disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        RG do Responsável
                      </label>
                      <input
                        type="text"
                        placeholder={STANDARD_PLACEHOLDERS.rg}
                        disabled={isSelfResponsible}
                        value={parentRg}
                        onChange={(e) => setParentRg(maskRG(e.target.value))}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-mono disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Data de Nasc. Responsável
                      </label>
                      <input
                        type="date"
                        disabled={isSelfResponsible}
                        value={parentBirthDate}
                        onChange={(e) => setParentBirthDate(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Profissão do Responsável
                      </label>
                      <input
                        type="text"
                        placeholder="Ex: Autônomo, Comerciante, Professor..."
                        disabled={isSelfResponsible}
                        value={parentProfession}
                        onChange={(e) => setParentProfession(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Contato / WhatsApp
                      </label>
                      <input
                        type="tel"
                        placeholder={STANDARD_PLACEHOLDERS.phone}
                        disabled={isSelfResponsible}
                        value={parentPhone}
                        onChange={(e) => setParentPhone(maskPhone(e.target.value))}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-mono disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        E-mail do Responsável
                      </label>
                      <input
                        type="email"
                        placeholder={STANDARD_PLACEHOLDERS.email}
                        disabled={isSelfResponsible}
                        value={parentEmail}
                        onChange={(e) => setParentEmail(normalizeEmail(e.target.value))}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                      />
                    </div>
                  </div>

                  <label
                    className={`flex items-center gap-2 p-3 border rounded-xl ${
                      isSelfResponsible
                        ? 'bg-slate-100 border-slate-200 cursor-not-allowed opacity-70'
                        : 'bg-slate-50 border-slate-200 cursor-pointer'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isFinancialResponsible && !isSelfResponsible}
                      disabled={isSelfResponsible}
                      onChange={(e) => setIsFinancialResponsible(e.target.checked)}
                      className="rounded text-indigo-600 focus:ring-indigo-500"
                    />
                    <span className="font-medium text-slate-700">
                      Este responsável é o contratante financeiro titular (aparecerá como Contratante nos documentos e boletos)
                    </span>
                  </label>
                </div>
              )}

              {/* TAB 4: TURMAS, CURSOS & HORÁRIOS */}
              {activeTab === 'turma_horarios' && (
                <div className="space-y-4 animate-in fade-in">
                  {/* Resumo Multi-Curso & Botão Adicionar Curso */}
                  <div className="p-4 bg-gradient-to-r from-indigo-50 via-white to-slate-50 border border-indigo-200 rounded-2xl space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-indigo-950 text-sm flex items-center gap-1.5">
                          <BookOpen className="w-4 h-4 text-indigo-600" />
                          <span>Cursos, Turmas e Horários Contratados ({enrolledCourses.length})</span>
                        </h4>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          {packageName ? (
                            <>
                              Pacote ativo: <strong className="text-indigo-800">{packageName}</strong> (Projeto{' '}
                              <strong>{packageDurationMonths || ctrInstallments} meses</strong> •{' '}
                              <strong>{formatBRL(monthlyFee)}/mês</strong>)
                            </>
                          ) : (
                            <>
                              Duração total somada: <strong>{courseSummary.totalDurationMonths} meses</strong> • Valor total cursos:{' '}
                              <strong className="text-indigo-800">{formatBRL(courseSummary.totalTuitionAmount)}</strong>
                            </>
                          )}
                          {enrolledCourses.length > 1 && (
                            <>
                              {' '}• Modalidade:{' '}
                              <strong>
                                {courseSummary.deliveryMode === 'sequencial'
                                  ? 'Sequencial (apenas turma vigente ativa)'
                                  : courseSummary.deliveryMode === 'simultaneo'
                                  ? 'Simultâneo (turmas ativas juntas)'
                                  : 'Misto'}
                              </strong>
                            </>
                          )}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {coursePackages.length > 0 && (
                          <select
                            value={packageId}
                            onChange={(e) => handleApplyCoursePackageToStudent(e.target.value)}
                            className="px-2.5 py-1.5 bg-white border border-indigo-200 rounded-xl text-[11px] font-bold text-indigo-900 outline-none"
                            title="Aplicar pacote de cursos"
                          >
                            <option value="">Aplicar pacote...</option>
                            {coursePackages
                              .filter((p) => p.active !== false || p.id === packageId)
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
                        {enrolledCourses.length > 1 && (
                          <div className="flex items-center bg-white border border-slate-200 rounded-xl p-0.5 text-[11px] font-bold">
                            <button
                              type="button"
                              onClick={() => handleSetAllCoursesMode('simultaneo')}
                              className={`px-2.5 py-1 rounded-lg transition ${
                                courseSummary.deliveryMode === 'simultaneo'
                                  ? 'bg-indigo-600 text-white'
                                  : 'text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              Simultâneos
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSetAllCoursesMode('sequencial')}
                              className={`px-2.5 py-1 rounded-lg transition ${
                                courseSummary.deliveryMode === 'sequencial'
                                  ? 'bg-amber-600 text-white'
                                  : 'text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              Sequenciais
                            </button>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={handleOpenAddCoursePanel}
                          className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Adicionar Curso</span>
                        </button>
                      </div>
                    </div>

                    {showAddCoursePanel && (
                      <div className="p-3.5 bg-white border-2 border-indigo-300 rounded-xl space-y-3 shadow-sm animate-in fade-in">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-indigo-950 text-xs">
                            Incluir Novo Curso & Turma no Cadastro / Contrato
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowAddCoursePanel(false)}
                            className="text-slate-400 hover:text-slate-600"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">Curso</label>
                            <select
                              value={draftCourseName}
                              onChange={(e) => {
                                const nextName = e.target.value;
                                setDraftCourseName(nextName);
                                const cObj = courses.find(
                                  (cr) => cr.name.toLowerCase() === nextName.toLowerCase()
                                );
                                if (cObj) {
                                  setDraftDurationMonths(Math.max(1, Number(cObj.durationMonths || 12)));
                                  setDraftMonthlyFee(Number(cObj.monthlyFee || 0));
                                  setDraftInitialModule(cObj.modules?.[0] || '');
                                }
                                const fitClass = classes.find(
                                  (cl) => cl.courseName.toLowerCase() === nextName.toLowerCase()
                                );
                                if (fitClass) setDraftClassId(fitClass.id);
                              }}
                              className="w-full border border-slate-300 rounded-lg p-2 bg-white font-semibold"
                            >
                              <option value="">Selecione o curso...</option>
                              {registeredCourseOptions.map((cName) => (
                                <option key={cName} value={cName}>
                                  {cName}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">Turma</label>
                            <select
                              value={draftClassId}
                              onChange={(e) => {
                                const nextCid = e.target.value;
                                setDraftClassId(nextCid);
                                const clsObj = classes.find((cl) => cl.id === nextCid);
                                if (clsObj && !draftCourseName) {
                                  setDraftCourseName(clsObj.courseName);
                                }
                              }}
                              className="w-full border border-slate-300 rounded-lg p-2 bg-white font-semibold"
                            >
                              <option value="">Selecione a turma...</option>
                              {sortClassesByWeekday(classes).map((c) => {
                                const daysLabel = formatShortScheduleDays(c);
                                return (
                                  <option key={c.id} value={c.id}>
                                    {daysLabel ? `${daysLabel} • ` : ''}
                                    {c.scheduleTime ? `${c.scheduleTime} • ` : ''}
                                    {c.name} ({c.courseName})
                                  </option>
                                );
                              })}
                            </select>
                          </div>

                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">Módulo Inicial</label>
                            <div className="flex gap-1.5">
                              <select
                                value={draftInitialModule}
                                onChange={(e) => setDraftInitialModule(e.target.value)}
                                className="flex-1 min-w-0 border border-slate-300 rounded-lg p-2 bg-white"
                              >
                                <option value="">Módulo inicial...</option>
                                {(draftMatchedCourse?.modules || []).map((mod) => (
                                  <option key={mod} value={mod}>
                                    {mod}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => {
                                  setAddModuleTargetCourse(draftCourseName);
                                  setShowAddModuleBox(true);
                                }}
                                title="Cadastrar módulo"
                                className="px-2.5 py-2 bg-indigo-100 hover:bg-indigo-200 text-indigo-800 rounded-lg font-bold"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">Execução</label>
                            <select
                              value={draftMode}
                              onChange={(e) => setDraftMode(e.target.value as CourseStudyMode)}
                              className="w-full border border-slate-300 rounded-lg p-2 bg-white font-semibold"
                            >
                              <option value="simultaneo">Simultâneo (mesmo período)</option>
                              <option value="sequencial">Sequencial (após concluir o anterior)</option>
                            </select>
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">Duração (Meses)</label>
                            <input
                              type="number"
                              min={1}
                              max={48}
                              value={draftDurationMonths}
                              onChange={(e) => setDraftDurationMonths(Math.max(1, Number(e.target.value || 1)))}
                              className="w-full border border-slate-300 rounded-lg p-2 font-mono"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">Mensalidade deste Curso (R$)</label>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={draftMonthlyFee}
                              onChange={(e) => setDraftMonthlyFee(Number(e.target.value || 0))}
                              className="w-full border border-slate-300 rounded-lg p-2 font-mono font-bold"
                            />
                          </div>
                        </div>

                        {draftClassId && (
                          <div className="text-[11px] bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-slate-700">
                            {(() => {
                              const cObj = classes.find((c) => c.id === draftClassId);
                              if (!cObj) return null;
                              return (
                                <>
                                  Dias & Horário da Turma: <strong>{cObj.scheduleDays?.join(', ') || '—'}</strong> •{' '}
                                  <strong>{cObj.scheduleTime || '—'}</strong> • Sala: <strong>{cObj.room || '—'}</strong>
                                </>
                              );
                            })()}
                          </div>
                        )}

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowAddCoursePanel(false)}
                            className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded-lg font-semibold"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={handleAddCourseToStudent}
                            className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold flex items-center gap-1.5"
                          >
                            <CheckCircle className="w-3.5 h-3.5" />
                            <span>Salvar Curso na Lista</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Lista de Cada Curso Adicionado com Turma, Dias, Horário e Sala próprios */}
                  <div className="space-y-3">
                    {enrolledCourses.map((item, idx) => {
                      const itemClass = classes.find((c) => c.id === item.classId || c.name === item.className);
                      const itemCourse = courses.find(
                        (cr) => cr.id === item.courseId || cr.name.toLowerCase() === item.courseName.toLowerCase()
                      );
                      const itemModules = itemCourse?.modules || [];
                      const isVigente = item.status === 'Em andamento';
                      const isWaiting = item.status === 'Aguardando';
                      const isDone = item.status === 'Concluído';
                      const hasNextWaiting = enrolledCourses.some((e) => e.status === 'Aguardando');

                      return (
                        <div
                          key={item.id}
                          className={`p-4 rounded-xl border space-y-3 ${
                            isVigente
                              ? 'bg-white border-indigo-200 shadow-2xs'
                              : isWaiting
                              ? 'bg-amber-50/40 border-amber-200'
                              : 'bg-slate-50 border-slate-200 opacity-85'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-slate-900 text-sm">
                                {idx + 1}. {item.courseName}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                  isVigente
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : isWaiting
                                    ? 'bg-amber-100 text-amber-800 border-amber-300'
                                    : 'bg-slate-200 text-slate-700 border-slate-300'
                                }`}
                              >
                                {isVigente ? 'Turma Vigente (Ativa)' : isWaiting ? 'Aguardando (Sequencial)' : 'Concluído'}
                              </span>
                              <select
                                value={item.mode}
                                onChange={(e) =>
                                  handleUpdateCourseItem(item.id, { mode: e.target.value as CourseStudyMode }, true)
                                }
                                className="border border-slate-200 rounded-md px-2 py-0.5 text-[10px] font-bold bg-slate-50 text-slate-700"
                              >
                                <option value="simultaneo">Simultâneo</option>
                                <option value="sequencial">Sequencial</option>
                              </select>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {isVigente && item.mode === 'sequencial' && hasNextWaiting && (
                                <button
                                  type="button"
                                  onClick={() => handleAdvanceSequentialCourse(item.id)}
                                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 transition"
                                >
                                  <ArrowRightCircle className="w-3 h-3" />
                                  <span>Concluir e Avançar Turma</span>
                                </button>
                              )}
                              {isWaiting && (
                                <button
                                  type="button"
                                  onClick={() => handleActivateSequentialCourse(item.id)}
                                  className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10px] font-bold transition"
                                >
                                  Definir como Vigente
                                </button>
                              )}
                              {enrolledCourses.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveCourseItem(item.id)}
                                  className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition"
                                  title="Remover curso"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">Turma</label>
                              <select
                                value={item.classId || ''}
                                onChange={(e) => {
                                  const nextCls = classes.find((c) => c.id === e.target.value);
                                  handleUpdateCourseItem(item.id, {
                                    classId: e.target.value,
                                    className: nextCls?.name || item.className,
                                    scheduleDays: nextCls?.scheduleDays || item.scheduleDays,
                                    scheduleTime: nextCls?.scheduleTime || item.scheduleTime,
                                    room: nextCls?.room || item.room,
                                  });
                                  if (idx === 0 || item.isPrimary) {
                                    handleSelectClass(e.target.value);
                                  }
                                }}
                                className="w-full border border-slate-300 rounded-lg p-2 bg-white font-semibold"
                              >
                                <option value="">Selecione a turma...</option>
                                {sortClassesByWeekday(classes).map((c) => {
                                  const daysLabel = formatShortScheduleDays(c);
                                  return (
                                    <option key={c.id} value={c.id}>
                                      {daysLabel ? `${daysLabel} • ` : ''}
                                      {c.scheduleTime ? `${c.scheduleTime} • ` : ''}
                                      {c.name} ({c.courseName}) — {(c.enrolledStudentIds || []).length}/{c.maxCapacity} vagas
                                    </option>
                                  );
                                })}
                              </select>
                            </div>

                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">Curso</label>
                              <select
                                value={item.courseName}
                                onChange={(e) => {
                                  const nextCourseName = e.target.value;
                                  const cObj = courses.find(
                                    (cr) => cr.name.toLowerCase() === nextCourseName.toLowerCase()
                                  );
                                  handleUpdateCourseItem(
                                    item.id,
                                    {
                                      courseId: cObj?.id || item.courseId,
                                      courseName: nextCourseName,
                                      durationMonths: cObj?.durationMonths || item.durationMonths,
                                      monthlyFee: cObj?.monthlyFee ?? item.monthlyFee,
                                    },
                                    true
                                  );
                                }}
                                className="w-full border border-indigo-200 rounded-lg p-2 bg-white font-bold text-indigo-900"
                              >
                                {!registeredCourseOptions.some(
                                  (c) => c.toLowerCase() === item.courseName.toLowerCase()
                                ) && <option value={item.courseName}>{item.courseName}</option>}
                                {registeredCourseOptions.map((cOption) => (
                                  <option key={cOption} value={cOption}>
                                    {cOption}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">
                                Módulo {item.initialModule ? '(Inicial / Atual)' : 'Atual'}
                              </label>
                              <div className="flex gap-1.5">
                                <select
                                  value={item.currentModule || item.initialModule || ''}
                                  onChange={(e) =>
                                    handleUpdateCourseItem(item.id, {
                                      currentModule: e.target.value,
                                      initialModule: item.initialModule || e.target.value,
                                    })
                                  }
                                  className="flex-1 min-w-0 border border-indigo-200 rounded-lg p-2 bg-white"
                                >
                                  <option value="">
                                    {itemModules.length > 0 ? 'Selecione o módulo...' : 'Sem módulo cadastrado'}
                                  </option>
                                  {itemModules.map((modItem) => (
                                    <option key={modItem} value={modItem}>
                                      {modItem}
                                    </option>
                                  ))}
                                  {(item.currentModule || item.initialModule) &&
                                    !itemModules.some(
                                      (m) =>
                                        m.toLowerCase() ===
                                        (item.currentModule || item.initialModule || '').toLowerCase()
                                    ) && (
                                      <option value={item.currentModule || item.initialModule}>
                                        {item.currentModule || item.initialModule}
                                      </option>
                                    )}
                                </select>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAddModuleTargetCourse(item.courseName);
                                    setShowAddModuleBox(true);
                                  }}
                                  className="px-2.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold"
                                  title="Novo módulo neste curso"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Dias, Horário & Sala dessa turma/curso */}
                          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                              <span>
                                Padrão da turma: <strong>{itemClass?.scheduleDays?.join(', ') || '—'}</strong> •{' '}
                                <strong>{itemClass?.scheduleTime || '—'}</strong> • Sala:{' '}
                                <strong>{itemClass?.room || '—'}</strong>
                              </span>
                              <div className="flex items-center gap-2 font-mono text-[11px] text-slate-700">
                                <span>
                                  Duração: <strong>{item.durationMonths || 12}m</strong>
                                </span>
                                <span>•</span>
                                <span>
                                  Valor/mês: <strong>{formatBRL(item.monthlyFee || 0)}</strong>
                                </span>
                              </div>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                              {WEEKDAYS_OPTIONS.map((day) => {
                                const active = (item.scheduleDays || []).includes(day);
                                return (
                                  <button
                                    key={day}
                                    type="button"
                                    disabled={isDone}
                                    onClick={() => {
                                      const prevDays = item.scheduleDays || [];
                                      const nextDays = prevDays.includes(day)
                                        ? prevDays.filter((d) => d !== day)
                                        : WEEKDAYS_OPTIONS.filter((wd) => [...prevDays, day].includes(wd));
                                      handleUpdateCourseItem(item.id, { scheduleDays: nextDays });
                                      if (idx === 0 || item.isPrimary) {
                                        setUseCustomSchedule(true);
                                        setScheduleDays(nextDays);
                                      }
                                    }}
                                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold border transition ${
                                      active
                                        ? 'bg-indigo-600 text-white border-indigo-600'
                                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                                    }`}
                                  >
                                    {day}
                                  </button>
                                );
                              })}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                              <div>
                                <label className="block font-semibold text-slate-700 mb-0.5 text-[11px]">
                                  Horário
                                </label>
                                <input
                                  type="text"
                                  placeholder={STANDARD_PLACEHOLDERS.scheduleTime}
                                  value={item.scheduleTime || ''}
                                  onChange={(e) => {
                                    handleUpdateCourseItem(item.id, { scheduleTime: e.target.value });
                                    if (idx === 0 || item.isPrimary) {
                                      setUseCustomSchedule(true);
                                      setScheduleTime(e.target.value);
                                    }
                                  }}
                                  className="w-full border border-slate-300 rounded-lg p-2 bg-white font-mono text-xs"
                                />
                              </div>
                              <div>
                                <label className="block font-semibold text-slate-700 mb-0.5 text-[11px]">
                                  Sala / Laboratório
                                </label>
                                <input
                                  type="text"
                                  value={item.room || ''}
                                  onChange={(e) => {
                                    handleUpdateCourseItem(item.id, { room: e.target.value });
                                    if (idx === 0 || item.isPrimary) {
                                      setUseCustomSchedule(true);
                                      setScheduleRoom(e.target.value);
                                    }
                                  }}
                                  className="w-full border border-slate-300 rounded-lg p-2 bg-white text-xs"
                                />
                              </div>
                              <div>
                                <label className="block font-semibold text-slate-700 mb-0.5 text-[11px]">
                                  Meses
                                </label>
                                <input
                                  type="number"
                                  min={1}
                                  max={48}
                                  value={item.durationMonths || 12}
                                  onChange={(e) =>
                                    handleUpdateCourseItem(
                                      item.id,
                                      { durationMonths: Math.max(1, Number(e.target.value || 1)) },
                                      true
                                    )
                                  }
                                  className="w-full border border-slate-300 rounded-lg p-2 bg-white font-mono text-xs"
                                />
                              </div>
                              <div>
                                <label className="block font-semibold text-slate-700 mb-0.5 text-[11px]">
                                  Mensalidade (R$)
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  step="0.01"
                                  value={item.monthlyFee ?? 0}
                                  onChange={(e) =>
                                    handleUpdateCourseItem(
                                      item.id,
                                      { monthlyFee: Number(e.target.value || 0) },
                                      true
                                    )
                                  }
                                  className="w-full border border-slate-300 rounded-lg p-2 bg-white font-mono font-bold text-xs"
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {showAddModuleBox && (
                    <div className="bg-white border border-indigo-200 rounded-xl p-3 space-y-2 shadow-2xs animate-in fade-in">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-indigo-950">
                          Novo módulo para o curso:{' '}
                          <span className="text-indigo-600">
                            {addModuleTargetCourse || matchedCourse?.name || effectiveCourseName || 'Selecione um curso'}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddModuleBox(false);
                            setAddModuleTargetCourse('');
                          }}
                          className="text-slate-400 hover:text-slate-600"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          autoFocus
                          placeholder="Ex: Corel Draw, Excel Avançado, Módulo 2..."
                          value={newModuleName}
                          onChange={(e) => setNewModuleName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleQuickAddModule();
                            }
                          }}
                          className="flex-1 border border-slate-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
                        />
                        <button
                          type="button"
                          onClick={() => handleQuickAddModule()}
                          className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold flex items-center justify-center gap-1.5 transition shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Cadastrar e Selecionar</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {selectedClass && onUpdateClass && useCustomSchedule && (
                    <label className="flex items-center gap-2 pt-1 text-[11px] text-indigo-900 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={alsoUpdateClassSchedule}
                        onChange={(e) => setAlsoUpdateClassSchedule(e.target.checked)}
                        className="rounded text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>
                        Aplicar os dias/horário/sala do curso vigente também no cadastro da turma{' '}
                        <strong>{selectedClass.name}</strong>
                      </span>
                    </label>
                  )}
                </div>
              )}

              {/* TAB 5: DADOS CONTRATUAIS & FINANCEIROS */}
              {activeTab === 'contratual' && (
                <div className="space-y-4 animate-in fade-in">
                  {/* Bloco 1: Matrícula (separada das parcelas mensais) */}
                  <div
                    className={`p-4 border rounded-xl space-y-3 ${
                      enrollmentStatusInfo.isOverdue
                        ? 'bg-rose-50/70 border-rose-300'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wide">
                        Matrícula
                      </h4>
                      {enrollmentStatusInfo.effectiveStatus === 'Pago' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          <CheckCircle className="w-3.5 h-3.5" />
                          <span>Matrícula Paga</span>
                        </span>
                      ) : enrollmentStatusInfo.isOverdue ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Pendente (Prazo Agendado Vencido)</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                          <Clock className="w-3.5 h-3.5" />
                          <span>Agendada para {formatDateBRL(enrollmentDueDate) || '—'}</span>
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5 items-end">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Data da Matrícula
                        </label>
                        <input
                          type="date"
                          value={enrollmentDate}
                          onChange={(e) => setEnrollmentDate(e.target.value)}
                          className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Valor da Matrícula (R$)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          value={enrollmentFee}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => {
                            const nextEnr = Math.max(0, Number(e.target.value || 0));
                            setEnrollmentFee(nextEnr);
                            if (!isContractImmutable) {
                              setCtrTotalAmount(
                                Number(
                                  (
                                    nextEnr +
                                    Number(ctrInstallments || 0) * Number(ctrInstallmentValue || 0) +
                                    Number(ctrMaterialFee || 0)
                                  ).toFixed(2)
                                )
                              );
                            }
                          }}
                          className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-mono font-bold"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Data de Vencimento
                        </label>
                        <input
                          type="date"
                          value={enrollmentDueDate}
                          onChange={(e) => setEnrollmentDueDate(e.target.value)}
                          className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Situação da Matrícula
                        </label>
                        <div className="grid grid-cols-2 gap-1.5 p-1 bg-white border border-slate-300 rounded-lg">
                          <button
                            type="button"
                            onClick={() => setEnrollmentPaymentStatus('Pago')}
                            className={`py-1.5 px-2 rounded-md text-xs font-bold flex items-center justify-center gap-1 transition ${
                              enrollmentPaymentStatus === 'Pago'
                                ? 'bg-emerald-600 text-white shadow-2xs'
                                : 'text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            <CheckCircle className="w-3.5 h-3.5" />
                            <span>Pago</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEnrollmentPaymentStatus('Agendado')}
                            className={`py-1.5 px-2 rounded-md text-xs font-bold flex items-center justify-center gap-1 transition ${
                              enrollmentPaymentStatus === 'Agendado'
                                ? enrollmentStatusInfo.isOverdue
                                  ? 'bg-rose-600 text-white shadow-2xs'
                                  : 'bg-amber-500 text-white shadow-2xs'
                                : 'text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            <Clock className="w-3.5 h-3.5" />
                            <span>Agendado</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {enrollmentStatusInfo.isOverdue && (
                      <p className="text-[11px] font-semibold text-rose-800 bg-rose-100/80 border border-rose-200 px-3 py-1.5 rounded-lg flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          O vencimento agendado ({formatDateBRL(enrollmentDueDate)}) já passou — o sistema aponta esta matrícula automaticamente como <strong>Pendente</strong>.
                        </span>
                      </p>
                    )}
                  </div>

                  {/* Contrato Vinculado */}
                  {studentContracts.length === 0 ? (
                    <div className="space-y-3">
                      <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3.5">
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Valor Tabela (R$/mês)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              value={baseMonthlyFee}
                              onChange={(e) => handleBaseFeeChange(Number(e.target.value), false)}
                              className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-mono"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                              <Percent className="w-3.5 h-3.5 text-emerald-600" /> Desconto (%)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              max={100}
                              value={discountPercent}
                              onChange={(e) => handleDiscountPercentChange(Number(e.target.value), false)}
                              className="w-full border border-emerald-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/40 font-mono font-bold text-emerald-800"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Valor Final Parcela (R$)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              value={monthlyFee}
                              onChange={(e) => handleFinalPriceChange(Number(e.target.value), false)}
                              className="w-full border border-indigo-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-indigo-50/40 font-mono font-bold text-indigo-900"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Valor Material (R$)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              value={ctrMaterialFee}
                              onChange={(e) => setCtrMaterialFee(Math.max(0, Number(e.target.value || 0)))}
                              className="w-full border border-indigo-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-indigo-50/40 font-mono font-bold text-indigo-900"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Dia de Vencimento (1 a 31)
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={31}
                              value={dueDay}
                              onChange={(e) =>
                                setDueDay(Math.max(1, Math.min(31, Number(e.target.value || 1))))
                              }
                              className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-mono"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Motivo / Campanha de Oferta (Opcional)
                            {baseMonthlyFee > monthlyFee && (
                              <span className="ml-2 text-emerald-700 font-mono">
                                Economia de {formatBrl(baseMonthlyFee - monthlyFee)}/mês
                              </span>
                            )}
                          </label>
                          <input
                            type="text"
                            value={discountReason}
                            onChange={(e) => setDiscountReason(e.target.value)}
                            placeholder="Ex: Campanha R$ 159,90, Convênio, Desconto Familiar..."
                            className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                          />
                        </div>
                      </div>
                      <div className="p-5 bg-amber-50/70 border border-amber-200 rounded-2xl flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h4 className="font-bold text-amber-950 text-sm">
                            Nenhum contrato vinculado a este aluno
                          </h4>
                          <p className="text-[11px] text-amber-800 mt-0.5">
                            Você pode gerar o contrato padrão agora para preencher e ajustar cláusulas, valores e prazos.
                          </p>
                        </div>
                        {onCreateContractForStudent && (
                          <button
                            type="button"
                            onClick={handleCreateContractNow}
                            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-xs transition"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Gerar Contrato Agora</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 bg-white border border-slate-200 rounded-2xl space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                        <div>
                          <h4 className="font-bold text-slate-900 text-sm flex flex-wrap items-center gap-2">
                            <FileText className="w-4 h-4 text-indigo-600" />
                            <span>Informações Contratuais</span>
                            {selectedContract && (selectedContract.addendums?.length || 0) > 0 && (
                              <span className="px-2 py-0.5 rounded-md bg-violet-100 text-violet-800 border border-violet-200 text-[10px] font-bold font-mono tabular-nums">
                                {selectedContract.addendums?.filter((a) => a.status !== 'Cancelado').length} Aditivo(s)
                              </span>
                            )}
                          </h4>
                          {studentContracts.length > 1 && (
                            <p className="text-[11px] text-slate-500">
                              Selecione qual contrato deseja visualizar ou editar:
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {selectedContract && onOpenContractAddendum && (
                            <button
                              type="button"
                              onClick={() => onOpenContractAddendum(selectedContract)}
                              className="px-3 py-1.5 bg-violet-600 hover:bg-violet-700 text-white rounded-lg font-bold text-[11px] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition"
                              title="Prorrogar ou ajustar acordo via Termo Aditivo sem alterar contrato nem assinaturas originais"
                            >
                              <FilePlus2 className="w-3.5 h-3.5" />
                              <span>+ Termo Aditivo</span>
                            </button>
                          )}
                          {studentContracts.length > 1 && (
                            <select
                              value={selectedContract?.id || ''}
                              onChange={(e) => setSelectedContractId(e.target.value)}
                              className="border border-slate-300 rounded-lg px-3 py-1.5 font-semibold text-xs bg-white"
                            >
                              {studentContracts.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.contractNumber} ({c.status})
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>

                      {isContractImmutable && selectedContract && (
                        <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-xl flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-start gap-2 text-amber-950">
                            <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                            <div>
                              <p className="font-bold text-xs">
                                Contrato assinado eletronicamente (GUIE SIGN) — documento protegido
                              </p>
                              <p className="text-[11px] text-amber-800">
                                Para alterar cláusulas/valores sem invalidar a assinatura original, gere uma nova versão editável.
                              </p>
                            </div>
                          </div>
                          {onCreateContractVersion && (
                            <button
                              type="button"
                              onClick={() => {
                                const cloned = onCreateContractVersion(
                                  selectedContract.id,
                                  'Secretaria'
                                );
                                if (cloned) {
                                  setSelectedContractId(cloned.id);
                                  toast.success(
                                    `Nova versão ${cloned.contractNumber} criada e liberada para edição!`
                                  );
                                }
                              }}
                              className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-bold text-[11px] flex items-center gap-1.5 shrink-0 transition"
                            >
                              <GitBranch className="w-3.5 h-3.5" />
                              <span>Criar Nova Versão Editável</span>
                            </button>
                          )}
                        </div>
                      )}

                      <fieldset disabled={isContractImmutable} className="space-y-3.5 disabled:opacity-70">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Nº do Contrato
                            </label>
                            <input
                              type="text"
                              value={ctrNumber}
                              onChange={(e) => setCtrNumber(e.target.value)}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 font-mono font-semibold"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">Status</label>
                            <select
                              value={ctrStatus}
                              onChange={(e) => setCtrStatus(e.target.value as Contract['status'])}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                            >
                              <option value="Pendente">Pendente</option>
                              <option value="Assinado">Assinado</option>
                              <option value="Rascunho">Rascunho</option>
                              <option value="Cancelado">Cancelado</option>
                            </select>
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Data de Início
                            </label>
                            <input
                              type="date"
                              value={ctrStartDate}
                              onChange={(e) => {
                                const nextStart = e.target.value;
                                setCtrStartDate(nextStart);
                                setCtrEntryPaymentDate(nextStart);
                                syncEndDateFromInputs(nextStart, nextStart, ctrInstallments);
                              }}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-mono"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Data de Término
                            </label>
                            <input
                              type="date"
                              value={ctrEndDate || calculatedCtrEndDate}
                              onChange={(e) => setCtrEndDate(e.target.value)}
                              title="Calculado automaticamente com base na data de entrada/início e quantidade de parcelas (ex.: 02/01/2026 + 24x = 02/01/2028)"
                              className="w-full border border-indigo-200 bg-indigo-50/60 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 font-mono font-bold text-indigo-900"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="sm:col-span-2">
                            <label className="block font-semibold text-slate-700 mb-1">
                              Contratante / Responsável no Contrato
                            </label>
                            <input
                              type="text"
                              value={ctrResponsibleName}
                              onChange={(e) => setCtrResponsibleName(e.target.value)}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              CPF / CNPJ Contratante
                            </label>
                            <input
                              type="text"
                              placeholder={STANDARD_PLACEHOLDERS.cpf}
                              value={ctrResponsibleCpf}
                              onChange={(e) => setCtrResponsibleCpf(maskCpfOrCnpj(e.target.value))}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                            />
                          </div>
                        </div>

                        <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-slate-800 text-[11px] uppercase tracking-wide flex items-center gap-1.5">
                              <Percent className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Negociação Comercial &amp; Desconto Automático</span>
                              {packageName && (
                                <span className="ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px]">
                                  <Package className="w-3 h-3" /> {packageName}
                                </span>
                              )}
                            </span>
                            {baseMonthlyFee > ctrInstallmentValue && (
                              <span className="text-[11px] font-bold text-emerald-700 font-mono">
                                Desconto: -{formatBrl(baseMonthlyFee - ctrInstallmentValue)}/mês ({discountPercent}%)
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">
                                Valor Tabela (R$)
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min={0}
                                value={baseMonthlyFee}
                                onChange={(e) => handleBaseFeeChange(Number(e.target.value), true)}
                                className="w-full border border-slate-300 bg-white rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">
                                Desconto (%)
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min={0}
                                max={100}
                                value={discountPercent}
                                onChange={(e) => handleDiscountPercentChange(Number(e.target.value), true)}
                                className="w-full border border-emerald-300 bg-emerald-50/40 rounded-lg p-2 outline-none focus:ring-2 focus:ring-emerald-500 font-mono font-bold text-emerald-800"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block font-semibold text-slate-700 mb-1">
                                Motivo / Campanha de Oferta
                              </label>
                              <input
                                type="text"
                                value={discountReason}
                                onChange={(e) => setDiscountReason(e.target.value)}
                                placeholder="Ex: Campanha R$ 159,90, Convênio, Bolsa..."
                                className="w-full border border-slate-300 bg-white rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 items-end">
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Dia Vencimento (Boleto)
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={31}
                              value={ctrDueDay}
                              onChange={(e) => {
                                const val = Math.max(1, Math.min(31, Number(e.target.value || 1)));
                                setCtrDueDay(val);
                                setDueDay(val);
                              }}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Parcelas
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={60}
                              value={ctrInstallments}
                              onChange={(e) => {
                                const val = Math.max(1, Math.min(60, Number(e.target.value || 1)));
                                setCtrInstallments(val);
                                if (!isContractImmutable) {
                                  setCtrTotalAmount(
                                    Number(
                                      (
                                        Number(enrollmentFee || 0) +
                                        val * Number(ctrInstallmentValue || 0) +
                                        Number(ctrMaterialFee || 0)
                                      ).toFixed(2)
                                    )
                                  );
                                }
                                syncEndDateFromInputs(
                                  ctrEntryPaymentDate,
                                  ctrStartDate,
                                  val
                                );
                              }}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Valor Parcela (Final)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              value={ctrInstallmentValue}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => handleFinalPriceChange(Number(e.target.value), true)}
                              className="w-full border border-indigo-300 bg-indigo-50/40 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 font-mono font-bold text-indigo-900"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Valor Material (R$)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              value={ctrMaterialFee}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => {
                                const nextMat = Math.max(0, Number(e.target.value || 0));
                                setCtrMaterialFee(nextMat);
                                if (!isContractImmutable) {
                                  setCtrTotalAmount(
                                    Number(
                                      (
                                        Number(enrollmentFee || 0) +
                                        Number(ctrInstallments || 0) * Number(ctrInstallmentValue || 0) +
                                        nextMat
                                      ).toFixed(2)
                                    )
                                  );
                                }
                              }}
                              className="w-full border border-indigo-300 bg-indigo-50/40 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 font-mono font-bold text-indigo-900"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Valor Total (R$)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              value={ctrTotalAmount}
                              onChange={(e) => setCtrTotalAmount(Number(e.target.value))}
                              className="w-full border border-emerald-300 bg-emerald-50/40 rounded-lg p-2 outline-none focus:ring-2 focus:ring-emerald-500 font-mono font-bold text-emerald-900"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={handleRecalcContractTotal}
                            className="px-2.5 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 rounded-lg font-semibold flex items-center justify-center gap-1 text-[11px] transition"
                            title="Recalcular Total (Matrícula + Curso + Material)"
                          >
                            <Calculator className="w-3.5 h-3.5" />
                            <span>Recalcular</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] font-mono tabular-nums">
                          <div>
                            <span className="text-[10px] font-sans font-bold uppercase text-slate-500 block">
                              Matrícula
                            </span>
                            <strong className="text-slate-900">{formatBrl(Number(enrollmentFee || 0))}</strong>
                          </div>
                          <div>
                            <span className="text-[10px] font-sans font-bold uppercase text-slate-500 block">
                              Valor do Curso ({ctrInstallments}x)
                            </span>
                            <strong className="text-slate-900">
                              {formatBrl(Number(ctrInstallments || 0) * Number(ctrInstallmentValue || 0))}
                            </strong>
                          </div>
                          <div>
                            <span className="text-[10px] font-sans font-bold uppercase text-slate-500 block">
                              Valor de Material
                            </span>
                            <strong className="text-slate-900">{formatBrl(Number(ctrMaterialFee || 0))}</strong>
                          </div>
                          <div className="sm:text-right">
                            <span className="text-[10px] font-sans font-bold uppercase text-indigo-700 block">
                              Valor Total
                            </span>
                            <strong className="text-emerald-700 font-black">{formatBrl(ctrTotalAmount)}</strong>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Forma Pagamento
                            </label>
                            <select
                              value={ctrPaymentMethod}
                              onChange={(e) => setCtrPaymentMethod(e.target.value)}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                            >
                              <option value="PIX">PIX</option>
                              <option value="Boleto">Boleto Bancário</option>
                              <option value="Cartão de Crédito">Cartão de Crédito</option>
                              <option value="Cartão de Débito">Cartão de Débito</option>
                              <option value="Dinheiro">Dinheiro</option>
                              <option value="Transferência">Transferência</option>
                            </select>
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Data de Entrada
                            </label>
                            <input
                              type="date"
                              value={ctrEntryPaymentDate || ctrStartDate}
                              onChange={(e) => {
                                const nextEntry = e.target.value;
                                setCtrEntryPaymentDate(nextEntry);
                                setCtrStartDate(nextEntry);
                                syncEndDateFromInputs(
                                  nextEntry,
                                  nextEntry,
                                  ctrInstallments
                                );
                              }}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-mono"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Término das Parcelas ({ctrInstallments}ª)
                            </label>
                            <input
                              type="date"
                              readOnly
                              value={installmentSchedule.lastInstallmentDueDate || ctrEndDate || calculatedCtrEndDate}
                              title="Data de vencimento da última parcela (1ª parcela no mês seguinte à entrada; boletos podem fechar no mês de término do contrato)"
                              className="w-full border border-slate-300 bg-slate-50 rounded-lg p-2 outline-none font-mono font-semibold text-slate-800"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Desc. Pontualidade (%)
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={ctrPunctualityDiscount}
                              onChange={(e) => setCtrPunctualityDiscount(Number(e.target.value))}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                            />
                          </div>
                        </div>

                        <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-2 text-[11px]">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-indigo-950">
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                              <span>
                                <strong>1ª Parcela (mês seguinte):</strong>{' '}
                                <span className="font-mono font-bold">
                                  {formatDateBRL(installmentSchedule.firstInstallmentDueDate) || '—'}
                                </span>
                              </span>
                              <span>
                                <strong>Última Parcela ({ctrInstallments}ª • dia {ctrDueDay}):</strong>{' '}
                                <span className="font-mono font-bold">
                                  {formatDateBRL(installmentSchedule.lastInstallmentDueDate) || '—'}
                                </span>
                              </span>
                              <span>
                                <strong>Fim do Contrato:</strong>{' '}
                                <span className="font-mono font-bold">
                                  {formatDateBRL(ctrEndDate || calculatedCtrEndDate) || '—'}
                                </span>
                              </span>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-indigo-200/70">
                            <span className="flex items-center gap-1.5 font-semibold text-slate-700">
                              <Award className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                              <span>
                                Entrega do certificado liberada somente após o pagamento da última parcela.
                              </span>
                            </span>
                            {certificateRelease.hasBillets && (
                              <span
                                className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                                  certificateRelease.canRelease
                                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                    : 'bg-amber-100 text-amber-900 border border-amber-200'
                                }`}
                              >
                                {certificateRelease.canRelease
                                  ? `Parcelas quitadas (${certificateRelease.paidCount}/${certificateRelease.totalInstallments}) • Certificado Liberado`
                                  : `Aguardando quitação (${certificateRelease.paidCount}/${certificateRelease.totalInstallments} pagas)`}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Taxa Adm. Boleto (R$)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              value={ctrAdminFee}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => setCtrAdminFee(Number(e.target.value))}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Qtd. Apostilas
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={ctrWorkbooksCount}
                              onChange={(e) => setCtrWorkbooksCount(Number(e.target.value))}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Forma Pgto. Material
                            </label>
                            <select
                              value={ctrMaterialPaymentMethod}
                              onChange={(e) => setCtrMaterialPaymentMethod(e.target.value)}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                            >
                              <option value="Isento">Isento</option>
                              <option value="PIX">PIX</option>
                              <option value="Cartão">Cartão</option>
                              <option value="Boleto">Boleto</option>
                              <option value="Dinheiro">Dinheiro</option>
                              <option value="Transferência">Transferência</option>
                              {ctrMaterialPaymentMethod &&
                                !['Isento', 'PIX', 'Cartão', 'Boleto', 'Dinheiro', 'Transferência'].includes(
                                  ctrMaterialPaymentMethod
                                ) && (
                                  <option value={ctrMaterialPaymentMethod}>
                                    {ctrMaterialPaymentMethod}
                                  </option>
                                )}
                            </select>
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Parcelas Material
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={ctrMaterialInstallments}
                              onChange={(e) => setCtrMaterialInstallments(Number(e.target.value))}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Consultor / Vendedor Responsável
                            </label>
                            <select
                              value={ctrSellerName}
                              onChange={(e) => setCtrSellerName(e.target.value)}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-medium"
                            >
                              <option value="">Em branco (selecionar Comercial ou Diretor)...</option>
                              {eligibleConsultores.map((opt) => (
                                <option key={opt.id} value={opt.name}>
                                  {opt.name} ({opt.roleLabel})
                                </option>
                              ))}
                              {ctrSellerName &&
                                !eligibleConsultores.some(
                                  (o) => o.name.toLowerCase() === ctrSellerName.toLowerCase()
                                ) && (
                                  <option value={ctrSellerName}>
                                    {ctrSellerName} (Registro anterior)
                                  </option>
                                )}
                            </select>
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Representante Autorizado da Escola
                            </label>
                            <select
                              value={ctrSchoolRepName}
                              onChange={(e) => setCtrSchoolRepName(e.target.value)}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-medium"
                            >
                              {!ctrSchoolRepName && (
                                <option value="">Selecione o representante autorizado...</option>
                              )}
                              {repPool.options.map((opt) => (
                                <option key={opt.id} value={opt.name}>
                                  {opt.name} ({opt.roleLabel}
                                  {opt.isDirector ? ' • Padrão' : ''})
                                </option>
                              ))}
                              {ctrSchoolRepName &&
                                !repPool.options.some(
                                  (o) => o.name.toLowerCase() === ctrSchoolRepName.toLowerCase()
                                ) && (
                                  <option value={ctrSchoolRepName}>
                                    {ctrSchoolRepName} (Registro anterior)
                                  </option>
                                )}
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Observações do Contrato
                          </label>
                          <textarea
                            rows={2}
                            value={ctrNotes}
                            onChange={(e) => setCtrNotes(e.target.value)}
                            className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>
                      </fieldset>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 border-t border-slate-200 bg-slate-50 shrink-0">
              <div className="flex flex-wrap gap-1.5">
                {tabItems.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-2 py-1 rounded-md text-[10px] font-semibold border transition ${
                      activeTab === tab.id
                        ? 'bg-indigo-100 text-indigo-800 border-indigo-300'
                        : 'bg-white text-slate-500 border-slate-200 hover:text-slate-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-200/70 rounded-xl font-medium transition text-xs"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl flex items-center space-x-1.5 transition shadow-sm text-xs"
                >
                  <Save className="w-4 h-4" />
                  <span>Salvar Todas Alterações</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      {showPhotoModal && (
        <StudentPhotoModal
          currentPhoto={photoUrl}
          initialTab={photoModalTab}
          onSavePhoto={(newPhoto) => setPhotoUrl(newPhoto)}
          onClose={() => setShowPhotoModal(false)}
        />
      )}
    </>
  );
};
